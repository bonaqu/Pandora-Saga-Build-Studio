# Exact source predecessor identity in skill coverage backlog · 0.1052.0

The #476 source-only formula coverage backlog previously emitted
`prereqSkillId: skill.prereq ?? null`. A future skill record whose
predecessor field was *missing* or undefined could silently appear to
contain a genuine source null predecessor. This was inconsistent with
the separate read-only predecessor audit introduced in 0.1047.0.

The backlog now validates **explicit field presence** and accepts only
null, numeric zero or positive safe integer source IDs for every backlog
skill. The emitted identity is preserved verbatim: null is not zero,
zero is not a missing field, and a positive ID is not a verified
combat-execution link. A future well-formed but unresolved positive ID
is preserved for independent precursor-link diagnostics, not invented
away as an observed gameplay effect.

Current snapshot: **541 source null**, **2 source zero**, and **28
positive predecessor references** among 571 source skills; no source
values were changed. Ten Node regression groups cover all three legitimate
shapes, missing and corrupt fields, positive unmatched references and
determinism.

The change affects developer-side audits only. No gameplay formulas,
Hero Book, D1, Worker, account data or saved build is modified. Full
Node, Chromium and protected release+read-only production acceptance
remain required.
