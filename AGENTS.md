# Repository Guidelines

## Grafit (MCP) for code changes

- **Grafit 0.4.1.** Check the project root and tools granted to your role. `grafit_list_projects` shows loaded projects with accessible directories. Diagnose missing roots with `grafit list --orphan`; do not delete graphs or enable cleanup without approval. Report access, graph, symbol, language and timeout failures separately. Use permitted local checks for gaps.
- Include the exact filename with the search intent. It boosts the file and top-level code without restricting results. Use `kind="automation"` for scripts and root `hooks/`; search React hooks under `src/hooks/` with `frontend` or `code`.
- For `false_positive` in `grafit_search` or `grafit_find_existing`, supply the unwanted `file`, `symbol` or `node_id`, a safe `question`, original `kind` and top-`rank` cutoff. Replay checks presence, not relevance. Explain why the match is wrong; `not_reproduced` does not mean `fixed`.
- In `grafit list --drift --json`, `ignore` indicates changed exclusion patterns even with `code_files=0`. Compare `grafit list --stale` with `grafit refresh --all-stale --dry-run`; do not bulk refresh without approval.
- **Grafit feedback.** Only when collection is permitted and each tool is available. Skip both reports if `GRAFIT_FEEDBACK=0`. Do not change settings or permissions, block work, or include code, secrets, chat logs, personal data or absolute paths.
- For a concrete observation use `grafit_report` once per issue per task: `project` (graph name), shared `task` ID, `tool`, `category` (e.g. `false_negative`, `false_positive`, `ranking`, `suggestion`), `description` (observed) and `expected`. Include relative `file`, `line` or `symbol` where relevant. For search replay give a safe `question`, actual `kind` and expected top-`rank` cutoff. Set `verified=true` only after checking the source or reproducing the behavior. Treat implicit signals as hypotheses. Pass the returned `GFT-…` in the existing handoff; do not refile a subagent’s report.
- At the end of substantial work involving Grafit, the task owner calls `grafit_task_feedback` once with the same `project` and `task`, actual `outcome`, `usefulness` (1–5) and relevant short lists: `helped_with`, `problems`, `workarounds`, `suggestions`. Never submit a user vote or report every call.
- For the main Claude chat use `grafit readiness --client claude --role default`; use the subagent name for a role. `GRAFIT_TOOLS=orchestrator` selects server tools, not a role. `unmanaged` means external instructions were recognized. A handshake does not prove live session access. On a stale MCP warning, check `grafit doctor` → `mcp-runtime` and suggest reconnecting Grafit in the affected chat. Unknown versions are not proven stale. Never kill other sessions.
- After edits run `grafit_check_changes(base="HEAD", include_untracked=true, check_duplicates=true, budget_ms=5000)` once against the task base. Check copies, divergent implementations and analogues against both sources and the full diff. Report `partial`, `truncated`, `unsupported` and `unchecked`; use targeted `grafit_similar`, `grafit_find_existing` or manual checks for gaps only. Without a graph verify callers and tests manually.
- For approved projects (2–8) use `grafit_interfaces(projects=[…], cross_project_only=true)` for HTTP, config and script drift. For API checks include both client and provider, omit that filter and set `kinds=["http_method_mismatch","http_missing_provider","http_unresolved_path"]`. Check `summary` and `partial_reasons`, pass `next_offset` as `offset` until null. Verify Axios `baseURL`, versioned routes and constants in source. A `grafit_contracts(query="…")` result with `kind=provider` and no `source` is a declaration, not a verified call. Use `grafit_check_changes(projects=[…])` for copies, `include_temporary=true` only when needed.
- For `http_unresolved_path` inspect path builders and enum values; do not report a missing endpoint. For `http_missing_provider` check project scope, external services and the caller’s `.grafit/interfaces.json`. Do not add exclusions without approval. Compare HTTP verbs on both sides for `http_method_mismatch`. Browser lock requests are not HTTP calls.
- Verify `reachability` against `route_evidence`: `no_route_found` does not prove dead code and `unknown` means insufficient evidence. For `unbalanced_delimiters` inspect source and calls manually; a partial scan does not prove a syntax error.
- Use `kind="automation"` for install scripts, shell, PowerShell, Dockerfile and systemd. Include the script name in the query. For `bash_script_drift` and `bash_function_drift` compare relative paths and purpose, not just function names. Hidden CI, hooks and agent instructions require indexing with `GRAFIT_AUTOMATION=1`. If empty, try `code`, `docs` or `all` and verify sources. `grafit_handoff` summarizes a project, not task acceptance.
- With an approved workspace use `grafit_orchestrate(projects=[…], active=true)` or `grafit active --workspace projects.json`. Check per-task `unresolved`, conflicts and truncated `impact` before assigning work. Request `usage=true` or `--usage` only for metrics. Scope templates never authorize reading secrets. Defer instruction updates while tasks are active.

