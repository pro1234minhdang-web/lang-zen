# Playtest notes

These are in-engine captures from the development builds. The comparisons show changes made to the character meshes and the tea delivery.

| Before | After |
| --- | --- |
| ![Earlier three-strand twist](docs/braid-before.png) | ![Woven plait with a narrow binding and tapered ends](docs/braid-after.png) |
| ![Offering remains in front of the camera](docs/handoff-before.png) | ![Bà Tư lifts the cup from the tray and drinks](docs/handoff-after.png) |

## Checks run in Chrome

| Area | Observations |
| --- | --- |
| Envelopes | In the initial test all 12 could be selected through the trunk. After the sight-line change, all 12 were reachable from the near side and none from behind the trunk. Repeating the interaction at the same aim did not collect another envelope. |
| Doors and stalls | Checked the Gốm Làng Zen hinge in motion and verified that closed leaves and wall panels stop conversation. The same NPC could be reached through the open doorway. The back panel of a market stall blocked its prompt. The doorway probe temporarily positioned an NPC on the far side in an isolated test profile. |
| Stories | The eight-envelope chain, market delivery, reward, reload and reset passed. The pottery, spring water, tea and recipient-choice suite passed 101 checks. |
| Handoff | Across the two possible cup recipients and the separate Cô Út delivery, the rim reached the lower lip, mouth animation paused for the sip, and the reward was applied once. The same sequences passed with touch input at 390 × 844. [Mobile capture](docs/tea-mobile.png) |
| Motion | Measured 25 actors, 50 rigged hands and 8 carried lanterns. Worst sampled sole displacement in one frame at a 30 Hz step fell from 76.3 mm to 9.4 mm. Maximum drift over a full support phase was 24.8 mm. Sampled hair roots stayed attached through turns, stops, pause and resume. |
| Water and lighting | 33 water checks passed for the river, spring basin and pond. Checked reflection captures, shader state, shadow cascades, paused motion and the lighter preset. The effects test observed changing kiln, smoke, petal, kite and lantern data. |
| Quán Zen | Walked through the entrance, sat and stood at eight seats, verified six empty display positions and exited. |
| Camera | On one GeForce RTX 3060 with Chrome and a 1920 × 1080 drawing buffer, a market sweep measured 17.85 ms median and 28.4 ms at the 95th percentile. Results depend on the GPU and viewport. |

## Reproduce selected checks

Use a production build served on loopback. The tests require a local Chrome installation and Python Playwright. Each browser context starts with its own storage. The scripts support a native graphics run with `ZEN_NATIVE=1`.

```powershell
$env:LANGZEN_BASE = 'http://127.0.0.1:4186/'
$env:ZEN_NATIVE = '1'
$env:LANGZEN_EVIDENCE = '.scratch/evidence'
python tests/sight.py
python tests/movement.py --fast
python tests/sip.py --touch
python tests/speech.py --fast
python tests/e2e_celadon.py
python tests/e2e_water.py
python tests/packet.py --touch
python tests/pan.py --loop
```

## Limits of this build

- Touch tests used an emulated viewport on a desktop GPU. Device-specific mobile frame rates and thermal behaviour are unmeasured.
- The character motion is procedural. Small contact errors can occur on sharp turns. The conversational framing and sipping action are skippable.
- Ground-floor routes and selected activities are playable. Upper floors are scenery. Some residents still share tasks or routes. The cup stands in Quán Zen are reserved for display.
- Interaction checks use the modeled footprint and height of major opaque surfaces. Tiny props, individual leaves and thin twigs are excluded.
- Chrome reported three shader compiler warnings during the story run. There were no page or console errors in that run.
