# Local development

This monorepo supports two **dev profiles**. Each profile uses its own Convex backend (distinct `VITE_CONVEX_URL`). The unified CLI injects deployment URLs at dev time — you never copy URLs into portal env files.

## Quick start

```sh
bun install
bun setup          # choose HQ, standalone, or both
bun dev            # start last-used profile (or prompt)
```

| Command | Outcome |
| --- | --- |
| `bun setup` | Choose HQ, standalone, or both (interactive) |
| `bun setup hq` | Fully configured HQ deployment and integrations |
| `bun setup standalone` | Independent standalone deployment |
| `bun dev` | Start the last-used profile |
| `bun dev hq` | HQ backend, HQ UI (:5173), sponsor portal (:5174) |
| `bun dev standalone` | Standalone backend, admin UI (:5175), portal (:5174) |

Aliases: `setup:hq`, `setup:standalone`, `dev:hq`, `dev:standalone`. For a single process only, use `dev:frontend` or `dev:backend`.

## Who uses which profile?

- **HQ only** — SI internal contributors working on Headquarters.
- **Standalone only** — partner orgs or contributors who never touch HQ integrations.
- **Both** — developers who switch stacks locally. Run `bun setup` once for each profile; setup is idempotent and skips completed steps.

Each developer needs **their own private Convex deployments** for each profile they use. Do not share dev deployments across the team.

## Separate Convex backends (required)

| Profile | Convex directory | Backend env (source of truth for URLs) | Portal branding file |
| --- | --- | --- | --- |
| HQ | `convex/` (repo root) | `.env.local` | `apps/sponsor-portal/.env.hq.local` |
| Standalone | `apps/standalone-sponsor/` | `apps/standalone-sponsor/.env.local` | `apps/sponsor-portal/.env.standalone.local` |

HQ and standalone must **not** share the same `VITE_CONVEX_URL`. Preflight checks (run automatically before `bun dev`) fail if both profiles point at the same backend.

Suggested Convex project names when linking: `si-headquarters`, `si-standalone-sponsor`.

## Environment model

**Backend `.env.local`** — written by `convex dev`; holds `CONVEX_DEPLOYMENT`, `VITE_CONVEX_URL`, and `VITE_CONVEX_SITE_URL`.

**Portal/admin branding files** — organisation name, logo, support email, currency brackets. Setup seeds missing keys from `.example` files. Deployment URLs in these files are ignored; the CLI injects URLs from the backend env when starting dev servers.

**Convex server env** — integrations (Google, WCA, Canva, Discord, email, etc.) live on the deployment via `set-convex-env`. HQ setup requires all of them; standalone setup does not.

Profile definitions live in `scripts/profiles.ts`. The same manifest owns each profile's processes and required server configuration, so setup, doctor, and dev cannot drift independently. Child processes receive deployment URLs through their launch environment.

## Preflight

`bun dev` runs local preflight checks before starting processes. Setup always reconciles and validates remote Convex configuration. In non-interactive environments, required values must already exist remotely or be supplied as environment variables; setup fails with the complete missing-input list instead of reporting false success.

For manual validation:

```sh
bun doctor                  # auto-detect configured profiles
bun doctor --profile all    # when switching between stacks
bun doctor --remote         # also check Convex server env and paired CLI token
```

## HQ integrations

HQ service OAuth and staff auth are configured during `bun setup hq` via the Convex env wizard:

```sh
bun run set-convex-env --dry-run   # list required vars
bun run set-convex-env --host hq   # interactive wizard
bun run auth google                # after wizard
```

See [README.md](../README.md) for Google, WCA, Canva, and Discord OAuth details.

## Standalone bootstrap

During `bun setup standalone`, set `BOOTSTRAP_WCA_USER_ID` to your numeric WCA user ID. Sign in to the standalone admin (`:5175`) with that WCA account to create the first administrator.

## Switching stacks

1. Stop the running dev stack (Ctrl+C).
2. Start the other: `bun dev hq` or `bun dev standalone`.
3. Both stacks use sponsor portal port **5174** — do not run both portal dev servers at once.

## CI builds

CI does not use gitignored `.env.local` files. Public placeholder URLs come from committed `apps/sponsor-portal/.env.hq` / `.env.standalone` and workflow `VITE_*` env vars.

## Further reading

- [Sponsorship platform architecture](./sponsorship-platform.md)
- [Plugin boundaries](./plugins.md)
