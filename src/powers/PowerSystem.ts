import {
  PLANET_RADIUS,
  TILE_ARC,
  angleDistanceTiles,
  tileCenterAngle,
  wrapPositive,
} from '../world/arc';
import { POWER_DEFS } from './powers';
import type { ActiveEffect, PowerType } from './powers';
import type { SimulationContext } from '../systems/SimContext';

export class PowerSystem {
  constructor(private readonly ctx: SimulationContext) {}

  countActive(type: PowerType): number {
    let count = 0;
    for (const effect of this.ctx.state.effects) {
      if (effect.type === type) {
        count += 1;
      }
    }
    return count;
  }

  getEffect(id: number): ActiveEffect | undefined {
    return this.ctx.state.effects.find((effect) => effect.id === id);
  }

  moveEffect(id: number, centerAngle: number): void {
    const effect = this.getEffect(id);
    if (effect && effect.type !== 'lightning') {
      effect.centerAngle = wrapPositive(centerAngle);
    }
  }

  cast(type: PowerType, centerAngle: number): ActiveEffect | null {
    const def = POWER_DEFS[type];
    if (!this.ctx.resources.spendMana(def.cost)) {
      this.ctx.emit({
        type: 'toast',
        message: `魔力不足（需要 ${def.cost} 魔力）`,
        tone: 'warn',
      });
      this.ctx.emit({ type: 'sound', name: 'error' });
      return null;
    }

    const state = this.ctx.state;
    const effect: ActiveEffect = {
      id: state.nextId++,
      type,
      centerAngle: wrapPositive(centerAngle),
      radiusTiles: def.radiusTiles,
      elapsed: 0,
      duration: def.duration,
      notified: new Set<number>(),
      fulfilled: new Set<number>(),
      seed: (state.nextId * 0.6180339887) % 1,
      emitTimer: 0,
    };
    state.effects.push(effect);
    state.stats.powersCast += 1;

    if (type === 'lightning') {
      this.strikeLightning(effect);
    } else {
      this.ctx.emit({
        type: 'sound',
        name: type === 'rain' ? 'rain' : type === 'sunlight' ? 'sun' : 'bless',
      });
      this.ctx.followers.reactToWonder(
        type,
        effect.centerAngle,
        effect.radiusTiles,
        effect.notified,
        effect.fulfilled,
      );
      if (type === 'bless') {
        this.blessBuildings(effect);
      }
      this.emitAreaParticles(effect, 0.016);
    }

    return effect;
  }

  update(dt: number): void {
    const effects = this.ctx.state.effects;
    for (let index = effects.length - 1; index >= 0; index -= 1) {
      const effect = effects[index];
      effect.elapsed += dt;

      if (effect.type === 'rain') {
        this.ctx.world.applyRain(effect.centerAngle, effect.radiusTiles, dt);
        this.powerBuildings(effect, 'rain', dt);
        this.ctx.followers.reactToWonder(
          'rain',
          effect.centerAngle,
          effect.radiusTiles,
          effect.notified,
          effect.fulfilled,
        );
        this.emitAreaParticles(effect, dt);
      } else if (effect.type === 'sunlight') {
        this.ctx.world.applySun(effect.centerAngle, effect.radiusTiles, dt);
        this.powerBuildings(effect, 'sunlight', dt);
        this.ctx.followers.reactToWonder(
          'sunlight',
          effect.centerAngle,
          effect.radiusTiles,
          effect.notified,
          effect.fulfilled,
        );
        this.emitAreaParticles(effect, dt);
      } else if (effect.type === 'bless') {
        this.ctx.followers.reactToWonder(
          'bless',
          effect.centerAngle,
          effect.radiusTiles,
          effect.notified,
          effect.fulfilled,
        );
        this.blessBuildings(effect);
        this.emitAreaParticles(effect, dt);
      } else {
        this.emitLightningEmbers(effect, dt);
      }

      if (effect.elapsed >= effect.duration) {
        effects.splice(index, 1);
      }
    }
  }

