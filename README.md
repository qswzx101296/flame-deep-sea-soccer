# 绿茵对决：烈焰联队 vs 深海竞技

![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)
![rank](https://make.fun/badge/best-soccer-game-20261207-1600/qswzx101296/flame-deep-sea-soccer/rank.svg)
![reward](https://make.fun/badge/best-soccer-game-20261207-1600/qswzx101296/flame-deep-sea-soccer/reward.svg)

A complete, original 11v11 soccer game in pure Canvas 2D, entered in the
[make.fun best soccer game bounty](https://make.fun/c/best-soccer-game-20261207-1600).
Flame United (red, you) play Deep Sea FC (blue) over a 90-second match with a
live scoreboard and clock, travelling passes, rising shots, pressing,
tackling, stamina, a reacting crowd with synthesized sound, throw-ins,
corners, goal kicks, golden-goal overtime and a full-time stats screen.

## Play

Serve the `game/` folder with any static file server and open `index.html`
in a desktop browser. No network requests, no build step, no dependencies.

- Move: WASD or arrow keys
- Sprint: Shift (drains stamina)
- Pass: X (the ball travels to a lead point; mouse position biases the choice)
- Shoot: hold Space to charge, release to shoot; mouse aims the corner
- Tackle: C · Switch player: Q · Pause: P · Restart after full time: R

Organized attacks beat ball-chasing: move the ball to open teammates, draw
the press, then shoot from space.

## Source layout

- `game/pitch.js` — pitch geometry, markings, goals, post bounces
- `game/players.js` — formations, team shape, pressing, support runs, stamina
- `game/ball.js` — ball physics, pass leads, shot height, interceptions
- `game/match.js` — match state machine, restarts, golden goal, screenshot scenes
- `game/input.js` — keyboard and mouse input, shot charging
- `game/crowd.js` — crowd stands, confetti, WebAudio synthesized sound
- `game/main.js` — boot, fixed-step loop, HUD updates
- `main.ts` — copies `game/` and `screenshots/` to the output and builds the dossier

## License

MIT. Team names, art and sounds are original to this entry.
