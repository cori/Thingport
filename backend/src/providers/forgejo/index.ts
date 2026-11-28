// Forgejo's import on the shared pipeline: every importable file the link scopes to comes down with
// kit.downloadFile, and the pipeline keeps a generator script (.scad etc.) as a SUPPORTING file beside the
// model, so a hosted parametric design stays regenerable from the script customizer.

import { HttpError } from "../../utils/fileUtils";
import type { NewPlateInput } from "../../services/printCreation";
import type { ProviderDetails, SourcedImport } from "../types";
import { detailsOf } from "../details";
import { resolveForgejoModel, type ForgejoModel } from "./api";

const MISSING = "This repository (or the place in it) could not be found on its Forgejo host, or isn't public.";
const NO_FILES =
  "There is nothing importable at that location — no printable files (3MF, STL, STEP...) and no generator scripts (.scad).";

/** Read through the forge's public API, so no sign-in; a repo's link metadata from the repository itself and its
 *  files from the contents listing, each downloaded once. */
export const forgejoImport: SourcedImport<null, ForgejoModel> = {
  requireAuth: async () => null,
  resolveModel: (externalId) => resolveForgejoModel(externalId),
  mapError: async (_userId, err) => err,
  missingMessage: MISSING,
  noFilesMessage: NO_FILES,
  async downloadModel(_target, model, _auth, _requestedProfileId, kit) {
    // Scripts too: a design may sit in the repo as its .scad alone, to be rendered by the script customizer.
    const wanted = model.files.filter((file) => kit.isImportableFile(file.name));
    if (!wanted.length) throw new HttpError(400, NO_FILES);
    const results = await Promise.all(
      wanted.map((file) =>
        kit.downloadFile(file.downloadUrl, file.name).then((result) => ({ result, folder: file.folder })),
      ),
    );
    const downloaded = results.flatMap(({ result, folder }): NewPlateInput[] =>
      result !== null && "input" in result ? [{ ...result.input, folder }] : [],
    );
    if (!downloaded.length && results.some(({ result }) => result !== null && "rateLimited" in result)) {
      throw new HttpError(429, "The forge rate-limited a file download. Wait a bit, then retry the same import.");
    }
    return downloaded;
  },
};

export const forgejoDetails: ProviderDetails = {
  read: async (_userId, externalId) => detailsOf(await forgejoImport.resolveModel(externalId, null)),
  missingMessage: MISSING,
};
