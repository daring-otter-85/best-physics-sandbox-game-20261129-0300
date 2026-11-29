// Tumbleworks world — the state the engine simulates: bodies, constraints,
// particles, the score, and the four missions. A mission is a preset scene
// plus a win check; the world does not know how it is drawn or clicked.

import { FIELD, PHYSICS, PALETTE } from './config.js';
import { createBody, createConstraint, setStatic, wakeNear, makeBoundsBodies, stepWorld, CONSTRAINT_SPRING, CONSTRAINT_ROPE } from './physics.js';
import { range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_MISSION_DONE = 'done';

export function createWorld(random) {
  const world = {
    random,
    bodies: [],
    constraints: [],
    particles: [],
    popups: [],
    bounds: {
      left: 0,
      right: FIELD.width,
      top: FIELD.toolbarH,
      groundY: FIELD.groundY,
      gap: null,
      wallLeft: null,
      wallRight: null,
      wallTop: null,
      ground: null,
    },
    mission: 'free',
    missionState: null,
    score: 0,
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    partsPlaced: 0,
    shake: 0,
    time: 0,
    gravity: PHYSICS.gravity,
    wind: 0,
    timeScale: 1,
    paused: false,
    soundOn: true,
    cart: null,
    cannon: null,
    basket: null,
    ballsLeft: 0,
    message: '',
    messageTimer: 0,
  };
  const walls = makeBoundsBodies();
  Object.assign(world.bounds, walls);
  return world;
}

/** Drop every body and constraint and load a mission's preset scene. */
export function resetWorld(world, mission) {
  world.bodies = [];
  world.constraints = [];
  world.particles = [];
  world.popups = [];
  world.mission = mission;
  world.score = 0;
  world.combo = 0;
  world.comboTimer = 0;
  world.bestCombo = 0;
  world.partsPlaced = 0;
  world.shake = 0;
  world.time = 0;
  world.gravity = PHYSICS.gravity;
  world.wind = 0;
  world.timeScale = 1;
  world.paused = false;
  world.cart = null;
  world.cannon = null;
  world.basket = null;
  world.ballsLeft = 0;
  world.message = '';
  world.messageTimer = 0;
  world.bounds.gap = null;
  world.missionState = { done: false, stars: 0, note: '' };
  if (mission === 'bridge') buildBridgeScene(world);
  else if (mission === 'tower') buildTowerScene(world);
  else if (mission === 'hoop') buildHoopScene(world);
  else buildFreeScene(world);
}

// ---- Spawning ---------------------------------------------------------------

export function addBody(world, body) {
  if (world.bodies.length >= PHYSICS.maxBodies) return null;
  world.bodies.push(body);
  world.partsPlaced += 1;
  return body;
}

export function spawnBall(world, x, y, material) {
  const isRubber = material === 'rubber';
  return addBody(world, createBody({
    shape: 'circle',
    x,
    y,
    r: isRubber ? 22 : 26,
    material,
    color: isRubber ? PALETTE.rubber : PALETTE.steel,
    colorDark: isRubber ? PALETTE.rubberDark : PALETTE.steelDark,
    label: isRubber ? 'bouncy' : 'steel',
  }));
}

export function spawnBox(world, x, y, angle = 0) {
  return addBody(world, createBody({
    shape: 'box', x, y, angle, hw: 26, hh: 26, material: 'wood',
    color: PALETTE.wood, colorDark: PALETTE.woodDark, label: 'crate',
  }));
}

export function spawnPlank(world, x, y, angle = 0) {
  return addBody(world, createBody({
    shape: 'box', x, y, angle, hw: 62, hh: 8, material: 'wood',
    color: PALETTE.woodLight, colorDark: PALETTE.woodDark, label: 'plank',
  }));
}

export function spawnWheel(world, x, y) {
  const wheel = addBody(world, createBody({
    shape: 'circle', x, y, r: 24, material: 'rubber',
    color: PALETTE.wheel, colorDark: '#22252d', wheel: true,
    motorSpeed: 14, label: 'wheel',
  }));
  return wheel;
}

export function spawnGlass(world, x, y) {
  return addBody(world, createBody({
    shape: 'box', x, y, hw: 22, hh: 22, material: 'glass',
    color: PALETTE.glass, colorDark: '#7fb8d4', label: 'glass',
  }));
}

export function removeBody(world, body) {
  world.bodies = world.bodies.filter((b) => b !== body);
  world.constraints = world.constraints.filter((c) => c.a !== body && c.b !== body);
  if (world.cart && (world.cart.chassis === body || world.cart.wheels.includes(body))) {
    world.cart = null;
  }
}

export function bodyAt(world, x, y) {
  // Topmost body first: later bodies draw on top.
  for (let i = world.bodies.length - 1; i >= 0; i -= 1) {
    const b = world.bodies[i];
    if (b.static) continue;
    if (b.shape === 'circle') {
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 4) return b;
    } else {
      const dx = x - b.x;
      const dy = y - b.y;
      const c = Math.cos(-b.angle);
      const s = Math.sin(-b.angle);
      const lx = dx * c - dy * s;
      const ly = dx * s + dy * c;
      if (Math.abs(lx) <= b.hw + 4 && Math.abs(ly) <= b.hh + 4) return b;
    }
  }
  return null;
}

