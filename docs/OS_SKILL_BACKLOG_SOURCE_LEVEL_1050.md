# Explicit source level integrity in the unmodeled skill backlog · 0.1050.0

The #476 source-cap backlog formerly used `charLevel ?? 0` for learnable
source skills. A future record with a missing or explicit null source
level could therefore be classified as a level-zero candidate if the
other requirements were empty. That default is not source evidence.

The audit now requires an **explicit nonnegative safe integer** level
before backlog classification. Exact level zero is valid, 55 remains
the planner maximum and 56+ remains visible as source-cap-limited.
Missing, null, string, boolean, fractional, negative and unsafe numeric
levels fail closed with the existing malformed requirement error.

All 571 current checked-in skills have an explicit numeric level; they
retain the same classification and unmodified source JSON. Nine new
Node regression groups cover current snapshot, boundaries, corrupt
types, classless records and deterministic immutability.

This change is limited to read-only developer audits. It changes no
gameplay value, Hero Book, D1, Worker, account or stored build. A source
candidate is not proof of actual game-client availability. Release
still requires full exact-head Node/Chromium and independent read-only
Pages/production verification.