  private strikeLightning(effect: ActiveEffect): void {
    const tile = this.ctx.world.getTileAtAngle(effect.centerAngle);
    const center = tileCenterAngle(tile.index);
    effect.centerAngle = center;

    const result = this.ctx.world.strikeTile(tile, () => this.ctx.random());
    const tileHeight = tile.height;

    if (result.hitBuilding && tile.buildingId !== null) {
      const building = this.ctx.buildings.getById(tile.buildingId);
      if (building) {
        building.power = Math.max(0, building.power - 0.5);
        building.crop = Math.max(0, building.crop - 0.15);
      }
      this.ctx.addFloatingText('建築受損', center, tileHeight + 78, '#ffe3b0', 16);
    }

    if (result.clearedRock) {
      this.ctx.resources.addFaith(5);
      this.ctx.addFloatingText('岩層淨化 +5 信仰', center, tileHeight + 38, '#ffe08a', 17);
      this.ctx.emit({ type: 'toast', message: '閃電淨化了遠古岩層！信仰 +5', tone: 'good' });
    } else if (result.ignited) {
      this.ctx.addFloatingText('植被起火！', center, tileHeight + 36, '#ff9d6c', 16);
    } else if (result.hitWater) {
      this.ctx.addFloatingText('水花四濺', center, tileHeight + 28, '#bfeaff', 15);
    }

    const scared = this.ctx.followers.reactToLightning(center, effect.radiusTiles);
    if (scared > 0) {
      this.ctx.addFloatingText(
        `${scared} 位信徒被嚇跑了`,
        center,
        tileHeight + 102,
        '#fff1d6',
        15,
      );
    }

    this.ctx.emit({ type: 'shake', strength: 13 });
    this.ctx.emit({ type: 'sound', name: 'lightning' });

    const strikePoint = this.ctx.view.surfacePoint(center, tileHeight + 8);
    const zoom = this.ctx.view.zoom;
    this.ctx.particles.burst(strikePoint.x, strikePoint.y, {
      count: 28,
      colors: ['#fff7c2', '#ffe066', '#ffffff', '#ffb347'],
      speed: [80, 280],
      size: [2.5, 5.5],
      life: [0.25, 0.65],
      gravity: 260,
      kind: 'spark',
    });
    this.ctx.particles.burst(strikePoint.x, strikePoint.y, {
      count: 10,
      colors: ['rgba(255,255,255,0.55)', 'rgba(200,215,225,0.5)'],
      speed: [20, 80],
      size: [8, 16],
      life: [0.5, 1.0],
      gravity: -30,
      kind: 'smoke',
    });
    this.ctx.particles.addRing(
      strikePoint.x,
      strikePoint.y,
      '#fff3b0',
      Math.max(44, 95 * zoom),
      5,
      0.45,
    );
  }

  private powerBuildings(effect: ActiveEffect, type: 'rain' | 'sunlight', dt: number): void {
    for (const building of this.ctx.state.buildings) {
      if (building.type !== 'farm' && building.type !== 'orchard') {
        continue;
      }
      const distance = angleDistanceTiles(
        effect.centerAngle,
        tileCenterAngle(building.tileIndex),
      );
      if (distance > effect.radiusTiles) {
        continue;
      }
      if (type === 'rain') {
        building.power = Math.min(1, building.power + dt * 0.5);
        building.crop = Math.min(1, building.crop + dt * 0.045);
      } else {
        building.power = Math.min(1, building.power + dt * 0.35);
        building.crop = Math.min(1, building.crop + dt * 0.055);
      }
    }
  }

  private blessBuildings(effect: ActiveEffect): void {
    for (const building of this.ctx.state.buildings) {
      if (building.type !== 'farm' && building.type !== 'orchard' && building.type !== 'dock') {
        continue;
      }
      if (
        angleDistanceTiles(effect.centerAngle, tileCenterAngle(building.tileIndex)) <=
        effect.radiusTiles
      ) {
        building.blessTimer = Math.max(building.blessTimer, 10);
      }
    }
  }

