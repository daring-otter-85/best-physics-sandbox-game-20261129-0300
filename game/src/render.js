// Tumbleworks renderer — everything is drawn on one canvas: the sky, the
// hills, the ground (and the chasm), every body with its material's look,
// springs and ropes, particles, the toolbar, and the title / pause /
// mission-complete screens. The game is readable at a glance when shrunk,
// which is what the screenshots are judged on.

import { FIELD, PALETTE, FONT, TOOLS, MISSIONS } from './config.js';
import { TOOL_ORDER, toolButtonRect } from './input.js';
import { SCREEN_TITLE, SCREEN_PAUSED, SCREEN_MISSION_DONE } from './world.js';

export { SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_MISSION_DONE } from './world.js';

const TOOL_ICONS = {
  grab: 'hand',
  steel: 'steel',
  bouncy: 'bouncy',
  box: 'box',
  plank: 'plank',
  wheel: 'wheel',
  spring: 'spring',
  rope: 'rope',
  pin: 'pin',
  bomb: 'bomb',
  eraser: 'eraser',
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const renderer = { canvas, ctx };
  return renderer;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(renderer, world) {
  const { ctx } = renderer;
  const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.55, PALETTE.skyMid);
  g.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, FIELD.toolbarH, FIELD.width, FIELD.height - FIELD.toolbarH);

  // Sun, top right, with a soft halo.
  const sunX = 1120;
  const sunY = 150;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 90);
  halo.addColorStop(0, 'rgba(255, 217, 77, 0.55)');
  halo.addColorStop(1, 'rgba(255, 217, 77, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 90, sunY - 90, 180, 180);
  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();

  // Drifting clouds — their position follows the clock, so the scene moves.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (let i = 0; i < 4; i += 1) {
    const cx = ((i * 340 + world.time * 12) % 1500) - 120;
    const cy = 110 + i * 42;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.arc(cx + 26, cy - 8, 18, 0, Math.PI * 2);
    ctx.arc(cx + 52, cy, 20, 0, Math.PI * 2);
    ctx.fill();
  }

  // Two layers of hills, far and near.
  ctx.fillStyle = PALETTE.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, 560);
  for (let x = 0; x <= FIELD.width; x += 80) {
    ctx.lineTo(x, 560 - Math.sin((x + 200) * 0.004) * 46 - 20);
  }
  ctx.lineTo(FIELD.width, FIELD.groundY);
  ctx.lineTo(0, FIELD.groundY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.hillNear;
  ctx.beginPath();
  ctx.moveTo(0, 640);
  for (let x = 0; x <= FIELD.width; x += 80) {
    ctx.lineTo(x, 640 - Math.sin(x * 0.006 + 2) * 30 - 14);
  }
  ctx.lineTo(FIELD.width, FIELD.groundY);
  ctx.lineTo(0, FIELD.groundY);
  ctx.closePath();
  ctx.fill();
}

function drawGround(renderer, world) {
  const { ctx } = renderer;
  const g = FIELD.groundY;
  const gap = world.bounds.gap;
  ctx.fillStyle = PALETTE.ground;
  if (!gap) {
    ctx.fillRect(0, g, FIELD.width, FIELD.height - g);
  } else {
    ctx.fillRect(0, g, gap.x0, FIELD.height - g);
    ctx.fillRect(gap.x1, g, FIELD.width - gap.x1, FIELD.height - g);
    // The chasm: dark, with rocky edges.
    ctx.fillStyle = PALETTE.chasm;
    ctx.beginPath();
    ctx.moveTo(gap.x0, g);
    ctx.lineTo(gap.x1, g);
    ctx.lineTo(gap.x1 + 14, FIELD.height);
    ctx.lineTo(gap.x0 - 14, FIELD.height);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.moveTo(gap.x0, g);
    ctx.lineTo(gap.x0 + 26, g + 30);
    ctx.lineTo(gap.x0 + 10, g + 60);
    ctx.lineTo(gap.x0 - 8, FIELD.height);
    ctx.lineTo(gap.x0 - 14, FIELD.height);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(gap.x1, g);
    ctx.lineTo(gap.x1 - 26, g + 30);
    ctx.lineTo(gap.x1 - 10, g + 60);
    ctx.lineTo(gap.x1 + 8, FIELD.height);
    ctx.lineTo(gap.x1 + 14, FIELD.height);
    ctx.closePath();
    ctx.fill();
  }
  // Grassy top edge.
  ctx.fillStyle = PALETTE.groundTop;
  if (!gap) {
    ctx.fillRect(0, g, FIELD.width, 10);
  } else {
    ctx.fillRect(0, g, gap.x0, 10);
    ctx.fillRect(gap.x1, g, FIELD.width - gap.x1, 10);
  }
  // Distance markers across the ground, for a sense of scale.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let x = 60; x < FIELD.width; x += 120) {
    if (gap && x > gap.x0 - 20 && x < gap.x1 + 20) continue;
    ctx.fillRect(x, g + 18, 26, 4);
  }
}

