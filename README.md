# Sunset Kart Grand Prix

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/jiangyangfanbaba/sunset-kart-grand-prix/rank.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/jiangyangfanbaba/sunset-kart-grand-prix/reward.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

A top-down 2D kart racer built for the [make.fun](https://make.fun) best kart racer game competition. Race the Sunset Loop track against five opponents over 3 laps, grab items, drift for a mini-boost, and cross the finish line first.

## How to play

Serve the game locally and open it in desktop Chrome:

```bash
node serve.ts
```

Then open http://localhost:8080

- **Arrows / WASD** — drive
- **Shift** — drift (mini-boost on release)
- **Space** — use item
- **P** — pause
- **M** — mute

## The game

- 6 karts: you drive the red Pip; opponents are Momo, Ziggy, Bramble, Luna and Kip
- 3 laps of the Sunset Loop track, with off-track slowdown
- Items: Turbo Berry (boost), Oil Slick, Rocket and Bubble Shield, from 4 item boxes on the track
- 3-2-1-GO countdown, rank / LAP / timer HUD, finish standings table and confetti
- WebAudio-synthesised sounds, no network requests, plays offline

## Layout

- `game/` — the static game (plays offline in desktop Chrome)
- `screenshots/` — 4 real screenshots of the game
- `main.ts` — hands the game in (copies `game/` and `screenshots/` and writes `dossier.json`)
- `vendor/makefun-game.ts` — the kit's library, unchanged
- `LICENSE` — MIT

## License

MIT