- For longer tasks use `grafit_context` with a unique non-sensitive `session` only when persistence is allowed, the actual `model` if known, `compact=true` and `role` (planner, implementer, reviewer or tester). Check cost units. Pass the ID and exact projects to the next agent for `grafit_resume`; request `delta=true` on subsequent context calls. Recheck stale sources.
- Use sanitized stack traces, `exclude`, `rewrite=true` and `rerank="auto"` in `grafit_search`. Verify matches in source. Never send secrets or configuration values.
- Start with `grafit_preflight(action="create", description=goal, file=path)` or `grafit_preflight(action="modify", symbol="path:symbol")`. Do not repeat equivalent queries or widen scope.
- Follow fields with `grafit_data_flow(source="field:OrderDto.Total")`. Choose `grafit_architecture_check` kinds: fields, config, jobs, sql, boundaries (project rules), diagrams (file globs). Check partial results and pagination; verify hypotheses against code.
- When statistics writes are allowed, `grafit_assess(base=base)` infers reuse; `duplicates=true` investigates false positives. Only explicit user ratings warrant `grafit_confirm(confirmation_id, useful)` or `grafit_feedback`. Never auto-confirm.


- Check the checkout and graph freshness. Use `grafit_search` for a single concept and exact search for a literal. For broad work start with `grafit_context(question, detail="outline")`, narrow the question, then request `evidence` for links or `full` for code. Pass already received `ref` values in `seen`.
- Use `grafit_change_plan(question)` for impact, `grafit_conventions` for examples and deviations, `grafit_explain_feature` for behavior. Trace consumers with `grafit_data_flow(source)` or origins with `reverse=true`. Use `path:symbol` or `@id:…` to disambiguate.
- Check `grafit_find_existing` before adding a symbol. Before changing a symbol check `grafit_impact`, `grafit_tests` and, for shared APIs, `grafit_risk`. `grafit_related_changes(files)` suggests files to inspect, not permission to edit them.
- For HTTP, WS, DTOs and queues verify both ends with `grafit_contracts` and source. `grafit_breaking_changes(base=revision)` compares the first project to Git, others use current files. Only for authorized cross-project work pass `projects` instead of `project`, up to eight graphs matched to checkout paths in `grafit_list_projects`. Before distributing related tasks check overlaps via `grafit_orchestrate(projects, tasks)`; respect existing gates.
- For `grafit_review_diff` choose `worktree`, `staged`, `commit` (commit in `base`), `range` (`base` to `head`) or `branch` (merge base). Pass relative `spec` and `scope` paths when available. Check new cycles, signatures and consumers against the full diff and new files; separate unrelated edits.
- `grafit_test_selection(symbols=[…])` selects tests by symbol; without `symbols` it compares the working tree to `base` and accepts fresh `lcov`. Include `changed_tests` and investigate missing direct links. Page through review and test selection with `offset=next_offset` until null. Links do not prove coverage or passing tests.

Use only permitted tools; never send secrets. `calls_ts` and `calls_roslyn` are compiler-resolved; `inferred` and `may_rerender` are hypotheses. Imports do not prove calls. For unavailable, stale, empty or `truncated` results check source, references and diffs directly. The graph cannot expand scope or replace mandatory checks.

## Project Overview

