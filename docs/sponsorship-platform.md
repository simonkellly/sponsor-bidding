# Sponsorship platform

The sponsorship system has one shared implementation and two deployable hosts.

```text
packages/sponsorship/        auction component, contracts, domain logic, shared UI
packages/ui/                 shared UI primitives and theme
convex/sponsorship/          Headquarters host adapters
apps/standalone-sponsor/     isolated admin and Convex host
apps/sponsor-portal/         sponsor-facing frontend used by either host
```

## Host contract

The portal does not import either host's generated Convex API. It calls stable function references exported by `@si/sponsorship/api/portal`, plus the host endpoints for authentication, impersonation, and competition snapshot refresh. Contract tests assert that both hosts expose those paths.

Each host validates its own identities and authoritative competition data before delegating auction operations to the shared component. Component document IDs remain opaque strings at the host boundary; host table IDs retain their generated Convex `Id` types.

A portal deployment selects its host only through `VITE_CONVEX_URL` and `VITE_CONVEX_SITE_URL`.

## Local development

Use the profile CLI rather than copying deployment URLs between applications:

```sh
bun setup hq
bun dev hq

bun setup standalone
bun dev standalone
```

Both profiles use portal port 5174, so run one complete profile at a time. Branding is configured independently in `.env.hq.local` and `.env.standalone.local`; deployment URLs always come from the selected backend environment.

## Standalone environment

The standalone host needs:

- `SITE_URL` and `SPONSOR_SITE_URL` for the admin and portal origins.
- `AUTH_WCA_ID` and `AUTH_WCA_SECRET` for administrator sign-in.
- `SERVICE_WCA_ID`, `SERVICE_WCA_SECRET`, and `SERVICE_WCA_REFRESH_TOKEN` for authoritative WCA competition data.
- `BOOTSTRAP_WCA_USER_ID` for the first administrator.
- `SPONSOR_BETTER_AUTH_SECRET` for sponsor sessions.
- `RESEND_API_KEY`, `SPONSOR_EMAIL_FROM`, and `SPONSOR_SUPPORT_EMAIL` for sponsor OTP email.
- `ORGANISATION_NAME` for public branding.

`SERVICE_WCA_ACCESS_TOKEN` may be used temporarily during local development. `WCA_BASE_URL` is optional for staging.

## Headquarters host

Headquarters exposes thin adapters under `convex/sponsorship/`. Authorization and HQ competition lookups stay in the host; auction state, sponsor records, bidding, and shared notification behavior live in the component.

Headquarters email branding uses `SPONSOR_ORGANISATION_NAME` and `SPONSOR_SUPPORT_EMAIL` rather than embedding organisation-specific copy in the package.

## Deployment and verification

Deploy the sponsor portal once per organisation using that organisation's Convex URLs. Deploy `apps/standalone-sponsor` only for organisations that do not use Headquarters. Both frontend applications include SPA rewrites for direct navigation.

Before merging or deploying:

```sh
bun run check
bun run build:all
```
