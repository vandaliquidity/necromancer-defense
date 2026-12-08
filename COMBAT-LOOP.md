# Split Assault prototype

New runs go straight from New Game to Necropolis placement as **Lord of the Dead**. Historical doctrine data remains for existing saves and scores; loading an older army does not change its modifiers.

Act I **wave 6** replaces 36 existing ordinary enemies with six visible shield bearers, 22 followers and eight fast raiders. The replacement preserves their combined HP budget. Shields arrive as a column from the main front; raiders follow from a different front 12 seconds later and seek a harvester, falling back to the Necropolis. Wave intel and two minimap chevrons identify these fronts. Other waves and Act II keep their existing compositions.

At 160 army kills, one surviving skeleton earns a field commission to 2LT. Choose its specialisation in **Officers**. Further veterans progress normally; this promotion is awarded only once per run.

**Bulwark → Shield Rush:** select the officer, click its command button or press **Shift+R**, then click explored open ground through the enemy formation within 700 pixels. It approaches, charges up to 155 pixels, and uses the existing mass-based collision/airborne effects. A hit breaks shields for six seconds so allied fire can exploit the opening. Cooldown: 14 seconds. Right-click/Esc cancels targeting; a normal order replaces an approaching charge. Pending charges and cooldowns survive saves and can be planned while paused. Bulwarks retain their passive protection but no longer spend their rush automatically.

Intact shields reduce frontal non-piercing damage by 35% and cover nearby followers. Attack from behind, use piercing fire (such as Soul Lances), or break the formation with a charge. Shield damage does not scale the entire horde. Reduce the encounter to four or fewer survivors to receive at least 18 seconds to repair and regroup. The timer shows remaining assault troops, and automatic starts, Enter and early wave calls wait while more than four remain.

This is one encounter for playtesting, not a campaign-wide balance pass. Check whether both fronts are readable, defenses provide enough reaction time, a rush produces an obvious opening, and choosing which front to reinforce matters. Existing veteran carry-over balance in Act II needs a separate pass.

Validation: `node tests/combat-loop.cjs` (Playwright; optional `GAME_URL` and `PLAYTEST_CHROMIUM`). Existing officer tactics, personal army, menu/planned-order and save tests also cover the shared systems.