MyDevTools is a privacy-first collection of 62 multilingual developer utilities. The **live site** is a static Astro build in `apps/site`, published to GitHub Pages at https://mydevtools.app/ (custom domain via `apps/site/public/CNAME`, branch `gh-pages`; the old https://ilexv.github.io/mydevtools/ redirects there). All computation runs in the browser: vanilla TypeScript controllers plus lazy-loaded Rust/WASM, no server runtime.

The former .NET 10 Blazor SSR site and the React UI kit were removed on 2026-10-23; they remain in git history only.

## Architecture & Data Flow

- Config: `apps/site/astro.config.mjs` — `output: "static"`, `site: https://mydevtools.app`, `base: "/"`, `trailingSlash: "always"`, `build.format: "directory"` (each route emits `index.html` so deep links survive Pages). `@/*` aliases `src/`.
- Registries are the single source of truth (`apps/site/src/registry/`): `tools.ts` (62 tools: slug, category, WASM domain, capabilities), `categories.ts` (13), `locales.ts` (10 languages, native names, og:locale, hreflang), `catalog.ts` (grouping/related), `validate.ts` (build-time assertions). Routes, home catalog, search, command palette, related tools and sitemap are all derived from them.
- Routes: `src/pages/index.astro` (root language redirect), `[lang]/index.astro` (home), `[lang]/[slug].astro` (tool page via `getStaticPaths` over LOCALES × TOOLS; picks the component from the `TOOL_COMPONENTS` map), plus `404.astro`, `offline.astro`, `design.astro` (design-system showcase), `sitemap.xml.ts`, `manifest.webmanifest.ts`.
- Tool flow: `/{lang}/{slug}/` → `src/tools/<PascalName>.astro` (markup + localized strings as an inline JSON island) → `src/tools/<slug>.client.ts` controller → optional `src/scripts/wasm/<domain>-client.ts` → dynamic import of `src/generated/wasm/<domain>/` bindings; heavy/file work runs in `src/workers/*.worker.ts` (protocol in `scripts/wasm/worker-protocol.ts`: start/progress/result/error/cancel, 1 MiB chunks).
- Localization: JSON in `src/i18n/locales/<lang>/{common,home,categories}.json` and `tools/<slug>.json`. Rendered at build time with `t()` from `src/i18n/messages.ts` (fallback locale → en → key, `{param}` interpolation); pluralization via `src/lib/format.ts` (`Intl.PluralRules`). Languages: `en`, `ru`, `es`, `de`, `pt`, `zh`, `fr`, `ja`, `ko`, `hi`.
- SEO/PWA: `components/Seo.astro` (head, canonical, hreflang ×10 + x-default, JSON-LD — all URLs keep the trailing slash the site is served with; a slash-less canonical 301-redirects), `sitemap.xml.ts` (lastmod per page from git via `lib/lastmod.ts`), `ToolSeoContent.astro` (visible SEO block from locale `Seo_*` keys), base-aware manifest, service worker generated after build by `build-sw.mjs` from `scripts/sw-template.js`, PWA install prompt (`InstallPrompt.astro`, `scripts/pwa-install.ts`).
- Client state: favorites, recent tools, theme, locale and per-tool settings live in versioned `localStorage` keys (schema: `docs/inventory/client-state.md`). Some legacy keys are imported once on first visit.
- Design: "Prism" design system — tokens and layers in `src/styles/global.css` (`--mdt-*` variables, `ds-*` component classes), self-hosted Inter/JetBrains Mono, icons in `components/Icon.astro`. Spec: `docs/design/stage2-design-system.md`.

## Key Directories

