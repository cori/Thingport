// GENERATED from providers/forgejo/urls.ts by scripts/sync-providers.mjs. Don't edit it here:
// change providers/ and run npm run providers:sync.
import { hostIs } from "../_lib/hosts.generated";
import type { ModelLink, ProviderUrls } from "../_lib/types.generated";
import manifest from "./manifest.generated";

/**
 * A model is a repository, or a directory/file inside one, on any Forgejo (or API-compatible Gitea) instance.
 * The kept id carries its host, as there is no single site: `host/owner/repo`, plus `@ref:path` when the link
 * scopes it to a ref and a place inside the repo (`host/owner/repo@main:widgets/enclosure.scad`). A tag- or
 * commit-scoped id prefixes the ref's kind: `@tag~v2.1:path`, `@commit~<sha>:path` — git itself forbids `~` in ref
 * names, so the marker can never be mistaken for part of one.
 */

// Top-level paths that a forge serves itself from rather than an owner's page, so /explore/repos isn't
// mistaken for the repo "repos" of the owner "explore".
const RESERVED_FIRST_SEGMENTS = new Set([
  "api",
  "explore",
  "user",
  "org",
  "assets",
  "avatars",
  "repo-avatars",
  "attachments",
  "issues",
  "pulls",
  "milestones",
  "login",
  "logout",
  "notifications",
  "marketplace",
  "-",
]);

// Hosts the frontend learned from the server (a browser can't read this process env): /api/providers hands the
// list over when the app boots and the frontend records it here, so the shared parser recognizes the admin's
// instances in the browser too. A server-side fetch authorizes against the env list only (which the frontend
// never sets), so a browser can never widen what the backend will call.
let runtimeHosts: string[] = [];

/** The hosts to recognize besides the manifest's and the env's (frontend runtime; tests reset it between cases). */
export function setForgejoRuntimeHosts(hosts: string[]): void {
  runtimeHosts = hosts.map((host) => host.trim().toLowerCase()).filter(Boolean);
}

