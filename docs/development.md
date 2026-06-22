# Local development

This monorepo has two development profiles. Each profile owns a separate Convex backend; the CLI reads that backend's deployment URLs and injects them into the relevant frontends.

## Quick start

```sh
bun install
bun setup          # choose HQ, standalone, or both
bun dev            # start the last-used profile
```

| Command                | Outcome                                             |
| ---------------------- | --------------------------------------------------- |
| `bun setup hq`         | Configure the Headquarters backend and integrations |
| `bun setup standalone` | Configure an isolated standalone backend            |
| `bun dev hq`           | Run HQ, its Convex backend, and the sponsor portal  |
| `bun dev standalone`   | Run the standalone admin, backend, and portal       |
| `bun doctor`           | Validate the configured local profiles              |
| `bun doctor --remote`  | Also validate remote Convex configuration           |

Setup is idempotent. In an interactive terminal it prompts for missing values; in non-interactive environments every required value must already exist remotely or be supplied through the process environment. Missing values are reported together and setup fails.

## Profile boundaries

| Profile    | Convex directory                  | Backend environment                  | Portal branding                             |
| ---------- | --------------------------------- | ------------------------------------ | ------------------------------------------- |
| HQ         | `convex/`                         | `.env.local`                         | `apps/sponsor-portal/.env.hq.local`         |
| Standalone | `apps/standalone-sponsor/convex/` | `apps/standalone-sponsor/.env.local` | `apps/sponsor-portal/.env.standalone.local` |

HQ and standalone must not use the same `VITE_CONVEX_URL`. The CLI checks this before starting either stack. Each developer should use private Convex development deployments rather than sharing one deployment across the team.

The backend `.env.local` files are written by Convex and contain `CONVEX_DEPLOYMENT`, `VITE_CONVEX_URL`, and `VITE_CONVEX_SITE_URL`. Portal branding files contain only organisation-facing configuration. The CLI always takes deployment URLs from the selected backend rather than duplicating them into portal files.

The canonical profile definitions live in `scripts/profiles.ts`. Setup, doctor, and process launch all consume that manifest so required configuration and launched processes cannot drift apart.

## Headquarters integrations

HQ setup configures its server-side integrations on the selected Convex deployment. To inspect or reconcile them directly:

```sh
bun run set-convex-env --dry-run
bun run set-convex-env --host hq
bun run auth google
```

The OAuth helper uses a loopback callback with state and PKCE validation. Secrets are masked during interactive entry and are never echoed in generated commands.

## Standalone bootstrap

Set `BOOTSTRAP_WCA_USER_ID` to the numeric WCA user ID that may create the first administrator. Sign in to the standalone admin with that WCA account; subsequent administrators are managed from the UI.

## CI and verification

CI supplies placeholder public Convex URLs while building. It does not depend on developer `.env.local` files.

```sh
bun run check       # format, lint, typecheck, tests
bun run build:all   # production builds for every frontend
```

See [Sponsorship platform](./sponsorship-platform.md) for the shared package and host boundaries.
