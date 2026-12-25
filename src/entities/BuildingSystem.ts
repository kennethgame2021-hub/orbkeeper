import {
  BUILDING_DEFS,
  BUILDABLE_TYPES,
  createBuilding,
  getAltar,
  getRemoveRefund,
  getUnlockedBuildableTypes,
  getUpgradeCost,
  levelValue,
} from './buildings';
import type { Building, BuildingType } from './buildings';
import { FollowerState, firstWishCooldown } from './followers';
import type { Follower } from './followers';
import { TILE_ANGLE, angleDistanceTiles, tileCenterAngle, wrapPositive } from '../world/arc';
import type { SimulationContext } from '../systems/SimContext';
import { TERRAIN_INFO } from '../world/terrain';

export interface PlaceResult {
  ok: boolean;
  reason: string;
  building?: Building;
}

export interface UpgradePreview {
  cost: number | null;
  maxed: boolean;
  affordable: boolean;
  blocked: boolean;
  reason: string;
}

export interface FountainEffect {
  refreshPerSec: number;
  restBoost: number;
  radius: number;
  raining: boolean;
}

export interface PlaygroundEffect {
  wishBoost: number;
  energyPerSec: number;
  radius: number;
}

export interface RemoveResult {
  ok: boolean;
  reason: string;
  refund: number;
}

export class BuildingSystem {
  constructor(private readonly ctx: SimulationContext) {}

  getAltar(): Building | null {
    return getAltar(this.ctx.state.buildings);
  }

  getById(id: number): Building | null {
    return this.ctx.state.buildings.find((building) => building.id === id) ?? null;
  }

  getAtTile(tileIndex: number): Building | null {
    return this.ctx.state.buildings.find((building) => building.tileIndex === tileIndex) ?? null;
  }

  getAssignedWorkers(buildingId: number): Follower[] {
    return this.ctx.state.followers.filter((follower) => follower.jobId === buildingId);
  }

  getActiveWorkers(buildingId: number): Follower[] {
    return this.ctx.state.followers.filter(
      (follower) =>
        follower.jobId === buildingId &&
        follower.state === FollowerState.Work &&
        follower.arrived,
    );
  }

  getUpgradePreview(buildingId: number): UpgradePreview {
    const building = this.getById(buildingId);
    if (!building) {
      return { cost: null, maxed: true, affordable: false, blocked: false, reason: '' };
    }
    const def = BUILDING_DEFS[building.type];
    const cost = getUpgradeCost(def, building.level);
    if (cost === null) {
      return { cost: null, maxed: true, affordable: false, blocked: false, reason: '' };
    }
    const block = this.getAltarLevelBlock(building);
    if (block.blocked) {
      return { cost, maxed: false, affordable: false, blocked: true, reason: block.reason };
    }
    return {
      cost,
      maxed: false,
      affordable: this.ctx.state.resources.faith + 1e-6 >= cost,
      blocked: false,
      reason: '',
    };
  }

  private getAltarLevelBlock(building: Building): { blocked: boolean; reason: string } {
    if (building.type === 'altar') {
      return { blocked: false, reason: '' };
    }
    const altar = getAltar(this.ctx.state.buildings);
    const altarLevel = altar?.level ?? 0;
    if (altarLevel < building.level + 1) {
      return { blocked: true, reason: `需要神壇 Lv.${building.level + 1}` };
    }
    return { blocked: false, reason: '' };
  }

  canPlace(type: BuildingType, tileIndex: number): { ok: boolean; reason: string } {
    const def = BUILDING_DEFS[type];
    if (!def.buildable) {
      return { ok: false, reason: '此建築無法直接建造' };
    }
    const unlock = this.getUnlockFor(type);
    if (!unlock.unlocked) {
      return { ok: false, reason: unlock.reason };
    }
    const tile = this.ctx.world.getTile(tileIndex);
    if (!TERRAIN_INFO[tile.terrain].buildable) {
      return { ok: false, reason: '這裡無法建造' };
    }
    if (tile.buildingId !== null) {
      return { ok: false, reason: '這塊地已被佔用' };
    }
    if (tile.fire > 0) {
      return { ok: false, reason: '火勢未熄，先降下甘霖吧' };
    }
    if (def.requiresWaterAdjacent && !this.ctx.world.hasWaterAdjacent(tileIndex)) {
      return { ok: false, reason: '需要緊鄰水域（可先在旁邊造湖）' };
    }
    if (this.ctx.state.resources.faith + 1e-6 < def.cost) {
      return { ok: false, reason: `信仰不足（需要 ${def.cost}）` };
    }
    return { ok: true, reason: '' };
  }

