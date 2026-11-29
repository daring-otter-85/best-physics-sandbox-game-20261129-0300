// Tumbleworks boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast
// one), and the renderer paints what is there. The game moves between four
// screens: title, play, paused and mission complete.
//
// ?seed=N fixes the random pattern. ?shot=start|build|play|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { BEST_KEY, STARS_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, resetWorld, step, driveCart, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_MISSION_DONE } from './world.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_CLEAR, ACTION_SOUND, ACTION_RESET, ACTION_DRIVE } from './input.js';
import { createRenderer, draw } from './render.js';
import { stageShot } from './shots.js';
import { createAudio, playThud, playPop, playClick, playFanfare } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
// Exposed for play-testing and debugging (and for the ?shot= harness).
window.__world = world;
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas, world);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function readStars() {
  try {
    return JSON.parse(window.localStorage.getItem(STARS_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function saveStars(stars) {
  try {
    window.localStorage.setItem(STARS_KEY, JSON.stringify(stars));
  } catch {
    // Storage can be off: the stars then last this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    draw(renderer, world, input, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let stars = readStars();
  let accumulator = 0;
  let last = performance.now();
  let fanfarePlayed = false;

  resetWorld(world, 'free');

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    screen = SCREEN_PLAY;
    announce('Playing. Build, break and launch things.');
  }

  function switchMission(name) {
    resetWorld(world, name);
    screen = SCREEN_PLAY;
    fanfarePlayed = false;
    announce(`Mission: ${name}.`);
  }

  function endMission() {
    screen = SCREEN_MISSION_DONE;
    const earned = world.missionState.stars;
    if (earned > (stars[world.mission] ?? 0)) {
      stars[world.mission] = earned;
      saveStars(stars);
    }
    if (world.score > best) {
      best = world.score;
      saveBest(best);
    }
    if (!fanfarePlayed) {
      playFanfare(audio);
      fanfarePlayed = true;
    }
    announce(`Mission complete. ${world.missionState.note}`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      playClick(audio);
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_MISSION_DONE) {
        screen = SCREEN_PLAY;
        resetWorld(world, world.mission);
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_CLEAR) {
      resetWorld(world, world.mission);
      screen = SCREEN_PLAY;
      announce('Cleared. Fresh scene.');
    }
    if (actions & ACTION_SOUND) {
      audio.enabled = !audio.enabled;
      announce(audio.enabled ? 'Sound on.' : 'Sound off.');
    }
    if (actions & ACTION_RESET) {
      resetWorld(world, world.mission);
      screen = SCREEN_PLAY;
      fanfarePlayed = false;
      announce('Mission reset.');
    }
    if (actions & ACTION_DRIVE) {
      if (world.cart) driveCart(world, !world.cart.driving);
    }
    // Mission chips: input.js records the click's target mission, if any.
    if (input.pendingMission) {
      const name = input.pendingMission;
      input.pendingMission = null;
      if (name !== world.mission) switchMission(name);
    }
    if (input.pendingDriveToggle) {
      input.pendingDriveToggle = false;
      if (world.cart) driveCart(world, !world.cart.driving);
    }
  }

  function stepFrame() {
    if (screen === SCREEN_TITLE) {
      // Attract mode: the castle idles behind the title.
      step(world, STEP);
      return;
    }
    // The grab spring pulls the held body toward the cursor each step.
    input.applyGrab(STEP);
    const events = step(world, STEP);
    for (const event of events) {
      if (event.strength > 0.25) playThud(audio, event.strength);
    }
    if (world.missionState.done && screen === SCREEN_PLAY) endMission();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        stepFrame();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    draw(renderer, world, input, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting things fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Tumbleworks. Click to play.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