  private emitAreaParticles(effect: ActiveEffect, dt: number): void {
    const view = this.ctx.view;
    const anchor = view.localTransform(effect.centerAngle, 0);
    const zoom = view.zoom;
    const cos = Math.cos(anchor.rotation);
    const sin = Math.sin(anchor.rotation);
    const radiusWorld = effect.radiusTiles * TILE_ARC;

    const toScreen = (lx: number, ly: number): { x: number; y: number } => ({
      x: anchor.x + (lx * cos - ly * sin) * zoom,
      y: anchor.y + (lx * sin + ly * cos) * zoom,
    });
    const toVelocity = (lvx: number, lvy: number): { vx: number; vy: number } => ({
      vx: (lvx * cos - lvy * sin) * zoom,
      vy: (lvx * sin + lvy * cos) * zoom,
    });
    const groundY = (lx: number): number => {
      const clamped = Math.min(Math.abs(lx), PLANET_RADIUS * 0.92);
      return PLANET_RADIUS - Math.sqrt(Math.max(0, PLANET_RADIUS * PLANET_RADIUS - clamped * clamped));
    };

    if (effect.type === 'rain') {
      const dropCount = Math.floor(dt * 86 + Math.random());
      for (let index = 0; index < dropCount; index += 1) {
        const lx = (Math.random() * 2 - 1) * radiusWorld * 0.88;
        const start = toScreen(lx, -(170 + Math.random() * 60));
        const velocity = toVelocity(22 + Math.random() * 24, 430 + Math.random() * 130);
        this.ctx.particles.emit({
          x: start.x,
          y: start.y,
          vx: velocity.vx,
          vy: velocity.vy,
          life: 0.82 + Math.random() * 0.12,
          size: Math.max(1.8, 3 * zoom + 0.8),
          color: Math.random() < 0.5 ? '#bfe8ff' : '#8fd2ff',
          kind: 'drop',
          gravity: 0,
          drag: 0.1,
          rotation: anchor.rotation,
        });
      }
      const splashCount = Math.floor(dt * 28 + Math.random());
      for (let index = 0; index < splashCount; index += 1) {
        const lx = (Math.random() * 2 - 1) * radiusWorld * 0.9;
        const ground = toScreen(lx, groundY(lx) - 2);
        this.ctx.particles.emit({
          x: ground.x,
          y: ground.y,
          vx: (Math.random() * 2 - 1) * 42,
          vy: -(24 + Math.random() * 46),
          life: 0.32 + Math.random() * 0.14,
          size: Math.max(1.4, 2 * zoom + 0.5),
          color: '#d6f2ff',
          kind: 'spark',
          gravity: 300,
          drag: 0.6,
        });
      }
      return;
    }

    if (effect.type === 'sunlight') {
      const moteCount = Math.floor(dt * 18 + Math.random());
      for (let index = 0; index < moteCount; index += 1) {
        const lx = (Math.random() * 2 - 1) * radiusWorld * 0.9;
        const start = toScreen(lx, groundY(lx) - 4 - Math.random() * 18);
        const velocity = toVelocity((Math.random() * 2 - 1) * 12, -(26 + Math.random() * 34));
        this.ctx.particles.emit({
          x: start.x,
          y: start.y,
          vx: velocity.vx,
          vy: velocity.vy,
          life: 1.05 + Math.random() * 0.35,
          size: Math.max(2, 3.2 * zoom + 0.6),
          color: Math.random() < 0.5 ? '#ffd76a' : '#ffe9a6',
          kind: 'spark',
          gravity: -10,
          drag: 0.4,
        });
      }
      if (Math.random() < dt * 4) {
        const lx = (Math.random() * 2 - 1) * radiusWorld * 0.8;
        const start = toScreen(lx, groundY(lx) - 10 - Math.random() * 26);
        this.ctx.particles.emit({
          x: start.x,
          y: start.y,
          vx: (Math.random() * 2 - 1) * 10,
          vy: -24 * zoom,
          life: 1.2,
          size: Math.max(4, 7 * zoom),
          color: '#ffe9a6',
          kind: 'star',
          gravity: -16,
          drag: 0.3,
          rotation: Math.random() * 6.28,
          spin: (Math.random() * 2 - 1) * 1.5,
        });
      }
      return;
    }

    if (effect.type === 'bless') {
      const sparkleCount = Math.floor(dt * 20 + Math.random());
      for (let index = 0; index < sparkleCount; index += 1) {
        const lx = (Math.random() * 2 - 1) * radiusWorld * 0.92;
        const start = toScreen(lx, groundY(lx) - 8 - Math.random() * 28);
        const velocity = toVelocity((Math.random() * 2 - 1) * 22, -(28 + Math.random() * 46));
        const palette = ['#ffd27a', '#ffb199', '#fff1c2', '#f7a8c4'];
        this.ctx.particles.emit({
          x: start.x,
          y: start.y,
          vx: velocity.vx,
          vy: velocity.vy,
          life: 0.95 + Math.random() * 0.3,
          size: Math.max(3, 5.2 * zoom + 0.5),
          color: palette[Math.floor(Math.random() * palette.length)] ?? '#ffd27a',
          kind: Math.random() < 0.65 ? 'star' : 'heart',
          gravity: -22,
          drag: 0.5,
          rotation: (Math.random() * 2 - 1) * 0.4,
          spin: (Math.random() * 2 - 1) * 1.2,
        });
      }
      effect.emitTimer -= dt;
      if (effect.emitTimer <= 0) {
        effect.emitTimer = 0.42;
        const center = toScreen(0, groundY(0));
        this.ctx.particles.addRing(
          center.x,
          center.y,
          'rgba(255,214,130,0.78)',
          Math.max(32, radiusWorld * zoom * 0.95),
          3,
          0.85,
        );
      }
    }
  }

  private emitLightningEmbers(effect: ActiveEffect, dt: number): void {
    if (effect.elapsed > 0.5) {
      return;
    }
    const point = this.ctx.view.surfacePoint(
      effect.centerAngle,
      this.ctx.world.heightAtAngle(effect.centerAngle) + 5,
    );
    const count = Math.floor(dt * 50 + Math.random());
    for (let index = 0; index < count; index += 1) {
      this.ctx.particles.emit({
        x: point.x + (Math.random() * 2 - 1) * 12,
        y: point.y,
        vx: (Math.random() * 2 - 1) * 90,
        vy: -(40 + Math.random() * 130),
        life: 0.28 + Math.random() * 0.22,
        size: 2 + Math.random() * 2.4,
        color: Math.random() < 0.5 ? '#ffe066' : '#ffb347',
        kind: 'spark',
        gravity: 260,
        drag: 0.8,
      });
    }
  }
}
