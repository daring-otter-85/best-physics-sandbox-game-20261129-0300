// Tumbleworks physics engine — a hand-written 2D rigid-body engine, no
// libraries. Bodies are circles or boxes (planks are thin boxes); the solver
// resolves circle-circle, circle-box and box-box contacts with impulses,
// friction and positional correction, and springs / ropes / pins / motors
// are constraints solved alongside the contacts every substep.
//
// Coordinates are pixels, y grows downwards, angles are radians. Mass is
// area-based (density per material), so a steel ball really does outweigh
// a wooden crate of the same size.

import { PHYSICS, SUBSTEPS, SOLVER_ITERATIONS } from './config.js';

export const SHAPE_CIRCLE = 'circle';
export const SHAPE_BOX = 'box';

/** Materials: density, bounce (restitution) and grip (friction). */
export const MATERIALS = {
  wood: { density: 0.0016, restitution: 0.15, friction: 0.55 },
  steel: { density: 0.0042, restitution: 0.12, friction: 0.35 },
  rubber: { density: 0.0012, restitution: 0.82, friction: 0.8 },
  glass: { density: 0.001, restitution: 0.3, friction: 0.2 },
  ice: { density: 0.0014, restitution: 0.25, friction: 0.03 },
};

let nextBodyId = 1;
let nextConstraintId = 1;

export function createBody(options) {
  const mat = MATERIALS[options.material ?? 'wood'];
  const body = {
    id: nextBodyId,
    shape: options.shape,
    x: options.x,
    y: options.y,
    angle: options.angle ?? 0,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    angVel: options.angVel ?? 0,
    material: options.material ?? 'wood',
    restitution: options.restitution ?? mat.restitution,
    friction: options.friction ?? mat.friction,
    // Circles: radius. Boxes: half-width / half-height.
    r: options.r ?? 0,
    hw: options.hw ?? 0,
    hh: options.hh ?? 0,
    static: !!options.static,
    pinned: false,
    wheel: !!options.wheel,
    motor: options.motor ?? 0,
    motorSpeed: options.motorSpeed ?? 0,
    color: options.color ?? '#b07a3e',
    colorDark: options.colorDark ?? '#8a5c28',
    label: options.label ?? '',
    // Sleeping: still bodies cost nothing and stack without jitter.
    sleepTimer: 0,
    asleep: false,
    // Filled in by computeMass.
    mass: 0,
    invMass: 0,
    inertia: 0,
    invInertia: 0,
  };
  computeMass(body, mat.density);
  return body;
}

function computeMass(body, density) {
  let area;
  let inertia;
  if (body.shape === SHAPE_CIRCLE) {
    area = Math.PI * body.r * body.r;
    inertia = 0.5 * area * density * body.r * body.r;
  } else {
    const w = body.hw * 2;
    const h = body.hh * 2;
    area = w * h;
    inertia = (area * density * (w * w + h * h)) / 12;
  }
  body.mass = area * density;
  body.inertia = inertia;
  if (body.static) {
    body.invMass = 0;
    body.invInertia = 0;
  } else {
    body.invMass = body.mass > 0 ? 1 / body.mass : 0;
    body.invInertia = inertia > 0 ? 1 / inertia : 0;
  }
}

export function setStatic(body, value) {
  body.static = value;
  body.pinned = value;
  body.asleep = false;
  body.sleepTimer = 0;
  const mat = MATERIALS[body.material];
  computeMass(body, mat.density);
}

/** World-space corners of a box, in order. */
export function boxCorners(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const { hw, hh } = body;
  const local = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  return local.map(([lx, ly]) => ({
    x: body.x + lx * c - ly * s,
    y: body.y + lx * s + ly * c,
  }));
}

/** Rotate a vector by an angle. */
function rotate(x, y, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: x * c - y * s, y: x * s + y * c };
}

function dot(ax, ay, bx, by) {
  return ax * bx + ay * by;
}

function cross(ax, ay, bx, by) {
  return ax * by - ay * bx;
}

