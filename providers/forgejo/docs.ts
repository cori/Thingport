import type { ProviderDocs } from "../_lib/types";

export default {
  summary: "public repos import with no setup.",
  about:
    "A community-run Git forge, forked from Gitea in 2022 and developed by the non-profit Codeberg e.V. Codeberg is its flagship public instance, and the same software runs on countless self-hosted servers.",
  description:
    "Import models straight from a Forgejo repository — a whole repo, a directory in it, or one file. Self-hosted instances work too: an admin lists them in THINGPORT_FORGEJO_HOSTS.",
  highlight: {
    title: "Your own forge counts as a provider",
    text: "Thingport knows Codeberg out of the box; point THINGPORT_FORGEJO_HOSTS at your self-hosted Forgejo (comma-separated hosts) and its repos import by link like any other site.",
  },
  signIn: "None (public repos)",
} satisfies ProviderDocs;