export function linkSpring(world, a, ax, ay, b, bx, by) {
  const pa = { x: a.x + ax, y: a.y + ay };
  const pb = { x: b.x + bx, y: b.y + by };
  const rest = Math.hypot(pb.x - pa.x, pb.y - pa.y);
  const c = createConstraint(CONSTRAINT_SPRING, a, b, {
    ax, ay, bx, by, restLength: rest, stiffness: 0.35, damping: 0.6,
  });
  world.constraints.push(c);
  wakeNear(world, pa.x, pa.y, 200);
  return c;
}

export function linkRope(world, a, ax, ay, b, bx, by) {
  const pa = { x: a.x + ax, y: a.y + ay };
  const pb = { x: b.x + bx, y: b.y + by };
  const c = createConstraint(CONSTRAINT_ROPE, a, b, {
    ax, ay, bx, by, maxLength: Math.hypot(pb.x - pa.x, pb.y - pa.y) + 6,
  });
  world.constraints.push(c);
  wakeNear(world, pa.x, pa.y, 200);
  return c;
}

export function pinBody(world, body) {
  setStatic(body, !body.static);
  wakeNear(world, body.x, body.y, 120);
  return body.static;
}

/** A bomb: radial impulse, particles, shake — and a little score for chaos. */
export function detonate(world, x, y) {
  const radius = 260;
  const power = 1500;
  for (const body of world.bodies) {
    if (body.static) continue;
    const dx = body.x - x;
    const dy = body.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius + Math.max(body.r, body.hw)) continue;
    const falloff = 1 - dist / (radius + 60);
    const nx = dist === 0 ? 0 : dx / dist;
    const ny = dist === 0 ? -1 : dy / dist;
    const impulse = power * falloff;
    body.vx += nx * impulse * body.invMass * 60;
    body.vy += (ny * impulse - 260 * falloff) * body.invMass * 60;
    body.angVel += (world.random() - 0.5) * 14 * falloff;
    body.asleep = false;
    body.sleepTimer = 0;
  }
  burst(world, x, y, 42, '#ffb020', 320);
  burst(world, x, y, 26, '#e5534b', 240);
  burst(world, x, y, 18, '#5a5f6e', 140);
  world.shake = Math.max(world.shake, 16);
  addScore(world, 25, x, y, 'BOOM! +25');
}

export function burst(world, x, y, count, color, speed) {
  for (let i = 0; i < count; i += 1) {
    const angle = world.random() * Math.PI * 2;
    const v = speed * (0.3 + world.random() * 0.7);
    world.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v - 60,
      life: 0.5 + world.random() * 0.7,
      maxLife: 1.2,
      size: 2 + world.random() * 4,
      color,
      gravity: 500,
    });
  }
}

