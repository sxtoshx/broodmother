---
title: "The shared button style overrides section styles, so tune it through its variables or an id"
author: Alexey
date: 2026-12-21
branch: main
cost: { minutes: 11, tokens: 64825 }
id: l-e6d73e10
scope: repo
status: active
src: agent
touches:
  - css/broodtify-layout.css
  - index.html
  - css/motion.css
---

## Decided
Inside a section, adjust shared buttons through the variables the shared rule reads (`--bm-control-height`, `--bm-fill`, `--bm-tint`, `--bm-label`, `--bm-hot`). Where there is no variable (box-shadow), prefix the section rule with the section's id. Don't edit the shared rule: ДВИЖ and Угадай героя load the same file.

## Watch out
In css/motion.css the rule `html:not(.serious) :is(.bm-back, .ui-btn, …, #leakBtn, #share-result)` has an id inside `:is()`, which gives the whole list specificity (1,1,1). It beats every class-only rule, so a section's own `.ui-btn` styling silently loses: min-block-size 44px, border, fill and the inset shadow come back. BROODTIFY (styled before this rule landed in «broodmother 2.0») ended up with boxed track numbers, opaque shuffle/repeat buttons and ~100px rows on phones. A user reported it as «съезжает» on 2026-12-21. Fixed in d677b5f.

In the code: css/broodtify-layout.css (`.bt-row{--bm-control-height:34px}`, `#broodtifyView .bt-row .bt-row-play …`). In 1С (`html.serious`) the shared rule doesn't apply at all, so a bug like this shows only outside 1С.
