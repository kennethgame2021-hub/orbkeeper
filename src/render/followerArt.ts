import { TAU, clamp01 } from '../core/math';
import { FollowerState, OUTFIT_COLORS, SKIN_TONES, WISH_COLORS } from '../entities/followers';
import type { Follower } from '../entities/followers';

const HAIR_COLORS = [
  '#6d4a3a',
  '#8a5a3f',
  '#5b6b4c',
  '#4c7a6d',
  '#7b567a',
  '#b06a45',
  '#566b8f',
  '#7a6548',
];
const SCARF_COLORS = [
  '#ffd66b',
  '#f7a8c4',
  '#8fe3d6',
  '#ffb38a',
  '#c9b8ff',
  '#9ed8ff',
  '#c7ec8a',
  '#ffcf9e',
];
const EYE_COLORS = [
  '#2f6f6a',
  '#6b4a2e',
  '#4a4f8a',
  '#7a4a2e',
  '#2f6f6a',
  '#3a5f8a',
  '#4d6b2f',
  '#7a4a2e',
];
const LEAF_COLORS = ['#6fbf66', '#5fae5d', '#8ccf6e', '#58a85a'];

const BODY_OUTLINE = 'rgba(31, 61, 55, 0.22)';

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
): void {
  const gradient = ctx.createLinearGradient(x, y - ry, x, y + ry);
  gradient.addColorStop(0, shade(eyeColor, 0.62));
  gradient.addColorStop(0.55, eyeColor);
  gradient.addColorStop(1, shade(eyeColor, 1.35));
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  ctx.ellipse(x - rx * 0.32, y - ry * 0.4, rx * 0.44, ry * 0.36, -0.3, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.arc(x + rx * 0.3, y + ry * 0.4, rx * 0.22, 0, TAU);
  ctx.fill();
}

function drawClosedEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  halfWidth: number,
  height: number,
): void {
  ctx.strokeStyle = '#3d2b26';
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - halfWidth, y + height * 0.25);
  ctx.quadraticCurveTo(x, y - height, x + halfWidth, y + height * 0.25);
  ctx.stroke();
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

