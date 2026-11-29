// Tumbleworks input — mouse and keyboard, and the toolbar's hit-testing.
// The input layer owns the grab spring (a mouse constraint the engine
// treats like any other), the two-click link tools, and the slingshot drag.
// It reports clicks on the toolbar back to main.js as actions.

import { FIELD, TOOLS, MISSIONS } from './config.js';
import { bodyAt, pinBody, removeBody, spawnBall, spawnBox, spawnPlank, spawnWheel, linkSpring, linkRope, detonate, slingshot, fireCannon, driveCart } from './world.js';
import { wakeNear } from './physics.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CLEAR = 4;
export const ACTION_SOUND = 8;
export const ACTION_RESET = 16;
export const ACTION_DRIVE = 32;

/** Toolbar buttons, laid out left to right; main.js draws them the same way. */
export const TOOL_ORDER = ['grab', 'steel', 'bouncy', 'box', 'plank', 'wheel', 'spring', 'rope', 'pin', 'bomb', 'eraser'];

export function toolButtonRect(index) {
  return { x: 200 + index * 56, y: 8, w: 52, h: 48 };
}

export function createInput(canvas, world) {
  const input = {
    canvas,
    world,
    tool: 'grab',
    actions: 0,
    mouse: { x: 0, y: 0, down: false },
    grabBody: null,
    grabPoint: { x: 0, y: 0 },
    grabAnchor: { x: 0, y: 0 },
    linkFrom: null,
    linkFromPoint: { x: 0, y: 0 },
    dragStart: null,
    dragBody: null,
    plankAngle: 0,
    hoverBody: null,
  };

  function toWorld(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  function toolbarHit(x, y) {
    for (let i = 0; i < TOOL_ORDER.length; i += 1) {
      const r = toolButtonRect(i);
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return { kind: 'tool', tool: TOOL_ORDER[i] };
    }
    if (x >= 8 && x <= 188 && y >= 8 && y <= 56) return { kind: 'logo' };
    // Mission chips, top right — same layout as the renderer draws them.
    let chipX = 820;
    for (const name of Object.keys(MISSIONS)) {
      const w = 20 + MISSIONS[name].label.length * 6.5;
      if (x >= chipX && x <= chipX + w && y >= 10 && y <= 36) return { kind: 'mission', mission: name };
      chipX += w + 6;
    }
    // The DRIVE button under the chips (bridge mission only).
    if (x >= 1052 && x <= 1148 && y >= 40 && y <= 60) return { kind: 'drive' };
    return null;
  }

  function spawnAt(tool, x, y) {
    const w = input.world;
    let body = null;
    if (tool === 'steel') body = spawnBall(w, x, y, 'steel');
    else if (tool === 'bouncy') body = spawnBall(w, x, y, 'rubber');
    else if (tool === 'box') body = spawnBox(w, x, y, input.plankAngle * 0.4);
    else if (tool === 'plank') body = spawnPlank(w, x, y, input.plankAngle);
    else if (tool === 'wheel') body = spawnWheel(w, x, y);
    if (body) wakeNear(w, x, y, 120);
    return body;
  }

  function linkClick(x, y) {
    const w = input.world;
    const body = bodyAt(w, x, y);
    if (!body) {
      input.linkFrom = null;
      return;
    }
    if (!input.linkFrom) {
      input.linkFrom = body;
      input.linkFromPoint = { x, y };
      return;
    }
    if (input.linkFrom === body) {
      input.linkFrom = null;
      return;
    }
    const a = input.linkFrom;
    const localA = toLocal(a, input.linkFromPoint.x, input.linkFromPoint.y);
    const localB = toLocal(body, x, y);
    if (input.tool === 'spring') linkSpring(w, a, localA.x, localA.y, body, localB.x, localB.y);
    else linkRope(w, a, localA.x, localA.y, body, localB.x, localB.y);
    input.linkFrom = null;
  }

  function toLocal(body, x, y) {
    const dx = x - body.x;
    const dy = y - body.y;
    const c = Math.cos(-body.angle);
    const s = Math.sin(-body.angle);
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  }

  canvas.addEventListener('mousedown', (event) => {
    const p = toWorld(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.down = true;
    const hit = toolbarHit(p.x, p.y);
    if (hit) {
      if (hit.kind === 'tool') input.tool = hit.tool;
      else if (hit.kind === 'mission') input.pendingMission = hit.mission;
      else if (hit.kind === 'drive') input.pendingDriveToggle = true;
      input.actions |= ACTION_CONFIRM;
      return;
    }
    if (p.y < FIELD.toolbarH) return;
    const w = input.world;
    const tool = input.tool;
    if (tool === 'grab') {
      const body = bodyAt(w, p.x, p.y);
      if (body) {
        input.grabBody = body;
        input.grabPoint = { x: p.x, y: p.y };
        body.asleep = false;
        body.sleepTimer = 0;
      }
    } else if (tool === 'spring' || tool === 'rope') {
      linkClick(p.x, p.y);
    } else if (tool === 'pin') {
      const body = bodyAt(w, p.x, p.y);
      if (body) pinBody(w, body);
    } else if (tool === 'bomb') {
      detonate(w, p.x, p.y);
    } else if (tool === 'eraser') {
      const body = bodyAt(w, p.x, p.y);
      if (body) removeBody(w, body);
    } else if (w.mission === 'tower' && w.cannon) {
      fireCannon(w, p.x, p.y);
    } else if (w.mission === 'hoop') {
      const body = bodyAt(w, p.x, p.y);
      if (body && body.shape === 'circle') {
        input.dragBody = body;
        input.dragStart = { x: p.x, y: p.y };
      } else {
        spawnAt(tool, p.x, p.y);
      }
    } else {
      spawnAt(tool, p.x, p.y);
    }
    input.actions |= ACTION_CONFIRM;
  });

  canvas.addEventListener('mousemove', (event) => {
    const p = toWorld(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.hoverBody = bodyAt(input.world, p.x, p.y);
    if (input.grabBody) input.grabPoint = { x: p.x, y: p.y };
  });

  canvas.addEventListener('mouseup', (event) => {
    const p = toWorld(event);
    input.mouse.down = false;
    if (input.dragBody && input.dragStart) {
      slingshot(input.world, input.dragBody, input.dragStart.x, input.dragStart.y, p.x, p.y);
    }
    input.dragBody = null;
    input.dragStart = null;
    input.grabBody = null;
  });

  canvas.addEventListener('mouseleave', () => {
    input.mouse.down = false;
    input.grabBody = null;
    input.dragBody = null;
    input.dragStart = null;
  });

  // Holding Shift while spawning a plank rotates it, so bridges can be
  // laid at an angle before they are placed.
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === 'shift') return;
    if (event.shiftKey && (key === 'arrowleft' || key === 'a')) {
      input.plankAngle -= 0.15;
      return;
    }
    if (event.shiftKey && (key === 'arrowright' || key === 'd')) {
      input.plankAngle += 0.15;
      return;
    }
    for (const [name, def] of Object.entries(TOOLS)) {
      if (def.key.toLowerCase() === key) {
        input.tool = name;
        input.actions |= ACTION_CONFIRM;
        return;
      }
    }
    if (key === ' ') {
      input.actions |= ACTION_PAUSE;
      event.preventDefault();
    } else if (key === 'c') input.actions |= ACTION_CLEAR;
    else if (key === 'm') input.actions |= ACTION_SOUND;
    else if (key === 'r') input.actions |= ACTION_RESET;
    else if (key === 'g') input.actions |= ACTION_DRIVE;
    else if (key === 'enter') input.actions |= ACTION_CONFIRM;
    // Plain arrow keys tune the physics live: up/down gravity, left/right wind.
    else if (key === 'arrowup') input.world.gravity = Math.min(2600, input.world.gravity + 100);
    else if (key === 'arrowdown') input.world.gravity = Math.max(0, input.world.gravity - 100);
    else if (key === 'arrowleft') input.world.wind = Math.max(-400, input.world.wind - 50);
    else if (key === 'arrowright') input.world.wind = Math.min(400, input.world.wind + 50);
  });

  /** The grab spring: pull the held body toward the cursor, gently. */
  input.applyGrab = function applyGrab(dt) {
    const body = input.grabBody;
    if (!body || !input.mouse.down) return;
    const tx = input.grabPoint.x;
    const ty = input.grabPoint.y;
    const dx = tx - body.x;
    const dy = ty - body.y;
    const stiffness = 22;
    body.vx += dx * stiffness * dt;
    body.vy += dy * stiffness * dt;
    body.vx *= 1 - 6 * dt;
    body.vy *= 1 - 6 * dt;
    body.angVel *= 1 - 8 * dt;
    body.asleep = false;
    body.sleepTimer = 0;
  };

  input.takeActions = function takeActions() {
    const a = input.actions;
    input.actions = 0;
    return a;
  };

  return input;
}
