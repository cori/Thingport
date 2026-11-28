import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveForgejoModel } from "../src/providers/forgejo/api";

const SHA = "ecdfe1d8114b073a35f9f990fd4cb7a645cd5d90";
const REPO = {
  name: "openscad-designs",
  description: "OpenSCAD designs",
  default_branch: "main",
  owner: { login: "cori", full_name: "Cori", avatar_url: "https://codeberg.org/avatars/cori" },
  topics: ["openscad", "3d-printing"],
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

/** Stubs global fetch; handler() answers each URL, defaulting to a 404. Returns the URLs it was asked for. */
function stubFetch(handler: (url: string) => Response | null): string[] {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = String(input);
    asked.push(url);
    return handler(url) ?? new Response("no such path", { status: 404 });
  });
  return asked;
}

afterEach(() => vi.unstubAllGlobals());

/** The repo metadata answer, and nothing else (contents listings keep the more specific suffix below). */
const withRepoMeta = (more: (url: string) => Response | null) => (url: string) =>
  url.endsWith("/api/v1/repos/cori/openscad-designs") ? json(REPO) : more(url);

describe("forgejo model resolution", () => {
  it("author ids carry the instance host while the display handle keeps the login", async () => {
    stubFetch(
      withRepoMeta((url) => {
        if (url.includes("/contents/benchy?"))
          return json([
            {
              name: "inner.step",
              path: "benchy/inner.step",
              type: "file",
              download_url: "https://codeberg.org/cori/openscad-designs/raw/branch/main/benchy/inner.step",
            },
          ]);
        if (url.includes("/contents/?"))
          return json([
            { name: "benchy", path: "benchy", type: "dir" },
            {
              name: "benchy.3mf",
              path: "benchy.3mf",
              type: "file",
              download_url: "https://codeberg.org/cori/openscad-designs/raw/branch/main/benchy.3mf",
            },
          ]);
        return null;
      }),
    );

    const model = await resolveForgejoModel("codeberg.org/cori/openscad-designs");
    expect(model?.meta.author?.provider).toBe("forgejo");
    expect(model?.meta.author?.externalId).toBe("codeberg.org/cori");
    expect(model?.meta.author?.handle).toBe("cori");
    expect(model?.meta.title).toBe("openscad-designs");
    expect(model?.meta.tags).toEqual(["openscad", "3d-printing"]);
    expect(model?.files.map((file) => [file.path, file.folder])).toEqual([
      ["benchy/inner.step", "benchy"],
      ["benchy.3mf", ""],
    ]);
  });

  it("a commit-scoped id lists at the sha and falls back to /raw/commit/ links", async () => {
    const asked = stubFetch(
      withRepoMeta((url) => {
        if (url.includes(`/contents/big-orange-splot?ref=${SHA}`))
          // no download_url: the raw fallback builds it, under the ref's kind
          return json([{ name: "splot.scad", path: "big-orange-splot/splot.scad", type: "file" }]);
        return null;
      }),
    );

    const model = await resolveForgejoModel(
      `codeberg.org/cori/openscad-designs@commit~${SHA}:big-orange-splot`,
    );
    expect(model?.files).toEqual([
      {
        path: "big-orange-splot/splot.scad",
        name: "splot.scad",
        downloadUrl: `https://codeberg.org/cori/openscad-designs/raw/commit/${SHA}/big-orange-splot/splot.scad`,
        folder: "",
      },
    ]);
    expect(asked.some((url) => url.includes("/contents/"))).toBe(true);
  });

  it("a wide tree stops listing at the request budget instead of walking it all", async () => {
    // 200 sibling dirs holding one file each: unbudgeted this costs 201 listing requests plus the repo's.
    const root = Array.from({ length: 200 }, (_, i) => ({ name: `d${i}`, path: `d${i}`, type: "dir" }));
    const asked = stubFetch(
      withRepoMeta((url) => {
        if (!url.includes("/contents/")) return null;
        const dir = decodeURIComponent(url.split("/contents/")[1].split("?")[0]);
        if (dir === "") return json(root);
        return json([{ name: "lid.scad", path: `${dir}/lid.scad`, type: "file" }]);
      }),
    );

    const model = await resolveForgejoModel("codeberg.org/cori/openscad-designs");
    const listings = asked.filter((url) => url.includes("/contents/")).length;
    expect(listings).toBeGreaterThan(1); // it did traverse
    expect(listings).toBeLessThanOrEqual(61); // root + the 60-request budget, nowhere near 201
    expect(model?.files.length).toBeLessThan(200);
  });

  it("a 429 listing answer is a rate-limit error, not an empty model", async () => {
    stubFetch(
      withRepoMeta((url) =>
        url.includes("/contents/big-orange-splot?") ? json({}, 429) : null,
      ),
    );
    await expect(
      resolveForgejoModel(`codeberg.org/cori/openscad-designs@main:big-orange-splot`),
    ).rejects.toMatchObject({ status: 429 });
  });
});