export function drawFollowerBody(
  ctx: CanvasRenderingContext2D,
  follower: Follower,
  time: number,
  drawShadow = true,
): void {
  const outfit = OUTFIT_COLORS[follower.outfit] ?? '#e8785a';
  const skin = SKIN_TONES[follower.skin] ?? '#ffe0c2';
  const hair = HAIR_COLORS[follower.outfit % HAIR_COLORS.length] ?? '#6d4a3a';
  const scarf =
    SCARF_COLORS[(follower.outfit + follower.skin) % SCARF_COLORS.length] ?? '#ffd66b';
  const eyeColor =
    EYE_COLORS[(follower.outfit + follower.skin * 2) % EYE_COLORS.length] ?? '#2f6f6a';
  const leafColor = LEAF_COLORS[follower.outfit % LEAF_COLORS.length] ?? '#6fbf66';

  const state = follower.state;
  const held = follower.held;
  const basking =
    !held &&
    follower.sunJoy > 0.05 &&
    follower.arrived &&
    (state === FollowerState.Cheer || state === FollowerState.Idle);
  const moving = !held && !follower.arrived && follower.targetAngle !== null;
  const walkPhase = follower.stateTime * (state === FollowerState.Flee ? 16 : 9);
  const hop =
    state === FollowerState.Cheer && follower.arrived && !basking && !held
      ? Math.abs(Math.sin(follower.stateTime * 9)) * 6.5
      : 0;
  const bob = held
    ? Math.sin(time * 9 + follower.seed * 8) * 1.4
    : basking
      ? Math.sin(time * 1.8 + follower.seed * 6) * 1.0
      : moving
        ? Math.abs(Math.sin(walkPhase)) * 2.0
        : Math.sin(time * 2 + follower.seed * 8) * 0.7;
  const restOffset = !held && state === FollowerState.Rest && follower.arrived ? 5 : 0;
  const step = held
    ? Math.sin(time * 11 + follower.seed * 7) * 3
    : moving
      ? Math.sin(walkPhase) * 3.4
      : 0;
  const blinkPhase = (time * 0.85 + follower.seed * 7.3) % 3.4;
  const blinking =
    !held &&
    !basking &&
    (state === FollowerState.Idle || state === FollowerState.Wander || state === FollowerState.Rest) &&
    blinkPhase < 0.11;

  if (drawShadow) {
    ctx.fillStyle = 'rgba(20, 42, 36, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 1, 14, 4.4, 0, 0, TAU);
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

  ctx.save();
  ctx.translate(0, -bob - hop + restOffset);
  if (held) {
    ctx.rotate(Math.sin(time * 7 + follower.seed * 6) * 0.05);
  } else if (basking) {
    ctx.rotate(-0.1 + Math.sin(time * 1.6 + follower.seed * 6) * 0.035);
  } else if (state === FollowerState.Flee) {
    ctx.rotate(-0.15);
  }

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
    ctx.fillStyle = '#6b4a35';
    ctx.beginPath();
    ctx.ellipse(-5.8 - kick * 0.35, 3.6 + kick, 3.4, 2.5, -0.2, 0, TAU);
    ctx.ellipse(5.8 + kick * 0.35, 3.6 - kick, 3.4, 2.5, 0.2, 0, TAU);
    ctx.fill();
  } else {
    fillRounded(ctx, -7.2 + step * 0.45, -7, 5.2, 6.2, 2.4, '#fff3dc');
    fillRounded(ctx, 2 - step * 0.45, -7, 5.2, 6.2, 2.4, '#fff3dc');
    ctx.fillStyle = '#6b4a35';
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

  const bodyGradient = ctx.createLinearGradient(0, -27, 0, -2);
  bodyGradient.addColorStop(0, shade(outfit, 1.12));
  bodyGradient.addColorStop(0.62, outfit);
  bodyGradient.addColorStop(1, shade(outfit, 0.82));
  ctx.fillStyle = bodyGradient;
  ctx.beginPath();
  ctx.moveTo(-8.5, -24);
  ctx.quadraticCurveTo(-12.8, -15, -12.5, -7.5);
  ctx.quadraticCurveTo(-12.4, -3.2, -5.5, -3.2);
  ctx.lineTo(5.5, -3.2);
  ctx.quadraticCurveTo(12.4, -3.2, 12.5, -7.5);
  ctx.quadraticCurveTo(12.8, -15, 8.5, -24);
  ctx.quadraticCurveTo(0, -27, -8.5, -24);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = BODY_OUTLINE;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.save();
  roundedPath(ctx, -11.5, -7.4, 23, 4.4, 2.2);
  ctx.fillStyle = scarf;
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.beginPath();
  ctx.ellipse(-4.8, -16, 2.8, 6.2, 0.22, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.arc(0, -15.2, 1.45, 0, TAU);
  ctx.arc(0, -11.4, 1.45, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(80, 50, 30, 0.35)';
  ctx.beginPath();
  ctx.arc(0, -15.2, 0.55, 0, TAU);
  ctx.arc(0, -11.4, 0.55, 0, TAU);
  ctx.fill();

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
    const sway = Math.sin(time * 2.1 + follower.seed * 7) * 2.4;
    leftHand = { x: -19, y: -18 - sway };
    rightHand = { x: 19, y: -18 + sway };
    arm(-8.5, -20, -13, -22 - sway * 0.3, leftHand.x, leftHand.y);
    arm(8.5, -20, 13, -22 + sway * 0.3, rightHand.x, rightHand.y);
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

  const headCenterY = -38.5;
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(0, headCenterY - 1.2, 14.2, 0, TAU);
  ctx.fill();

  const faceGradient = ctx.createLinearGradient(0, headCenterY - 9, 0, headCenterY + 12);
  faceGradient.addColorStop(0, shade(skin, 1.05));
  faceGradient.addColorStop(1, shade(skin, 0.94));
  ctx.fillStyle = faceGradient;
  ctx.beginPath();
  ctx.ellipse(0, headCenterY + 1.2, 11.8, 11.4, 0, 0, TAU);
  ctx.fill();

  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(-8.6, headCenterY - 7.4, 5.4, 0, TAU);
  ctx.arc(-1.4, headCenterY - 9.6, 5.8, 0, TAU);
  ctx.arc(6.8, headCenterY - 8.2, 5.2, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-12.4, headCenterY + 1.8, 3.6, 7.2, 0.16, 0, TAU);
  ctx.ellipse(12.4, headCenterY + 1.8, 3.6, 7.2, -0.16, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, headCenterY - 1.2, 11.2, Math.PI * 1.12, Math.PI * 1.42);
  ctx.stroke();

  const sproutSway = Math.sin(time * 1.6 + follower.seed * 8) * 0.08;
  ctx.save();
  ctx.translate(1.5, headCenterY - 14.2);
  ctx.rotate(sproutSway);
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

  const accessory = follower.outfit % 4;
  if (accessory === 1) {
    const fx = -9.2;
    const fy = headCenterY - 8.4;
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
    drawSparkle(ctx, 9.8, headCenterY - 8.8, 3.4, '#ffe08a');
  } else if (accessory === 3) {
    ctx.fillStyle = '#f28b5b';
    ctx.beginPath();
    ctx.arc(-7.5, headCenterY - 9.6, 2.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.arc(-8.2, headCenterY - 10.3, 0.8, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  const eyeY = headCenterY + 1.6;
  const mouthY = headCenterY + 7.6;
  const cheekY = headCenterY + 5.4;
  const eyeOffset = 4.9;
  const browColor = shade(hair, 0.72);
  const mouthColor = '#7c3f36';

  if (held) {
    drawGlossyEye(ctx, -eyeOffset, eyeY, 3.1, 4.0, eyeColor);
    drawGlossyEye(ctx, eyeOffset, eyeY, 3.1, 4.0, eyeColor);
    drawBrow(ctx, -eyeOffset, eyeY - 6.2, 2.6, -1.1, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.2, 2.6, 1.1, browColor);
    ctx.fillStyle = mouthColor;
    ctx.beginPath();
    ctx.ellipse(0, mouthY, 2.3, 3.0, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f28b8b';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 1.2, 1.4, 1.2, 0, 0, TAU);
    ctx.fill();
  } else if (basking) {
    drawClosedEye(ctx, -eyeOffset, eyeY + 0.4, 3.5, 2.7);
    drawClosedEye(ctx, eyeOffset, eyeY + 0.4, 3.5, 2.7);
    drawBrow(ctx, -eyeOffset, eyeY - 6.2, 2.6, 0.4, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.2, 2.6, -0.4, browColor);
    ctx.fillStyle = mouthColor;
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 0.2, 3.2, 2.8, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f28b8b';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 1.4, 1.9, 1.2, 0, 0, TAU);
    ctx.fill();
  } else if (blinking || (state === FollowerState.Worship && follower.arrived)) {
    drawClosedEye(ctx, -eyeOffset, eyeY + 0.4, 3.0, 2.1);
    drawClosedEye(ctx, eyeOffset, eyeY + 0.4, 3.0, 2.1);
    ctx.strokeStyle = mouthColor;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, mouthY - 0.8, 2.3, 0.3, Math.PI - 0.3);
    ctx.stroke();
  } else if (state === FollowerState.Rest && follower.arrived) {
    drawClosedEye(ctx, -eyeOffset, eyeY + 0.5, 3.0, 1.8);
    drawClosedEye(ctx, eyeOffset, eyeY + 0.5, 3.0, 1.8);
    ctx.fillStyle = mouthColor;
    ctx.beginPath();
    ctx.ellipse(0, mouthY, 1.5, 1.9, 0, 0, TAU);
    ctx.fill();
  } else if (state === FollowerState.Flee) {
    drawGlossyEye(ctx, -eyeOffset, eyeY, 3.0, 3.7, eyeColor);
    drawGlossyEye(ctx, eyeOffset, eyeY, 3.0, 3.7, eyeColor);
    drawBrow(ctx, -eyeOffset, eyeY - 6.0, 2.7, 1.3, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.0, 2.7, -1.3, browColor);
    ctx.fillStyle = mouthColor;
    ctx.beginPath();
    ctx.ellipse(0, mouthY, 2.2, 2.9, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f28b8b';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 1.2, 1.3, 1.1, 0, 0, TAU);
    ctx.fill();
  } else if (state === FollowerState.Cheer) {
    drawGlossyEye(ctx, -eyeOffset, eyeY, 2.9, 3.7, eyeColor);
    drawGlossyEye(ctx, eyeOffset, eyeY, 2.9, 3.7, eyeColor);
    drawBrow(ctx, -eyeOffset, eyeY - 6.3, 2.5, -0.5, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.3, 2.5, 0.5, browColor);
    ctx.fillStyle = mouthColor;
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 0.2, 2.9, 3.0, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f28b8b';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 1.4, 1.7, 1.2, 0, 0, TAU);
    ctx.fill();
  } else if (state === FollowerState.Work && follower.arrived) {
    drawGlossyEye(ctx, -eyeOffset, eyeY, 2.7, 3.3, eyeColor);
    drawGlossyEye(ctx, eyeOffset, eyeY, 2.7, 3.3, eyeColor);
    drawBrow(ctx, -eyeOffset, eyeY - 5.8, 2.5, 0.9, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 5.8, 2.5, -0.9, browColor);
    ctx.strokeStyle = mouthColor;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, mouthY);
    ctx.quadraticCurveTo(0, mouthY + 1.2, 2, mouthY);
    ctx.stroke();
    drawDropShape(ctx, 10.5, eyeY - 5.4 + Math.sin(time * 4 + follower.seed * 5) * 1.2, 2.6, 'rgba(120, 200, 245, 0.85)');
  } else {
    drawGlossyEye(ctx, -eyeOffset, eyeY, 2.8, 3.6, eyeColor);
    drawGlossyEye(ctx, eyeOffset, eyeY, 2.8, 3.6, eyeColor);
    drawBrow(ctx, -eyeOffset, eyeY - 6.1, 2.4, 0.25, browColor);
    drawBrow(ctx, eyeOffset, eyeY - 6.1, 2.4, -0.25, browColor);
    ctx.strokeStyle = mouthColor;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, mouthY - 0.8, 2.4, 0.3, Math.PI - 0.3);
    ctx.stroke();
  }

  if (!held) {
    const blushAlpha = basking ? 0.66 : 0.4;
    ctx.fillStyle = `rgba(238, 124, 97, ${blushAlpha})`;
    ctx.beginPath();
    ctx.ellipse(-8.4, cheekY, basking ? 3.0 : 2.6, basking ? 2.0 : 1.7, 0, 0, TAU);
    ctx.ellipse(8.4, cheekY, basking ? 3.0 : 2.6, basking ? 2.0 : 1.7, 0, 0, TAU);
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(238, 124, 97, 0.5)';
    ctx.beginPath();
    ctx.ellipse(-8.4, cheekY, 2.6, 1.7, 0, 0, TAU);
    ctx.ellipse(8.4, cheekY, 2.6, 1.7, 0, 0, TAU);
    ctx.fill();
  }

  ctx.restore();
}

export function drawFollowerOverlays(
  ctx: CanvasRenderingContext2D,
  follower: Follower,
  time: number,
): void {
  const held = follower.held;
  const basking =
    !held &&
    follower.sunJoy > 0.05 &&
    follower.arrived &&
    (follower.state === FollowerState.Cheer || follower.state === FollowerState.Idle);
  const moving = !held && !follower.arrived && follower.targetAngle !== null;
  const hop =
    follower.state === FollowerState.Cheer && follower.arrived && !basking && !held
      ? Math.abs(Math.sin(follower.stateTime * 9)) * 6.5
      : 0;
  const bob = held
    ? Math.sin(time * 9 + follower.seed * 8) * 1.4
    : basking
      ? Math.sin(time * 1.8 + follower.seed * 6) * 1.0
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
    return;
  }

  if (basking) {
    const floatA = Math.sin(time * 1.7 + follower.seed * 9);
    const floatB = Math.sin(time * 1.4 + follower.seed * 5 + 1.7);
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
    ctx.restore();
    drawSparkle(ctx, 11, -73 + floatA * 1.5, 3.4, 'rgba(255, 224, 138, 0.95)');
    drawHeartShape(ctx, -12 + floatB * 1.5, -73, 4.6, 'rgba(255, 150, 150, 0.88)');
  }

  if (follower.state === FollowerState.Flee) {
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
}
