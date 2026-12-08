# btl-frontend

Web app of the Smart Contract Workflow project (course: Lập trình Web nâng cao). React 19, Vite, TypeScript, Ant Design 6.

The base (UI kit, layout, i18n, sign-in, generic CRUD screens) is ported from CodeCash (`github.com/Tunhoclaptrinh/Code-n-Cash`, commit `c667ec4`), built here step by step; see `docs/PHAN_TICH.md` and `CHANGELOG.md`.

```bash
pnpm install
pnpm dev          # http://127.0.0.1:5173, API proxied to http://127.0.0.1:3000
pnpm check        # typecheck, lint, format, tests with the 50% coverage gate, build
pnpm coverage     # tests and coverage report (coverage/)
```

The API is `btl-backend` (`pnpm dev` there, port 3000). Tests never call it: they answer requests with MSW (`src/test/server.ts`).

### Signing with the simulated device

On the signing screen, select a digital signing method and send the request. Open **Open simulated device** to confirm in a separate browser tab with the same assigned signer account. The contract tab polls for the result and advances when Signing records the signature.

## State and access

- Global client state: Redux Toolkit (`src/shared/state`), the session slice (`signInWithPassword`, `completeOAuthLogin`, `refreshSessionThunk`, `signOutSession`, selectors) behind `useSession()`, with cross-tab sign-out sync (`BroadcastChannel` + `storage` event) and single-flight 401 token refresh. Server data: TanStack Query.
- Authentication screens: `/login`, `/register`, `/auth/callback` (OAuth one-time code exchange / fragment cleanup + relative `returnTo` check), `/account` (active session & linked GitHub/Google providers).
- Access: route guard (`navConfig` route permissions), `withPermission` for screens, `<Can>` for parts of a screen; the API checks every call again.

## Layout

```
src/
  features/<area>/   one folder per business area (pages, components, hooks, lib, api)
  shared/            app shell: api client, auth, layout, ui helpers (<Money>, <MoneyInput>), lib
  i18n/, locales/    vi and en, one JSON per namespace
packages/
  ui/                base components, hooks and theme (ported from UniFlow via CodeCash)
  contracts/         types and resource/permission definitions the app reads
  api-client/        typed HTTP client
  config/            shared TypeScript config
```

## For people and AI tools

- `CLAUDE.md` (`AGENTS.md` for other tools): sibling folders, the old web app in `../codecash`, what a feature branch may change, how to port a screen.
- `docs/DOI_CHIEU_CODECASH.md`: which CodeCash screen moves where, who owns it, which service it calls.
- Who does what, day by day: `btl-backend/docs/KICH_BAN_VIBE_CODE.md`.

## Branches

`base` holds the shared base only; `main` holds the base plus the business features. Base changes go
`core/<task>` → `base` → `main` (merge commit `sync: base → main`); features go `feat/<area>-<task>`
→ `main`. Both branches are protected (pull request, one review, CI). Details:
[docs/QUY_TRINH_NHANH.md](docs/QUY_TRINH_NHANH.md).
