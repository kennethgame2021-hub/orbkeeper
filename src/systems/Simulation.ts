import { BUILDING_DEFS, getAltar, getPopulationCap, levelValue } from '../entities/buildings';
import { BuildingSystem } from '../entities/BuildingSystem';
import { FollowerSystem } from '../entities/FollowerSystem';
import { firstWishCooldown, isFollowerBasking } from '../entities/followers';
import type { Follower } from '../entities/followers';
import { ParticleSystem } from '../powers/ParticleSystem';
import { PowerSystem } from '../powers/PowerSystem';
import {
  SUN_REWARD_BASK_TIME,
  SUN_REWARD_COOLDOWN,
  SUN_REWARD_FAITH,
  SUN_REWARD_MANA,
  SUN_REWARD_MAX_ACTIVE,
  SUN_REWARD_TTL,
} from '../powers/rewards';
import type { SunReward } from '../powers/rewards';
import { TILE_ANGLE, tileCenterAngle, tileIndexAtAngle, wrapPositive } from '../world/arc';
import { TERRAIN_ACTION_DEFS, TerrainType } from '../world/terrain';
import type { TerrainAction } from '../world/terrain';
import { World } from '../world/World';
import { createInitialState } from './GameState';
import type { GameState } from './GameState';
import { ResourceSystem } from './ResourceSystem';
import type { SimEvent, SimulationContext, SimViewport } from './SimContext';

export class Simulation implements SimulationContext {
  state: GameState;
  readonly world: World;
  readonly resources: ResourceSystem;
  readonly particles = new ParticleSystem();
  readonly buildings: BuildingSystem;
  readonly followers: FollowerSystem;
  readonly powers: PowerSystem;
  readonly rewards: SunReward[] = [];
  private readonly eventHandler: (event: SimEvent) => void;
  private readonly baskTimers = new Map<number, number>();
  private pulseTimer = 0.7;
  private rewardTutorialShown = false;
  private rewardSoundCooldown = 0;

  constructor(
    readonly seed: number,
    readonly view: SimViewport,
    eventHandler: (event: SimEvent) => void,
    existingState?: GameState,
  ) {
    this.state = existingState ?? createInitialState(seed);
    this.eventHandler = eventHandler;
    this.world = new World(this.state.tiles);
    this.resources = new ResourceSystem(this.state.resources);
    this.buildings = new BuildingSystem(this);
    this.followers = new FollowerSystem(this);
    this.powers = new PowerSystem(this);
  }

  random(): number {
    return Math.random();
  }

  emit(event: SimEvent): void {
    this.eventHandler(event);
  }

  addFaith(amount: number, _source: string): void {
    this.resources.addFaith(amount);
  }

  addFloatingText(
    text: string,
    angle: number,
    altitude: number,
    color = '#fff7e0',
    size = 18,
  ): void {
    const point = this.view.surfacePoint(angle, altitude);
    this.particles.addText(text, point.x, point.y, color, size);
  }

  surfaceScreenPoint(angle: number, altitude = 0): { x: number; y: number } {
    return this.view.surfacePoint(angle, altitude);
  }

  update(dt: number): void {
    const state = this.state;
    const altar = getAltar(state.buildings);
    let buildingManaBonus = 0;
    for (const building of state.buildings) {
      const def = BUILDING_DEFS[building.type];
      if (def.manaRegenPerSec) {
        buildingManaBonus += levelValue(def.manaRegenPerSec, building.level, 0.3);
      }
      if (!def.worshipSlots) {
        continue;
      }
      const worshipers = this.followers.countWorshipers(building.id);
      if (worshipers === 0) {
        continue;
      }
      const faithRate = levelValue(def.faithPerWorshipper, building.level, 0.02);
      this.resources.addFaith(faithRate * worshipers * dt);
      buildingManaBonus +=
        levelValue(def.manaPerWorshipper, building.level, 0.06) * worshipers;
    }

    this.resources.update(dt, {
      buildingManaBonus,
      sunEffects: this.powers.countActive('sunlight'),
    });

    this.world.update(dt, this.random);
    this.powers.update(dt);
    this.buildings.update(dt);
    this.followers.update(dt);
    this.updateSunRewards(dt);
    this.updateSpawning(dt);
    this.particles.update(dt);
    this.updateAltarPulse(dt, altar);
    state.stats.playTime += dt;
  }

