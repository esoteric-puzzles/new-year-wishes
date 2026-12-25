# Repository Guidelines

> **Read [`PROJECT.md`](./PROJECT.md) first** — it describes the Harry Potter ritual flow,
> the code architecture, the sky-based randomness, the image pipeline (compression) and the
> deploy, plus the known gotchas.

## Project Structure & Modules
- Angular 17 standalone app; entry at `src/main.ts`, root component in `src/app/app.component.*`.
- UI pieces live in `src/app/components` (e.g., `intro`, `wish-result`); shared UI helpers in `src/app/blurhash-image`.
- Domain logic in `src/app/services`, `src/app/utils`, and models/constants under `src/app/models` and `src/app/shared`.
- Static assets in `src/assets`; images organized under `src/assets/images/{harry-potter,backgrounds,symbols,button,omut,...}`, derived data under `src/assets/blurhash.json` and `src/assets/image-data.json`. Build output goes to `dist/newyear-wishes`.
- Only the Harry Potter mode is visible (`VISIBLE_MODES` in `src/app/shared/constants.ts`); the Oracle (`wishes`) and Max Frei (`max-freu`) artwork was removed from the branch (kept in git history).

## Environment & Setup
- Use Node 18 or 20 (LTS). Newer versions break the `canvas` dependency.
- Install dependencies with `npm install`; rerun with Homebrew `pkg-config`/`cairo` stack if canvas build fails (see README).

## Build, Test, and Development Commands
- `npm start` / `ng serve`: dev server at `http://localhost:4200` with live reload.
- `npm run build`: production-like build to `dist/newyear-wishes`; use `npm run build:prod` for production config or `npm run build:stats` + `npm run analyze` to inspect bundle.
- `npm run watch`: continuous dev build; `npm run deploy` (or `smash`) builds and publishes `dist` to the `gh-pages` branch via `deploy.js` — **do not use `ng deploy`** (it clones the whole ~935 MB repo and hangs 10+ min).
- Asset pipeline: `npm run optimize:all` (runs `convert:webp`, `generate:blurhash`, `generate:list`) to refresh WebP variants, blurhashes, and `image-data.json`.

## Assets & Generated Data
- **Only WebP is committed/shipped**; the source PNG/JPG were removed from the branch (they remain in git history — `git checkout 93c1bd5 -- src/assets/images` to restore). `angular.json` copies just `**/*.webp` + fonts/json.
- Add new artwork as `webp/` files (numeric names `1.webp`, `2.webp`, ...); the pipeline reads WebP too (decoding with `dwebp`).
- After adding/updating images, run `npm run optimize:all` to regenerate WebP assets, `blurhash.json`, and `image-data.json` before committing. Use `node optimize-images.js` to resize/re-encode the WebP down to display size.

## Coding Style & Naming Conventions
- TypeScript + SCSS with 2-space indentation; keep components standalone and prefer `ChangeDetectionStrategy.OnPush`.
- Favor `kebab-case` file and directory names, descriptive selector names, and small, focused components/services.
- Follow existing patterns for messaging (iframe events), image lookup via `image-data.json`, and DI via `inject(...)`.

## Testing Guidelines
- Unit tests use Karma/Jasmine; add `*.spec.ts` beside the code under test (current example: `src/app/services/wish.service.spec.ts`).
- Run the suite with `npm test`; add coverage for new modes, service branches, and iframe messaging paths.

## Commit & Pull Request Guidelines
- Commit messages are short and imperative (e.g., `improve image selection`, `add blurhash generation`).
- For PRs, include: concise summary, key commands run (`npm test`, `npm run build`), screenshots or GIFs for UI changes, and notes on asset regeneration if `src/assets` outputs were touched.
