# <img src="../assets/providers/forgejo.svg" alt="" width="36" height="36" align="absmiddle"> Forgejo

Forgejo is a community-run Git forge, forked from Gitea in 2022 and developed by the non-profit Codeberg e.V.
[Codeberg](https://codeberg.org) is its flagship public instance, and the same software runs on countless
self-hosted servers — Thingport knows Codeberg out of the box, and an admin can add their own instances.

| At a glance    |                                                                                 |
| -------------- | ------------------------------------------------------------------------------- |
| Sign-in        | None (public repositories)                                                      |
| Thingport Grab | Optional on Codeberg -- self-hosted instances import server-side regardless      |
| FlareSolverr   | Not needed                                                                      |
| Imports        | A whole repository, a directory inside one, or a single file                    |

## What comes in

- Every importable file the link scopes to: a whole repo, the contents of a directory, or one file — at any
  branch, tag, or commit (`/src/branch/...`, `/src/tag/...`, `/src/commit/...` links all work, and the import
  stays pinned to exactly the revision you linked).
- A `.scad` (or other generator script) comes along as the model's source, so the script customizer can
  regenerate the model with its sliders and fields.
- The repository's name, description, topics (as tags) and owner; the author's avatar and profile page.

## Setup

Nothing to connect for public repos on Codeberg: Forgejo shows as connected in **Configuration → Providers**
for everyone. The server asks the forge's public API for the repository and its file listing, then downloads
each file once — no account and no key involved.

Private repositories are out of scope.

## Your own forge (self-hosted)

A self-hosted Forgejo (or an API-compatible Gitea) instance works too. An admin lists its hosts on the server:

```bash
THINGPORT_FORGEJO_HOSTS=forge.example.com,git.example.org
```

Repos on those hosts then import by link exactly like Codeberg's. The list is the server's authorization
boundary: Thingport only ever calls the hosts it is given this way.

Note that the instance must be publicly reachable from the Thingport server — the shared download path refuses
private, loopback and `.local` destinations, so a LAN-only forge can be listed and linked but its files never
download.
