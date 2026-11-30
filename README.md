# Frostpine — Survive the Long Night

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/adewahid/makefun-survival-game-20261201/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/adewahid/makefun-survival-game-20261201/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200)

An original survival game built for the [make.fun](https://make.fun/c/best-survival-game-20261130-2200) competition **Make the best survival game**. Referral code: `zsgcm8j7`.

## The game

You are a lone ranger in Frostpine, a cold pine valley. Survive **five nights** — until dawn of Day 6 — while hunger gnaws and wolves hunt in the dark.

- **Day/night cycle** — a full 24-hour clock with dawn, bright days, golden dusk and moonlit nights. Wolves only come out after dark.
- **Health & hunger** — both shown on screen at all times. Hunger drains faster at night; starving drains health.
- **Gather** — chop pines for wood, mine boulders for stone, pick berry bushes for food (bushes regrow).
- **Build** — a **campfire** (5 wood + 2 stone) gives warmth, light and healing, and wolves fear its glow; a **shelter** (8 wood) lets you rest and heal through the night.
- **Threat** — wolves stalk you at night, bite for 12 health, and can be driven off with your axe. A slain wolf drops meat.
- **Win / lose** — reach dawn of Day 6 to win; fall to hunger or wolves and the valley keeps you.

## Controls

| Key | Action |
| --- | --- |
| WASD / Arrow keys | Move |
| Mouse click | Swing the axe (attack wolves, chop/mine nearby) |
| E | Gather the nearest tree, rock or berry bush |
| 1 | Eat berries (+22 hunger) |
| 2 | Eat meat (+30 hunger) |
| 3 | Build campfire (5 wood + 2 stone) |
| 4 | Build shelter (8 wood) |
| P | Pause |
| M | Mute |
| R | Restart |
| Enter | Start |

## Play it

No build step, no network request — plain static files. Serve `game/` with any static server and open `game/index.html` in desktop Chrome:

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Or open `game/index.html` directly from any static host. All sound is synthesized with WebAudio; there are no audio, image or font files to fetch.

Screenshot scenes (real renders of the game's own code) live in `screenshots/`: `1-day.jpg` (day gathering), `2-night.jpg` (night, campfire and wolves), `3-build.jpg` (campfire + shelter at dusk), `4-start.jpg` (title screen).

## How it is built

- `game/index.html` + `game/src/*.js` — the game itself (canvas 2D, ES modules, no libraries).
- `main.ts` — the entry program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with `vendor/makefun-game.ts`.
- `vendor/makefun-game.ts` — copied unchanged from the competition kit.

## License

MIT — see [LICENSE](LICENSE).