export function addScore(world, points, x, y, text) {
  world.score += points;
  world.combo += 1;
  world.comboTimer = 1.2;
  world.bestCombo = Math.max(world.bestCombo, world.combo);
  if (text) world.popups.push({ x, y, text, life: 1.1, maxLife: 1.1 });
}

export function showMessage(world, text, seconds = 2.5) {
  world.message = text;
  world.messageTimer = seconds;
}

// ---- The step ---------------------------------------------------------------

export function step(world, dt) {
  world.time += dt;
  if (world.comboTimer > 0) {
    world.comboTimer -= dt;
    if (world.comboTimer <= 0) world.combo = 0;
  }
  if (world.messageTimer > 0) world.messageTimer -= dt;
  world.shake = Math.max(0, world.shake - dt * 30);

  const events = stepWorld(world, dt * world.timeScale, world.gravity, world.wind);
  for (const event of events) {
    const speed = event.strength;
    burst(world, event.x, event.y, Math.round(2 + speed * 10), '#d8c9a3', 90 + speed * 160);
    if (speed > 0.35) addScore(world, Math.round(speed * 20), event.x, event.y - 12, '');
    if (speed > 0.55) world.shake = Math.max(world.shake, speed * 7);
  }

  // Particles and popups age out.
  for (const p of world.particles) {
    p.life -= dt;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const p of world.popups) {
    p.life -= dt;
    p.y -= 34 * dt;
  }
  world.popups = world.popups.filter((p) => p.life > 0);

  // Anything that fell into the chasm (or off the bottom) is gone for good.
  world.bodies = world.bodies.filter((b) => b.y < FIELD.height + 400);
  world.constraints = world.constraints.filter((c) => !c.broken && world.bodies.includes(c.a) && world.bodies.includes(c.b));

  checkMission(world);
  return events;
}

// ---- Mission scenes ---------------------------------------------------------

function staticBox(world, x, y, hw, hh, color, colorDark, label = '') {
  const b = createBody({
    shape: 'box', x, y, hw, hh, static: true, material: 'wood',
    color, colorDark, label,
  });
  world.bodies.push(b);
  return b;
}

/** Free play: a little castle to smash, a ramp, and a few balls to start. */
function buildFreeScene(world) {
  const g = FIELD.groundY;
  const cx = 880;
  // Castle: two towers with a plank bridge between them.
  for (let row = 0; row < 3; row += 1) {
    spawnBox(world, cx - 90, g - 26 - row * 52, 0);
    spawnBox(world, cx + 90, g - 26 - row * 52, 0);
  }
  spawnPlank(world, cx - 90, g - 26 - 3 * 52, 0);
  spawnPlank(world, cx + 90, g - 26 - 3 * 52, 0);
  spawnPlank(world, cx, g - 26 - 3 * 52 - 26, 0);
  spawnBox(world, cx, g - 26 - 3 * 52 - 52, 0);
  spawnGlass(world, cx - 90, g - 26 - 3 * 52 - 52, 0);
  spawnGlass(world, cx + 90, g - 26 - 3 * 52 - 52, 0);
  // A ramp on the left and balls ready to roll.
  staticBox(world, 210, g - 40, 130, 12, PALETTE.woodDark, '#5e3f1c', 'ramp');
  world.bodies[world.bodies.length - 1].angle = -0.35;
  spawnBall(world, 150, 420, 'steel');
  spawnBall(world, 220, 380, 'rubber');
  spawnBall(world, 300, 340, 'steel');
  spawnWheel(world, 430, g - 26);
  showMessage(world, 'Free Play — drag parts, spawn tools, smash the castle!', 4);
}

/** Bridge the Gap: a chasm in the floor and a cart that must cross it. */
function buildBridgeScene(world) {
  const g = FIELD.groundY;
  world.bounds.gap = { x0: 700, x1: 980 };
  // A few starter planks on the left bank, clear of the cart.
  spawnPlank(world, 400, g - 12, 0);
  spawnPlank(world, 400, g - 40, 0.12);
  spawnPlank(world, 300, g - 12, -0.08);
  spawnBox(world, 1090, g - 26, 0);
  spawnBox(world, 1090, g - 78, 0);
  spawnBox(world, 1150, g - 26, 0);
  spawnBall(world, 300, 400, 'rubber');
  buildCart(world, 600, g);
  world.missionState.note = 'Span the gap with planks — pin the ends to the banks — then drive across!';
  showMessage(world, 'Bridge the Gap — build a bridge, then drive across!', 4);
}

