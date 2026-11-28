// GENERATED from providers/forgejo/manifest.ts by scripts/sync-providers.mjs. Don't edit it here:
// change providers/ and run npm run providers:sync.
import type { ProviderManifest } from "../_lib/types.generated";

export default {
  id: "forgejo",
  name: "Forgejo",
  order: 24,
  // The software's own site; repositories live on any instance of it (Codeberg is the flagship public one).
  site: "https://forgejo.org",
  docsSlug: "forgejo",
  // Static recognition covers public Forgejo instances; a self-hosted one is added by the instance admin with
  // THINGPORT_FORGEJO_HOSTS (comma-separated), which this provider's urls.ts reads (see providers/forgejo/urls.ts).
  hosts: ["codeberg.org"],
  brand: {
    logo: {
      color: "#FB923C",
      path: "M16.7773 0c1.6018 0 2.9004 1.2986 2.9004 2.9005s-1.2986 2.9004-2.9004 2.9004c-1.0854 0-2.0315-.596-2.5288-1.4787H12.91a4.2301 4.2301 0 0 0-4.2649 4.195l-.0007 2.1175a7.0759 7.0759 0 0 1 4.148-1.4205l.1176-.001 1.3385.0002a2.9004 2.9004 0 0 1 2.5288-1.4788c1.6018 0 2.9004 1.2986 2.9004 2.9005s-1.2986 2.9004-2.9004 2.9004-2.9004-1.2986-2.9004-2.9004H12.91l-.0005 2.0862a7.0894 7.0894 0 0 1-.0009 1.0624l.0001.0003c.0248 1.8934 1.5807 3.449 3.474 3.449 1.9197 0 3.474-1.557 3.474-3.4775v-2.0866a2.8967 2.8967 0 0 1-1.4771-2.5264h1.3222c2.3322 0 4.2272-1.8718 4.2649-4.1949l.0008-2.0866 2.527 1.4778c.8826.4973 1.4787 1.4434 1.4787 2.5287 0 1.6019-1.2986 2.9005-2.9004 2.9005v1.3223h1.5782c1.9197 0 3.4741-1.5571 3.4741-3.4773v-4.1417a5.7941 5.7941 0 0 0-1.6858-4.09l-1.0637-1.0637a5.794 5.794 0 0 0-4.0903-1.6858H16.7772v.0001zm4.2648 2.9004a2.1645 2.1645 0 0 1 2.1646 2.1645 2.1645 2.1645 0 0 1-2.1646 2.1646 2.1645 2.1645 0 0 1-2.1645-2.1646 2.1645 2.1645 0 0 1 2.1645-2.1645zm0 8.6856c.5989 0 1.0823.4834 1.0823 1.0823s-.4834 1.0823-1.0823 1.0823-1.0822-.4834-1.0822-1.0823.4834-1.0822 1.0822-1.0822z",
    },
    accent: "#FB923C",
  },
  // Public repos need no sign-in and no key; private ones are out of scope here.
  signIn: "none",
  auth: [],
  modelNoun: "models",
  helpers: { grab: "none", flaresolverr: "none" },
  capabilities: {
    collections: false,
    likes: false,
    profiles: false,
    paidModels: false,
    ownLists: "signIn",
    // A repo carries no site category: its topics become tags instead.
    categoryIds: "none",
    trending: false,
  },
  examples: {
    model: "https://codeberg.org/example-owner/openscad-box",
    list: "https://codeberg.org/explore/repos",
    browse: "https://codeberg.org/explore/repos",
  },
  errorCodes: {},
  // Grab can import on Codeberg's pages (its origin is a fixed pattern); self-hosted instances stay outside Grab:
  // the host list is dynamic (THINGPORT_FORGEJO_HOSTS), so no origins for them can be requested — but every import
  // works server-side regardless, Grab or not.
  extension: { site: "optional", origins: ["*://codeberg.org/*", "*://*.codeberg.org/*"] },
} as const satisfies ProviderManifest;
