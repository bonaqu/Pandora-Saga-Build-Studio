# Retry current Encyclopedia source after transient failures · 0.1044.0

A source-loader error is not permission to display archived or stale
gameplay data. The existing verified Wiki loader remains authoritative
and its current index must match the source snapshot before any list
is rendered.

In 0.1041.0, repeated concurrent invalidation of the current Wiki
index could correctly end in an unavailable state, but the exceptional
message was Russian-only and the mounted view had no direct retry
action. This release adds a localized English/Russian explanation and
an explicit Retry loading / Повторить загрузку button. The button
re-enters the exact same `loadWiki()` path and still limits attempts,
requires the current index, and preserves the online-game-catalog
policy. It performs no D1 edits, catalog substitutions or build writes.

A new isolated Chromium scenario runs in both Russian and English:
after legitimate catalog startup, it injects a **one-time exception**
in the read-only encyclopedia loader. The correct localized error and
retry control must appear, and the next retry must load and render a
real skill record without browser page exceptions. The test restores
its browser context without touching source records or production data.

This is a user-visible reliability and bilingual recovery improvement;
not a new skill formula or claim of current game-client combat parity.
Full Node/Chromium at the exact release commit and independent Pages,
Worker and D1 read-only acceptance are mandatory.
