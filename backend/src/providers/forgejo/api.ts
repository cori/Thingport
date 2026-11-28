// Forgejo's bundle: this folder and providers/forgejo/ at the repository's root (its manifest and links, shared by
// all three packages). Wired in by providers/registry.ts here and frontend/src/providers/collectionTiles.ts (which
// it never lists in, having no lists).
//
// The kept id carries its host (`host/owner/repo`, `host/owner/repo@ref:path` scoped) because there is no one site:
// instances are anyone's to run, and the set an instance can read is the manifest's hosts plus the admin's
// THINGPORT_FORGEJO_HOSTS.

import { IMPORT_BROWSER_USER_AGENT, IMPORT_TIMEOUT_SECONDS } from "../../config";
import { emptyImportedPageMetadata, type ImportedPageMetadata } from "../../services/importResolvers";
import type { ResolvedModel } from "../types";
import { isForgejoHost, parseForgejoExternalId, type ForgejoExternalId } from "./urls.generated";

const API_TIMEOUT_MS = IMPORT_TIMEOUT_SECONDS * 1000;
// A repo walked deeper or wider than these is a source tree, not a model's page; stop before paying for one. The
// request count guards the traversal itself: a wide tree of near-empty dirs would otherwise hang an import worker
// on request after request while barely growing the file list.
const MAX_LIST_DEPTH = 3;
const MAX_LISTED_FILES = 200;
const MAX_LIST_REQUESTS = 60;

export type ForgejoFile = { path: string; name: string; downloadUrl: string; folder: string };

export type ForgejoModel = ResolvedModel & {
  files: ForgejoFile[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** JSON of a Forgejo (Gitea-compatible) API call; null on the 404s and 403s a missing/private repo answers with. */
async function fetchJson(url: string): Promise<unknown | null> {
  const host = new URL(url).hostname;
  if (!isForgejoHost(host)) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": IMPORT_BROWSER_USER_AGENT, Accept: "application/json" },
      signal: controller.signal,
    });
  } catch {
    clearTimeout(timeout);
    return null;
  }
  // The timer only dies here: it must keep guarding the body, or a forge that headers then stalls hangs the import.
  try {
    if (res.status === 429) {
      const { HttpError } = await import("../../utils/fileUtils");
      throw new HttpError(429, "The forge rate-limited this request. Wait a bit and try again.");
    }
    if (!res.ok) return null;
    try {
      return await res.json();
    } catch {
      return null;
    }
  } finally {
    clearTimeout(timeout);
  }
}

function apiBase(host: string): string {
  return `https://${host}/api/v1`;
}

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

/** The raw-file link Forgejo hands a contents entry, built when it doesn't (never for a directory). */
function rawUrl(id: ForgejoExternalId, ref: string, path: string): string {
  return (
    `https://${id.host}/${encodeURIComponent(id.owner)}/${encodeURIComponent(id.repo)}` +
    `/raw/${id.refKind ?? "branch"}/${encodeURIComponent(ref)}/${encodePath(path)}`
  );
}

type ContentsEntry = {
  name: string;
  path: string;
  type: string;
  download_url?: string | null;
};

function entriesOf(json: unknown): ContentsEntry[] {
  if (!Array.isArray(json)) return [];
  return json.filter(isRecord).flatMap((record) => {
    const name = text(record.name);
    const path = text(record.path);
    const type = text(record.type);
    return name && path && type ? [{ name, path, type, download_url: text(record.download_url) }] : [];
  });
}

/** POSIX dirname of a repo path: "" when it sits at `root`'s top level (or `root` itself is the root). */
function folderBelow(root: string, filePath: string): string {
  const prefix = root ? `${root}/` : "";
  const relative = filePath.startsWith(prefix) ? filePath.slice(prefix.length) : filePath;
  const cut = relative.lastIndexOf("/");
  return cut === -1 ? "" : relative.slice(0, cut);
}

/** Every file under a directory of the repo, recursively; the listing itself, so downloads follow with
 *  kit.downloadFile and the pipeline's own file rules decide what each becomes (a plate, a generator script).
 *  `budget` counts requests shared by the whole traversal: exhausted, the rest of the tree just stays unlisted
 *  (the import goes on with what it has — a partial listing beats a stuck worker). */