  place(type: BuildingType, tileIndex: number): PlaceResult {
    const check = this.canPlace(type, tileIndex);
    if (!check.ok) {
      return { ok: false, reason: check.reason };
    }
    const def = BUILDING_DEFS[type];
    const state = this.ctx.state;
    const beforeUnlocked = getUnlockedBuildableTypes(state);
    if (!this.ctx.resources.spendFaith(def.cost)) {
      return { ok: false, reason: '信仰不足' };
    }

    const building = createBuilding(state.nextId++, type, tileIndex, 1);
    state.buildings.push(building);

    const tile = this.ctx.world.getTile(tileIndex);
    tile.buildingId = building.id;
    tile.plant = 'none';
    tile.plantGrowth = 0;
    tile.growth = 0;
    tile.fire = 0;

    const center = tileCenterAngle(tileIndex);
    const point = this.ctx.view.surfacePoint(center, tile.height + 14);
    this.ctx.particles.addRing(point.x, point.y, '#fff0c2', 46 * this.ctx.view.zoom + 10, 4, 0.7);
    this.ctx.particles.burst(point.x, point.y, {
      count: 14,
      colors: ['#fff1c2', '#ffd27a', '#b9ead9'],
      speed: [40, 130],
      size: [3, 6],
      life: [0.45, 0.85],
      gravity: 90,
      kind: 'star',
    });
    this.ctx.addFloatingText(`${def.name}落成`, center, tile.height + 78, '#fff7e0', 17);
    this.ctx.emit({ type: 'sound', name: 'build' });

    if (type === 'house') {
      const spawnAngle = wrapPositive(center + (this.ctx.random() * 2 - 1) * TILE_ANGLE * 0.9);
      this.ctx.followers.spawn(spawnAngle, {
        wishCooldown: firstWishCooldown(() => this.ctx.random()),
      });
      this.ctx.emit({ type: 'toast', message: '民居落成！人口上限提升，新信徒加入', tone: 'good' });
    }

    this.emitNewUnlocks(beforeUnlocked);
    this.ctx.emit({ type: 'building-changed' });
    return { ok: true, reason: '', building };
  }

  canMove(buildingId: number, tileIndex: number): { ok: boolean; reason: string } {
    const building = this.getById(buildingId);
    if (!building) {
      return { ok: false, reason: '找不到建築' };
    }
    if (building.tileIndex === tileIndex) {
      return { ok: true, reason: '' };
    }
    const def = BUILDING_DEFS[building.type];
    const tile = this.ctx.world.getTile(tileIndex);
    if (!TERRAIN_INFO[tile.terrain].buildable) {
      return { ok: false, reason: '這裡無法建造' };
    }
    if (tile.buildingId !== null) {
      return { ok: false, reason: '這塊地已被佔用' };
    }
    if (tile.fire > 0) {
      return { ok: false, reason: '火勢未熄，先降下甘霖吧' };
    }
    if (def.requiresWaterAdjacent && !this.ctx.world.hasWaterAdjacent(tileIndex)) {
      return { ok: false, reason: '需要緊鄰水域（可先在旁邊造湖）' };
    }
    return { ok: true, reason: '' };
  }

