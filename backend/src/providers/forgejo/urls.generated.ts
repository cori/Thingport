// GENERATED from providers/forgejo/urls.ts by scripts/sync-providers.mjs. Don't edit it here:
// change providers/ and run npm run providers:sync.
import { hostIs } from "../_lib/hosts.generated";
import type { ModelLink, ProviderUrls } from "../_lib/types.generated";
import manifest from "./manifest.generated";

/**
 * A model is a repository, or a directory/file inside one, on any Forgejo (or API-compatible Gitea) instance.
 * The kept id carries its host, as there is no single site: `host/owner/repo`, plus `@ref:path` when the link
 * scopes it to a ref and a place inside the repo (`host/owner/repo@main:widgets/enclosure.scad`).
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

// Admins add their own instances beyond the manifest's public hosts: THINGPORT_FORGEJO_HOSTS=forge.example.lan,git.internal
// Read through globalThis so the app's and Grab's browser builds, where `process` is undeclared, see no extras.
export function extraForgejoHosts(): string[] {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return (env?.THINGPORT_FORGEJO_HOSTS ?? "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
}

export function isForgejoHost(hostname: string): boolean {
  return (
    manifest.hosts.some((domain) => hostIs(hostname, domain)) ||
    extraForgejoHosts().some((domain) => hostIs(hostname, domain))
  );
}

export type ForgejoExternalId = {
  host: string;
  owner: string;
  repo: string;
  ref: string | null;
  path: string | null;
};

/** The id a repo (or a scope in it) is kept under, as a link's parser writes it and the backend re-reads it. */
export function forgejoExternalId(
  host: string,
  owner: string,
  repo: string,
  ref?: string | null,
  path?: string | null,
): string {
  const base = `${host}/${owner}/${repo}`;
  return ref && path ? `${base}@${ref}:${path}` : base;
}

/** parse of the kept id; null when it isn't one (so stored ids from elsewhere fail loudly rather than fetch anywhere). */
export function parseForgejoExternalId(externalId: string): ForgejoExternalId | null {
  const m = externalId.match(/^([^/\s]+)\/([^/\s]+)\/([^@\s]+?)(?:@([^:\s]+):(.+))?$/);
  if (!m) return null;
  const [, host, owner, repo, ref, path] = m;
  return isForgejoHost(host) ? { host, owner, repo, ref: ref ?? null, path: path ?? null } : null;
}

/** A repo link: /owner/repo (an optional trailing .git or /). */
const REPO_PATH = /^\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/;
/** A scoped link: /owner/repo/src/branch|tag|commit/<ref>/<path> (the path may point at a directory or one file). */
const SUB_PATH = /^\/([^/]+)\/([^/]+?)\/src\/(?:branch|tag|commit)\/([^/]+)\/(.+?)\/?$/;

/** A full commit ref (the kept id carries no ref kind, so a page/raw link back relies on the ref's shape). */
export function forgejoRefIsSha(ref: string): boolean {
  return /^[0-9a-f]{40}$/i.test(ref);
}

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
    const [, owner, repo, ref, path] = scoped;
    if (RESERVED_FIRST_SEGMENTS.has(owner)) return null;
    return { externalId: forgejoExternalId(host, owner, repo, ref, decodeURIComponent(path)) };
  }

  const plain = parsed.pathname.match(REPO_PATH);
  if (!plain) return null;
  const [, owner, repo] = plain;
  if (RESERVED_FIRST_SEGMENTS.has(owner)) return null;
  return { externalId: forgejoExternalId(host, owner, repo) };
}

/** The model's page back: its repo, or the place in it the kept id scopes to. An id no parser here writes (never
 *  occurs in practice) is joined onto the manifest's main host, so the link still reads as this provider's — and
 *  the id is never mistaken for an authority of its own. */
export function forgejoModelUrl(externalId: string): string {
  const parsed = parseForgejoExternalId(externalId);
  if (!parsed) return `https://${manifest.hosts[0]}/${externalId}`;
  const repoUrl = `https://${parsed.host}/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`;
  if (!parsed.ref || !parsed.path) return repoUrl;
  const ref = encodeURIComponent(parsed.ref);
  const path = parsed.path.split("/").map(encodeURIComponent).join("/");
  return `${repoUrl}/src/${forgejoRefIsSha(parsed.ref) ? "commit" : "branch"}/${ref}/${path}`;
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
