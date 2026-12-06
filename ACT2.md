# Act II — The Siege Campaign

Run `node dev-server.cjs` in this directory, then open http://127.0.0.1:8768/?act=2.
Act I's victory screen also transfers a completed army into this campaign.

## Playable systems

- Six successive maps: the Butcher, Architect, Gravekeeper, Deceiver, Fanatic and Undead King. Each map has one stronghold and one enemy general. Destroy its throne and defeat its general to advance; surviving stragglers do not delay victory.
- Seven soul wells with increasing guard strength. Harvesters produce both gold and souls from a finite deposit. Gold builds/repairs; souls pay for replacement troops, training and cannon ammunition.
- Wider scouting: hero 620px, ordinary troops 360px, scouts 900px, Necropolis 800px, with grouped visibility updates. Explored terrain retains about 78% brightness after your army leaves; mobile enemies still require current vision. Scouted enemy structures remain as dim, last-seen silhouettes until revisited. Exploration and structure memory persist in saves.
- A baked road network connects wells and the fortress, with woods, graveyards and ruins across the snowfields. Four named, guarded loot camps (Fallen Convoy, Pilgrim’s Rest, Shattered Watch and Siege Graveyard) reward side exploration. Scenery is traversable and painted into the terrain instead of creating per-frame entities. Existing unfinished campaign saves receive the new camps once.
- Four regional identities: Forsaken Village has ruined houses, Corpsewater Marsh has pools and reeds, Cathedral of Ash has a broken nave and arches, and Royal Burial Grounds has monuments and banners. Ground colours blend at the edges; scenery remains traversable and is baked once.
- Guarded supply wagons travel from surviving outposts to the fortress approach. Gold diamonds identify wagons currently in vision on the minimap. Ambush the wagon to gain 180 + 40 per mission gold and eight souls, deny its cargo and delay the next reinforcement/sortie by at least 24/18 seconds. No equipment drops. The first dispatch is attempted after 35 simulation seconds, then every 75 seconds; at most two wagons travel together and six shipments launch per map. Four escorts and six cargo reserves come from the existing enemy pool. Delivered cargo returns those six reserves; surviving escorts guard the approach. Destroying the crypt stops new dispatches.
- Destroyed defences, friendly buildings, siege machines and supply wagons leave lasting rubble or wrecks. Up to 200 scar records per map are saved and repainted directly into terrain after loading; they do not retain collisions or add per-frame draw entities.
- No periodic Act I waves. Enemy defenders guard territory, scouts patrol wells, and reserves launch sorties against observed siege machines or exposed harvesters. The enemy does not read undiscovered player buildings. Its reserve is finite; the Gravekeeper can recycle a limited number of losses while the crypt survives.
- The soul battery protects the throne. The Architect repairs sheltered defences through it. The Fanatic strengthens inner defenders when outer walls fall. The Deceiver has a vulnerable gate with an additional forward tower. A damaged northern wall offers another breach approach.
- Carry-over retains hero level, equipment, skills, research, surviving MAJ-and-above minions and existing revived bosses. Ordinary replacement troops and siege equipment are rebuilt for the next map. All banked gold and souls carry over in full from Act I and between strongholds, including fractional resource accumulators. There is no transfer tax, balance cap or minimum-balance top-up. No carry found: a level 20 veteran start with eight officers, a revived Gravelord, 3,500 gold and 180 souls is available.
- Veterans can advance from Colonel to one through five-star general. Each general raises at most six unranked troops, with a chosen skeleton/mage mix. Summons consume souls. Generals stay behind the assault, withdraw when threatened and accept Defend, Siege, Garrison and Assault commands. Siege screens nearby machines with limited pursuit; Assault commits the detachment to its target. Garrison can use friendly walls through existing ramps or guard a friendly building.
- Generals earn experience from their detachments' kills; nearby MAJ-and-above veterans earn experience from destroying fortress objectives. Veteran combat abilities and regeneration continue while commanding or riding a vehicle. Native temporary summons from a revived-boss general also count toward its six-troop detachment limit.
- Two-star and higher generals automatically use Lesser Mend when wounded troops need it: 35 of their own command mana, 10% nearby unit healing, 14s cooldown. Generals regenerate 2 mana/s to a maximum of 100.
- Necromancer Mend: [8], 55 mana, 24% nearby allied unit healing, 9s cooldown. Neither heal repairs buildings or vehicles.
- Boss revival capacity is 1/2/3/4/5 at hero levels 5/10/15/20/25. Enemy campaign generals cannot be revived and award loot, gold and souls.
- Barracks train weaker skeletons and mages that never gain rank, plus spectral scouts and bone engineers. Production queues may repeat, pause when resources/supply are insufficient and have individual rally points. Engineers automatically repair nearby damaged machines/buildings for 3 gold per 20 HP, once per second.
- Workshops build the Ossuary Siege Tower (six mage passengers) and Bonebreaker Assault Tank (eight skeleton passengers). Both have independent cannons that consume one soul per shot. Passengers fight while aboard, can unload and can survive a destroyed transport.
- Machine artwork now uses eight-direction sprite atlases derived from the approved concepts, with live passenger sprites on the decks. The two production PNGs total about 1.4 MB and decode to 4 MiB; no real-time 3D renderer, dynamic lights or model animation system is loaded. Health bars and click selection account for the taller silhouettes. Generation prompts and packing notes are in `assets/siege/README.md`.
- Mounted positions are authored against all eight sprite facings: four skeletons along each tank ledge and three mages in each tower balcony. Lower bodies are hidden behind the rails; idle warriors face outward. Mounted mage bolts originate from the displayed deck positions. All pose calculations are small 2D offsets using the existing unit sprites.
- Strongholds have overlapping forward fire and two inner towers (six towers total), a 30,000 HP gate, a 45,000 HP throne and strengthened garrisons. The battery reduces throne damage by 75% and general damage by 35% until destroyed. Dedicated siege cannon damage remains effective against structures. Existing unfinished saves upgrade once, preserving damage percentages and destroyed structures; breached strongholds do not receive newly spawned inner towers.
- Army limits: 16 barracks troops, four siege machines, 48 total nonhero units and 300 mobile enemies. Each general has six summons. Three engineers and four scouts maximum. Existing saves above the new limits retain their troops; further production waits for room. These are balance/testing values, not promised hardware capacity.
- Gatebreaker campaign honour: credited veterans and their detachments deal 5% more damage to structures after contributing three structural kills.
- Mercenaries and capturable enemy buildings are unavailable in the new campaign.

