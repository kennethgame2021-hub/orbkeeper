import { TAU, clamp, clamp01 } from '../core/math';
import type { PlanetViewController } from '../core/PlanetViewController';
import type { Selection, Tool, ToolPreview } from '../core/tools';
import { BUILDING_DEFS } from '../entities/buildings';
import type { Building } from '../entities/buildings';
import { drawFollowerBody, drawFollowerOverlays } from './followerArt';
import { POWER_DEFS } from '../powers/powers';
import type { ActiveEffect } from '../powers/powers';
import type { Particle } from '../powers/ParticleSystem';
import type { InfoSource } from '../systems/SimContext';
import type { Simulation } from '../systems/Simulation';
import {
  PLANET_RADIUS,
  TILE_ANGLE,
  TILE_ARC,
  tileCenterAngle,
  tileIndexAtAngle,
  wrapAngle,
  wrapPositive,
} from '../world/arc';
import { TERRAIN_ACTION_DEFS, TERRAIN_INFO, TerrainType } from '../world/terrain';
import type { Tile } from '../world/terrain';

export interface BuildingDragPreview {
  buildingId: number;
  tileIndex: number;
  valid: boolean;
  reason: string;
}

export interface RenderState {
  selection: Selection;
  hover: InfoSource | null;
  preview: ToolPreview | null;
  activeTool: Tool;
  buildingDrag: BuildingDragPreview | null;
}

interface SkyCloud {
  angle: number;
  altitude: number;
  scale: number;
  speed: number;
}

interface SurfaceSample {
  x: number;
  y: number;
}

const OUTLINE = 'rgba(24, 59, 59, 0.55)';

const BUILDING_ART_SCALE: Record<Building['type'], number> = {
  altar: 1.28,
  farm: 1.14,
  orchard: 1.2,
  house: 1.3,
  watchtower: 1.28,
  campfire: 1.15,
  fountain: 1.25,
  totem: 1.2,
  dock: 1.15,
  playground: 1.3,
  crystal: 1.2,
  windmill: 1.24,
};