  collectReward(id: number): SunReward | null {
    const index = this.rewards.findIndex((reward) => reward.id === id);
    if (index < 0) {
      return null;
    }
    const [reward] = this.rewards.splice(index, 1);
    this.resources.addFaith(reward.faith);
    this.resources.addMana(reward.mana);

    const point = this.view.surfacePoint(reward.angle, reward.altitude);
    this.particles.burst(point.x, point.y, {
      count: 20,
      colors: ['#ffe08a', '#ffd27a', '#fff4cf', '#ffb199', '#9fe8dd'],
      speed: [55, 170],
      size: [3, 7],
      life: [0.5, 1.0],
      gravity: 60,
      kind: 'star',
    });
    this.particles.burst(point.x, point.y, {
      count: 6,
      colors: ['#ffb199', '#ffd27a', '#ff8fa8'],
      speed: [30, 80],
      size: [4, 6],
      life: [0.6, 1.0],
      gravity: -30,
      kind: 'heart',
    });
    this.particles.addRing(
      point.x,
      point.y,
      'rgba(255,214,130,0.9)',
      Math.max(30, 46 * this.view.zoom),
      4,
      0.55,
    );
    this.addFloatingText(
      `好好吃！+${reward.faith} 信仰 +${reward.mana} 魔力`,
      reward.angle,
      reward.altitude + 20,
      '#ffcf5a',
      18,
    );
    this.emit({ type: 'sound', name: 'eat' });
    return reward;
  }

  canShapeTerrain(action: TerrainAction, tileIndex: number): { ok: boolean; reason: string } {
    const def = TERRAIN_ACTION_DEFS[action];
    const tile = this.world.getTile(tileIndex);
    if (action === 'reclaim') {
      if (tile.terrain !== TerrainType.Water) {
        return { ok: false, reason: '這裡不是水域，只能填海成陸' };
      }
    } else {
      if (tile.terrain === TerrainType.Water) {
        return { ok: false, reason: '這裡已經是水域' };
      }
      if (tile.buildingId !== null) {
        return { ok: false, reason: '這裡有建築，無法造湖' };
      }
      if (
        this.state.followers.some(
          (follower) => tileIndexAtAngle(follower.angle) === tile.index,
        )
      ) {
        return { ok: false, reason: '有信徒站在這裡，無法造湖' };
      }
    }
    if (this.state.resources.faith + 1e-6 < def.cost) {
      return { ok: false, reason: `信仰不足（需要 ${def.cost}）` };
    }
    return { ok: true, reason: '' };
  }

  shapeTerrain(action: TerrainAction, tileIndex: number): { ok: boolean; reason: string } {
    const def = TERRAIN_ACTION_DEFS[action];
    const check = this.canShapeTerrain(action, tileIndex);
    if (!check.ok) {
      return check;
    }
    if (!this.resources.spendFaith(def.cost)) {
      return { ok: false, reason: `信仰不足（需要 ${def.cost}）` };
    }
    const tile = this.world.getTile(tileIndex);
    const changed = action === 'reclaim' ? this.world.reclaim(tile) : this.world.flood(tile);
    if (!changed) {
      this.resources.addFaith(def.cost);
      return { ok: false, reason: '地形無法改變' };
    }

    const center = tileCenterAngle(tile.index);
    const altitude = tile.height + 16;
    const point = this.view.surfacePoint(center, altitude);
    this.particles.addRing(
      point.x,
      point.y,
      def.accent,
      Math.max(24, 42 * this.view.zoom),
      3.5,
      0.75,
    );
    if (action === 'reclaim') {
      this.particles.burst(point.x, point.y, {
        count: 16,
        colors: ['#d7f39a', '#fff1c2', '#8fd46a', '#ffe08a'],
        speed: [35, 115],
        size: [3, 6],
        life: [0.45, 0.9],
        gravity: 70,
        kind: 'star',
      });
      this.addFloatingText('填海成陸', center, altitude + 46, '#c8ee9a', 17);
      this.emit({ type: 'sound', name: 'reclaim' });
    } else {
      this.particles.burst(point.x, point.y, {
        count: 18,
        colors: ['#bfe8ff', '#7fc9f2', '#e8f8ff', '#9adcf8'],
        speed: [40, 130],
        size: [3, 6],
        life: [0.45, 0.95],
        gravity: 210,
        kind: 'drop',
      });
      this.addFloatingText('化為湖水', center, altitude + 46, '#bfeaff', 17);
      this.emit({ type: 'sound', name: 'flood' });
    }
    return { ok: true, reason: '' };
  }

  debugSpawnFollower(): Follower {
    const altar = getAltar(this.state.buildings);
    const center = tileCenterAngle(altar?.tileIndex ?? 0);
    const angle = wrapPositive(center + (Math.random() * 2 - 1) * TILE_ANGLE * 1.53);
    return this.followers.spawn(angle, { wishCooldown: firstWishCooldown() });
  }