  move(buildingId: number, tileIndex: number): PlaceResult {
    const building = this.getById(buildingId);
    if (!building) {
      return { ok: false, reason: '找不到建築' };
    }
    const check = this.canMove(buildingId, tileIndex);
    if (!check.ok) {
      return { ok: false, reason: check.reason };
    }
    if (building.tileIndex === tileIndex) {
      return { ok: true, reason: '', building };
    }
    const def = BUILDING_DEFS[building.type];
    const oldTile = this.ctx.world.getTile(building.tileIndex);
    const newTile = this.ctx.world.getTile(tileIndex);
    if (oldTile.buildingId === building.id) {
      oldTile.buildingId = null;
    }
    building.tileIndex = tileIndex;
    building.anim = 0;
    newTile.buildingId = building.id;
    newTile.plant = 'none';
    newTile.plantGrowth = 0;
    newTile.growth = 0;
    newTile.fire = 0;

    for (const follower of this.ctx.state.followers) {
      if (follower.state === FollowerState.Work && follower.jobId === building.id) {
        follower.arrived = false;
        follower.targetAngle = null;
        follower.pathDir = 0;
      } else if (
        follower.state === FollowerState.Worship &&
        follower.worshipId === building.id
      ) {
        follower.arrived = false;
        follower.targetAngle = null;
        follower.pathDir = 0;
      }
    }

    const center = tileCenterAngle(tileIndex);
    const altitude = newTile.height + def.hitHeight * 0.7;
    const point = this.ctx.view.surfacePoint(center, newTile.height + 14);
    this.ctx.particles.addRing(point.x, point.y, '#cfe9ff', 40 * this.ctx.view.zoom + 10, 3.5, 0.6);
    this.ctx.particles.burst(point.x, point.y, {
      count: 12,
      colors: ['#e8f6ff', '#bfe8ff', '#fff1c2', '#ffe08a'],
      speed: [35, 110],
      size: [3, 6],
      life: [0.4, 0.8],
      gravity: 70,
      kind: 'star',
    });
    this.ctx.addFloatingText(`${def.name}搬到新位置`, center, altitude + 14, '#e8f6ff', 17);
    this.ctx.emit({ type: 'sound', name: 'build' });
    this.ctx.emit({ type: 'building-changed' });
    return { ok: true, reason: '', building };
  }

  remove(buildingId: number): RemoveResult {
    const building = this.getById(buildingId);
    if (!building) {
      return { ok: false, reason: '找不到建築', refund: 0 };
    }
    if (building.type === 'altar') {
      return { ok: false, reason: '神壇是星核的中心，無法移除', refund: 0 };
    }
    const index = this.ctx.state.buildings.findIndex((item) => item.id === buildingId);
    if (index < 0) {
      return { ok: false, reason: '找不到建築', refund: 0 };
    }
    const def = BUILDING_DEFS[building.type];
    const refund = getRemoveRefund(def, building.level);
    const center = tileCenterAngle(building.tileIndex);
    const tile = this.ctx.world.getTile(building.tileIndex);
    this.ctx.state.buildings.splice(index, 1);
    if (tile.buildingId === buildingId) {
      tile.buildingId = null;
    }
    if (refund > 0) {
      this.ctx.resources.addFaith(refund);
    }
    this.ctx.followers.releaseFromBuilding(buildingId, building.type, center, 2.2);

    const altitude = tile.height + def.hitHeight * 0.75;
    const point = this.ctx.view.surfacePoint(center, tile.height + def.hitHeight * 0.45);
    this.ctx.particles.addRing(
      point.x,
      point.y,
      'rgba(255, 227, 194, 0.85)',
      34 * this.ctx.view.zoom + 8,
      3,
      0.55,
    );
    this.ctx.particles.burst(point.x, point.y, {
      count: 14,
      colors: ['#f4e6cf', '#d9c7ac', '#fff1c2', '#e6b98a'],
      speed: [30, 95],
      size: [4, 9],
      life: [0.4, 0.85],
      gravity: 40,
      kind: 'smoke',
    });
    this.ctx.addFloatingText(
      refund > 0 ? `已移除${def.name} · 退還 ${refund} 信仰` : `已移除${def.name}`,
      center,
      altitude + 12,
      '#ffe3c2',
      17,
    );
    this.ctx.emit({ type: 'sound', name: 'reclaim' });
    this.ctx.emit({ type: 'building-changed' });
    return { ok: true, reason: '', refund };
  }