/**
 * The cart is one big motor wheel with a little chassis drawn riding on
 * it (see render.js). A single rolling body crosses a plank bridge cleanly:
 * a two-wheel cart on axle pins kept burying its wheels in the planks,
 * because the pins fought the ground contact. One wheel, one motor, and
 * the cart just rolls.
 */
export function buildCart(world, x, groundY) {
  const ball = addBody(world, createBody({
    shape: 'circle', x, y: groundY - 30, r: 30, material: 'rubber',
    restitution: 0.15, friction: 0.85,
    color: '#e07a2f', colorDark: '#a85418', wheel: true,
    motorSpeed: 14, label: 'cart',
  }));
  world.cart = { chassis: ball, wheels: [ball], driving: false };
  return world.cart;
}

export function driveCart(world, on) {
  if (!world.cart) return;
  world.cart.driving = on;
  for (const w of world.cart.wheels) w.motor = on ? 1 : 0;
  wakeNear(world, world.cart.chassis.x, world.cart.chassis.y, 200);
}

/** Topple the Tower: a tall stack on a platform, and a cannon with 3 shots. */
function buildTowerScene(world) {
  const g = FIELD.groundY;
  const platform = staticBox(world, 1010, g - 14, 150, 14, PALETTE.steelDark, '#4c545f', 'platform');
  platform.angle = 0;
  // The tower: alternating rows of crates and planks, 5 high.
  const cx = 1010;
  for (let row = 0; row < 5; row += 1) {
    const y = g - 28 - 14 - row * 52;
    if (row % 2 === 0) {
      spawnBox(world, cx - 27, y, 0);
      spawnBox(world, cx + 27, y, 0);
    } else {
      spawnPlank(world, cx, y + 8, 0);
      spawnBox(world, cx, y - 18, 0);
    }
  }
  spawnGlass(world, cx, g - 28 - 14 - 5 * 52, 0);
  world.cannon = { x: 120, y: g - 30, angle: -0.5 };
  world.ballsLeft = 3;
  world.missionState.note = 'Fire the cannon — knock 8 blocks off the platform!';
  showMessage(world, 'Topple the Tower — 3 cannonballs. Knock 8 blocks off!', 4);
}

export function fireCannon(world, targetX, targetY) {
  if (!world.cannon || world.ballsLeft <= 0) return null;
  world.ballsLeft -= 1;
  const { x, y } = world.cannon;
  const dx = targetX - x;
  const dy = targetY - y;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = Math.min(1500, Math.max(700, dist * 1.4));
  const ball = spawnBall(world, x + (dx / dist) * 44, y + (dy / dist) * 44, 'steel');
  if (ball) {
    ball.vx = (dx / dist) * speed;
    ball.vy = (dy / dist) * speed;
    ball.r = 20;
  }
  burst(world, x, y, 16, '#ffb020', 260);
  world.shake = Math.max(world.shake, 6);
  wakeNear(world, x, y, 300);
  return ball;
}

/** Hoop Shot: a basket on the right, a launch pad on the left, 5 balls. */
function buildHoopScene(world) {
  const g = FIELD.groundY;
  // The basket hangs low and close enough to lob into: a backboard the
  // ball can bank off, and a rim the ball must drop through.
  const board = staticBox(world, 1085, 540, 10, 80, PALETTE.steelDark, '#4c545f', 'backboard');
  board.angle = 0;
  const rimL = staticBox(world, 1028, 600, 6, 24, PALETTE.rubberDark, '#7e2a26', 'rim');
  rimL.angle = 0;
  world.basket = { x: 1042, y: 600, scored: 0, flash: 0 };
  // A launch pad: a springy platform on the left.
  staticBox(world, 180, g - 10, 90, 10, PALETTE.woodDark, '#5e3f1c', 'pad');
  spawnBall(world, 180, g - 60, 'rubber');
  spawnBall(world, 260, g - 60, 'rubber');
  spawnBall(world, 340, g - 60, 'rubber');
  world.ballsLeft = 5;
  world.missionState.note = 'Drag a ball back and let go — sink 3 hoops to win!';
  showMessage(world, 'Hoop Shot — slingshot the balls into the basket!', 4);
}