function rgba(hex: string, alpha: number): string {
  if (hex.startsWith('rgb')) {
    return hex;
  }
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((char) => char + char)
          .join('')
      : clean;
  const value = Number.parseInt(full, 16);
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function shade(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  const value = Number.parseInt(clean, 16);
  const red = clamp(Math.round(((value >> 16) & 255) * factor), 0, 255);
  const green = clamp(Math.round(((value >> 8) & 255) * factor), 0, 255);
  const blue = clamp(Math.round((value & 255) * factor), 0, 255);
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

function strokeRounded(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  color: string,
  lineWidth = 2,
): void {
  roundedPath(ctx, x, y, width, height, radius);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function drawStarShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outer: number,
  inner: number,
  points = 5,
  rotation = -Math.PI / 2,
): void {
  ctx.beginPath();
  for (let index = 0; index < points * 2; index += 1) {
    const radius = index % 2 === 0 ? outer : inner;
    const angle = rotation + (index * Math.PI) / points;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (index === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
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

function drawCloudPuff(
  ctx: CanvasRenderingContext2D,
  color: string,
  highlight: string,
  scale = 1,
): void {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(-28, 2, 20, 0, TAU);
  ctx.arc(-6, -10, 26, 0, TAU);
  ctx.arc(22, -2, 22, 0, TAU);
  ctx.arc(42, 8, 15, 0, TAU);
  ctx.fill();
  ctx.fillStyle = highlight;
  ctx.beginPath();
  ctx.arc(-8, -16, 13, 0, TAU);
  ctx.arc(14, -10, 11, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawFluffyCloud(ctx: CanvasRenderingContext2D, scale = 1): void {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(140, 188, 228, 0.5)';
  ctx.beginPath();
  ctx.ellipse(2, 12, 54, 13, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-42, 5, 17, 0, TAU);
  ctx.arc(-22, -5, 22, 0, TAU);
  ctx.arc(2, -14, 27, 0, TAU);
  ctx.arc(28, -5, 22, 0, TAU);
  ctx.arc(47, 6, 15, 0, TAU);
  ctx.arc(0, 9, 31, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.arc(-4, -21, 13, 0, TAU);
  ctx.arc(19, -15, 10, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(190, 222, 246, 0.48)';
  ctx.beginPath();
  ctx.ellipse(0, 15, 43, 8, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export class GameRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly clouds: SkyCloud[] = [
    { angle: 0.42, altitude: 330, scale: 1.05, speed: 0.005 },
    { angle: -0.52, altitude: 290, scale: 0.82, speed: 0.004 },
    { angle: 1.25, altitude: 380, scale: 0.9, speed: 0.006 },
    { angle: -1.35, altitude: 350, scale: 1.1, speed: 0.0045 },
    { angle: 2.4, altitude: 310, scale: 0.86, speed: 0.0055 },
    { angle: -2.55, altitude: 390, scale: 1.0, speed: 0.005 },
    { angle: 3.5, altitude: 340, scale: 0.95, speed: 0.004 },
    { angle: -3.6, altitude: 300, scale: 0.8, speed: 0.006 },
    { angle: 0.78, altitude: 410, scale: 0.72, speed: 0.0035 },
    { angle: -0.95, altitude: 440, scale: 0.68, speed: 0.003 },
    { angle: 1.85, altitude: 450, scale: 0.75, speed: 0.004 },
    { angle: -1.9, altitude: 420, scale: 0.7, speed: 0.0038 },
  ];
  private width = 1;
  private height = 1;
  private dpr = 1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly view: PlanetViewController,
  ) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Canvas 2D context is unavailable.');
    }
    this.ctx = context;
  }

  resize(width: number, height: number, dpr: number): void {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
  }

  draw(sim: Simulation, state: RenderState, dt: number, elapsed: number): void {
    const ctx = this.ctx;
    const view = this.view;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    this.drawSky(ctx, elapsed);
    this.drawDecorativeClouds(ctx, dt);

    ctx.save();
    ctx.translate(view.shakeX, view.shakeY);
    this.drawPlanet(ctx, sim, state, elapsed);
    ctx.restore();

    const flash = this.getLightningFlash(sim, elapsed);
    if (flash > 0.01) {
      ctx.fillStyle = `rgba(255, 250, 220, ${flash})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  }

  private drawSky(ctx: CanvasRenderingContext2D, time: number): void {
    const width = this.width;
    const height = this.height;
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#2472cc');
    gradient.addColorStop(0.34, '#4aa3e6');
    gradient.addColorStop(0.66, '#93d6ef');
    gradient.addColorStop(0.86, '#d7f0e6');
    gradient.addColorStop(1, '#f4f0cc');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const sunX = width * 0.84;
    const sunY = height * 0.14;
    const glowRadius = Math.max(width, height) * 0.34;
    const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, glowRadius);
    glow.addColorStop(0, 'rgba(255, 248, 205, 0.85)');
    glow.addColorStop(0.3, 'rgba(255, 238, 170, 0.34)');
    glow.addColorStop(1, 'rgba(255, 236, 170, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    const pulse = 1 + Math.sin(time * 0.8) * 0.03;
    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.scale(pulse, pulse);
    ctx.save();
    ctx.rotate(time * 0.08);
    ctx.strokeStyle = 'rgba(255, 246, 190, 0.26)';
    ctx.lineCap = 'round';
    for (let index = 0; index < 14; index += 1) {
      const angle = (index / 14) * TAU;
      const inner = 38 + (index % 2) * 8;
      const outer = index % 2 === 0 ? 112 : 78;
      ctx.lineWidth = index % 2 === 0 ? 7 : 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
      ctx.stroke();
    }
    ctx.restore();
    const disc = ctx.createRadialGradient(-7, -8, 3, 0, 0, 29);
    disc.addColorStop(0, '#fffbe6');
    disc.addColorStop(0.55, '#ffec9e');
    disc.addColorStop(1, '#ffd36a');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 248, 0.85)';
    ctx.beginPath();
    ctx.arc(-7, -8, 12, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#ffffff';
    for (let index = 0; index < 5; index += 1) {
      const x = width * (0.12 + index * 0.19) + Math.sin(time * 0.2 + index) * 8;
      const y = height * (0.1 + ((index * 37) % 20) / 100);
      ctx.beginPath();
      ctx.ellipse(x, y, 70 - index * 6, 9, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    for (let index = 0; index < 16; index += 1) {
      const speed = 5 + (index % 4) * 2;
      const x = ((index * 173 + time * speed) % (width + 80)) - 40;
      const y = height * (0.16 + ((index * 53) % 60) / 100) + Math.sin(time * 0.7 + index) * 14;
      const twinkle = 0.22 + 0.2 * Math.sin(time * 1.6 + index * 2.3);
      ctx.fillStyle = `rgba(255, 250, 214, ${Math.max(0.05, twinkle)})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.6 + (index % 3) * 0.7, 0, TAU);
      ctx.fill();
    }
  }

  private drawDecorativeClouds(ctx: CanvasRenderingContext2D, dt: number): void {
    const view = this.view;
    const zoom = view.zoom;
    for (const cloud of this.clouds) {
      cloud.angle = wrapPositive(cloud.angle + cloud.speed * dt);
      const alpha = wrapAngle(cloud.angle - view.angle);
      if (Math.abs(alpha) > 1.1) {
        continue;
      }
      const t = view.localTransform(cloud.angle, cloud.altitude);
      if (t.x < -260 || t.x > this.width + 260 || t.y > this.height + 140) {
        continue;
      }
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rotation);
      ctx.globalAlpha = 0.95 * (1 - Math.max(0, (Math.abs(alpha) - 0.78) / 0.32));
      drawFluffyCloud(ctx, zoom * cloud.scale * 1.18);
      ctx.restore();
    }
  }

  private drawPlanet(
    ctx: CanvasRenderingContext2D,
    sim: Simulation,
    state: RenderState,
    time: number,
  ): void {
    const view = this.view;
    const zoom = view.zoom;
    const centerX = view.width / 2;
    const centerY = view.anchorY + PLANET_RADIUS * zoom;

    const bodyRadius = Math.max(40, (PLANET_RADIUS - 34) * zoom);
    const earthGradient = ctx.createRadialGradient(
      centerX - bodyRadius * 0.3,
      centerY - bodyRadius * 0.4,
      bodyRadius * 0.1,
      centerX,
      centerY,
      bodyRadius,
    );
    earthGradient.addColorStop(0, '#a16e48');
    earthGradient.addColorStop(0.62, '#7c5036');
    earthGradient.addColorStop(1, '#593726');
    ctx.fillStyle = earthGradient;
    ctx.beginPath();
    ctx.arc(centerX, centerY, bodyRadius, 0, TAU);
    ctx.fill();
    this.drawDeepEarth(ctx, centerX, centerY, zoom, time);

    const visibleTiles: Tile[] = [];
    for (const tile of sim.state.tiles) {
      const alpha = wrapAngle(tileCenterAngle(tile.index) - view.angle);
      if (Math.abs(alpha) > 1.78) {
        continue;
      }
      const t = view.localTransform(tileCenterAngle(tile.index), tile.height);
      if (t.x < -260 || t.x > this.width + 260 || t.y > this.height + 360) {
        continue;
      }
      visibleTiles.push(tile);
    }
    visibleTiles.sort(
      (a, b) =>
        wrapAngle(tileCenterAngle(a.index) - view.angle) -
        wrapAngle(tileCenterAngle(b.index) - view.angle),
    );

    for (const tile of visibleTiles) {
      this.drawTileColumn(ctx, sim, tile);
    }

    for (const tile of visibleTiles) {
      this.drawTileRibbon(ctx, sim, tile, time);
    }

    this.drawGroundHighlights(ctx, sim, state, time);
    this.drawGroundEffects(ctx, sim, time);

    for (const tile of visibleTiles) {
      this.drawTileDetails(ctx, sim, tile, time);
    }

    this.drawBuildings(ctx, sim, state, time);
    this.drawFollowers(ctx, sim, state, time);
    this.drawEffectOverlays(ctx, sim, time);
    this.drawSunRewards(ctx, sim, time);
    this.drawPreview(ctx, sim, state, time);
    this.drawParticles(ctx, sim);
  }

  private drawDeepEarth(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    centerY: number,
    zoom: number,
    time: number,
  ): void {
    ctx.save();
    ctx.lineCap = 'round';
    for (let index = 0; index < 3; index += 1) {
      const radius = (PLANET_RADIUS - 205 - index * 44) * zoom;
      if (radius <= 12) {
        continue;
      }
      ctx.strokeStyle = `rgba(54, 31, 20, ${0.2 - index * 0.04})`;
      ctx.lineWidth = Math.max(3, (14 - index * 2.5) * zoom);
      ctx.beginPath();
      ctx.arc(
        centerX,
        centerY,
        radius,
        Math.PI * (0.16 + index * 0.08) + Math.sin(time * 0.05 + index) * 0.01,
        Math.PI * (0.84 - index * 0.06),
      );
      ctx.stroke();
    }

    for (let index = 0; index < 26; index += 1) {
      const h1 = ((index * 73 + 19) % 100) / 100;
      const h2 = ((index * 37 + 51) % 100) / 100;
      const offset = (h1 - 0.5) * 2.3;
      const radius = (PLANET_RADIUS - 185 - h2 * 150) * zoom;
      if (radius <= 20) {
        continue;
      }
      const theta = this.view.angle + offset;
      const px = centerX + Math.sin(theta) * radius;
      const py = centerY - Math.cos(theta) * radius;
      if (px < -40 || px > this.width + 40 || py > this.height + 40) {
        continue;
      }
      const size = (5 + h2 * 9) * zoom;
      const tone = index % 3;
      ctx.fillStyle =
        tone === 0
          ? 'rgba(60, 37, 25, 0.34)'
          : tone === 1
            ? 'rgba(92, 62, 42, 0.36)'
            : 'rgba(46, 28, 19, 0.26)';
      ctx.beginPath();
      ctx.ellipse(px, py, size * 1.45, size * 0.9, offset + h1 * 2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 224, 176, 0.09)';
      ctx.beginPath();
      ctx.ellipse(px - size * 0.3, py - size * 0.32, size * 0.62, size * 0.3, offset, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawSunRewards(ctx: CanvasRenderingContext2D, sim: Simulation, time: number): void {
    if (sim.rewards.length === 0) {
      return;
    }
    const zoom = this.view.zoom;
    for (const reward of sim.rewards) {
      const base = this.view.surfacePoint(reward.angle, reward.altitude);
      const fadeIn = clamp01(reward.age / 0.3);
      const remaining = reward.ttl - reward.age;
      const fadeOut = remaining < 1.2 ? clamp01(remaining / 1.2) : 1;
      const blink = remaining < 4 ? 0.65 + 0.35 * Math.sin(time * 9 + reward.wobble) : 1;
      const bob = Math.sin(time * 2.6 + reward.wobble) * 5;
      const radius = Math.max(14, 18 * zoom) * (0.6 + 0.4 * fadeIn);
      const scale = 1 + Math.sin(time * 4 + reward.wobble) * 0.05;

      ctx.save();
      ctx.globalAlpha = fadeIn * fadeOut * blink;
      drawRewardSun(ctx, base.x, base.y + bob, radius * scale, time, reward.wobble);
      ctx.restore();
    }
  }

  private drawTileColumn(ctx: CanvasRenderingContext2D, sim: Simulation, tile: Tile): void {
    const startAngle = tile.index * TILE_ANGLE;
    const samples = 4;
    const surface: SurfaceSample[] = [];
    const inner: SurfaceSample[] = [];
    for (let step = 0; step <= samples; step += 1) {
      const t = step / samples;
      const angle = startAngle + t * TILE_ANGLE;
      const h0 = sim.world.boundaryHeight(tile.index);
      const h2 = sim.world.boundaryHeight(tile.index + 1);
      const h1 = tile.height;
      const inv = 1 - t;
      const height = inv * inv * h0 + 2 * inv * t * h1 + t * t * h2;
      surface.push(this.view.surfacePoint(angle, height));
      inner.push(this.view.surfacePoint(angle, -150));
    }

    const info = TERRAIN_INFO[tile.terrain];
    ctx.beginPath();
    ctx.moveTo(surface[0].x, surface[0].y);
    for (let index = 1; index < surface.length; index += 1) {
      ctx.lineTo(surface[index].x, surface[index].y);
    }
    for (let index = inner.length - 1; index >= 0; index -= 1) {
      ctx.lineTo(inner[index].x, inner[index].y);
    }
    ctx.closePath();
    ctx.fillStyle = info.earth;
    ctx.fill();
  }

  private drawTileRibbon(
    ctx: CanvasRenderingContext2D,
    sim: Simulation,
    tile: Tile,
    time: number,
  ): void {
    const startAngle = tile.index * TILE_ANGLE;
    const samples = 4;
    const ribbon: SurfaceSample[] = [];
    const shadow: SurfaceSample[] = [];
    const top: SurfaceSample[] = [];
    const zoom = this.view.zoom;
    const h0 = sim.world.boundaryHeight(tile.index);
    const h2 = sim.world.boundaryHeight(tile.index + 1);
    const h1 = tile.height;

    for (let step = 0; step <= samples; step += 1) {
      const t = step / samples;
      const angle = startAngle + t * TILE_ANGLE;
      const inv = 1 - t;
      const height = inv * inv * h0 + 2 * inv * t * h1 + t * t * h2;
      ribbon.push(this.view.surfacePoint(angle, height - 12));
      shadow.push(this.view.surfacePoint(angle, height - 25));
      top.push(this.view.surfacePoint(angle, height));
    }

    const info = TERRAIN_INFO[tile.terrain];
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(shadow[0].x, shadow[0].y);
    for (let index = 1; index < shadow.length; index += 1) {
      ctx.lineTo(shadow[index].x, shadow[index].y);
    }
    ctx.strokeStyle = 'rgba(45, 26, 16, 0.26)';
    ctx.lineWidth = Math.max(3, 7 * zoom);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(ribbon[0].x, ribbon[0].y);
    for (let index = 1; index < ribbon.length; index += 1) {
      ctx.lineTo(ribbon[index].x, ribbon[index].y);
    }
    ctx.strokeStyle = info.color;
    ctx.lineWidth = Math.max(8, 24 * zoom);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(top[0].x, top[0].y);
    for (let index = 1; index < top.length; index += 1) {
      ctx.lineTo(top[index].x, top[index].y);
    }
    ctx.strokeStyle = info.accent;
    ctx.lineWidth = Math.max(1.4, 3.8 * zoom);
    ctx.globalAlpha = 0.92;
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (tile.terrain === TerrainType.Water) {
      for (let ripple = 0; ripple < 2; ripple += 1) {
        const phase = (time * 0.3 + tile.index * 0.13 + ripple * 0.45) % 1;
        const startA = startAngle + TILE_ANGLE * (0.1 + phase * 0.34 + ripple * 0.12);
        const endA = Math.min(startAngle + TILE_ANGLE * 0.9, startA + TILE_ANGLE * 0.28);
        if (endA <= startA) {
          continue;
        }
        const start = this.view.surfacePoint(startA, tile.height - 3);
        const end = this.view.surfacePoint(endA, tile.height - 3);
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.46 - ripple * 0.16})`;
        ctx.lineWidth = Math.max(1, 2.4 * zoom);
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
      }
    }

    if (tile.wet > 0.05) {
      ctx.beginPath();
      ctx.moveTo(top[0].x, top[0].y);
      for (let index = 1; index < top.length; index += 1) {
        ctx.lineTo(top[index].x, top[index].y);
      }
      ctx.strokeStyle = `rgba(255,255,255,${tile.wet * 0.42})`;
      ctx.lineWidth = Math.max(1, 3.4 * zoom);
      ctx.stroke();
    }

    if (tile.sunlit > 0.05) {
      ctx.beginPath();
      ctx.moveTo(top[0].x, top[0].y);
      for (let index = 1; index < top.length; index += 1) {
        ctx.lineTo(top[index].x, top[index].y);
      }
      ctx.strokeStyle = `rgba(255,236,150,${tile.sunlit * 0.55})`;
      ctx.lineWidth = Math.max(1, 3.8 * zoom);
      ctx.stroke();
    }
  }

  private drawGroundHighlights(
    ctx: CanvasRenderingContext2D,
    sim: Simulation,
    state: RenderState,
    time: number,
  ): void {
    const selection = state.selection;
    if (selection && selection.kind === 'tile') {
      const tile = sim.world.getTile(selection.tileIndex);
      this.drawArcBand(
        ctx,
        sim,
        tileCenterAngle(tile.index),
        TILE_ANGLE * 0.5,
        'rgba(255, 241, 190, 0.28)',
        '#fff4c9',
        Math.max(2, 3 * this.view.zoom),
        5,
        20,
      );
    }
    if (state.hover && state.hover.kind === 'tile') {
      const tile = sim.world.getTile(state.hover.tileIndex);
      this.drawArcBand(
        ctx,
        sim,
        tileCenterAngle(tile.index),
        TILE_ANGLE * 0.5,
        'rgba(255, 255, 255, 0.16)',
        'rgba(255, 250, 224, 0.9)',
        Math.max(1.5, 2.2 * this.view.zoom),
        5,
        18,
      );
    }
    void time;
  }

  private drawGroundEffects(ctx: CanvasRenderingContext2D, sim: Simulation, time: number): void {
    for (const effect of sim.state.effects) {
      if (effect.type === 'lightning') {
        continue;
      }
      const def = POWER_DEFS[effect.type];
      const alpha = Math.min(1, effect.elapsed / 0.35) * Math.min(1, (effect.duration - effect.elapsed) / 0.5 + 0.2);
      const pulse = 0.08 + 0.035 * Math.sin(time * 3 + effect.id);
      this.drawArcBand(
        ctx,
        sim,
        effect.centerAngle,
        effect.radiusTiles * TILE_ANGLE,
        rgba(def.color, alpha * pulse),
        rgba(def.color, alpha * 0.5),
        Math.max(1.2, 2 * this.view.zoom),
        4,
        18,
      );
    }
  }

  private drawArcBand(
    ctx: CanvasRenderingContext2D,
    sim: Simulation,
    centerAngle: number,
    halfAngle: number,
    fillColor: string,
    strokeColor: string,
    lineWidth: number,
    outerOffset: number,
    thickness: number,
    dashed = false,
  ): void {
    const samples = Math.max(8, Math.ceil(halfAngle / 0.07) * 2);
    const outer: SurfaceSample[] = [];
    const inner: SurfaceSample[] = [];
    for (let index = 0; index <= samples; index += 1) {
      const angle = centerAngle - halfAngle + (index / samples) * halfAngle * 2;
      const height = sim.world.heightAtAngle(angle);
      outer.push(this.view.surfacePoint(angle, height + outerOffset));
      inner.push(this.view.surfacePoint(angle, height + outerOffset - thickness));
    }
    ctx.beginPath();
    ctx.moveTo(outer[0].x, outer[0].y);
    for (let index = 1; index < outer.length; index += 1) {
      ctx.lineTo(outer[index].x, outer[index].y);
    }
    for (let index = inner.length - 1; index >= 0; index -= 1) {
      ctx.lineTo(inner[index].x, inner[index].y);
    }
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(outer[0].x, outer[0].y);
    for (let index = 1; index < outer.length; index += 1) {
      ctx.lineTo(outer[index].x, outer[index].y);
    }
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (dashed) {
      ctx.setLineDash([Math.max(4, 7 * this.view.zoom), Math.max(4, 6 * this.view.zoom)]);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawTileDetails(
    ctx: CanvasRenderingContext2D,
    sim: Simulation,
    tile: Tile,
    time: number,
  ): void {
    if (tile.fire > 0) {
      this.drawFire(ctx, sim, tile, time);
      return;
    }
    if (tile.buildingId !== null) {
      return;
    }
    this.drawGroundCover(ctx, sim, tile, time);
    if (tile.plant === 'none') {
      return;
    }
    const center = tileCenterAngle(tile.index);
    const t = this.view.localTransform(center, sim.world.heightAtAngle(center));
    const zoom = this.view.zoom;
    const growth = clamp(tile.plantGrowth, 0.15, 1);

    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.rotation);
    ctx.scale(zoom, zoom);
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#20372a';
    ctx.beginPath();
    ctx.ellipse(0, 0, tile.plant === 'tree' ? 19 : 10, 4.5, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;

    if (tile.plant === 'tree') {
      const sway = Math.sin(time * 1.1 + tile.plantSeed * 8) * 0.045;
      ctx.rotate(sway);
      const scale = 0.62 + growth * 0.68;
      ctx.scale(scale, scale);
      fillRounded(ctx, -5, -34, 10, 34, 3.5, '#8a5a3a');
      fillRounded(ctx, -3, -34, 3.6, 34, 1.8, '#a8744c');
      fillRounded(ctx, -9, -5, 8, 5, 2, '#8a5a3a');
      fillRounded(ctx, 1, -5, 8, 5, 2, '#8a5a3a');
      const greenIndex = Math.floor(tile.plantSeed * 3) % 3;
      const green = ['#4c9a52', '#5cae5c', '#6bbd66'][greenIndex];
      const light = ['#73c46e', '#85d27a', '#96df85'][greenIndex];
      ctx.fillStyle = shade(green, 0.86);
      ctx.beginPath();
      ctx.arc(0, -40, 19, 0, TAU);
      ctx.arc(-15, -29, 14, 0, TAU);
      ctx.arc(15, -29, 14, 0, TAU);
      ctx.arc(0, -24, 15, 0, TAU);
      ctx.fill();
      ctx.fillStyle = green;
      ctx.beginPath();
      ctx.arc(0, -44, 15, 0, TAU);
      ctx.arc(-11, -34, 11, 0, TAU);
      ctx.arc(11, -35, 11, 0, TAU);
      ctx.fill();
      ctx.fillStyle = light;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(-5, -49, 8, 0, TAU);
      ctx.arc(7, -43, 6, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (tile.plantSeed > 0.55) {
        const fruits = ['#ff8a5c', '#ffd15c', '#ff9fb2'];
        ctx.fillStyle = fruits[Math.floor(tile.plantSeed * 7) % 3];
        for (let fruit = 0; fruit < 4; fruit += 1) {
          const fruitAngle = fruit * 1.6 + tile.plantSeed * 5;
          ctx.beginPath();
          ctx.arc(Math.cos(fruitAngle) * 12, -36 + Math.sin(fruitAngle) * 9, 2.7, 0, TAU);
          ctx.fill();
        }
      }
    } else if (tile.plant === 'flower') {
      const scale = 0.55 + growth * 0.62;
      ctx.scale(scale, scale);
      ctx.fillStyle = '#5fae5a';
      ctx.beginPath();
      ctx.ellipse(-5, -5, 5, 2.4, -0.5, 0, TAU);
      ctx.ellipse(5, -6, 5, 2.4, 0.5, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#4e9a4f';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-2, -9, 1, -19);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(3, -3);
      ctx.quadraticCurveTo(6, -8, 8, -12);
      ctx.stroke();
      const petals = ['#ff9fb2', '#ffd76a', '#c6a8ff', '#fff1d6'][Math.floor(tile.plantSeed * 4) % 4];
      const drawBloom = (cx: number, cy: number, radius: number): void => {
        ctx.fillStyle = petals;
        for (let index = 0; index < 5; index += 1) {
          const angle = (index / 5) * TAU + tile.plantSeed * 2;
          ctx.beginPath();
          ctx.arc(
            cx + Math.cos(angle) * radius * 1.25,
            cy + Math.sin(angle) * radius * 1.25,
            radius * 0.95,
            0,
            TAU,
          );
          ctx.fill();
        }
        ctx.fillStyle = '#f2b233';
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.72, 0, TAU);
        ctx.fill();
      };
      drawBloom(1, -21, 3.6);
      drawBloom(8.5, -13.5, 2.7);
    } else {
      const scale = 0.62 + growth * 0.58;
      ctx.scale(scale, scale);
      ctx.lineCap = 'round';
      for (let index = -3; index <= 3; index += 1) {
        const sway = Math.sin(time * 1.6 + tile.plantSeed * 10 + index) * 1.7;
        const bladeHeight =
          11 + (Math.abs(index) % 2 === 0 ? 4 : 1) + (index === 0 ? 3 : 0);
        ctx.strokeStyle = index % 2 === 0 ? '#58ad54' : '#78c766';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(index * 2.9, 0);
        ctx.quadraticCurveTo(
          index * 3.5 + sway * 0.5,
          -bladeHeight * 0.55,
          index * 4 + sway,
          -bladeHeight,
        );
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawGroundCover(
    ctx: CanvasRenderingContext2D,
    sim: Simulation,
    tile: Tile,
    time: number,
  ): void {
    const terrain = tile.terrain;
    if (
      terrain !== TerrainType.Grass &&
      terrain !== TerrainType.Soil &&
      terrain !== TerrainType.Dry &&
      terrain !== TerrainType.Rock
    ) {
      return;
    }
    const zoom = this.view.zoom;
    const offsets = [-0.34, -0.19, 0.17, 0.33];

    if (terrain === TerrainType.Rock) {
      for (let index = 0; index < 2; index += 1) {
        const hash = ((tile.index * 97 + index * 311 + 7) % 100) / 100;
        const angle = tile.index * TILE_ANGLE + (0.24 + index * 0.5) * TILE_ANGLE;
        const t = this.view.localTransform(angle, sim.world.heightAtAngle(angle));
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(t.rotation);
        ctx.scale(zoom, zoom);
        const size = 5 + hash * 5;
        ctx.fillStyle = index % 2 === 0 ? '#6f7c89' : '#8794a1';
        ctx.beginPath();
        ctx.moveTo(-size, 0);
        ctx.quadraticCurveTo(-size * 0.7, -size * 0.95, 0, -size * 1.05);
        ctx.quadraticCurveTo(size * 0.85, -size * 0.8, size, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath();
        ctx.ellipse(-size * 0.25, -size * 0.6, size * 0.35, size * 0.16, -0.4, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      return;
    }

    for (let index = 0; index < offsets.length; index += 1) {
      const hash = ((tile.index * 131 + index * 977 + 17) % 1000) / 1000;
      const angle = tile.index * TILE_ANGLE + (0.5 + offsets[index]) * TILE_ANGLE;
      const t = this.view.localTransform(angle, sim.world.heightAtAngle(angle));
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rotation);
      ctx.scale(zoom, zoom);
      if (terrain === TerrainType.Grass && hash > 0.74) {
        const petalColors = ['#fff6d6', '#ffd76a', '#ffb3c7', '#d9c8ff'];
        const petal = petalColors[tile.index % petalColors.length];
        const stemHeight = 5 + hash * 2.5;
        ctx.strokeStyle = '#4f9a4f';
        ctx.lineWidth = 1.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -stemHeight);
        ctx.stroke();
        ctx.fillStyle = petal;
        for (let petalIndex = 0; petalIndex < 5; petalIndex += 1) {
          const petalAngle = (petalIndex / 5) * TAU;
          ctx.beginPath();
          ctx.arc(
            Math.cos(petalAngle) * 2.2,
            -stemHeight - 1 + Math.sin(petalAngle) * 2.2,
            1.7,
            0,
            TAU,
          );
          ctx.fill();
        }
        ctx.fillStyle = '#ffd15c';
        ctx.beginPath();
        ctx.arc(0, -stemHeight - 1, 1.3, 0, TAU);
        ctx.fill();
      } else {
        const sway = Math.sin(time * 1.8 + tile.index * 0.7 + index) * 1.3;
        const height = 4.5 + hash * 4.5;
        ctx.strokeStyle =
          terrain === TerrainType.Dry
            ? 'rgba(170, 140, 78, 0.85)'
            : index % 2 === 0
              ? '#4fa84f'
              : '#69bf5a';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        for (let blade = -1; blade <= 1; blade += 1) {
          ctx.beginPath();
          ctx.moveTo(blade * 2.1, 0);
          ctx.quadraticCurveTo(
            blade * 2.8 + sway * 0.4,
            -height * 0.55,
            blade * 3.4 + sway,
            -height - (blade === 0 ? 1.8 : 0),
          );
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  private drawFire(
    ctx: CanvasRenderingContext2D,
    sim: Simulation,
    tile: Tile,
    time: number,
  ): void {
    const center = tileCenterAngle(tile.index);
    const t = this.view.localTransform(center, sim.world.heightAtAngle(center));
    const zoom = this.view.zoom;
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.rotation);
    ctx.scale(zoom, zoom);
    const glow = ctx.createRadialGradient(0, -16, 2, 0, -16, 38);
    glow.addColorStop(0, 'rgba(255,170,70,0.55)');
    glow.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -16, 38, 0, TAU);
    ctx.fill();

    const flames = [
      { x: -12, h: 22, w: 11, color: '#ff8a3c' },
      { x: 11, h: 20, w: 10, color: '#ff9c45' },
      { x: 0, h: 34, w: 14, color: '#ffb347' },
    ];
    for (let index = 0; index < flames.length; index += 1) {
      const flame = flames[index];
      const flicker = Math.sin(time * 12 + index * 2.1 + tile.plantSeed * 9);
      const height = flame.h * (0.6 + tile.fire * 0.55) * (1 + flicker * 0.12);
      ctx.fillStyle = flame.color;
      ctx.beginPath();
      ctx.moveTo(flame.x - flame.w * 0.5, 0);
      ctx.quadraticCurveTo(flame.x - flame.w * 0.7, -height * 0.5, flame.x + flicker * 2, -height);
      ctx.quadraticCurveTo(flame.x + flame.w * 0.7, -height * 0.5, flame.x + flame.w * 0.5, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#ffe28a';
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.quadraticCurveTo(-7, -9, 0, -17 + Math.sin(time * 14) * 2);
    ctx.quadraticCurveTo(7, -9, 5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawBuildings(
    ctx: CanvasRenderingContext2D,
    sim: Simulation,
    state: RenderState,
    time: number,
  ): void {
    const buildings = [...sim.state.buildings].sort((a, b) => {
      const alphaA = wrapAngle(tileCenterAngle(a.tileIndex) - this.view.angle);
      const alphaB = wrapAngle(tileCenterAngle(b.tileIndex) - this.view.angle);
      return alphaA - alphaB;
    });

    const draggedId = state.buildingDrag?.buildingId ?? null;
    for (const building of buildings) {
      if (building.id === draggedId) {
        continue;
      }
      const center = tileCenterAngle(building.tileIndex);
      const alpha = wrapAngle(center - this.view.angle);
      if (Math.abs(alpha) > 1.62) {
        continue;
      }
      const selected =
        (state.selection?.kind === 'building' && state.selection.buildingId === building.id) ||
        (state.hover?.kind === 'building' && state.hover.buildingId === building.id);
      const tile = sim.world.getTile(building.tileIndex);
      const t = this.view.localTransform(center, sim.world.heightAtAngle(center));
      if (t.x < -140 || t.x > this.width + 140) {
        continue;
      }
      const worshipers = building.type === 'altar' ? sim.followers.countWorshipers(building.id) : 0;

      const artScale = BUILDING_ART_SCALE[building.type];
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rotation);
      ctx.scale(this.view.zoom, this.view.zoom);
      if (selected) {
        this.drawSelectionGlow(ctx, building.type === 'altar' ? 48 : 42, time);
      }
      const pop = 1 + Math.sin(clamp01(building.anim) * Math.PI) * 0.14;
      ctx.scale(pop * artScale, pop * artScale);
      const waterSide = sim.world.waterSideAt(building.tileIndex);
      const raining =
        building.type === 'fountain' && sim.buildings.isRainingAt(center);
      drawBuildingArt(ctx, building, tile, time, worshipers, { waterSide, raining });
      ctx.restore();

      if (building.type === 'altar') {
        const labelPoint = this.view.surfacePoint(
          center,
          sim.world.heightAtAngle(center) + 150,
        );
        if (
          labelPoint.x > -80 &&
          labelPoint.x < this.width + 80 &&
          labelPoint.y > -30 &&
          labelPoint.y < this.height + 30
        ) {
          drawAltarLabel(ctx, labelPoint.x, labelPoint.y, building.level, time);
        }
      }
    }

    const preview = state.preview;
    if (preview && preview.kind === 'build' && preview.buildingType) {
      const buildingType = preview.buildingType;
      const tile = sim.world.getTile(preview.tileIndex);
      const center = tileCenterAngle(preview.tileIndex);
      const color = preview.valid ? '#5fcf8a' : '#ef7c6b';
      this.drawArcBand(
        ctx,
        sim,
        center,
        TILE_ANGLE * 0.5,
        rgba(color, 0.3),
        color,
        Math.max(2, 3 * this.view.zoom),
        5,
        20,
      );
      const t = this.view.localTransform(center, sim.world.heightAtAngle(center));
      const ghost: Building = {
        id: -1,
        type: buildingType,
        tileIndex: preview.tileIndex,
        level: 1,
        crop: 0.75,
        power: 1,
        harvestTimer: 0,
        blessTimer: 0,
        anim: 1,
      };
      const artScale = BUILDING_ART_SCALE[buildingType];
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rotation);
      ctx.scale(this.view.zoom * artScale, this.view.zoom * artScale);
      ctx.globalAlpha = preview.valid ? 0.62 : 0.42;
      drawBuildingArt(ctx, ghost, tile, time, 0, {
        waterSide: sim.world.waterSideAt(preview.tileIndex),
        raining: false,
      });
      ctx.globalAlpha = 1;
      const markY = -(BUILDING_DEFS[buildingType].hitHeight / artScale + 14);
      this.drawTileMarker(ctx, preview.valid, color, markY);
      ctx.restore();
    }

    const drag = state.buildingDrag;
    if (drag) {
      const building = sim.buildings.getById(drag.buildingId);
      if (building) {
        const tileIndex = drag.tileIndex;
        const tile = sim.world.getTile(tileIndex);
        const center = tileCenterAngle(tileIndex);
        const color = drag.valid ? '#5fcf8a' : '#ef7c6b';
        this.drawArcBand(
          ctx,
          sim,
          center,
          TILE_ANGLE * 0.5,
          rgba(color, 0.3),
          color,
          Math.max(2, 3 * this.view.zoom),
          5,
          20,
        );
        const t = this.view.localTransform(center, sim.world.heightAtAngle(center));
        const artScale = BUILDING_ART_SCALE[building.type];
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(t.rotation);
        ctx.scale(this.view.zoom * artScale, this.view.zoom * artScale);
        ctx.globalAlpha = drag.valid ? 0.66 : 0.42;
        const worshipers =
          building.type === 'altar' ? sim.followers.countWorshipers(building.id) : 0;
        drawBuildingArt(ctx, building, tile, time, worshipers, {
          waterSide: sim.world.waterSideAt(tileIndex),
          raining: building.type === 'fountain' && sim.buildings.isRainingAt(center),
        });
        ctx.globalAlpha = 1;
        const markY = -(BUILDING_DEFS[building.type].hitHeight / artScale + 14);
        this.drawTileMarker(ctx, drag.valid, color, markY);
        ctx.restore();
      }
    }
  }

  private drawTileMarker(
    ctx: CanvasRenderingContext2D,
    valid: boolean,
    color: string,
    markY: number,
  ): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, markY, 10, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (valid) {
      ctx.moveTo(-4.5, markY);
      ctx.lineTo(-1.2, markY + 3.6);
      ctx.lineTo(5, markY - 3.8);
    } else {
      ctx.moveTo(-4, markY - 4);
      ctx.lineTo(4, markY + 4);
      ctx.moveTo(4, markY - 4);
      ctx.lineTo(-4, markY + 4);
    }
    ctx.stroke();
  }

  private drawSelectionGlow(ctx: CanvasRenderingContext2D, radius: number, time: number): void {
    const pulse = 0.75 + 0.25 * Math.sin(time * 4);
    ctx.save();
    ctx.globalAlpha = 0.38 * pulse;
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.ellipse(0, 1, radius, radius * 0.3, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255, 246, 214, 0.95)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 1, radius, radius * 0.3, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  private drawFollowers(
    ctx: CanvasRenderingContext2D,
    sim: Simulation,
    state: RenderState,
    time: number,
  ): void {
    const followers = [...sim.state.followers].sort(
      (a, b) =>
        wrapAngle(tileCenterAngle(tileIndexAtAngle(a.angle)) - this.view.angle) -
        wrapAngle(tileCenterAngle(tileIndexAtAngle(b.angle)) - this.view.angle),
    );

    for (const follower of followers) {
      const alpha = wrapAngle(follower.angle - this.view.angle);
      if (Math.abs(alpha) > 1.55) {
        continue;
      }
      const selected =
        (state.selection?.kind === 'follower' && state.selection.followerId === follower.id) ||
        (state.hover?.kind === 'follower' && state.hover.followerId === follower.id);
      const groundAltitude = sim.world.heightAtAngle(follower.angle);
      const groundT = this.view.localTransform(follower.angle, groundAltitude);
      if (groundT.x < -90 || groundT.x > this.width + 90) {
        continue;
      }
      const zoom = this.view.zoom;

      if (follower.held) {
        ctx.save();
        ctx.translate(groundT.x, groundT.y);
        ctx.rotate(groundT.rotation);
        ctx.scale(zoom, zoom);
        const shadowScale = Math.max(0.55, 1 - follower.heldLift / 180);
        ctx.fillStyle = 'rgba(20, 42, 36, 0.2)';
        ctx.beginPath();
        ctx.ellipse(0, 1, 14 * shadowScale, 4.4 * shadowScale, 0, 0, TAU);
        ctx.fill();
        ctx.restore();

        const lifted = this.view.localTransform(
          follower.angle,
          groundAltitude + 22 + follower.heldLift,
        );
        ctx.save();
        ctx.translate(lifted.x, lifted.y);
        ctx.rotate(lifted.rotation + Math.sin(time * 7 + follower.seed * 9) * 0.07);
        ctx.scale(zoom, zoom);
        ctx.save();
        ctx.scale(follower.facing >= 0 ? 1 : -1, 1);
        drawFollowerBody(ctx, follower, time, false);
        ctx.restore();
        drawFollowerOverlays(ctx, follower, time, selected);
        ctx.restore();
        continue;
      }

      const t = groundT;
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rotation);
      ctx.scale(zoom, zoom);

      if (selected) {
        this.drawFollowerSelection(ctx, time);
      }
      const spawnScale = 0.4 + clamp01(follower.spawnAnim) * 0.6 + Math.sin(clamp01(follower.spawnAnim) * Math.PI) * 0.12;

      ctx.save();
      ctx.scale(follower.facing >= 0 ? spawnScale : -spawnScale, spawnScale);
      drawFollowerBody(ctx, follower, time);
      ctx.restore();

      drawFollowerOverlays(ctx, follower, time, selected);
      ctx.restore();
    }
  }

  private drawFollowerSelection(ctx: CanvasRenderingContext2D, time: number): void {
    const pulse = 0.8 + 0.2 * Math.sin(time * 4.5);
    ctx.save();
    ctx.globalAlpha = 0.35 * pulse;
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.ellipse(0, 1, 24, 8, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255, 248, 220, 0.95)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 1, 24, 8, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  private drawEffectOverlays(ctx: CanvasRenderingContext2D, sim: Simulation, time: number): void {
    for (const effect of sim.state.effects) {
      const isLightning = effect.type === 'lightning';
      const alphaIn = isLightning ? 1 : Math.min(1, effect.elapsed / 0.35);
      const alphaOut = Math.min(
        1,
        Math.max(0, (effect.duration - effect.elapsed) / (isLightning ? 0.4 : 0.5)),
      );
      const alpha = clamp01(Math.min(alphaIn, alphaOut + (isLightning ? 0 : 0.15)));
      const anchor = this.view.localTransform(effect.centerAngle, 0);
      const zoom = this.view.zoom;

      if (effect.type === 'rain') {
        ctx.save();
        ctx.translate(anchor.x, anchor.y);
        ctx.rotate(anchor.rotation);
        ctx.scale(zoom, zoom);
        ctx.globalAlpha = alpha;
        const bob = Math.sin(time * 1.8 + effect.seed * 6) * 5;
        ctx.translate(0, -214 + bob);
        drawCloudPuff(ctx, '#7f9bb8', '#a8c0d6', 1.12);
        ctx.restore();
      } else if (effect.type === 'sunlight') {
        const radiusWorld = effect.radiusTiles * TILE_ARC;
        ctx.save();
        ctx.translate(anchor.x, anchor.y);
        ctx.rotate(anchor.rotation);
        ctx.scale(zoom, zoom);
        ctx.globalAlpha = alpha;
        const beam = ctx.createLinearGradient(0, -250, 0, 0);
        beam.addColorStop(0, 'rgba(255, 226, 140, 0.28)');
        beam.addColorStop(1, 'rgba(255, 226, 140, 0.02)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(-26, -236);
        ctx.lineTo(26, -236);
        ctx.lineTo(radiusWorld * 0.92, 0);
        ctx.lineTo(-radiusWorld * 0.92, 0);
        ctx.closePath();
        ctx.fill();

        const bob = Math.sin(time * 2 + effect.seed * 5) * 5;
        ctx.translate(0, -252 + bob);
        ctx.rotate(time * 0.25);
        const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 70);
        glow.addColorStop(0, 'rgba(255, 230, 150, 0.55)');
        glow.addColorStop(1, 'rgba(255, 230, 150, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 70, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 214, 110, 0.9)';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        for (let index = 0; index < 12; index += 1) {
          const angle = (index / 12) * TAU;
          const inner = 30 + (index % 2) * 4;
          const outer = 44 + (index % 2) * 8;
          ctx.beginPath();
          ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
          ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
          ctx.stroke();
        }
        ctx.fillStyle = '#ffd66e';
        ctx.beginPath();
        ctx.arc(0, 0, 25, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff1b8';
        ctx.beginPath();
        ctx.arc(-6, -6, 12, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (effect.type === 'bless') {
        const center = this.view.surfacePoint(
          effect.centerAngle,
          sim.world.heightAtAngle(effect.centerAngle) + 70,
        );
        const radius = Math.max(80, effect.radiusTiles * TILE_ARC * zoom * 1.05);
        const glow = ctx.createRadialGradient(center.x, center.y, 4, center.x, center.y, radius);
        glow.addColorStop(0, `rgba(255, 220, 150, ${0.2 * alpha})`);
        glow.addColorStop(0.6, `rgba(255, 180, 150, ${0.08 * alpha})`);
        glow.addColorStop(1, 'rgba(255, 180, 150, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(center.x, center.y, radius, 0, TAU);
        ctx.fill();
      } else {
        this.drawLightning(ctx, effect, alpha, time);
      }
    }
  }

  private drawLightning(
    ctx: CanvasRenderingContext2D,
    effect: ActiveEffect,
    alpha: number,
    time: number,
  ): void {
    const simAngle = effect.centerAngle;
    const anchor = this.view.localTransform(simAngle, 0);
    const zoom = this.view.zoom;
    const boltAlpha =
      effect.elapsed < 0.6 ? 1 : Math.max(0.2, 1 - (effect.elapsed - 0.6) / 0.35);
    ctx.save();
    ctx.translate(anchor.x, anchor.y);
    ctx.rotate(anchor.rotation);
    ctx.scale(zoom, zoom);
    ctx.globalAlpha = alpha;

    ctx.save();
    ctx.translate(0, -224 + Math.sin(time * 14) * 2);
    drawCloudPuff(ctx, '#4c5670', '#6e7a95', 1.24);
    ctx.restore();

    const flicker = effect.elapsed < 0.45 ? 1 : Math.max(0.5, 0.75 + Math.sin(effect.elapsed * 85) * 0.25);
    const groundY = -2;
    const topY = -204;
    const segments = 9;
    const points: Array<{ x: number; y: number }> = [{ x: 0, y: topY }];
    for (let index = 1; index < segments; index += 1) {
      const t = index / segments;
      points.push({
        x: (Math.random() * 2 - 1) * 16 * (1 - t * 0.4),
        y: topY + (groundY - topY) * t,
      });
    }
    points.push({ x: 0, y: groundY });

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.globalAlpha = alpha * boltAlpha * flicker;
    ctx.shadowColor = 'rgba(255, 240, 150, 0.98)';
    ctx.shadowBlur = 26;
    ctx.strokeStyle = '#ffe98a';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let index = 1; index < points.length; index += 1) {
      ctx.lineTo(points[index].x, points[index].y);
    }
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let index = 1; index < points.length; index += 1) {
      ctx.lineTo(points[index].x, points[index].y);
    }
    ctx.stroke();

    const branchStart = points[4];
    ctx.strokeStyle = '#fff3a6';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(branchStart.x, branchStart.y);
    ctx.lineTo(branchStart.x + 22, branchStart.y + 18);
    ctx.lineTo(branchStart.x + 30, branchStart.y + 34);
    ctx.moveTo(points[2].x, points[2].y);
    ctx.lineTo(points[2].x - 18, points[2].y + 20);
    ctx.stroke();

    const glow = ctx.createRadialGradient(0, groundY, 2, 0, groundY, 64);
    glow.addColorStop(0, 'rgba(255, 248, 190, 0.98)');
    glow.addColorStop(0.4, 'rgba(255, 220, 110, 0.55)');
    glow.addColorStop(1, 'rgba(255, 220, 110, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, groundY, 64, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  private drawPreview(
    ctx: CanvasRenderingContext2D,
    sim: Simulation,
    state: RenderState,
    time: number,
  ): void {
    const preview = state.preview;
    if (!preview) {
      return;
    }
    if (preview.kind === 'build') {
      return;
    }
    if (preview.kind === 'terrain') {
      const action = preview.terrainAction;
      if (!action) {
        return;
      }
      const terrainDef = TERRAIN_ACTION_DEFS[action];
      const color = preview.valid ? terrainDef.color : '#ef7c6b';
      const pulse = 0.7 + 0.3 * Math.sin(time * 4);
      const zoom = this.view.zoom;
      this.drawArcBand(
        ctx,
        sim,
        preview.angle,
        TILE_ANGLE * 0.5,
        rgba(color, 0.2 + 0.08 * pulse),
        rgba(color, 0.92),
        Math.max(2, 3 * zoom),
        5,
        20,
        !preview.valid,
      );
      const t = this.view.localTransform(preview.angle, sim.world.heightAtAngle(preview.angle));
      ctx.save();
      ctx.translate(t.x, t.y - 44 * zoom);
      const badgeRadius = Math.max(12, 16 * zoom);
      ctx.fillStyle = rgba(terrainDef.color, preview.valid ? 0.94 : 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, badgeRadius, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const arrow = badgeRadius * 0.48;
      ctx.beginPath();
      if (action === 'reclaim') {
        ctx.moveTo(0, arrow);
        ctx.lineTo(0, -arrow);
        ctx.moveTo(-arrow * 0.75, -arrow * 0.25);
        ctx.lineTo(0, -arrow);
        ctx.lineTo(arrow * 0.75, -arrow * 0.25);
      } else {
        ctx.moveTo(0, -arrow);
        ctx.lineTo(0, arrow);
        ctx.moveTo(-arrow * 0.75, arrow * 0.25);
        ctx.lineTo(0, arrow);
        ctx.lineTo(arrow * 0.75, arrow * 0.25);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }
    const power = preview.powerType;
    if (!power) {
      return;
    }
    const def = POWER_DEFS[power];
    if (power === 'lightning') {
      const center = tileCenterAngle(preview.tileIndex);
      this.drawArcBand(
        ctx,
        sim,
        center,
        TILE_ANGLE * 0.55,
        'rgba(255, 224, 102, 0.26)',
        '#f2c94c',
        Math.max(2, 3 * this.view.zoom),
        5,
        20,
      );
      const t = this.view.localTransform(center, sim.world.heightAtAngle(center));
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rotation);
      ctx.scale(this.view.zoom, this.view.zoom);
      ctx.strokeStyle = 'rgba(255, 246, 190, 0.95)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.ellipse(0, 2, 34, 10, 0, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.moveTo(2, -50);
      ctx.lineTo(-9, -28);
      ctx.lineTo(-1, -28);
      ctx.lineTo(-4, -12);
      ctx.lineTo(10, -36);
      ctx.lineTo(1, -36);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }

    const pulse = 0.65 + 0.35 * Math.sin(time * 4);
    this.drawArcBand(
      ctx,
      sim,
      preview.angle,
      def.radiusTiles * TILE_ANGLE,
      rgba(def.color, 0.16 + 0.05 * pulse),
      rgba(def.color, 0.85),
      Math.max(2, 2.8 * this.view.zoom),
      5,
      20,
      true,
    );
    const t = this.view.localTransform(preview.angle, sim.world.heightAtAngle(preview.angle));
    ctx.save();
    ctx.translate(t.x, t.y - 42 * this.view.zoom);
    ctx.fillStyle = rgba(def.color, 0.92);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(14, 18 * this.view.zoom), 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, sim: Simulation): void {
    const particles = sim.particles.particles;
    for (const particle of particles) {
      const alpha = clamp01(particle.life / Math.min(0.35, particle.maxLife));
      if (alpha <= 0) {
        continue;
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      this.drawParticle(ctx, particle);
      ctx.restore();
    }

    for (const ring of sim.particles.rings) {
      const alpha = clamp01(ring.life / ring.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.width;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, Math.max(0.1, ring.radius), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    for (const text of sim.particles.texts) {
      const alpha = clamp01(text.life / (text.maxLife * 0.45));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${text.size}px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 4;
      ctx.strokeText(text.text, text.x, text.y);
      ctx.fillStyle = text.color;
      ctx.fillText(text.text, text.x, text.y);
      ctx.restore();
    }
  }

  private drawParticle(ctx: CanvasRenderingContext2D, particle: Particle): void {
    ctx.fillStyle = particle.color;
    switch (particle.kind) {
      case 'drop':
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.rotation);
        ctx.beginPath();
        ctx.ellipse(0, 0, particle.size * 0.48, particle.size * 2.3, 0, 0, TAU);
        ctx.fill();
        break;
      case 'smoke':
        ctx.globalAlpha *= 0.55;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size * (1.5 - 0.5 * (particle.life / particle.maxLife)), 0, TAU);
        ctx.fill();
        break;
      case 'star':
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.rotation);
        drawStarShape(ctx, 0, 0, particle.size, particle.size * 0.42, 4);
        ctx.fill();
        break;
      case 'heart':
        drawHeartShape(ctx, particle.x, particle.y, particle.size * 1.25, particle.color);
        break;
      case 'confetti':
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.rotation);
        ctx.fillRect(-particle.size, -particle.size * 0.5, particle.size * 2, particle.size);
        break;
      case 'spark':
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, Math.max(0.6, particle.size * 0.55), 0, TAU);
        ctx.fill();
        if (particle.size > 3.4) {
          drawSparkle(ctx, particle.x, particle.y, particle.size * 1.15, particle.color);
        }
        break;
      default:
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, TAU);
        ctx.fill();
        break;
    }
  }

  private getLightningFlash(sim: Simulation, time: number): number {
    let flash = 0;
    for (const effect of sim.state.effects) {
      if (effect.type !== 'lightning') {
        continue;
      }
      if (effect.elapsed < 0.28) {
        const fade = 1 - effect.elapsed / 0.28;
        flash = Math.max(flash, fade * 0.55 + Math.sin(time * 90) * 0.03);
      }
    }
    return Math.max(0, flash);
  }
}

function drawRewardSun(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  time: number,
  wobble: number,
): void {
  ctx.save();
  ctx.translate(x, y);

  const glow = ctx.createRadialGradient(0, 0, radius * 0.2, 0, 0, radius * 2.6);
  glow.addColorStop(0, 'rgba(255, 224, 130, 0.62)');
  glow.addColorStop(0.5, 'rgba(255, 196, 90, 0.25)');
  glow.addColorStop(1, 'rgba(255, 196, 90, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 2.6, 0, TAU);
  ctx.fill();

  const pulse = (time * 0.85 + wobble * 0.3) % 1;
  ctx.strokeStyle = `rgba(255, 242, 196, ${(1 - pulse) * 0.75})`;
  ctx.lineWidth = Math.max(1.5, radius * 0.1);
  ctx.beginPath();
  ctx.arc(0, 0, radius * (1.15 + pulse * 0.7), 0, TAU);
  ctx.stroke();

  ctx.save();
  ctx.rotate(time * 0.65 + wobble);
  ctx.fillStyle = '#ffc857';
  const rays = 10;
  for (let index = 0; index < rays; index += 1) {
    const angle = (index / rays) * TAU;
    const inner = radius * 1.12;
    const outer = radius * (index % 2 === 0 ? 1.62 : 1.42);
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle - 0.14) * inner, Math.sin(angle - 0.14) * inner);
    ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
    ctx.lineTo(Math.cos(angle + 0.14) * inner, Math.sin(angle + 0.14) * inner);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const body = ctx.createRadialGradient(
    -radius * 0.32,
    -radius * 0.35,
    radius * 0.1,
    0,
    0,
    radius * 1.1,
  );
  body.addColorStop(0, '#fff6c9');
  body.addColorStop(0.45, '#ffd76a');
  body.addColorStop(1, '#f2a53a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 250, 225, 0.85)';
  ctx.lineWidth = Math.max(1.2, radius * 0.09);
  ctx.stroke();

  ctx.fillStyle = 'rgba(238, 124, 97, 0.55)';
  ctx.beginPath();
  ctx.arc(-radius * 0.46, radius * 0.16, radius * 0.16, 0, TAU);
  ctx.arc(radius * 0.46, radius * 0.16, radius * 0.16, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = '#7a4a1a';
  ctx.lineWidth = Math.max(1.2, radius * 0.1);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-radius * 0.32, radius * 0.02, radius * 0.17, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(radius * 0.32, radius * 0.02, radius * 0.17, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, radius * 0.12, radius * 0.24, 0.25, Math.PI - 0.25);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-radius * 0.34, -radius * 0.42, radius * 0.24, radius * 0.12, -0.5, 0, TAU);
  ctx.fill();

  drawSparkle(ctx, -radius * 1.35, -radius * 0.95, radius * 0.22, '#fff7d6');
  drawSparkle(ctx, radius * 1.3, radius * 0.75, radius * 0.18, '#fff7d6');
  ctx.restore();
}

interface BuildingArtOptions {
  waterSide?: -1 | 0 | 1;
  raining?: boolean;
}

function drawBuildingArt(
  ctx: CanvasRenderingContext2D,
  building: Building,
  tile: Tile,
  time: number,
  worshipers: number,
  options: BuildingArtOptions = {},
): void {
  switch (building.type) {
    case 'altar':
      drawAltar(ctx, building, time, worshipers);
      break;
    case 'farm':
      drawFarm(ctx, building, time);
      break;
    case 'orchard':
      drawOrchard(ctx, building, time);
      break;
    case 'house':
      drawHouse(ctx, building, time);
      break;
    case 'watchtower':
      drawWatchtower(ctx, building, time);
      break;
    case 'campfire':
      drawCampfire(ctx, building, time);
      break;
    case 'fountain':
      drawFountain(ctx, building, time, options.raining === true);
      break;
    case 'totem':
      drawTotem(ctx, building, time, worshipers);
      break;
    case 'dock':
      drawDock(ctx, building, time, options.waterSide ?? 0);
      break;
    case 'playground':
      drawPlayground(ctx, building, time);
      break;
    case 'crystal':
      drawCrystal(ctx, building, time);
      break;
    case 'windmill':
      drawWindmill(ctx, building, time);
      break;
    default:
      break;
  }
  void tile;
}

function drawAltar(
  ctx: CanvasRenderingContext2D,
  building: Building,
  time: number,
  worshipers: number,
): void {
  const level = building.level;
  ctx.fillStyle = 'rgba(24, 40, 36, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 38, 9, 0, 0, TAU);
  ctx.fill();

  const halo = ctx.createRadialGradient(0, -68, 4, 0, -68, 58);
  halo.addColorStop(0, 'rgba(126, 242, 228, 0.36)');
  halo.addColorStop(0.55, 'rgba(255, 220, 130, 0.15)');
  halo.addColorStop(1, 'rgba(126, 242, 228, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, -68, 58, 0, TAU);
  ctx.fill();

  if (worshipers > 0) {
    const pulse = 0.55 + 0.35 * Math.sin(time * 3.4);
    const glow = ctx.createRadialGradient(0, -52, 4, 0, -52, 74);
    glow.addColorStop(0, `rgba(255, 224, 130, ${0.35 * pulse})`);
    glow.addColorStop(1, 'rgba(255, 224, 130, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -52, 74, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 236, 170, ${0.35 + 0.3 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -2, 42 + pulse * 3, 11 + pulse, 0, 0, TAU);
    ctx.stroke();
  }

  fillRounded(ctx, -36, -12, 72, 13, 6, '#d8d0bd');
  fillRounded(ctx, -36, -12, 72, 4.5, 2.2, '#f4eede');
  ctx.strokeStyle = 'rgba(140, 128, 108, 0.35)';
  ctx.lineWidth = 1.2;
  for (let joint = -24; joint <= 24; joint += 12) {
    ctx.beginPath();
    ctx.moveTo(joint, -7.5);
    ctx.lineTo(joint + 2, -1.5);
    ctx.stroke();
  }
  fillRounded(ctx, -28, -20, 56, 9, 4.5, '#c8bfab');
  fillRounded(ctx, -28, -20, 56, 3, 1.5, '#e7e0cf');
  fillRounded(ctx, -11, -50, 22, 32, 5, '#d9d1be');
  fillRounded(ctx, -11, -50, 7, 32, 3.5, '#f2ecdb');
  ctx.strokeStyle = 'rgba(70, 210, 195, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -2, 34, 9, 0, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#279b90';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(1, -35, 6.5, 0.4, Math.PI * 1.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -35, 2.4, 0, TAU);
  ctx.fillStyle = '#279b90';
  ctx.fill();

  if (level >= 2) {
    fillRounded(ctx, -27, -34, 8, 17, 3, '#cfc6b2');
    fillRounded(ctx, 19, -34, 8, 17, 3, '#cfc6b2');
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath();
    ctx.arc(-23, -38, 3.2 + Math.sin(time * 5) * 0.4, 0, TAU);
    ctx.arc(23, -38, 3.2 + Math.sin(time * 5 + 1) * 0.4, 0, TAU);
    ctx.fill();
  }
  if (level >= 3) {
    ctx.fillStyle = '#ee7c61';
    ctx.beginPath();
    ctx.moveTo(-33, -11);
    ctx.lineTo(-38, -30);
    ctx.lineTo(-27, -19);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2f9d94';
    ctx.beginPath();
    ctx.moveTo(33, -11);
    ctx.lineTo(38, -30);
    ctx.lineTo(27, -19);
    ctx.closePath();
    ctx.fill();
  }
  if (level >= 4) {
    for (const side of [-1, 1] as const) {
      const bobA = Math.sin(time * 2.2 + side) * 4;
      const cx = side * 34;
      const cy = -58 + bobA;
      ctx.fillStyle = '#9fe9df';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 8);
      ctx.lineTo(cx + 5, cy);
      ctx.lineTo(cx, cy + 8);
      ctx.lineTo(cx - 5, cy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
  }
  if (level >= 5) {
    for (const side of [-1, 1] as const) {
      const flap = Math.sin(time * 2.6 + side * 0.6) * 2.2;
      ctx.fillStyle = 'rgba(255, 214, 107, 0.92)';
      ctx.beginPath();
      ctx.moveTo(side * 18, -40);
      ctx.quadraticCurveTo(side * 44, -56 - flap, side * 52, -84 - flap);
      ctx.quadraticCurveTo(side * 36, -72, side * 28, -62);
      ctx.quadraticCurveTo(side * 24, -52, side * 18, -40);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(201, 143, 31, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
  }

  const bob = Math.sin(time * 2 + 0.5) * 3.5;
  const crystalY = -68 + bob;
  const size = level >= 5 ? 21 : level === 4 ? 19 : level >= 3 ? 17 : level === 2 ? 15 : 13;
  const crystal = ctx.createLinearGradient(0, crystalY - size, 0, crystalY + size);
  crystal.addColorStop(0, '#d6fff8');
  crystal.addColorStop(0.5, '#67e1d6');
  crystal.addColorStop(1, '#2a9c95');
  ctx.fillStyle = crystal;
  ctx.beginPath();
  ctx.moveTo(0, crystalY - size);
  ctx.lineTo(size * 0.72, crystalY - size * 0.1);
  ctx.lineTo(0, crystalY + size);
  ctx.lineTo(-size * 0.72, crystalY - size * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.moveTo(0, crystalY - size + 3);
  ctx.lineTo(size * 0.3, crystalY - size * 0.15);
  ctx.lineTo(0, crystalY);
  ctx.closePath();
  ctx.fill();
  const moteCount = worshipers > 0 ? 5 : 3;
  for (let index = 0; index < moteCount; index += 1) {
    const angle = time * 1.4 + index * 2.1;
    drawSparkle(
      ctx,
      Math.cos(angle) * 26,
      crystalY + Math.sin(angle * 1.3) * 13,
      index % 2 === 0 ? 3.4 : 2.6,
      'rgba(255, 244, 200, 0.9)',
    );
  }
}

function drawFarm(ctx: CanvasRenderingContext2D, building: Building, time: number): void {
  const crop = clamp01(building.crop);
  const powered = building.power > 0.15;
  ctx.fillStyle = 'rgba(24, 40, 36, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 38, 9, 0, 0, TAU);
  ctx.fill();

  fillRounded(ctx, -36, -18, 72, 19, 7, '#8a5a3b');
  fillRounded(ctx, -34, -18, 68, 6.5, 3.2, '#b17c52');
  fillRounded(ctx, -32, -6, 64, 6, 3, '#774c32');
  ctx.strokeStyle = 'rgba(70, 42, 24, 0.38)';
  ctx.lineWidth = 1.5;
  for (let row = 0; row < 3; row += 1) {
    ctx.beginPath();
    ctx.moveTo(-30, -11.5 + row * 4.2);
    ctx.lineTo(30, -11.5 + row * 4.2);
    ctx.stroke();
  }

  ctx.strokeStyle = '#b98c60';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-33, -8);
  ctx.lineTo(-33, -31);
  ctx.moveTo(33, -8);
  ctx.lineTo(33, -31);
  ctx.moveTo(-16, -8);
  ctx.lineTo(-16, -25);
  ctx.moveTo(16, -8);
  ctx.lineTo(16, -25);
  ctx.stroke();
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-35, -24);
  ctx.lineTo(35, -24);
  ctx.moveTo(-35, -15.5);
  ctx.lineTo(-17, -15.5);
  ctx.moveTo(17, -15.5);
  ctx.lineTo(35, -15.5);
  ctx.stroke();

  const cornerFlowers: Array<[number, number, string]> = [
    [-29, -19, '#ffd76a'],
    [29, -19, '#ffb3c7'],
  ];
  for (const [fx, fy, color] of cornerFlowers) {
    ctx.strokeStyle = '#4f9a4f';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(fx, fy + 3);
    ctx.lineTo(fx, fy - 2);
    ctx.stroke();
    ctx.fillStyle = color;
    for (let petal = 0; petal < 5; petal += 1) {
      const petalAngle = (petal / 5) * TAU;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(petalAngle) * 2.2, fy - 3 + Math.sin(petalAngle) * 2.2, 1.8, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#f2a62e';
    ctx.beginPath();
    ctx.arc(fx, fy - 3, 1.3, 0, TAU);
    ctx.fill();
  }

  const rows = 3;
  const columns = 5;
  const plantColor = powered
    ? crop >= 0.92
      ? '#f2c14e'
      : crop > 0.55
        ? '#8ccf5c'
        : '#77bd58'
    : '#9aa57f';
  const baseHeight = 5 + crop * 17;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x = -23 + column * 11.5 + (row % 2) * 2.5;
      const baseY = -12 + row * 4.2;
      const height = baseHeight * (row === 1 ? 1.1 : 1);
      const sway = powered ? Math.sin(time * 1.8 + column + row) * 1.4 : -3;
      ctx.strokeStyle = plantColor;
      ctx.lineWidth = 2.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, baseY);
      ctx.quadraticCurveTo(x + sway * 0.4, baseY - height * 0.55, x + sway, baseY - height);
      ctx.stroke();
      if (crop > 0.3) {
        ctx.fillStyle = powered && crop >= 0.92 ? '#ffe08a' : plantColor;
        ctx.beginPath();
        ctx.ellipse(x + sway - 3.5, baseY - height * 0.72, 3.7, 2.1, -0.6, 0, TAU);
        ctx.ellipse(x + sway + 3.5, baseY - height * 0.55, 3.7, 2.1, 0.6, 0, TAU);
        ctx.fill();
      }
      if (crop >= 0.92) {
        ctx.fillStyle = '#fff1b0';
        ctx.beginPath();
        ctx.arc(x + sway, baseY - height - 1.5, 2.1, 0, TAU);
        ctx.fill();
      }
    }
  }

  if (building.level >= 4) {
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(25, -6);
    ctx.lineTo(25, -30);
    ctx.moveTo(19, -22);
    ctx.lineTo(31, -22);
    ctx.stroke();
    fillRounded(ctx, 20.5, -27, 9, 9, 2.4, '#5bc6e8');
    fillRounded(ctx, 22.2, -32, 5.6, 5.6, 2.6, '#ffe3b8');
    ctx.fillStyle = '#ffd66b';
    ctx.beginPath();
    ctx.ellipse(25, -32.4, 7.4, 2.6, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#e8785a';
    ctx.beginPath();
    ctx.moveTo(22.6, -28);
    ctx.lineTo(25, -25.4);
    ctx.lineTo(27.4, -28);
    ctx.closePath();
    ctx.fill();
  }
  if (building.level >= 5) {
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-31, -8);
    ctx.lineTo(-31, -42);
    ctx.stroke();
    ctx.fillStyle = '#ffd66b';
    ctx.beginPath();
    ctx.moveTo(-31, -42);
    ctx.lineTo(-20 + Math.sin(time * 4) * 2, -37.5);
    ctx.lineTo(-31, -33);
    ctx.closePath();
    ctx.fill();
  }

  if (!powered) {
    drawStatusBubble(ctx, 0, -52 + Math.sin(time * 3) * 1.5, 'power', time);
  } else if (crop >= 1) {
    drawStatusBubble(ctx, 0, -56 + Math.sin(time * 3.4) * 1.5, 'ready', time);
  }
}

function drawOrchard(ctx: CanvasRenderingContext2D, building: Building, time: number): void {
  const crop = clamp01(building.crop);
  const powered = building.power > 0.15;
  ctx.fillStyle = 'rgba(24, 40, 36, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 38, 9, 0, 0, TAU);
  ctx.fill();
  fillRounded(ctx, -37, -15, 74, 17, 8, '#6f9c55');
  fillRounded(ctx, -34, -16, 68, 5.5, 2.7, '#9ac474');
  fillRounded(ctx, -31, -7, 62, 8, 3.5, '#8a5a3b');
  ctx.strokeStyle = '#b98c60';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-34, -8);
  ctx.lineTo(-34, -27);
  ctx.moveTo(34, -8);
  ctx.lineTo(34, -27);
  ctx.stroke();
  const tuftColors = ['#4f9a4f', '#69b85a'];
  for (let tuft = -2; tuft <= 2; tuft += 1) {
    if (tuft === 0) {
      continue;
    }
    const tx = tuft * 14;
    ctx.strokeStyle = tuftColors[Math.abs(tuft) % 2];
    ctx.lineWidth = 1.7;
    for (let blade = -1; blade <= 1; blade += 1) {
      ctx.beginPath();
      ctx.moveTo(tx + blade * 2, -9);
      ctx.quadraticCurveTo(tx + blade * 2.8, -13, tx + blade * 3.2, -16 - (blade === 0 ? 2 : 0));
      ctx.stroke();
    }
  }

  const positions = building.level >= 2 ? [-21, 0, 21] : [-14, 14];
  for (let index = 0; index < positions.length; index += 1) {
    const x = positions[index];
    const sway = Math.sin(time * 1.2 + index * 1.3) * 0.04;
    ctx.save();
    ctx.translate(x, -10);
    ctx.rotate(sway);
    const scale = building.level >= 2 && index === 1 ? 0.88 : 1;
    ctx.scale(scale, scale);
    fillRounded(ctx, -4, -29, 8, 29, 3.5, '#8a5a3a');
    fillRounded(ctx, -2, -29, 3, 29, 1.5, '#a8744c');
    const canopyBase = powered ? (crop > 0.7 ? '#4f9f55' : '#6daa5f') : '#9aa58a';
    const canopyLight = powered ? (crop > 0.7 ? '#7dcc70' : '#95c77d') : '#b4bca6';
    ctx.fillStyle = shade(canopyBase, 0.86);
    ctx.beginPath();
    ctx.arc(0, -36, 17, 0, TAU);
    ctx.arc(-12, -26, 12, 0, TAU);
    ctx.arc(12, -26, 12, 0, TAU);
    ctx.arc(0, -22, 12, 0, TAU);
    ctx.fill();
    ctx.fillStyle = canopyBase;
    ctx.beginPath();
    ctx.arc(0, -39, 13, 0, TAU);
    ctx.arc(-9, -31, 9.5, 0, TAU);
    ctx.arc(9, -31, 9.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = canopyLight;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(-4, -43, 6.5, 0, TAU);
    ctx.arc(6, -37, 4.5, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    const fruitCount = Math.floor(crop * 7);
    for (let fruit = 0; fruit < fruitCount; fruit += 1) {
      const angle = fruit * 0.95 + index;
      const fx = Math.cos(angle) * 11.5;
      const fy = -32 + Math.sin(angle) * 8.5;
      ctx.fillStyle = fruit % 2 === 0 ? '#f28b5b' : '#ffc857';
      ctx.beginPath();
      ctx.arc(fx, fy, 3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(fx - 0.9, fy - 0.9, 0.9, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  if (building.level >= 4) {
    const lanternY = -42 + Math.sin(time * 2 + building.id) * 1.2;
    const glow = ctx.createRadialGradient(0, lanternY, 1, 0, lanternY, 13);
    glow.addColorStop(0, 'rgba(255, 224, 138, 0.62)');
    glow.addColorStop(1, 'rgba(255, 224, 138, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, lanternY, 13, 0, TAU);
    ctx.fill();
    fillRounded(ctx, -3.4, lanternY - 4, 6.8, 8.5, 2.4, '#4d5b6b');
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.arc(0, lanternY, 2, 0, TAU);
    ctx.fill();
  }
  if (building.level >= 5) {
    for (let index = 0; index < 3; index += 1) {
      const a = time * 1.4 + index * 2.1;
      drawSparkle(
        ctx,
        Math.cos(a) * 22,
        -34 + Math.sin(a * 1.3) * 10,
        2.4,
        'rgba(255, 236, 150, 0.9)',
      );
    }
  }

  if (!powered) {
    drawStatusBubble(ctx, 0, -70 + Math.sin(time * 3) * 1.5, 'power', time);
  } else if (crop >= 1) {
    drawStatusBubble(ctx, 0, -72 + Math.sin(time * 3.4) * 1.5, 'ready', time);
  }
}

function drawHouse(ctx: CanvasRenderingContext2D, building: Building, time: number): void {
  const roofColors = ['#e8785a', '#2f9d94', '#7a6bd6', '#e3a53a'];
  const paletteIndex = Math.abs(building.id) % roofColors.length;
  const roof = roofColors[paletteIndex];
  const wall = ['#fff1d6', '#ffe8d2', '#eef7e4', '#f6ecff'][paletteIndex];
  const level = building.level;
  const bodyHeight = 40 + (level >= 3 ? 6 : 0);

  ctx.fillStyle = 'rgba(24, 40, 36, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 32, 8, 0, 0, TAU);
  ctx.fill();

  if (level >= 2) {
    fillRounded(ctx, 15, -27, 20, 21, 4, shade(wall, 0.93));
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(13, -27);
    ctx.lineTo(25, -41);
    ctx.lineTo(38, -27);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.moveTo(17, -28);
    ctx.lineTo(25, -38);
    ctx.lineTo(26, -28);
    ctx.closePath();
    ctx.fill();
  }

  fillRounded(ctx, -22, -bodyHeight, 44, bodyHeight - 6, 6, wall);
  fillRounded(ctx, -22, -bodyHeight, 44, 6, 3, 'rgba(255,255,255,0.45)');

  ctx.strokeStyle = '#b98a5e';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-21.5, -bodyHeight + 4);
  ctx.lineTo(-21.5, -8);
  ctx.moveTo(21.5, -bodyHeight + 4);
  ctx.lineTo(21.5, -8);
  ctx.stroke();
  ctx.globalAlpha = 0.72;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-21.5, -24);
  ctx.lineTo(21.5, -24);
  ctx.stroke();
  ctx.globalAlpha = 1;

  fillRounded(ctx, -25, -8, 50, 9, 3.5, '#cfc6b2');
  fillRounded(ctx, -25, -8, 50, 3, 1.5, '#ebe4d4');
  ctx.strokeStyle = 'rgba(120, 108, 90, 0.35)';
  ctx.lineWidth = 1.1;
  for (let joint = -16; joint <= 16; joint += 8) {
    ctx.beginPath();
    ctx.moveTo(joint, -5);
    ctx.lineTo(joint + 1.5, 0.5);
    ctx.stroke();
  }

  fillRounded(ctx, 9, -bodyHeight - 28, 9, 19, 2.5, '#b98564');
  fillRounded(ctx, 8, -bodyHeight - 30, 11, 5, 2, '#a36f4d');

  fillRounded(ctx, -31, -bodyHeight - 1, 62, 6, 3, shade(roof, 0.82));
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(-30, -bodyHeight + 1);
  ctx.quadraticCurveTo(-26, -bodyHeight - 23, 0, -bodyHeight - 27);
  ctx.quadraticCurveTo(26, -bodyHeight - 23, 30, -bodyHeight + 1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.moveTo(-20, -bodyHeight - 8);
  ctx.quadraticCurveTo(-10, -bodyHeight - 21, 0, -bodyHeight - 23);
  ctx.quadraticCurveTo(-8, -bodyHeight - 13, -12, -bodyHeight - 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-19, -bodyHeight - 9);
  ctx.quadraticCurveTo(-10, -bodyHeight - 21, 1, -bodyHeight - 24);
  ctx.stroke();

  for (let index = 0; index < 2; index += 1) {
    const puff = (time * 0.45 + index * 0.5 + building.id * 0.13) % 1;
    ctx.fillStyle = `rgba(255, 255, 255, ${(1 - puff) * 0.58})`;
    ctx.beginPath();
    ctx.arc(13.5 + puff * 8, -bodyHeight - 32 - puff * 18, 3 + puff * 3.5, 0, TAU);
    ctx.fill();
  }

  fillRounded(ctx, -8, -23, 16, 17, 7, '#8a5a3a');
  fillRounded(ctx, -6, -21, 5, 13, 2.5, '#a36f49');
  ctx.fillStyle = '#ffd27a';
  ctx.beginPath();
  ctx.arc(4, -14.5, 1.7, 0, TAU);
  ctx.fill();

  const windowX = 15.5;
  const windowY = -bodyHeight + 15.5;
  const windowGlow = ctx.createRadialGradient(windowX, windowY, 1, windowX, windowY, 17);
  windowGlow.addColorStop(0, 'rgba(255, 224, 140, 0.55)');
  windowGlow.addColorStop(1, 'rgba(255, 224, 140, 0)');
  ctx.fillStyle = windowGlow;
  ctx.beginPath();
  ctx.arc(windowX, windowY, 17, 0, TAU);
  ctx.fill();
  fillRounded(ctx, 10, -bodyHeight + 10, 11, 11, 3, '#ffe6a3');
  ctx.strokeStyle = 'rgba(120, 80, 40, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(15.5, -bodyHeight + 10);
  ctx.lineTo(15.5, -bodyHeight + 21);
  ctx.moveTo(10, -bodyHeight + 15.5);
  ctx.lineTo(21, -bodyHeight + 15.5);
  ctx.stroke();

  fillRounded(ctx, 8.5, -bodyHeight + 21.5, 14, 4.5, 2, '#a9774c');
  const boxFlowers = ['#ff9fb2', '#ffd76a', '#fff1d6'];
  for (let index = 0; index < 3; index += 1) {
    ctx.fillStyle = boxFlowers[index];
    ctx.beginPath();
    ctx.arc(11.2 + index * 4, -bodyHeight + 21, 1.8, 0, TAU);
    ctx.fill();
  }

  if (level >= 2) {
    fillRounded(ctx, 19.5, -22, 9, 9, 2.5, '#ffe6a3');
    ctx.strokeStyle = 'rgba(120, 80, 40, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(24, -22);
    ctx.lineTo(24, -13);
    ctx.moveTo(19.5, -17.5);
    ctx.lineTo(28.5, -17.5);
    ctx.stroke();
  }

  if (level >= 3) {
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-24, -bodyHeight - 20);
    ctx.lineTo(-24, -bodyHeight - 44);
    ctx.stroke();
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath();
    ctx.moveTo(-24, -bodyHeight - 44);
    ctx.lineTo(-8 + Math.sin(time * 4) * 2.5, -bodyHeight - 38.5);
    ctx.lineTo(-24, -bodyHeight - 33);
    ctx.closePath();
    ctx.fill();
  }
  if (level >= 4) {
    const lanternY = -bodyHeight + 6;
    const glow = ctx.createRadialGradient(-18, lanternY, 1, -18, lanternY, 12);
    glow.addColorStop(0, 'rgba(255, 224, 138, 0.6)');
    glow.addColorStop(1, 'rgba(255, 224, 138, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(-18, lanternY, 12, 0, TAU);
    ctx.fill();
    fillRounded(ctx, -21, lanternY - 4, 6, 8, 2.2, '#4d5b6b');
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.arc(-18, lanternY, 1.9, 0, TAU);
    ctx.fill();
  }
  if (level >= 5) {
    fillRounded(ctx, -31, -bodyHeight - 2.8, 62, 3.2, 1.6, 'rgba(255, 214, 107, 0.92)');
    drawSparkle(
      ctx,
      26,
      -bodyHeight - 14 + Math.sin(time * 2.4) * 1.6,
      2.6,
      'rgba(255, 236, 150, 0.95)',
    );
  }
}

function drawWatchtower(ctx: CanvasRenderingContext2D, building: Building, time: number): void {
  const level = building.level;
  const height = 56 + (level - 1) * 8;
  ctx.fillStyle = 'rgba(24, 40, 36, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 29, 7.5, 0, 0, TAU);
  ctx.fill();

  const stoneGradient = ctx.createLinearGradient(-18, 0, 18, 0);
  stoneGradient.addColorStop(0, '#e2e6e9');
  stoneGradient.addColorStop(0.45, '#c7ccd0');
  stoneGradient.addColorStop(1, '#a7aeb4');
  ctx.fillStyle = stoneGradient;
  ctx.beginPath();
  ctx.moveTo(-18, -5);
  ctx.lineTo(-13, -height);
  ctx.lineTo(13, -height);
  ctx.lineTo(18, -5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.beginPath();
  ctx.moveTo(-18, -5);
  ctx.lineTo(-13, -height);
  ctx.lineTo(-7, -height);
  ctx.lineTo(-10.5, -5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90, 100, 110, 0.35)';
  ctx.lineWidth = 1.4;
  for (let index = 1; index < 5; index += 1) {
    const y = (-height * index) / 5;
    ctx.beginPath();
    ctx.moveTo(-15.5, y);
    ctx.lineTo(15.5, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.55;
  for (let index = 0; index < 4; index += 1) {
    const y = (-height * (index + 0.5)) / 5;
    ctx.beginPath();
    ctx.moveTo(index % 2 === 0 ? -6 : 4, y);
    ctx.lineTo(index % 2 === 0 ? -6 : 4, y - height / 5);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  fillRounded(ctx, -22, -8, 44, 9, 3.5, '#aeb5ba');
  fillRounded(ctx, -22, -8, 44, 3, 1.5, '#d3d8dc');

  const lanternY = -height + 21;
  const lanternGlow = ctx.createRadialGradient(0, lanternY, 1, 0, lanternY, 16);
  lanternGlow.addColorStop(0, 'rgba(255, 224, 138, 0.65)');
  lanternGlow.addColorStop(1, 'rgba(255, 224, 138, 0)');
  ctx.fillStyle = lanternGlow;
  ctx.beginPath();
  ctx.arc(0, lanternY, 16, 0, TAU);
  ctx.fill();
  fillRounded(ctx, -5, -height + 13, 10, 16, 5, '#4d5b6b');
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath();
  ctx.arc(0, lanternY, 2.8, 0, TAU);
  ctx.fill();

  fillRounded(ctx, -23, -height - 5, 46, 7, 3, '#a9774c');
  fillRounded(ctx, -23, -height - 5, 46, 3, 1.5, '#cf9b6b');
  ctx.strokeStyle = '#b9855a';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let index = -2; index <= 2; index += 1) {
    ctx.beginPath();
    ctx.moveTo(index * 8, -height - 5);
    ctx.lineTo(index * 8, -height - 14);
    ctx.stroke();
  }
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-17, -height - 13.5);
  ctx.lineTo(17, -height - 13.5);
  ctx.stroke();

  ctx.fillStyle = '#d96b52';
  ctx.beginPath();
  ctx.moveTo(-23, -height - 14);
  ctx.quadraticCurveTo(-12, -height - 26, 0, -height - 35);
  ctx.quadraticCurveTo(12, -height - 26, 23, -height - 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.moveTo(-15, -height - 17);
  ctx.quadraticCurveTo(-7, -height - 27, 0, -height - 32);
  ctx.quadraticCurveTo(-3, -height - 24, -2, -height - 17);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-14, -height - 18);
  ctx.quadraticCurveTo(-6, -height - 27, 1, -height - 32);
  ctx.stroke();

  ctx.strokeStyle = '#8a5a3a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -height - 35);
  ctx.lineTo(0, -height - 55);
  ctx.stroke();
  ctx.fillStyle = '#2f9d94';
  ctx.beginPath();
  ctx.moveTo(0, -height - 55);
  ctx.quadraticCurveTo(8, -height - 54, 17 + Math.sin(time * 5) * 2.5, -height - 49);
  ctx.quadraticCurveTo(9, -height - 46, 0, -height - 44);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.beginPath();
  ctx.moveTo(0, -height - 54);
  ctx.quadraticCurveTo(6, -height - 53, 11, -height - 50.5);
  ctx.lineTo(0, -height - 50);
  ctx.closePath();
  ctx.fill();

  if (level >= 4) {
    for (const side of [-1, 1] as const) {
      const lx = side * 19;
      const ly = -height + 12;
      const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, 10);
      glow.addColorStop(0, 'rgba(255, 224, 138, 0.62)');
      glow.addColorStop(1, 'rgba(255, 224, 138, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, 10, 0, TAU);
      ctx.fill();
      fillRounded(ctx, lx - 2.8, ly - 3.6, 5.6, 7.4, 2, '#4d5b6b');
      ctx.fillStyle = '#ffe08a';
      ctx.beginPath();
      ctx.arc(lx, ly, 1.6, 0, TAU);
      ctx.fill();
    }
  }
  if (level >= 5) {
    ctx.strokeStyle = 'rgba(255, 214, 107, 0.95)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-23, -height - 14);
    ctx.quadraticCurveTo(-12, -height - 26, 0, -height - 35);
    ctx.quadraticCurveTo(12, -height - 26, 23, -height - 14);
    ctx.stroke();
    drawSparkle(
      ctx,
      0,
      -height - 62 + Math.sin(time * 2.2) * 1.6,
      2.8,
      'rgba(255, 236, 150, 0.95)',
    );
  }
}

function drawCampfire(ctx: CanvasRenderingContext2D, building: Building, time: number): void {
  const level = building.level;
  const seed = Math.abs(building.id) * 0.37;
  const pulse = 0.82 + 0.18 * Math.sin(time * 5 + seed);
  const glow = ctx.createRadialGradient(0, -12, 3, 0, -12, 42 + level * 3);
  glow.addColorStop(0, `rgba(255, 180, 90, ${0.42 * pulse})`);
  glow.addColorStop(0.55, `rgba(255, 140, 70, ${0.18 * pulse})`);
  glow.addColorStop(1, 'rgba(255, 140, 70, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -12, 42 + level * 3, 0, TAU);
  ctx.fill();

  ctx.fillStyle = 'rgba(24, 40, 36, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 24, 6.5, 0, 0, TAU);
  ctx.fill();

  if (level >= 2) {
    for (const side of [-1, 1] as const) {
      fillRounded(ctx, side * 20 - 8, -9, 16, 6, 3, '#9b6a42');
      fillRounded(ctx, side * 20 - 8, -9, 16, 2.2, 1.1, '#c08a5c');
      ctx.fillStyle = '#7a5030';
      ctx.beginPath();
      ctx.ellipse(side * 20 + side * 8, -6, 2.6, 3.2, 0, 0, TAU);
      ctx.fill();
    }
  }

  const stoneColors = ['#c9ccd0', '#aeb3b8', '#d9dcdf', '#9da3a8'];
  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * TAU + 0.2;
    const sx = Math.cos(angle) * 17;
    const sy = -2.5 + Math.sin(angle) * 4.6;
    ctx.fillStyle = stoneColors[index % stoneColors.length] ?? '#c9ccd0';
    ctx.beginPath();
    ctx.ellipse(sx, sy, 4.4, 3.2, angle * 0.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(80, 88, 95, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  ctx.strokeStyle = '#8a5a36';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-11, -3.5);
  ctx.lineTo(10, -8.5);
  ctx.moveTo(11, -3.5);
  ctx.lineTo(-10, -8.5);
  ctx.stroke();
  ctx.strokeStyle = '#b17c52';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-9, -4.4);
  ctx.lineTo(8.5, -8.8);
  ctx.stroke();

  const flameScale = 0.85 + (level - 1) * 0.12;
  const flickerA = Math.sin(time * 7.2 + seed) * 2.4;
  const flickerB = Math.sin(time * 9.4 + seed * 2.1) * 2.0;
  ctx.save();
  ctx.translate(0, -6);
  ctx.scale(flameScale, flameScale);
  ctx.fillStyle = '#ef6a3a';
  ctx.beginPath();
  ctx.moveTo(-9, 2);
  ctx.quadraticCurveTo(-13, -8, -5 + flickerA * 0.4, -15);
  ctx.quadraticCurveTo(-4, -22, 2 + flickerB * 0.5, -31);
  ctx.quadraticCurveTo(4, -22, 8, -16 - flickerA * 0.3);
  ctx.quadraticCurveTo(13, -8, 9, 2);
  ctx.quadraticCurveTo(0, 5, -9, 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff9c3f';
  ctx.beginPath();
  ctx.moveTo(-6, 1.5);
  ctx.quadraticCurveTo(-9, -7, -2 + flickerB * 0.4, -14);
  ctx.quadraticCurveTo(0, -20, 3 + flickerA * 0.4, -24);
  ctx.quadraticCurveTo(5, -15, 7, -9);
  ctx.quadraticCurveTo(9, -2, 5, 1.5);
  ctx.quadraticCurveTo(0, 3.5, -6, 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath();
  ctx.moveTo(-3, 1);
  ctx.quadraticCurveTo(-4.6, -6, 0, -12 - flickerA * 0.3);
  ctx.quadraticCurveTo(4.2, -6, 3.2, 1);
  ctx.quadraticCurveTo(0, 2.6, -3, 1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const emberCount = 3 + Math.min(2, level - 1);
  for (let index = 0; index < emberCount; index += 1) {
    const rise = (time * 0.6 + index * 0.37 + seed) % 1;
    const ex = Math.sin(time * 2 + index * 2.2 + seed) * (5 + index * 2);
    const ey = -22 - rise * 26;
    ctx.fillStyle = `rgba(255, 190, 90, ${(1 - rise) * 0.85})`;
    ctx.beginPath();
    ctx.arc(ex, ey, 1.6 - rise * 0.7, 0, TAU);
    ctx.fill();
  }

  if (level >= 3) {
    ctx.strokeStyle = '#5f6a72';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(0, -24);
    ctx.lineTo(10, -2);
    ctx.stroke();
    fillRounded(ctx, -6, -22, 12, 7.5, 3.2, '#4a555e');
    fillRounded(ctx, -7, -23.4, 14, 3, 1.5, '#66737d');
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, -28 - Math.sin(time * 2 + seed) * 1.4, 3, 0, TAU);
    ctx.stroke();
  }
  if (level >= 4) {
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.lineTo(-24, -42);
    ctx.stroke();
    ctx.fillStyle = '#2f9d94';
    ctx.beginPath();
    ctx.moveTo(-24, -42);
    ctx.quadraticCurveTo(-15, -41, -8 + Math.sin(time * 4) * 2, -37);
    ctx.quadraticCurveTo(-15, -33, -24, -32);
    ctx.closePath();
    ctx.fill();
  }
  if (level >= 5) {
    for (let index = 0; index < 4; index += 1) {
      const angle = time * 1.6 + index * (TAU / 4);
      drawSparkle(
        ctx,
        Math.cos(angle) * 20,
        -24 + Math.sin(angle) * 9,
        2.6,
        'rgba(255, 226, 140, 0.9)',
      );
    }
  }
}

function drawFountain(
  ctx: CanvasRenderingContext2D,
  building: Building,
  time: number,
  raining: boolean,
): void {
  const level = building.level;
  const seed = Math.abs(building.id) * 0.29;
  ctx.fillStyle = 'rgba(24, 40, 36, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 31, 8, 0, 0, TAU);
  ctx.fill();

  const mist = ctx.createRadialGradient(0, -18, 4, 0, -18, 46);
  mist.addColorStop(0, raining ? 'rgba(170, 230, 255, 0.34)' : 'rgba(170, 230, 255, 0.22)');
  mist.addColorStop(1, 'rgba(170, 230, 255, 0)');
  ctx.fillStyle = mist;
  ctx.beginPath();
  ctx.arc(0, -18, 46, 0, TAU);
  ctx.fill();

  fillRounded(ctx, -27, -9, 54, 10, 5, '#cfd5d8');
  fillRounded(ctx, -27, -9, 54, 3.4, 1.7, '#eef2f4');
  fillRounded(ctx, -22, -15, 44, 8, 4, '#b9c1c6');
  const water = ctx.createLinearGradient(0, -16, 0, -6);
  water.addColorStop(0, '#8fd8ff');
  water.addColorStop(1, '#3f95db');
  ctx.fillStyle = water;
  ctx.beginPath();
  ctx.ellipse(0, -13.4, 20.5, 4.8, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(0, -13.4, 16, 3.4, 0, 0, TAU);
  ctx.stroke();
  const ripplePhase = (time * 0.6 + seed) % 1;
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.5 * (1 - ripplePhase)})`;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.ellipse(0, -13.4, 5 + ripplePhase * 13, 1.4 + ripplePhase * 2.6, 0, 0, TAU);
  ctx.stroke();

  const bowlY = level >= 2 ? -40 : -32;
  const pillarTop = bowlY + 4;
  fillRounded(ctx, -4.2, pillarTop, 8.4, -14 - pillarTop, 3, '#d5dbde');
  fillRounded(ctx, -4.2, pillarTop, 3, -14 - pillarTop, 1.5, '#f3f6f7');
  fillRounded(ctx, -15, bowlY, 30, 6.5, 3.2, '#c6cdd2');
  fillRounded(ctx, -15, bowlY, 30, 2.4, 1.2, '#eef2f4');
  ctx.fillStyle = water;
  ctx.beginPath();
  ctx.ellipse(0, bowlY + 0.6, 11, 2.6, 0, 0, TAU);
  ctx.fill();

  const spoutY = bowlY - 7;
  fillRounded(ctx, -2.6, spoutY, 5.2, 8, 2.4, '#e8edf0');
  if (level >= 3) {
    ctx.fillStyle = '#ffd66b';
    ctx.beginPath();
    ctx.arc(0, spoutY - 2.2, 3.0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.arc(-0.9, spoutY - 3.1, 1.0, 0, TAU);
    ctx.fill();
  }

  const arcReach = 18 + (level >= 2 ? 2 : 0) + (level >= 4 ? 3 : 0);
  const arcs = 4 + (level >= 4 ? 2 : 0);
  ctx.strokeStyle = raining ? 'rgba(190, 235, 255, 0.95)' : 'rgba(150, 215, 250, 0.9)';
  ctx.lineWidth = raining ? 2.4 : 2.0;
  ctx.lineCap = 'round';
  for (let index = 0; index < arcs; index += 1) {
    const side = index % 2 === 0 ? -1 : 1;
    const spread = 0.65 + Math.floor(index / 2) * 0.35;
    const sway = Math.sin(time * 2.4 + seed + index) * 1.6;
    ctx.beginPath();
    ctx.moveTo(0, spoutY - 1);
    ctx.quadraticCurveTo(
      side * arcReach * spread * 0.7,
      spoutY - 11,
      side * arcReach * spread + sway * 0.4,
      bowlY + 1,
    );
    ctx.stroke();
  }
  const dropCount = (raining ? 8 : 5) + Math.min(3, level - 1);
  for (let index = 0; index < dropCount; index += 1) {
    const fall = (time * 1.1 + index * 0.31 + seed) % 1;
    const side = index % 2 === 0 ? -1 : 1;
    const dx = side * arcReach * (0.55 + (index % 3) * 0.2);
    const dy = spoutY + fall * (bowlY + 4 - spoutY);
    ctx.fillStyle = `rgba(190, 235, 255, ${0.85 * (1 - fall * 0.4)})`;
    ctx.beginPath();
    ctx.ellipse(dx, dy, 1.5, 2.3, 0, 0, TAU);
    ctx.fill();
  }
  if (level >= 4) {
    for (const side of [-1, 1] as const) {
      ctx.strokeStyle = 'rgba(170, 225, 255, 0.9)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(side * 15, -14);
      ctx.quadraticCurveTo(side * 26, -24, side * 22 + Math.sin(time * 3 + side) * 1.5, -13);
      ctx.stroke();
    }
  }
  const flowerSpots: Array<[number, number, string]> = [
    [-23, -10.5, '#ffb3c7'],
    [23, -10.5, '#ffd76a'],
  ];
  for (const [fx, fy, color] of flowerSpots) {
    ctx.fillStyle = color;
    for (let petal = 0; petal < 5; petal += 1) {
      const angle = (petal / 5) * TAU;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(angle) * 2.0, fy + Math.sin(angle) * 2.0, 1.6, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#f2a62e';
    ctx.beginPath();
    ctx.arc(fx, fy, 1.1, 0, TAU);
    ctx.fill();
  }
  if (level >= 5) {
    fillRounded(ctx, -27, -10.4, 54, 2.4, 1.2, 'rgba(255, 214, 107, 0.9)');
    drawSparkle(
      ctx,
      19,
      -32 + Math.sin(time * 2 + seed) * 1.6,
      2.4,
      'rgba(255, 236, 150, 0.95)',
    );
    drawSparkle(
      ctx,
      -20,
      -27 + Math.sin(time * 1.7 + seed + 1) * 1.4,
      2.0,
      'rgba(255, 236, 150, 0.9)',
    );
  }
  if (raining) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, -13.2, 12 + Math.sin(time * 5) * 2, 3.0, 0, 0, TAU);
    ctx.stroke();
  }
}

function drawTotem(
  ctx: CanvasRenderingContext2D,
  building: Building,
  time: number,
  worshipers: number,
): void {
  const level = building.level;
  const seed = Math.abs(building.id) * 0.41;
  ctx.fillStyle = 'rgba(24, 40, 36, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 20, 5.5, 0, 0, TAU);
  ctx.fill();

  if (worshipers > 0) {
    const pulse = 0.6 + 0.3 * Math.sin(time * 3 + seed);
    const glow = ctx.createRadialGradient(0, -46, 4, 0, -46, 44);
    glow.addColorStop(0, `rgba(255, 224, 130, ${0.34 * pulse})`);
    glow.addColorStop(0.6, `rgba(126, 242, 228, ${0.16 * pulse})`);
    glow.addColorStop(1, 'rgba(255, 224, 130, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -46, 44, 0, TAU);
    ctx.fill();
  }

  const faces = Math.min(3, level);
  const faceH = 15;
  const poleW = 24;
  const poleBottom = -6;
  const poleTop = poleBottom - faces * faceH;
  fillRounded(ctx, -17, -8, 34, 9, 4, '#b9b3a4');
  fillRounded(ctx, -17, -8, 34, 3, 1.5, '#d9d4c6');

  const wood = ctx.createLinearGradient(-poleW / 2, 0, poleW / 2, 0);
  wood.addColorStop(0, '#c98a4e');
  wood.addColorStop(0.55, '#b1763f');
  wood.addColorStop(1, '#8a5a30');
  ctx.fillStyle = wood;
  ctx.strokeStyle = 'rgba(90, 55, 25, 0.5)';
  ctx.lineWidth = 1.1;
  roundedPath(ctx, -poleW / 2, poleTop, poleW, poleBottom - poleTop, 4);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(90, 55, 25, 0.22)';
  ctx.lineWidth = 1.0;
  for (let index = 1; index < faces; index += 1) {
    const y = poleBottom - index * faceH;
    ctx.beginPath();
    ctx.moveTo(-poleW / 2 + 1.5, y);
    ctx.lineTo(poleW / 2 - 1.5, y);
    ctx.stroke();
  }

  for (let index = 0; index < faces; index += 1) {
    const cy = poleBottom - index * faceH - faceH / 2;
    const eyeY = cy - 2.4;
    ctx.fillStyle = '#fff6e0';
    ctx.beginPath();
    ctx.arc(-5.4, eyeY, 2.6, 0, TAU);
    ctx.arc(5.4, eyeY, 2.6, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90, 55, 25, 0.45)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = '#3a2c28';
    const pupilShift = Math.sin(time * 1.3 + seed + index) * 0.5;
    ctx.beginPath();
    ctx.arc(-5.4 + pupilShift, eyeY + 0.2, 1.15, 0, TAU);
    ctx.arc(5.4 + pupilShift, eyeY + 0.2, 1.15, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70, 42, 20, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8.2, eyeY - 4.4);
    ctx.lineTo(-2.8, eyeY - 3.4);
    ctx.moveTo(8.2, eyeY - 4.4);
    ctx.lineTo(2.8, eyeY - 3.4);
    ctx.stroke();
    if (index % 2 === 0) {
      fillRounded(ctx, -5.6, cy + 2.6, 11.2, 3.0, 1.5, '#5a3520');
    } else {
      ctx.strokeStyle = '#5a3520';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, cy + 2.4, 3.6, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }
    ctx.fillStyle = index % 2 === 0 ? 'rgba(238, 124, 97, 0.65)' : 'rgba(47, 157, 148, 0.65)';
    ctx.beginPath();
    ctx.ellipse(-8.8, cy + 2.0, 1.5, 2.2, 0.2, 0, TAU);
    ctx.ellipse(8.8, cy + 2.0, 1.5, 2.2, -0.2, 0, TAU);
    ctx.fill();
  }

  if (level >= 2) {
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * (poleW / 2 + 1), poleTop + 7);
      ctx.rotate(side * -0.55);
      ctx.fillStyle = side < 0 ? '#2f9d94' : '#ee7c61';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(side * 3, -8, side * 1.5, -15);
      ctx.quadraticCurveTo(-side * 2.5, -8, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  if (level >= 3) {
    const crystalY = poleTop - 10 + Math.sin(time * 2 + seed) * 1.6;
    const size = 6.5 + (level >= 5 ? 2 : 0);
    const crystal = ctx.createLinearGradient(0, crystalY - size, 0, crystalY + size);
    crystal.addColorStop(0, '#d6fff8');
    crystal.addColorStop(0.5, '#67e1d6');
    crystal.addColorStop(1, '#2a9c95');
    ctx.fillStyle = crystal;
    ctx.beginPath();
    ctx.moveTo(0, crystalY - size);
    ctx.lineTo(size * 0.7, crystalY);
    ctx.lineTo(0, crystalY + size);
    ctx.lineTo(-size * 0.7, crystalY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 1.0;
    ctx.stroke();
  } else {
    ctx.fillStyle = '#8a5a30';
    ctx.beginPath();
    ctx.moveTo(-poleW / 2 - 2, poleTop + 1);
    ctx.lineTo(0, poleTop - 8);
    ctx.lineTo(poleW / 2 + 2, poleTop + 1);
    ctx.closePath();
    ctx.fill();
  }
  if (level >= 5) {
    fillRounded(ctx, -poleW / 2 - 1.5, poleTop - 1.5, poleW + 3, 3, 1.4, 'rgba(255, 214, 107, 0.9)');
    fillRounded(ctx, -poleW / 2 - 1.5, poleBottom - 3.5, poleW + 3, 3, 1.4, 'rgba(255, 214, 107, 0.9)');
  }
  if (worshipers > 0) {
    for (let index = 0; index < 3; index += 1) {
      const angle = time * 1.5 + index * 2.1 + seed;
      drawSparkle(
        ctx,
        Math.cos(angle) * 18,
        poleTop - 4 + Math.sin(angle * 1.3) * 10,
        index % 2 === 0 ? 2.8 : 2.2,
        'rgba(255, 244, 200, 0.92)',
      );
    }
  }
}

function drawBoat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  hullColor: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = shade(hullColor, 0.86);
  ctx.beginPath();
  ctx.moveTo(-16, -4);
  ctx.quadraticCurveTo(-11, 5, 0, 5);
  ctx.quadraticCurveTo(12, 5, 17, -5);
  ctx.quadraticCurveTo(0, -2, -16, -4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = hullColor;
  ctx.beginPath();
  ctx.moveTo(-15, -5);
  ctx.quadraticCurveTo(-10, 2, 0, 2);
  ctx.quadraticCurveTo(11, 2, 16, -6);
  ctx.quadraticCurveTo(0, -3, -15, -5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.moveTo(-13, -4);
  ctx.quadraticCurveTo(0, -1.2, 14, -5);
  ctx.quadraticCurveTo(0, -2.6, -13, -4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDock(
  ctx: CanvasRenderingContext2D,
  building: Building,
  time: number,
  waterSide: -1 | 0 | 1,
): void {
  const level = building.level;
  const seed = Math.abs(building.id) * 0.33;
  ctx.fillStyle = 'rgba(24, 40, 36, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 26, 6.5, 0, 0, TAU);
  ctx.fill();

  fillRounded(ctx, -16, -26, 24, 22, 4, '#f3e3c2');
  fillRounded(ctx, -16, -26, 24, 4, 2, '#fff3dc');
  ctx.fillStyle = '#3f95db';
  ctx.beginPath();
  ctx.moveTo(-19, -25);
  ctx.lineTo(-4, -38);
  ctx.lineTo(11, -25);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.beginPath();
  ctx.moveTo(-13, -27);
  ctx.lineTo(-4, -36);
  ctx.lineTo(-1, -27);
  ctx.closePath();
  ctx.fill();
  fillRounded(ctx, -11, -20, 7, 6, 1.6, '#ffe6a3');
  ctx.strokeStyle = 'rgba(120, 80, 40, 0.45)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(-7.5, -20);
  ctx.lineTo(-7.5, -14);
  ctx.stroke();
  fillRounded(ctx, -1, -15, 6, 11, 1.8, '#8a5a3a');
  fillRounded(ctx, 8, -9, 8, 7, 1.6, '#c9965c');
  ctx.strokeStyle = 'rgba(110, 70, 30, 0.4)';
  ctx.lineWidth = 0.8;
  roundedPath(ctx, 8, -9, 8, 7, 1.6);
  ctx.stroke();

  if (waterSide === 0) {
    ctx.save();
    ctx.translate(14, -2);
    ctx.rotate(0.24);
    drawBoat(ctx, 0, 0, 0.8, '#c96a3a');
    ctx.restore();
    drawStatusBubble(ctx, 0, -52 + Math.sin(time * 3) * 1.5, 'water', time);
    return;
  }

  ctx.save();
  ctx.scale(waterSide, 1);
  const shimmer = 0.5 + 0.5 * Math.sin(time * 2 + seed);
  ctx.fillStyle = `rgba(160, 220, 255, ${0.3 + shimmer * 0.2})`;
  ctx.beginPath();
  ctx.ellipse(52, 17, 20, 5.5, 0, 0, TAU);
  ctx.fill();
  for (const px of [34, 50]) {
    fillRounded(ctx, px, -5, 4.6, 20, 2, '#8a5f3a');
    fillRounded(ctx, px, -5, 4.6, 5, 1.6, '#b9855a');
  }
  fillRounded(ctx, 4, -10, 50, 6.4, 2.6, '#c08a5c');
  fillRounded(ctx, 4, -10, 50, 2.4, 1.2, '#d9a86c');
  ctx.strokeStyle = 'rgba(90, 55, 25, 0.35)';
  ctx.lineWidth = 1.0;
  for (let px = 12; px <= 48; px += 9) {
    ctx.beginPath();
    ctx.moveTo(px, -9.6);
    ctx.lineTo(px, -3.8);
    ctx.stroke();
  }
  ctx.strokeStyle = '#8a5a3a';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(16, -10);
  ctx.quadraticCurveTo(28, -30, 42, -26);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(42, -26);
  ctx.lineTo(48, 4 + Math.sin(time * 3 + seed) * 1.5);
  ctx.stroke();
  fillRounded(ctx, 10, -16, 7, 6.5, 1.6, '#7fc9c2');
  ctx.fillStyle = '#3f95db';
  ctx.beginPath();
  ctx.ellipse(13.5, -15.8, 3.2, 1.2, 0, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.translate(58, 10 + Math.sin(time * 1.6 + seed) * 1.2);
  ctx.rotate(Math.sin(time * 1.4 + seed) * 0.04);
  drawBoat(ctx, 0, 0, level >= 4 ? 1.15 : 1.0, level >= 3 ? '#2f9d94' : '#c96a3a');
  ctx.restore();

  if (level >= 2) {
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(24, -10);
    ctx.lineTo(24, -24);
    ctx.moveTo(34, -10);
    ctx.lineTo(34, -24);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 0.9;
    for (let ny = -22; ny <= -12; ny += 3.4) {
      ctx.beginPath();
      ctx.moveTo(24, ny);
      ctx.quadraticCurveTo(29, ny + 2.6, 34, ny);
      ctx.stroke();
    }
    for (let nx = 26; nx <= 32; nx += 3) {
      ctx.beginPath();
      ctx.moveTo(nx, -23);
      ctx.lineTo(nx, -11);
      ctx.stroke();
    }
  }
  if (level >= 3) {
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(48, -10);
    ctx.lineTo(48, -32);
    ctx.lineTo(42, -32);
    ctx.stroke();
    const lanternY = -30;
    const lanternGlow = ctx.createRadialGradient(42, lanternY, 1, 42, lanternY, 12);
    lanternGlow.addColorStop(0, 'rgba(255, 224, 138, 0.7)');
    lanternGlow.addColorStop(1, 'rgba(255, 224, 138, 0)');
    ctx.fillStyle = lanternGlow;
    ctx.beginPath();
    ctx.arc(42, lanternY, 12, 0, TAU);
    ctx.fill();
    fillRounded(ctx, 39, lanternY - 4, 6, 8, 2, '#4d5b6b');
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.arc(42, lanternY, 1.8, 0, TAU);
    ctx.fill();
  }
  if (level >= 5) {
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-15, -30);
    ctx.lineTo(-15, -56);
    ctx.stroke();
    ctx.fillStyle = '#ffd66b';
    ctx.beginPath();
    ctx.moveTo(-15, -56);
    ctx.quadraticCurveTo(-7, -55, 0 + Math.sin(time * 4) * 2, -51);
    ctx.quadraticCurveTo(-7, -47, -15, -46);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const jump = (time * 0.45 + seed) % 1;
  if (jump < 0.35) {
    const t = jump / 0.35;
    const fx = waterSide * (60 + t * 8);
    const fy = 6 - Math.sin(t * Math.PI) * 16;
    ctx.fillStyle = '#7fd0f5';
    ctx.save();
    ctx.translate(fx, fy);
    ctx.scale(waterSide * (Math.cos(t * Math.PI) * 0.9 + 0.4), 1);
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.2, 2.6, -0.4, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(-8, -3);
    ctx.lineTo(-8, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawPlayground(ctx: CanvasRenderingContext2D, building: Building, time: number): void {
  const level = building.level;
  const seed = Math.abs(building.id) * 0.31;

  const glow = ctx.createRadialGradient(6, -34, 4, 6, -34, 52 + level * 2);
  glow.addColorStop(0, `rgba(255, 226, 150, ${0.26 + 0.06 * Math.sin(time * 2.4 + seed)})`);
  glow.addColorStop(1, 'rgba(255, 226, 150, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(6, -34, 52 + level * 2, 0, TAU);
  ctx.fill();

  ctx.fillStyle = 'rgba(24, 40, 36, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 36, 9, 0, 0, TAU);
  ctx.fill();

  // sandy play area
  ctx.fillStyle = '#e6c07a';
  ctx.beginPath();
  ctx.ellipse(2, -2.5, 33, 8.6, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f6dfa6';
  ctx.beginPath();
  ctx.ellipse(2, -3.6, 29, 6.8, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  for (const [dx, dy] of [
    [-16, -5.4],
    [4, -7.2],
    [21, -4.6],
    [-3, -2.2],
    [14, -4.0],
  ] as Array<[number, number]>) {
    ctx.beginPath();
    ctx.arc(dx, dy, 0.9, 0, TAU);
    ctx.fill();
  }

  // swing set
  ctx.strokeStyle = '#e25f4b';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-31, -3);
  ctx.lineTo(-26, -58);
  ctx.lineTo(-21, -3);
  ctx.moveTo(-15, -3);
  ctx.lineTo(-10, -58);
  ctx.lineTo(-5, -3);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 141, 118, 0.85)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-30, -4);
  ctx.lineTo(-25.4, -57);
  ctx.moveTo(-14, -4);
  ctx.lineTo(-9.4, -57);
  ctx.stroke();
  fillRounded(ctx, -27.5, -61, 19, 5, 2.5, '#f0735c');
  fillRounded(ctx, -27.5, -61, 19, 2, 1, '#ff9a84');

  const swingCount = level >= 2 ? 2 : 1;
  for (let index = 0; index < swingCount; index += 1) {
    const pivotX = swingCount === 1 ? -18 : index === 0 ? -22 : -12;
    const swing = Math.sin(time * 2.1 + seed + index * 1.9) * 0.3;
    ctx.save();
    ctx.translate(pivotX, -58);
    ctx.rotate(swing);
    ctx.strokeStyle = 'rgba(120, 96, 70, 0.85)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-2.4, 0);
    ctx.lineTo(-2.4, 27);
    ctx.moveTo(2.4, 0);
    ctx.lineTo(2.4, 27);
    ctx.stroke();
    fillRounded(ctx, -4.4, 26, 8.8, 3.8, 1.9, index === 0 ? '#ffd166' : '#6fd3c7');
    ctx.restore();
  }

  // slide tower
  fillRounded(ctx, 6, -38, 3.4, 35, 1.7, '#3f8fd0');
  fillRounded(ctx, 19.5, -38, 3.4, 35, 1.7, '#3f8fd0');
  fillRounded(ctx, 4.4, -39.4, 23.6, 5.4, 2.7, '#ffd166');
  fillRounded(ctx, 4.4, -39.4, 23.6, 2, 1, '#ffe79e');

  // ladder
  ctx.strokeStyle = '#9a744e';
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0.8, -36);
  ctx.lineTo(0.8, -4);
  ctx.moveTo(4.6, -36);
  ctx.lineTo(4.6, -4);
  for (let rung = 0; rung < 5; rung += 1) {
    const ry = -31.5 + rung * 6.8;
    ctx.moveTo(0.8, ry);
    ctx.lineTo(4.6, ry);
  }
  ctx.stroke();

  // striped roof
  ctx.fillStyle = '#e85f4f';
  ctx.beginPath();
  ctx.moveTo(3.4, -40);
  ctx.lineTo(16.2, -61.5);
  ctx.lineTo(29, -40);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(9.8, -40);
  ctx.lineTo(16.2, -61.5);
  ctx.lineTo(22.6, -40);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff1c2';
  ctx.beginPath();
  ctx.arc(16.2, -62.6, 2.4, 0, TAU);
  ctx.fill();

  // slide chute
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#cfe6f7';
  ctx.lineWidth = 7.2;
  ctx.beginPath();
  ctx.moveTo(21.6, -35.6);
  ctx.quadraticCurveTo(31.5, -34, 33.4, -12.5);
  ctx.quadraticCurveTo(33.9, -7.6, 36.6, -6.4);
  ctx.stroke();
  ctx.strokeStyle = '#58b7f0';
  ctx.lineWidth = 5.0;
  ctx.beginPath();
  ctx.moveTo(21.6, -35.6);
  ctx.quadraticCurveTo(31.5, -34, 33.4, -12.5);
  ctx.quadraticCurveTo(33.9, -7.6, 36.6, -6.4);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(22.6, -38.2);
  ctx.quadraticCurveTo(33.6, -36, 36.0, -13.4);
  ctx.stroke();

  // bouncing ball
  const bounce = Math.abs(Math.sin(time * 2.8 + seed * 2));
  const ballX = -3.5 + Math.sin(time * 1.1 + seed) * 2.2;
  const ballY = -9 - bounce * 9;
  ctx.fillStyle = 'rgba(24, 40, 36, 0.16)';
  ctx.beginPath();
  ctx.ellipse(ballX, -2.6, 4.2 - bounce * 1.2, 1.5, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ff8b73';
  ctx.beginPath();
  ctx.arc(ballX, ballY, 4.2, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(ballX, ballY, 4.2, -0.6, 1.1);
  ctx.stroke();

  if (level >= 3) {
    const spin = time * 2.6 + seed;
    ctx.strokeStyle = '#8a6a4a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(16.2, -62);
    ctx.lineTo(16.2, -72);
    ctx.stroke();
    for (let index = 0; index < 4; index += 1) {
      const angle = spin + (index * Math.PI) / 2;
      ctx.fillStyle = index % 2 === 0 ? '#6fd3c7' : '#ffb347';
      ctx.beginPath();
      ctx.moveTo(16.2, -72);
      ctx.lineTo(16.2 + Math.cos(angle) * 8.5, -72 + Math.sin(angle) * 8.5);
      ctx.quadraticCurveTo(
        16.2 + Math.cos(angle + 1.1) * 4.6,
        -72 + Math.sin(angle + 1.1) * 4.6,
        16.2,
        -72,
      );
      ctx.fill();
    }
    ctx.fillStyle = '#fff1c2';
    ctx.beginPath();
    ctx.arc(16.2, -72, 1.7, 0, TAU);
    ctx.fill();
  }

  if (level >= 4) {
    ctx.strokeStyle = 'rgba(138, 106, 74, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-25.5, -59.5);
    ctx.quadraticCurveTo(-4, -50, 10, -58.5);
    ctx.stroke();
    const flagColors = ['#ff8b73', '#ffd166', '#6fd3c7', '#7fb5f0', '#ffa8c4'];
    for (let index = 0; index < 5; index += 1) {
      const t = (index + 0.7) / 5.8;
      const inv = 1 - t;
      const fx = inv * inv * -25.5 + 2 * inv * t * -4 + t * t * 10;
      const fy = inv * inv * -59.5 + 2 * inv * t * -50 + t * t * -58.5;
      ctx.fillStyle = flagColors[index % flagColors.length] ?? '#ffd166';
      ctx.beginPath();
      ctx.moveTo(fx - 2.3, fy);
      ctx.lineTo(fx + 2.3, fy);
      ctx.lineTo(fx, fy + 5.2);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (level >= 5) {
    fillRounded(ctx, -27.5, -61.4, 19, 1.8, 0.9, 'rgba(255, 214, 107, 0.95)');
    fillRounded(ctx, 4.4, -39.8, 23.6, 1.8, 0.9, 'rgba(255, 214, 107, 0.95)');
    for (let index = 0; index < 4; index += 1) {
      const angle = time * 1.4 + index * (TAU / 4) + seed;
      drawSparkle(
        ctx,
        Math.cos(angle) * 30,
        -46 + Math.sin(angle * 1.3) * 14,
        2.6,
        'rgba(255, 236, 150, 0.95)',
      );
    }
  }
}

function drawCrystal(ctx: CanvasRenderingContext2D, building: Building, time: number): void {
  const level = building.level;
  const seed = Math.abs(building.id) * 0.43;
  const bob = Math.sin(time * 1.7 + seed) * 2.2;
  const pulse = 0.72 + 0.28 * Math.sin(time * 2.2 + seed);

  const halo = ctx.createRadialGradient(0, -54 + bob, 4, 0, -54 + bob, 54 + level * 3);
  halo.addColorStop(0, `rgba(178, 146, 255, ${0.36 + level * 0.03})`);
  halo.addColorStop(0.55, `rgba(120, 222, 255, ${0.14 * pulse + 0.06})`);
  halo.addColorStop(1, 'rgba(120, 222, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, -54 + bob, 54 + level * 3, 0, TAU);
  ctx.fill();

  if (level >= 4) {
    // rising mana light pillars
    for (const side of [-1, 0, 1] as const) {
      const beamX = side * 15;
      const beam = ctx.createLinearGradient(0, -40, 0, -104);
      beam.addColorStop(0, `rgba(170, 230, 255, ${0.14 * pulse})`);
      beam.addColorStop(1, 'rgba(170, 230, 255, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(beamX - 3.2, -40);
      ctx.lineTo(beamX - 1.4, -104);
      ctx.lineTo(beamX + 1.4, -104);
      ctx.lineTo(beamX + 3.2, -40);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.fillStyle = 'rgba(24, 40, 36, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 29, 7.2, 0, 0, TAU);
  ctx.fill();

  // stone pedestal
  fillRounded(ctx, -23, -10, 46, 11, 5, '#7d7b96');
  fillRounded(ctx, -23, -10, 46, 3.4, 1.7, '#a9a7c4');
  fillRounded(ctx, -15, -18, 30, 9, 4, '#918fae');
  fillRounded(ctx, -15, -18, 30, 2.8, 1.4, '#c3c1dc');
  ctx.fillStyle = 'rgba(90, 88, 120, 0.4)';
  for (const dx of [-12, -4, 4, 12] as const) {
    ctx.beginPath();
    ctx.arc(dx, -5.2, 1.5, 0, TAU);
    ctx.fill();
  }

  // rune ring
  ctx.strokeStyle = `rgba(150, 230, 255, ${0.45 + 0.3 * Math.sin(time * 3 + seed)})`;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, -19.5 + Math.sin(time * 1.7 + seed) * 0.8, 16.5, 4.2, 0, 0, TAU);
  ctx.stroke();

  ctx.save();
  ctx.translate(0, -54 + bob);

  const sideCrystals =
    level >= 5 ? [-1.0, 1.0, -0.55, 0.55] : level >= 3 ? [-0.82, 0.82] : level >= 2 ? [0.82] : [];
  for (const offset of sideCrystals) {
    const sideScale = Math.abs(offset) > 0.9 ? 0.66 : 0.5;
    const len = 22 * sideScale + level * 1.2;
    const wid = 7.5 * sideScale + level * 0.5;
    ctx.save();
    ctx.translate(offset * 21, 8 - Math.sin(time * 1.9 + seed + offset) * 1.4);
    ctx.rotate(offset * 0.28);
    const sideGradient = ctx.createLinearGradient(0, -len, 0, len);
    sideGradient.addColorStop(0, '#d8f6ff');
    sideGradient.addColorStop(0.55, '#8fd7f5');
    sideGradient.addColorStop(1, '#5b7fe0');
    ctx.fillStyle = sideGradient;
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(wid, -len * 0.3);
    ctx.lineTo(wid * 0.8, len * 0.55);
    ctx.lineTo(0, len * 0.9);
    ctx.lineTo(-wid * 0.8, len * 0.55);
    ctx.lineTo(-wid, -len * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  const halfHeight = 33 + level * 2.6;
  const halfWidth = 12.5 + level * 1.1;
  const crystal = ctx.createLinearGradient(-halfWidth, -halfHeight, halfWidth, halfHeight);
  crystal.addColorStop(0, '#f4efff');
  crystal.addColorStop(0.32, '#bfa8ff');
  crystal.addColorStop(0.68, '#8a6be8');
  crystal.addColorStop(1, '#5a3fc0');
  ctx.fillStyle = crystal;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(0, -halfHeight);
  ctx.lineTo(halfWidth, -halfHeight * 0.28);
  ctx.lineTo(halfWidth * 0.82, halfHeight * 0.55);
  ctx.lineTo(0, halfHeight);
  ctx.lineTo(-halfWidth * 0.82, halfHeight * 0.55);
  ctx.lineTo(-halfWidth, -halfHeight * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // facets and highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.beginPath();
  ctx.moveTo(0, -halfHeight);
  ctx.lineTo(-halfWidth, -halfHeight * 0.28);
  ctx.lineTo(-halfWidth * 0.82, halfHeight * 0.55);
  ctx.lineTo(0, halfHeight);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(0, -halfHeight);
  ctx.lineTo(0, halfHeight);
  ctx.moveTo(-halfWidth, -halfHeight * 0.28);
  ctx.lineTo(0, halfHeight * 0.08);
  ctx.lineTo(halfWidth, -halfHeight * 0.28);
  ctx.stroke();
  drawSparkle(
    ctx,
    -halfWidth * 0.34,
    -halfHeight * 0.32 + Math.sin(time * 2.6 + seed) * 1.2,
    3.2 + level * 0.3,
    'rgba(255, 255, 255, 0.9)',
  );
  drawSparkle(
    ctx,
    halfWidth * 0.28,
    halfHeight * 0.18 + Math.cos(time * 2.1 + seed) * 1.0,
    2.0,
    'rgba(220, 244, 255, 0.85)',
  );
  ctx.restore();

  // orbiting mana motes
  const moteCount = 3 + level;
  for (let index = 0; index < moteCount; index += 1) {
    const angle = time * (0.85 + index * 0.06) + (index / moteCount) * TAU + seed;
    const radius = 24 + (index % 3) * 7;
    const mx = Math.cos(angle) * radius;
    const my = -50 + Math.sin(angle) * radius * 0.62 + bob * 0.5;
    if (index % 2 === 0) {
      drawSparkle(ctx, mx, my, 2.4 + (index % 3) * 0.5, 'rgba(196, 236, 255, 0.9)');
    } else {
      ctx.fillStyle = 'rgba(206, 180, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(mx, my, 1.8, 0, TAU);
      ctx.fill();
    }
  }

  if (level >= 5) {
    ctx.strokeStyle = `rgba(255, 224, 138, ${0.55 + 0.3 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -54 + bob, 30, 9, -0.35 + Math.sin(time * 0.8 + seed) * 0.08, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 224, 138, 0.95)';
    ctx.beginPath();
    ctx.arc(0, -24 + bob * 0.4, 2.2, 0, TAU);
    ctx.fill();
  }
}

function drawWindmill(ctx: CanvasRenderingContext2D, building: Building, time: number): void {
  const level = building.level;
  const seed = Math.abs(building.id) * 0.37;
  const hubY = -68;
  const progress = clamp01(building.crop);

  ctx.fillStyle = 'rgba(24, 40, 36, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 28, 7, 0, 0, TAU);
  ctx.fill();

  // stone base
  fillRounded(ctx, -18, -10, 36, 10, 4, '#b9b3a4');
  fillRounded(ctx, -18, -10, 36, 3, 1.5, '#d9d4c6');

  // tapered tower
  const body = ctx.createLinearGradient(-15, 0, 15, 0);
  body.addColorStop(0, '#fff4dc');
  body.addColorStop(0.55, '#f4e2bf');
  body.addColorStop(1, '#d9bd92');
  ctx.fillStyle = body;
  ctx.strokeStyle = 'rgba(120, 84, 50, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-15, -8);
  ctx.lineTo(-11, -58);
  ctx.lineTo(11, -58);
  ctx.lineTo(15, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // timber beams
  ctx.strokeStyle = 'rgba(138, 90, 54, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-12.8, -24);
  ctx.lineTo(12.8, -24);
  ctx.moveTo(-11.6, -46);
  ctx.lineTo(11.6, -46);
  ctx.moveTo(-13.6, -9);
  ctx.lineTo(-11.4, -57);
  ctx.stroke();

  // door
  fillRounded(ctx, -5.4, -23, 10.8, 15, 5.2, '#9a6a42');
  fillRounded(ctx, -3.8, -21.6, 7.6, 12.4, 3.6, '#7a5030');
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(2.2, -15.2, 1.0, 0, TAU);
  ctx.fill();

  // window
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.arc(0, -35, 4.6, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#8a5a36';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -39.6);
  ctx.lineTo(0, -30.4);
  ctx.moveTo(-4.6, -35);
  ctx.lineTo(4.6, -35);
  ctx.stroke();

  // roof
  ctx.fillStyle = '#d95e4e';
  ctx.beginPath();
  ctx.moveTo(-13.8, -58);
  ctx.lineTo(0, -82);
  ctx.lineTo(13.8, -58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.moveTo(-13.8, -58);
  ctx.lineTo(0, -82);
  ctx.lineTo(0, -58);
  ctx.closePath();
  ctx.fill();
  fillRounded(ctx, -14.6, -60, 29.2, 4, 2, '#b84a3d');

  if (level >= 2) {
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = side < 0 ? '#2f9d94' : '#ee7c61';
      ctx.beginPath();
      ctx.moveTo(side * 15.6, -42);
      ctx.lineTo(side * 22.4, -39.6);
      ctx.lineTo(side * 21.2, -33.4);
      ctx.lineTo(side * 15.8, -35.4);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (level >= 4) {
    ctx.strokeStyle = 'rgba(138, 90, 54, 0.8)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-14, -58.6);
    ctx.quadraticCurveTo(-17, -52, -15.6, -46);
    ctx.moveTo(14, -58.6);
    ctx.quadraticCurveTo(17, -52, 15.6, -46);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(-15.8, -44.4, 2.2, 0, TAU);
    ctx.arc(15.8, -44.4, 2.2, 0, TAU);
    ctx.fill();
  }

  // rotating sails
  const bladeLength = 32 + (level - 1) * 2.2;
  const sailCloth = 10.5 + (level - 1) * 0.9;
  const rotation = time * (0.85 + level * 0.14) + seed;
  ctx.save();
  ctx.translate(0, hubY);
  ctx.rotate(rotation);
  for (let index = 0; index < 4; index += 1) {
    ctx.save();
    ctx.rotate((index * Math.PI) / 2);
    ctx.strokeStyle = '#8a5a36';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(0, -bladeLength);
    ctx.stroke();
    ctx.fillStyle = index % 2 === 0 ? '#fff3d6' : '#ffe3a8';
    ctx.beginPath();
    ctx.moveTo(3.2, -11);
    ctx.lineTo(3.2 + sailCloth * 0.5, -15);
    ctx.lineTo(3.2 + sailCloth * 0.5, -bladeLength + 3);
    ctx.lineTo(3.2, -bladeLength);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(138, 90, 54, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(3.2, -21);
    ctx.lineTo(3.2 + sailCloth * 0.5, -24);
    ctx.moveTo(3.2, -31);
    ctx.lineTo(3.2 + sailCloth * 0.5, -34);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // hub and production ring
  if (progress > 0.02) {
    ctx.strokeStyle = 'rgba(255, 214, 102, 0.8)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, hubY, 10.4, -Math.PI / 2, -Math.PI / 2 + TAU * progress);
    ctx.stroke();
  }
  ctx.fillStyle = level >= 3 ? '#ffd166' : '#c98a4e';
  ctx.beginPath();
  ctx.arc(0, hubY, 5.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.arc(-1.6, hubY - 1.8, 1.8, 0, TAU);
  ctx.fill();

  if (level >= 3) {
    for (const side of [-1, 1] as const) {
      drawSparkle(
        ctx,
        side * 18,
        -50 + Math.sin(time * 2 + seed + side) * 2,
        2.2,
        'rgba(255, 226, 140, 0.85)',
      );
    }
  }
  if (level >= 5) {
    fillRounded(ctx, -14.6, -60.6, 29.2, 1.8, 0.9, 'rgba(255, 214, 107, 0.95)');
    for (let index = 0; index < 3; index += 1) {
      const angle = time * 0.9 + index * 2.1 + seed;
      drawSparkle(
        ctx,
        Math.cos(angle) * 26,
        -44 + Math.sin(angle * 1.2) * 16,
        2.6,
        'rgba(255, 236, 150, 0.95)',
      );
    }
  }
}

function drawAltarLabel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  level: number,
  time: number,
): void {
  const text = `神壇 Lv.${level}`;
  const bob = Math.sin(time * 2.2) * 2;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.font = '700 12px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  const textWidth = ctx.measureText(text).width;
  const width = textWidth + 34;
  const height = 24;

  ctx.fillStyle = 'rgba(20, 45, 45, 0.16)';
  roundedPath(ctx, -width / 2 + 1, -height / 2 + 3, width, height, 12);
  ctx.fill();

  fillRounded(ctx, -width / 2, -height / 2, width, height, 12, 'rgba(255, 250, 240, 0.95)');
  roundedPath(ctx, -width / 2, -height / 2, width, height, 12);
  ctx.strokeStyle = 'rgba(31, 157, 146, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const iconX = -width / 2 + 14;
  ctx.fillStyle = '#2f9d94';
  ctx.beginPath();
  ctx.moveTo(iconX, -6.5);
  ctx.lineTo(iconX + 5, 0);
  ctx.lineTo(iconX, 6.5);
  ctx.lineTo(iconX - 5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b9f4ec';
  ctx.beginPath();
  ctx.moveTo(iconX - 1.5, -3);
  ctx.lineTo(iconX + 2, 0);
  ctx.lineTo(iconX - 1.5, 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#173f3d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 8, 0.5);

  ctx.fillStyle = 'rgba(255, 250, 240, 0.95)';
  ctx.beginPath();
  ctx.moveTo(-5, height / 2 - 1);
  ctx.lineTo(0, height / 2 + 6);
  ctx.lineTo(5, height / 2 - 1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawStatusBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: 'power' | 'ready' | 'water',
  time: number,
): void {
  const scale = 1 + Math.sin(time * 4.2) * 0.05;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(20, 45, 45, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 16, 11, 3, 0, 0, TAU);
  ctx.fill();
  fillRounded(ctx, -12, -12, 24, 24, 8, '#fffaf0');
  ctx.strokeStyle = 'rgba(30, 90, 86, 0.25)';
  ctx.lineWidth = 1.5;
  strokeRounded(ctx, -12, -12, 24, 24, 8, 'rgba(30, 90, 86, 0.25)', 1.5);
  ctx.fillStyle = '#fffaf0';
  ctx.beginPath();
  ctx.moveTo(-4, 11);
  ctx.lineTo(0, 17);
  ctx.lineTo(4, 11);
  ctx.closePath();
  ctx.fill();
  if (kind === 'power') {
    drawDropShape(ctx, 0, -1, 7, '#3f95db');
  } else if (kind === 'water') {
    drawDropShape(ctx, 0, -1, 7, '#3f95db');
    ctx.strokeStyle = '#e05a4a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, -6);
    ctx.lineTo(6, 6);
    ctx.stroke();
  } else {
    drawStarShape(ctx, 0, 0, 8, 3.4, 5);
    ctx.fillStyle = '#f0a62e';
    ctx.fill();
  }
  ctx.restore();
}
