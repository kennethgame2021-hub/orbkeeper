import { TAU, clamp, clamp01 } from '../core/math';
import type { PlanetViewController } from '../core/PlanetViewController';
import type { Selection, Tool, ToolPreview } from '../core/tools';
import { BUILDING_DEFS } from '../entities/buildings';
import type { Building } from '../entities/buildings';
import { FollowerState, OUTFIT_COLORS, SKIN_TONES, WISH_COLORS } from '../entities/followers';
import type { Follower } from '../entities/followers';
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
import { TERRAIN_INFO, TerrainType } from '../world/terrain';
import type { Tile } from '../world/terrain';

export interface RenderState {
  selection: Selection;
  hover: InfoSource | null;
  preview: ToolPreview | null;
  activeTool: Tool;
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
    gradient.addColorStop(0, '#69c2ec');
    gradient.addColorStop(0.45, '#a7e0f3');
    gradient.addColorStop(0.78, '#dff5e6');
    gradient.addColorStop(1, '#f6f2cf');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const sunX = width * 0.84;
    const sunY = height * 0.14;
    const glowRadius = Math.max(width, height) * 0.28;
    const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, glowRadius);
    glow.addColorStop(0, 'rgba(255, 246, 200, 0.75)');
    glow.addColorStop(0.35, 'rgba(255, 236, 170, 0.28)');
    glow.addColorStop(1, 'rgba(255, 236, 170, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    const pulse = 1 + Math.sin(time * 0.8) * 0.03;
    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(255, 246, 205, 0.92)';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 245, 0.8)';
    ctx.beginPath();
    ctx.arc(-6, -7, 12, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#ffffff';
    for (let index = 0; index < 5; index += 1) {
      const x = width * (0.12 + index * 0.19) + Math.sin(time * 0.2 + index) * 8;
      const y = height * (0.1 + ((index * 37) % 20) / 100);
      ctx.beginPath();
      ctx.ellipse(x, y, 70 - index * 6, 9, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawDecorativeClouds(ctx: CanvasRenderingContext2D, dt: number): void {
    const view = this.view;
    const zoom = view.zoom;
    for (const cloud of this.clouds) {
      cloud.angle = wrapPositive(cloud.angle + cloud.speed * dt);
      const alpha = wrapAngle(cloud.angle - view.angle);
      if (Math.abs(alpha) > 1.05) {
        continue;
      }
      const t = view.localTransform(cloud.angle, cloud.altitude);
      if (t.x < -220 || t.x > this.width + 220 || t.y > this.height + 120) {
        continue;
      }
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rotation);
      ctx.globalAlpha = 0.86 * (1 - Math.max(0, (Math.abs(alpha) - 0.75) / 0.3));
      drawCloudPuff(ctx, 'rgba(255,255,255,0.92)', 'rgba(255,255,255,0.98)', zoom * cloud.scale);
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
    earthGradient.addColorStop(0, '#8c5f41');
    earthGradient.addColorStop(0.7, '#6f4a33');
    earthGradient.addColorStop(1, '#553828');
    ctx.fillStyle = earthGradient;
    ctx.beginPath();
    ctx.arc(centerX, centerY, bodyRadius, 0, TAU);
    ctx.fill();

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
      this.drawTileRibbon(ctx, sim, tile);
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

  private drawTileRibbon(ctx: CanvasRenderingContext2D, sim: Simulation, tile: Tile): void {
    const startAngle = tile.index * TILE_ANGLE;
    const samples = 4;
    const ribbon: SurfaceSample[] = [];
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
      ribbon.push(this.view.surfacePoint(angle, height - 10));
      top.push(this.view.surfacePoint(angle, height));
    }

    const info = TERRAIN_INFO[tile.terrain];
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ribbon[0].x, ribbon[0].y);
    for (let index = 1; index < ribbon.length; index += 1) {
      ctx.lineTo(ribbon[index].x, ribbon[index].y);
    }
    ctx.strokeStyle = info.color;
    ctx.lineWidth = Math.max(7, 20 * zoom);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(top[0].x, top[0].y);
    for (let index = 1; index < top.length; index += 1) {
      ctx.lineTo(top[index].x, top[index].y);
    }
    ctx.strokeStyle = info.accent;
    ctx.lineWidth = Math.max(1.2, 3.2 * zoom);
    ctx.globalAlpha = 0.9;
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (tile.terrain === TerrainType.Water) {
      const sparkle = 0.35 + 0.25 * Math.sin(this.timeSeed(tile.index));
      ctx.strokeStyle = `rgba(255,255,255,${sparkle})`;
      ctx.lineWidth = Math.max(1, 2.2 * zoom);
      const start = this.view.surfacePoint(startAngle + TILE_ANGLE * 0.2, tile.height - 2);
      const end = this.view.surfacePoint(startAngle + TILE_ANGLE * 0.62, tile.height - 2);
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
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

  private timeSeed(index: number): number {
    return (index * 1.7) % TAU;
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
    if (tile.plant === 'none' || tile.buildingId !== null) {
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
    ctx.ellipse(0, 0, tile.plant === 'tree' ? 15 : 9, 4, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;

    if (tile.plant === 'tree') {
      const sway = Math.sin(time * 1.1 + tile.plantSeed * 8) * 0.045;
      ctx.rotate(sway);
      const scale = 0.45 + growth * 0.55;
      ctx.scale(scale, scale);
      fillRounded(ctx, -4, -30, 8, 30, 3, '#8a5a3a');
      fillRounded(ctx, -2, -30, 3, 30, 1.5, '#a36f49');
      const green = ['#4f9c55', '#5fae5d', '#6fbd66'][Math.floor(tile.plantSeed * 3) % 3];
      ctx.fillStyle = green;
      ctx.beginPath();
      ctx.arc(0, -38, 17, 0, TAU);
      ctx.arc(-12, -28, 12, 0, TAU);
      ctx.arc(12, -28, 12, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(-5, -44, 7, 0, TAU);
      ctx.fill();
    } else if (tile.plant === 'flower') {
      const scale = 0.45 + growth * 0.55;
      ctx.scale(scale, scale);
      ctx.strokeStyle = '#4e9a4f';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-2, -8, 1, -16);
      ctx.stroke();
      const petals = ['#ff9fb2', '#ffd76a', '#c6a8ff', '#fff1d6'][Math.floor(tile.plantSeed * 4) % 4];
      ctx.fillStyle = petals;
      for (let index = 0; index < 5; index += 1) {
        const angle = (index / 5) * TAU + tile.plantSeed * 2;
        ctx.beginPath();
        ctx.arc(1 + Math.cos(angle) * 4.2, -17 + Math.sin(angle) * 4.2, 3.2, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#f2b233';
      ctx.beginPath();
      ctx.arc(1, -17, 2.4, 0, TAU);
      ctx.fill();
    } else {
      const scale = 0.5 + growth * 0.5;
      ctx.scale(scale, scale);
      ctx.strokeStyle = '#5ea858';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (let index = -2; index <= 2; index += 1) {
        const sway = Math.sin(time * 1.6 + tile.plantSeed * 10 + index) * 1.6;
        ctx.beginPath();
        ctx.moveTo(index * 3.4, 0);
        ctx.quadraticCurveTo(index * 4 + sway, -6, index * 4.4 + sway * 1.4, -10 - (index % 2 === 0 ? 3 : 0));
        ctx.stroke();
      }
    }
    ctx.restore();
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

    for (const building of buildings) {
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

      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rotation);
      ctx.scale(this.view.zoom, this.view.zoom);
      if (selected) {
        this.drawSelectionGlow(ctx, building.type === 'altar' ? 36 : 40, time);
      }
      const pop = 1 + Math.sin(clamp01(building.anim) * Math.PI) * 0.14;
      ctx.scale(pop, pop);
      drawBuildingArt(ctx, building, tile, time, worshipers);
      ctx.restore();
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
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rotation);
      ctx.scale(this.view.zoom, this.view.zoom);
      ctx.globalAlpha = preview.valid ? 0.62 : 0.42;
      drawBuildingArt(ctx, ghost, tile, time, 0);
      ctx.globalAlpha = 1;
      const markY = -(BUILDING_DEFS[buildingType].hitHeight + 14);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, markY, 10, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (preview.valid) {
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
      ctx.restore();
    }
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
        ctx.ellipse(0, 0.8, 12 * shadowScale, 4 * shadowScale, 0, 0, TAU);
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
        drawFollowerOverlays(ctx, follower, time);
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

      drawFollowerOverlays(ctx, follower, time);
      ctx.restore();
    }
  }

  private drawFollowerSelection(ctx: CanvasRenderingContext2D, time: number): void {
    const pulse = 0.8 + 0.2 * Math.sin(time * 4.5);
    ctx.save();
    ctx.globalAlpha = 0.35 * pulse;
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.ellipse(0, 1, 20, 6.5, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255, 248, 220, 0.95)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 1, 20, 6.5, 0, 0, TAU);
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

function drawBuildingArt(
  ctx: CanvasRenderingContext2D,
  building: Building,
  tile: Tile,
  time: number,
  worshipers: number,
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
  ctx.ellipse(0, 1, 33, 8, 0, 0, TAU);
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

  fillRounded(ctx, -32, -11, 64, 12, 5, '#d8d0bd');
  fillRounded(ctx, -32, -11, 64, 4, 2, '#f1ebdb');
  fillRounded(ctx, -24, -19, 48, 9, 4, '#c5bca8');
  fillRounded(ctx, -11, -48, 22, 31, 5, '#d9d1be');
  fillRounded(ctx, -11, -48, 7, 31, 3.5, '#f0e9d8');
  ctx.strokeStyle = '#279b90';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(1, -34, 6, 0.4, Math.PI * 1.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -34, 2.2, 0, TAU);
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

  const bob = Math.sin(time * 2 + 0.5) * 3.5;
  const crystalY = -68 + bob;
  const size = level >= 3 ? 17 : level === 2 ? 15 : 13;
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
  if (worshipers > 0) {
    for (let index = 0; index < 3; index += 1) {
      const angle = time * 1.4 + index * 2.1;
      drawSparkle(
        ctx,
        Math.cos(angle) * 24,
        crystalY + Math.sin(angle * 1.3) * 12,
        3.2,
        'rgba(255, 244, 200, 0.9)',
      );
    }
  }
}

function drawFarm(ctx: CanvasRenderingContext2D, building: Building, time: number): void {
  const crop = clamp01(building.crop);
  const powered = building.power > 0.15;
  ctx.fillStyle = 'rgba(24, 40, 36, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 34, 8, 0, 0, TAU);
  ctx.fill();

  fillRounded(ctx, -33, -17, 66, 18, 6, '#8f5f3f');
  fillRounded(ctx, -31, -17, 62, 6, 3, '#a8744e');
  ctx.strokeStyle = 'rgba(90, 55, 30, 0.4)';
  ctx.lineWidth = 1.5;
  for (let row = 0; row < 2; row += 1) {
    ctx.beginPath();
    ctx.moveTo(-27, -10 + row * 5);
    ctx.lineTo(27, -10 + row * 5);
    ctx.stroke();
  }

  ctx.strokeStyle = '#b58a5e';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-31, -9);
  ctx.lineTo(-31, -30);
  ctx.moveTo(31, -9);
  ctx.lineTo(31, -30);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-33, -24);
  ctx.lineTo(33, -24);
  ctx.moveTo(-33, -16);
  ctx.lineTo(33, -16);
  ctx.stroke();

  const rows = 2;
  const columns = 5;
  const plantColor = powered
    ? crop >= 0.92
      ? '#f2c14e'
      : crop > 0.55
        ? '#8cc65c'
        : '#79b85a'
    : '#9aa57f';
  const height = 5 + crop * 17;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x = -24 + column * 12 + (row % 2) * 3;
      const baseY = -11 + row * 5;
      const sway = powered ? Math.sin(time * 1.8 + column + row) * 1.4 : -3;
      ctx.strokeStyle = plantColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x, baseY);
      ctx.quadraticCurveTo(x + sway * 0.4, baseY - height * 0.55, x + sway, baseY - height);
      ctx.stroke();
      if (crop > 0.35) {
        ctx.fillStyle = powered && crop >= 0.92 ? '#ffe08a' : plantColor;
        ctx.beginPath();
        ctx.ellipse(x + sway - 3.5, baseY - height * 0.72, 3.6, 2, -0.6, 0, TAU);
        ctx.ellipse(x + sway + 3.5, baseY - height * 0.55, 3.6, 2, 0.6, 0, TAU);
        ctx.fill();
      }
    }
  }

  if (!powered) {
    drawStatusBubble(ctx, 0, -50 + Math.sin(time * 3) * 1.5, 'power', time);
  } else if (crop >= 1) {
    drawStatusBubble(ctx, 0, -54 + Math.sin(time * 3.4) * 1.5, 'ready', time);
  }
}

function drawOrchard(ctx: CanvasRenderingContext2D, building: Building, time: number): void {
  const crop = clamp01(building.crop);
  const powered = building.power > 0.15;
  ctx.fillStyle = 'rgba(24, 40, 36, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 35, 8, 0, 0, TAU);
  ctx.fill();
  fillRounded(ctx, -34, -14, 68, 15, 7, '#7fa45c');
  fillRounded(ctx, -31, -15, 62, 5, 2.5, '#98be70');
  fillRounded(ctx, -28, -7, 56, 7, 3, '#8f5f3f');

  const positions = building.level >= 3 ? [-20, 0, 20] : [-14, 14];
  for (let index = 0; index < positions.length; index += 1) {
    const x = positions[index];
    const sway = Math.sin(time * 1.2 + index * 1.3) * 0.04;
    ctx.save();
    ctx.translate(x, -10);
    ctx.rotate(sway);
    const scale = building.level >= 3 && index === 1 ? 0.9 : 1;
    ctx.scale(scale, scale);
    fillRounded(ctx, -3.5, -28, 7, 28, 3, '#8a5a3a');
    ctx.fillStyle = powered ? (crop > 0.7 ? '#5aa85a' : '#7aae62') : '#9aa58a';
    ctx.beginPath();
    ctx.arc(0, -35, 16, 0, TAU);
    ctx.arc(-11, -26, 11, 0, TAU);
    ctx.arc(11, -26, 11, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.arc(-5, -41, 6.5, 0, TAU);
    ctx.fill();
    const fruitCount = Math.floor(crop * 6);
    for (let fruit = 0; fruit < fruitCount; fruit += 1) {
      const angle = fruit * 1.05 + index;
      const fx = Math.cos(angle) * 11;
      const fy = -32 + Math.sin(angle) * 8;
      ctx.fillStyle = fruit % 2 === 0 ? '#f28b5b' : '#ffc857';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.8, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  if (!powered) {
    drawStatusBubble(ctx, 0, -66 + Math.sin(time * 3) * 1.5, 'power', time);
  } else if (crop >= 1) {
    drawStatusBubble(ctx, 0, -68 + Math.sin(time * 3.4) * 1.5, 'ready', time);
  }
}

function drawHouse(ctx: CanvasRenderingContext2D, building: Building, time: number): void {
  const roofColors = ['#e8785a', '#2f9d94', '#7a6bd6', '#e3a53a'];
  const roof = roofColors[building.id % roofColors.length];
  const wall = ['#fff1d6', '#ffe8d2', '#eef7e4', '#f6ecff'][building.id % 4];
  const level = building.level;
  const bodyHeight = 40 + (level >= 3 ? 6 : 0);

  ctx.fillStyle = 'rgba(24, 40, 36, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 28, 7, 0, 0, TAU);
  ctx.fill();

  if (level >= 2) {
    fillRounded(ctx, 15, -27, 20, 27, 4, shade(wall, 0.93));
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(13, -27);
    ctx.lineTo(25, -40);
    ctx.lineTo(38, -27);
    ctx.closePath();
    ctx.fill();
  }

  fillRounded(ctx, -22, -bodyHeight, 44, bodyHeight, 5, wall);
  fillRounded(ctx, -22, -bodyHeight, 44, 6, 3, 'rgba(255,255,255,0.45)');

  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(-29, -bodyHeight + 2);
  ctx.quadraticCurveTo(-25, -bodyHeight - 22, 0, -bodyHeight - 26);
  ctx.quadraticCurveTo(25, -bodyHeight - 22, 29, -bodyHeight + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.moveTo(-20, -bodyHeight - 7);
  ctx.quadraticCurveTo(-10, -bodyHeight - 20, 0, -bodyHeight - 22);
  ctx.quadraticCurveTo(-8, -bodyHeight - 12, -12, -bodyHeight - 3);
  ctx.closePath();
  ctx.fill();

  fillRounded(ctx, -7, -19, 14, 19, 6, '#8a5a3a');
  ctx.fillStyle = '#ffd27a';
  ctx.beginPath();
  ctx.arc(4, -9, 1.6, 0, TAU);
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

  if (level >= 2) {
    fillRounded(ctx, 19, -23, 9, 9, 2.5, '#ffe6a3');
    fillRounded(ctx, 9, -bodyHeight - 24, 8, 14, 2, '#b98564');
    for (let index = 0; index < 2; index += 1) {
      const puff = (time * 0.45 + index * 0.5 + building.id * 0.13) % 1;
      ctx.fillStyle = `rgba(255,255,255,${(1 - puff) * 0.55})`;
      ctx.beginPath();
      ctx.arc(13 + puff * 8, -bodyHeight - 28 - puff * 18, 3 + puff * 3.5, 0, TAU);
      ctx.fill();
    }
  }

  if (level >= 3) {
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-24, -bodyHeight - 20);
    ctx.lineTo(-24, -bodyHeight - 42);
    ctx.stroke();
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath();
    ctx.moveTo(-24, -bodyHeight - 42);
    ctx.lineTo(-10 + Math.sin(time * 4) * 2, -bodyHeight - 37);
    ctx.lineTo(-24, -bodyHeight - 32);
    ctx.closePath();
    ctx.fill();
  }
}

function drawWatchtower(ctx: CanvasRenderingContext2D, building: Building, time: number): void {
  const level = building.level;
  const height = 56 + (level - 1) * 8;
  ctx.fillStyle = 'rgba(24, 40, 36, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 25, 6.5, 0, 0, TAU);
  ctx.fill();

  ctx.fillStyle = '#c7ccd0';
  ctx.beginPath();
  ctx.moveTo(-18, 0);
  ctx.lineTo(-13, -height);
  ctx.lineTo(13, -height);
  ctx.lineTo(18, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(-18, 0);
  ctx.lineTo(-13, -height);
  ctx.lineTo(-6, -height);
  ctx.lineTo(-10, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90, 100, 110, 0.35)';
  ctx.lineWidth = 1.4;
  for (let index = 1; index < 4; index += 1) {
    const y = (-height * index) / 4;
    ctx.beginPath();
    ctx.moveTo(-15, y);
    ctx.lineTo(15, y);
    ctx.stroke();
  }

  fillRounded(ctx, -5, -height + 14, 10, 15, 5, '#4d5b6b');
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath();
  ctx.arc(0, -height + 21, 2.6, 0, TAU);
  ctx.fill();

  fillRounded(ctx, -22, -height - 5, 44, 7, 3, '#a9774c');
  fillRounded(ctx, -22, -height - 5, 44, 3, 1.5, '#c99565');
  for (let index = -2; index <= 2; index += 1) {
    fillRounded(ctx, index * 8 - 1.5, -height - 13, 3, 9, 1.5, '#b9855a');
  }

  ctx.fillStyle = '#d96b52';
  ctx.beginPath();
  ctx.moveTo(-22, -height - 13);
  ctx.lineTo(0, -height - 34);
  ctx.lineTo(22, -height - 13);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath();
  ctx.moveTo(-15, -height - 16);
  ctx.lineTo(0, -height - 31);
  ctx.lineTo(-2, -height - 16);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#8a5a3a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -height - 34);
  ctx.lineTo(0, -height - 52);
  ctx.stroke();
  ctx.fillStyle = '#2f9d94';
  ctx.beginPath();
  ctx.moveTo(0, -height - 52);
  ctx.lineTo(15 + Math.sin(time * 5) * 2.5, -height - 47);
  ctx.lineTo(0, -height - 42);
  ctx.closePath();
  ctx.fill();
}

function drawStatusBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: 'power' | 'ready',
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
  } else {
    drawStarShape(ctx, 0, 0, 8, 3.4, 5);
    ctx.fillStyle = '#f0a62e';
    ctx.fill();
  }
  ctx.restore();
}

function drawFollowerBody(
  ctx: CanvasRenderingContext2D,
  follower: Follower,
  time: number,
  drawShadow = true,
): void {
  const outfit = OUTFIT_COLORS[follower.outfit] ?? '#e8785a';
  const skin = SKIN_TONES[follower.skin] ?? '#ffe0c2';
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
      ? Math.abs(Math.sin(follower.stateTime * 9)) * 6
      : 0;
  const bob = held
    ? Math.sin(time * 9 + follower.seed * 8) * 1.2
    : basking
      ? Math.sin(time * 1.8 + follower.seed * 6) * 0.9
      : moving
        ? Math.abs(Math.sin(walkPhase)) * 1.8
        : Math.sin(time * 2 + follower.seed * 8) * 0.6;
  const restOffset = !held && state === FollowerState.Rest && follower.arrived ? 4 : 0;
  const step = held
    ? Math.sin(time * 11 + follower.seed * 7) * 3
    : moving
      ? Math.sin(walkPhase) * 3.2
      : 0;

  if (drawShadow) {
    ctx.fillStyle = 'rgba(20, 42, 36, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 0.8, 12, 4, 0, 0, TAU);
    ctx.fill();
  }

  if (!held && (follower.blessedTimer > 0 || basking)) {
    const glow = ctx.createRadialGradient(0, -18 - hop, 3, 0, -18 - hop, basking ? 30 : 26);
    glow.addColorStop(
      0,
      basking ? 'rgba(255, 216, 110, 0.5)' : 'rgba(255, 224, 140, 0.5)',
    );
    glow.addColorStop(1, 'rgba(255, 224, 140, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -18 - hop, basking ? 30 : 26, 0, TAU);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(0, -bob - hop + restOffset);
  if (held) {
    ctx.rotate(Math.sin(time * 7 + follower.seed * 6) * 0.05);
  } else if (basking) {
    ctx.rotate(-0.09 + Math.sin(time * 1.6 + follower.seed * 6) * 0.035);
  } else if (state === FollowerState.Flee) {
    ctx.rotate(-0.16);
  }

  if (held) {
    const kick = Math.sin(time * 11 + follower.seed * 7) * 2.2;
    ctx.strokeStyle = '#6b4a35';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.5, -5);
    ctx.lineTo(-5.5 - kick * 0.4, 3 + kick);
    ctx.moveTo(4.5, -5);
    ctx.lineTo(5.5 + kick * 0.4, 3 - kick);
    ctx.stroke();
    ctx.fillStyle = '#6b4a35';
    ctx.beginPath();
    ctx.ellipse(-6 - kick * 0.4, 4.5 + kick, 3.2, 2.2, -0.2, 0, TAU);
    ctx.ellipse(6 + kick * 0.4, 4.5 - kick, 3.2, 2.2, 0.2, 0, TAU);
    ctx.fill();
  } else {
    ctx.fillStyle = '#6b4a35';
    ctx.beginPath();
    ctx.ellipse(-5 + step * 0.5, -1.4, 3.4, 2.4, 0, 0, TAU);
    ctx.ellipse(5 - step * 0.5, -1.4, 3.4, 2.4, 0, 0, TAU);
    ctx.fill();
  }

  const bodyGradient = ctx.createLinearGradient(0, -24, 0, -2);
  bodyGradient.addColorStop(0, shade(outfit, 1.08));
  bodyGradient.addColorStop(1, shade(outfit, 0.86));
  ctx.fillStyle = bodyGradient;
  ctx.beginPath();
  ctx.moveTo(-9, -4);
  ctx.quadraticCurveTo(-11, -21, 0, -23);
  ctx.quadraticCurveTo(11, -21, 9, -4);
  ctx.quadraticCurveTo(0, -1, -9, -4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath();
  ctx.ellipse(-3.5, -15, 2.4, 5.5, 0.25, 0, TAU);
  ctx.fill();
  fillRounded(ctx, -7, -9, 14, 4.5, 2.2, shade(outfit, 0.72));

  ctx.strokeStyle = shade(outfit, 0.8);
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  if (held) {
    const wave = Math.sin(time * 10 + follower.seed * 8) * 3.2;
    ctx.beginPath();
    ctx.moveTo(-7, -17);
    ctx.quadraticCurveTo(-13, -20, -17, -17 - wave);
    ctx.moveTo(7, -17);
    ctx.quadraticCurveTo(13, -20, 17, -17 + wave);
    ctx.stroke();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(-17.5, -17 - wave, 2.3, 0, TAU);
    ctx.arc(17.5, -17 + wave, 2.3, 0, TAU);
    ctx.fill();
  } else if (basking) {
    const sway = Math.sin(time * 2.1 + follower.seed * 7) * 2.2;
    ctx.beginPath();
    ctx.moveTo(-7, -17);
    ctx.quadraticCurveTo(-12, -18 - sway * 0.3, -16, -15 - sway);
    ctx.moveTo(7, -17);
    ctx.quadraticCurveTo(12, -18 + sway * 0.3, 16, -15 + sway);
    ctx.stroke();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(-16.5, -15 - sway, 2.3, 0, TAU);
    ctx.arc(16.5, -15 + sway, 2.3, 0, TAU);
    ctx.fill();
  } else if (state === FollowerState.Worship && follower.arrived) {
    const wave = Math.sin(follower.stateTime * 7) * 2.2;
    ctx.beginPath();
    ctx.moveTo(-7, -17);
    ctx.lineTo(-12, -27 + wave);
    ctx.moveTo(7, -17);
    ctx.lineTo(12, -27 - wave);
    ctx.stroke();
  } else if (state === FollowerState.Cheer) {
    const wave = Math.sin(follower.stateTime * 10) * 2.5;
    ctx.beginPath();
    ctx.moveTo(-7, -17);
    ctx.lineTo(-13, -28 + wave);
    ctx.moveTo(7, -17);
    ctx.lineTo(13, -28 - wave);
    ctx.stroke();
  } else if (state === FollowerState.Flee) {
    ctx.beginPath();
    ctx.moveTo(6, -17);
    ctx.lineTo(15, -22);
    ctx.moveTo(-6, -16);
    ctx.lineTo(-14, -10);
    ctx.stroke();
  } else if (state === FollowerState.Work && follower.arrived) {
    const swing = Math.sin(follower.stateTime * 8) * 0.8;
    ctx.beginPath();
    ctx.moveTo(-6, -17);
    ctx.lineTo(-10, -10);
    ctx.stroke();
    ctx.save();
    ctx.translate(8, -16);
    ctx.rotate(-0.5 + swing);
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(0, -18);
    ctx.stroke();
    ctx.strokeStyle = '#c8d0d6';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-1, -18);
    ctx.lineTo(6, -15);
    ctx.stroke();
    ctx.restore();
  } else {
    const armSwing = moving ? Math.sin(walkPhase) * 3 : Math.sin(time * 2 + follower.seed * 5) * 1.2;
    ctx.beginPath();
    ctx.moveTo(-7, -17);
    ctx.lineTo(-11, -9 - armSwing);
    ctx.moveTo(7, -17);
    ctx.lineTo(11, -9 + armSwing);
    ctx.stroke();
  }

  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, -31, 9.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.arc(-3.5, -35, 4, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = '#4f8f4f';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.quadraticCurveTo(1, -45, 3, -46);
  ctx.stroke();
  ctx.fillStyle = '#6fbf66';
  ctx.beginPath();
  ctx.ellipse(5.2, -46.5, 3.6, 2.2, -0.5, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-2.4, -46, 3.1, 1.9, 0.55, 0, TAU);
  ctx.fill();

  if (held) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-3.2, -31.5, 2.6, 0, TAU);
    ctx.arc(3, -31.5, 2.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#243b3a';
    ctx.beginPath();
    ctx.arc(-3, -31.3, 1.4, 0, TAU);
    ctx.arc(3.2, -31.3, 1.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(238, 124, 97, 0.5)';
    ctx.beginPath();
    ctx.arc(-6, -28.4, 2, 0, TAU);
    ctx.arc(5.8, -28.4, 2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#7c4a3a';
    ctx.beginPath();
    ctx.ellipse(0, -27.4, 2.1, 2.7, 0, 0, TAU);
    ctx.fill();
  } else {
    if (basking) {
      ctx.strokeStyle = '#243b3a';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4.8, -31.2);
      ctx.quadraticCurveTo(-3.2, -33.4, -1.6, -31.2);
      ctx.moveTo(1.6, -31.2);
      ctx.quadraticCurveTo(3.2, -33.4, 4.8, -31.2);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#243b3a';
      ctx.beginPath();
      ctx.arc(-3.2, -31.5, 1.3, 0, TAU);
      ctx.arc(3, -31.5, 1.3, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = basking ? 'rgba(238, 124, 97, 0.62)' : 'rgba(238, 124, 97, 0.42)';
    ctx.beginPath();
    ctx.arc(-6, -28.4, basking ? 2.2 : 1.8, 0, TAU);
    ctx.arc(5.8, -28.4, basking ? 2.2 : 1.8, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#7c4a3a';
    ctx.lineWidth = basking ? 1.5 : 1.2;
    ctx.beginPath();
    if (basking) {
      ctx.arc(0, -28.6, 3.3, 0.18, Math.PI - 0.18);
    } else {
      ctx.arc(0, -28.6, 2.6, 0.25, Math.PI - 0.25);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawFollowerOverlays(ctx: CanvasRenderingContext2D, follower: Follower, time: number): void {
  const held = follower.held;
  const basking =
    !held &&
    follower.sunJoy > 0.05 &&
    follower.arrived &&
    (follower.state === FollowerState.Cheer || follower.state === FollowerState.Idle);
  const moving = !held && !follower.arrived && follower.targetAngle !== null;
  const hop =
    follower.state === FollowerState.Cheer && follower.arrived && !basking && !held
      ? Math.abs(Math.sin(follower.stateTime * 9)) * 6
      : 0;
  const bob = held
    ? Math.sin(time * 9 + follower.seed * 8) * 1.2
    : basking
      ? Math.sin(time * 1.8 + follower.seed * 6) * 0.9
      : moving
        ? Math.abs(Math.sin(follower.stateTime * 9)) * 1.8
        : Math.sin(time * 2 + follower.seed * 8) * 0.6;

  if (follower.wish) {
    const pulse = 1 + Math.sin(time * 3.2 + follower.id) * 0.055;
    const bubbleY = -63 - hop - bob * 0.4;
    ctx.save();
    ctx.translate(0, bubbleY);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(20, 45, 45, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, 16, 12, 3, 0, 0, TAU);
    ctx.fill();
    fillRounded(ctx, -12.5, -12.5, 25, 25, 8.5, '#fffaf0');
    strokeRounded(ctx, -12.5, -12.5, 25, 25, 8.5, 'rgba(30, 90, 86, 0.24)', 1.4);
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
    const y = -47 - Math.sin(time * 9 + follower.seed * 5) * 2;
    ctx.fillStyle = '#ee7c61';
    ctx.beginPath();
    ctx.arc(15, y, 6.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fffaf0';
    ctx.font = '700 10px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 15, y + 0.5);
    drawSparkle(ctx, -16, y + 3, 3.6, 'rgba(255, 224, 138, 0.95)');
    return;
  }

  if (basking) {
    const floatA = Math.sin(time * 1.7 + follower.seed * 9);
    const floatB = Math.sin(time * 1.4 + follower.seed * 5 + 1.7);
    ctx.save();
    ctx.globalAlpha = 0.9;
    drawMusicNote(
      ctx,
      18 + floatA * 2.5,
      -45 - ((time * 7 + follower.seed * 20) % 10),
      5.2,
      '#f0a62e',
      -0.15,
    );
    drawMusicNote(
      ctx,
      -19 - floatB * 2,
      -40 - ((time * 6 + follower.seed * 13 + 5) % 9),
      4.4,
      '#ee7c61',
      0.18,
    );
    ctx.restore();
    drawSparkle(ctx, 10, -57 + floatA * 1.5, 3.2, 'rgba(255, 224, 138, 0.95)');
    drawHeartShape(ctx, -11 + floatB * 1.5, -57, 4.2, 'rgba(255, 150, 150, 0.85)');
  }

  if (follower.state === FollowerState.Flee) {
    const y = -47 - hop;
    ctx.fillStyle = '#ee7c61';
    ctx.beginPath();
    ctx.arc(14, y, 6.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fffaf0';
    ctx.font = '700 10px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 14, y + 0.5);
  } else if (follower.state === FollowerState.Rest && follower.arrived) {
    ctx.fillStyle = 'rgba(47, 90, 86, 0.75)';
    ctx.font = '700 9px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const phase = follower.stateTime * 0.9;
    ctx.globalAlpha = 0.5 + 0.4 * Math.abs(Math.sin(phase));
    ctx.fillText('z', 12, -44 - ((phase * 5) % 8));
    ctx.globalAlpha = 0.7;
    ctx.fillText('z', 18, -50 - ((phase * 5 + 4) % 8));
    ctx.globalAlpha = 1;
  } else if (follower.state === FollowerState.Worship && follower.arrived) {
    const wave = Math.sin(follower.stateTime * 4) * 2;
    drawSparkle(ctx, 15, -44 + wave, 4, 'rgba(255, 224, 138, 0.95)');
  } else if (follower.state === FollowerState.Cheer && !basking) {
    const wave = Math.sin(follower.stateTime * 8) * 2;
    drawSparkle(ctx, -16, -44 + wave, 4, 'rgba(255, 224, 138, 0.95)');
    drawSparkle(ctx, 16, -40 - wave, 3.4, 'rgba(255, 160, 150, 0.95)');
  }

  if (follower.energy < 25) {
    const barY = follower.wish ? -83 : -48;
    ctx.fillStyle = 'rgba(20, 45, 45, 0.3)';
    fillRounded(ctx, -12, barY, 24, 4, 2, 'rgba(20, 45, 45, 0.28)');
    fillRounded(ctx, -12, barY, 24 * clamp01(follower.energy / 100), 4, 2, '#ee7c61');
  }
}
