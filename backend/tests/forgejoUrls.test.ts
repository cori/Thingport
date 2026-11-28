import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  extraForgejoHosts,
  forgejoModelUrl,
  isForgejoHost,
  parseForgejoExternalId,
  parseForgejoModelUrl,
} from "../src/providers/forgejo/urls.generated";

const EXTRA = "THINGPORT_FORGEJO_HOSTS";

const SHA = "ecdfe1d8114b073a35f9f990fd4cb7a645cd5d90";

describe("forgejo urls", () => {
  const previous = process.env[EXTRA];
  beforeEach(() => {
    delete process.env[EXTRA];
  });
  afterEach(() => {
    if (previous === undefined) delete process.env[EXTRA];
    else process.env[EXTRA] = previous;
  });

  it("kept ids round-trip through their model link", () => {
    for (const id of [
      "codeberg.org/cori/openscad-designs",
      "codeberg.org/cori/openscad-designs@main:enclosure",
      `codeberg.org/cori/openscad-designs@${SHA}:enclosure/lid.scad`,
      "codeberg.org/cori/openscad-designs@main:enclosure/lid.scad",
    ]) {
      expect(parseForgejoModelUrl(forgejoModelUrl(id))).toEqual({ externalId: id });
    }
  });

  it("a commit-scoped link parses, and its kept id links back under /src/commit/", () => {
    const commitScopedId = `codeberg.org/cori/openscad-designs@${SHA}:enclosure/lid.scad`;
    expect(
      parseForgejoModelUrl(
        `https://codeberg.org/cori/openscad-designs/src/commit/${SHA}/enclosure/lid.scad`,
      ),
    ).toEqual({ externalId: commitScopedId });
    expect(forgejoModelUrl(commitScopedId)).toBe(
      `https://codeberg.org/cori/openscad-designs/src/commit/${SHA}/enclosure/lid.scad`,
    );
  });

  it("scoped ids keep their ref and path; plain ids are host/owner/repo only", () => {
    expect(parseForgejoExternalId("codeberg.org/a/b")).toEqual({
      host: "codeberg.org",
      owner: "a",
      repo: "b",
      ref: null,
      path: null,
    });
    expect(parseForgejoExternalId("codeberg.org/a/b@main:c/d.scad")).toEqual({
      host: "codeberg.org",
      owner: "a",
      repo: "b",
      ref: "main",
      path: "c/d.scad",
    });
  });

  it("refuses ids of hosts nothing recognizes", () => {
    expect(parseForgejoExternalId("evil.example/cori/openscad-designs")).toBeNull();
  });

  it("an admin's THINGPORT_FORGEJO_HOSTS extends recognition to self-hosted instances", () => {
    expect(isForgejoHost("forge.407.lol")).toBe(false);
    expect(extraForgejoHosts()).toEqual([]);

    process.env[EXTRA] = "forge.407.lol, git.internal ";
    expect(extraForgejoHosts()).toEqual(["forge.407.lol", "git.internal"]);
    expect(isForgejoHost("forge.407.lol")).toBe(true);
    expect(isForgejoHost("git.internal")).toBe(true);
    // Subdomains of an allowed host count, like the static hosts'.
    expect(isForgejoHost("files.forge.407.lol")).toBe(true);
    // But a look-alike never does.
    expect(isForgejoHost("fake-forge.407.lol")).toBe(false);

    expect(parseForgejoExternalId("forge.407.lol/cori/openscad-designs")).not.toBeNull();
    expect(forgejoModelUrl("forge.407.lol/cori/openscad-designs")).toBe("https://forge.407.lol/cori/openscad-designs");
  });
});
