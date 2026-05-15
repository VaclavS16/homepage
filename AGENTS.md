# AGENTS.md

## Commands

- Use `pnpm` only; `package.json` has `preinstall: npx only-allow pnpm`, and `pnpm-lock.yaml` is lockfile v9.
- App loop: `pnpm install`, `pnpm dev`, then open `http://localhost:3000`; production check is `pnpm build` then `pnpm start`.
- `pnpm build` runs `next build --webpack`; do not drop `--webpack` unless intentionally changing the Next 16 build mode.
- JS verification: `pnpm lint`, focused tests with `pnpm exec vitest run path/to/file.test.js`, full tests with `pnpm test`, coverage with `pnpm test:coverage`.
- CI shards tests as `pnpm -s exec vitest run --coverage --shard N/4 --pool forks`; use this shape when reproducing shard-only failures.
- Docs use Python 3.13 and `uv`: `uv sync`, `uv run zensical serve`, and CI docs build is `uv run --frozen zensical build --clean`.
- Lint CI runs `pre-commit` before `pnpm run lint`; hooks may reformat Markdown/JS/JSX and organize imports.

## Project Shape

- This is a single-package workspace (`pnpm-workspace.yaml` only includes `.`), not a multi-package monorepo.
- The app is Next.js Pages Router, mostly JS/JSX; entrypoints are `src/pages/index.jsx`, `src/pages/_app.jsx`, and API routes under `src/pages/api`.
- Absolute imports are rooted at `src` via `jsconfig.json` and mirrored in `vitest.config.mjs` (`components`, `utils`, `widgets`, `pages`, `styles`, `test-utils`).
- Runtime YAML config is read from `config/` or `HOMEPAGE_CONFIG_DIR`; missing config files are copied from `src/skeleton`, so default/example config changes usually need `src/skeleton` updates too.
- Config secret substitution only recognizes `{{HOMEPAGE_VAR_*}}` and `{{HOMEPAGE_FILE_*}}` placeholders.
- Tailwind scans only `src/pages`, `src/components`, and `src/widgets`; config-generated class names may need the safelist in `src/pages/_app.jsx`.

## Widgets And Proxies

- New service widgets are registered in both `src/widgets/widgets.js` and `src/widgets/components.js`; keep both lists alphabetical and preserve existing aliases like `hoarder`, `pialert`, `overseerr`, and `unifi_console`.
- A typical widget has `src/widgets/<name>/widget.js`, `component.jsx`, optional `proxy.js`, English labels in `public/locales/en/common.json`, docs in `docs/widgets/services/`, and a `mkdocs.yml` nav entry.
- Client widget API calls should go through `useWidgetAPI` and `/api/services/proxy`; do not call user service APIs directly from browser code or expose configured secrets.
- Proxy access is whitelist-based: use `mappings`, `params`, `optionalParams`, `segments`, or `allowedEndpoints`; unmapped endpoints intentionally return 403.
- Prefer built-in proxy handlers in `src/utils/proxy/handlers`; add a custom `src/widgets/<name>/proxy.js` only when request/auth behavior cannot fit existing handlers.
- Widgets are expected to be read-only, one row, no more than four blocks, minimal API calls, and no widget-level refresh interval override.

## Testing Notes

- Vitest defaults to `environment: "node"`; component tests that render DOM need `// @vitest-environment jsdom`.
- Do not put tests under `src/pages/**`; Next treats files there as routes. Page tests belong under `src/__tests__/pages/**`.
- Widget changes generally need `component.test.jsx` for loading/error/happy path, `widget.test.js` for metadata/mapping shape, and `proxy.test.js` for custom proxies.
- Use `src/test-utils/render-with-providers.jsx`, `create-mock-res.js`, and `widget-config.js` instead of rebuilding test harnesses.
- Test files may place `vi.mock`/`vi.hoisted` before imports; ESLint disables `import/order` only for `src/**/*.test.{js,jsx}` and `src/**/*.spec.{js,jsx}`.

## Runtime And Security

- `/api/*` requests pass through `src/middleware.js` host validation; default allowed hosts are `localhost`, `127.0.0.1`, and `[::1]` on `PORT`.
- Remote access requires exact comma-separated `HOMEPAGE_ALLOWED_HOSTS`; `HOMEPAGE_ALLOWED_HOSTS=*` is supported but documented as unsafe.
- Homepage intentionally does not provide authentication; public deployments must sit behind a reverse proxy or VPN that enforces auth, TLS, and Host header validation.
- Docker builds expect Next standalone output (`output: "standalone"`); the runtime image starts `node server.js` and healthchecks `/api/healthcheck`.
- Kubernetes development helpers live in `k3d/`; run the scripts from that directory (`./k3d-up.sh`, `./k3d-deploy.sh`, or `tilt up`).