  upgrade(buildingId: number): PlaceResult {
    const building = this.getById(buildingId);
    if (!building) {
      return { ok: false, reason: '找不到建築' };
    }
    const def = BUILDING_DEFS[building.type];
    const cost = getUpgradeCost(def, building.level);
    if (cost === null) {
      return { ok: false, reason: '已達最高等級' };
    }
    const block = this.getAltarLevelBlock(building);
    if (block.blocked) {
      return { ok: false, reason: block.reason };
    }
    if (!this.ctx.resources.spendFaith(cost)) {
      return { ok: false, reason: `信仰不足（需要 ${cost}）` };
    }

    const state = this.ctx.state;
    const beforeUnlocked = getUnlockedBuildableTypes(state);
    building.level += 1;
    building.anim = 0;
    const center = tileCenterAngle(building.tileIndex);
    const tile = this.ctx.world.getTile(building.tileIndex);
    const altitude = tile.height + def.hitHeight * 0.75;
    const point = this.ctx.view.surfacePoint(center, altitude);

    if (building.type === 'altar') {
      const newManaMax = 100 + (building.level - 1) * 20;
      this.ctx.resources.setManaMax(newManaMax);
      this.ctx.resources.addMana(20);
      this.ctx.addFloatingText(`神壇 Lv.${building.level} · 魔力上限 +20`, center, altitude + 20, '#8fe9df', 17);
    } else if (building.type === 'house') {
      const spawnAngle = wrapPositive(center + (this.ctx.random() * 2 - 1) * TILE_ANGLE * 0.9);
      this.ctx.followers.spawn(spawnAngle, {
        wishCooldown: firstWishCooldown(() => this.ctx.random()),
      });
      this.ctx.addFloatingText(`民居 Lv.${building.level}`, center, altitude, '#fff7e0', 17);
    } else {
      this.ctx.addFloatingText(`${def.name} Lv.${building.level}`, center, altitude, '#fff7e0', 17);
    }

    this.ctx.particles.addRing(point.x, point.y, '#ffe08a', 54 * this.ctx.view.zoom + 10, 4, 0.75);
    this.ctx.particles.burst(point.x, point.y, {
      count: 18,
      colors: ['#ffe08a', '#fff4cf', '#ffd27a', '#b9ead9'],
      speed: [45, 150],
      size: [3, 6.5],
      life: [0.5, 1.0],
      gravity: -20,
      kind: 'star',
    });
    this.ctx.emit({ type: 'sound', name: 'upgrade' });
    this.emitNewUnlocks(beforeUnlocked);
    this.ctx.emit({ type: 'building-changed' });
    return { ok: true, reason: '', building };
  }

  update(dt: number): void {
    for (const building of this.ctx.state.buildings) {
      building.anim = Math.min(1, building.anim + dt * 2.2);
      building.blessTimer = Math.max(0, building.blessTimer - dt);
      if (building.type === 'windmill') {
        this.updateWindmill(building, dt);
        continue;
      }
      const isDock = building.type === 'dock';
      if (building.type !== 'farm' && building.type !== 'orchard' && !isDock) {
        continue;
      }
      const def = BUILDING_DEFS[building.type];
      if (isDock) {
        building.power = 0;
        if (!this.ctx.world.hasWaterAdjacent(building.tileIndex)) {
          building.harvestTimer = 0;
          continue;
        }
      } else {
        building.power = Math.max(0, building.power - (def.powerDecay ?? 0.009) * dt);
      }
      const activeWorkers = this.getActiveWorkers(building.id).length;
      const powerFactor = isDock ? 1 : building.power > 0.05 ? 1 : 0.15;

      if (building.crop < 1 && activeWorkers > 0) {
        const crew = isDock
          ? 1 + (activeWorkers - 1) * 0.3
          : 1 + (activeWorkers - 1) * 0.4;
        const growth =
          levelValue(def.growthRate, building.level, 0.022) *
          crew *
          (building.blessTimer > 0 ? 1.5 : 1) *
          powerFactor;
        building.crop = Math.min(1, building.crop + growth * dt);
      }

      if (building.crop >= 1) {
        if (activeWorkers > 0) {
          if (building.harvestTimer <= 0) {
            building.harvestTimer = 1.0;
          }
          building.harvestTimer -= dt;
          if (building.harvestTimer <= 0) {
            this.harvest(building);
          }
        } else {
          building.harvestTimer = 0;
        }
      } else {
        building.harvestTimer = 0;
      }
    }
  }

  private updateWindmill(building: Building, dt: number): void {
    const def = BUILDING_DEFS.windmill;
    const interval = Math.max(1, levelValue(def.intervalSec, building.level, 14));
    building.crop = Math.min(1, building.crop + dt / interval);
    if (building.crop < 1) {
      return;
    }
    building.crop = 0;
    building.anim = 0;
    const yieldAmount = Math.max(1, Math.round(levelValue(def.faithPerInterval, building.level, 1)));
    this.ctx.resources.addFaith(yieldAmount);
    const center = tileCenterAngle(building.tileIndex);
    const tile = this.ctx.world.getTile(building.tileIndex);
    const altitude = tile.height + def.hitHeight + 12;
    this.ctx.addFloatingText(`+${yieldAmount} 信仰`, center, altitude, '#f0a62e', 18);
    const point = this.ctx.view.surfacePoint(center, tile.height + def.hitHeight * 0.7);
    this.ctx.particles.burst(point.x, point.y, {
      count: 10,
      colors: ['#ffd76a', '#ffe9a6', '#fff4cf', '#bfe8ff'],
      speed: [35, 105],
      size: [3, 5.5],
      life: [0.45, 0.85],
      gravity: -30,
      kind: 'star',
    });
    this.ctx.emit({ type: 'sound', name: 'harvest' });
  }

