import { TAU, clamp, clamp01 } from '../core/math';
import { FollowerState, WISH_COLORS, isFollowerBasking } from '../entities/followers';
import type { Follower } from '../entities/followers';
import {
  ACCESSORIES,
  BODY_SHAPES,
  EYE_COLORS,
  FACE_STYLES,
  HAIR_COLORS,
  HAIR_STYLES,
  LEAF_COLORS,
  OUTFIT_COLORS,
  OUTFIT_STYLES,
  SCARF_COLORS,
  SKIN_TONES,
} from '../entities/appearance';

interface BodyMetrics {
  scaleX: number;
  scaleY: number;
  headScale: number;
}

const BODY_METRICS: BodyMetrics[] = [
  { scaleX: 1, scaleY: 1, headScale: 1 },
  { scaleX: 1.14, scaleY: 0.94, headScale: 1.06 },
  { scaleX: 0.88, scaleY: 0.88, headScale: 1.12 },
  { scaleX: 0.93, scaleY: 1.12, headScale: 0.98 },
  { scaleX: 0.84, scaleY: 0.82, headScale: 1.3 },
  { scaleX: 1.2, scaleY: 0.78, headScale: 1.2 },
  { scaleX: 1.28, scaleY: 0.92, headScale: 1.28 },
  { scaleX: 0.72, scaleY: 1.26, headScale: 0.84 },
];

const BODY_OUTLINE = 'rgba(31, 61, 55, 0.22)';

function pickIndex(value: number, length: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return clamp(Math.trunc(value), 0, length - 1);
}

function shade(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  const value = Number.parseInt(clean, 16);
  const red = Math.min(255, Math.max(0, Math.round(((value >> 16) & 255) * factor)));
  const green = Math.min(255, Math.max(0, Math.round(((value >> 8) & 255) * factor)));
  const blue = Math.min(255, Math.max(0, Math.round((value & 255) * factor)));
  return `rgb(${red}, ${green}, ${blue})`;
}

function roundedPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fillRounded(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  color: string,
): void {
  roundedPath(ctx, x, y, width, height, radius);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.quadraticCurveTo(x + radius * 0.18, y - radius * 0.18, x + radius, y);
  ctx.quadraticCurveTo(x + radius * 0.18, y + radius * 0.18, x, y + radius);
  ctx.quadraticCurveTo(x - radius * 0.18, y + radius * 0.18, x - radius, y);
  ctx.quadraticCurveTo(x - radius * 0.18, y - radius * 0.18, x, y - radius);
  ctx.fill();
}

function drawHeartShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.42);
  ctx.bezierCurveTo(-size * 0.9, -size * 0.15, -size * 0.55, -size * 0.75, 0, -size * 0.3);
  ctx.bezierCurveTo(size * 0.55, -size * 0.75, size * 0.9, -size * 0.15, 0, size * 0.42);
  ctx.fill();
  ctx.restore();
}

function drawDropShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.bezierCurveTo(size * 0.85, -size * 0.1, size * 0.75, size * 0.78, 0, size * 0.82);
  ctx.bezierCurveTo(-size * 0.75, size * 0.78, -size * 0.85, -size * 0.1, 0, -size);
  ctx.fill();
  ctx.restore();
}

function drawSunShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.5, radius * 0.22);
  ctx.lineCap = 'round';
  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * TAU;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * radius * 1.35, Math.sin(angle) * radius * 1.35);
    ctx.lineTo(Math.cos(angle) * radius * 1.85, Math.sin(angle) * radius * 1.85);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawMusicNote(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  rotation: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.62, size * 0.46, -0.35, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.2, size * 0.28);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.5, -size * 0.1);
  ctx.lineTo(size * 0.5, -size * 1.75);
  ctx.quadraticCurveTo(size * 1.25, -size * 1.6, size * 1.25, -size * 0.95);
  ctx.stroke();
  ctx.restore();
}

function drawGlossyEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  eyeColor: string,
  sparkle = false,
): void {
  const gradient = ctx.createLinearGradient(x, y - ry, x, y + ry);
  gradient.addColorStop(0, shade(eyeColor, 0.58));
  gradient.addColorStop(0.55, eyeColor);
  gradient.addColorStop(1, shade(eyeColor, 1.42));
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
  if (sparkle) {
    drawSparkle(ctx, x - rx * 0.24, y - ry * 0.32, rx * 0.72, 'rgba(255, 255, 255, 0.96)');
    drawSparkle(ctx, x + rx * 0.34, y + ry * 0.4, rx * 0.3, 'rgba(255, 255, 255, 0.8)');
    return;
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  ctx.ellipse(x - rx * 0.32, y - ry * 0.4, rx * 0.46, ry * 0.37, -0.3, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.74)';
  ctx.beginPath();
  ctx.arc(x + rx * 0.3, y + ry * 0.4, rx * 0.23, 0, TAU);
  ctx.fill();
}

function drawClosedEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  halfWidth: number,
  height: number,
  lineWidth = 1.9,
): void {
  ctx.strokeStyle = '#3d2b26';
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - halfWidth, y + height * 0.25);
  ctx.quadraticCurveTo(x, y - height, x + halfWidth, y + height * 0.25);
  ctx.stroke();
}

function drawWideEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
): void {
  ctx.fillStyle = '#fffaf0';
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#3d2b26';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#3a2c28';
  ctx.beginPath();
  ctx.arc(x, y + radius * 0.08, radius * 0.36, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.beginPath();
  ctx.arc(x - radius * 0.14, y - radius * 0.06, radius * 0.12, 0, TAU);
  ctx.fill();
}

function drawBrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  tilt: number,
  color: string,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - width, y + tilt);
  ctx.quadraticCurveTo(x, y - 0.9, x + width, y - tilt);
  ctx.stroke();
}

function drawButtons(ctx: CanvasRenderingContext2D, topY: number, bottomY: number): void {
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.arc(0, topY, 1.45, 0, TAU);
  ctx.arc(0, bottomY, 1.45, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(80, 50, 30, 0.35)';
  ctx.beginPath();
  ctx.arc(0, topY, 0.55, 0, TAU);
  ctx.arc(0, bottomY, 0.55, 0, TAU);
  ctx.fill();
}

function drawOpenMouth(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
): void {
  ctx.fillStyle = '#7c3f36';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f28b8b';
  ctx.beginPath();
  ctx.ellipse(x, y + ry * 0.42, rx * 0.6, ry * 0.4, 0, 0, TAU);
  ctx.fill();
}

function drawSmile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
): void {
  ctx.strokeStyle = '#7c3f36';
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y - 0.8, radius, 0.3, Math.PI - 0.3);
  ctx.stroke();
}