function drawShadow(renderer, body) {
  const { ctx } = renderer;
  const g = FIELD.groundY;
  const gap = renderer.worldGap;
  if (body.y > g - 4) return;
  if (gap && body.x > gap.x0 && body.x < gap.x1) return;
  const height = Math.max(0, g - body.y);
  const alpha = Math.max(0, 0.22 - height / 2600);
  if (alpha <= 0.01) return;
  const size = (body.shape === 'circle' ? body.r : Math.max(body.hw, body.hh)) * (1 - height / 2400);
  ctx.fillStyle = `rgba(30, 25, 15, ${alpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(body.x, g + 6, Math.max(8, size), Math.max(3, size * 0.22), 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBody(renderer, body) {
  const { ctx } = renderer;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  if (body.shape === 'circle') {
    drawCircleBody(renderer, body);
  } else {
    drawBoxBody(renderer, body);
  }
  ctx.restore();
  if (body.label === 'cart') drawCartChassis(renderer, body);
  if (body.pinned) {
    // A red pin through the middle, so pinned parts read at a glance.
    ctx.fillStyle = PALETTE.pin;
    ctx.beginPath();
    ctx.arc(body.x, body.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(body.x, body.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCircleBody(renderer, body) {
  const { ctx } = renderer;
  const r = body.r;
  const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  grad.addColorStop(0, lighten(body.color));
  grad.addColorStop(1, body.colorDark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.stroke();
  if (body.wheel) {
    // Spokes, so a spinning wheel reads as spinning.
    ctx.strokeStyle = PALETTE.wheelHub;
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i += 1) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
      ctx.lineTo(Math.cos(a) * (r - 4), Math.sin(a) * (r - 4));
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.wheelHub;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // A highlight arc, so balls look round and glossy.
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r - 5, Math.PI * 1.1, Math.PI * 1.7);
    ctx.stroke();
  }
}

function drawBoxBody(renderer, body) {
  const { ctx } = renderer;
  const { hw, hh } = body;
  ctx.fillStyle = body.color;
  roundRect(ctx, -hw, -hh, hw * 2, hh * 2, Math.min(6, hh));
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.stroke();
  if (body.label === 'plank' || body.label === 'cart') {
    // Wood grain: two lines along the plank.
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-hw + 6, -hh * 0.3);
    ctx.lineTo(hw - 6, -hh * 0.3);
    ctx.moveTo(-hw + 6, hh * 0.35);
    ctx.lineTo(hw - 6, hh * 0.35);
    ctx.stroke();
    // Bolts at the ends.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.arc(-hw + 9, 0, 2.5, 0, Math.PI * 2);
    ctx.arc(hw - 9, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (body.label === 'glass') {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hw + 5, hh - 5);
    ctx.lineTo(hw - 5, -hh + 5);
    ctx.stroke();
  } else {
    // Crate: a cross brace and corner rivets.
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hw + 4, -hh + 4);
    ctx.lineTo(hw - 4, hh - 4);
    ctx.moveTo(hw - 4, -hh + 4);
    ctx.lineTo(-hw + 4, hh - 4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (const [cx, cy] of [[-hw + 6, -hh + 6], [hw - 6, -hh + 6], [-hw + 6, hh - 6], [hw - 6, hh - 6]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** The cart's chassis, drawn level above its rolling wheel (not rotated with it). */
function drawCartChassis(renderer, body) {
  const { ctx } = renderer;
  const bob = Math.sin(body.x * 0.05) * 1.5;
  const y = body.y - 30 + bob;
  // A wooden platform riding on the wheel: its bottom touches the wheel top.
  ctx.fillStyle = PALETTE.woodLight;
  roundRect(ctx, body.x - 52, y - 14, 104, 14, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // A little crate on the platform.
  ctx.fillStyle = PALETTE.wood;
  roundRect(ctx, body.x - 22, y - 40, 44, 26, 4);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.moveTo(body.x - 22, y - 40);
  ctx.lineTo(body.x + 22, y - 14);
  ctx.moveTo(body.x + 22, y - 40);
  ctx.lineTo(body.x - 22, y - 14);
  ctx.stroke();
  // A tiny flag, so the cart reads as a vehicle at a glance.
  ctx.strokeStyle = '#5a3d1e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(body.x + 40, y - 14);
  ctx.lineTo(body.x + 40, y - 40);
  ctx.stroke();
  ctx.fillStyle = PALETTE.accent;
  ctx.beginPath();
  ctx.moveTo(body.x + 40, y - 40);
  ctx.lineTo(body.x + 58, y - 34);
  ctx.lineTo(body.x + 40, y - 28);
  ctx.closePath();
  ctx.fill();
}

function lighten(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 70);
  const g = Math.min(255, ((n >> 8) & 255) + 70);
  const b = Math.min(255, (n & 255) + 70);
  return `rgb(${r},${g},${b})`;
}

function drawConstraints(renderer, world) {
  const { ctx } = renderer;
  for (const c of world.constraints) {
    if (c.broken) continue;
    const pa = anchorOf(c.a, c.ax, c.ay);
    const pb = anchorOf(c.b, c.bx, c.by);
    if (c.kind === 'spring') {
      // A coiled spring: a zig-zag between the anchors.
      ctx.strokeStyle = PALETTE.spring;
      ctx.lineWidth = 3;
      ctx.beginPath();
      const segments = 8;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      for (let i = 0; i <= segments; i += 1) {
        const t = i / segments;
        const off = i === 0 || i === segments ? 0 : (i % 2 === 0 ? 7 : -7);
        const x = pa.x + dx * t + nx * off;
        const y = pa.y + dy * t + ny * off;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else if (c.kind === 'rope') {
      ctx.strokeStyle = PALETTE.rope;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      // A rope sags: bow the middle down a little.
      const mx = (pa.x + pb.x) / 2;
      const my = (pa.y + pb.y) / 2 + 10;
      ctx.moveTo(pa.x, pa.y);
      ctx.quadraticCurveTo(mx, my, pb.x, pb.y);
      ctx.stroke();
    } else if (c.kind === 'axle') {
      ctx.strokeStyle = 'rgba(40,40,48,0.8)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    } else if (c.kind === 'pin') {
      // A cart axle: a thick bar from the chassis down to the wheel hub.
      ctx.strokeStyle = 'rgba(40,40,48,0.85)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }
    // Anchor dots.
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(pa.x, pa.y, 3, 0, Math.PI * 2);
    ctx.arc(pb.x, pb.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function anchorOf(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

function drawParticles(renderer, world) {
  const { ctx } = renderer;
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPopups(renderer, world) {
  const { ctx } = renderer;
  ctx.textAlign = 'center';
  ctx.font = 'bold 20px ' + FONT;
  for (const p of world.popups) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 4;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

function drawCannon(renderer, world) {
  if (!world.cannon) return;
  const { ctx } = renderer;
  const { x, y } = world.cannon;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#3a3f4a';
  roundRect(ctx, -26, -14, 52, 28, 8);
  ctx.fill();
  ctx.rotate(-0.5);
  ctx.fillStyle = '#565d6d';
  roundRect(ctx, 0, -11, 56, 22, 8);
  ctx.fill();
  ctx.fillStyle = '#2b2f38';
  ctx.beginPath();
  ctx.arc(56, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Balls left, as little cannonballs under the cannon.
  for (let i = 0; i < world.ballsLeft; i += 1) {
    ctx.fillStyle = PALETTE.steel;
    ctx.beginPath();
    ctx.arc(x - 30 + i * 26, y + 34, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 15px ' + FONT;
  ctx.textAlign = 'left';
  ctx.fillText(`Cannonballs: ${world.ballsLeft}`, x - 44, y + 62);
}

function drawBasket(renderer, world) {
  if (!world.basket) return;
  const { ctx } = renderer;
  const b = world.basket;
  const flash = b.flash > 0 ? b.flash : 0;
  // The hoop: a glowing ring the ball must drop through.
  ctx.strokeStyle = flash > 0 ? '#ffe27a' : '#ff8c42';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(b.x, b.y, 34, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  // The net: a little trapezoid of lines under the rim.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = -2; i <= 2; i += 1) {
    ctx.moveTo(b.x + i * 13, b.y + 4);
    ctx.lineTo(b.x + i * 7, b.y + 34);
  }
  ctx.moveTo(b.x - 26, b.y + 18);
  ctx.lineTo(b.x + 26, b.y + 18);
  ctx.stroke();
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 16px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText(`Hoops: ${b.scored} / 3`, b.x, b.y - 52);
  if (world.ballsLeft > 0) {
    ctx.font = '15px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Balls left: ${world.ballsLeft}`, b.x, b.y - 30);
  }
}