  private updateSunRewards(dt: number): void {
    this.rewardSoundCooldown = Math.max(0, this.rewardSoundCooldown - dt);

    for (const reward of this.rewards) {
      reward.age += dt;
    }
    for (let index = this.rewards.length - 1; index >= 0; index -= 1) {
      if (this.rewards[index].age >= this.rewards[index].ttl) {
        this.rewards.splice(index, 1);
      }
    }

    const activeIds = new Set<number>();
    for (const follower of this.state.followers) {
      follower.sunRewardCooldown = Math.max(0, follower.sunRewardCooldown - dt);
      if (!isFollowerBasking(follower) || follower.sunRewardCooldown > 0) {
        continue;
      }
      activeIds.add(follower.id);
      const timer = (this.baskTimers.get(follower.id) ?? 0) + dt;
      if (timer >= SUN_REWARD_BASK_TIME) {
        this.spawnSunReward(follower);
        follower.sunRewardCooldown = SUN_REWARD_COOLDOWN;
        this.baskTimers.delete(follower.id);
      } else {
        this.baskTimers.set(follower.id, timer);
      }
    }
    for (const id of [...this.baskTimers.keys()]) {
      if (!activeIds.has(id)) {
        this.baskTimers.delete(id);
      }
    }
  }

  private spawnSunReward(follower: Follower): void {
    if (this.rewards.length >= SUN_REWARD_MAX_ACTIVE) {
      this.rewards.shift();
    }
    const angle = wrapPositive(follower.angle + (Math.random() * 2 - 1) * 0.022);
    const altitude = this.world.heightAtAngle(follower.angle) + 112 + Math.random() * 16;
    const reward: SunReward = {
      id: this.state.nextId++,
      angle,
      altitude,
      age: 0,
      ttl: SUN_REWARD_TTL,
      wobble: Math.random() * Math.PI * 2,
      faith: SUN_REWARD_FAITH,
      mana: SUN_REWARD_MANA,
    };
    this.rewards.push(reward);

    const point = this.view.surfacePoint(angle, altitude);
    this.particles.addRing(
      point.x,
      point.y,
      'rgba(255,214,130,0.85)',
      Math.max(24, 34 * this.view.zoom),
      3,
      0.65,
    );
    this.particles.burst(point.x, point.y, {
      count: 10,
      colors: ['#ffe08a', '#fff4cf', '#ffd27a'],
      speed: [30, 85],
      size: [3, 6],
      life: [0.5, 0.9],
      gravity: -25,
      kind: 'star',
    });
    if (this.rewardSoundCooldown <= 0) {
      this.rewardSoundCooldown = 0.35;
      this.emit({ type: 'sound', name: 'reward' });
    }
    if (!this.rewardTutorialShown) {
      this.rewardTutorialShown = true;
      this.emit({
        type: 'toast',
        message: '信徒曬得好舒服，掉出了獎勵小太陽！點擊小太陽吃掉牠',
        tone: 'good',
      });
    }
  }

  private updateSpawning(dt: number): void {
    const state = this.state;
    const cap = getPopulationCap(state.buildings);
    if (state.followers.length < cap) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        const houses = state.buildings.filter((building) => building.type === 'house');
        const source =
          houses.length > 0
            ? houses[Math.floor(Math.random() * houses.length)]
            : getAltar(state.buildings);
        const baseAngle = source ? tileCenterAngle(source.tileIndex) : tileCenterAngle(0);
        const angle = wrapPositive(baseAngle + (Math.random() * 2 - 1) * TILE_ANGLE * 1.4);
        this.followers.spawn(angle, { wishCooldown: firstWishCooldown() });
        state.spawnTimer = 35 + Math.random() * 20;
      }
    } else {
      state.spawnTimer = Math.min(state.spawnTimer <= 0 ? 12 : state.spawnTimer, 12);
    }
  }

  private updateAltarPulse(
    dt: number,
    altar: ReturnType<typeof getAltar>,
  ): void {
    this.pulseTimer -= dt;
    if (this.pulseTimer > 0 || !altar) {
      return;
    }
    this.pulseTimer = 1.15;
    const center = tileCenterAngle(altar.tileIndex);
    const altitude = this.world.heightAtAngle(center) + 64;
    const point = this.view.surfacePoint(center, altitude);
    this.particles.addRing(
      point.x,
      point.y,
      'rgba(255,224,138,0.55)',
      Math.max(18, 30 * this.view.zoom),
      2,
      0.8,
    );
  }
}