async function listFiles(
  id: ForgejoExternalId,
  ref: string,
  rootPath: string,
  dirPath: string,
  depth: number,
  out: ForgejoFile[],
  budget: { left: number },
): Promise<void> {
  if (depth > MAX_LIST_DEPTH || out.length >= MAX_LISTED_FILES || budget.left <= 0) return;
  budget.left--;
  const json = await fetchJson(
    `${apiBase(id.host)}/repos/${encodeURIComponent(id.owner)}/${encodeURIComponent(id.repo)}` +
      `/contents/${encodePath(dirPath)}?ref=${encodeURIComponent(ref)}`,
  );
  for (const entry of entriesOf(json)) {
    if (out.length >= MAX_LISTED_FILES || budget.left <= 0) return;
    if (entry.type === "dir") {
      if (entry.name === ".git") continue;
      await listFiles(id, ref, rootPath, entry.path, depth + 1, out, budget);
      continue;
    }
    if (entry.type !== "file") continue;
    // The folder as the library shows it: below the linked place, so a dir link's own files sit at its root.
    out.push({
      path: entry.path,
      name: entry.name,
      downloadUrl: entry.download_url ?? rawUrl(id, ref, entry.path),
      folder: folderBelow(rootPath, entry.path),
    });
  }
}

/** Repo + its files as a model: link metadata from the repository itself, files from its tree (or the one file a
 *  link names). Null when the repo or the scope isn't there or isn't public. */
export async function resolveForgejoModel(externalId: string): Promise<ForgejoModel | null> {
  const id = parseForgejoExternalId(externalId);
  if (!id) return null;

  const repo = await fetchJson(
    `${apiBase(id.host)}/repos/${encodeURIComponent(id.owner)}/${encodeURIComponent(id.repo)}`,
  );
  if (!isRecord(repo)) return null;
  const ref = id.ref ?? text(repo.default_branch) ?? "main";

  const files: ForgejoFile[] = [];
  const budget = { left: MAX_LIST_REQUESTS };
  if (!id.path) {
    await listFiles(id, ref, "", "", 0, files, budget);
  } else {
    // A scoped link: one file, or a directory's contents.
    const json = await fetchJson(
      `${apiBase(id.host)}/repos/${encodeURIComponent(id.owner)}/${encodeURIComponent(id.repo)}` +
        `/contents/${encodePath(id.path)}?ref=${encodeURIComponent(ref)}`,
    );
    if (isRecord(json) && json.type === "file" && text(json.name) && text(json.path)) {
      const filePath = json.path as string;
      files.push({
        path: filePath,
        name: text(json.name)!,
        downloadUrl: text(json.download_url) ?? rawUrl(id, ref, filePath),
        folder: "",
      });
    } else if (Array.isArray(json)) {
      await listFiles(id, ref, id.path, id.path, 0, files, budget);
    } else {
      return null; // the path isn't there at that ref
    }
  }

  const owner = isRecord(repo.owner) ? repo.owner : {};
  const ownerLogin = text(owner.login) ?? id.owner;
  const meta: ImportedPageMetadata = {
    ...emptyImportedPageMetadata(),
    title: text(repo.name) ? `${text(repo.name)}${id.path ? ` ${id.path}` : ""}` : id.repo,
    description: text(repo.description),
    creator: ownerLogin,
    author: {
      provider: "forgejo",
      // The host is the identity's half: logins are unique per instance only, so plain `alice` on two forges
      // must not import into one author. The display handle keeps just the login.
      externalId: `${id.host}/${ownerLogin}`,
      name: text(owner.full_name) ?? ownerLogin,
      handle: ownerLogin,
      bio: null,
      bioTranslated: null,
      links: [],
      avatarUrl: text(owner.avatar_url),
      backgroundUrl: null,
      unverified: true,
    },
  };

  // Topics become tags when the repos endpoint carries them (it does from Gitea 1.17 / every Forgejo).
  if (Array.isArray(repo.topics)) meta.tags = repo.topics.filter((t): t is string => typeof t === "string");

  return { meta, galleryImages: [], files };
}

export { parseForgejoExternalId };