  isRainingAt(angle: number): boolean {
    for (const effect of this.ctx.state.effects) {
      if (effect.type !== 'rain') {
        continue;
      }
      if (angleDistanceTiles(angle, effect.centerAngle) <= effect.radiusTiles + 0.45) {
        return true;
      }
    }
    return false;
  }

  getFountainEffectAt(angle: number): FountainEffect | null {
    let best: FountainEffect | null = null;
    for (const building of this.ctx.state.buildings) {
      if (building.type !== 'fountain') {
        continue;
      }
      const def = BUILDING_DEFS.fountain;
      const center = tileCenterAngle(building.tileIndex);
      const raining = this.isRainingAt(center);
      const radiusScale = raining ? (def.rainRadiusMultiplier ?? 1) : 1;
      const radius = levelValue(def.auraRadius, building.level, 2.5) * radiusScale;
      if (angleDistanceTiles(angle, center) > radius) {
        continue;
      }
      const boostScale = raining ? (def.rainBoostMultiplier ?? 1) : 1;
      const effect: FountainEffect = {
        refreshPerSec: levelValue(def.refreshPerSec, building.level, 0.7) * boostScale,
        restBoost:
          1 + (levelValue(def.restBoost, building.level, 1.25) - 1) * boostScale,
        radius,
        raining,
      };
      if (!best || effect.refreshPerSec > best.refreshPerSec) {
        best = effect;
      }
    }
    return best;
  }

  getRestRateAt(angle: number): number {
    let rate = 11;
    for (const building of this.ctx.state.buildings) {
      let recovery: number | null = null;
      if (building.type === 'house') {
        recovery = 11;
      } else if (building.type === 'fountain') {
        recovery = levelValue(BUILDING_DEFS.fountain.restRecovery, building.level, 14);
      } else if (building.type === 'campfire') {
        recovery = levelValue(BUILDING_DEFS.campfire.restRecovery, building.level, 12);
      }
      if (recovery === null) {
        continue;
      }
      if (angleDistanceTiles(angle, tileCenterAngle(building.tileIndex)) <= 1.35) {
        rate = Math.max(rate, recovery);
      }
    }
    const fountain = this.getFountainEffectAt(angle);
    if (fountain) {
      rate *= fountain.restBoost;
    }
    return rate;
  }

  getCampfireEffectAt(angle: number): { wishBoost: number; radius: number } | null {
    let best: { wishBoost: number; radius: number } | null = null;
    for (const building of this.ctx.state.buildings) {
      if (building.type !== 'campfire') {
        continue;
      }
      const def = BUILDING_DEFS.campfire;
      const radius = levelValue(def.auraRadius, building.level, 2.5);
      if (angleDistanceTiles(angle, tileCenterAngle(building.tileIndex)) > radius) {
        continue;
      }
      const wishBoost = levelValue(def.wishBoost, building.level, 0.5);
      if (!best || wishBoost > best.wishBoost) {
        best = { wishBoost, radius };
      }
    }
    return best;
  }

  getPlaygroundEffectAt(angle: number): PlaygroundEffect | null {
    let best: PlaygroundEffect | null = null;
    for (const building of this.ctx.state.buildings) {
      if (building.type !== 'playground') {
        continue;
      }
      const def = BUILDING_DEFS.playground;
      const radius = levelValue(def.auraRadius, building.level, 2.5);
      if (angleDistanceTiles(angle, tileCenterAngle(building.tileIndex)) > radius) {
        continue;
      }
      const wishBoost = levelValue(def.wishBoost, building.level, 0.8);
      const energyPerSec = levelValue(def.playEnergy, building.level, 1.4);
      if (!best || wishBoost > best.wishBoost) {
        best = { wishBoost, energyPerSec, radius };
      }
    }
    return best;
  }