/** Launch a ball from a drag: the further you pull back, the harder it flies. */
export function slingshot(world, ball, fromX, fromY, toX, toY) {
  const dx = fromX - toX;
  const dy = fromY - toY;
  const dist = Math.hypot(dx, dy);
  if (dist < 12 || !ball) return false;
  const power = Math.min(1500, dist * 9);
  ball.vx = (dx / dist) * power;
  ball.vy = (dy / dist) * power - 120;
  ball.asleep = false;
  ball.sleepTimer = 0;
  world.ballsLeft = Math.max(0, world.ballsLeft - 1);
  burst(world, ball.x, ball.y, 10, '#ffffff', 140);
  return true;
}

// ---- Mission win checks -------------------------------------------------------

function countTowerStanding(world) {
  // Blocks still stacked in the tower: inside the platform's x-range and
  // up in the air. A block on the floor (or flung clear) no longer counts.
  let standing = 0;
  for (const b of world.bodies) {
    if (b.static || b.label === 'platform') continue;
    if (b.x > 860 && b.x < 1160 && b.y < 640) standing += 1;
  }
  return standing;
}

function checkMission(world) {
  const state = world.missionState;
  if (!state || state.done) return;
  if (world.mission === 'bridge' && world.cart) {
    const cart = world.cart.chassis;
    if (cart.x > 1000 && cart.y < FIELD.groundY + 40 && Math.abs(cart.vy) < 400) {
      state.done = true;
      state.stars = 3;
      state.note = 'The cart made it across — bridge holds!';
      addScore(world, 500, cart.x, cart.y - 40, 'BRIDGE CROSSED! +500');
      showMessage(world, '★ ★ ★ Bridge crossed! The cart is safely over.', 5);
    }
  } else if (world.mission === 'tower') {
    const standing = countTowerStanding(world);
    const off = 11 - standing;
    if (standing <= 3) {
      state.done = true;
      state.stars = world.ballsLeft > 0 ? 3 : 2;
      state.note = `${off} blocks knocked down — the tower is down!`;
      addScore(world, 400, 1010, 300, 'TOWER DOWN! +400');
      showMessage(world, `★ ★ ★ Tower toppled! ${off} blocks knocked down.`, 5);
    } else if (world.ballsLeft === 0 && world.time > 2) {
      // Out of balls and the tower still stands: invite a retry.
      if (standing >= 8) {
        state.note = 'Out of cannonballs — reset the mission to try again.';
      }
    }
  } else if (world.mission === 'hoop' && world.basket) {
    for (const b of world.bodies) {
      if (b.shape !== 'circle' || b.scored) continue;
      const bx = world.basket.x;
      const by = world.basket.y;
      // Falling through the rim: the ball must be moving down, inside the
      // rim's width, and near its height. The window is generous on
      // purpose — a good lob should count, not just a perfect one.
      if (b.vy > 0 && Math.abs(b.x - bx) < 42 && Math.abs(b.y - by) < 32) {
        b.scored = true;
        world.basket.scored += 1;
        world.basket.flash = 1;
        addScore(world, 150, bx, by - 30, 'SWISH! +150');
        burst(world, bx, by, 24, PALETTE.star, 220);
        showMessage(world, `Swish! ${world.basket.scored} of 3 hoops.`, 2);
        if (world.basket.scored >= 3) {
          state.done = true;
          state.stars = 3;
          state.note = 'Three hoops sunk — sharpshooter!';
          addScore(world, 300, bx, by - 60, 'SHARPSHOOTER! +300');
          showMessage(world, '★ ★ ★ Sharpshooter! Three hoops sunk.', 5);
        }
      }
    }
    if (world.basket.flash > 0) world.basket.flash -= 0.03;
  }
}