## Controls

- Click units or drag a selection; right-click to move or attack.
- Select a general, choose its order in the left command panel, then click a position.
- Select a barracks/workshop to train; select a machine to load/unload nearby eligible troops.
- Ctrl+F1–F9 assigns the current selection. F1–F9 recalls it; double-press centres the camera.
- Set an army rally point in the command panel; [F] regroups the nonhero army there.
- Ctrl+Shift+S / Ctrl+Shift+L quick saves/loads in Act II. The menu still supports named slots, export and import.
- The foothold autosaves when a map begins; the campaign also autosaves every 120 simulation seconds. Defeat offers autosave recovery. Losing the Necropolis prevents a late projectile from claiming victory afterward.
- [;] builds barracks; ['] builds a workshop; [,] builds a wall ramp; [/] builds a harvester on a well.
- Red minimap crosses indicate blocked routes. The Stronghold button centres the camera on the enemy fortress without revealing unexplored fog.
- After victory, return to collect loot or march onward. The command panel's Siege Complete button reopens the victory screen.

## Implementation and validation

### Launch feedback pass

- Madness uses the shared combat/decay logic in Act II, including after loading. Ordinary maddened guards remain temporary combatants and burn out; structures, supply wagons and enemy generals are dazed instead of converted. Loading clears protected entities' old corrupt Madness flags. Maddened camp guards cannot hibernate back into healthy reserves.
- Generals recruit once per 12 seconds, with a campaign-wide spacing of 1.5 seconds (at most 40 recruits/minute, subject to the six-troop detachment and 48-army limits). A skeleton costs 20 gold + 3 souls; a mage costs 30 gold + 5 souls. Barracks skeletons cost 70g/3 souls/10s; mages 100g/5 souls/14s. Act II kill gold is 45% of the previous reward and harvester gold rate is 80%; full resource carry-over is unchanged.
- Fortress walls/gates/towers/crypt/battery/throne have base health 7,000/30,000/10,000/14,000/10,000/45,000. Ordinary attacks deal 25% damage to main fortifications (65% to crypt/battery); siege-machine fire retains full damage. Field outposts keep their own tuning. Existing unfinished fortresses upgrade while retaining damage percentages and destroyed structures.
- Fresh strongholds change position and orientation. The Architect's gate faces north, the Gravekeeper's south and the Deceiver's east; rotating the entire fortress also moves internal objectives and guard homes. Roads, convoy destinations, raid exits and minimap objectives follow the new entrance. Existing saves retain their layout.
- Scouts reconnoitre the western approach; all personalities can raid an observed Necropolis after 90 seconds. Raids use finite reserves and cannot target an undiscovered base. Sorties contain 10 troops, or 14 for the Butcher.
- A workshop's Soulforge binds 20 souls for 800 gold, with a 15% price increase per use. Three siege upgrades cost 2,500/4,000/6,500 gold and 15/25/35 souls, adding 15% base health/damage per tier to current and future engines while preserving health percentage. Investments and exchange pricing carry between maps.
- The Act I carry stays recoverable until the first stronghold is won and successfully autosaved. Defeat offers “Restart with Act I army.” Starting the campaign no longer consumes the carry payload.
- Act I onboarding has eight essential steps, retaining Skip and contextual tips. Act II shows local garrison/reserve counts when hovering a scouted camp or placing a harvester; siege-machine loading buttons name the correct passenger type.
- Act I wells hold 2.5 times their former reserves. Older saves receive the extra stock once, including depleted wells. Waves 14–19/20–24/25–30 keep 90%/80%/70% of ordinary spawns; bosses remain, and late ordinary health is reduced a further 15%. From wave 14 onward the next automatic countdown waits until at most `max(20, 1.5 × wave)` enemies remain. Calling waves manually remains a player choice.

These are the first balance changes responding to the supplied playtest. Automated regression tests verify the mechanics; fresh player runs are still needed to compare the difficulty and resource surplus of both acts.

The new gameplay lives in `siege-campaign.js`; existing game and ramp code is retained. Enemy structures use destructible collision footprints rebuilt on load. Detachments, passenger references, queues, resources and campaign progression use the existing save graph. Legacy Act II saves retain their older terrain generator and wave rules.

Ground armies share bounded navigation caches. Route construction is budgeted per update, enemy strategy runs every few seconds, particles retain existing quality limits, and passengers do not run independent pathfinding or collision separation. Act II uses the existing reduced-memory sprite decoding by default; `&lowmem=0` explicitly requests full-size atlases. The FPS display now measures real elapsed time.

Run browser checks with Playwright installed (`npm install --no-save playwright` and `npx playwright install chromium`, or use an existing installation). Set `PLAYTEST_CHROMIUM` to an installed Chromium executable if needed:

```
node tests/siege-campaign.cjs
node tests/wall-ramps.cjs
node tests/siege-stress.cjs
node tests/siege-live.cjs
node tests/siege-exploration.cjs
node tests/siege-machines.cjs
node tests/siege-outposts.cjs
node tests/siege-map-life.cjs
node tests/launch-readiness.cjs
node tests/officer-tactics.cjs
node tests/officer-preview.cjs
node tests/act1-personal-army.cjs
node tests/soul-cart.cjs
node tests/soul-cart-preview.cjs
node tests/playability-feedback.cjs
```

This is the first playable campaign implementation. Buildings are drawn in cached canvas art; machines use compact pre-rendered sprites based on the approved illustrations in `concept-art/siege-machines`. Costs, difficulty, path congestion and performance still require playtesting across real devices. This is not a claim of a finished or balanced campaign.

### Field outposts and loot balance

Each well and landmark has an armed raising outpost and two destructible bone palisades, leaving open approaches. Well garrisons contain 8/16/26/36 guards by richness tier; landmark garrisons contain 16/20/24/30. Camp guards have more health, damage and armour, respond together when attacked, and can call 6–12 finite reserves in groups of six while their outpost survives. Destroying field defences does not trigger the main fortress breach. Distant garrisons deploy within 900 pixels of allies, with a global cap of 300 mobile enemies. Untouched idle guards can sleep again after 20 quiet seconds; wounded and targeted guards remain active. Sleeping never awards loot or kill credit.

Landmarks have a 65% cache chance. Field caches provide gold/souls, a 40% potion chance and a 45% chance of one equipment item. Equipment rarity odds are Common 72%, Rare 25%, Epic 2.8%, Legendary 0.2%. Generals award one equipment item with odds 30%/58%/11%/1%; the final King uses 20%/60%/18%/2%. Campaign tier improves item power without increasing rarity or item count. There are no guaranteed epic drops. Contents are fixed before opening and persist through saves; opening twice cannot duplicate rewards. Existing obtained items remain, while unopened caches adopt the new policy. Previously cleared explored sites and harvested wells stay cleared when older saves upgrade.

### Initial validation

The map-life suite passed 22 checks covering actual wagon movement and escort following, finite supply accounting, interception and delivery, enemy limits, saved convoy references, persistent wrecks, collision clearing and older-save defaults. The live deployment and save/load regression also passed after this addition.

The campaign suite passed 45 checks; the existing wall/ramp suite passed 30. A separate transfer check used the real completed Act I save: level 25 hero, six equipped items, 20 research unlocks and 15 eligible veterans including three revived bosses. It also verified a full-page pending-save resume and the final King encounter. `tests/siege-transfer.cjs` needs the local server and that play-session fixture.

The machine/stronghold suite passed 20 checks covering directional artwork, exterior/balcony slots, mounted spell origins, the 4 MiB image budget, turret coverage, siege breaches and existing-save upgrades. Direction review sheets and an in-game close-up are saved as `act2-loadedTank-mounted.png`, `act2-loadedTower-mounted.png` and `act2-machines-closeup.png`.

The live-startup regression uses the local server and leaves the real frame loop running after placement. It verifies continued simulation after the Necropolis, another building and save/load. Campaign navigation skips the unused Act I flow field. Legacy field costs use float64 working precision, and A* no longer shares the heap of a pending field rebuild. The reproduced startup stall spent about 18 seconds in that old field calculation; the corrected live run had a longest startup update below 8 ms. A large-map legacy field also completed in the regression while an interleaved A* search preserved its pending heap.

The current synthetic stress fixture loads the real sprite atlases at 1600×1000, medium effects, with 48 allied units, 300 mobile enemies and 92 structures. After integrating the newer baked siege artwork and boss movement, mean frame work was approximately 40 ms at 1× and 73 ms at 3×; p95 was approximately 54 ms and 101 ms. These measurements exclude browser scheduling/input latency and use headless Chromium, so they are not an FPS guarantee. Dense fights at 3× remain a performance limitation. Raw results are in `act2-benchmark.json`.

### Personal armies and tactical doctrines

`officer-tactics.js` adds a roster through the **Officers** button in both acts. Skeleton warriors and mages choose a role at 2LT, then one of two advanced branches at COL. Rename, pin and locate veterans through the roster. Names, training and pins survive save/load and veteran carry-over. Rank labels remain. Officer and Colonel uniforms use cached canvas overlays, including mounted troops. Act II uses the limits above. General recruits have 1.05× normal summon health and normal damage; barracks recruits have 0.9× health and 0.85× damage, without ranking up.

Act I also favours a personal army: its base summon allowance is six, increasing by one every three hero levels to a base maximum of twelve. Doctrine, research, equipment and Legion Lord affect the allowance, with a final ceiling of eighteen (minimum four). Mages retain their weighted slot cost and existing level-dependent mage limit. Legion Lord adds two allowance in Act I. Ordinary summons have 60% more health and 45% more damage; revived bosses and mercenaries retain their separate tuning. Upgrading older saves applies this strength change once, preserving injuries and existing troops even above the new allowance. The stronger stats carry with veterans into Act II. Thralls share a six-unit cap, Reinforce heals and refreshes one revenant, and the legacy temporary Army of the Dead is bounded at 6/8/10 soldiers. Both acts use the same officer appearance tiers, names and training. These numbers need full-run balance testing against the newer enemy commanders.

- **Bulwark:** slower, lighter attacks; stationary cover reduces damage to nearby allies and towers by 20%. Shield Rush drives back a bounded front rank. COL chooses Bastion (30% cover) or Breaker (stronger impact).
- **Reaver:** faster movement, stronger attacks and group sweeps. COL chooses Whirlwind (larger sweep) or Pursuer (faster movement/recovery).
- **Frostbinder:** weaker direct fire, individual ice stacks and actual movement slowing. COL chooses Glacier (three stacks freeze for 1.5 seconds) or Shatter (four stacks briefly freeze, with extra tower damage against chilled enemies). Bosses resist freezing; shared target cooldowns prevent permanent lock.
- **Hexcaster:** marks heavy targets, weakens armour and amplifies allied damage. COL chooses Rupture (stronger armour break) or Doom (stronger tower/focused-cannon synergy).

Officer mages give up the former universal lightning/MAJ spell package. Retraining near the base/workshop costs 200 gold and five souls and clears both choices. Siege machines can pay the same cost once for focused ammunition (+30% direct damage, no splash) or explosive ammunition (75px splash, −20% direct damage); both fire 15% more slowly.

Impacts use lightweight 2D velocity, mass, short airborne poses and bounded contact transfers. Movement substeps respect walls; bosses and heavy enemies move less. Physical hits shatter frozen targets. Ice crystals attach to each affected body. Flying dead bodies last 0.6 seconds, are capped at 24 and never become saved simulation entities. This is not a full ragdoll engine.

From wave four, Act I alternates swarm, armour, fast, ranged and mixed doctrines. Nonmixed waves favour one type (~75%) while retaining support troops and scheduled bosses. The HUD previews a doctrine and tower/officer counters. Act II camp doctrines persist in saves and appear on scouted camp hover; finite-reserve sorties vary composition without adding periodic Act I waves. Existing deployed camp guards retain their identities. Full player runs are still needed to tune these matchups and the smaller-army economy.

### Playability feedback

The top-bar **Repair All** button quotes its gold charge before use. It fully restores surviving friendly buildings (including the Necropolis and walls) and siege machines, excluding soldiers, heroes, enemies and destroyed structures. The base charge is half the replacement value proportional to missing health, with a 25-gold minimum. Building replacement value uses its current construction price and adds 50% per upgrade level; the free-to-place Necropolis uses a 500-gold valuation. Every successful use adds five percentage points to the repair multiplier. The counter persists through saves, Act II carry and stronghold transitions, and resets for a new run. Insufficient gold or no damage changes neither gold nor the counter. Repairs can be issued while manually paused and preserve that state.

`battle-feedback.js` records the pause state when Skills opens and restores it when Skills closes. Selection cards occupy a scrollable slot in the bottom HUD, beside the inventory, which remains visible, and empty-ground clicks clear selection. They hide during building placement. Respite controls are compact and remain inside the top bar.

Failed build clicks show a persistent, nonblocking reason without charging gold. Clicking a locked tower cancels the previous placement tool, preventing the following map click from placing the previously selected tower. Friendly tower/economy attacks create a clickable top-bar alert and bounded minimap pulses. In Act I, the opening four seconds of a new attack episode have a damage budget of 18% maximum HP immediately plus 12% per elapsed second; sustained attacks after that remain unthrottled. The episode resets after eight seconds without damage. Walls and the Necropolis retain their existing behaviour. This provides an initial response window rather than permanent damage immunity.

### Reliquary of the Vanquished

At hero level five, a scouted boss corpse offers **Revive fighter** or **Absorb soul**, through its selection panel or the top-bar **Reliquary** button. Bring the Necromancer within 360 pixels. Either choice consumes the corpse and all mana, requires at least 80% mana and uses the shared revival cooldown. Absorption works when revived-boss slots are full; the corpse cannot subsequently be revived, including through a stale reference. Enemy campaign generals still do not leave revivable corpses.

The first soul creates one noncombat cart pulled by a skeletal horse. It has no damage, projectiles, offensive abilities or ranks. Move, Hold and Follow orders control it. It does not consume Act II's army or machine allowance. Collected heads, active choices, absorption counts and wreck state use the normal save graph and persist across acts and strongholds. A gold diamond marks the cart or its wreck on the minimap.

All trophy families are retained, with up to three active near the army. Change the active selection with the cart within 300 pixels of the Necropolis. Initial effects are Abomination (15% extra shove/stagger recovery), Plague Mother (0.4% maximum health/second outside combat), Gravelord (10% ranked-troop XP), Stalker (6% marching speed), Rot King (6% incoming damage reduction), Leviathan (8% siege cannon/catapult/mortar cooldown recovery), Alpha Hound (5% ranked-troop attack cooldown recovery) and Bone Captain (1.5 health/second outside combat). Related elite types share these trophy families. Percentage effects grow to at most twice their initial value; fixed healing caps at three health/second. Further souls improve all heads with diminishing returns, while repeat souls also strengthen their own head. The radius grows from 300 toward 360. Cart health now follows the XP progression below. Absorption preserves current health percentage. Trophy healing requires five seconds without damage and no nearby enemy; the base healing aura remains active during combat. Neither repairs machines.

Destroying the cart switches its auras off and leaves a saved wreck. Bring the Necromancer within 160 to recover its trophies, then return to the Necropolis and rebuild for 300 gold, plus 75 per previous rebuild. The heads survive. Marching to the next map recovers any remaining old-map wreck so trophies cannot become stranded on an inaccessible map.

The concept and exact image-generation prompt are in `concept-art/soul-cart/`. The refined sculpt is shared in `tools/baker/soul_cart_detail.py`; both `soul_cart.py` and the GLB exporter use it. It adds a descending ribcage, jointed horse legs, recessed eye sockets, linked chains, ragged mourning cloth, curved wheelwork and a broken crown. The game art has eight headings, four movement frames, eight directional head families and a wreck, totalling about 6.9 MiB decoded. Sprites load only when the cart is owned; the detailed GLB and its embedded surface textures are not loaded during play. `soul-cart-directions.png`, `soul-cart-gameplay.png` and `soul-cart-trophies.png` are actual rendered previews.

### Stronghold alarms, the Red Gate standard, and the campaign route

All six strongholds begin with walls, at least six towers, a general and a 24-soldier fortified garrison. The Red Gate additionally has twelve bodyguards around its war standard. The first objective is to defeat the Butcher, clear enemy soldiers from a 195-pixel court and hold a living, unmounted troop or hero within 125 pixels of the standard for eight seconds. Siege machines and the support cart cannot claim it. Enemy presence slowly erases capture progress. Destroying the keep is optional here; later missions still require their general and throne to fall. Capture progress and completed objectives are saved.

Fortresses remain dormant until a player enters the gate/inner-court area or attacks a fortress structure, soldier or general. Idle fortresses do not produce reinforcements, supply caravans, sorties or Necropolis warbands. Once alerted, a small warband leaves on alternating flanks after 35 seconds, then every 65 seconds for the Butcher or 80 seconds for other generals. Warbands explicitly target the established Necropolis foothold; hidden harvesters still require observation. Destroying the Raising Crypt stops new warbands. There are at most 24 living dedicated Necropolis raiders, and all enemies remain within the existing 300-enemy cap. Passive spawning leaves 36 slots free for active counterattacks.

The Butcher responds to damage on his fortress, prioritises exposed siege machines and closes to melee instead of retreating at a short range. He has 22,000 health, 22 armour and 78 movement speed, a bounded pursuit area around the flag, a marked cleave and a direct charge. Defenders can open their own gate using a physical transit path; friendly troops still have to break through it. Unreachable raids can attack nearby blocking buildings. Other generals retain their individual tactical styles.

The campaign overview is available from the top bar, the campaign introduction and stronghold victory screen. It shows the fixed route through all six commanders, completed/current/locked locations, and the next deployment after a win. Inspecting a future commander does not unlock it. Opening/closing the map preserves manual pause. The route uses a compressed original gothic environment backdrop rather than flat terrain shapes. Menu environment art and prompts are preserved in `concept-art/campaign-map/`.

### Main menu and paused command plans

The main menu puts New Game, Continue, Load Saves, Tutorial/Field Guide, Settings and High Scores on the left. The right side animates a 40-actor autonomous battle vignette with the actual unit atlases over a static ruined battlefield. It reuses the existing render loop, runs at at most 24 frames/second (15 at Low), stops when hidden, has no pause button, and never advances the campaign or creates gameplay entities. Its private combat scene has real target selection, hits, deaths, officer knockbacks, ice and a necromancer eruption, capped at 100 effects and 18 projectiles. Its canvas is capped at 1100 × 850. Main-menu and campaign environment WebPs total about 768 KiB; each decoded background is about 6 MiB and is used in its own screen.

Unit orders can be issued while paused. Shift + right-click appends move/attack orders; Shift + minimap right-click also queues moves. Hold Shift when issuing a unit order to append it. There are at most eight waiting orders per unit. The normal order replaces the entire plan. Movement and attack targets execute through the existing simulation when resumed, with paths visible while paused/holding Shift. Queues and target references survive save/load. General formations do not overwrite a subordinate's active queued movement; a new general command or Regroup clears the old plan. This queue covers unit commands rather than spell-resource reservations.

Stronghold towers, crypts, batteries and keeps reuse cropped ray-traced building frames from the existing baked art, replacing their flat fallback geometry. Only two small cached frames per building family are retained; the original large atlases are not kept by this renderer.

Act II ground now gets a muted colour treatment, fine material grain and small weathering marks baked into its terrain canvas. These add no per-frame terrain rendering pass. The first stronghold and warband difficulty still need full player-run tuning; browser regression tests establish behaviour and resource/actor limits rather than a guaranteed FPS or win rate.

### Army support and sustained play

Act I victory is tied to defeating the Rot King on the final campaign wave. The next update cancels remaining timed spawns and opens the paused victory screen, without requiring stray enemies or other escorts to be hunted down. King defeat is saved explicitly. Older completed final-wave saves can recover from their exhausted wave plan and missing living King, or a remaining King corpse/bound soul. Reloading a winning save restores the victory choices. Endless explicitly resumes play, and Act II keeps its separate general-and-throne objective.

The cart has a base aura independent of its three trophy slots: 0.4% maximum health restored each second (including during combat) and +4% attack damage to nearby allied units. Siege cannons receive the damage bonus; machines still require repairs. Each boss absorption awards 100 XP, displayed in a progress bar in the cart card and Reliquary panel. The first level needs 150 XP and each subsequent threshold increases by 50. Level nine caps the base aura at 0.8% healing/second and +10% damage. Cart health starts at 2,400 with 12 armour and gains 350 per level, to 5,200. XP derives from saved absorption counts, so existing trophies receive their earned progression without a repeatable migration award. Upgrading existing saves and absorbing new souls preserve current health percentage. Trophy effects add to the base aura.

Revival and absorption share a 60/50/40/30/25-second cooldown at Necromancer levels 5/10/15/20/25, before research modifiers. The mana requirement is unchanged.

**Defend Here [H]** in the selection card anchors each selected minion at its current location, fights within weapon range without chasing, and returns after displacement. Ordinary crowd separation does not slide defenders away. A move or Follow [F] releases the order. Anchors persist in saves. Act II generals keep recruiting while anchored; their detachments defend around the position. A new general command releases the fixed anchor.

Grave Cataclysm uses a 220/240/260 radius, 750/1,100/1,450 base damage and +3.5% damage per Necromancer level above six, before spell modifiers. It pierces armour, stuns ordinary enemies for two seconds and elites for 0.7 seconds, and retains the original mana, cooldown, telegraph and capped thrall rules. The aim preview and tooltip use the same stats.

Animated glow colours previously created a new cached canvas for every distinct floating-point alpha, with no eviction. Both glow caches now quantise alpha to 17 values and hold at most 128 images each. This bounds long-session cache growth; it is not an FPS guarantee. `tests/wave17-performance.cjs` provides a synthetic 400-enemy workload with sprites loaded, simulation/render timings and CPU sampling. It does not replay a player's actual wave-17 save or establish laptop hardware requirements.

### Artwork loading gate

The full-screen loader stays above the menu and battlefield until the classic unit atlases are decoded and all requested image assets have finished their renderer callbacks. The gate also covers later lazy-loaded models and freezes campaign time without altering the player’s pause preference. Act II prewarms the four compact stronghold sprite families. Failed artwork keeps the screen covered with a reload action; a live run is quick-saved before a user-requested reload. Source-image strings and completed image records are not retained by the tracker.
