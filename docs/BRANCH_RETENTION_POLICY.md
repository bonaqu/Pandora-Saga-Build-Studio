# Branch retention and safe cleanup — current owner policy (2026-11-27)

**Owner requirement:** the only permanent Git branch in this repository is `bonaqu_projects`. Do not abandon working branches after a release. This applies to every future task and agent, not just issue #476.

## Mandatory development routine

1. Always start from the current protected `bonaqu_projects`; use a short-lived PR branch only for the change being reviewed. Never bypass required Node/Chromium checks or protection.
2. Keep the temporary branch while its PR is open. Do not delete, close or merge an unfinished PR to satisfy the one-branch cosmetic goal.
3. After the required CI succeeds, merge via the protected PR process, confirm the actual merge and production checks, and **verify that its remote head branch was deleted** (repository auto-delete is configured). If the branch remains, retire it after auditing the exact SHA.
4. Before deleting any orphaned/divergent/unmerged branch, record its full name, exact tip SHA, ahead/behind comparison, and PR state; pin the tip as a persistent Git tag. Never silently discard unmerged changes. Archive tags are history references, **not deployment branches**.
5. The cleanup script must reject any changed ref SHA, active PR, missing/mismatched archive tag, missing permissions, or an unexpected repository/default branch. Re-audit and explicitly expand the reviewed list when new orphans appear. Never delete `bonaqu_projects`.
6. After branch retirement, query all GitHub refs to confirm **exactly one branch remains**. If there are extras, report the exact names rather than claiming success. Do not create a replacement PR merely to clean the same PR.
7. For future releases and interrupted conversations, re-read this policy and `AGENTS.md` before declaring work finished.

## 2026-11-27 audited retirement

At the start of this batch GitHub reported **30 total branch refs**: `bonaqu_projects` and **29** old working/snapshot branches. Open PRs: **0**. All 29 have divergent unique commits relative to the then-main head `d715686759290047aa4ceae2231d0b255659215b`, so the safe mechanism is **archive, then delete**, not merge outdated experiments into production.

The exhaustive exact-name ↔ tip SHA register is the frozen `targets` object in [`scripts/prune-audited-branches.mjs`](../scripts/prune-audited-branches.mjs). Previous 13-branch review: [`BRANCH_AUDIT_2026-11-20.md`](BRANCH_AUDIT_2026-11-20.md).

Each tip is pinned before removal at `refs/tags/branch-archive/2026-11-27/<original-branch-name>`, recoverable by SHA/tag. These tags do not merge any abandoned feature or change running app data. A second ref check immediately precedes each DELETE; GitHub's branch-delete REST call itself has no atomic SHA lease, so concurrent ref updates remain a small documented API race. Its postflight confirms removal.

The [cleanup workflow](../.github/workflows/prune-audited-branches.yml) runs automatically **once the protected PR containing this update is merged**, because it listens for pushes affecting the audited cleanup files. It can also be explicitly rerun manually with `DELETE_AUDITED_BRANCHES`. It performs focused Node tests first and fails if anything besides the production branch remains. A changed/unreviewed branch is never silently swept by a broad wildcard.

**Evidence requirement:** do not call the cleanup complete until Actions logs and GitHub's real branch list confirm one remaining ref. If the workflow lacks `contents:write` permission or an archive tag fails, preserve the branch and investigate; do not advise force-push or expose credentials.

## 2026-11-29 catalog snapshot branch recovery

The 2026-11-29 verified catalog fallback PR #885 was merged after two successful CI suites and read-only D1 parity but its Actions-created snapshot ref was not deleted automatically. The single SHA-pinned branch `catalog/snapshot-ps-4db6dd7b87c64fcc9a65187af5275e52` at commit `c781e7d0b72001fc86a19e8dde9bdda4d90d4514` is registered separately in `catalogRetirement20261129`, not inserted into the immutable November 27 historical register.

The cleanup Action archives this exact snapshot under `refs/tags/branch-archive/2026-11-29/...` before deleting the branch, after checking no open PR and verifying unchanged SHA twice. Future verified catalog fallback auto-merges must invoke the same guarded archiving immediately after successful merge: their GITHUB_TOKEN merge does not reliably trigger repository auto-delete. Any changed SHA, active PR, archive conflict, or missing permission aborts safely.

If original-artwork automation cannot create a PR because the repository restricts Actions PR creation, it must not leave an unreviewed branch indefinitely. After an exact-head archive, it may retire its own unmerged branch only if no PR was created. Original artwork remains recoverable from the archive tag and can be proposed via the authorized GitHub app.


## 2026-11-29 postflight correction

After successful SHA-pinned archive/deletion, the workflow may overlap with another actively prepared protected PR. The postflight now enumerates **all** Git branches and open PRs with GitHub pagination and accepts only `bonaqu_projects` plus exact local heads of **currently open PRs targeting `bonaqu_projects`**. A closed PR, fork head, wrong-base PR or unreferenced temporary branch does **not** make a leftover permissible. After the last PR merges, the branch list must return to exactly `bonaqu_projects`. This avoids a false cleanup failure merely because another protected PR is in progress, while preserving the original non-destructive orphan policy.

## Game-data scope

The branch cleanup makes **no changes** to the game catalog, formulas, D1, existing builds, or Cloudflare. Continue #476 with verified current source vectors and explicitly labeled unverified gameplay semantics. Do not put source infrastructure details into the player-facing UI.

## 2026-11-29 original icon PR postmerge retirement (0.1012.0)

The original-only asset Action now calls the same exact-SHA archive-and-retire routine after its verified PR merge. It never assumes that GitHub auto-deletes a PR created and merged using GITHUB_TOKEN. The workflow fails visibly if archiving/deletion cannot be verified; it does not delete a still-open or moved PR head. A pre-existing deleted ref is accepted after checking its absence. Creation failures keep the existing archive-and-retire path, so both success and failure routes enforce the same one-permanent-branch policy.

For original icon Actions, temporary branch names now include the trusted GitHub run ID and attempt number as well as the published base SHA. This prevents a second attempt of the same catalog from colliding with the immutable archive tag created by an earlier failed run.