export function drawFollowerBody(
  ctx: CanvasRenderingContext2D,
  follower: Follower,
  time: number,
  drawShadow = true,
): void {
  const outfit = OUTFIT_COLORS[pickIndex(follower.outfit, OUTFIT_COLORS.length)] ?? '#e8785a';
  const outfitStyle = pickIndex(follower.outfitStyle, OUTFIT_STYLES.length);
  const hair = HAIR_COLORS[pickIndex(follower.hair, HAIR_COLORS.length)] ?? '#6d4a3a';
  const hairStyle = pickIndex(follower.hairStyle, HAIR_STYLES.length);
  const skin = SKIN_TONES[pickIndex(follower.skin, SKIN_TONES.length)] ?? '#ffe0c2';
  const bodyShape = pickIndex(follower.body, BODY_SHAPES.length);
  const faceStyle = pickIndex(follower.face, FACE_STYLES.length);
  const accessory = pickIndex(follower.accessory, ACCESSORIES.length);
  const metrics = BODY_METRICS[bodyShape] ?? BODY_METRICS[0];
  const scarf =
    SCARF_COLORS[(follower.outfit + follower.skin) % SCARF_COLORS.length] ?? '#ffd66b';
  const eyeColor =
    EYE_COLORS[(follower.outfit + follower.skin * 2) % EYE_COLORS.length] ?? '#2f6f6a';
  const leafColor = LEAF_COLORS[follower.outfit % LEAF_COLORS.length] ?? '#6fbf66';
  const shoeColor = outfitStyle === 13 ? '#f3a13c' : '#6b4a35';

  const state = follower.state;
  const held = follower.held;
  const basking = isFollowerBasking(follower);
  const cozy = !held && state === FollowerState.Cozy && follower.arrived;
  const playing = !held && state === FollowerState.Play && follower.arrived;
  const moving = !held && !follower.arrived && follower.targetAngle !== null;
  const walkPhase = follower.stateTime * (state === FollowerState.Flee ? 16 : 9);
  const hop = playing
    ? Math.abs(Math.sin(follower.stateTime * 7.2 + follower.seed * 6)) * 7.5
    : state === FollowerState.Cheer && follower.arrived && !basking && !held
      ? Math.abs(Math.sin(follower.stateTime * 9)) * 6.5
      : 0;
  const bob = held
    ? Math.sin(time * 9 + follower.seed * 8) * 1.4
    : basking
      ? Math.sin(time * 1.8 + follower.seed * 6) * 1.0
      : cozy
        ? Math.sin(time * 1.8 + follower.seed * 6) * 0.8
        : playing
          ? 0
          : moving
            ? Math.abs(Math.sin(walkPhase)) * 2.0
            : Math.sin(time * 2 + follower.seed * 8) * 0.7;
  const restOffset = !held && state === FollowerState.Rest && follower.arrived ? 5 : 0;
  const breath = basking
    ? 1 + Math.sin(time * 1.5 + follower.seed * 5) * 0.024
    : cozy
      ? 1 + Math.sin(time * 1.5 + follower.seed * 5) * 0.012
      : 1;
  const step = held
    ? Math.sin(time * 11 + follower.seed * 7) * 3
    : moving
      ? Math.sin(walkPhase) * 3.4
      : 0;
  const blinkPhase = (time * 0.85 + follower.seed * 7.3) % 3.4;
  const blinking =
    !held &&
    !basking &&
    !cozy &&
    (state === FollowerState.Idle || state === FollowerState.Wander || state === FollowerState.Rest) &&
    blinkPhase < 0.11;

  if (drawShadow) {
    ctx.fillStyle = 'rgba(20, 42, 36, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 1, 14 * metrics.scaleX, 4.4, 0, 0, TAU);
    ctx.fill();
  }

  if (!held && (follower.blessedTimer > 0 || basking)) {
    const radius = basking ? 38 : 32;
    const glow = ctx.createRadialGradient(0, -28, 4, 0, -28, radius);
    glow.addColorStop(
      0,
      basking ? 'rgba(255, 216, 110, 0.52)' : 'rgba(255, 224, 140, 0.5)',
    );
    glow.addColorStop(1, 'rgba(255, 224, 140, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -28, radius, 0, TAU);
    ctx.fill();
  }
  if (basking) {
    const rayPulse = 0.72 + 0.28 * Math.sin(time * 2.2 + follower.seed * 5);
    ctx.save();
    ctx.translate(0, -32);
    ctx.rotate(time * 0.35 + follower.seed * 4);
    ctx.strokeStyle = `rgba(255, 226, 140, ${0.34 * rayPulse})`;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let index = 0; index < 8; index += 1) {
      const angle = (index / 8) * TAU;
      const inner = 30;
      const outer = index % 2 === 0 ? 43 : 37;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = `rgba(255, 214, 120, ${0.16 + 0.05 * Math.sin(time * 2.2 + follower.seed * 5)})`;
    ctx.beginPath();
    ctx.ellipse(0, 1, 22, 6.5, 0, 0, TAU);
    ctx.fill();
  }
  if (cozy) {
    const warmPulse = 0.9 + 0.1 * Math.sin(time * 4.6 + follower.seed * 5);
    const glow = ctx.createRadialGradient(0, -26, 4, 0, -26, 42);
    glow.addColorStop(0, `rgba(255, 168, 86, ${0.46 * warmPulse})`);
    glow.addColorStop(0.55, `rgba(255, 140, 70, ${0.2 * warmPulse})`);
    glow.addColorStop(1, 'rgba(255, 140, 70, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -26, 42, 0, TAU);
    ctx.fill();
    // warm ground light
    ctx.fillStyle = `rgba(255, 170, 90, ${0.22 * warmPulse})`;
    ctx.beginPath();
    ctx.ellipse(0, 1, 24, 7, 0, 0, TAU);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(0, -bob - hop + restOffset);
  if (held) {
    ctx.rotate(Math.sin(time * 7 + follower.seed * 6) * 0.05);
  } else if (basking) {
    ctx.rotate(
      -0.17 +
        Math.sin(time * 1.6 + follower.seed * 6) * 0.05 +
        Math.sin(time * 0.73 + follower.seed * 3) * 0.025,
    );
  } else if (playing) {
    ctx.rotate(Math.sin(time * 4.2 + follower.seed * 8) * 0.09);
  } else if (cozy) {
    ctx.rotate(Math.sin(time * 1.6 + follower.seed * 6) * 0.03);
  } else if (state === FollowerState.Flee) {
    ctx.rotate(-0.15);
  }
  ctx.scale(metrics.scaleX * breath, metrics.scaleY * breath);

  if (held) {
    const kick = Math.sin(time * 11 + follower.seed * 7) * 2.4;
    ctx.strokeStyle = '#fff3dc';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.5, -7);
    ctx.lineTo(-5.2 - kick * 0.35, 2 + kick);
    ctx.moveTo(4.5, -7);
    ctx.lineTo(5.2 + kick * 0.35, 2 - kick);
    ctx.stroke();
    ctx.fillStyle = shoeColor;
    ctx.beginPath();
    ctx.ellipse(-5.8 - kick * 0.35, 3.6 + kick, 3.4, 2.5, -0.2, 0, TAU);
    ctx.ellipse(5.8 + kick * 0.35, 3.6 - kick, 3.4, 2.5, 0.2, 0, TAU);
    ctx.fill();
  } else {
    fillRounded(ctx, -7.2 + step * 0.45, -7, 5.2, 6.2, 2.4, '#fff3dc');
    fillRounded(ctx, 2 - step * 0.45, -7, 5.2, 6.2, 2.4, '#fff3dc');
    ctx.fillStyle = shoeColor;
    ctx.beginPath();
    ctx.ellipse(-4.6 + step * 0.55, -1.2, 4.2, 2.7, 0, 0, TAU);
    ctx.ellipse(4.6 - step * 0.55, -1.2, 4.2, 2.7, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.ellipse(-5.2 + step * 0.55, -1.9, 1.8, 0.8, -0.2, 0, TAU);
    ctx.ellipse(4 - step * 0.55, -1.9, 1.8, 0.8, -0.2, 0, TAU);
    ctx.fill();
  }

  if (outfitStyle === 3) {
    const capeGradient = ctx.createLinearGradient(0, -26, 0, 0);
    capeGradient.addColorStop(0, shade(outfit, 0.94));
    capeGradient.addColorStop(1, shade(outfit, 0.68));
    ctx.fillStyle = capeGradient;
    ctx.beginPath();
    ctx.moveTo(-8.5, -24.5);
    ctx.quadraticCurveTo(-14.5, -18, -16, -6.2);
    ctx.quadraticCurveTo(-12.8, -3.4, -9.2, -5.6);
    ctx.quadraticCurveTo(-5, -3.2, 0, -5.2);
    ctx.quadraticCurveTo(5, -3.2, 9.2, -5.6);
    ctx.quadraticCurveTo(12.8, -3.4, 16, -6.2);
    ctx.quadraticCurveTo(14.5, -18, 8.5, -24.5);
    ctx.quadraticCurveTo(0, -27.5, -8.5, -24.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = BODY_OUTLINE;
    ctx.lineWidth = 1;
    ctx.stroke();
  } else if (outfitStyle === 4) {
    ctx.fillStyle = shade(outfit, 0.78);
    ctx.beginPath();
    ctx.ellipse(0, -24.2, 11.8, 5.8, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = BODY_OUTLINE;
    ctx.lineWidth = 0.9;
    ctx.stroke();
  } else if (outfitStyle === 7) {
    const spikeFill = shade(outfit, 0.72);
    ctx.fillStyle = spikeFill;
    ctx.strokeStyle = BODY_OUTLINE;
    ctx.lineWidth = 0.9;
    const spikes: Array<[number, number, number, number]> = [
      [-10.4, -21.4, -16.6, -23.0],
      [-12.1, -15.0, -18.8, -15.6],
      [-12.3, -8.8, -18.4, -7.4],
    ];
    for (const [sx, sy, tipX, tipY] of spikes) {
      ctx.beginPath();
      ctx.moveTo(sx - 1.2, sy + 2.4);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(sx + 0.8, sy - 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(9.6, -9.6);
    ctx.quadraticCurveTo(16.2, -8.4, 19.8, -13.8);
    ctx.quadraticCurveTo(18.4, -5.2, 10.2, -3.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(17.4, -12.0);
    ctx.lineTo(22.0, -17.6);
    ctx.lineTo(19.2, -10.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (outfitStyle === 8) {
    const flutter = Math.sin(time * 22 + follower.seed * 9) * 0.16;
    ctx.fillStyle = 'rgba(224, 246, 255, 0.8)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 0.9;
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * 8.0, -19.6);
      ctx.rotate(side * -(0.55 + flutter));
      ctx.beginPath();
      ctx.ellipse(side * 6.6, 0, 8.0, 4.6, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(side * 4.6, 3.4, 5.2, 3.0, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(side * 1.0, 0);
      ctx.quadraticCurveTo(side * 6.4, -1.8, side * 12.8, -0.6);
      ctx.stroke();
      ctx.restore();
    }
  } else if (outfitStyle === 11) {
    ctx.strokeStyle = shade(outfit, 0.9);
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8.6, -7.6);
    ctx.quadraticCurveTo(17.6, -6.4, 17.8, -14.4);
    ctx.quadraticCurveTo(16.6, -17.8, 14.0, -15.6);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(58, 40, 30, 0.85)';
    ctx.lineWidth = 1.5;
    for (const [tx, ty] of [
      [13.0, -7.2],
      [16.4, -9.8],
      [17.0, -12.8],
    ] as Array<[number, number]>) {
      ctx.beginPath();
      ctx.moveTo(tx - 1.4, ty - 1.6);
      ctx.lineTo(tx + 1.4, ty + 1.4);
      ctx.stroke();
    }
  } else if (outfitStyle === 13) {
    ctx.fillStyle = shade(outfit, 0.56);
    ctx.strokeStyle = BODY_OUTLINE;
    ctx.lineWidth = 0.9;
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * 12.4, -15.2);
      ctx.rotate(side * 0.36);
      ctx.beginPath();
      ctx.ellipse(side * 1.8, 1.6, 3.8, 9.6, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (outfitStyle === 14) {
    const sway = Math.sin(time * 3 + follower.seed * 5) * 2.2;
    ctx.fillStyle = '#f2e6ca';
    ctx.strokeStyle = 'rgba(150, 120, 80, 0.35)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(8.4, -19.2);
    ctx.quadraticCurveTo(15.6, -16.4, 14.4 + sway * 0.4, -9.6);
    ctx.quadraticCurveTo(13.6 + sway, -5.4, 16.6 + sway, -2.2);
    ctx.quadraticCurveTo(12.6 + sway, -2.8, 11.6 + sway * 0.5, -8.2);
    ctx.quadraticCurveTo(11.4, -13.6, 6.6, -17.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  const bodyGradient = ctx.createLinearGradient(0, -27, 0, -2);
  bodyGradient.addColorStop(0, shade(outfit, 1.12));
  bodyGradient.addColorStop(0.62, outfit);
  bodyGradient.addColorStop(1, shade(outfit, 0.82));
  ctx.fillStyle = bodyGradient;
  ctx.beginPath();
  if (outfitStyle === 2) {
    ctx.moveTo(-8.5, -24);
    ctx.quadraticCurveTo(-11.6, -16, -14.6, -5.6);
    ctx.quadraticCurveTo(-15.2, -2.6, -10.8, -2.6);
    ctx.lineTo(10.8, -2.6);
    ctx.quadraticCurveTo(15.2, -2.6, 14.6, -5.6);
    ctx.quadraticCurveTo(11.6, -16, 8.5, -24);
    ctx.quadraticCurveTo(0, -27, -8.5, -24);
  } else {
    ctx.moveTo(-8.5, -24);
    ctx.quadraticCurveTo(-12.8, -15, -12.5, -7.5);
    ctx.quadraticCurveTo(-12.4, -3.2, -5.5, -3.2);
    ctx.lineTo(5.5, -3.2);
    ctx.quadraticCurveTo(12.4, -3.2, 12.5, -7.5);
    ctx.quadraticCurveTo(12.8, -15, 8.5, -24);
    ctx.quadraticCurveTo(0, -27, -8.5, -24);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = BODY_OUTLINE;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.beginPath();
  ctx.ellipse(-4.8, -16, 2.8, 6.2, 0.22, 0, TAU);
  ctx.fill();

  if (outfitStyle === 0) {
    ctx.save();
    roundedPath(ctx, -11.5, -7.4, 23, 4.4, 2.2);
    ctx.fillStyle = scarf;
    ctx.fill();
    ctx.restore();
    drawButtons(ctx, -15.2, -11.4);
  } else if (outfitStyle === 1) {
    const strap = shade(outfit, 1.22);
    fillRounded(ctx, -6.4, -25.6, 3.4, 11.5, 1.7, strap);
    fillRounded(ctx, 3.0, -25.6, 3.4, 11.5, 1.7, strap);
    fillRounded(ctx, -7.2, -17.2, 14.4, 10.2, 3.2, shade(outfit, 1.12));
    ctx.strokeStyle = BODY_OUTLINE;
    ctx.lineWidth = 0.8;
    roundedPath(ctx, -7.2, -17.2, 14.4, 10.2, 3.2);
    ctx.stroke();
    fillRounded(ctx, -3.8, -13.8, 7.6, 4.6, 2.1, shade(outfit, 0.9));
    ctx.fillStyle = '#ffe6a3';
    ctx.beginPath();
    ctx.arc(-5.2, -17.6, 1.15, 0, TAU);
    ctx.arc(5.2, -17.6, 1.15, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(90, 60, 30, 0.35)';
    ctx.beginPath();
    ctx.arc(-5.2, -17.6, 0.45, 0, TAU);
    ctx.arc(5.2, -17.6, 0.45, 0, TAU);
    ctx.fill();
  } else if (outfitStyle === 2) {
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.ellipse(-3.4, -23.4, 3.4, 2.2, 0.35, 0, TAU);
    ctx.ellipse(3.4, -23.4, 3.4, 2.2, -0.35, 0, TAU);
    ctx.fill();
    ctx.fillStyle = scarf;
    ctx.beginPath();
    ctx.moveTo(0, -18.6);
    ctx.quadraticCurveTo(-5.4, -22.2, -5.8, -18.4);
    ctx.quadraticCurveTo(-5.4, -14.8, 0, -18.6);
    ctx.moveTo(0, -18.6);
    ctx.quadraticCurveTo(5.4, -22.2, 5.8, -18.4);
    ctx.quadraticCurveTo(5.4, -14.8, 0, -18.6);
    ctx.fill();
    ctx.fillStyle = shade(scarf, 0.9);
    ctx.beginPath();
    ctx.arc(0, -18.5, 1.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 250, 240, 0.92)';
    for (const x of [-10.4, -5.2, 0, 5.2, 10.4]) {
      ctx.beginPath();
      ctx.arc(x, -3.5, 1.5, 0, TAU);
      ctx.fill();
    }
  } else if (outfitStyle === 3) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.ellipse(-9.8, -13.2, 1.6, 5.2, 0.3, 0, TAU);
    ctx.ellipse(9.8, -13.2, 1.6, 5.2, -0.3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffd66b';
    ctx.beginPath();
    ctx.arc(0, -22.4, 2.0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.arc(-0.5, -22.9, 0.7, 0, TAU);
    ctx.fill();
  } else if (outfitStyle === 4) {
    ctx.save();
    roundedPath(ctx, -8.6, -27.2, 17.2, 4.8, 2.4);
    ctx.fillStyle = shade(outfit, 0.86);
    ctx.fill();
    ctx.strokeStyle = BODY_OUTLINE;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(-7.6, -12.2);
    ctx.lineTo(7.6, -12.2);
    ctx.quadraticCurveTo(6.8, -5.4, 5.2, -5.0);
    ctx.lineTo(-5.2, -5.0);
    ctx.quadraticCurveTo(-6.8, -5.4, -7.6, -12.2);
    ctx.closePath();
    ctx.fillStyle = shade(outfit, 0.9);
    ctx.fill();
    ctx.strokeStyle = BODY_OUTLINE;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.strokeStyle = '#fff6e0';
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.4, -23.6);
    ctx.lineTo(-2.8, -16.6);
    ctx.moveTo(2.4, -23.6);
    ctx.lineTo(2.8, -16.6);
    ctx.stroke();
    ctx.fillStyle = '#ffe6a3';
    ctx.beginPath();
    ctx.arc(-2.8, -16.1, 1.1, 0, TAU);
    ctx.arc(2.8, -16.1, 1.1, 0, TAU);
    ctx.fill();
  } else if (outfitStyle === 5) {
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.ellipse(-3.4, -23.6, 3.4, 2.2, 0.35, 0, TAU);
    ctx.ellipse(3.4, -23.6, 3.4, 2.2, -0.35, 0, TAU);
    ctx.fill();
    ctx.fillStyle = scarf;
    ctx.beginPath();
    ctx.arc(0, -22.6, 1.6, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-1.5, -21.6);
    ctx.lineTo(1.5, -21.6);
    ctx.lineTo(2.3, -13.4);
    ctx.lineTo(0, -11.8);
    ctx.lineTo(-2.3, -13.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = shade(scarf, 0.86);
    ctx.beginPath();
    ctx.moveTo(0, -21.0);
    ctx.lineTo(0.9, -13.6);
    ctx.lineTo(0, -12.6);
    ctx.lineTo(-0.9, -13.6);
    ctx.closePath();
    ctx.fill();
    fillRounded(ctx, 4.4, -19.2, 5.2, 4.8, 1.5, shade(outfit, 0.86));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 0.8;
    roundedPath(ctx, 4.4, -19.2, 5.2, 4.8, 1.5);
    ctx.stroke();
    ctx.save();
    roundedPath(ctx, -11.8, -8.8, 23.6, 3.8, 1.9);
    ctx.fillStyle = shade(outfit, 0.62);
    ctx.fill();
    ctx.restore();
    fillRounded(ctx, -2.4, -9.4, 4.8, 5.0, 1.4, '#ffd66b');
    fillRounded(ctx, -1.2, -8.2, 2.4, 2.6, 0.8, shade(outfit, 0.62));
  } else if (outfitStyle === 6) {
    const stripe = 'rgba(255, 246, 224, 0.6)';
    fillRounded(ctx, -7.6, -22.4, 15.2, 1.9, 0.95, stripe);
    fillRounded(ctx, -10.0, -18.9, 20.0, 1.9, 0.95, stripe);
    fillRounded(ctx, -11.2, -15.4, 22.4, 2.0, 1.0, stripe);
    fillRounded(ctx, -11.7, -11.9, 23.4, 2.0, 1.0, stripe);
    fillRounded(ctx, -11.9, -8.4, 23.8, 2.0, 1.0, stripe);
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.ellipse(-3.4, -23.6, 3.4, 2.2, 0.35, 0, TAU);
    ctx.ellipse(3.4, -23.6, 3.4, 2.2, -0.35, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 250, 240, 0.9)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -22.0);
    ctx.lineTo(0, -5.2);
    ctx.stroke();
    ctx.fillStyle = '#ffe6a3';
    for (const by of [-18.4, -14.0, -9.6]) {
      ctx.beginPath();
      ctx.arc(0, by, 1.25, 0, TAU);
      ctx.fill();
    }
  } else if (outfitStyle === 7) {
    const belly = ctx.createLinearGradient(0, -22, 0, -4);
    belly.addColorStop(0, 'rgba(255, 246, 218, 0.96)');
    belly.addColorStop(1, 'rgba(255, 222, 168, 0.96)');
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(0, -13.4, 6.6, 8.6, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190, 140, 90, 0.32)';
    ctx.lineWidth = 0.9;
    for (const ly of [-17.4, -13.4, -9.4]) {
      ctx.beginPath();
      ctx.moveTo(-4.4, ly);
      ctx.quadraticCurveTo(0, ly + 1.2, 4.4, ly);
      ctx.stroke();
    }
    ctx.fillStyle = shade(outfit, 0.82);
    ctx.beginPath();
    ctx.ellipse(0, -24.8, 9.6, 4.2, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = BODY_OUTLINE;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = '#fffaf0';
    for (const tx of [-5.2, 0, 5.2]) {
      ctx.beginPath();
      ctx.moveTo(tx - 1.5, -22.6);
      ctx.lineTo(tx, -20.2);
      ctx.lineTo(tx + 1.5, -22.6);
      ctx.closePath();
      ctx.fill();
    }
  } else if (outfitStyle === 8) {
    const darkStripe = 'rgba(58, 40, 28, 0.62)';
    fillRounded(ctx, -9.2, -20.4, 18.4, 2.4, 1.2, darkStripe);
    fillRounded(ctx, -11.2, -15.0, 22.4, 2.4, 1.2, darkStripe);
    fillRounded(ctx, -11.8, -9.6, 23.6, 2.4, 1.2, darkStripe);
    ctx.fillStyle = '#fff6dc';
    ctx.beginPath();
    const beeFluff: Array<[number, number, number]> = [
      [-7.4, -24.6, 3.0],
      [-3.8, -25.6, 3.2],
      [0, -26.0, 3.2],
      [3.8, -25.6, 3.2],
      [7.4, -24.6, 3.0],
    ];
    for (const [cx, cy, cr] of beeFluff) {
      ctx.arc(cx, cy, cr, 0, TAU);
    }
    ctx.fill();
    ctx.strokeStyle = 'rgba(190, 150, 90, 0.32)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(-5.8, -24.2, 2.2, Math.PI * 0.1, Math.PI * 0.65);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(5.8, -24.2, 2.2, Math.PI * 0.35, Math.PI * 0.9);
    ctx.stroke();
  } else if (outfitStyle === 9) {
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    const jesterRuff: Array<[number, number, number]> = [
      [-9.6, -23.6, 3.4],
      [-5.6, -25.2, 3.6],
      [0, -25.8, 3.6],
      [5.6, -25.2, 3.6],
      [9.6, -23.6, 3.4],
    ];
    for (const [cx, cy, cr] of jesterRuff) {
      ctx.arc(cx, cy, cr, 0, TAU);
    }
    ctx.fill();
    ctx.strokeStyle = 'rgba(150, 120, 80, 0.3)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    const hemColors = ['#ffd66b', '#ee7c61', '#5bc6e8'];
    for (let index = 0; index < 5; index += 1) {
      const tx = -10.4 + index * 5.2;
      ctx.fillStyle = hemColors[index % hemColors.length] ?? '#ffd66b';
      ctx.beginPath();
      ctx.moveTo(tx - 2.7, -4.6);
      ctx.lineTo(tx, -1.4);
      ctx.lineTo(tx + 2.7, -4.6);
      ctx.closePath();
      ctx.fill();
    }
    const pomColors = ['#ee7c61', '#ffd66b', '#5bc6e8'];
    const poms: Array<[number, number]> = [
      [0, -20.4],
      [0, -15.0],
      [0, -9.6],
    ];
    poms.forEach(([px, py], index) => {
      ctx.fillStyle = pomColors[index % pomColors.length] ?? '#ee7c61';
      ctx.beginPath();
      ctx.arc(px, py, 2.3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.beginPath();
      ctx.arc(px - 0.7, py - 0.8, 0.8, 0, TAU);
      ctx.fill();
    });
  } else if (outfitStyle === 10) {
    ctx.fillStyle = '#fff5e2';
    ctx.beginPath();
    ctx.moveTo(-8.0, -25.2);
    ctx.lineTo(-1.8, -17.6);
    ctx.lineTo(-7.2, -16.4);
    ctx.closePath();
    ctx.moveTo(8.0, -25.2);
    ctx.lineTo(1.8, -17.6);
    ctx.lineTo(7.2, -16.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8d9bd';
    ctx.beginPath();
    ctx.arc(0, -18.4, 1.3, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#c8453a';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8.4, -21.4);
    ctx.quadraticCurveTo(0, -14.8, 8.8, -9.4);
    ctx.stroke();
    ctx.fillStyle = '#d95a4a';
    ctx.beginPath();
    ctx.ellipse(9.4, -9.6, 2.6, 2.0, 0.5, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(10.2, -8.8);
    ctx.quadraticCurveTo(13.8, -6.4, 12.8, -2.6);
    ctx.quadraticCurveTo(11.2, -4.6, 9.4, -8.0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd24a';
    ctx.beginPath();
    ctx.arc(-8.4, -21.4, 1.5, 0, TAU);
    ctx.fill();
  } else if (outfitStyle === 11) {
    const belly = ctx.createLinearGradient(0, -22, 0, -4);
    belly.addColorStop(0, 'rgba(255, 246, 224, 0.97)');
    belly.addColorStop(1, 'rgba(255, 226, 178, 0.97)');
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(0, -13.2, 6.2, 8.2, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190, 140, 90, 0.3)';
    ctx.lineWidth = 0.9;
    for (const ly of [-17.2, -13.2, -9.2]) {
      ctx.beginPath();
      ctx.moveTo(-4.0, ly);
      ctx.quadraticCurveTo(0, ly + 1.2, 4.0, ly);
      ctx.stroke();
    }
    ctx.strokeStyle = shade(outfit, 0.34);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    const stripes: Array<[number, number, number, number]> = [
      [-12.0, -20.0, -6.8, -18.6],
      [-12.6, -14.2, -7.4, -13.2],
      [-12.4, -8.4, -7.2, -8.0],
      [-9.6, -23.4, -6.0, -22.4],
      [12.0, -20.0, 6.8, -18.6],
      [12.6, -14.2, 7.4, -13.2],
      [12.4, -8.4, 7.2, -8.0],
      [9.6, -23.4, 6.0, -22.4],
    ];
    for (const [x1, y1, x2, y2] of stripes) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.fillStyle = shade(outfit, 0.86);
    ctx.beginPath();
    ctx.ellipse(0, -25.0, 8.8, 3.6, 0, 0, TAU);
    ctx.fill();
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = shade(outfit, 0.9);
      ctx.beginPath();
      ctx.arc(side * 10.2, -26.4, 2.9, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f7b9a8';
      ctx.beginPath();
      ctx.arc(side * 10.2, -26.2, 1.4, 0, TAU);
      ctx.fill();
    }
  } else if (outfitStyle === 12) {
    const fur = shade(outfit, 0.78);
    const furLight = shade(outfit, 1.22);
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.moveTo(-12.4, -6.6);
    ctx.lineTo(-10.6, -2.2);
    ctx.lineTo(-7.6, -5.2);
    ctx.lineTo(-4.6, -1.2);
    ctx.lineTo(-1.4, -4.8);
    ctx.lineTo(1.6, -0.8);
    ctx.lineTo(4.8, -4.8);
    ctx.lineTo(8.0, -1.0);
    ctx.lineTo(10.4, -5.0);
    ctx.lineTo(12.4, -7.2);
    ctx.quadraticCurveTo(0, -9.6, -12.4, -6.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = furLight;
    const spots: Array<[number, number, number]> = [
      [-7.6, -12.8, 1.8],
      [-2.6, -17.2, 1.6],
      [4.4, -10.8, 1.9],
      [8.8, -16.4, 1.5],
      [-9.6, -19.0, 1.2],
    ];
    for (const [sx, sy, sr] of spots) {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();
    }
    ctx.beginPath();
    const shoulderFur: Array<[number, number, number]> = [
      [-1.4, -19.8, 2.4],
      [1.8, -20.8, 2.6],
      [5.2, -22.0, 2.6],
      [8.4, -23.0, 2.4],
    ];
    for (const [cx, cy, cr] of shoulderFur) {
      ctx.arc(cx, cy, cr, 0, TAU);
    }
    ctx.fill();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(-7.8, -22.8, 4.0, 3.8, 0.2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#fff6dc';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3.4, -16.4);
    ctx.lineTo(3.4, -17.0);
    ctx.stroke();
    ctx.fillStyle = '#fff6dc';
    ctx.beginPath();
    ctx.arc(-4.0, -16.3, 1.5, 0, TAU);
    ctx.arc(4.0, -17.1, 1.5, 0, TAU);
    ctx.fill();
  } else if (outfitStyle === 13) {
    const belly = ctx.createLinearGradient(0, -23, 0, -4);
    belly.addColorStop(0, '#fffdf6');
    belly.addColorStop(1, '#e7eef2');
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(0, -13.8, 7.6, 9.2, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150, 165, 175, 0.3)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = '#f6a23a';
    ctx.strokeStyle = '#d4841f';
    ctx.lineWidth = 0.9;
    ctx.lineJoin = 'round';
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(0, -22.4);
      ctx.lineTo(side * 6.4, -24.4);
      ctx.lineTo(side * 5.2, -19.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#ffbf55';
    ctx.beginPath();
    ctx.arc(0, -22.2, 1.9, 0, TAU);
    ctx.fill();
    ctx.stroke();
  } else if (outfitStyle === 14) {
    ctx.save();
    ctx.translate(0, -13.2);
    for (let index = 0; index < 6; index += 1) {
      ctx.save();
      ctx.rotate(index % 2 === 0 ? 0.15 : -0.15);
      const stripY = -10.4 + index * 3.9;
      roundedPath(ctx, -11.6, stripY, 23.2, 3.4, 1.6);
      ctx.fillStyle = index % 2 === 0 ? '#f7efdb' : '#eee1c4';
      ctx.fill();
      ctx.strokeStyle = 'rgba(150, 120, 80, 0.3)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    ctx.fillStyle = '#f7efdb';
    ctx.strokeStyle = 'rgba(150, 120, 80, 0.3)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-10.4, -8.0);
    ctx.quadraticCurveTo(-15.2, -5.4, -13.6, -1.2);
    ctx.quadraticCurveTo(-12.0, 1.4, -9.6, -0.4);
    ctx.quadraticCurveTo(-11.4, -4.6, -8.2, -6.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f7efdb';
    ctx.beginPath();
    ctx.ellipse(0, -24.4, 8.2, 2.6, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
  } else if (outfitStyle === 15) {
    // bib
    ctx.fillStyle = '#fffaf0';
    ctx.strokeStyle = 'rgba(170, 140, 100, 0.35)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-6.4, -23.6);
    ctx.quadraticCurveTo(0, -21.6, 6.4, -23.6);
    ctx.quadraticCurveTo(8.2, -17.0, 3.8, -13.4);
    ctx.quadraticCurveTo(0, -11.2, -3.8, -13.4);
    ctx.quadraticCurveTo(-8.2, -17.0, -6.4, -23.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = scarf;
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-5.6, -22.4);
    ctx.quadraticCurveTo(0, -20.6, 5.6, -22.4);
    ctx.stroke();
    drawHeartShape(ctx, 0, -17.4, 3.2, scarf);
    // diaper
    const diaper = ctx.createLinearGradient(0, -9, 0, -2.4);
    diaper.addColorStop(0, '#fffdf6');
    diaper.addColorStop(1, '#e8f0f4');
    ctx.fillStyle = diaper;
    ctx.strokeStyle = 'rgba(150, 165, 175, 0.35)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-9.8, -8.8);
    ctx.lineTo(9.8, -8.8);
    ctx.quadraticCurveTo(10.4, -3.4, 5.8, -2.6);
    ctx.quadraticCurveTo(2.6, -2.2, 1.6, -5.4);
    ctx.lineTo(-1.6, -5.4);
    ctx.quadraticCurveTo(-2.6, -2.2, -5.8, -2.6);
    ctx.quadraticCurveTo(-10.4, -3.4, -9.8, -8.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    fillRounded(ctx, -3.4, -7.4, 6.8, 1.6, 0.8, '#ffd66b');
    ctx.strokeStyle = 'rgba(160, 110, 30, 0.55)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(3.4, -6.6, 1.5, 0, TAU);
    ctx.stroke();
  } else if (outfitStyle === 16) {
    const belly = ctx.createLinearGradient(0, -22, 0, -4);
    belly.addColorStop(0, 'rgba(255, 252, 236, 0.97)');
    belly.addColorStop(1, 'rgba(236, 244, 210, 0.97)');
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(0, -13.2, 6.8, 8.6, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 140, 80, 0.3)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = shade(outfit, 0.78);
    for (const [sx, sy, sr] of [
      [-3.2, -17.6, 1.2],
      [2.8, -13.4, 1.4],
      [-2.0, -9.2, 1.1],
    ] as Array<[number, number, number]>) {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();
    }
  }

  const sleeve = shade(outfit, 0.86);
  ctx.strokeStyle = sleeve;
  ctx.lineWidth = 4.8;
  ctx.lineCap = 'round';
  const hand = (x: number, y: number): void => {
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(x, y, 2.7, 0, TAU);
    ctx.fill();
  };
  const arm = (sx: number, sy: number, cx: number, cy: number, hx: number, hy: number): void => {
    ctx.strokeStyle = sleeve;
    ctx.lineWidth = 4.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, hx, hy);
    ctx.stroke();
  };
  let leftHand = { x: -12, y: -11 };
  let rightHand = { x: 12, y: -11 };

  if (held) {
    const wave = Math.sin(time * 10 + follower.seed * 8) * 3.4;
    leftHand = { x: -19, y: -21 - wave };
    rightHand = { x: 19, y: -21 + wave };
    arm(-8.5, -20, -13, -24, leftHand.x, leftHand.y);
    arm(8.5, -20, 13, -24, rightHand.x, rightHand.y);
  } else if (basking) {
    const sway = Math.sin(time * 2.1 + follower.seed * 7) * 2.6;
    const lift = Math.sin(time * 1.35 + follower.seed * 4) * 1.8;
    leftHand = { x: -21, y: -24 - sway - lift };
    rightHand = { x: 21, y: -24 + sway - lift };
    arm(-8.5, -20, -14, -25 - sway * 0.3 - lift * 0.4, leftHand.x, leftHand.y);
    arm(8.5, -20, 14, -25 + sway * 0.3 - lift * 0.4, rightHand.x, rightHand.y);
  } else if (playing) {
    const wave = Math.sin(follower.stateTime * 9 + follower.seed * 6) * 3.4;
    leftHand = { x: -16.5, y: -34 + wave };
    rightHand = { x: 16.5, y: -34 - wave };
    arm(-8.5, -20, -13, -28, leftHand.x, leftHand.y);
    arm(8.5, -20, 13, -28, rightHand.x, rightHand.y);
  } else if (cozy) {
    const sway = Math.sin(time * 1.8 + follower.seed * 6) * 1.6;
    leftHand = { x: -9.2 + sway * 0.5, y: -24.5 - sway * 0.4 };
    rightHand = { x: 13.4 + sway * 0.5, y: -25.2 + sway * 0.4 };
    arm(-8.5, -20, -11, -22.5, leftHand.x, leftHand.y);
    arm(8.5, -20, 11.5, -23, rightHand.x, rightHand.y);
  } else if (state === FollowerState.Worship && follower.arrived) {
    const wave = Math.sin(follower.stateTime * 7) * 2.6;
    leftHand = { x: -13, y: -32 + wave };
    rightHand = { x: 13, y: -32 - wave };
    arm(-8.5, -20, -11, -27, leftHand.x, leftHand.y);
    arm(8.5, -20, 11, -27, rightHand.x, rightHand.y);
  } else if (state === FollowerState.Cheer) {
    const wave = Math.sin(follower.stateTime * 10) * 2.8;
    leftHand = { x: -15.5, y: -35 + wave };
    rightHand = { x: 15.5, y: -35 - wave };
    arm(-8.5, -20, -13, -29, leftHand.x, leftHand.y);
    arm(8.5, -20, 13, -29, rightHand.x, rightHand.y);
  } else if (state === FollowerState.Flee) {
    const wave = Math.sin(time * 14 + follower.seed * 5) * 2;
    leftHand = { x: -17, y: -13 + wave };
    rightHand = { x: 17, y: -25 - wave * 0.5 };
    arm(-8.5, -20, -13, -16, leftHand.x, leftHand.y);
    arm(8.5, -20, 13, -23, rightHand.x, rightHand.y);
  } else if (state === FollowerState.Work && follower.arrived) {
    const swing = Math.sin(follower.stateTime * 8) * 0.8;
    leftHand = { x: -11.5, y: -11 };
    rightHand = { x: 12, y: -17 };
    arm(-8.5, -20, -10.5, -15, leftHand.x, leftHand.y);
    arm(8.5, -20, 10.8, -18.5, rightHand.x, rightHand.y);
    ctx.save();
    ctx.translate(rightHand.x, rightHand.y);
    ctx.rotate(-0.55 + swing);
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(0, -22);
    ctx.stroke();
    ctx.strokeStyle = '#c8d0d6';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(-1, -22);
    ctx.lineTo(7, -18);
    ctx.stroke();
    ctx.restore();
  } else {
    const armSwing =
      moving && state !== FollowerState.Rest
        ? Math.sin(walkPhase) * 3
        : Math.sin(time * 2 + follower.seed * 5) * 1.2;
    const restShift = restOffset > 0 ? 2 : 0;
    leftHand = { x: -12.5 + restShift * 0.6, y: -10.5 - armSwing + restShift };
    rightHand = { x: 12.5 - restShift * 0.6, y: -10.5 + armSwing + restShift };
    arm(-8.5, -20, -10.5, -15, leftHand.x, leftHand.y);
    arm(8.5, -20, 10.5, -15, rightHand.x, rightHand.y);
  }
  hand(leftHand.x, leftHand.y);
  hand(rightHand.x, rightHand.y);

  if (cozy) {
    ctx.save();
    ctx.translate(rightHand.x, rightHand.y);
    ctx.rotate(-0.32 + Math.sin(time * 1.7 + follower.seed * 7) * 0.08);
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 2.4);
    ctx.lineTo(0.4, -11.5);
    ctx.stroke();
    fillRounded(ctx, -2.4, -17.2, 5.2, 6.2, 2.3, '#fff8ec');
    ctx.strokeStyle = 'rgba(160, 100, 50, 0.5)';
    ctx.lineWidth = 0.7;
    roundedPath(ctx, -2.4, -17.2, 5.2, 6.2, 2.3);
    ctx.stroke();
    fillRounded(ctx, 1.2, -16.8, 1.5, 3.4, 0.7, 'rgba(170, 95, 40, 0.45)');
    ctx.restore();
  }

  if (outfitStyle === 0 || outfitStyle === 1) {
    ctx.save();
    roundedPath(ctx, -9.4, -27.4, 18.8, 5.6, 2.8);
    ctx.fillStyle = scarf;
    ctx.fill();
    ctx.strokeStyle = BODY_OUTLINE;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(6.2, -25.4);
    ctx.rotate(0.14);
    fillRounded(ctx, 0, 0, 4.2, 10.5, 2.1, shade(scarf, 0.92));
    ctx.restore();
  }

  const headCenterY = -38.5;
  ctx.save();
  ctx.translate(0, headCenterY);
  ctx.scale(metrics.headScale, metrics.headScale);
  ctx.translate(0, -headCenterY);

  const bald = hairStyle === 6;
  const balding = hairStyle === 7;
  const afro = hairStyle === 8;
  const mohawk = hairStyle === 9;
  const braids = hairStyle === 10;
  const longHair = hairStyle === 11;
  const twinBuns = hairStyle === 12;
  const pompadour = hairStyle === 13;
  const ringlets = hairStyle === 14;
  const shaggy = hairStyle === 15;
  const rocketTail = hairStyle === 16;
  const bowlCut = hairStyle === 17;
  const noodleHair = hairStyle === 18;
  const queueBraid = hairStyle === 19;
  const shaved = bald || mohawk || queueBraid;

  if (longHair) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(-15.4, headCenterY - 6.0);
    ctx.quadraticCurveTo(-18.8, headCenterY + 6.0, -17.0, headCenterY + 18.2);
    ctx.quadraticCurveTo(-10.0, headCenterY + 21.6, 0, headCenterY + 20.6);
    ctx.quadraticCurveTo(10.0, headCenterY + 21.6, 17.0, headCenterY + 18.2);
    ctx.quadraticCurveTo(18.8, headCenterY + 6.0, 15.4, headCenterY - 6.0);
    ctx.closePath();
    ctx.fill();
  }

  if (shaggy) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(-10.6, headCenterY - 9.0, 6.6, 0, TAU);
    ctx.arc(0, headCenterY - 12.6, 7.2, 0, TAU);
    ctx.arc(10.6, headCenterY - 9.0, 6.6, 0, TAU);
    ctx.arc(-13.8, headCenterY + 1.6, 5.4, 0, TAU);
    ctx.arc(13.8, headCenterY + 1.6, 5.4, 0, TAU);
    ctx.fill();
  }

  if (twinBuns) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(-10.6, headCenterY - 16.4, 5.4, 0, TAU);
    ctx.arc(10.6, headCenterY - 16.4, 5.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-11.6, headCenterY - 17.4, 3.4, Math.PI * 1.1, Math.PI * 1.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(9.6, headCenterY - 17.4, 3.4, Math.PI * 1.1, Math.PI * 1.55);
    ctx.stroke();
  }

  if (afro) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(0, headCenterY - 1.4, 16.8, 0, TAU);
    ctx.arc(-12.8, headCenterY - 9.6, 6.8, 0, TAU);
    ctx.arc(12.8, headCenterY - 9.6, 6.8, 0, TAU);
    ctx.arc(-10.4, headCenterY - 14.8, 5.8, 0, TAU);
    ctx.arc(10.4, headCenterY - 14.8, 5.8, 0, TAU);
    ctx.arc(-15.2, headCenterY + 2.4, 6.4, 0, TAU);
    ctx.arc(15.2, headCenterY + 2.4, 6.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    const curls: Array<[number, number, number]> = [
      [-13.6, -11.4, 3.2],
      [13.4, -11.8, 3.0],
      [-15.4, 2.6, 2.8],
      [15.6, 2.2, 2.6],
    ];
    for (const [cx, cy, radius] of curls) {
      ctx.beginPath();
      ctx.arc(cx, headCenterY + cy, radius, Math.PI * 1.05, Math.PI * 1.55);
      ctx.stroke();
    }
  }

  if (balding) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(-12.6, headCenterY + 1.8, 4.8, 8.4, 0.14, 0, TAU);
    ctx.ellipse(12.6, headCenterY + 1.8, 4.8, 8.4, -0.14, 0, TAU);
    ctx.fill();
  }

  if (hairStyle === 1) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(0, headCenterY - 17.6, 5.6, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, headCenterY - 17.6, 3.6, Math.PI * 1.12, Math.PI * 1.5);
    ctx.stroke();
  } else if (hairStyle === 2) {
    ctx.fillStyle = hair;
    ctx.save();
    ctx.translate(-15.4, headCenterY + 3.6);
    ctx.rotate(0.28);
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.2, 8.6, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(15.4, headCenterY + 3.6);
    ctx.rotate(-0.28);
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.2, 8.6, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  if (!shaved && !balding) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(0, headCenterY - 1.2, 14.8, 0, TAU);
    ctx.fill();
  }

  if (hairStyle === 4) {
    const tufts: Array<[number, number, number, number, number, number]> = [
      [-11.2, -8.4, -4.8, -12.6, -9.6, -17.2],
      [-5.4, -12.6, 1.8, -14.6, -2.6, -20.8],
      [0.6, -14.6, 7.4, -12.6, 4.8, -19.6],
      [6.4, -12.4, 11.8, -8.2, 11.4, -15.8],
    ];
    for (const [x1, y1, x2, y2, x3, y3] of tufts) {
      ctx.beginPath();
      ctx.moveTo(x1, headCenterY + y1);
      ctx.lineTo(x2, headCenterY + y2);
      ctx.lineTo(x3, headCenterY + y3);
      ctx.closePath();
      ctx.fill();
    }
  }

  const faceGradient = ctx.createLinearGradient(0, headCenterY - 10, 0, headCenterY + 13);
  faceGradient.addColorStop(0, shade(skin, 1.05));
  faceGradient.addColorStop(1, shade(skin, 0.94));
  ctx.fillStyle = faceGradient;
  ctx.beginPath();
  ctx.ellipse(0, headCenterY + 1.4, 12.4, 12.0, 0, 0, TAU);
  ctx.fill();

  if (!shaved && !balding) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(-9.0, headCenterY - 7.8, 5.7, 0, TAU);
    ctx.arc(-1.4, headCenterY - 10.2, 6.1, 0, TAU);
    ctx.arc(7.2, headCenterY - 8.6, 5.5, 0, TAU);
    ctx.fill();
  }
  if (!shaved) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(-12.9, headCenterY + 2.0, 3.8, 7.6, 0.16, 0, TAU);
    ctx.ellipse(12.9, headCenterY + 2.0, 3.8, 7.6, -0.16, 0, TAU);
    ctx.fill();
  }

  if (hairStyle === 5) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(-11.4, headCenterY - 6.4);
    ctx.quadraticCurveTo(-5.0, headCenterY - 16.2, 9.8, headCenterY - 8.6);
    ctx.quadraticCurveTo(4.0, headCenterY - 10.2, -1.8, headCenterY - 5.4);
    ctx.quadraticCurveTo(-6.8, headCenterY - 2.8, -11.4, headCenterY - 6.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-5.4, headCenterY - 12.4);
    ctx.quadraticCurveTo(0.4, headCenterY - 12.6, 5.2, headCenterY - 10.2);
    ctx.stroke();
  }

  if (hairStyle === 1) {
    ctx.fillStyle = scarf;
    ctx.beginPath();
    ctx.ellipse(0, headCenterY - 13.9, 4.8, 1.7, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-1.4, headCenterY - 14.2, 1.6, 0.5, 0, 0, TAU);
    ctx.fill();
  } else if (hairStyle === 2) {
    ctx.fillStyle = scarf;
    ctx.beginPath();
    ctx.arc(-12.8, headCenterY - 1.0, 2.1, 0, TAU);
    ctx.arc(12.8, headCenterY - 1.0, 2.1, 0, TAU);
    ctx.fill();
  }

  if (!bald && !balding && !mohawk) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, headCenterY - 1.2, 11.8, Math.PI * 1.12, Math.PI * 1.42);
    ctx.stroke();
  }

  if (bald) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-1.8, headCenterY - 1.4, 7.0, Math.PI * 1.12, Math.PI * 1.4);
    ctx.stroke();
    drawSparkle(ctx, 4.8, headCenterY - 7.6, 2.2, 'rgba(255, 255, 255, 0.78)');
  } else if (balding) {
    ctx.strokeStyle = hair;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    for (let index = 0; index < 3; index += 1) {
      ctx.beginPath();
      ctx.moveTo(-8.8, headCenterY - 2.8 - index * 2.0);
      ctx.quadraticCurveTo(
        0,
        headCenterY - 13.6 + index * 0.6,
        9.4,
        headCenterY - 4.6 - index * 1.5,
      );
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(2.4, headCenterY - 2.2, 5.6, Math.PI * 1.62, Math.PI * 1.9);
    ctx.stroke();
  } else if (mohawk) {
    ctx.fillStyle = hair;
    ctx.strokeStyle = shade(hair, 0.72);
    ctx.lineWidth = 0.9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.6, headCenterY - 9.0);
    ctx.quadraticCurveTo(-7.6, headCenterY - 14.2, -6.2, headCenterY - 19.4);
    ctx.quadraticCurveTo(-3.6, headCenterY - 16.4, -2.6, headCenterY - 22.2);
    ctx.quadraticCurveTo(-0.2, headCenterY - 17.8, 0.6, headCenterY - 27.4);
    ctx.quadraticCurveTo(3.0, headCenterY - 18.0, 4.6, headCenterY - 21.4);
    ctx.quadraticCurveTo(5.6, headCenterY - 15.4, 6.8, headCenterY - 16.2);
    ctx.quadraticCurveTo(6.0, headCenterY - 12.2, 4.6, headCenterY - 8.8);
    ctx.quadraticCurveTo(0, headCenterY - 7.8, -4.6, headCenterY - 9.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-1.6, headCenterY - 11.4);
    ctx.quadraticCurveTo(-2.2, headCenterY - 15.4, -2.2, headCenterY - 19.2);
    ctx.moveTo(0.6, headCenterY - 12.6);
    ctx.quadraticCurveTo(0.8, headCenterY - 18.0, 0.6, headCenterY - 24.0);
    ctx.stroke();
    ctx.fillStyle = 'rgba(70, 50, 42, 0.16)';
    ctx.beginPath();
    ctx.ellipse(-9.0, headCenterY - 6.8, 2.8, 3.4, 0.3, 0, TAU);
    ctx.ellipse(9.0, headCenterY - 6.8, 2.8, 3.4, -0.3, 0, TAU);
    ctx.fill();
  }

  if (braids) {
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = hair;
      const braidYs = [6.4, 11.6, 16.6, 21.4];
      for (let index = 0; index < braidYs.length; index += 1) {
        const x = side * (13.4 + index * 0.34);
        ctx.beginPath();
        ctx.ellipse(
          x,
          headCenterY + braidYs[index],
          3.7 - index * 0.3,
          4.3,
          side * (index % 2 === 0 ? -0.28 : 0.28),
          0,
          TAU,
        );
        ctx.fill();
      }
      ctx.fillStyle = scarf;
      ctx.beginPath();
      ctx.ellipse(side * 14.8, headCenterY + 25.2, 2.5, 1.25, side * 0.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.moveTo(side * 13.8, headCenterY + 26.0);
      ctx.quadraticCurveTo(side * 14.8, headCenterY + 30.0, side * 16.6, headCenterY + 31.4);
      ctx.quadraticCurveTo(side * 16.8, headCenterY + 28.0, side * 15.8, headCenterY + 25.6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(side * 12.8, headCenterY + 8.2);
      ctx.quadraticCurveTo(side * 12.8, headCenterY + 12.0, side * 13.6, headCenterY + 14.6);
      ctx.stroke();
    }
  }

  if (longHair) {
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.ellipse(side * 13.6, headCenterY + 8.6, 3.5, 10.6, side * 0.06, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(side * 13.2, headCenterY + 3.4);
      ctx.quadraticCurveTo(side * 13.8, headCenterY + 9.0, side * 13.4, headCenterY + 14.6);
      ctx.stroke();
    }
  }

  if (twinBuns) {
    ctx.fillStyle = scarf;
    ctx.beginPath();
    ctx.ellipse(-8.2, headCenterY - 12.8, 2.7, 1.5, 0.6, 0, TAU);
    ctx.ellipse(8.2, headCenterY - 12.8, 2.7, 1.5, -0.6, 0, TAU);
    ctx.fill();
  }

  if (pompadour) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(-10.2, headCenterY - 7.8);
    ctx.quadraticCurveTo(-12.6, headCenterY - 15.6, -8.2, headCenterY - 20.4);
    ctx.quadraticCurveTo(-5.6, headCenterY - 24.6, 1.6, headCenterY - 24.2);
    ctx.quadraticCurveTo(8.8, headCenterY - 23.8, 10.4, headCenterY - 18.0);
    ctx.quadraticCurveTo(10.6, headCenterY - 12.6, 9.2, headCenterY - 8.4);
    ctx.quadraticCurveTo(4.6, headCenterY - 13.2, -0.6, headCenterY - 12.8);
    ctx.quadraticCurveTo(-6.0, headCenterY - 12.4, -10.2, headCenterY - 7.8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-5.6, headCenterY - 16.0);
    ctx.quadraticCurveTo(-2.2, headCenterY - 20.6, 4.4, headCenterY - 20.6);
    ctx.stroke();
    ctx.strokeStyle = shade(hair, 0.8);
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(4.2, headCenterY - 13.4);
    ctx.quadraticCurveTo(8.2, headCenterY - 14.6, 9.8, headCenterY - 17.6);
    ctx.stroke();
  }

  if (ringlets) {
    for (const side of [-1, 1] as const) {
      const curlYs = [6.6, 12.2, 17.4, 21.8];
      for (let index = 0; index < curlYs.length; index += 1) {
        const x = side * (13.8 + (index % 2 === 0 ? 0.4 : -0.2));
        ctx.fillStyle = hair;
        ctx.beginPath();
        ctx.arc(x, headCenterY + curlYs[index], 3.7 - index * 0.28, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(x, headCenterY + curlYs[index], 2.2 - index * 0.16, Math.PI * 0.9, Math.PI * 1.6);
        ctx.stroke();
      }
    }
  }

  if (shaggy) {
    ctx.fillStyle = hair;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(side * 11.4, headCenterY - 3.2);
      ctx.lineTo(side * 16.8, headCenterY + 6.2);
      ctx.lineTo(side * 11.8, headCenterY + 5.0);
      ctx.lineTo(side * 14.6, headCenterY + 12.4);
      ctx.lineTo(side * 9.8, headCenterY + 7.6);
      ctx.lineTo(side * 10.8, headCenterY + 14.2);
      ctx.lineTo(side * 7.8, headCenterY + 8.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(-9.8, headCenterY - 7.8);
    ctx.quadraticCurveTo(-7.4, headCenterY - 5.0, -5.0, headCenterY - 6.6);
    ctx.quadraticCurveTo(-2.6, headCenterY - 4.6, 0, headCenterY - 6.2);
    ctx.quadraticCurveTo(2.6, headCenterY - 4.6, 5.2, headCenterY - 6.6);
    ctx.quadraticCurveTo(7.6, headCenterY - 5.0, 9.8, headCenterY - 7.8);
    ctx.quadraticCurveTo(4.8, headCenterY - 11.4, 0, headCenterY - 10.8);
    ctx.quadraticCurveTo(-4.8, headCenterY - 10.4, -9.8, headCenterY - 7.8);
    ctx.closePath();
    ctx.fill();
  }

  if (hairStyle === 3) {
    const sway = Math.sin(time * 2.2 + follower.seed * 7) * 0.12;
    ctx.save();
    ctx.translate(0, headCenterY - 13.4);
    ctx.rotate(sway);
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(-1.6, 0.6);
    ctx.quadraticCurveTo(-3.4, -6.8, 2.6, -9.0);
    ctx.quadraticCurveTo(1.2, -5.2, 3.4, 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0.6, -2.2);
    ctx.quadraticCurveTo(0.8, -5.2, 2.0, -7.0);
    ctx.stroke();
    ctx.restore();
  }

  if (rocketTail) {
    const sway = Math.sin(time * 2.2 + follower.seed * 5) * 0.1;
    ctx.save();
    ctx.translate(0, headCenterY - 12.4);
    ctx.rotate(sway);
    ctx.fillStyle = hair;
    ctx.strokeStyle = shade(hair, 0.74);
    ctx.lineWidth = 0.9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.6, 1.0);
    ctx.quadraticCurveTo(-6.6, -7.0, -3.6, -13.4);
    ctx.quadraticCurveTo(-1.8, -17.6, 2.4, -20.6);
    ctx.quadraticCurveTo(1.2, -13.0, 4.8, -5.4);
    ctx.quadraticCurveTo(5.2, -1.6, 4.2, 1.0);
    ctx.quadraticCurveTo(0, 2.2, -4.6, 1.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-1.4, -3.6);
    ctx.quadraticCurveTo(-2.4, -9.4, 0.2, -14.6);
    ctx.stroke();
    fillRounded(ctx, -5.0, -1.6, 10.0, 3.0, 1.5, scarf);
    ctx.restore();
  }

  if (bowlCut) {
    ctx.fillStyle = hair;
    ctx.strokeStyle = shade(hair, 0.78);
    ctx.lineWidth = 1.0;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-14.4, headCenterY - 6.2);
    ctx.quadraticCurveTo(-15.4, headCenterY - 16.8, 0, headCenterY - 17.4);
    ctx.quadraticCurveTo(15.4, headCenterY - 16.8, 14.4, headCenterY - 6.2);
    ctx.quadraticCurveTo(8.2, headCenterY - 3.6, 0, headCenterY - 3.2);
    ctx.quadraticCurveTo(-8.2, headCenterY - 3.6, -14.4, headCenterY - 6.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9.6, headCenterY - 10.6);
    ctx.quadraticCurveTo(-2.4, headCenterY - 14.8, 6.4, headCenterY - 11.6);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-12.0, headCenterY - 6.4);
    ctx.quadraticCurveTo(0, headCenterY - 4.4, 12.0, headCenterY - 6.4);
    ctx.stroke();
  }

  if (noodleHair) {
    const noodles: Array<[number, number, number, number]> = [
      [-12.6, -7.4, 3.6, 0.4],
      [-8.6, -12.2, 4.0, -0.3],
      [-2.6, -14.4, 4.2, 0.25],
      [3.8, -14.0, 4.2, -0.2],
      [9.6, -11.4, 3.9, 0.3],
      [13.2, -6.2, 3.5, -0.4],
      [-14.2, 1.2, 3.2, 0.2],
      [14.2, 1.2, 3.2, -0.2],
    ];
    for (const [nx, ny, nr, rot] of noodles) {
      ctx.save();
      ctx.translate(nx, headCenterY + ny);
      ctx.rotate(rot);
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.arc(0, 0, nr, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = shade(hair, 0.78);
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, nr * 0.58, Math.PI * 0.9, Math.PI * 1.6);
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = hair;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(side * 13.4, headCenterY + 4.2);
      ctx.quadraticCurveTo(side * 16.4, headCenterY + 8.6, side * 13.8, headCenterY + 11.4);
      ctx.quadraticCurveTo(side * 12.0, headCenterY + 13.0, side * 13.6, headCenterY + 15.2);
      ctx.stroke();
    }
  }

  if (queueBraid) {
    ctx.fillStyle = 'rgba(70, 50, 42, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, headCenterY - 7.0, 10.6, 5.6, 0, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(0, headCenterY - 10.8, 5.4, 2.6, 0, 0, TAU);
    ctx.fill();
    const sway = Math.sin(time * 2.4 + follower.seed * 5) * 0.9;
    const braid: Array<[number, number, number, number]> = [
      [12.2, -7.2, 3.5, -0.3],
      [13.6, -1.8, 3.3, 0.3],
      [13.2, 3.8, 3.0, -0.3],
      [14.6, 9.2, 2.8, 0.3],
      [14.2, 14.4, 2.6, -0.3],
    ];
    braid.forEach(([bx, by, br, rot], index) => {
      ctx.save();
      ctx.translate(bx + sway * (index / braid.length), headCenterY + by);
      ctx.rotate(rot);
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.ellipse(0, 0, br, br * 1.22, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(0, 0, br * 0.62, Math.PI * 0.95, Math.PI * 1.5);
      ctx.stroke();
      ctx.restore();
    });
    ctx.fillStyle = scarf;
    ctx.beginPath();
    ctx.ellipse(14.4 + sway, headCenterY + 18.2, 2.7, 1.3, 0.15, 0, TAU);
    ctx.fill();
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(13.2 + sway, headCenterY + 19.0);
    ctx.quadraticCurveTo(14.4 + sway, headCenterY + 24.0, 16.6 + sway, headCenterY + 25.6);
    ctx.quadraticCurveTo(16.6 + sway, headCenterY + 22.0, 15.6 + sway, headCenterY + 18.8);
    ctx.closePath();
    ctx.fill();
  }

  const accessorySway = Math.sin(time * 1.6 + follower.seed * 8) * 0.08;
  if (accessory === 0) {
    const sproutX = hairStyle === 1 ? 4.6 : hairStyle === 3 ? -4.2 : 1.5;
    const sproutRot = (hairStyle === 1 ? 0.22 : hairStyle === 3 ? -0.24 : 0) + accessorySway;
    ctx.save();
    ctx.translate(sproutX, headCenterY - 13.6);
    ctx.rotate(sproutRot);
    ctx.strokeStyle = '#4f8f4f';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.quadraticCurveTo(0.5, -4, 2.2, -7.2);
    ctx.stroke();
    ctx.fillStyle = leafColor;
    ctx.beginPath();
    ctx.ellipse(5.2, -8.2, 4.4, 2.7, -0.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = shade(leafColor, 0.9);
    ctx.beginPath();
    ctx.ellipse(-1.8, -6.2, 3.8, 2.3, 0.6, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(2.6, -8.2);
    ctx.lineTo(7.2, -9.2);
    ctx.stroke();
    ctx.restore();
  } else if (accessory === 1) {
    const fx = -8.6;
    const fy = headCenterY - 13.0;
    ctx.fillStyle = scarf;
    for (let index = 0; index < 5; index += 1) {
      const angle = (index / 5) * TAU + 0.3;
      ctx.beginPath();
      ctx.ellipse(
        fx + Math.cos(angle) * 2.6,
        fy + Math.sin(angle) * 2.6,
        2.1,
        1.6,
        angle,
        0,
        TAU,
      );
      ctx.fill();
    }
    ctx.fillStyle = '#ffd66b';
    ctx.beginPath();
    ctx.arc(fx, fy, 1.7, 0, TAU);
    ctx.fill();
  } else if (accessory === 2) {
    drawSparkle(ctx, 9.6, headCenterY - 11.8, 3.6, '#ffe08a');
    drawSparkle(ctx, 9.6, headCenterY - 11.8, 1.4, '#fffaf0');
  } else if (accessory === 3) {
    ctx.fillStyle = '#f28b5b';
    ctx.beginPath();
    ctx.arc(-7.4, headCenterY - 12.6, 2.8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.arc(-8.2, headCenterY - 13.4, 0.9, 0, TAU);
    ctx.fill();
    ctx.fillStyle = leafColor;
    ctx.beginPath();
    ctx.ellipse(-5.8, headCenterY - 15.2, 2.2, 1.1, -0.5, 0, TAU);
    ctx.fill();
  } else if (accessory === 4) {
    const bx = 8.6;
    const by = headCenterY - 12.2;
    ctx.fillStyle = scarf;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx - 5.4, by - 3.4, bx - 5.8, by - 0.2);
    ctx.quadraticCurveTo(bx - 5.4, by + 3.0, bx, by);
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + 5.4, by - 3.4, bx + 5.8, by - 0.2);
    ctx.quadraticCurveTo(bx + 5.4, by + 3.0, bx, by);
    ctx.fill();
    ctx.fillStyle = shade(scarf, 0.86);
    ctx.beginPath();
    ctx.arc(bx, by, 1.6, 0, TAU);
    ctx.fill();
  } else if (accessory === 6) {
    ctx.fillStyle = scarf;
    ctx.beginPath();
    ctx.arc(0, headCenterY - 9.8, 12.2, Math.PI, TAU);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = BODY_OUTLINE;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = shade(scarf, 0.86);
    ctx.beginPath();
    ctx.moveTo(1.4, headCenterY - 9.8);
    ctx.quadraticCurveTo(11.0, headCenterY - 11.4, 19.4, headCenterY - 8.4);
    ctx.quadraticCurveTo(17.4, headCenterY - 5.8, 12.0, headCenterY - 6.2);
    ctx.quadraticCurveTo(6.2, headCenterY - 6.8, 1.4, headCenterY - 9.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = shade(scarf, 1.12);
    ctx.beginPath();
    ctx.arc(0, headCenterY - 21.8, 1.8, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, headCenterY - 9.8, 9.6, Math.PI * 1.12, Math.PI * 1.4);
    ctx.stroke();
  } else if (accessory === 7) {
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-13.6, headCenterY - 9.0);
    ctx.quadraticCurveTo(0, headCenterY - 13.0, 13.6, headCenterY - 9.0);
    ctx.stroke();
    for (const gx of [-5.4, 5.4]) {
      ctx.fillStyle = '#8a5a3a';
      ctx.beginPath();
      ctx.arc(gx, headCenterY - 12.6, 4.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#bfe8ff';
      ctx.beginPath();
      ctx.arc(gx, headCenterY - 12.6, 3.3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.ellipse(gx - 1.1, headCenterY - 13.7, 1.2, 0.8, -0.4, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-1.4, headCenterY - 12.2);
    ctx.quadraticCurveTo(0, headCenterY - 13.2, 1.4, headCenterY - 12.2);
    ctx.stroke();
  } else if (accessory === 14) {
    const crownY = headCenterY - 12.2;
    ctx.fillStyle = '#ffd24a';
    ctx.strokeStyle = '#c98f1f';
    ctx.lineWidth = 1.0;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-8.6, crownY);
    ctx.lineTo(-9.8, crownY - 7.6);
    ctx.lineTo(-4.8, crownY - 4.0);
    ctx.lineTo(0, crownY - 9.4);
    ctx.lineTo(4.8, crownY - 4.0);
    ctx.lineTo(9.8, crownY - 7.6);
    ctx.lineTo(8.6, crownY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    fillRounded(ctx, -8.8, crownY - 1.2, 17.6, 3.0, 1.4, '#ffc531');
    ctx.strokeStyle = 'rgba(201, 143, 31, 0.7)';
    ctx.lineWidth = 0.8;
    roundedPath(ctx, -8.8, crownY - 1.2, 17.6, 3.0, 1.4);
    ctx.stroke();
    ctx.fillStyle = '#ee6a6a';
    ctx.beginPath();
    ctx.arc(0, crownY + 0.3, 1.25, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#5bc6e8';
    ctx.beginPath();
    ctx.arc(-5.2, crownY + 0.3, 1.0, 0, TAU);
    ctx.arc(5.2, crownY + 0.3, 1.0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff0a8';
    ctx.beginPath();
    ctx.arc(-9.8, crownY - 8.2, 1.2, 0, TAU);
    ctx.arc(0, crownY - 10.0, 1.4, 0, TAU);
    ctx.arc(9.8, crownY - 8.2, 1.2, 0, TAU);
    ctx.fill();
  } else if (accessory === 15) {
    const helmY = headCenterY - 8.8;
    ctx.fillStyle = '#f6ecd6';
    ctx.strokeStyle = '#c9b48d';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-11.6, helmY - 1.2);
    ctx.quadraticCurveTo(-19.6, helmY - 2.6, -20.4, helmY - 10.8);
    ctx.quadraticCurveTo(-15.2, helmY - 7.2, -10.8, helmY - 5.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(11.6, helmY - 1.2);
    ctx.quadraticCurveTo(19.6, helmY - 2.6, 20.4, helmY - 10.8);
    ctx.quadraticCurveTo(15.2, helmY - 7.2, 10.8, helmY - 5.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    const helmGradient = ctx.createLinearGradient(0, helmY - 10, 0, helmY + 4);
    helmGradient.addColorStop(0, '#d3d9de');
    helmGradient.addColorStop(1, '#8f9aa3');
    ctx.fillStyle = helmGradient;
    ctx.beginPath();
    ctx.arc(0, helmY, 12.4, Math.PI, TAU);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 55, 65, 0.35)';
    ctx.lineWidth = 1.0;
    ctx.stroke();
    fillRounded(ctx, -12.8, helmY - 1.4, 25.6, 3.2, 1.6, '#6f7d88');
    fillRounded(ctx, -1.2, helmY - 0.8, 2.4, 5.2, 1.0, '#6f7d88');
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, helmY, 9.0, Math.PI * 1.14, Math.PI * 1.38);
    ctx.stroke();
  } else if (accessory === 16) {
    ctx.fillStyle = scarf;
    ctx.beginPath();
    ctx.moveTo(-13.8, headCenterY - 6.0);
    ctx.quadraticCurveTo(0, headCenterY - 10.4, 13.8, headCenterY - 6.0);
    ctx.quadraticCurveTo(0, headCenterY - 7.2, -13.8, headCenterY - 6.0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 220, 120, 0.95)';
    const bandMarks: Array<[number, number]> = [
      [-9.0, -5.6],
      [-4.5, -6.6],
      [0, -6.9],
      [4.5, -6.6],
      [9.0, -5.6],
    ];
    for (const [mx, my] of bandMarks) {
      ctx.beginPath();
      ctx.moveTo(mx - 1.4, headCenterY + my - 1.1);
      ctx.lineTo(mx, headCenterY + my + 1.2);
      ctx.lineTo(mx + 1.4, headCenterY + my - 1.1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(14.2, headCenterY - 3.0, 1.5, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(14.6, headCenterY - 0.2, 1.2, 0, TAU);
    ctx.fill();
  } else if (accessory === 17) {
    const feathers: Array<[number, number, number, string]> = [
      [-7.4, -12.0, -0.7, scarf],
      [-3.0, -13.6, -0.22, '#ffd66b'],
      [1.6, -13.8, 0.26, '#8fe3d6'],
    ];
    for (const [fx, fy, angle, color] of feathers) {
      ctx.save();
      ctx.translate(fx, headCenterY + fy);
      ctx.rotate(angle);
      ctx.strokeStyle = '#8a5a3a';
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 4.0);
      ctx.lineTo(0, -13.0);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -14.6);
      ctx.quadraticCurveTo(4.4, -10.0, 3.2, -3.8);
      ctx.quadraticCurveTo(1.4, -2.2, 0, -1.8);
      ctx.quadraticCurveTo(-1.4, -2.2, -3.2, -3.8);
      ctx.quadraticCurveTo(-4.4, -10.0, 0, -14.6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(0, -12.8);
      ctx.lineTo(0, -3.0);
      ctx.stroke();
      ctx.restore();
    }
  } else if (accessory === 18) {
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = hair;
      ctx.strokeStyle = shade(hair, 0.72);
      ctx.lineWidth = 0.9;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(side * 4.6, headCenterY - 13.6);
      ctx.lineTo(side * 10.4, headCenterY - 22.4);
      ctx.lineTo(side * 13.4, headCenterY - 9.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f7a8b8';
      ctx.beginPath();
      ctx.moveTo(side * 7.4, headCenterY - 13.8);
      ctx.lineTo(side * 10.2, headCenterY - 18.8);
      ctx.lineTo(side * 11.8, headCenterY - 11.6);
      ctx.closePath();
      ctx.fill();
    }
  } else if (accessory === 19) {
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * 5.0, headCenterY - 12.0);
      ctx.rotate(side * 0.2);
      ctx.fillStyle = '#fffaf0';
      ctx.strokeStyle = 'rgba(150, 120, 110, 0.35)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(0, -9.6, 3.9, 9.8, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f7b0be';
      ctx.beginPath();
      ctx.ellipse(0, -9.2, 2.0, 7.0, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  } else if (accessory === 20) {
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = '#d9534f';
      ctx.strokeStyle = '#8f2f2c';
      ctx.lineWidth = 0.9;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(side * 6.4, headCenterY - 12.8);
      ctx.quadraticCurveTo(side * 12.6, headCenterY - 15.6, side * 14.6, headCenterY - 23.6);
      ctx.quadraticCurveTo(side * 9.4, headCenterY - 19.4, side * 4.4, headCenterY - 15.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.ellipse(side * 9.6, headCenterY - 16.6, 1.8, 0.8, side * 0.7, 0, TAU);
      ctx.fill();
    }
  } else if (accessory === 21) {
    const hatY = headCenterY - 11.2;
    ctx.fillStyle = '#3a3238';
    ctx.beginPath();
    ctx.moveTo(-12.6, hatY);
    ctx.quadraticCurveTo(-12.4, hatY - 8.6, 0, hatY - 11.2);
    ctx.quadraticCurveTo(12.4, hatY - 8.6, 12.6, hatY);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-17.8, hatY - 2.6);
    ctx.quadraticCurveTo(-12.0, hatY - 1.0, 0, hatY - 0.6);
    ctx.quadraticCurveTo(12.0, hatY - 1.0, 17.8, hatY - 2.6);
    ctx.quadraticCurveTo(17.0, hatY + 1.8, 12.6, hatY + 1.6);
    ctx.lineTo(-12.6, hatY + 1.6);
    ctx.quadraticCurveTo(-17.0, hatY + 1.8, -17.8, hatY - 2.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    fillRounded(ctx, -12.4, hatY - 3.2, 24.8, 2.6, 1.2, '#ffd24a');
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.arc(0, hatY - 6.4, 2.5, 0, TAU);
    ctx.fill();
    fillRounded(ctx, -1.5, hatY - 5.4, 3.0, 2.0, 0.6, '#fffaf0');
    ctx.fillStyle = '#3a3238';
    ctx.beginPath();
    ctx.arc(-0.9, hatY - 6.6, 0.65, 0, TAU);
    ctx.arc(0.9, hatY - 6.6, 0.65, 0, TAU);
    ctx.fill();
  } else if (accessory === 22) {
    const jesterY = headCenterY - 11.6;
    ctx.strokeStyle = 'rgba(60, 45, 40, 0.35)';
    ctx.lineWidth = 0.9;
    ctx.lineJoin = 'round';
    ctx.fillStyle = scarf;
    ctx.beginPath();
    ctx.moveTo(-3.6, jesterY - 1.2);
    ctx.quadraticCurveTo(-10.0, jesterY - 5.2, -16.0, jesterY - 3.0);
    ctx.quadraticCurveTo(-11.8, jesterY + 0.8, -8.6, jesterY + 1.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ee7c61';
    ctx.beginPath();
    ctx.moveTo(3.6, jesterY - 1.2);
    ctx.quadraticCurveTo(10.0, jesterY - 5.2, 16.0, jesterY - 3.0);
    ctx.quadraticCurveTo(11.8, jesterY + 0.8, 8.6, jesterY + 1.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd66b';
    ctx.beginPath();
    ctx.moveTo(-4.0, jesterY - 0.8);
    ctx.quadraticCurveTo(-3.0, jesterY - 8.0, 0, jesterY - 13.4);
    ctx.quadraticCurveTo(3.0, jesterY - 8.0, 4.0, jesterY - 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    fillRounded(ctx, -9.6, jesterY - 1.4, 19.2, 3.4, 1.6, '#ffd24a');
    const bells: Array<[number, number]> = [
      [-16.0, jesterY - 3.0],
      [16.0, jesterY - 3.0],
      [0, jesterY - 14.6],
    ];
    for (const [bx, by] of bells) {
      ctx.fillStyle = '#ffe27a';
      ctx.beginPath();
      ctx.arc(bx, by, 2.2, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(160, 110, 30, 0.5)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(bx - 0.7, by - 0.7, 0.7, 0, TAU);
      ctx.fill();
    }
  } else if (accessory === 23) {
    const cowboyY = headCenterY - 10.6;
    ctx.fillStyle = '#a86a3d';
    ctx.beginPath();
    ctx.ellipse(0, cowboyY, 19.0, 3.6, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(80, 45, 20, 0.35)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.ellipse(-9.0, cowboyY - 1.0, 6.0, 1.2, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#a86a3d';
    ctx.beginPath();
    ctx.ellipse(-18.2, cowboyY - 1.6, 2.6, 4.2, 0.3, 0, TAU);
    ctx.ellipse(18.2, cowboyY - 1.6, 2.6, 4.2, -0.3, 0, TAU);
    ctx.fill();
    const crown = ctx.createLinearGradient(0, cowboyY - 12, 0, cowboyY + 2);
    crown.addColorStop(0, '#c98852');
    crown.addColorStop(1, '#96602f');
    ctx.fillStyle = crown;
    ctx.beginPath();
    ctx.moveTo(-10.8, cowboyY - 0.4);
    ctx.quadraticCurveTo(-11.4, cowboyY - 9.6, -4.6, cowboyY - 11.8);
    ctx.quadraticCurveTo(0, cowboyY - 8.8, 4.6, cowboyY - 11.8);
    ctx.quadraticCurveTo(11.4, cowboyY - 9.6, 10.8, cowboyY - 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(80, 45, 20, 0.35)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    fillRounded(ctx, -10.6, cowboyY - 3.2, 21.2, 2.6, 1.2, '#6b4526');
    fillRounded(ctx, -1.4, cowboyY - 3.4, 2.8, 3.0, 0.8, '#ffd24a');
  } else if (accessory === 24) {
    const haloY = headCenterY - 27.0;
    ctx.strokeStyle = 'rgba(255, 220, 130, 0.35)';
    ctx.lineWidth = 5.0;
    ctx.beginPath();
    ctx.ellipse(0, haloY, 9.2, 2.7, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#ffd24a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, haloY, 9.2, 2.7, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(-1.6, haloY - 0.6, 5.4, 1.4, 0, Math.PI * 1.05, Math.PI * 1.8);
    ctx.stroke();
    drawSparkle(ctx, 8.6, haloY - 4.0, 2.0, 'rgba(255, 232, 150, 0.95)');
    drawSparkle(ctx, -9.2, haloY + 2.2, 1.6, 'rgba(255, 232, 150, 0.9)');
  } else if (accessory === 27) {
    ctx.save();
    ctx.translate(0, headCenterY - 11.4);
    ctx.rotate(-0.12);
    const cone = ctx.createLinearGradient(0, -20, 0, 2);
    cone.addColorStop(0, '#ffd66b');
    cone.addColorStop(1, '#f2a53a');
    ctx.fillStyle = cone;
    ctx.strokeStyle = 'rgba(150, 95, 25, 0.45)';
    ctx.lineWidth = 0.9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-8.6, 0.6);
    ctx.lineTo(0, -19.6);
    ctx.lineTo(8.6, 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-8.6, 0.6);
    ctx.lineTo(0, -19.6);
    ctx.lineTo(8.6, 0.6);
    ctx.closePath();
    ctx.clip();
    ctx.strokeStyle = '#ee7c61';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(-8.0, -2.8);
    ctx.lineTo(8.0, -7.8);
    ctx.moveTo(-5.0, -11.2);
    ctx.lineTo(4.6, -14.6);
    ctx.stroke();
    ctx.restore();
    fillRounded(ctx, -9.8, -0.6, 19.6, 3.4, 1.7, '#8fe3d6');
    ctx.fillStyle = '#fff6e0';
    ctx.strokeStyle = 'rgba(150, 110, 60, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(0, -21.0, 3.0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (accessory === 28) {
    const hornBaseY = headCenterY - 12.2;
    const hornGrad = ctx.createLinearGradient(0, hornBaseY - 16, 0, hornBaseY + 1);
    hornGrad.addColorStop(0, '#fff3c4');
    hornGrad.addColorStop(0.55, '#ffd66b');
    hornGrad.addColorStop(1, '#e8a63a');
    ctx.fillStyle = hornGrad;
    ctx.strokeStyle = 'rgba(160, 110, 30, 0.5)';
    ctx.lineWidth = 0.9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.4, hornBaseY);
    ctx.quadraticCurveTo(-1.6, hornBaseY - 8.4, 1.4, hornBaseY - 15.6);
    ctx.quadraticCurveTo(2.6, hornBaseY - 8.0, 4.8, hornBaseY);
    ctx.quadraticCurveTo(0, hornBaseY + 1.8, -4.4, hornBaseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(170, 115, 35, 0.55)';
    ctx.lineWidth = 1.0;
    ctx.lineCap = 'round';
    for (const [sx, sy, ex, ey] of [
      [-3.6, -3.4, 3.8, -5.2],
      [-2.8, -7.8, 2.8, -9.4],
      [-1.8, -11.4, 1.8, -12.6],
    ] as Array<[number, number, number, number]>) {
      ctx.beginPath();
      ctx.moveTo(sx, hornBaseY + sy);
      ctx.lineTo(ex, hornBaseY + ey);
      ctx.stroke();
    }
    drawSparkle(ctx, 7.8, hornBaseY - 9.6, 2.4, 'rgba(255, 236, 150, 0.95)');
    drawSparkle(ctx, -7.4, hornBaseY - 5.0, 1.8, 'rgba(255, 236, 150, 0.85)');
  } else if (accessory === 29) {
    const boxTop = headCenterY - 19.4;
    const boxBottom = headCenterY + 10.6;
    const lid = ctx.createLinearGradient(0, boxTop, 0, boxTop + 6.4);
    lid.addColorStop(0, '#d9a86c');
    lid.addColorStop(1, '#c08c52');
    ctx.fillStyle = lid;
    ctx.strokeStyle = 'rgba(110, 70, 30, 0.45)';
    ctx.lineWidth = 0.9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-15.8, boxTop + 6.4);
    ctx.lineTo(-13.4, boxTop);
    ctx.lineTo(13.4, boxTop);
    ctx.lineTo(15.8, boxTop + 6.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    fillRounded(ctx, -2.2, boxTop - 0.4, 4.4, 7.4, 0.8, 'rgba(244, 232, 200, 0.85)');
    ctx.fillStyle = '#b98550';
    ctx.strokeStyle = 'rgba(110, 70, 30, 0.4)';
    ctx.lineWidth = 0.9;
    roundedPath(ctx, -17.2, boxTop + 5.8, 4.6, boxBottom - boxTop - 5.8, 1.4);
    ctx.fill();
    ctx.stroke();
    roundedPath(ctx, 12.6, boxTop + 5.8, 4.6, boxBottom - boxTop - 5.8, 1.4);
    ctx.fill();
    ctx.stroke();
    fillRounded(ctx, -14.2, boxBottom - 2.6, 28.4, 3.8, 1.4, '#c9965c');
    ctx.strokeStyle = 'rgba(90, 55, 25, 0.55)';
    ctx.lineWidth = 1.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(13.8, boxTop + 12.0);
    ctx.lineTo(16.0, boxTop + 12.0);
    ctx.moveTo(13.8, boxTop + 15.2);
    ctx.lineTo(16.0, boxTop + 15.2);
    ctx.stroke();
  } else if (accessory === 30) {
    const panY = headCenterY - 12.6;
    ctx.save();
    ctx.translate(10.4, panY - 2.2);
    ctx.rotate(-0.42);
    fillRounded(ctx, 0, -2.0, 15.6, 4.0, 2.0, '#3c4047');
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    roundedPath(ctx, 0.6, -1.6, 14.4, 1.2, 0.6);
    ctx.fill();
    ctx.fillStyle = '#2a2d33';
    ctx.beginPath();
    ctx.arc(13.0, 0, 1.1, 0, TAU);
    ctx.fill();
    ctx.restore();
    const panGrad = ctx.createLinearGradient(0, panY - 6, 0, panY + 4);
    panGrad.addColorStop(0, '#6b727c');
    panGrad.addColorStop(1, '#3a3f47');
    ctx.fillStyle = panGrad;
    ctx.strokeStyle = 'rgba(25, 28, 33, 0.6)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(0, panY, 15.4, 4.2, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, panY - 2.4, 11.6, 4.8, 0, Math.PI, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(0, panY - 2.2, 8.4, 3.0, 0, Math.PI * 1.08, Math.PI * 1.45);
    ctx.stroke();
    ctx.fillStyle = '#4a4f57';
    ctx.beginPath();
    ctx.arc(0, panY - 6.2, 1.2, 0, TAU);
    ctx.fill();
  } else if (accessory === 31) {
    const rotorY = headCenterY - 24.4;
    ctx.strokeStyle = '#b98a4a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, headCenterY - 13.2);
    ctx.lineTo(0, rotorY);
    ctx.stroke();
    ctx.fillStyle = '#d9a85a';
    ctx.beginPath();
    ctx.arc(0, rotorY, 2.2, 0, TAU);
    ctx.fill();
    const spin = time * 18 + follower.seed * 6;
    const squash = 0.25 + 0.75 * Math.abs(Math.sin(spin));
    ctx.save();
    ctx.translate(0, rotorY - 1.0);
    for (const dir of [1, -1] as const) {
      ctx.save();
      ctx.scale(dir, 1);
      const blade = ctx.createLinearGradient(0, 0, 13.6, 0);
      blade.addColorStop(0, '#7fc98a');
      blade.addColorStop(1, '#4f9f62');
      ctx.fillStyle = blade;
      ctx.beginPath();
      ctx.moveTo(0, -1.2 * squash);
      ctx.quadraticCurveTo(8.2, -3.6 * squash, 13.6, -0.6 * squash);
      ctx.quadraticCurveTo(9.8, 1.4 * squash, 0, 1.2 * squash);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(0, rotorY - 1.0, 9.6, 2.2, 0, 0, TAU);
    ctx.stroke();
  }

  const facialHair = shade(hair, 0.62);

  if (accessory === 11) {
    ctx.fillStyle = facialHair;
    ctx.beginPath();
    ctx.ellipse(-10.0, headCenterY + 6.6, 3.6, 5.6, 0.22, 0, TAU);
    ctx.ellipse(10.0, headCenterY + 6.6, 3.6, 5.6, -0.22, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-7.6, headCenterY + 11.4, 4.9, 0, TAU);
    ctx.arc(7.6, headCenterY + 11.4, 4.9, 0, TAU);
    ctx.arc(-2.8, headCenterY + 13.2, 4.4, 0, TAU);
    ctx.arc(2.8, headCenterY + 13.2, 4.4, 0, TAU);
    ctx.arc(0, headCenterY + 15.6, 3.8, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-6.4, headCenterY + 12.0, 3.4, Math.PI * 0.15, Math.PI * 0.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(6.4, headCenterY + 12.0, 3.4, Math.PI * 0.4, Math.PI * 0.85);
    ctx.stroke();
  }

  const eyeY = headCenterY + 1.8;
  const mouthY = headCenterY + 8.2;
  const cheekY = headCenterY + 6.0;
  const eyeOffset = 5.2;
  const browColor = shade(hair, 0.72);
  const mouthColor = '#7c3f36';
  const sparkleEyes = faceStyle === 1;
  const smileEyes = faceStyle === 2;
  const catMouth = faceStyle === 3;
  const coolEyes = faceStyle === 4;
  const goofyTongue = faceStyle === 5;
  const crossEyed = faceStyle === 6;
  const buckTeeth = faceStyle === 7;
  const surprised = faceStyle === 8;
  const pigNose = faceStyle === 9;
  const bigGrin = faceStyle === 10;
  const cyclops = faceStyle === 11;
  const lionFace = faceStyle === 12;
  const dotEyes = faceStyle === 13;
  const skullFace = faceStyle === 14;
  const sausageLips = faceStyle === 15;
  const mismatchedEyes = faceStyle === 16;
  const drooling = faceStyle === 17;
  const snotBubble = faceStyle === 18;
  const pandaEyes = faceStyle === 19;
  const heartEyes = faceStyle === 20;
  const freckleFace = faceStyle === 21;
  const angryFace = faceStyle === 22;
  const bigNose = faceStyle === 23;
  const alienFace = faceStyle === 24;

  if (held) {
    drawGlossyEye(ctx, -eyeOffset, eyeY, 3.3, 4.3, eyeColor, sparkleEyes);
    drawGlossyEye(ctx, eyeOffset, eyeY, 3.3, 4.3, eyeColor, sparkleEyes);
    drawBrow(ctx, -eyeOffset, eyeY - 6.6, 2.7, -1.1, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.6, 2.7, 1.1, browColor);
    drawOpenMouth(ctx, 0, mouthY, 2.4, 3.1);
  } else if (basking) {
    const baskPhase = (time * 0.34 + follower.seed * 4) % 4;
    const baskVariant = Math.floor(baskPhase);
    const baskLocal = baskPhase - baskVariant;
    const baskBlink =
      baskLocal < 0.08 || (time * 0.37 + follower.seed * 7) % 6 > 5.45;
    if (baskBlink) {
      drawClosedEye(ctx, -eyeOffset, eyeY + 0.4, 3.6, 2.6, 2.1);
      drawClosedEye(ctx, eyeOffset, eyeY + 0.4, 3.6, 2.6, 2.1);
      drawSmile(ctx, 0, mouthY + 0.2, 2.8);
    } else if (baskVariant === 0) {
      // 幸福微笑
      drawClosedEye(ctx, -eyeOffset, eyeY + 0.4, 3.9, 3.2, 2.3);
      drawClosedEye(ctx, eyeOffset, eyeY + 0.4, 3.9, 3.2, 2.3);
      drawBrow(ctx, -eyeOffset, eyeY - 6.8, 2.6, 0.3, browColor);
      drawBrow(ctx, eyeOffset, eyeY - 6.8, 2.6, -0.3, browColor);
      drawSmile(ctx, 0, mouthY + 0.3, 3.0);
    } else if (baskVariant === 1) {
      // 陶醉開口：輕輕噘成小圓嘴，像在哼「嗚～」
      drawClosedEye(ctx, -eyeOffset, eyeY + 0.4, 3.9, 3.2, 2.3);
      drawClosedEye(ctx, eyeOffset, eyeY + 0.4, 3.9, 3.2, 2.3);
      drawBrow(ctx, -eyeOffset, eyeY - 6.9, 2.6, 0.45, browColor);
      drawBrow(ctx, eyeOffset, eyeY - 6.9, 2.6, -0.45, browColor);
      const humMouth = Math.sin(time * 4.4 + follower.seed * 6) * 0.35;
      drawOpenMouth(ctx, 0, mouthY + 0.7, 2.3, 2.9 + humMouth);
      ctx.strokeStyle = 'rgba(255, 214, 130, 0.75)';
      ctx.lineWidth = 1.1;
      ctx.lineCap = 'round';
      for (let ring = 0; ring < 2; ring += 1) {
        const hum = (time * 1.5 + follower.seed * 3 + ring * 0.5) % 1;
        ctx.globalAlpha = (1 - hum) * 0.7;
        ctx.beginPath();
        ctx.arc(0, mouthY + 0.7, 4.2 + hum * 4.6, -0.6, 0.9);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      drawMusicNote(
        ctx,
        7.6,
        mouthY - 1.4 + Math.sin(time * 2 + follower.seed * 5) * 0.8,
        2.2,
        '#f0a62e',
        0.1,
      );
    } else if (baskVariant === 2) {
      // 貓咪滿足
      drawClosedEye(ctx, -eyeOffset, eyeY + 0.4, 3.9, 3.2, 2.3);
      drawClosedEye(ctx, eyeOffset, eyeY + 0.4, 3.9, 3.2, 2.3);
      drawBrow(ctx, -eyeOffset, eyeY - 6.8, 2.6, 0.25, browColor);
      drawBrow(ctx, eyeOffset, eyeY - 6.8, 2.6, -0.25, browColor);
      ctx.strokeStyle = mouthColor;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-1.8, mouthY - 0.4, 2.0, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(1.8, mouthY - 0.4, 2.0, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(230, 110, 95, 0.55)';
      ctx.lineWidth = 1.1;
      for (const side of [-1, 1] as const) {
        for (let index = -1; index <= 1; index += 1) {
          const bx = side * 9.4 + index * 1.7;
          ctx.beginPath();
          ctx.moveTo(bx - 0.6, cheekY + 1.2);
          ctx.lineTo(bx + 0.5, cheekY - 0.6);
          ctx.stroke();
        }
      }
    } else {
      // 舒服吐舌
      drawClosedEye(ctx, -eyeOffset, eyeY + 0.4, 3.9, 3.2, 2.3);
      drawClosedEye(ctx, eyeOffset, eyeY + 0.4, 3.9, 3.2, 2.3);
      drawBrow(ctx, -eyeOffset, eyeY - 6.8, 2.6, 0.35, browColor);
      drawBrow(ctx, eyeOffset, eyeY - 6.8, 2.6, -0.35, browColor);
      drawSmile(ctx, 0, mouthY + 0.2, 2.9);
      ctx.fillStyle = '#f28b96';
      ctx.strokeStyle = '#b8575f';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(0.6, mouthY + 1.6, 2.0, 2.4, 0.05, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    // warm nose/cheek glints
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.beginPath();
    ctx.ellipse(-10.4, cheekY - 1.0, 1.4, 0.55, -0.4, 0, TAU);
    ctx.ellipse(10.4, cheekY - 1.0, 1.4, 0.55, 0.4, 0, TAU);
    ctx.fill();
  } else if (cozy) {
    const cozyPhase = (time * 0.3 + follower.seed * 5) % 3;
    const cozyVariant = Math.floor(cozyPhase);
    const cozyLocal = cozyPhase - cozyVariant;
    if (cozyLocal < 0.09) {
      drawClosedEye(ctx, -eyeOffset, eyeY + 0.4, 3.7, 2.8, 2.2);
      drawClosedEye(ctx, eyeOffset, eyeY + 0.4, 3.7, 2.8, 2.2);
      drawSmile(ctx, 0, mouthY + 0.2, 2.8);
    } else if (cozyVariant === 0) {
      // 閉眼暖笑
      drawClosedEye(ctx, -eyeOffset, eyeY + 0.4, 3.9, 3.2, 2.3);
      drawClosedEye(ctx, eyeOffset, eyeY + 0.4, 3.9, 3.2, 2.3);
      drawBrow(ctx, -eyeOffset, eyeY - 6.8, 2.6, 0.3, browColor);
      drawBrow(ctx, eyeOffset, eyeY - 6.8, 2.6, -0.3, browColor);
      drawSmile(ctx, 0, mouthY + 0.3, 3.0);
    } else if (cozyVariant === 1) {
      // 火光照眼
      drawGlossyEye(ctx, -eyeOffset, eyeY, 3.4, 4.3, eyeColor, sparkleEyes);
      drawGlossyEye(ctx, eyeOffset, eyeY, 3.4, 4.3, eyeColor, sparkleEyes);
      drawSparkle(ctx, -eyeOffset - 1.0, eyeY - 1.7, 1.6, 'rgba(255, 190, 90, 0.95)');
      drawSparkle(ctx, eyeOffset - 1.0, eyeY - 1.7, 1.6, 'rgba(255, 190, 90, 0.95)');
      drawBrow(ctx, -eyeOffset, eyeY - 6.9, 2.6, -0.4, browColor);
      drawBrow(ctx, eyeOffset, eyeY - 6.9, 2.6, 0.4, browColor);
      drawOpenMouth(ctx, 0, mouthY + 0.5, 2.9, 2.7);
    } else {
      // 陶醉貓咪嘴
      drawClosedEye(ctx, -eyeOffset, eyeY + 0.4, 3.9, 3.2, 2.3);
      drawClosedEye(ctx, eyeOffset, eyeY + 0.4, 3.9, 3.2, 2.3);
      drawBrow(ctx, -eyeOffset, eyeY - 6.8, 2.6, 0.25, browColor);
      drawBrow(ctx, eyeOffset, eyeY - 6.8, 2.6, -0.25, browColor);
      ctx.strokeStyle = mouthColor;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-1.8, mouthY - 0.4, 2.0, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(1.8, mouthY - 0.4, 2.0, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.fillStyle = '#f28b96';
      ctx.strokeStyle = '#b8575f';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(0, mouthY + 1.3, 1.7, 2.0, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 236, 190, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-10.2, cheekY - 1.0, 1.4, 0.55, -0.4, 0, TAU);
    ctx.ellipse(10.2, cheekY - 1.0, 1.4, 0.55, 0.4, 0, TAU);
    ctx.fill();
  } else if (playing) {
    const playPhase = (time * 0.55 + follower.seed * 4) % 2;
    if (playPhase < 1) {
      drawGlossyEye(ctx, -eyeOffset, eyeY, 3.2, 4.1, eyeColor, sparkleEyes);
      drawGlossyEye(ctx, eyeOffset, eyeY, 3.2, 4.1, eyeColor, sparkleEyes);
      drawBrow(ctx, -eyeOffset, eyeY - 6.9, 2.6, -0.5, browColor);
      drawBrow(ctx, eyeOffset, eyeY - 6.9, 2.6, 0.5, browColor);
      drawOpenMouth(ctx, 0, mouthY + 0.3, 3.0, 3.1);
    } else {
      drawClosedEye(ctx, -eyeOffset, eyeY + 0.2, 3.9, 3.2, 2.3);
      drawClosedEye(ctx, eyeOffset, eyeY + 0.2, 3.9, 3.2, 2.3);
      drawBrow(ctx, -eyeOffset, eyeY - 6.9, 2.6, -0.35, browColor);
      drawBrow(ctx, eyeOffset, eyeY - 6.9, 2.6, 0.35, browColor);
      drawOpenMouth(ctx, 0, mouthY + 0.4, 2.8, 2.9);
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.ellipse(-10.4, cheekY - 1.0, 1.4, 0.55, -0.4, 0, TAU);
    ctx.ellipse(10.4, cheekY - 1.0, 1.4, 0.55, 0.4, 0, TAU);
    ctx.fill();
  } else if (blinking || (state === FollowerState.Worship && follower.arrived)) {
    drawClosedEye(ctx, -eyeOffset, eyeY + 0.4, 3.2, 2.2);
    drawClosedEye(ctx, eyeOffset, eyeY + 0.4, 3.2, 2.2);
    drawSmile(ctx, 0, mouthY, 2.5);
  } else if (state === FollowerState.Rest && follower.arrived) {
    drawClosedEye(ctx, -eyeOffset, eyeY + 0.5, 3.2, 1.9);
    drawClosedEye(ctx, eyeOffset, eyeY + 0.5, 3.2, 1.9);
    ctx.fillStyle = mouthColor;
    ctx.beginPath();
    ctx.ellipse(0, mouthY, 1.5, 1.9, 0, 0, TAU);
    ctx.fill();
  } else if (state === FollowerState.Flee) {
    drawGlossyEye(ctx, -eyeOffset, eyeY, 3.2, 4.0, eyeColor, sparkleEyes);
    drawGlossyEye(ctx, eyeOffset, eyeY, 3.2, 4.0, eyeColor, sparkleEyes);
    drawBrow(ctx, -eyeOffset, eyeY - 6.4, 2.8, 1.3, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.4, 2.8, -1.3, browColor);
    drawOpenMouth(ctx, 0, mouthY, 2.3, 3.0);
  } else if (state === FollowerState.Cheer) {
    drawGlossyEye(ctx, -eyeOffset, eyeY, 3.1, 4.0, eyeColor, sparkleEyes);
    drawGlossyEye(ctx, eyeOffset, eyeY, 3.1, 4.0, eyeColor, sparkleEyes);
    drawBrow(ctx, -eyeOffset, eyeY - 6.7, 2.6, -0.5, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.7, 2.6, 0.5, browColor);
    drawOpenMouth(ctx, 0, mouthY + 0.2, 3.0, 3.1);
  } else if (state === FollowerState.Work && follower.arrived) {
    drawGlossyEye(ctx, -eyeOffset, eyeY, 2.9, 3.6, eyeColor, sparkleEyes);
    drawGlossyEye(ctx, eyeOffset, eyeY, 2.9, 3.6, eyeColor, sparkleEyes);
    drawBrow(ctx, -eyeOffset, eyeY - 6.2, 2.6, 0.9, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.2, 2.6, -0.9, browColor);
    ctx.strokeStyle = mouthColor;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, mouthY);
    ctx.quadraticCurveTo(0, mouthY + 1.2, 2, mouthY);
    ctx.stroke();
    drawDropShape(
      ctx,
      10.5,
      eyeY - 5.4 + Math.sin(time * 4 + follower.seed * 5) * 1.2,
      2.6,
      'rgba(120, 200, 245, 0.85)',
    );
  } else if (smileEyes) {
    drawClosedEye(ctx, -eyeOffset, eyeY + 0.2, 3.9, 3.1, 2.3);
    drawClosedEye(ctx, eyeOffset, eyeY + 0.2, 3.9, 3.1, 2.3);
    drawBrow(ctx, -eyeOffset, eyeY - 6.8, 2.6, 0.3, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.8, 2.6, -0.3, browColor);
    drawOpenMouth(ctx, 0, mouthY, 2.5, 2.2);
  } else if (coolEyes) {
    drawGlossyEye(ctx, -eyeOffset, eyeY + 0.3, 2.9, 3.3, eyeColor);
    drawGlossyEye(ctx, eyeOffset, eyeY + 0.3, 2.9, 3.3, eyeColor);
    drawBrow(ctx, -eyeOffset, eyeY - 5.8, 2.8, -0.9, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 5.8, 2.8, 0.9, browColor);
    ctx.strokeStyle = mouthColor;
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.2, mouthY);
    ctx.quadraticCurveTo(0.4, mouthY + 1.5, 2.8, mouthY - 0.5);
    ctx.stroke();
  } else if (goofyTongue) {
    drawGlossyEye(ctx, -eyeOffset, eyeY, 3.1, 4.1, eyeColor, sparkleEyes);
    drawClosedEye(ctx, eyeOffset, eyeY + 0.2, 3.6, 2.8, 2.2);
    drawBrow(ctx, -eyeOffset, eyeY - 6.6, 2.5, 0.25, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 7.8, 2.6, 0.5, browColor);
    drawSmile(ctx, 0, mouthY, 3.1);
    ctx.fillStyle = '#f28b96';
    ctx.strokeStyle = '#b8575f';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(1.4, mouthY + 1.6, 2.3, 2.9, 0.08, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150, 60, 70, 0.6)';
    ctx.lineWidth = 0.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(1.4, mouthY + 0.6);
    ctx.lineTo(1.4, mouthY + 2.4);
    ctx.stroke();
  } else if (crossEyed) {
    drawGlossyEye(ctx, -2.5, eyeY + 0.3, 3.4, 4.1, eyeColor);
    drawGlossyEye(ctx, 2.5, eyeY - 0.1, 3.0, 3.7, eyeColor);
    drawBrow(ctx, -3.4, eyeY - 6.4, 2.4, 0.9, browColor);
    drawBrow(ctx, 3.4, eyeY - 6.6, 2.4, -0.7, browColor);
    ctx.strokeStyle = mouthColor;
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.8, mouthY);
    ctx.quadraticCurveTo(-1.2, mouthY + 1.6, 0.2, mouthY);
    ctx.quadraticCurveTo(1.5, mouthY - 1.4, 3.0, mouthY + 0.1);
    ctx.stroke();
  } else if (buckTeeth) {
    drawGlossyEye(ctx, -eyeOffset, eyeY, 3.1, 4.1, eyeColor, sparkleEyes);
    drawGlossyEye(ctx, eyeOffset, eyeY, 3.1, 4.1, eyeColor, sparkleEyes);
    drawBrow(ctx, -eyeOffset, eyeY - 7.3, 2.6, -0.5, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 7.3, 2.6, 0.5, browColor);
    ctx.strokeStyle = mouthColor;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, mouthY - 1.6, 4.0, 0.18, Math.PI - 0.18);
    ctx.stroke();
    ctx.fillStyle = '#fffdf4';
    ctx.strokeStyle = 'rgba(124, 63, 54, 0.55)';
    ctx.lineWidth = 0.9;
    roundedPath(ctx, -2.7, mouthY - 0.2, 2.5, 4.2, 0.8);
    ctx.fill();
    ctx.stroke();
    roundedPath(ctx, 0.2, mouthY - 0.2, 2.5, 4.2, 0.8);
    ctx.fill();
    ctx.stroke();
  } else if (surprised) {
    drawWideEye(ctx, -eyeOffset, eyeY, 4.3);
    drawWideEye(ctx, eyeOffset, eyeY, 4.3);
    drawBrow(ctx, -eyeOffset, eyeY - 8.4, 2.5, -0.7, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 8.4, 2.5, 0.7, browColor);
    ctx.fillStyle = '#7c3f36';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 0.6, 2.3, 2.9, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f28b8b';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 1.6, 1.3, 1.1, 0, 0, TAU);
    ctx.fill();
  } else if (pigNose) {
    drawGlossyEye(ctx, -eyeOffset, eyeY - 0.4, 3.0, 3.9, eyeColor, sparkleEyes);
    drawGlossyEye(ctx, eyeOffset, eyeY - 0.4, 3.0, 3.9, eyeColor, sparkleEyes);
    drawBrow(ctx, -eyeOffset, eyeY - 6.8, 2.5, 0.3, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.8, 2.5, -0.3, browColor);
    const snoutY = eyeY + 4.6;
    const snout = ctx.createLinearGradient(0, snoutY - 3.4, 0, snoutY + 3.4);
    snout.addColorStop(0, '#f9b9b9');
    snout.addColorStop(1, '#e98d96');
    ctx.fillStyle = snout;
    ctx.strokeStyle = '#c26f78';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(0, snoutY, 4.7, 3.5, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8f4c56';
    ctx.beginPath();
    ctx.ellipse(-1.8, snoutY + 0.1, 0.95, 1.35, 0.1, 0, TAU);
    ctx.ellipse(1.8, snoutY + 0.1, 0.95, 1.35, -0.1, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-2.4, snoutY - 1.9, 1.2, 0.55, -0.3, 0, TAU);
    ctx.fill();
    drawSmile(ctx, 0, mouthY + 3.4, 2.5);
  } else if (bigGrin) {
    drawWideEye(ctx, -eyeOffset, eyeY - 1.2, 4.2);
    drawWideEye(ctx, eyeOffset, eyeY - 1.2, 4.2);
    drawBrow(ctx, -eyeOffset, eyeY - 7.6, 2.6, -0.4, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 7.6, 2.6, 0.4, browColor);
    const grinGradient = ctx.createLinearGradient(0, mouthY - 4, 0, mouthY + 5);
    grinGradient.addColorStop(0, '#5a2b28');
    grinGradient.addColorStop(1, '#7c3f36');
    ctx.fillStyle = grinGradient;
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 0.4, 7.6, 4.5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fffdf4';
    roundedPath(ctx, -6.2, mouthY - 2.9, 12.4, 2.3, 0.8);
    ctx.fill();
    roundedPath(ctx, -5.4, mouthY + 1.9, 10.8, 2.0, 0.8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90, 45, 40, 0.5)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (const tx of [-3.1, 0, 3.1]) {
      ctx.moveTo(tx, mouthY - 2.8);
      ctx.lineTo(tx, mouthY - 0.7);
    }
    for (const tx of [-2.7, 0, 2.7]) {
      ctx.moveTo(tx, mouthY + 1.9);
      ctx.lineTo(tx, mouthY + 3.8);
    }
    ctx.stroke();
  } else if (cyclops) {
    ctx.strokeStyle = browColor;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8.0, eyeY - 7.0);
    ctx.quadraticCurveTo(0, eyeY - 9.8, 8.0, eyeY - 7.0);
    ctx.stroke();
    drawWideEye(ctx, 0, eyeY - 0.6, 5.8);
    ctx.fillStyle = mouthColor;
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 0.6, 3.6, 2.6, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f28b8b';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 1.6, 2.0, 1.2, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fffdf4';
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(side * 2.8, mouthY - 1.0);
      ctx.lineTo(side * 3.6, mouthY + 1.4);
      ctx.lineTo(side * 1.8, mouthY + 0.6);
      ctx.closePath();
      ctx.fill();
    }
  } else if (lionFace) {
    drawGlossyEye(ctx, -4.9, eyeY - 2.6, 2.7, 3.5, eyeColor);
    drawGlossyEye(ctx, 4.9, eyeY - 2.6, 2.7, 3.5, eyeColor);
    drawBrow(ctx, -5.0, eyeY - 7.2, 2.8, -0.7, browColor);
    drawBrow(ctx, 5.0, eyeY - 7.2, 2.8, 0.7, browColor);
    const muzzle = ctx.createLinearGradient(0, mouthY - 5.6, 0, mouthY + 4.4);
    muzzle.addColorStop(0, '#f8d6a2');
    muzzle.addColorStop(1, '#e7b478');
    ctx.fillStyle = muzzle;
    ctx.strokeStyle = 'rgba(120, 75, 40, 0.35)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(0, mouthY - 0.6, 7.0, 5.0, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 250, 235, 0.92)';
    ctx.beginPath();
    ctx.ellipse(-2.9, mouthY + 0.6, 3.2, 2.6, 0, 0, TAU);
    ctx.ellipse(2.9, mouthY + 0.6, 3.2, 2.6, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#5a3728';
    ctx.beginPath();
    ctx.moveTo(0, mouthY - 2.9);
    ctx.quadraticCurveTo(2.8, mouthY - 3.2, 2.2, mouthY - 1.2);
    ctx.quadraticCurveTo(0.8, mouthY + 0.4, 0, mouthY + 0.4);
    ctx.quadraticCurveTo(-0.8, mouthY + 0.4, -2.2, mouthY - 1.2);
    ctx.quadraticCurveTo(-2.8, mouthY - 3.2, 0, mouthY - 2.9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.beginPath();
    ctx.ellipse(-0.8, mouthY - 2.2, 0.7, 0.4, -0.3, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#5a3728';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, mouthY + 0.3);
    ctx.lineTo(0, mouthY + 1.6);
    ctx.quadraticCurveTo(-1.8, mouthY + 3.0, -3.4, mouthY + 1.8);
    ctx.moveTo(0, mouthY + 1.6);
    ctx.quadraticCurveTo(1.8, mouthY + 3.0, 3.4, mouthY + 1.8);
    ctx.stroke();
    ctx.fillStyle = 'rgba(90, 55, 40, 0.55)';
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.arc(side * 3.2, mouthY - 0.4, 0.45, 0, TAU);
      ctx.arc(side * 4.4, mouthY + 0.2, 0.45, 0, TAU);
      ctx.arc(side * 3.4, mouthY + 0.8, 0.45, 0, TAU);
      ctx.fill();
    }
  } else if (dotEyes) {
    ctx.fillStyle = '#3a2c28';
    ctx.beginPath();
    ctx.arc(-4.6, eyeY, 1.55, 0, TAU);
    ctx.arc(4.6, eyeY, 1.55, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(-5.1, eyeY - 0.5, 0.5, 0, TAU);
    ctx.arc(4.1, eyeY - 0.5, 0.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = mouthColor;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-1.8, mouthY + 0.4);
    ctx.lineTo(1.8, mouthY + 0.4);
    ctx.stroke();
  } else if (skullFace) {
    ctx.fillStyle = 'rgba(250, 244, 232, 0.62)';
    ctx.beginPath();
    ctx.ellipse(0, headCenterY + 1.4, 12.4, 12.0, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#332f33';
    ctx.beginPath();
    ctx.arc(-4.9, eyeY - 0.4, 4.5, 0, TAU);
    ctx.arc(4.9, eyeY - 0.4, 4.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff1b8';
    ctx.beginPath();
    ctx.arc(-4.4, eyeY + 0.2, 1.5, 0, TAU);
    ctx.arc(5.4, eyeY + 0.2, 1.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#332f33';
    ctx.beginPath();
    ctx.moveTo(0, eyeY + 2.8);
    ctx.lineTo(1.7, eyeY + 5.4);
    ctx.lineTo(-1.7, eyeY + 5.4);
    ctx.closePath();
    ctx.fill();
    roundedPath(ctx, -5.4, mouthY - 0.4, 10.8, 3.8, 1.6);
    ctx.fill();
    ctx.strokeStyle = '#fbf6ea';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const tx of [-3.6, -1.2, 1.2, 3.6]) {
      ctx.moveTo(tx, mouthY - 0.1);
      ctx.lineTo(tx, mouthY + 2.9);
    }
    ctx.stroke();
  } else if (sausageLips) {
    drawGlossyEye(ctx, -eyeOffset, eyeY - 0.8, 2.5, 3.3, eyeColor);
    drawGlossyEye(ctx, eyeOffset, eyeY - 0.8, 2.5, 3.3, eyeColor);
    drawBrow(ctx, -eyeOffset, eyeY - 6.6, 2.3, 0.5, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.6, 2.3, -0.5, browColor);
    const lipY = mouthY - 0.4;
    ctx.fillStyle = '#d96b62';
    ctx.strokeStyle = '#a84a44';
    ctx.lineWidth = 0.9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-5.6, lipY);
    ctx.quadraticCurveTo(-2.8, lipY - 3.4, 0, lipY - 1.4);
    ctx.quadraticCurveTo(2.8, lipY - 3.4, 5.6, lipY);
    ctx.quadraticCurveTo(3.0, lipY + 1.2, 0, lipY + 1.0);
    ctx.quadraticCurveTo(-3.0, lipY + 1.2, -5.6, lipY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, lipY + 2.4, 4.8, 2.7, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.ellipse(-1.6, lipY + 1.7, 1.7, 0.6, -0.2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 45, 40, 0.6)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-4.6, lipY + 0.2);
    ctx.quadraticCurveTo(0, lipY + 1.4, 4.6, lipY + 0.2);
    ctx.stroke();
  } else if (mismatchedEyes) {
    drawGlossyEye(ctx, -5.4, eyeY - 0.6, 4.2, 5.0, eyeColor, sparkleEyes);
    drawGlossyEye(ctx, 5.8, eyeY + 1.8, 1.8, 2.2, eyeColor);
    drawBrow(ctx, -5.4, eyeY - 7.4, 2.6, -0.8, browColor);
    drawBrow(ctx, 5.8, eyeY - 2.2, 1.9, 0.4, browColor);
    ctx.strokeStyle = mouthColor;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3.2, mouthY + 0.6);
    ctx.quadraticCurveTo(-1.2, mouthY - 1.2, 0.6, mouthY + 0.4);
    ctx.quadraticCurveTo(1.8, mouthY + 1.4, 3.4, mouthY - 0.2);
    ctx.stroke();
    ctx.fillStyle = '#fffdf4';
    ctx.beginPath();
    ctx.moveTo(1.0, mouthY + 0.4);
    ctx.lineTo(2.2, mouthY + 2.2);
    ctx.lineTo(2.8, mouthY + 0.4);
    ctx.closePath();
    ctx.fill();
  } else if (drooling) {
    ctx.fillStyle = '#3a2c28';
    ctx.beginPath();
    ctx.arc(-4.8, eyeY - 0.6, 2.0, 0, TAU);
    ctx.arc(4.8, eyeY - 0.6, 2.0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(-5.4, eyeY - 1.2, 0.65, 0, TAU);
    ctx.arc(4.2, eyeY - 1.2, 0.65, 0, TAU);
    ctx.fill();
    drawBrow(ctx, -eyeOffset, eyeY - 6.2, 2.4, 0.2, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.2, 2.4, -0.2, browColor);
    ctx.fillStyle = '#7c3f36';
    ctx.beginPath();
    ctx.ellipse(0.6, mouthY + 0.4, 2.0, 2.4, 0.1, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f28b8b';
    ctx.beginPath();
    ctx.ellipse(0.8, mouthY + 1.4, 1.1, 0.9, 0, 0, TAU);
    ctx.fill();
    const drool = 0.5 + 0.5 * Math.sin(time * 2.4 + follower.seed * 6);
    ctx.strokeStyle = 'rgba(150, 215, 250, 0.9)';
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2.4, mouthY + 1.6);
    ctx.quadraticCurveTo(3.6, mouthY + 3.2, 3.4, mouthY + 4.2 + drool * 1.4);
    ctx.stroke();
    drawDropShape(ctx, 3.4, mouthY + 5.6 + drool * 1.8, 1.7, 'rgba(150, 215, 250, 0.92)');
  } else if (snotBubble) {
    drawClosedEye(ctx, -eyeOffset, eyeY + 0.2, 3.3, 1.6, 2.0);
    drawClosedEye(ctx, eyeOffset, eyeY + 0.2, 3.3, 1.6, 2.0);
    drawBrow(ctx, -eyeOffset, eyeY - 5.8, 2.4, 0.3, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 5.8, 2.4, -0.3, browColor);
    ctx.fillStyle = mouthColor;
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 0.6, 1.6, 1.8, 0, 0, TAU);
    ctx.fill();
    const puff = 0.5 + 0.5 * Math.sin(time * 2.2 + follower.seed * 5);
    const bubbleR = 2.6 + puff * 1.8;
    const bubbleX = 3.6;
    const bubbleY = eyeY + 3.4;
    const bubble = ctx.createRadialGradient(
      bubbleX - bubbleR * 0.3,
      bubbleY - bubbleR * 0.35,
      0.4,
      bubbleX,
      bubbleY,
      bubbleR,
    );
    bubble.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    bubble.addColorStop(0.55, 'rgba(186, 232, 255, 0.55)');
    bubble.addColorStop(1, 'rgba(120, 196, 240, 0.5)');
    ctx.fillStyle = bubble;
    ctx.strokeStyle = 'rgba(110, 180, 230, 0.85)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(bubbleX, bubbleY, bubbleR, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(bubbleX, bubbleY, bubbleR * 0.62, Math.PI * 1.1, Math.PI * 1.5);
    ctx.stroke();
    ctx.fillStyle = '#e8a08a';
    ctx.beginPath();
    ctx.ellipse(1.6, eyeY + 2.0, 0.9, 0.7, 0, 0, TAU);
    ctx.fill();
  } else if (pandaEyes) {
    ctx.fillStyle = 'rgba(86, 72, 118, 0.42)';
    ctx.beginPath();
    ctx.ellipse(-eyeOffset, eyeY + 1.0, 5.6, 6.2, 0.1, 0, TAU);
    ctx.ellipse(eyeOffset, eyeY + 1.0, 5.6, 6.2, -0.1, 0, TAU);
    ctx.fill();
    drawGlossyEye(ctx, -eyeOffset, eyeY + 0.4, 2.5, 3.0, eyeColor);
    drawGlossyEye(ctx, eyeOffset, eyeY + 0.4, 2.5, 3.0, eyeColor);
    drawBrow(ctx, -eyeOffset, eyeY - 6.2, 2.6, 0.8, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.2, 2.6, -0.8, browColor);
    ctx.strokeStyle = 'rgba(80, 60, 95, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-eyeOffset, eyeY + 3.4, 3.0, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(eyeOffset, eyeY + 3.4, 3.0, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.fillStyle = mouthColor;
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 1.2, 1.9, 2.3, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f28b8b';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 2.0, 1.0, 0.9, 0, 0, TAU);
    ctx.fill();
  } else if (heartEyes) {
    const beat = 1 + Math.sin(time * 5 + follower.seed * 6) * 0.07;
    drawHeartShape(ctx, -eyeOffset, eyeY - 0.2, 5.4 * beat, '#f0567c');
    drawHeartShape(ctx, eyeOffset, eyeY - 0.2, 5.4 * beat, '#f0567c');
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.beginPath();
    ctx.arc(-eyeOffset - 1.4, eyeY - 1.8, 0.75, 0, TAU);
    ctx.arc(eyeOffset - 1.4, eyeY - 1.8, 0.75, 0, TAU);
    ctx.fill();
    drawBrow(ctx, -eyeOffset, eyeY - 7.2, 2.6, -0.35, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 7.2, 2.6, 0.35, browColor);
    drawOpenMouth(ctx, 0, mouthY + 0.4, 3.0, 2.8);
    drawSparkle(ctx, 9.6, eyeY - 6.6, 1.8, 'rgba(255, 160, 180, 0.9)');
  } else if (freckleFace) {
    drawGlossyEye(ctx, -eyeOffset, eyeY - 0.2, 3.0, 3.8, eyeColor, sparkleEyes);
    drawGlossyEye(ctx, eyeOffset, eyeY - 0.2, 3.0, 3.8, eyeColor, sparkleEyes);
    drawBrow(ctx, -eyeOffset, eyeY - 6.6, 2.5, -0.2, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.6, 2.5, 0.2, browColor);
    ctx.fillStyle = 'rgba(176, 106, 62, 0.62)';
    const freckles: Array<[number, number, number]> = [
      [-8.6, 0.6, 0.65],
      [-7.2, 1.8, 0.55],
      [-9.4, 2.2, 0.5],
      [-3.4, 1.6, 0.55],
      [-1.8, 2.6, 0.5],
      [8.6, 0.6, 0.65],
      [7.2, 1.8, 0.55],
      [9.4, 2.2, 0.5],
      [3.4, 1.6, 0.55],
      [1.8, 2.6, 0.5],
    ];
    for (const [fx, fy, fr] of freckles) {
      ctx.beginPath();
      ctx.arc(fx, eyeY + fy, fr, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = mouthColor;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, mouthY - 2.2, 4.4, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.fillStyle = '#fffdf4';
    ctx.strokeStyle = 'rgba(124, 63, 54, 0.6)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-1.8, mouthY - 0.6);
    ctx.lineTo(0.2, mouthY - 0.6);
    ctx.lineTo(0.2, mouthY + 2.8);
    ctx.lineTo(-1.4, mouthY + 2.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(1.2, mouthY - 0.6);
    ctx.lineTo(3.2, mouthY - 0.6);
    ctx.lineTo(3.0, mouthY + 1.8);
    ctx.lineTo(1.4, mouthY + 2.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (angryFace) {
    ctx.strokeStyle = browColor;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8.4, eyeY - 7.2);
    ctx.lineTo(-2.6, eyeY - 4.4);
    ctx.moveTo(8.4, eyeY - 7.2);
    ctx.lineTo(2.6, eyeY - 4.4);
    ctx.stroke();
    drawGlossyEye(ctx, -eyeOffset, eyeY, 2.7, 3.2, eyeColor);
    drawGlossyEye(ctx, eyeOffset, eyeY, 2.7, 3.2, eyeColor);
    ctx.fillStyle = 'rgba(238, 108, 92, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-8.8, cheekY + 0.4, 3.8, 3.0, 0, 0, TAU);
    ctx.ellipse(8.8, cheekY + 0.4, 3.8, 3.0, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = mouthColor;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.6, mouthY + 1.0);
    ctx.quadraticCurveTo(0, mouthY - 0.8, 2.6, mouthY + 1.0);
    ctx.stroke();
    const pulse = 0.9 + 0.1 * Math.sin(time * 7 + follower.seed * 4);
    ctx.strokeStyle = '#e8554a';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.save();
    ctx.translate(8.6, headCenterY - 9.2);
    ctx.scale(pulse, pulse);
    for (let index = 0; index < 4; index += 1) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.arc(-2.2, -2.2, 2.4, 0.1, Math.PI * 0.42);
      ctx.stroke();
    }
    ctx.restore();
  } else if (bigNose) {
    drawGlossyEye(ctx, -6.0, eyeY - 1.6, 2.3, 2.9, eyeColor);
    drawGlossyEye(ctx, 6.0, eyeY - 1.6, 2.3, 2.9, eyeColor);
    drawBrow(ctx, -6.0, eyeY - 6.8, 2.4, -0.2, browColor);
    drawBrow(ctx, 6.0, eyeY - 6.8, 2.4, 0.2, browColor);
    const noseY = eyeY + 4.6;
    const noseGrad = ctx.createRadialGradient(-1.2, noseY - 1.6, 0.6, 0, noseY, 5.2);
    noseGrad.addColorStop(0, shade(skin, 1.08));
    noseGrad.addColorStop(0.7, shade(skin, 0.95));
    noseGrad.addColorStop(1, shade(skin, 0.82));
    ctx.fillStyle = noseGrad;
    ctx.strokeStyle = shade(skin, 0.68);
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(0, noseY, 4.8, 4.1, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(110, 70, 50, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-1.8, noseY + 1.4, 0.85, 0.6, 0.1, 0, TAU);
    ctx.ellipse(1.8, noseY + 1.4, 0.85, 0.6, -0.1, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.beginPath();
    ctx.ellipse(-1.4, noseY - 1.8, 1.5, 0.8, -0.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = mouthColor;
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.2, mouthY + 3.2);
    ctx.quadraticCurveTo(0, mouthY + 4.2, 2.2, mouthY + 3.2);
    ctx.stroke();
  } else if (alienFace) {
    ctx.fillStyle = 'rgba(150, 232, 178, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, headCenterY + 1.4, 12.4, 12.0, 0, 0, TAU);
    ctx.fill();
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * 5.6, eyeY - 0.4);
      ctx.rotate(side * 0.36);
      ctx.fillStyle = '#1d1b26';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.6, 3.1, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.beginPath();
      ctx.arc(-1.4, -1.0, 0.95, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(1.2, 1.0, 0.5, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(70, 120, 90, 0.7)';
    ctx.beginPath();
    ctx.arc(-0.9, eyeY + 3.6, 0.55, 0, TAU);
    ctx.arc(0.9, eyeY + 3.6, 0.55, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#3f5f4a';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.2, mouthY + 1.6);
    ctx.quadraticCurveTo(0, mouthY + 2.6, 2.2, mouthY + 1.6);
    ctx.stroke();
    for (const side of [-1, 1] as const) {
      const sway = Math.sin(time * 2.6 + follower.seed * 5 + side) * 0.8;
      ctx.strokeStyle = '#5aa66a';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(side * 4.2, headCenterY - 11.4);
      ctx.quadraticCurveTo(
        side * 8.6,
        headCenterY - 20.0,
        side * (7.4 + sway * 0.4),
        headCenterY - 25.0,
      );
      ctx.stroke();
      const glow = 0.8 + 0.2 * Math.sin(time * 4 + side + follower.seed * 6);
      ctx.fillStyle = `rgba(255, 220, 120, ${0.5 + glow * 0.4})`;
      ctx.beginPath();
      ctx.arc(side * (7.4 + sway * 0.4), headCenterY - 25.8, 2.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffe89a';
      ctx.beginPath();
      ctx.arc(side * (7.4 + sway * 0.4), headCenterY - 25.8, 1.4, 0, TAU);
      ctx.fill();
    }
  } else {
    drawGlossyEye(ctx, -eyeOffset, eyeY, 3.1, 4.1, eyeColor, sparkleEyes);
    drawGlossyEye(ctx, eyeOffset, eyeY, 3.1, 4.1, eyeColor, sparkleEyes);
    drawBrow(ctx, -eyeOffset, eyeY - 6.6, 2.5, 0.25, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.6, 2.5, -0.25, browColor);
    if (catMouth) {
      ctx.strokeStyle = mouthColor;
      ctx.lineWidth = 1.7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-1.5, mouthY - 0.8, 1.7, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(1.5, mouthY - 0.8, 1.7, 0.15, Math.PI - 0.15);
      ctx.stroke();
    } else {
      drawSmile(ctx, 0, mouthY, 2.6);
    }
  }

  const happyBlush = cozy || playing;
  const blushAlpha = basking ? 0.68 : happyBlush ? 0.64 : held ? 0.5 : 0.42;
  const blushRadiusX = basking ? 3.3 : happyBlush ? 3.1 : 2.8;
  const blushRadiusY = basking ? 2.2 : happyBlush ? 2.0 : 1.8;
  ctx.fillStyle = cozy
    ? `rgba(244, 132, 82, ${blushAlpha})`
    : `rgba(238, 124, 97, ${blushAlpha})`;
  ctx.beginPath();
  ctx.ellipse(-8.8, cheekY, blushRadiusX, blushRadiusY, 0, 0, TAU);
  ctx.ellipse(8.8, cheekY, blushRadiusX, blushRadiusY, 0, 0, TAU);
  ctx.fill();

  if (accessory === 8) {
    ctx.strokeStyle = '#3b2f2a';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    for (const gx of [-eyeOffset, eyeOffset]) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.arc(gx, eyeY, 5.2, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-10.0, eyeY - 1.0);
    ctx.lineTo(-12.6, eyeY - 2.4);
    ctx.moveTo(10.0, eyeY - 1.0);
    ctx.lineTo(12.6, eyeY - 2.4);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(-eyeOffset, eyeY, 4.0, Math.PI * 1.12, Math.PI * 1.36);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(eyeOffset, eyeY, 4.0, Math.PI * 1.12, Math.PI * 1.36);
    ctx.stroke();
  } else if (accessory === 9) {
    ctx.strokeStyle = '#23262d';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10.2, eyeY - 1.4);
    ctx.lineTo(-12.8, eyeY - 2.6);
    ctx.moveTo(10.2, eyeY - 1.4);
    ctx.lineTo(12.8, eyeY - 2.6);
    ctx.stroke();
    const lensGradient = ctx.createLinearGradient(0, eyeY - 4.2, 0, eyeY + 4.2);
    lensGradient.addColorStop(0, '#3b4152');
    lensGradient.addColorStop(0.55, '#1d2029');
    lensGradient.addColorStop(1, '#333a4c');
    ctx.fillStyle = lensGradient;
    roundedPath(ctx, -10.4, eyeY - 4.0, 9.4, 7.8, 3.1);
    ctx.fill();
    roundedPath(ctx, 1.0, eyeY - 4.0, 9.4, 7.8, 3.1);
    ctx.fill();
    ctx.strokeStyle = '#23262d';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-1.2, eyeY - 1.8);
    ctx.quadraticCurveTo(0, eyeY - 2.8, 1.2, eyeY - 1.8);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-8.8, eyeY + 2.2);
    ctx.lineTo(-5.4, eyeY - 2.8);
    ctx.moveTo(2.6, eyeY + 2.2);
    ctx.lineTo(6.0, eyeY - 2.8);
    ctx.stroke();
  } else if (accessory === 10) {
    const my = mouthY - 1.3;
    ctx.fillStyle = facialHair;
    ctx.beginPath();
    ctx.moveTo(0, my + 0.5);
    ctx.quadraticCurveTo(-2.4, my - 0.7, -4.4, my - 1.5);
    ctx.quadraticCurveTo(-7.4, my - 2.2, -8.0, my - 0.6);
    ctx.quadraticCurveTo(-7.8, my + 1.4, -5.2, my + 1.6);
    ctx.quadraticCurveTo(-2.4, my + 1.7, 0, my + 0.9);
    ctx.quadraticCurveTo(2.4, my + 1.7, 5.2, my + 1.6);
    ctx.quadraticCurveTo(7.8, my + 1.4, 8.0, my - 0.6);
    ctx.quadraticCurveTo(7.4, my - 2.2, 4.4, my - 1.5);
    ctx.quadraticCurveTo(2.4, my - 0.7, 0, my + 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-5.6, my - 0.2);
    ctx.quadraticCurveTo(-3.6, my - 1.0, -2.0, my - 0.2);
    ctx.moveTo(2.0, my - 0.2);
    ctx.quadraticCurveTo(3.6, my - 1.0, 5.6, my - 0.2);
    ctx.stroke();
  } else if (accessory === 12) {
    ctx.strokeStyle = '#2d2a33';
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12.4, eyeY - 4.2);
    ctx.quadraticCurveTo(0, eyeY - 7.4, 12.4, eyeY - 2.6);
    ctx.stroke();
    ctx.fillStyle = '#2d2a33';
    ctx.beginPath();
    ctx.ellipse(-eyeOffset, eyeY + 0.2, 5.2, 5.6, -0.12, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(-eyeOffset, eyeY + 0.2, 3.6, Math.PI * 1.1, Math.PI * 1.4);
    ctx.stroke();
    ctx.fillStyle = '#f4efe6';
    ctx.beginPath();
    ctx.arc(-eyeOffset, eyeY - 0.5, 1.9, 0, TAU);
    ctx.fill();
    ctx.fillRect(-eyeOffset - 1.0, eyeY + 0.5, 2.0, 1.5);
    ctx.fillStyle = '#2d2a33';
    ctx.beginPath();
    ctx.arc(-eyeOffset - 0.65, eyeY - 0.6, 0.5, 0, TAU);
    ctx.arc(-eyeOffset + 0.65, eyeY - 0.6, 0.5, 0, TAU);
    ctx.fill();
  } else if (accessory === 13) {
    ctx.fillStyle = '#e8483f';
    ctx.beginPath();
    ctx.arc(0, eyeY + 4.4, 2.6, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(140, 40, 40, 0.45)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.ellipse(-0.8, eyeY + 3.5, 0.85, 0.6, -0.5, 0, TAU);
    ctx.fill();
  } else if (accessory === 25) {
    const mask = scarf;
    ctx.fillStyle = mask;
    ctx.strokeStyle = shade(mask, 0.62);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, eyeY - 1.8, 11.2, 6.8, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ffd24a';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9.6, eyeY - 4.6);
    ctx.quadraticCurveTo(0, eyeY - 7.6, 9.6, eyeY - 4.6);
    ctx.stroke();
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath();
      ctx.ellipse(side * 5.1, eyeY - 0.2, 3.7, 3.0, side * -0.16, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#ffd24a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#2a2530';
      ctx.beginPath();
      ctx.arc(side * 5.1, eyeY - 0.2, 1.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(side * 5.1 - 0.5, eyeY - 0.8, 0.55, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#ffd24a';
    ctx.beginPath();
    ctx.moveTo(0, eyeY - 8.0);
    ctx.lineTo(1.5, eyeY - 5.6);
    ctx.lineTo(0, eyeY - 3.4);
    ctx.lineTo(-1.5, eyeY - 5.6);
    ctx.closePath();
    ctx.fill();
  } else if (accessory === 26) {
    const paciY = mouthY + 1.2;
    ctx.strokeStyle = '#f2a65a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, paciY + 4.6, 2.7, 0, TAU);
    ctx.stroke();
    const shield = ctx.createLinearGradient(0, paciY - 3.2, 0, paciY + 3.2);
    shield.addColorStop(0, '#ffe3ee');
    shield.addColorStop(1, '#f7b6cf');
    ctx.fillStyle = shield;
    ctx.strokeStyle = '#d98aa8';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(0, paciY, 4.9, 3.5, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff6fa';
    ctx.beginPath();
    ctx.arc(0, paciY - 0.2, 1.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.ellipse(-1.6, paciY - 1.5, 1.4, 0.6, -0.3, 0, TAU);
    ctx.fill();
  } else if (accessory === 32) {
    ctx.save();
    ctx.translate(7.6, cheekY - 3.4);
    ctx.rotate(-0.5);
    fillRounded(ctx, -4.6, -1.8, 9.2, 3.6, 1.8, '#f2cfa0');
    ctx.strokeStyle = 'rgba(150, 105, 60, 0.45)';
    ctx.lineWidth = 0.8;
    roundedPath(ctx, -4.6, -1.8, 9.2, 3.6, 1.8);
    ctx.stroke();
    fillRounded(ctx, -1.8, -1.5, 3.6, 3.0, 0.8, '#e6b784');
    ctx.fillStyle = 'rgba(120, 80, 45, 0.55)';
    for (const dx of [-0.8, 0.8]) {
      for (const dy of [-0.7, 0.7]) {
        ctx.beginPath();
        ctx.arc(dx, dy, 0.32, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.save();
    ctx.translate(-7.8, headCenterY - 8.6);
    ctx.rotate(0.62);
    fillRounded(ctx, -3.4, -1.4, 6.8, 2.8, 1.4, '#f2cfa0');
    ctx.strokeStyle = 'rgba(150, 105, 60, 0.4)';
    ctx.lineWidth = 0.7;
    roundedPath(ctx, -3.4, -1.4, 6.8, 2.8, 1.4);
    ctx.stroke();
    ctx.restore();
  } else if (accessory === 33) {
    const orbit = time * 3.4 + follower.seed * 7;
    const flyX = Math.cos(orbit) * 16.6;
    const flyY = headCenterY - 10.6 + Math.sin(orbit * 1.7) * 6.4;
    const facing = Math.cos(orbit) >= 0 ? 1 : -1;
    for (let index = 1; index <= 3; index += 1) {
      const ta = orbit - index * 0.32;
      const tx = Math.cos(ta) * 16.6;
      const ty = headCenterY - 10.6 + Math.sin(ta * 1.7) * 6.4;
      ctx.fillStyle = `rgba(255, 255, 255, ${0.5 - index * 0.12})`;
      ctx.beginPath();
      ctx.arc(tx, ty, 1.4 - index * 0.28, 0, TAU);
      ctx.fill();
    }
    const flap = 0.5 + 0.5 * Math.sin(time * 42 + follower.seed * 5);
    ctx.save();
    ctx.translate(flyX, flyY);
    ctx.scale(facing, 1);
    ctx.fillStyle = 'rgba(225, 245, 255, 0.8)';
    ctx.strokeStyle = 'rgba(120, 170, 200, 0.55)';
    ctx.lineWidth = 0.6;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.ellipse(-1.2, side * (1.2 + flap * 1.2), 3.0, 1.5, side * (0.5 + flap * 0.3), 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#3b3640';
    ctx.beginPath();
    ctx.ellipse(0, 0, 2.5, 1.8, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#2c2831';
    ctx.beginPath();
    ctx.arc(2.0, -0.4, 1.3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#e8604c';
    ctx.beginPath();
    ctx.arc(2.5, -0.7, 0.55, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  if (outfitStyle === 16) {
    ctx.strokeStyle = shade(outfit, 0.82);
    ctx.lineWidth = 5.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, headCenterY - 0.6, 15.4, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, headCenterY - 0.6, 13.2, Math.PI * 1.16, Math.PI * 1.42);
    ctx.stroke();
    for (const side of [-1, 1] as const) {
      const ex = side * 8.6;
      const ey = headCenterY - 17.4;
      ctx.fillStyle = outfit;
      ctx.strokeStyle = shade(outfit, 0.7);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(ex, ey, 5.6, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fffdf4';
      ctx.beginPath();
      ctx.arc(ex, ey, 3.8, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2f2b33';
      ctx.beginPath();
      ctx.arc(ex + side * 0.4, ey + 0.4, 1.8, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(ex + side * 0.4 - 0.6, ey - 0.3, 0.7, 0, TAU);
      ctx.fill();
    }
  }

  ctx.restore();
  ctx.restore();
}

export function drawFollowerNameplate(
  ctx: CanvasRenderingContext2D,
  follower: Follower,
  selected = false,
): void {
  const name = follower.name.trim();
  if (name.length === 0) {
    return;
  }
  ctx.save();
  ctx.font = '700 9px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const maxWidth = 88;
  let label = name;
  if (ctx.measureText(label).width > maxWidth) {
    while (label.length > 1 && ctx.measureText(`${label}…`).width > maxWidth) {
      label = label.slice(0, -1);
    }
    label = `${label}…`;
  }
  const width = Math.max(20, ctx.measureText(label).width + 11);
  const height = 12.5;
  const y = 13.5;
  ctx.fillStyle = selected ? 'rgba(255, 224, 138, 0.96)' : 'rgba(20, 46, 42, 0.66)';
  roundedPath(ctx, -width / 2, y - height / 2, width, height, height / 2);
  ctx.fill();
  if (selected) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1.2;
    roundedPath(ctx, -width / 2, y - height / 2, width, height, height / 2);
    ctx.stroke();
  }
  ctx.fillStyle = selected ? '#4a3410' : '#fff7e6';
  ctx.fillText(label, 0, y + 0.4);
  ctx.restore();
}

export function drawFollowerOverlays(
  ctx: CanvasRenderingContext2D,
  follower: Follower,
  time: number,
  selected = false,
): void {
  const held = follower.held;
  const basking = isFollowerBasking(follower);
  const cozy = !held && follower.state === FollowerState.Cozy && follower.arrived;
  const playing = !held && follower.state === FollowerState.Play && follower.arrived;
  const moving = !held && !follower.arrived && follower.targetAngle !== null;
  const hop = playing
    ? Math.abs(Math.sin(follower.stateTime * 7.2 + follower.seed * 6)) * 7.5
    : follower.state === FollowerState.Cheer && follower.arrived && !basking && !held
      ? Math.abs(Math.sin(follower.stateTime * 9)) * 6.5
      : 0;
  const bob = held
    ? Math.sin(time * 9 + follower.seed * 8) * 1.4
    : basking
      ? Math.sin(time * 1.8 + follower.seed * 6) * 1.0
      : cozy
        ? Math.sin(time * 1.8 + follower.seed * 6) * 0.8
        : playing
          ? 0
          : moving
            ? Math.abs(Math.sin(follower.stateTime * 9)) * 2.0
            : Math.sin(time * 2 + follower.seed * 8) * 0.7;

  if (follower.wish) {
    const pulse = 1 + Math.sin(time * 3.2 + follower.id) * 0.055;
    const bubbleY = -84 - hop - bob * 0.4;
    ctx.save();
    ctx.translate(0, bubbleY);
    ctx.scale(pulse, pulse);
    fillRounded(ctx, -12.5, -12.5, 25, 25, 8.5, '#fffaf0');
    roundedPath(ctx, -12.5, -12.5, 25, 25, 8.5);
    ctx.strokeStyle = 'rgba(30, 90, 86, 0.24)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.moveTo(-4.5, 11.5);
    ctx.lineTo(0, 18);
    ctx.lineTo(4.5, 11.5);
    ctx.closePath();
    ctx.fill();
    const color = WISH_COLORS[follower.wish];
    if (follower.wish === 'rain') {
      drawDropShape(ctx, 0, -0.5, 7.5, color);
    } else if (follower.wish === 'sunlight') {
      drawSunShape(ctx, 0, 0, 4.8, color);
    } else {
      drawSparkle(ctx, 0, 0, 8, color);
    }
    ctx.restore();
  }

  if (held) {
    const y = -62 - Math.sin(time * 9 + follower.seed * 5) * 2;
    ctx.fillStyle = '#ee7c61';
    ctx.beginPath();
    ctx.arc(19, y, 7, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fffaf0';
    ctx.font = '700 10.5px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 19, y + 0.5);
    drawSparkle(ctx, -19, y + 4, 4, 'rgba(255, 224, 138, 0.95)');
  } else if (basking) {
    const floatA = Math.sin(time * 1.7 + follower.seed * 9);
    const floatB = Math.sin(time * 1.4 + follower.seed * 5 + 1.7);
    // drifting golden petals
    for (let index = 0; index < 3; index += 1) {
      const drift = (time * 0.32 + follower.seed * 3 + index * 0.31) % 1;
      const px = Math.sin(time * 1.2 + index * 2.3 + follower.seed * 8) * 13 + (index - 1) * 9;
      const py = -88 + drift * 32;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(time * 0.8 + index * 1.4);
      ctx.fillStyle = `rgba(255, 226, 160, ${0.8 * (1 - drift)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.2, 1.5, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = 0.92;
    drawMusicNote(
      ctx,
      21 + floatA * 2.5,
      -59 - ((time * 7 + follower.seed * 20) % 10),
      5.6,
      '#f0a62e',
      -0.15,
    );
    drawMusicNote(
      ctx,
      -22 - floatB * 2,
      -55 - ((time * 6 + follower.seed * 13 + 5) % 9),
      4.8,
      '#ee7c61',
      0.18,
    );
    drawMusicNote(
      ctx,
      4 + floatA * 1.6,
      -74 - ((time * 5 + follower.seed * 17 + 3) % 8),
      4.2,
      '#2f9d94',
      0.05,
    );
    ctx.restore();
    drawSparkle(ctx, 11, -73 + floatA * 1.5, 3.4, 'rgba(255, 224, 138, 0.95)');
    drawSparkle(ctx, -15, -66 + floatB * 1.8, 2.6, 'rgba(255, 244, 200, 0.95)');
    drawHeartShape(ctx, -12 + floatB * 1.5, -73, 4.6, 'rgba(255, 150, 150, 0.88)');
    // contented humming ripples "uuu~" floating out from the mouth
    for (let ring = 0; ring < 3; ring += 1) {
      const wave = (time * 0.58 + follower.seed * 2 + ring * 0.3) % 1;
      const alpha = Math.sin(Math.PI * wave) * (1 - wave * 0.55);
      if (alpha < 0.04) {
        continue;
      }
      const wx = 11 + wave * 10;
      const wy =
        -41 - wave * 8 + Math.sin(time * 5.5 + ring * 1.4 + follower.seed * 6) * 0.9;
      ctx.strokeStyle = `rgba(255, 214, 130, ${0.66 * alpha})`;
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + 2.0, wy - 2.4, wx + 4.2, wy);
      ctx.quadraticCurveTo(wx + 5.8, wy + 2.0, wx + 7.6, wy - 0.6);
      ctx.stroke();
    }
  } else if (playing) {
    const spin = Math.sin(time * 2.3 + follower.seed * 6);
    const confettiColors = ['#ffd27a', '#ff9aa8', '#8fe3d6', '#bfe8ff'];
    for (let index = 0; index < 4; index += 1) {
      const phase = (time * 0.9 + follower.seed * 5 + index * 0.27) % 1;
      const cx = Math.sin(time * 2 + index * 1.8 + follower.seed * 8) * (10 + index * 4);
      const cy = -56 - phase * 26;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(time * 2.4 + index);
      ctx.globalAlpha = (1 - phase) * 0.9;
      ctx.fillStyle = confettiColors[index % confettiColors.length] ?? '#ffd27a';
      ctx.fillRect(-2, -1.2, 4, 2.4);
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = 0.92;
    drawMusicNote(
      ctx,
      20 + spin * 2,
      -60 - ((time * 6 + follower.seed * 14) % 9),
      5.2,
      '#2f9d94',
      -0.14,
    );
    drawMusicNote(
      ctx,
      -21 - spin * 2,
      -56 - ((time * 5 + follower.seed * 9 + 4) % 8),
      4.6,
      '#ee7c61',
      0.16,
    );
    ctx.restore();
    drawSparkle(ctx, 10, -70 + spin * 1.6, 3.2, 'rgba(255, 224, 138, 0.95)');
    drawHeartShape(ctx, -12, -72 - spin * 1.2, 4.0, 'rgba(255, 150, 150, 0.9)');
  } else if (cozy) {
    const floatA = Math.sin(time * 1.6 + follower.seed * 8);
    const floatB = Math.sin(time * 1.3 + follower.seed * 4 + 1.2);
    // rising embers
    for (let index = 0; index < 3; index += 1) {
      const rise = (time * 0.7 + follower.seed * 5 + index * 0.37) % 1;
      const ex = Math.sin(time * 2.2 + index * 2.1 + follower.seed * 9) * 7 + (index - 1) * 8;
      ctx.fillStyle = `rgba(255, 170, 86, ${(1 - rise) * 0.85})`;
      ctx.beginPath();
      ctx.arc(ex, -42 - rise * 34, 1.8 - rise * 0.8, 0, TAU);
      ctx.fill();
    }
    ctx.save();
    ctx.globalAlpha = 0.92;
    drawMusicNote(
      ctx,
      20 + floatA * 2,
      -62 - ((time * 7 + follower.seed * 11 + 4) % 9),
      5.2,
      '#ee7c61',
      -0.14,
    );
    drawMusicNote(
      ctx,
      -20 - floatB * 2,
      -58 - ((time * 6 + follower.seed * 17) % 9),
      4.8,
      '#f0a62e',
      0.16,
    );
    ctx.restore();
    drawSparkle(ctx, 14, -72 + floatA * 1.5, 3.2, 'rgba(255, 200, 120, 0.95)');
    drawHeartShape(ctx, -13 + floatB * 1.5, -72, 4.2, 'rgba(255, 140, 120, 0.9)');
  } else if (follower.state === FollowerState.Flee) {
    const y = -62 - hop;
    ctx.fillStyle = '#ee7c61';
    ctx.beginPath();
    ctx.arc(18, y, 7, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fffaf0';
    ctx.font = '700 10.5px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 18, y + 0.5);
  } else if (follower.state === FollowerState.Rest && follower.arrived) {
    ctx.fillStyle = 'rgba(47, 90, 86, 0.75)';
    ctx.font = '700 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const phase = follower.stateTime * 0.9;
    ctx.globalAlpha = 0.5 + 0.4 * Math.abs(Math.sin(phase));
    ctx.fillText('z', 16, -60 - ((phase * 5) % 8));
    ctx.globalAlpha = 0.7;
    ctx.fillText('z', 23, -68 - ((phase * 5 + 4) % 8));
    ctx.globalAlpha = 1;
  } else if (follower.state === FollowerState.Worship && follower.arrived) {
    const wave = Math.sin(follower.stateTime * 4) * 2;
    drawSparkle(ctx, 19, -60 + wave, 4.2, 'rgba(255, 224, 138, 0.95)');
  } else if (follower.state === FollowerState.Cheer && !basking) {
    const wave = Math.sin(follower.stateTime * 8) * 2;
    drawSparkle(ctx, -19, -60 + wave, 4.2, 'rgba(255, 224, 138, 0.95)');
    drawSparkle(ctx, 19, -56 - wave, 3.6, 'rgba(255, 160, 150, 0.95)');
  }

  if (follower.energy < 25) {
    const barY = follower.wish ? -103 : -65;
    fillRounded(ctx, -12, barY, 24, 4, 2, 'rgba(20, 45, 45, 0.28)');
    fillRounded(ctx, -12, barY, 24 * clamp01(follower.energy / 100), 4, 2, '#ee7c61');
  }

  drawFollowerNameplate(ctx, follower, selected);
}
