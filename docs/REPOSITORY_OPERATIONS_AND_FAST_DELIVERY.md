# GitHub operations and faster, safe delivery — Build Studio

Last verified: **2026-11-13**. This is an operational snapshot, **not a permanent claim about current GitHub settings**. For an actual task recheck the live repo, the Ruleset and in-flight PRs before acting.

## Current repository configuration (verified from GitHub API)

| Setting | Verified value | Consequence |
|---|---|---|
| Repository | `bonaqu/Pandora-Saga-Build-Studio`, public | Code and GitHub Actions checks visible to collaborators |
| Default / production source | `bonaqu_projects` | Open all PRs **into this branch**; GitHub Pages publishes from the established release process |
| Ruleset | [Protect bonaqu_projects #27159457](https://github.com/bonaqu/Pandora-Saga-Build-Studio/settings/rules/27159457), **active**, branch include `refs/heads/bonaqu_projects` | No direct main pushes, force pushes or deletion |
| PR reviews | Required approvals **0**; no code-owner, last-push or team approval | Solo owner does not need a second approver |
| Required checks | **`Unit regressions and release consistency`** (Node) and **`browser`** (Chromium), GitHub Actions | Both jobs must report success on the latest required commit |
| Strict checks | `strict_required_status_checks_policy: true` | Update a stale PR against the changed main and rerun checks |
| Merge strategy | Merge and Squash allowed, Rebase not allowed | Explicit and reviewable commit history |
| Auto-merge | Repository **allows** it | Must be **enabled for each PR**; a checkbox in General does not auto-merge all PRs |
| Delete merged head branches | Enabled | GitHub removes merged temporary branches; non-PR orphan branches require separate handling |
| Workflow cadence | PR or explicit manual run; no scheduled daily checks | No background/daily noise; postmerge Pages + read-only readiness remain separate |
| Data ownership | Cloudflare Worker + D1 catalog | Reading/verification ≠ writing; do not mutate production game data without owner approval |

To recheck metadata: `GET /repos/bonaqu/Pandora-Saga-Build-Studio` and `GET /repos/bonaqu/Pandora-Saga-Build-Studio/rulesets/27159457` through an authorised GitHub connector. Check the actual workflow files before claiming names/settings.

## Mandatory workflows: avoid a hidden merge deadlock

- `.github/workflows/quality.yml` emits check **`Unit regressions and release consistency`**.
- `.github/workflows/browser-smoke.yml` emits check **`browser`**.
- **Both workflows trigger for all PRs to `bonaqu_projects`**. Do not add `on.pull_request.paths-ignore`: a docs-only/test-only PR would skip a required workflow and GitHub would leave its check permanently Pending. See [GitHub's skipped-workflow documentation](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs).
- Do not put `[skip ci]` or equivalent skip directives into PR commits; these also leave required checks Pending. Do not rename the job checks without first updating Ruleset #27159457. A manually dispatched run cannot replace a missing PR status.
- Preserve real Chromium even in the fast browser path. `scripts/select-browser-suite.mjs` chooses **docs** only for a separately verified regular Markdown-only synthetic merge, **quick** for copy-only/test-only harmless changes, **layout** for CSS, and **full** for gameplay/Worker/unknown changes. `--docs` still exercises real desktop and mobile editor startup; it does not skip the required `browser` check. A failed impact classifier falls back to **full**. The manual `--only=<scenario>` remains diagnostic-only.

## Automatic recovery of a missed GitHub Pages branch build

A successful protected-branch merge and green Node/Chromium do not prove
that GitHub Pages has published the new release. The `live-readonly.yml`
workflow first waits for the exact `site-version.json` revision and
does not mutate Cloudflare D1.

GitHub normally runs its built-in **pages build and deployment** when
`bonaqu_projects` advances. If that build never starts, the
`pages-recovery.yml` workflow is a strictly conditional fallback: after a
**failed** live readiness run, it checks out the current protected head
and compares its version with a fresh public Pages manifest. Only a
verified older public release may cause one request to GitHub's documented
`POST /repos/{owner}/{repo}/pages/builds` endpoint. A more recent push,
an already-current site, unavailable/malformed public JSON, or a D1-only
failure cannot trigger the request. It runs once on initial installation
of the safeguard and can be manually invoked from Actions; **no cron**.

This fallback uses the scoped GitHub Actions `pages:write` token. It does
not publish a custom artifact, change the repository's Pages source mode,
modify Cloudflare/D1, or replace the built-in Pages workflow. If GitHub
rejects the Pages build request, inspect the workflow's HTTP status
and the repository's Pages permissions/settings; do not manufacture
empty Git commits to force a publication.

## 01.12.2026 · Безопасный быстрый путь для PR только с Markdown

Релиз [0.1083.0 / PR #963](https://github.com/bonaqu/Pandora-Saga-Build-Studio/pull/963) успешно прошёл **полный** Node (4 428 pass, 0 fail, 1 TODO), полный Chromium и опубликованную проверку Pages/Worker/D1 [#46541898444](https://github.com/bonaqu/Pandora-Saga-Build-Studio/actions/runs/46541898444). Изменения `defer` допустимы только после этого полного прогона; оценка выигрыша во времени пока требует отдельного измерения.

Следующий режим CI **не отменяет две обязательные проверки** и никогда не применяется к исходникам сайта:

- `scripts/docs-ci-mode.mjs` разрешает `docs` только если PR предъявляет точный двухродительский синтетический merge, 1–64 добавленных/изменённых обычных файла Git mode `100644`, и **каждый путь** входит в `docs/**/*.md` или ограниченный список `README.md`, `ROADMAP.md`, `CHANGELOG.md`, `AGENTS.md`. Удаления, переименования, symlink, `../`, скрытые компоненты, неизвестные события и непроверяемый git diff приводят к полному CI.
- `.github/workflows/quality.yml`: `release:check` и контрольные Node-тесты классификатора всегда сохраняют релизные гарантии; **полный Node + ассет- и локализационные аудиты** остаются для любого JS/CSS/HTML/JSON/Worker и неопределённого изменения.
- `.github/workflows/browser-smoke.yml`: `--docs` всё равно реально запускает Chromium, проверяет редактор на ПК и мобильном размере. Полный `browser` остаётся обязательным для кода, данных и неизвестных diff; `--only` не заменяет приёмку.
- Никогда не ставить `paths-ignore` или `skip ci` на эти два обязательных PR workflow: отсутствие требуемого статуса оставит защищённое слияние в Pending.

Этот файл — **проверяемый Markdown-only пример** для новой CI-ветки. Фактический результат её выполнения считать подтверждённым только после GitHub Actions на PR с неизменёнными исходниками, а не по наличию проверки в коде. Production D1 не изменяется.

## Fast feedback loop without lowering coverage

1. **Before edits:** read current `bonaqu_projects` HEAD, open PRs and relevant Issue *once per new work batch*. Inspect current release, related code and its existing tests together. Do not copy stale version numbers from chat.
2. **Model dependencies first:** identify UI/data entry points, RU/EN canonical IDs, D1 constraints and shared state lifecycles. Reuse handlers; avoid changing unrelated modules or making guesses about game-server mechanics.
3. **One coherent branch/PR per independent feature:** batch remote reads and independent mutations; use one coherent Git commit/tree when appropriate, with a matching regression test. Link PR to Issue using `Closes #N`, only when the issue is fully addressed.
4. **Fast local diagnosis:** run `node --test tests/<affected>.test.mjs` and `npm run release:check` before the PR where tools permit. For one browser defect: `node scripts/dev-server.mjs` alongside `node tests/browser-smoke.mjs --only=<scenario>`. Never present these focused runs as full CI.
5. **Fail early:** release consistency runs on **every** PR, before any expensive tests. Full Node, original-icon audit and localization audit remain mandatory for gameplay, Worker and unknown source changes. The narrowly verified Markdown-only path runs focused Node/release contracts instead; it does not waive or weaken D1, account, CAS or runtime protections.
6. **Use existing browser optimization:** cached Playwright Chromium 1.55.1 on Ubuntu 24.04; install OS deps only if actual headless launch fails. Keep parallel isolated smoke tests and quick selection; do **not** remove visual/real-browser coverage for gameplay changes.
7. **Respond to the first failure:** read failed job + first failing assertion. Repair stale fixtures, run an isolated diagnostic, push the minimum patch, and let GitHub re-run the final full checks. Do not blindly retrigger 50+ browser flows after every minor edit.
8. **Manage parallel PRs:** strict required freshness means a release merged while another PR is pending can invalidate earlier green checks. Rebase/merge against current `bonaqu_projects` and rerun required checks. Never overwrite other PR changes or force-push protected main; avoid enabling auto-merge on conflicting release-number changes before resolving dependencies.
9. **After auto-merge:** confirm the PR **really merged**, actual main SHA, Issue closure, source branch cleanup, Pages publish and live read-only Worker/D1 readiness. Do not re-run the PR's complete Node/Chromium suite *again* after merge. Don't claim Telegram/Discord updated their independent preview caches.
10. **Effort budget:** prioritize changes backed by user impact and existing data. Parallelize independent reading, review and test preparation while CI is running, but don't mutate another PR branch. Avoid repeated single-file connector calls, excessive polling, unrelated release commits or temporary branches without cleanup.

## Release and production safety

- For any changed site code/assets, use `npm run release:bump -- YYYY.MM.DD.N "note"` (or `node scripts/release-version.mjs ...`) and keep `package.json`, `site-version.json`, `index.html` CSS/JS cache keys, social-preview version descriptions, `ROADMAP.md` and `CHANGELOG.md` consistent. Version check: `npm run release:check`.
- **Do not bump** site version for mere documentation/workflow policy changes; it creates unnecessary contention with live feature PRs.
- GitHub Pages publishes from main; postmerge `Live Pages and Worker readiness` must verify the actually served `site-version.json`, Open Graph PNG, Worker, CORS and D1 read-only responses. An initial failed readiness check may expose outdated verification scripts; diagnose rather than changing live D1.
- D1 is the operational catalog and contains user state. Admin overrides/CAS and source-aligned edits are separate workflows. Do not silently publish game data, migrate accounts, or claim a mocked browser test proves a live write.
- The official OS game source (RU+EN records matched by ID) and documented Remaked formula stages govern skill reconstruction; explicit uncertainty remains where actual server behavior isn't proven.

## Known trade-offs and changes deferred

- Strict up-to-date protection is intentionally preserved. On busy parallel release days it can require repeat CI; the proper fix is to coordinate PR merges and isolate feature branches, **not** disable protection.
- A GitHub merge queue could reduce reruns in a highly parallel project, but it has different event/plan requirements and requires explicit owner review and `merge_group` checks. **Do not enable it automatically.**
- Avoid promising a speedup in minutes without measured end-to-end before/after. The confirmed CI speed improvement in this change is removing invalidly skipped required statuses (unblock docs-only PRs) and faster detection of version inconsistencies.
- Existing case study: [development-process timing investigation, 2026-11-11](DEVELOPMENT_PROCESS_TIME_OPTIMIZATION_2026-11-11.md).


## 18.11.2026 — удаление завершённых одноразовых Actions

После подтверждённых публикаций [#284](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/284) (шесть RU-описаний) и [#683](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/683) (семь предметов 55→50) убраны три устаревших workflow: `publish-six-instance-ru-once.yml`, `publish-seven-item-levels-once.yml`, `verify-seven-item-levels-public-once.yml`. Они больше не нужны в меню **Run workflow** и не должны повторно публиковать исторические D1-изменения. Исторические CAS-проверки и узкие скрипты оставлены как доступное для аудита доказательство исходной приёмки. Для новых изменений — только общий проверяемый путь публикации D1 с новым явным scope и разрешением владельца; `quality.yml`, `browser-smoke.yml`, `live-readonly.yml` остаются неизменными.

## 0.884.0 — проверяемое сокращение тестовых модулей и DOM-шумов

До очистки: 623 `tests/*.test.mjs`, 80 отдельных `tests/browser-*.mjs`. Избыточные короткие source-only контракты объединены в пять `tests/contracts-*-884.test.mjs`: 47 старых `.test.mjs` entrypoints удалены, новых пять, итог **581 Node-модуль**. **Оригинальные утверждения и тестовые случаи сохранены** и помещены в изолированные лексические блоки с комментарием `Original: tests/<old-name>.test.mjs` для поиска истории. Не путать сокращение процессов с удалением проверки — весь `npm test` и Chromium по-прежнему обязательны для каждой публикации. Скрипт `test:quick` указывает на новый пакет героя вместо удалённого `tests/os-calculator.test.mjs`.

При новом регрессионном исправлении сперва добавляйте тест в существующий тематический модуль; не создавайте новый файл ради одного `assert.match`. Отдельные файлы оправданы только сложным собственным test fixture, изоляцией опасных побочных эффектов, большой функциональной моделью или реальным браузерным E2E. После консолидации укажите число запусков и длительность `Run full Node test suite` по GitHub Actions; это прежде всего оптимизация инфраструктуры, не доказанное заранее ускорение.

`refreshOwnerUI()` теперь использует `ownerDockPatchText/Attr/Data` для неизменных надписей и подсказок: не создавайте повторные `textContent` записи на каждом обновлении статуса CAS. Сохраняйте живые `contenteditable`, Undo, RU/EN и ограничения доступа.

## 18.11.2026 — второй пакет сокращения тестового overhead

После успешного 0.893.0 на проверенной основной ветке из **32** маленьких Node source-contract тестов сформированы **4** тематических модуля: contracts-account-compact, contracts-interface-compact, contracts-wiki-compact и contracts-source-compact. Исходные **84 тестовых случая** и утверждения сохранены без сокращения; каждый старый файл помечен Original: tests/<name>.test.mjs внутри собственного лексического блока. Удаление дублирующихся точек входа сокращает **581 → 553** Node-модуля, а не набор проверяемых сценариев.

Новый пограничный сценарий отдельно проверяет немедленную ротацию 13-й записи CHANGELOG. Безопасность D1, билды, оригинальная графика, реальные Node/Chromium и браузерные сценарии сохранены. Это изменения только тестов и документации, версия UI не повышается; для цифр ускорения требуется сравнение реальных GitHub Actions после CI.


## 19.11.2026 — demand-driven mirror of original artwork

Previously every successful ordinary Pages/Worker readiness run (even text-only or Worker-only changes) queued a separate `catalog-icon-reconcile` workflow. The 0.916.0 release ran it with **0 downloads and 265 already-confirmed HTTP 404s**, as shown in the GitHub Actions mirror log. A separate privileged runner on each unrelated release was wasted.

The main-branch read-only readiness workflow now runs `scripts/should-recover-original-icons.mjs` **after** its 16-dataset parity check, using only locally committed `skills/items/souls` JSON, the canonical image manifest, and on-disk file existence. The identity builder is shared with the real mirror, avoiding drift. If every expected original is already present or explicitly known HTTP 404, no new asset workflow is dispatched. New identities, absent originals, unexpected manifest entries, or preflight errors conservatively launch the trusted mirror with `mode=new`; no SQL read, HTTP request, D1 mutation, or catalog republish is done by the preflight.

The trusted `Verified catalog fallback auto-merge` workflow completion **still automatically triggers** original-only recovery for token-merged catalogs, even when GitHub suppresses new push workflows. Manual `workflow_dispatch` defaults to `retry-404`, preserving the ability to recheck all previously unavailable original images. The automatic path never requests 265 known 404s after every UI release. Original RIFF/WebP validation, exact ID/source URLs, bounded batches, standalone Node/Chromium checks for generated PRs and postmerge Pages/read-only acceptance remain mandatory.

As with any change in GitHub Actions dispatch, only the actual GitHub Actions logs can confirm the new workflow path. If the dispatch permission is missing, the step records the error without falsely claiming the source catalog is unverified; rerun the manual trusted workflow after fixing permissions. Do not infer a minute-by-minute speedup from a single run.