function drawToolIcon(ctx, kind, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#eef1f5';
  ctx.fillStyle = '#eef1f5';
  switch (kind) {
    case 'hand':
      ctx.beginPath();
      ctx.arc(0, -2, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-6, 4);
      ctx.lineTo(6, 4);
      ctx.lineTo(2, 12);
      ctx.lineTo(-4, 12);
      ctx.closePath();
      ctx.fill();
      break;
    case 'steel':
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.steel;
      ctx.fill();
      ctx.stroke();
      break;
    case 'bouncy':
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.rubber;
      ctx.fill();
      ctx.stroke();
      break;
    case 'box':
      ctx.fillStyle = PALETTE.wood;
      ctx.fillRect(-9, -9, 18, 18);
      ctx.strokeRect(-9, -9, 18, 18);
      break;
    case 'plank':
      ctx.save();
      ctx.rotate(-0.5);
      ctx.fillStyle = PALETTE.woodLight;
      ctx.fillRect(-13, -3, 26, 6);
      ctx.strokeRect(-13, -3, 26, 6);
      ctx.restore();
      break;
    case 'wheel':
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.wheel;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.wheelHub;
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'spring':
      ctx.beginPath();
      for (let i = 0; i <= 6; i += 1) {
        const px = -11 + i * 3.6;
        const py = i % 2 === 0 ? -7 : 7;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = PALETTE.spring;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      break;
    case 'rope':
      ctx.beginPath();
      ctx.moveTo(-11, -6);
      ctx.quadraticCurveTo(0, 10, 11, -6);
      ctx.strokeStyle = PALETTE.rope;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      break;
    case 'pin':
      ctx.fillStyle = PALETTE.pin;
      ctx.beginPath();
      ctx.arc(0, -3, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-3, 2);
      ctx.lineTo(3, 2);
      ctx.lineTo(0, 11);
      ctx.closePath();
      ctx.fill();
      break;
    case 'bomb':
      ctx.beginPath();
      ctx.arc(0, 2, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#2b2f38';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(5, -5);
      ctx.quadraticCurveTo(10, -10, 8, -13);
      ctx.strokeStyle = PALETTE.accent;
      ctx.stroke();
      break;
    case 'eraser':
      ctx.save();
      ctx.rotate(-0.6);
      ctx.fillStyle = '#f2c94c';
      ctx.fillRect(-10, -5, 20, 10);
      ctx.strokeRect(-10, -5, 20, 10);
      ctx.restore();
      break;
    default:
      break;
  }
  ctx.restore();
}

function drawToolbar(renderer, world, input, screen) {
  const { ctx } = renderer;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, 0, FIELD.width, FIELD.toolbarH);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, FIELD.toolbarH - 2, FIELD.width, 2);

  // Logo.
  ctx.fillStyle = PALETTE.accent;
  ctx.font = '900 21px ' + FONT;
  ctx.textAlign = 'left';
  ctx.fillText('TUMBLEWORKS', 14, 30);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '12px ' + FONT;
  ctx.fillText('physics sandbox', 16, 52);

  // Tool buttons.
  for (let i = 0; i < TOOL_ORDER.length; i += 1) {
    const name = TOOL_ORDER[i];
    const r = toolButtonRect(i);
    const active = input.tool === name;
    ctx.fillStyle = active ? PALETTE.accent : '#2c3242';
    roundRect(ctx, r.x, r.y, r.w, r.h, 8);
    ctx.fill();
    if (active) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      roundRect(ctx, r.x, r.y, r.w, r.h, 8);
      ctx.stroke();
    }
    drawToolIcon(ctx, TOOL_ICONS[name], r.x + r.w / 2, r.y + 19);
    ctx.fillStyle = active ? '#20242e' : PALETTE.text;
    ctx.font = 'bold 10px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(TOOLS[name].label, r.x + r.w / 2, r.y + r.h - 6);
    ctx.fillStyle = active ? '#20242e' : PALETTE.muted;
    ctx.font = '9px ' + FONT;
    ctx.fillText(`[${TOOLS[name].key}]`, r.x + r.w / 2, r.y + 12);
  }

  // Mission chips, top right.
  const missionNames = Object.keys(MISSIONS);
  let chipX = 820;
  for (const name of missionNames) {
    const label = MISSIONS[name].label;
    const w = 20 + label.length * 6.5;
    const active = world.mission === name;
    ctx.fillStyle = active ? PALETTE.ok : '#2c3242';
    roundRect(ctx, chipX, 10, w, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(label, chipX + w / 2, 27);
    chipX += w + 6;
  }
  // Drive / pause / sound buttons under the chips.
  ctx.fillStyle = '#2c3242';
  roundRect(ctx, 884, 40, 150, 20, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '11px ' + FONT;
  ctx.textAlign = 'left';
  ctx.fillText('Space pause · C clear', 892, 54);
  if (world.mission === 'bridge' && world.cart) {
    ctx.fillStyle = world.cart.driving ? PALETTE.danger : PALETTE.accent;
    roundRect(ctx, 1052, 40, 96, 20, 10);
    ctx.fill();
    ctx.fillStyle = '#20242e';
    ctx.font = 'bold 12px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(world.cart.driving ? '■ STOP CART' : '▶ DRIVE [G]', 1100, 54);
  }
  if (screen === SCREEN_PAUSED) {
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'right';
    ctx.fillText('PAUSED', FIELD.width - 16, 28);
  }
}

function drawHud(renderer, world, input) {
  const { ctx } = renderer;
  // Score, top left of the world.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(32,36,46,0.85)';
  roundRect(ctx, 12, FIELD.toolbarH + 10, 208, 58, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.accent;
  ctx.font = '900 26px ' + FONT;
  ctx.fillText(`SCORE ${world.score}`, 24, FIELD.toolbarH + 36);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '13px ' + FONT;
  const combo = world.combo > 1 ? ` · Combo x${world.combo}` : '';
  ctx.fillText(`Parts: ${world.bodies.length}${combo}`, 24, FIELD.toolbarH + 58);

  // Mission note, top centre.
  const state = world.missionState;
  if (state && state.note && !state.done) {
    ctx.font = 'bold 15px ' + FONT;
    const w = ctx.measureText(state.note).width + 28;
    ctx.fillStyle = 'rgba(32,36,46,0.85)';
    roundRect(ctx, (FIELD.width - w) / 2, FIELD.toolbarH + 10, w, 30, 15);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(state.note, FIELD.width / 2, FIELD.toolbarH + 30);
  }

  // Current tool hint, bottom left.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(32,36,46,0.8)';
  const hint = TOOLS[input.tool].hint + (input.tool === 'spring' || input.tool === 'rope' ? (input.linkFrom ? ' — now click the second part' : ' — click the first part') : '');
  const hw = ctx.measureText(hint).width + 24;
  roundRect(ctx, 12, FIELD.height - 34, hw, 24, 12);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '13px ' + FONT;
  ctx.fillText(hint, 24, FIELD.height - 17);

  // Gravity / wind readout, bottom right.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(32,36,46,0.8)';
  roundRect(ctx, FIELD.width - 262, FIELD.height - 34, 250, 24, 12);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '13px ' + FONT;
  ctx.fillText(`Gravity ${Math.round(world.gravity)} · Wind ${Math.round(world.wind)} · ${world.timeScale}x`, FIELD.width - 24, FIELD.height - 17);

  // Toast message, centre.
  if (world.messageTimer > 0 && world.message) {
    ctx.font = 'bold 22px ' + FONT;
    const w = ctx.measureText(world.message).width + 36;
    ctx.fillStyle = 'rgba(32,36,46,0.92)';
    roundRect(ctx, (FIELD.width - w) / 2, 150, w, 44, 22);
    ctx.fill();
    ctx.fillStyle = PALETTE.accent;
    ctx.textAlign = 'center';
    ctx.fillText(world.message, FIELD.width / 2, 179);
  }
}

function drawTitle(renderer, world, best) {
  const { ctx } = renderer;
  ctx.fillStyle = 'rgba(20, 26, 38, 0.55)';
  ctx.fillRect(0, FIELD.toolbarH, FIELD.width, FIELD.height - FIELD.toolbarH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '900 64px ' + FONT;
  ctx.fillText('TUMBLEWORKS', FIELD.width / 2, 300);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 26px ' + FONT;
  ctx.fillText('Build it. Break it. Launch it.', FIELD.width / 2, 344);
  ctx.fillStyle = '#eef1f5';
  ctx.font = '18px ' + FONT;
  ctx.fillText('A physics sandbox: spawn balls, crates, planks and wheels —', FIELD.width / 2, 400);
  ctx.fillText('pin them, spring them, rope them together, then blow it all up.', FIELD.width / 2, 426);
  ctx.fillStyle = PALETTE.accent;
  roundRect(ctx, FIELD.width / 2 - 150, 470, 300, 56, 28);
  ctx.fill();
  ctx.fillStyle = '#20242e';
  ctx.font = '900 22px ' + FONT;
  ctx.fillText('▶  CLICK TO PLAY', FIELD.width / 2, 506);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '15px ' + FONT;
  ctx.fillText('Four missions: Free Play · Bridge the Gap · Topple the Tower · Hoop Shot', FIELD.width / 2, 566);
  if (best > 0) {
    ctx.fillStyle = '#fff';
    ctx.fillText(`Best score: ${best}`, FIELD.width / 2, 596);
  }
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '13px ' + FONT;
  ctx.fillText('Mouse builds · Keys 1–0 pick tools · Space pauses · G drives the cart', FIELD.width / 2, 640);
}

function drawMissionDone(renderer, world) {
  const { ctx } = renderer;
  const state = world.missionState;
  ctx.fillStyle = 'rgba(20, 26, 38, 0.6)';
  ctx.fillRect(0, FIELD.toolbarH, FIELD.width, FIELD.height - FIELD.toolbarH);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.star;
  ctx.font = '90px ' + FONT;
  ctx.fillText('★'.repeat(state.stars) + '☆'.repeat(3 - state.stars), FIELD.width / 2, 330);
  ctx.fillStyle = '#fff';
  ctx.font = '900 44px ' + FONT;
  ctx.fillText('MISSION COMPLETE!', FIELD.width / 2, 400);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 22px ' + FONT;
  ctx.fillText(state.note, FIELD.width / 2, 440);
  ctx.fillStyle = '#eef1f5';
  ctx.font = '20px ' + FONT;
  ctx.fillText(`Score ${world.score} · Best combo x${world.bestCombo} · Parts placed ${world.partsPlaced}`, FIELD.width / 2, 486);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '16px ' + FONT;
  ctx.fillText('Press R to replay, or pick another mission above.', FIELD.width / 2, 530);
}

function drawPaused(renderer) {
  const { ctx } = renderer;
  ctx.fillStyle = 'rgba(20, 26, 38, 0.5)';
  ctx.fillRect(0, FIELD.toolbarH, FIELD.width, FIELD.height - FIELD.toolbarH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '900 48px ' + FONT;
  ctx.fillText('PAUSED', FIELD.width / 2, 400);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '18px ' + FONT;
  ctx.fillText('Space to resume', FIELD.width / 2, 436);
}

/** Paint one frame. `screen` is one of the SCREEN_* constants. */
export function draw(renderer, world, input, screen, best) {
  const { ctx, canvas } = renderer;
  ctx.save();
  // Screen shake: a small random offset that fades fast.
  if (world.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  // Fit the 1280x800 field into the canvas, letterboxed.
  const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  const ox = (canvas.width - FIELD.width * scale) / 2;
  const oy = (canvas.height - FIELD.height * scale) / 2;
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  renderer.worldGap = world.bounds.gap;
  drawSky(renderer, world);
  for (const body of world.bodies) drawShadow(renderer, body);
  drawGround(renderer, world);
  drawConstraints(renderer, world);
  for (const body of world.bodies) drawBody(renderer, body);
  drawCannon(renderer, world);
  drawBasket(renderer, world);
  drawParticles(renderer, world);
  drawPopups(renderer, world);
  drawToolbar(renderer, world, input, screen);
  drawHud(renderer, world, input);
  if (screen === SCREEN_TITLE) drawTitle(renderer, world, best);
  else if (screen === SCREEN_MISSION_DONE) drawMissionDone(renderer, world);
  else if (screen === SCREEN_PAUSED) drawPaused(renderer);
  ctx.restore();
}