  countPlaygroundVisitors(buildingId: number): number {
    const building = this.getById(buildingId);
    if (!building || building.type !== 'playground') {
      return 0;
    }
    const center = tileCenterAngle(building.tileIndex);
    let count = 0;
    for (const follower of this.ctx.state.followers) {
      if (follower.state !== FollowerState.Play) {
        continue;
      }
      const spot = follower.targetAngle ?? follower.angle;
      if (angleDistanceTiles(spot, center) <= 1.8) {
        count += 1;
      }
    }
    return count;
  }

  countCampfireVisitors(buildingId: number): number {
    const building = this.getById(buildingId);
    if (!building || building.type !== 'campfire') {
      return 0;
    }
    const center = tileCenterAngle(building.tileIndex);
    let count = 0;
    for (const follower of this.ctx.state.followers) {
      if (follower.state !== FollowerState.Cozy) {
        continue;
      }
      const spot = follower.targetAngle ?? follower.angle;
      if (angleDistanceTiles(spot, center) <= 1.6) {
        count += 1;
      }
    }
    return count;
  }

  isCalmedAt(angle: number): boolean {
    for (const building of this.ctx.state.buildings) {
      if (building.type !== 'watchtower') {
        continue;
      }
      const def = BUILDING_DEFS.watchtower;
      const radius = levelValue(def.calmRadius, building.level, 5);
      if (angleDistanceTiles(angle, tileCenterAngle(building.tileIndex)) <= radius) {
        return true;
      }
    }
    return false;
  }

  getHarvestBonusAt(angle: number): number {
    let bonus = 0;
    for (const building of this.ctx.state.buildings) {
      if (building.type !== 'watchtower') {
        continue;
      }
      const def = BUILDING_DEFS.watchtower;
      const radius = levelValue(def.calmRadius, building.level, 5);
      if (angleDistanceTiles(angle, tileCenterAngle(building.tileIndex)) <= radius) {
        bonus = Math.max(bonus, levelValue(def.harvestBonus, building.level, 0.1));
      }
    }
    return bonus;
  }

  private harvest(building: Building): void {
    const def = BUILDING_DEFS[building.type];
    const center = tileCenterAngle(building.tileIndex);
    const tile = this.ctx.world.getTile(building.tileIndex);
    const baseYield = levelValue(def.harvestFaith, building.level, 5);
    const bonus = this.getHarvestBonusAt(center);
    const yieldAmount = Math.max(1, Math.round(baseYield * (1 + bonus)));

    this.ctx.resources.addFaith(yieldAmount);
    this.ctx.state.stats.harvests += 1;
    building.crop = 0;
    building.harvestTimer = 0;

    const altitude = tile.height + def.hitHeight + 14;
    const isDock = building.type === 'dock';
    this.ctx.addFloatingText(`+${yieldAmount} 信仰`, center, altitude, '#f0a62e', 19);
    const point = this.ctx.view.surfacePoint(center, tile.height + def.hitHeight * 0.6);
    this.ctx.particles.burst(point.x, point.y, {
      count: 12,
      colors: isDock
        ? ['#bfe8ff', '#7fd0f5', '#ffe08a', '#fff4cf']
        : ['#ffd76a', '#ffe9a6', '#ffb84d', '#fff4cf'],
      speed: [45, 130],
      size: [3, 6],
      life: [0.45, 0.85],
      gravity: isDock ? 40 : -35,
      kind: 'star',
    });
    this.ctx.emit({ type: 'sound', name: 'harvest' });
  }

  private getUnlockFor(type: BuildingType): { unlocked: boolean; reason: string } {
    const state = this.ctx.state;
    const def = BUILDING_DEFS[type];
    if (!def.unlock) {
      return { unlocked: true, reason: '' };
    }
    if (def.unlock.altarLevel) {
      const altar = getAltar(state.buildings);
      if ((altar?.level ?? 0) < def.unlock.altarLevel) {
        return { unlocked: false, reason: `需要神壇 Lv.${def.unlock.altarLevel}` };
      }
    }
    if (def.unlock.population && state.followers.length < def.unlock.population) {
      return { unlocked: false, reason: `需要人口 ${def.unlock.population}` };
    }
    return { unlocked: true, reason: '' };
  }

  private emitNewUnlocks(before: Set<BuildingType>): void {
    const after = getUnlockedBuildableTypes(this.ctx.state);
    for (const type of BUILDABLE_TYPES) {
      if (after.has(type) && !before.has(type)) {
        this.ctx.emit({ type: 'unlock', building: type });
      }
    }
  }
}
