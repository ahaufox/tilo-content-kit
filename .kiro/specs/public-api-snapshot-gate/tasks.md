# Tasks — Public API snapshot gate

## 1. Report tooling

- [x] 1.1 Create `scripts/api-report.mjs` with `--check` (default) and `--update` modes.
- [x] 1.2 Derive build entries from `package.json` `exports`; current code entries are `content`, `convert`, `legal`, `theme`, `markdown`, `mermaid`, `tiptap`, `collab`, and the deprecated `/editor` alias mapped to `compat-editor`.
- [x] 1.3 Guard on missing `dist/`: exit 1 with an instruction to run `pnpm build`.
- [x] 1.4 Implement `normalizeDts`: strip `-XXXXXXXX` content hashes from `.js` / `.d.ts` names, normalize CRLF, trim.
- [x] 1.5 Implement `collectDtsGraph`: follow `from './…'` imports into local chunks, dedupe by absolute path, sort.
- [x] 1.6 Implement `readExportNames`: import `dist/<entry>.js` and list runtime export keys, sorted.
- [x] 1.7 Implement `renderReport`: title, generation note, `sha256` digest of the declaration body, runtime export list, declaration block.
- [x] 1.8 Implement comparison: exact text match against `api/<entry>.api.md`; on mismatch, collect failures.
- [x] 1.9 Implement `firstDiff`: line-level diff of the first differing lines, capped at 18 lines.
- [x] 1.10 On failure, name the entry, print the diff, and remind to run `api:update`, review `git diff api/`, and record the change in `CHANGELOG`; exit 1.
- [x] 1.11 Derive public build entries from `package.json` `exports`; require each code entry to expose matching `types`, `import`, and `require` targets under `dist/`, while excluding the declared CSS and package.json assets.
- [x] 1.12 Use the same export resolver in `tsup.config.ts` and `scripts/api-report.mjs`, including the `/editor` → `compat-editor` source mapping, so adding an export automatically adds its build and API report entry.
- [x] 1.13 Compare expected entry snapshots with `api/*.api.md`; `api:check` fails without writing when snapshots are missing or stale, and `api:update` refreshes current entries while clearly reporting stale snapshots for explicit removal.

## 2. Snapshots

- [x] 2.1 Generate `api/content.api.md`, `api/convert.api.md`, `api/legal.api.md`, `api/theme.api.md`.
- [x] 2.2 Generate `api/markdown.api.md`, `api/mermaid.api.md`, `api/tiptap.api.md`, `api/collab.api.md`, and `api/compat-editor.api.md`.

## 3. Script wiring

- [x] 3.1 Add `"api:check": "node scripts/api-report.mjs --check"`.
- [x] 3.2 Add `"api:update": "node scripts/api-report.mjs --update"`.
- [x] 3.3 Add `api:check` to `prepublishOnly`, after build, test and typecheck.
- [x] 3.4 Make `tsup.config.ts` derive its entry map from the shared `package.json` export resolver.

## 4. Kiro hook

- [x] 4.1 Add `.kiro/hooks/content-kit-hooks.json` with a `PostFileSave` hook matched on `\.(ts|tsx)$`.
- [x] 4.2 Hook prompt: run `pnpm api:check`; if drifted, run `pnpm api:update`, state the impact, then run `pnpm typecheck` and `pnpm test`.

## 5. Documentation

- [x] 5.1 Record the gate in `README` under Verification.
- [x] 5.2 Record in `.kiro/steering/conventions.md` that public API changes must ship with an updated snapshot and a zero-diff `api:check`.

## 6. Verification

- [x] 6.1 `pnpm build && pnpm api:check` → exit 0 on the committed tree.
- [x] 6.2 Rename one exported symbol → `api:check` exits non-zero and prints the differing lines.
- [x] 6.3 Run `pnpm api:update` → `api:check` returns to exit 0.
- [x] 6.4 Delete `dist/` → `api:check` exits non-zero with the build instruction.
- [x] 6.5 `pnpm typecheck` and `pnpm test` pass after a snapshot update.
- [x] 6.6 Contract tests verify exports-to-build mapping, `/editor` alias mapping, unsupported target rejection, and missing/stale snapshot detection (`pnpm exec vitest run tests/api-entry-contract.spec.ts`: 4 passed).
- [x] 6.7 Adding a valid export in the contract fixture automatically derives its build entry and reports its absent snapshot.
- [x] 6.8 Removing an export in the contract fixture reports the remaining snapshot as stale; CLI never deletes stale snapshots automatically.
- [x] 6.9 `pnpm build`, full `pnpm test` (39 files / 337 tests), `pnpm typecheck`, and `pnpm api:check` pass. The first check exposed a pre-existing `/tiptap` snapshot declaration-order drift; after refreshing `api/tiptap.api.md`, a clean rebuild and API check passed.