// Admins add their own instances beyond the manifest's public hosts: THINGPORT_FORGEJO_HOSTS=forge.example.com,...
// (publicly reachable ones — the shared download path refuses private/loopback destinations, guard or not, so a
// LAN-only forge resolves but never downloads).
// Read through globalThis so the app's and Grab's browser builds, where `process` is undeclared, see no extras.
export function extraForgejoHosts(): string[] {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  const fromEnv = (env?.THINGPORT_FORGEJO_HOSTS ?? "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
  return [...fromEnv, ...runtimeHosts];
}

export function isForgejoHost(hostname: string): boolean {
  return (
    manifest.hosts.some((domain) => hostIs(hostname, domain)) ||
    extraForgejoHosts().some((domain) => hostIs(hostname, domain))
  );
}

export type ForgejoRefKind = "branch" | "tag" | "commit";

export type ForgejoExternalId = {
  host: string;
  owner: string;
  repo: string;
  ref: string | null;
  refKind: ForgejoRefKind | null;
  path: string | null;
};

// The kind marker on a non-branch ref in a kept id: `tag~v2.1`. `~` is illegal in git ref names (it's the
// ancestry operator), so the marker can never collide with a real branch's name.
const KIND_MARK = /^([a-z]+)~(.+)$/;

/** The id a repo (or a scope in it) is kept under, as a link's parser writes it and the backend re-reads it. */
export function forgejoExternalId(
  host: string,
  owner: string,
  repo: string,
  ref?: string | null,
  path?: string | null,
  refKind: ForgejoRefKind = "branch",
): string {
  const base = `${host}/${owner}/${repo}`;
  if (!ref || !path) return base;
  return refKind === "branch" ? `${base}@${ref}:${path}` : `${base}@${refKind}~${ref}:${path}`;
}

/** parse of the kept id; null when it isn't one (so stored ids from elsewhere fail loudly rather than fetch anywhere). */
export function parseForgejoExternalId(externalId: string): ForgejoExternalId | null {
  const m = externalId.match(/^([^/\s]+)\/([^/\s]+)\/([^@\s]+?)(?:@([^:\s]+):(.+))?$/);
  if (!m) return null;
  const [, host, owner, repo, storedRef, path] = m;
  if (!isForgejoHost(host)) return null;
  if (storedRef == null) return { host, owner, repo, ref: null, refKind: null, path: path ?? null };
  const marked = storedRef.match(KIND_MARK);
  if (marked) {
    // Only the kinds written here un-mark: another prefix before a `~` never came from a forge's own URL.
    if (marked[1] !== "tag" && marked[1] !== "commit") return null;
    return { host, owner, repo, ref: marked[2], refKind: marked[1], path: path ?? null };
  }
  return { host, owner, repo, ref: storedRef, refKind: "branch", path: path ?? null };
}

/** A repo link: /owner/repo (an optional trailing .git or /). */
const REPO_PATH = /^\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/;
/** A scoped link: /owner/repo/src/branch|tag|commit/<ref>/<path> (the path may point at a directory or one file). */
const SUB_PATH = /^\/([^/]+)\/([^/]+?)\/src\/(branch|tag|commit)\/([^/]+)\/(.+?)\/?$/;

function parseUrl(url: string): URL | null {
  try {
    const parsed = new URL(url);
    return isForgejoHost(parsed.hostname) ? parsed : null;
  } catch {
    return null;
  }
}

export function parseForgejoModelUrl(url: string): { externalId: string } | null {
  const parsed = parseUrl(url);
  if (!parsed) return null;
  const host = parsed.hostname.toLowerCase();

  const scoped = parsed.pathname.match(SUB_PATH);
  if (scoped) {
    const [, owner, repo, kind, rawRef, rawPath] = scoped;
    if (RESERVED_FIRST_SEGMENTS.has(owner)) return null;
    try {
      // Refs and paths decode once here — stored decoded, re-encoded wherever a URL is built from them.
      return {
        externalId: forgejoExternalId(
          host,
          owner,
          repo,
          decodeURIComponent(rawRef),
          decodeURIComponent(rawPath),
          kind as ForgejoRefKind,
        ),
      };
    } catch {
      return null; // a malformed escape (%ZZ etc.) makes it a bad link, not an exception
    }
  }

  const plain = parsed.pathname.match(REPO_PATH);
  if (!plain) return null;
  const [, owner, repo] = plain;
  if (RESERVED_FIRST_SEGMENTS.has(owner)) return null;
  return { externalId: forgejoExternalId(host, owner, repo) };
}

/** The model's page back: its repo, or the place in it the kept id scopes to, under the URL form matching the
 *  ref's kind (/src/branch|tag|commit/). An id no parser here writes (never occurs in practice) is joined onto the
 *  manifest's main host, so the link still reads as this provider's — the id is never an authority of its own. */
export function forgejoModelUrl(externalId: string): string {
  const parsed = parseForgejoExternalId(externalId);
  if (!parsed) return `https://${manifest.hosts[0]}/${externalId}`;
  const repoUrl = `https://${parsed.host}/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`;
  if (!parsed.ref || !parsed.path || !parsed.refKind) return repoUrl;
  const ref = encodeURIComponent(parsed.ref);
  const path = parsed.path.split("/").map(encodeURIComponent).join("/");
  return `${repoUrl}/src/${parsed.refKind}/${ref}/${path}`;
}

export const urls: ProviderUrls = {
  isHost: isForgejoHost,
  parseModel(url): ModelLink | null {
    const model = parseForgejoModelUrl(url);
    return model && { externalId: model.externalId, requestedProfileId: null };
  },
  // A forge has no collections or likes pages for Thingport to follow.
  parseList(): null {
    return null;
  },
  modelUrl: forgejoModelUrl,
};