/**
 * A contact: the two bodies, the contact point, the normal (pointing from
 * a to b) and how deep they overlap. The solver applies one impulse per
 * contact per iteration, which is what makes stacks settle instead of
 * exploding.
 */
function makeContact(a, b, px, py, nx, ny, depth) {
  return { a, b, px, py, nx, ny, depth, normalImpulse: 0, tangentImpulse: 0 };
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const minDist = a.r + b.r;
  if (distSq >= minDist * minDist || distSq === 0) return null;
  const dist = Math.sqrt(distSq);
  return makeContact(a, b, a.x + (dx / dist) * a.r, a.y + (dy / dist) * a.r, dx / dist, dy / dist, minDist - dist);
}

function collideCircleBox(circle, box) {
  // Into the box's local frame, clamp to the box, back out again.
  const local = rotate(circle.x - box.x, circle.y - box.y, -box.angle);
  const cx = Math.max(-box.hw, Math.min(box.hw, local.x));
  const cy = Math.max(-box.hh, Math.min(box.hh, local.y));
  const inside = cx === local.x && cy === local.y;
  let nx;
  let ny;
  let depth;
  let px;
  let py;
  if (inside) {
    // Centre inside the box: push out along the shallowest face. The
    // contact normal points from the circle (a) to the box (b), so it is
    // the opposite of the direction the circle must escape along.
    const dx = box.hw - Math.abs(local.x);
    const dy = box.hh - Math.abs(local.y);
    if (dx < dy) {
      nx = local.x >= 0 ? -1 : 1;
      ny = 0;
      depth = dx + circle.r;
    } else {
      nx = 0;
      ny = local.y >= 0 ? -1 : 1;
      depth = dy + circle.r;
    }
    const world = rotate(nx, ny, box.angle);
    nx = world.x;
    ny = world.y;
    px = circle.x;
    py = circle.y;
  } else {
    const world = rotate(cx, cy, box.angle);
    px = box.x + world.x;
    py = box.y + world.y;
    const dx = px - circle.x;
    const dy = py - circle.y;
    const distSq = dx * dx + dy * dy;
    if (distSq >= circle.r * circle.r) return null;
    const dist = Math.sqrt(distSq);
    if (dist === 0) return null;
    // Normal from the circle to the box: from the circle's centre toward
    // the closest point on the box.
    nx = dx / dist;
    ny = dy / dist;
    depth = circle.r - dist;
  }
  // The normal points from the circle (a) to the box (b), as makeContact
  // expects; the box-first caller in collideBodies flips it.
  return makeContact(circle, box, px, py, nx, ny, depth);
}

