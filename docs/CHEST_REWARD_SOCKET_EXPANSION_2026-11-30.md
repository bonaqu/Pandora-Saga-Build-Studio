# 0.1078.0 · Exact chest Soul-slot variant navigation

## Actual source evidence
Current checked-in `data/os/chests.json` contains 45 chests and 592 item-reward rows. Chest 51036 roll 1 contains belt 21001 as three distinct source rows: 1 socket at 0.45% (1:13), 2 sockets at 0.46% (1:14), and 3 sockets at 0.35% (1:15). These are independent source-listed row chances, never summed into a fabricated overall chance.

## Fixed player workflow
Collapsed Soul-socket summaries now have an explicit RU/EN button to **show individual variants**. Expanded state reveals every source row with its own item link, original chance and source position; the same button collapses the group again. Keyboard focus is returned to the replacement button on rerender. This is presentation-only state, preserved while the same chest is rendered (including locale and sort), and cleared by the existing filter reset.

## Non-goals and guards
Neither published catalog/D1 records nor source chances, saved builds, base item sockets, hero forge max +10, game formulae or inventory are changed. Owner edit mode continues to expose all original rows, without collapsing them. The 1/2/3 rows do not prove how an individual player's item obtained its sockets. Actual Chromium RU/EN tests exercise expansion and collapse; the full protected PR Node+Chromium and postmerge readonly acceptance remain required.