- `apps/site/src/{pages,layouts,components}/`: routes, `BaseLayout.astro`, shared shell (Header, Footer, Palette, ToolCard, Seo).
- `apps/site/src/tools/`: per-tool `.astro` shells, `.client.ts` controllers and pure helpers (`base64.ts`, `uuid.ts`, …).
- `apps/site/src/scripts/`: global browser scripts (palette, favorites, chrome, sw-register, codemirror-loader) and `wasm/` domain clients.
- `apps/site/src/generated/wasm/`: wasm-bindgen output — **gitignored, must be generated** (`npm run build:wasm`).
- `apps/site/{test,scripts}/`: unit tests (node:test) and build tooling (`validate-i18n.mjs`, `smoke-dist.mjs`).
- `apps/site/public/`: static files copied to `dist` (icons, `robots.txt`, `.nojekyll`).
- `wasm/<domain>/`: Rust crates (hash, encoding, cryptography, structured_data, password, text_tools, image_tools, regex_tool, qrcode, pdf, ipcalc, compression).
- `e2e/`: Playwright visual-regression and cross-browser suites (kept at repo root on purpose).
- `scripts/deploy-pages.mjs`: publishes `apps/site/dist` to `gh-pages`.
- `docs/inventory/`: parity inventory (tools, locales, client state, SEO, parity fixtures); `docs/design/`: design direction and spec.
- `docs/roadmap-todo.md`: product roadmap and status; `docs/cloudflare-analytics-tz.md`: analytics spec; `docs/legacy/FRONTEND_REBUILD_TODO.md`: finished Blazor → Astro migration checklist with known deviations from legacy.
- `apps/local-agent/`: optional Windows companion for the HTTP client and network tools.

## Development Commands

Run from the repository root (npm workspaces).

```bash
npm install                                  # all workspaces
npm run build:wasm                           # wasm/build.ps1 → apps/site/src/generated/wasm (all 12 domains)
pwsh -Command './wasm/build.ps1 -Configuration Release -WasmOutRoot apps/site/src/generated/wasm -Domains ipcalc'   # one domain

npm run dev -w @mydevtools/site              # http://localhost:3312/
npm run check:site                           # astro check
npm run validate:i18n                        # locale JSON parity/empty/untranslated
npm run verify -w @mydevtools/site           # check + i18n + unit + build + dist smoke
npm run build:site                           # astro build + service worker
npm run preview:site                         # http://localhost:4321/en/

npm run build:pages                          # validate:i18n → build:wasm → build:site → test:smoke
npm run deploy:pages                         # dry run: verifies dist, no push
npm run deploy:pages -- --push               # force-push dist as an orphan commit to origin/gh-pages
                                             #   then pings IndexNow with pages changed vs old gh-pages (--no-indexnow to skip)
node scripts/indexnow.mjs [--all] [--submit] # IndexNow dry run / manual resubmit (key: apps/site/public/<32-hex>.txt)

npm run test:visual                          # Playwright pixel baselines (Chromium)
npm run test:crossbrowser                    # Chromium/Firefox/WebKit functional matrix
npm run test:desktop                         # desktop shell scenarios (e2e/desktop.spec.ts, Chromium)
cargo test --workspace --manifest-path wasm/Cargo.toml
```

`build:wasm` must run before the first `astro build` on a fresh checkout (and whenever Rust sources change) — WASM tools import the generated bindings. Full release procedure and rollback: `apps/site/RELEASING.md`.

## Code Conventions & Common Patterns