function projectBox(body, ax, ay) {
  const corners = boxCorners(body);
  let min = Infinity;
  let max = -Infinity;
  for (const p of corners) {
    const v = dot(p.x, p.y, ax, ay);
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}

function collideBoxBox(a, b) {
  // Separating-axis test on the four face normals; the smallest overlap
  // is the collision normal. Two contact points (the deepest corners)
  // keep a box from tipping through another.
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    axes.push({ x: c, y: s });
    axes.push({ x: -s, y: c });
  }
  let bestOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const pa = projectBox(a, axis.x, axis.y);
    const pb = projectBox(b, axis.x, axis.y);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return null;
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      bestAxis = axis;
    }
  }
  // Point the normal from a toward b.
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if (dot(b.x - a.x, b.y - a.y, nx, ny) < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Contact points: the corners of each box deepest along the normal.
  const contacts = [];
  for (const body of [a, b]) {
    const corners = boxCorners(body);
    let deepest = null;
    let deepestValue = body === a ? -Infinity : Infinity;
    for (const p of corners) {
      const v = dot(p.x, p.y, nx, ny);
      if (body === a ? v > deepestValue : v < deepestValue) {
        deepestValue = v;
        deepest = p;
      }
    }
    if (deepest) contacts.push(deepest);
  }
  const seen = new Set();
  const out = [];
  for (const p of contacts) {
    const key = `${Math.round(p.x)},${Math.round(p.y)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(makeContact(a, b, p.x, p.y, nx, ny, bestOverlap));
  }
  return out.length > 0 ? out : [makeContact(a, b, (a.x + b.x) / 2, (a.y + b.y) / 2, nx, ny, bestOverlap)];
}

function collideBodies(a, b) {
  if (a.shape === SHAPE_CIRCLE && b.shape === SHAPE_CIRCLE) {
    const c = collideCircleCircle(a, b);
    return c ? [c] : [];
  }
  if (a.shape === SHAPE_CIRCLE && b.shape === SHAPE_BOX) return [collideCircleBox(a, b)].filter(Boolean);
  if (a.shape === SHAPE_BOX && b.shape === SHAPE_CIRCLE) {
    const c = collideCircleBox(b, a);
    if (!c) return [];
    // collideCircleBox points the normal circle->box; flip for box->circle.
    return [makeContact(a, b, c.px, c.py, -c.nx, -c.ny, c.depth)];
  }
  return collideBoxBox(a, b) ?? [];
}

/** Velocity of a body at a world point (linear + angular). */
function pointVelocity(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return { x: body.vx - body.angVel * ry, y: body.vy + body.angVel * rx };
}

/** Apply an impulse at a world point. */
function applyImpulse(body, px, py, ix, iy) {
  if (body.invMass === 0) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.angVel += body.invInertia * cross(rx, ry, ix, iy);
}

/** One contact solved: push apart, kill the closing speed, add friction. */
function solveContact(contact, restitutionSlop, correctPosition) {
  const { a, b } = contact;
  const ra = { x: contact.px - a.x, y: contact.py - a.y };
  const rb = { x: contact.px - b.x, y: contact.py - b.y };
  const va = pointVelocity(a, contact.px, contact.py);
  const vb = pointVelocity(b, contact.px, contact.py);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const velAlongNormal = dot(rvx, rvy, contact.nx, contact.ny);
  if (velAlongNormal > 0) return;

  const rnA = cross(ra.x, ra.y, contact.nx, contact.ny);
  const rnB = cross(rb.x, rb.y, contact.nx, contact.ny);
  const massSum = a.invMass + b.invMass + rnA * rnA * a.invInertia + rnB * rnB * b.invInertia;
  if (massSum === 0) return;

  const restitution = Math.min(a.restitution, b.restitution);
  // Only bounce when the hit was hard; resting contacts stay calm.
  const bounce = velAlongNormal < -60 ? restitution : 0;
  let j = -(velAlongNormal * (1 + bounce)) / massSum;
  // Accumulated impulses stay non-negative: contacts push, never pull.
  const oldImpulse = contact.normalImpulse;
  contact.normalImpulse = Math.max(0, oldImpulse + j);
  j = contact.normalImpulse - oldImpulse;
  applyImpulse(a, contact.px, contact.py, -contact.nx * j, -contact.ny * j);
  applyImpulse(b, contact.px, contact.py, contact.nx * j, contact.ny * j);

  // Friction, along the tangent, capped by the normal impulse.
  const tx = -contact.ny;
  const ty = contact.nx;
  const va2 = pointVelocity(a, contact.px, contact.py);
  const vb2 = pointVelocity(b, contact.px, contact.py);
  const velAlongTangent = dot(vb2.x - va2.x, vb2.y - va2.y, tx, ty);
  const mu = Math.sqrt(a.friction * b.friction);
  let jt = -velAlongTangent / massSum;
  const maxFriction = mu * contact.normalImpulse;
  const oldTangent = contact.tangentImpulse;
  contact.tangentImpulse = Math.max(-maxFriction, Math.min(maxFriction, oldTangent + jt));
  jt = contact.tangentImpulse - oldTangent;
  applyImpulse(a, contact.px, contact.py, -tx * jt, -ty * jt);
  applyImpulse(b, contact.px, contact.py, tx * jt, ty * jt);

  // Positional correction, once per substep (on the last solver pass):
  // shove the overlap out gently. Correcting every iteration teleports
  // light bodies (a wheel on the ground) and pumps energy in.
  if (correctPosition) {
    const percent = 0.2;
    const correction = (Math.max(contact.depth - restitutionSlop, 0) / (a.invMass + b.invMass)) * percent;
    if (correction > 0) {
      a.x -= contact.nx * correction * a.invMass;
      a.y -= contact.ny * correction * a.invMass;
      b.x += contact.nx * correction * b.invMass;
      b.y += contact.ny * correction * b.invMass;
    }
  }
}

// ---- Constraints -----------------------------------------------------------

export const CONSTRAINT_SPRING = 'spring';
export const CONSTRAINT_ROPE = 'rope';
export const CONSTRAINT_PIN = 'pin';
export const CONSTRAINT_AXLE = 'axle';

export function createConstraint(kind, a, b, options = {}) {
  return {
    id: nextConstraintId,
    kind,
    a,
    b,
    // Local anchor offsets on each body.
    ax: options.ax ?? 0,
    ay: options.ay ?? 0,
    bx: options.bx ?? 0,
    by: options.by ?? 0,
    restLength: options.restLength ?? 0,
    stiffness: options.stiffness ?? 0.02,
    damping: options.damping ?? 0.1,
    maxLength: options.maxLength ?? 0,
    broken: false,
  };
}

function worldAnchor(body, lx, ly) {
  const p = rotate(lx, ly, body.angle);
  return { x: body.x + p.x, y: body.y + p.y };
}

function solveConstraint(c, dt) {
  if (c.broken || !c.a || !c.b) return;
  const pa = worldAnchor(c.a, c.ax, c.ay);
  const pb = worldAnchor(c.b, c.bx, c.by);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy) || 0.0001;
  const nx = dx / dist;
  const ny = dy / dist;
  if (c.kind === CONSTRAINT_SPRING || c.kind === CONSTRAINT_AXLE) {
    // A spring (or axle) is solved positionally, a little each iteration:
    // pull the anchors toward the rest length, then damp the relative
    // velocity along the axis. Positional solving cannot gain energy the
    // way a stiff force spring can, so a bridge of planks stays calm.
    const totalInv = c.a.invMass + c.b.invMass;
    if (totalInv === 0) return;
    const stiffness = c.kind === CONSTRAINT_AXLE ? 1.0 : Math.max(0.05, Math.min(0.6, c.stiffness ?? 0.1));
    const error = dist - c.restLength;
    const corr = (error * stiffness) / totalInv;
    c.a.x += nx * corr * c.a.invMass;
    c.a.y += ny * corr * c.a.invMass;
    c.b.x -= nx * corr * c.b.invMass;
    c.b.y -= ny * corr * c.b.invMass;
    const va = pointVelocity(c.a, pa.x, pa.y);
    const vb = pointVelocity(c.b, pb.x, pb.y);
    const relVel = dot(vb.x - va.x, vb.y - va.y, nx, ny);
    const damp = Math.min(0.4, (c.damping ?? 0.3) * 0.25);
    const impulse = (-relVel * damp) / totalInv;
    applyImpulse(c.a, pa.x, pa.y, -nx * impulse, -ny * impulse);
    applyImpulse(c.b, pb.x, pb.y, nx * impulse, ny * impulse);
  } else if (c.kind === CONSTRAINT_ROPE) {
    // A rope only pulls when taut, never pushes.
    if (dist <= c.maxLength) return;
    const overlap = dist - c.maxLength;
    const totalInv = c.a.invMass + c.b.invMass;
    if (totalInv === 0) return;
    const correction = overlap / totalInv;
    c.a.x += nx * correction * c.a.invMass;
    c.a.y += ny * correction * c.a.invMass;
    c.b.x -= nx * correction * c.b.invMass;
    c.b.y -= ny * correction * c.b.invMass;
  } else if (c.kind === CONSTRAINT_PIN) {
    // A pin holds body b's anchor at body a's anchor (a is usually static,
    // or the cart's chassis). The correction is deliberately gentle (0.25
    // a pass, not 0.8): a rigid pin that fought the ground contact would
    // bury a wheel in the floor instead of letting it rest on it.
    const totalInv = c.a.invMass + c.b.invMass;
    if (totalInv === 0) return;
    const correction = 0.25;
    c.a.x += dx * correction * (c.a.invMass / totalInv);
    c.a.y += dy * correction * (c.a.invMass / totalInv);
    c.b.x -= dx * correction * (c.b.invMass / totalInv);
    c.b.y -= dy * correction * (c.b.invMass / totalInv);
  }
}

// ---- The world step ---------------------------------------------------------

/**
 * Advance the world one fixed step. Returns impact events (body pair,
 * position, strength) for sound, particles and scoring.
 */
export function stepWorld(world, dt, gravity, wind) {
  const bodies = world.bodies;
  const events = [];
  const subDt = dt / SUBSTEPS;

  for (let sub = 0; sub < SUBSTEPS; sub += 1) {
    // Forces: gravity, wind, drag, wheel motors.
    for (const body of bodies) {
      if (body.static || body.asleep) continue;
      body.vy += gravity * subDt;
      body.vx += wind * subDt * (body.shape === 'box' ? 0.6 : 1);
      const drag = 1 - PHYSICS.airDrag * subDt;
      body.vx *= drag;
      body.vy *= drag;
      body.angVel *= 1 - PHYSICS.angularDrag * subDt;
      if (body.wheel && body.motor !== 0) {
        // A velocity servo, not a gentle push: the wheel is driven toward
        // its target spin, hard enough that friction and load cannot stall
        // it, and it never spins past the target.
        const target = body.motor * body.motorSpeed;
        body.angVel += (target - body.angVel) * Math.min(1, 10 * subDt);
      }
      const speed = Math.hypot(body.vx, body.vy);
      if (speed > PHYSICS.maxSpeed) {
        body.vx *= PHYSICS.maxSpeed / speed;
        body.vy *= PHYSICS.maxSpeed / speed;
      }
    }

    // Constraints first, so springs hold while contacts resolve.
    for (let i = 0; i < SOLVER_ITERATIONS; i += 1) {
      for (const c of world.constraints) solveConstraint(c, subDt);
    }

    // Integrate.
    for (const body of bodies) {
      if (body.static || body.asleep) continue;
      // A body whose numbers went non-finite is removed from the world:
      // one bad body must never take the whole scene with it.
      if (!Number.isFinite(body.x + body.y + body.vx + body.vy + body.angle + body.angVel)) {
        body.dead = true;
        continue;
      }
      body.x += body.vx * subDt;
      body.y += body.vy * subDt;
      body.angle += body.angVel * subDt;
      // Keep the angle in range: a wheel that spun for minutes still has a small angle.
      if (body.angle > Math.PI * 2 || body.angle < -Math.PI * 2) {
        body.angle = body.angle % (Math.PI * 2);
      }
      body.angVel = Math.max(-20, Math.min(20, body.angVel));
    }
    // Drop the dead.
    for (let i = bodies.length - 1; i >= 0; i -= 1) {
      if (bodies[i].dead) bodies.splice(i, 1);
    }

    // Contacts, with the static ground and walls as part of the pair list.
    const contacts = [];
    for (let i = 0; i < bodies.length; i += 1) {
      for (let j = i + 1; j < bodies.length; j += 1) {
        const a = bodies[i];
        const b = bodies[j];
        if (a.static && b.static) continue;
        if (a.asleep && b.asleep) continue;
        contacts.push(...collideBodies(a, b));
      }
    }
    // Ground and walls are implicit: clamp each body against them.
    for (const body of bodies) {
      if (body.static) continue;
      collideWithBounds(body, world.bounds, contacts);
    }
    for (let i = 0; i < SOLVER_ITERATIONS; i += 1) {
      for (const c of contacts) solveContact(c, 0.5, i === SOLVER_ITERATIONS - 1);
    }

    // Record the hard hits of this substep, once per pair.
    const seenPairs = new Set();
    for (const c of contacts) {
      if (c.normalImpulse <= 0) continue;
      const key = `${Math.min(c.a.id, c.b.id)}-${Math.max(c.a.id, c.b.id)}`;
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);
      const impact = c.normalImpulse / Math.max(0.001, (c.a.invMass + c.b.invMass) || 1);
      if (impact > 90) {
        events.push({ a: c.a, b: c.b, x: c.px, y: c.py, strength: Math.min(1, impact / 900) });
      }
    }

    // Sleep: bodies that barely move for a while stop simulating.
    for (const body of bodies) {
      if (body.static) continue;
      const speed = Math.hypot(body.vx, body.vy) + Math.abs(body.angVel) * 24;
      if (speed < PHYSICS.sleepSpeed) {
        body.sleepTimer += subDt;
        if (body.sleepTimer > PHYSICS.sleepTime) {
          body.asleep = true;
          body.vx = 0;
          body.vy = 0;
          body.angVel = 0;
        }
      } else {
        body.sleepTimer = 0;
        body.asleep = false;
      }
    }
  }
  return events;
}

/** Wake every body touching a point — a click or a blast wakes what it hits. */
export function wakeNear(world, x, y, radius) {
  for (const body of world.bodies) {
    if (Math.hypot(body.x - x, body.y - y) < radius + Math.max(body.r, body.hw, body.hh)) {
      body.asleep = false;
      body.sleepTimer = 0;
    }
  }
}

function collideWithBounds(body, bounds, contacts) {
  // bounds: { left, right, top, groundY, gap: {x0, x1} | null } — the ground
  // is solid except over the chasm, where things fall through and respawn.
  const { left, right, top, groundY, gap } = bounds;
  const overGap = gap && body.x > gap.x0 && body.x < gap.x1;
  if (body.shape === SHAPE_CIRCLE) {
    if (body.x - body.r < left) {
      contacts.push(makeContact(body, bounds.wallLeft, body.x - body.r, body.y, -1, 0, left - (body.x - body.r)));
    }
    if (body.x + body.r > right) {
      contacts.push(makeContact(body, bounds.wallRight, body.x + body.r, body.y, 1, 0, body.x + body.r - right));
    }
    if (body.y - body.r < top) {
      contacts.push(makeContact(body, bounds.wallTop, body.x, body.y - body.r, 0, -1, top - (body.y - body.r)));
    }
    if (!overGap && body.y + body.r > groundY) {
      contacts.push(makeContact(body, bounds.ground, body.x, body.y + body.r, 0, 1, body.y + body.r - groundY));
    }
  } else {
    // Boxes: test each corner against the walls and the ground.
    const corners = boxCorners(body);
    for (const p of corners) {
      if (p.x < left) contacts.push(makeContact(body, bounds.wallLeft, p.x, p.y, -1, 0, left - p.x));
      if (p.x > right) contacts.push(makeContact(body, bounds.wallRight, p.x, p.y, 1, 0, p.x - right));
      if (p.y < top) contacts.push(makeContact(body, bounds.wallTop, p.x, p.y, 0, -1, top - p.y));
      if (!overGap && p.y > groundY) {
        contacts.push(makeContact(body, bounds.ground, p.x, p.y, 0, 1, p.y - groundY));
      }
    }
  }
}

/** The static bodies the bounds contacts push against (never simulated). */
export function makeBoundsBodies() {
  const wall = () => {
    const b = createBody({ shape: SHAPE_BOX, x: 0, y: 0, hw: 1, hh: 1, static: true });
    return b;
  };
  return { wallLeft: wall(), wallRight: wall(), wallTop: wall(), ground: wall() };
}
