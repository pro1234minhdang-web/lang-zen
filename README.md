# Làng Zen

Walk through a Vietnamese village on Tết night. Meet Bà Tư under the flowering mai, carry Cô Út’s tea to the river, or shape a celadon cup and choose who gets the first pour. The village, conversations and controls are in Vietnamese.

[Download the game](https://github.com/pro1234minhdang-web/lang-zen/releases/latest) · [See the animation comparisons](VERIFICATION.md) · [Artwork and credits](CREDITS.md)

![Lanterns and the flowering mai in the village square](docs/square.png)

## Play

Download **Lang-Zen.html** from the release and open it in Chrome or Edge with WebGL 2 and hardware acceleration. It works offline. For a hosted copy, extract **Lang-Zen-Site.zip** and run `python -m http.server 4186 --bind 127.0.0.1` in the folder containing index.html. Open [the market](http://127.0.0.1:4186/?view=market) or [the lighter rendering preset](http://127.0.0.1:4186/?view=market&quality=low).

Progress is stored in the current browser profile. An offline file and a local server have separate saves. Keep the same address and port to resume a visit.

| Action | Keyboard or mouse |
| --- | --- |
| Walk or run | W A S D, Shift |
| Look around | Drag, pointer lock or arrow keys |
| Interact with the highlighted person, seat, item or door | E or Enter |
| Read the journal | Q |
| Open a collected lì xì | L |
| Navigate dialogue | Tab or Shift+Tab, Enter |
| Back out of an activity | Escape |
| Show or hide the interface | H |

On touchscreens, use the movement pad, drag to look and tap the action prompt. The journal has a world motion setting. Turn it on for moving villagers, falling petals, swaying lanterns and ripples. Camera motion can stay reduced.

## Walks worth taking

- **Sân mai** — Start with Bà Tư. Change your aim between envelopes, then inspect the letters in the journal.
- **Gốm Làng Zen → Suối Trúc → Trà chiều** — Make a cup on the wheel, collect spring water and portion the tea. Choose Bà Tư or Ông Bảy and take it to them.
- **Quán Zen** — Follow the lane past the gate and sit down for a view of the restaurant. The empty stands are reserved for future display cups.
- **Riverside and lookout** — Walk past the ferry landing or approach the ridge via the bamboo railings near the fields.

## Develop

Use Node.js 24 and npm. The production build includes local textures, fonts and glTF assets. Blender is only needed to work on the editable models.

```sh
npm ci
npm run dev
npm run typecheck
npm run build
npm run preview
```

To build all three downloads after `npm run build`, run `python tools/package_game.py --out packages/first`. Use Python 3.10 or newer and a fresh output directory. The script follows the asset names in the production HTML and verifies both ZIP archives. It writes SHA-256 checksums alongside the downloads.

## Project layout

| Location | Contents |
| --- | --- |
| `src/scene/` | Architecture, vegetation, clothing, character rigs, water and rendering |
| `src/game/` | Movement, quests, dialogue, ceramics, tea, envelopes and sight lines |
| `src/plan.ts`, `src/rooms.ts`, `src/travel.ts` | Building positions, door geometry, terrain and collision |
| `models/` | Editable Blender sources, generators and scan manifests |
| `tests/` | Playwright and simulation checks |
| `tools/` | Packaging and portable Blender copies |

See [verification and limitations](VERIFICATION.md) for test commands and the scope of the performance figures.
