# Tumbleworks — a physics sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/daring-otter-85/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/daring-otter-85/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Build it. Break it. Launch it. **Tumbleworks** is a complete physics
sandbox that plays offline in a desktop browser: a hand-written 2D
rigid-body engine (no libraries), a build/spawn toolbar, and four
missions to take on.

- **A real physics engine, written for this game**: circles and boxes
  with mass, restitution and friction, SAT collision solving with
  impulses and friction, springs, ropes, pins and motor wheels, gravity
  and wind you can tune live, slow motion, and a sleep system that keeps
  tall stacks calm. Balls bounce, planks seesaw, towers really topple.
- **Build with eleven tools**: grab and fling parts, drop steel and
  bouncy balls, crates, planks and motor wheels, join parts with springs
  and ropes, pin anything in place, or detonate a bomb and watch the
  chaos. Shift+arrows rotate a plank before you place it.
- **Four missions, not just free play**: Free Play (smash the castle),
  **Bridge the Gap** (pin planks across the chasm, then drive the cart
  over), **Topple the Tower** (three cannonballs, knock eight blocks
  down) and **Hoop Shot** (slingshot balls into the basket). Each pays
  stars and score; the best score and stars are kept between visits.
- **Feel and polish**: impact particles and dust, screen shake, floating
  score popups, a combo meter, a slingshot drag, and every sound
  synthesized with WebAudio — thuds pitched by impact, pops, and a
  fanfare when a mission completes. No audio files, no network requests.

## Play it

Serve the `game/` folder with any static file server and open
`game/index.html` in a desktop browser, e.g.:

```sh
cd game && python3 -m http.server 8077   # then open http://localhost:8077
```

Or, from this repository root: `node serve.ts` (serves `game/` on
http://localhost:8080). It plays fully offline — no network requests,
no build step.

**Controls**: mouse builds and drags · keys `1`–`0` pick tools · `E`
erase · `Space` pause · `C` clear · `M` sound · `R` reset mission ·
`G` drive the cart · arrow keys tune gravity and wind · `Shift`+arrows
rotate a plank before placing it.

## How it is built

The game is one static page, `game/index.html`, with its source split
into one file per job under `game/src/`:

- `config.js` — every tuning number, colour and tool definition
- `random.js` — the seeded RNG that makes screenshot scenes repeatable
- `physics.js` — the rigid-body engine: bodies, SAT collisions, springs,
  ropes, pins, motors and the solver
- `world.js` — the world state: spawning, missions, scoring, particles
- `input.js` — mouse, keyboard and the toolbar's hit-testing
- `render.js` — everything drawn on one canvas, including the toolbar
- `audio.js` — synthesized WebAudio sounds
- `shots.js` — the four deterministic screenshot scenes
  (`?shot=start|build|play|end` with `&seed=N`)

The screenshots in `screenshots/` are real renders of the game in a
browser, staged through the game's own `?shot=` scenes.

## Handing it in

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with
the vendored make.fun library in `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
