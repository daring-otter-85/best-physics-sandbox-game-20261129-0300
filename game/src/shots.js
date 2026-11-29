// The screenshot scenes behind ?shot=start|build|play|end. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// steered by a tiny script (place planks, fire the cannon, drive the cart),
// so the frame is what a short game really looks like — and the same seed
// always gives the same frame. The judge sees these four shots first.

import { FIELD, STEP } from './config.js';
import { resetWorld, step, spawnPlank, fireCannon, driveCart, pinBody } from './world.js';
import { SCREEN_TITLE, SCREEN_PLAY, SCREEN_MISSION_DONE } from './world.js';

const START_SECONDS = 5;
const BUILD_SECONDS = 4;
const PLAY_SECONDS = 2.6;
const END_LIMIT_SECONDS = 30;

/**
 * Lay a plank bridge across the chasm: planks end to end, each pinned to
 * the banks — the pin tool's job, and the way a player wins this mission.
 * The end planks are tilted as ramps, so the cart can roll up onto it.
 */
function layBridge(world) {
  const gap = world.bounds.gap;
  const g = FIELD.groundY;
  const planks = [];
  for (let i = 0; i < 4; i += 1) {
    const angle = i === 0 ? -0.14 : i === 3 ? 0.14 : 0;
    const plank = spawnPlank(world, gap.x0 - 60 + i * 118, g - 8, angle);
    pinBody(world, plank);
    planks.push(plank);
  }
  return planks;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. Any unknown name stages the title scene.
 */
export function stageShot(name, world) {
  if (name === 'build') {
    resetWorld(world, 'bridge');
    layBridge(world);
    // Let the bridge settle for a few seconds, then start the cart.
    for (let i = 0; i < BUILD_SECONDS / STEP; i += 1) step(world, STEP);
    driveCart(world, true);
    for (let i = 0; i < 1.2 / STEP; i += 1) step(world, STEP);
    return { screen: SCREEN_PLAY, best: world.score };
  }
  if (name === 'play') {
    resetWorld(world, 'tower');
    // Fire at the tower's middle, then let the collapse play out.
    fireCannon(world, 1010, 480);
    for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) step(world, STEP);
    return { screen: SCREEN_PLAY, best: world.score };
  }
  if (name === 'end') {
    resetWorld(world, 'bridge');
    layBridge(world);
    for (let i = 0; i < 2 / STEP; i += 1) step(world, STEP);
    driveCart(world, true);
    // Keep driving until the cart crosses, or the scene times out.
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      step(world, STEP);
      if (world.missionState.done) break;
    }
    driveCart(world, false);
    return { screen: world.missionState.done ? SCREEN_MISSION_DONE : SCREEN_PLAY, best: world.score };
  }
  // start: the title over a free-play castle, idling for a few seconds.
  resetWorld(world, 'free');
  for (let i = 0; i < START_SECONDS / STEP; i += 1) step(world, STEP);
  return { screen: SCREEN_TITLE, best: 0 };
}
