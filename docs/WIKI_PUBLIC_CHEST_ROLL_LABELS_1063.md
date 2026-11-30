# Public chest roll identifiers — 0.1063.0

Related: [#237](https://github.com/bonaqu/Pandora-Saga-Build-Studio/issues/237).

Item acquisition cards already identify an exact independent chest roll group and source chance. Previously the public chest detail itself reduced the same group headings to generic **«Награда»** / **«Возможные награды»**, making the source roll number impossible to match visually. The public view now uses the original source index (1-based), reusing the existing editable RU/EN copy keys `wiki.chest.text.groupRollPrefix` and `wiki.chest.text.groupOptionsPrefix`. Editorial values remain separate from actual source index and reward values.

For guaranteed 100%-listed rewards (e.g. chest **51013** with five distinct independent groups), the compact item cards now carry their original roll label rather than losing it when the group wrapper is flattened. A single-roll chest is not cluttered with unnecessary per-item roll labels. For chest **51004** the third source group contains seven alternatives and is labeled **«Варианты · группа 3»** / **“Options · group 3”**.

Ten new Node groups validate the published 45 chest definitions and rendered source contracts. Full real Chromium verifies RU/EN guaranteed labels and the third roll of 51004. This is a presentation and traceability change only: no game reward data, drop probabilities, item base slots, per-instance Soul layouts, damage/healing formulas, Worker or D1 changes. The source group number is not a chance and must never be treated as one.
