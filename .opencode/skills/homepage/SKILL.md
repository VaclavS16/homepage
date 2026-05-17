---
name: homepage
description: "Homepage/gethomepage docs, custom widget/vydget, service widget, info widget, src/widgets, services.yaml, useWidgetAPI, proxy handler: Use when answering or implementing anything in the Homepage app, especially widget development, configuration, docs, proxies, tests, or runtime behavior."
compatibility: opencode
metadata:
  audience: developers
  workflow: development
---

# Homepage Expert

Use this skill as the project expert for the Homepage application in this repository.

Always ground Homepage answers and implementation work in the local documentation and the current codebase. Do not rely on memory alone when the answer can be checked in `docs/`, `mkdocs.yml`, or source files.

## When To Use

- The user mentions Homepage, gethomepage, dashboard configuration, `services.yaml`, `settings.yaml`, `bookmarks.yaml`, `docker.yaml`, or `kubernetes.yaml`.
- The task involves custom widgets, service widgets, info widgets, `src/widgets`, `useWidgetAPI`, proxy handlers, widget metadata, widget tests, or widget documentation.
- The task involves building, serving, editing, or publishing the documentation in `docs/`.
- The task involves Homepage install/runtime behavior, Docker, Kubernetes, host validation, config loading, translations, or troubleshooting.
- The user asks in Czech or English about a "widget", "vydget", "custom widget", "docs", "dokumentace", or "konfigurace" in this repository.

## Core Rule

Before giving a substantive answer or editing code for Homepage-specific work:

1. Search the local documentation with `Grep` or targeted `Read` calls.
2. Read the relevant docs page or source file before making claims.
3. Prefer current repository behavior over assumptions.
4. Mention the relevant source paths in the response when useful.

If documentation and code disagree, treat the code as the implementation truth and call out the docs mismatch.

## Documentation Map

Start with these files depending on the task:

- Documentation build/dev: `README.md`, `pyproject.toml`, `uv.lock`, `mkdocs.yml`, `.github/workflows/docs-publish.yml`.
- Widget overview: `docs/widgets/authoring/index.md`.
- Custom widget tutorial: `docs/widgets/authoring/tutorial.md`.
- Widget component patterns: `docs/widgets/authoring/component.md`.
- Widget metadata and endpoint whitelist: `docs/widgets/authoring/metadata.md`.
- Proxy handlers and custom proxies: `docs/widgets/authoring/proxies.md`.
- Widget API calls: `docs/widgets/authoring/api.md`.
- Translations and formatting helpers: `docs/widgets/authoring/translations.md`.
- Service widget docs examples: `docs/widgets/services/`.
- Info widget docs examples: `docs/widgets/info/`.
- Runtime configuration: `docs/configs/`.
- Installation/deployment: `docs/installation/`.
- Troubleshooting: `docs/troubleshooting/index.md`.

Use `mkdocs.yml` to confirm whether a docs page is in the navigation. When adding a new docs page, add it there in the right section.

## Homepage Repository Facts

- This is a Next.js Pages Router app using mostly JS/JSX.
- Use `pnpm`, not npm or yarn, for JavaScript commands.
- App dev loop: `pnpm install`, `pnpm dev`, open `http://localhost:3000`.
- Production app check: `pnpm build`, then `pnpm start`.
- Docs use Python 3.13 and `uv`: `uv sync`, `uv run zensical serve`, `uv run --frozen zensical build --clean`.
- Docs build output goes to `site/`, which is ignored.
- Config files live under `config/` or `HOMEPAGE_CONFIG_DIR`; missing config files are copied from `src/skeleton`.
- Secret substitution only recognizes `{{HOMEPAGE_VAR_*}}` and `{{HOMEPAGE_FILE_*}}` placeholders.
- Tailwind scans only `src/pages`, `src/components`, and `src/widgets`; config-generated classes may need safelisting in `src/pages/_app.jsx`.

## Widget Development Workflow

For a new or changed service widget, inspect existing widgets first and follow the nearest established pattern.

Typical files:

- `src/widgets/<name>/widget.js`
- `src/widgets/<name>/component.jsx`
- `src/widgets/<name>/proxy.js` only when built-in proxy handlers cannot fit the API
- `src/widgets/<name>/component.test.jsx`
- `src/widgets/<name>/widget.test.js`
- `src/widgets/<name>/proxy.test.js` when a custom proxy exists
- `public/locales/en/common.json`
- `docs/widgets/services/<name>.md`
- `mkdocs.yml`

Registration rules:

- Register widget metadata in `src/widgets/widgets.js`.
- Register the component in `src/widgets/components.js`.
- Keep both lists alphabetical.
- Preserve existing aliases such as `hoarder`, `pialert`, `overseerr`, and `unifi_console`.

Design and behavior rules:

- Widgets should be read-only.
- Widgets should be one row and no more than four blocks.
- Minimize API calls.
- Do not add widget-level refresh interval overrides.
- Use `<Container>` and `<Block>` for standard service widget layout unless an existing comparable widget justifies another pattern.
- Use `useWidgetAPI`; browser code must not call user service APIs directly or expose configured secrets.
- Add English labels to `public/locales/en/common.json`; other languages go through Crowdin.

Proxy and security rules:

- Prefer built-in handlers in `src/utils/proxy/handlers`.
- Add `src/widgets/<name>/proxy.js` only when request/auth behavior cannot fit an existing handler.
- Proxy access is whitelist-based. Use `mappings`, `params`, `optionalParams`, `segments`, or `allowedEndpoints` as appropriate.
- Unmapped endpoints intentionally return 403; do not bypass this with broad arbitrary endpoint forwarding.
- Never expose secrets to client-side code.

## Testing Expectations

- Component tests that render DOM need `// @vitest-environment jsdom`.
- Do not put tests under `src/pages/**`; Next treats files there as routes.
- Page tests belong under `src/__tests__/pages/**`.
- New or updated widgets generally need loading/error/happy path coverage in `component.test.jsx`.
- Widget metadata/mapping changes generally need `widget.test.js`.
- Custom proxies need `proxy.test.js` covering request construction, response mapping, and error pathways.
- Prefer project test utilities such as `src/test-utils/render-with-providers.jsx`, `create-mock-res.js`, and `widget-config.js`.

Useful commands:

- Focused widget/component test: `pnpm exec vitest run src/widgets/<name>/<file>.test.jsx`
- Focused widget metadata test: `pnpm exec vitest run src/widgets/<name>/widget.test.js`
- Lint: `pnpm lint`
- Full tests: `pnpm test`

## Answering Workflow

When the user asks how something works:

1. Identify the exact area: docs, config, widget, proxy, API route, runtime, Docker, Kubernetes, tests, or translations.
2. Search/read the relevant docs first.
3. If implementation details matter, inspect source files next.
4. Answer concisely in the user's language.
5. Include exact commands or paths, not vague directions.

When the user asks to implement or fix something:

1. Inspect relevant docs and nearest existing code patterns.
2. Make the smallest correct change.
3. Add or update tests when behavior changes.
4. Update docs and `mkdocs.yml` for new widgets or user-facing behavior.
5. Run focused verification with `pnpm` or docs verification with `uv` when feasible.

## Quick Reference

- Serve docs locally: `uv sync`, then `uv run zensical serve`.
- Build docs: `uv run --frozen zensical build --clean`.
- App dev server: `pnpm dev`.
- App build: `pnpm build`.
- Widget API hook: `useWidgetAPI(widget, endpoint, params)`.
- Standard widget UI: `Container` plus `Block`.
- Standard service widget docs location: `docs/widgets/services/<name>.md`.