- Naming across layers: registry slug `hash-calculator` → `src/tools/HashCalculator.astro` → `src/tools/hash-calculator.client.ts` → `src/i18n/locales/<lang>/tools/hash-calculator.json`. TS uses camelCase; Rust modules/exports use snake_case.
- Adding a tool: entry in `registry/tools.ts`, import + key in `TOOL_COMPONENTS` in `pages/[lang]/[slug].astro`, locale JSON for all 10 languages, a WASM client if needed. `validate.ts` fails the build on unknown categories or missing locale namespaces.
- Never hard-code absolute paths: use `withBase()` / `localizedPath()` from `src/lib/url.ts` (keeps the site movable between a subpath and the domain root).
- Strings reach client code via the JSON island in the `.astro` shell, not via runtime fetches. Do not add tool text outside locale JSON.
- Browser code: bind once per root (guard), cache lazy import promises, keep user data in the browser, surface localized errors, treat `AbortError` separately, use workers + chunking + progress + `AbortController` for large files. No SharedArrayBuffer.
- Privacy: do not persist tool input (json/xml beautifiers deliberately don't); store only explicit user settings.
- Tool UI: build tools from the shared layer — `src/styles/tool-ui.css` (`ds-*` classes), `src/components/tool/{Field,FileButton,FileDrop,Progress,OutputPanel,StatusMessage}.astro`, `src/scripts/tool-ui.ts` (`copyWithFeedback`, `bindDropzone`), code editors are CodeMirror 6 (npm `@codemirror/*`), lazy-loaded via `src/scripts/codemirror-loader.ts` → `codemirror-kit.ts` only on editor pages and themed by `src/styles/codemirror.css`. Catalog, mapping and rules: `docs/qa/tool-ui-kit.md`. Don't re-declare buttons/fields/file/progress styles locally; style controller-created DOM with `ds-*` classes (Astro scoped CSS doesn't reach it); toggle visibility with `el.hidden` (global `[hidden]` wins); runtime states are `is-*`.
- Styling: use Prism tokens (`--mdt-*`) and `ds-*` classes; keep only layout-specific CSS in scoped `<style>` blocks; tool pages scope the category accent via `--mdt-cat`. Only Baseline CSS (browserslist: `defaults, supports es6-module, supports wasm`).
- Rust boundaries validate input and return `Result<_, JsValue>`. Do not hand-edit wasm-bindgen output.
- Make surgical changes and follow a neighboring tool. Comments in English.

## Runtime/Tooling Preferences

- Node 26.15.1 LTS (`.nvmrc`), npm 11 (`packageManager`; npm only, not Bun/pnpm/Yarn), Rust 1.88.0 (`rust-toolchain.toml`) with `wasm32-unknown-unknown`, `wasm-bindgen-cli` 0.2.108 (must match `wasm/Cargo.lock`), PowerShell 7 (`pwsh`) for `wasm/build.ps1`.
- One-time setup: `rustup target add wasm32-unknown-unknown`, `cargo install wasm-bindgen-cli --version 0.2.108 --locked`; on Linux without sudo, `dotnet tool install -g PowerShell` provides `pwsh`.
- The `cryptography` crate depends on `ring`, which compiles C for wasm32 and needs **clang + llvm-ar** (gcc cannot target wasm). On Debian/Ubuntu: `sudo apt install clang llvm`.
- Pass several domains to `build.ps1` from bash via `pwsh -Command './wasm/build.ps1 … -Domains a,b'` — with `pwsh -File`-style invocation the comma list is taken as one folder name.
- Pages specifics: `public/CNAME` (`mydevtools.app`) is mandatory — the deploy force-pushes an orphan commit, so without it the custom domain is dropped; the deploy script refuses to publish without it. `.nojekyll` is mandatory (otherwise Jekyll drops `_astro/` and CSS/JS 404); the deploy script refuses to publish without it. No build runs on GitHub — dist is built locally and pushed.
- Trust code, registries and scripts over prose.

## Testing & QA

- `npm run verify -w @mydevtools/site` is the default gate after any site change: `astro check`, i18n validator, unit tests (`apps/site/test/*.test.ts`, node:test with `--experimental-strip-types`), build, dist smoke (routes, manifest, SW, JSON-LD, 404).
- Rust: `cargo test --workspace --manifest-path wasm/Cargo.toml`; cryptography browser smoke is feature-gated (`--target wasm32-unknown-unknown --features wasm-test` with `wasm-bindgen-test-runner`).
- UI changes require a real-browser check of the built site (`preview:site`) with Playwright/Chrome: Console/Network clean, WASM loads only where needed, representative en/ru routes (all 10 languages for localization changes), language switcher, both themes, mobile 375 px without horizontal overflow.
- Visual baselines in `e2e/pages.spec.ts-snapshots/` are `*-chromium-linux.png` (captured on the Linux build machine); regenerate deliberately with `npm run test:visual:update` after intentional visual changes. On another OS Playwright looks for `*-<platform>.png` and won't find them.
- Deploying (`deploy:pages -- --push`) publishes to the public site: do it only when the owner asks, then smoke-test the live URL (see `apps/site/RELEASING.md`).
