import { BUILDING_DEFS, getAltar, levelValue } from './buildings';
import type { Building } from './buildings';
import {
  FOLLOWER_NAMES,
  FollowerState,
  WISH_COOLDOWN_MAX,
  WISH_COOLDOWN_MIN,
  WISH_REWARD,
  createFollower,
} from './followers';
import type { Follower, FollowerSpawnOptions, WishType } from './followers';
import { normalizeLookPatch } from './appearance';
import type { FollowerLookPatch } from './appearance';
import {
  TILE_ANGLE,
  angleDistanceTiles,
  nearestWalkableAngle,
  pickPathDirection,
  shortestAngleDelta,
  tileCenterAngle,
  wrapPositive,
} from '../world/arc';
import type { SimulationContext } from '../systems/SimContext';

const ARRIVE_EPSILON = 0.006;
const WISH_TYPES: WishType[] = ['rain', 'sunlight', 'bless'];
export const FOLLOWER_NAME_MAX = 12;
const SPOT_MIN_GAP_TILES = 0.62;
const SPAWN_MIN_GAP_TILES = 0.78;
const SPAWN_SPREAD_TILES = 6;
const WORSHIP_SPREAD_TILES = 0.84;
const WORK_SPREAD_TILES = 0.72;
const WORK_INNER_SPREAD_TILES = 0.42;
const REST_SPREAD_TILES = 1.3;
const SEPARATION_TRIGGER_TILES = 0.45;
const SEPARATION_TARGET_TILES = 0.62;
const SEPARATION_INTERVAL = 0.4;

export interface DropResult {
  assignment: 'work' | 'worship' | 'rest' | null;
  buildingName: string;
  followerName: string;
}

export interface RenameResult {
  ok: boolean;
  name: string;
  reason: string;
}

export class FollowerSystem {
  private delightCooldown = 0;
  private separationTimer = 0;

  constructor(private readonly ctx: SimulationContext) {}

  update(dt: number): void {
    this.delightCooldown = Math.max(0, this.delightCooldown - dt);
    for (const follower of this.ctx.state.followers) {
      if (follower.held) {
        continue;
      }
      this.updateFollower(follower, dt);
    }
    this.separationTimer += dt;
    if (this.separationTimer >= SEPARATION_INTERVAL) {
      this.separationTimer = 0;
      this.separateStationaryFollowers();
    }
  }

  beginDrag(followerId: number): boolean {
    const follower = this.ctx.state.followers.find((item) => item.id === followerId);
    if (!follower) {
      return false;
    }
    follower.held = true;
    follower.heldLift = 0;
    follower.sunJoy = 0;
    follower.state = FollowerState.Idle;
    follower.stateTimer = 0.5;
    follower.stateTime = 0;
    follower.arrived = true;
    follower.targetAngle = null;
    follower.pathDir = 0;
    return true;
  }

  dropFollower(followerId: number, angle: number): DropResult {
    const follower = this.ctx.state.followers.find((item) => item.id === followerId);
    const result: DropResult = {
      assignment: null,
      buildingName: '',
      followerName: follower?.name ?? '',
    };
    if (!follower) {
      return result;
    }

    follower.held = false;
    follower.heldLift = 0;
    follower.sunJoy = 0;
    follower.jobId = null;
    const snapped = this.ctx.world.nearestWalkable(angle, 4) ?? wrapPositive(angle);
    follower.angle = this.pickOpenAngle(
      snapped,
      this.ringOffsets(1.5, 0.5),
      follower.id,
      SPOT_MIN_GAP_TILES,
    );
    follower.facing = 1;
    follower.state = FollowerState.Idle;
    follower.stateTimer = 2.2 + this.ctx.random() * 1.8;
    follower.stateTime = 0;
    follower.arrived = true;
    follower.targetAngle = null;
    follower.pathDir = 0;

    const tile = this.ctx.world.getTileAtAngle(snapped);
    const building = tile.buildingId !== null ? this.ctx.buildings.getById(tile.buildingId) : null;
    if (building) {
      const def = BUILDING_DEFS[building.type];
      result.buildingName = def.name;
      if (building.type === 'farm' || building.type === 'orchard') {
        const slots = levelValue(def.workerSlots, building.level, 1);
        const assigned = this.ctx.state.followers.filter(
          (other) => other.id !== follower.id && other.jobId === building.id,
        ).length;
        if (assigned < slots) {
          follower.jobId = building.id;
          this.startWork(follower, building);
          result.assignment = 'work';
        }
      } else if (building.type === 'altar') {
        const slots = levelValue(def.worshipSlots, building.level, 2);
        const heading = this.ctx.state.followers.filter(
          (other) => other.id !== follower.id && other.state === FollowerState.Worship,
        ).length;
        if (heading < slots) {
          this.startWorship(follower, building);
          result.assignment = 'worship';
        }
      } else if (building.type === 'house') {
        this.startRest(follower);
        result.assignment = 'rest';
      }
    }

    const point = this.ctx.view.surfacePoint(
      snapped,
      this.ctx.world.heightAtAngle(snapped) + 12,
    );
    this.ctx.particles.addRing(
      point.x,
      point.y,
      'rgba(255,236,190,0.85)',
      Math.max(20, 28 * this.ctx.view.zoom),
      3,
      0.55,
    );
    this.ctx.particles.burst(point.x, point.y, {
      count: 8,
      colors: ['#fff1c2', '#ffd27a', '#b9ead9'],
      speed: [25, 70],
      size: [3, 5],
      life: [0.35, 0.7],
      gravity: 60,
      kind: 'star',
    });
    return result;
  }

  spawn(angle: number, options: FollowerSpawnOptions = {}): Follower {
    const state = this.ctx.state;
    const spot = this.pickOpenAngle(
      angle,
      this.ringOffsets(SPAWN_SPREAD_TILES, 0.5),
      -1,
      SPAWN_MIN_GAP_TILES,
    );
    const follower = createFollower(
      state.nextId++,
      spot,
      options.name === undefined ? { ...options, name: this.pickFollowerName() } : options,
    );
    state.followers.push(follower);

    const altitude = this.ctx.world.heightAtAngle(follower.angle) + 28;
    const point = this.ctx.view.surfacePoint(follower.angle, altitude);
    this.ctx.particles.addRing(point.x, point.y, '#ffe6a3', 28, 3, 0.65);
    this.ctx.particles.burst(point.x, point.y, {
      count: 10,
      colors: ['#fff1c2', '#ffd27a', '#9fe8dd'],
      speed: [30, 95],
      size: [3, 6],
      life: [0.4, 0.8],
      gravity: -20,
      kind: 'star',
    });
    this.ctx.addFloatingText('新信徒', follower.angle, altitude + 22, '#fff7e0', 16);
    this.ctx.emit({ type: 'sound', name: 'spawn' });
    return follower;
  }

  renameFollower(followerId: number, rawName: string): RenameResult {
    const follower = this.ctx.state.followers.find((item) => item.id === followerId);
    if (!follower) {
      return { ok: false, name: '', reason: '找不到這位信徒' };
    }
    const cleaned = rawName
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, FOLLOWER_NAME_MAX);
    if (cleaned.length === 0) {
      return { ok: false, name: follower.name, reason: '名字不能空白喔' };
    }
    follower.name = cleaned;
    return { ok: true, name: cleaned, reason: '' };
  }

  customizeFollower(followerId: number, patch: FollowerLookPatch): boolean {
    const follower = this.ctx.state.followers.find((item) => item.id === followerId);
    if (!follower) {
      return false;
    }
    const normalized = normalizeLookPatch(patch as Record<string, unknown>);
    if (normalized.outfit !== undefined) follower.outfit = normalized.outfit;
    if (normalized.outfitStyle !== undefined) follower.outfitStyle = normalized.outfitStyle;
    if (normalized.hair !== undefined) follower.hair = normalized.hair;
    if (normalized.hairStyle !== undefined) follower.hairStyle = normalized.hairStyle;
    if (normalized.skin !== undefined) follower.skin = normalized.skin;
    if (normalized.body !== undefined) follower.body = normalized.body;
    if (normalized.face !== undefined) follower.face = normalized.face;
    if (normalized.accessory !== undefined) follower.accessory = normalized.accessory;
    return true;
  }

  countWorshipers(altarId: number | null): number {
    if (altarId === null) {
      return 0;
    }
    const altar = this.ctx.buildings.getById(altarId);
    if (!altar) {
      return 0;
    }
    const altarAngle = tileCenterAngle(altar.tileIndex);
    let count = 0;
    for (const follower of this.ctx.state.followers) {
      if (
        follower.state === FollowerState.Worship &&
        follower.arrived &&
        Math.abs(shortestAngleDelta(follower.angle, altarAngle)) <= 0.085
      ) {
        count += 1;
      }
    }
    return count;
  }

  reactToWonder(
    type: WishType,
    centerAngle: number,
    radiusTiles: number,
    notified: Set<number>,
    fulfilled: Set<number>,
  ): number {
    const radiusRad = radiusTiles * TILE_ANGLE;
    let fulfilledCount = 0;

    for (const follower of this.ctx.state.followers) {
      const distance = Math.abs(shortestAngleDelta(centerAngle, follower.angle));

      if (!notified.has(follower.id) && distance <= radiusRad * 2.2) {
        notified.add(follower.id);
        if (follower.state !== FollowerState.Flee) {
          const preferred = wrapPositive(
            centerAngle + (this.ctx.random() * 2 - 1) * radiusRad * 0.6,
          );
          const target = this.pickOpenAngle(
            preferred,
            this.ringOffsets(2.4, 0.6),
            follower.id,
            SPOT_MIN_GAP_TILES,
          );
          this.setCheer(follower, target, 2.1 + this.ctx.random() * 0.6);
        }
      }

      if (
        type === 'sunlight' &&
        follower.state !== FollowerState.Flee &&
        distance <= radiusRad * 1.75
      ) {
        const wasBasking = follower.sunJoy > 0.05;
        follower.sunJoy = Math.max(follower.sunJoy, 3.0);
        if (!wasBasking && this.delightCooldown <= 0) {
          this.delightCooldown = 0.75;
          this.ctx.emit({ type: 'sound', name: 'bask' });
          const point = this.ctx.view.surfacePoint(
            follower.angle,
            this.ctx.world.heightAtAngle(follower.angle) + 48,
          );
          this.ctx.particles.burst(point.x, point.y, {
            count: 4,
            colors: ['#ffd27a', '#ffb199', '#fff1c2'],
            speed: [12, 36],
            size: [3, 5],
            life: [0.6, 1.0],
            gravity: -22,
            kind: 'star',
          });
        }
      }

      if (type === 'bless' && distance <= radiusRad * 1.5) {
        follower.blessedTimer = Math.max(follower.blessedTimer, 10);
      }

      if (
        follower.wish === type &&
        !fulfilled.has(follower.id) &&
        distance <= radiusRad * 1.15
      ) {
        fulfilled.add(follower.id);
        if (this.fulfillWish(follower, type)) {
          fulfilledCount += 1;
        }
      }
    }

    return fulfilledCount;
  }

  reactToLightning(centerAngle: number, radiusTiles: number): number {
    const radiusRad = radiusTiles * TILE_ANGLE;
    let scared = 0;
    for (const follower of this.ctx.state.followers) {
      const distance = Math.abs(shortestAngleDelta(centerAngle, follower.angle));
      if (distance > radiusRad * 2.6) {
        continue;
      }
      if (this.ctx.buildings.isCalmedAt(follower.angle)) {
        if (follower.state !== FollowerState.Flee) {
          follower.blessedTimer = Math.max(follower.blessedTimer, 1.5);
        }
        continue;
      }
      this.startFlee(follower, centerAngle);
      scared += 1;
    }
    return scared;
  }

  private updateFollower(follower: Follower, dt: number): void {
    follower.spawnAnim = Math.min(1, follower.spawnAnim + dt * 2.4);
    follower.blessedTimer = Math.max(0, follower.blessedTimer - dt);
    follower.sunJoy = Math.max(0, follower.sunJoy - dt);
    follower.stateTime += dt;

    if (follower.wish === null) {
      if (follower.wishCooldown > 0) {
        follower.wishCooldown = Math.max(0, follower.wishCooldown - dt);
      }
      if (follower.wishCooldown <= 0 && follower.state !== FollowerState.Flee) {
        follower.wish =
          WISH_TYPES[Math.floor(this.ctx.random() * WISH_TYPES.length)] ?? 'rain';
      }
    }

    switch (follower.state) {
      case FollowerState.Idle: {
        follower.arrived = true;
        follower.stateTimer -= dt;
        if (follower.stateTimer <= 0) {
          this.decideNextAction(follower);
        }
        break;
      }
      case FollowerState.Wander: {
        const target = follower.targetAngle;
        if (target === null) {
          this.enterIdle(follower, 0.8);
          break;
        }
        if (this.moveToward(follower, target, follower.speed, dt)) {
          this.enterIdle(follower, 1.0 + this.ctx.random() * 2.2);
        }
        break;
      }
      case FollowerState.Work: {
        const building = follower.jobId !== null ? this.ctx.buildings.getById(follower.jobId) : null;
        if (!building) {
          follower.jobId = null;
          this.enterIdle(follower, 0.4);
          break;
        }
        if (!follower.arrived) {
          const target = follower.targetAngle ?? this.workSlotAngle(follower, building);
          if (this.moveToward(follower, target, follower.speed, dt)) {
            follower.arrived = true;
            follower.facing =
              shortestAngleDelta(follower.angle, tileCenterAngle(building.tileIndex)) >= 0 ? 1 : -1;
            follower.stateTime = 0;
          }
        } else {
          follower.energy = Math.max(0, follower.energy - dt * 0.75);
          if (follower.energy <= 4) {
            this.enterIdle(follower, 0.15);
          }
        }
        break;
      }
      case FollowerState.Worship: {
        const altar = getAltar(this.ctx.state.buildings);
        if (!altar) {
          this.enterIdle(follower, 0.4);
          break;
        }
        if (!follower.arrived) {
          const target = follower.targetAngle ?? this.worshipSlotAngle(follower, altar);
          if (this.moveToward(follower, target, follower.speed, dt)) {
            follower.arrived = true;
            follower.facing =
              shortestAngleDelta(follower.angle, tileCenterAngle(altar.tileIndex)) >= 0 ? 1 : -1;
            follower.stateTime = 0;
          }
        } else {
          follower.energy = Math.max(0, follower.energy - dt * 0.25);
          if (follower.stateTime >= 6.0 || follower.energy <= 4) {
            this.enterIdle(follower, 0.5 + this.ctx.random() * 0.8);
          }
        }
        break;
      }
      case FollowerState.Flee: {
        follower.stateTimer -= dt;
        if (follower.targetAngle !== null) {
          this.moveToward(follower, follower.targetAngle, follower.speed * 2.6, dt);
        }
        if (follower.stateTimer <= 0) {
          this.enterIdle(follower, 0.8 + this.ctx.random() * 0.8);
        }
        break;
      }
      case FollowerState.Cheer: {
        follower.stateTimer -= dt;
        if (!follower.arrived && follower.targetAngle !== null) {
          if (this.moveToward(follower, follower.targetAngle, follower.speed * 1.7, dt)) {
            follower.arrived = true;
            follower.stateTime = 0;
          }
        }
        if (follower.stateTimer <= 0) {
          this.enterIdle(follower, 0.35 + this.ctx.random() * 0.55);
        }
        break;
      }
      case FollowerState.Rest: {
        follower.stateTimer -= dt;
        if (!follower.arrived && follower.targetAngle !== null) {
          if (this.moveToward(follower, follower.targetAngle, follower.speed, dt)) {
            follower.arrived = true;
            follower.stateTime = 0;
          }
        } else if (follower.arrived) {
          follower.energy = Math.min(100, follower.energy + dt * 11);
        }
        if (follower.stateTimer <= 0 || follower.energy >= 99.5) {
          this.enterIdle(follower, 0.3);
        }
        break;
      }
      default:
        break;
    }
  }

  private decideNextAction(follower: Follower): void {
    if (follower.sunJoy > 0.15) {
      follower.stateTimer = 0.5;
      return;
    }
    if (follower.energy < 22) {
      this.startRest(follower);
      return;
    }

    let building =
      follower.jobId !== null ? this.ctx.buildings.getById(follower.jobId) : null;
    if (building && building.type !== 'farm' && building.type !== 'orchard') {
      follower.jobId = null;
      building = null;
    }
    if (!building) {
      const job = this.findAvailableJob(follower);
      if (job) {
        follower.jobId = job.id;
        building = job;
      }
    }
    if (building) {
      this.startWork(follower, building);
      return;
    }

    const altar = getAltar(this.ctx.state.buildings);
    if (altar) {
      const slots = levelValue(BUILDING_DEFS.altar.worshipSlots, altar.level, 2);
      const headingToAltar = this.ctx.state.followers.filter(
        (other) => other.state === FollowerState.Worship,
      ).length;
      if (headingToAltar < slots && this.ctx.random() < 0.55) {
        this.startWorship(follower, altar);
        return;
      }
    }

    this.startWander(follower);
  }

  private findAvailableJob(follower: Follower): Building | null {
    const followers = this.ctx.state.followers;
    const jobs = this.ctx.state.buildings
      .filter((building) => building.type === 'farm' || building.type === 'orchard')
      .sort(
        (a, b) =>
          Math.abs(shortestAngleDelta(follower.angle, tileCenterAngle(a.tileIndex))) -
          Math.abs(shortestAngleDelta(follower.angle, tileCenterAngle(b.tileIndex))),
      );

    for (const building of jobs) {
      const def = BUILDING_DEFS[building.type];
      const slots = levelValue(def.workerSlots, building.level, 1);
      const assigned = followers.filter(
        (other) => other.id !== follower.id && other.jobId === building.id,
      ).length;
      if (assigned >= slots) {
        continue;
      }
      const target = tileCenterAngle(building.tileIndex);
      const direction = pickPathDirection(follower.angle, target, (index) =>
        this.isBlocked(index),
      );
      if (direction !== 0) {
        return building;
      }
    }
    return null;
  }

  private startWork(follower: Follower, building: Building): void {
    const target = this.workSlotAngle(follower, building);
    const direction = pickPathDirection(follower.angle, target, (index) => this.isBlocked(index));
    if (direction === 0 && Math.abs(shortestAngleDelta(follower.angle, target)) > 0.02) {
      if (follower.jobId === building.id) {
        follower.jobId = null;
      }
      this.enterIdle(follower, 0.7);
      return;
    }
    follower.state = FollowerState.Work;
    follower.stateTimer = 0;
    follower.stateTime = 0;
    follower.arrived = false;
    follower.targetAngle = target;
    follower.pathDir = direction;
  }

  private startWorship(follower: Follower, altar: Building): void {
    const target = this.worshipSlotAngle(follower, altar);
    const direction = pickPathDirection(follower.angle, target, (index) => this.isBlocked(index));
    if (direction === 0 && Math.abs(shortestAngleDelta(follower.angle, target)) > 0.02) {
      this.enterIdle(follower, 0.6);
      return;
    }
    follower.state = FollowerState.Worship;
    follower.stateTimer = 0;
    follower.stateTime = 0;
    follower.arrived = false;
    follower.targetAngle = target;
    follower.pathDir = direction;
  }

  private startWander(follower: Follower): void {
    const candidate = wrapPositive(
      follower.angle + (this.ctx.random() * 2 - 1) * TILE_ANGLE * 7,
    );
    const snapped = this.pickOpenAngle(
      this.ensureWalkableAngle(candidate, 3),
      this.ringOffsets(2.0, 0.5),
      follower.id,
      SPOT_MIN_GAP_TILES,
    );
    if (angleDistanceTiles(follower.angle, snapped) < 0.7) {
      this.enterIdle(follower, 0.8 + this.ctx.random() * 1.2);
      return;
    }
    const direction = pickPathDirection(follower.angle, snapped, (index) => this.isBlocked(index));
    if (direction === 0) {
      this.enterIdle(follower, 0.8 + this.ctx.random() * 1.2);
      return;
    }
    follower.state = FollowerState.Wander;
    follower.stateTimer = 0;
    follower.stateTime = 0;
    follower.arrived = false;
    follower.targetAngle = snapped;
    follower.pathDir = direction;
  }

  private startRest(follower: Follower): void {
    const houses = this.ctx.state.buildings.filter((building) => building.type === 'house');
    const altar = getAltar(this.ctx.state.buildings);
    let target: number | null = null;
    if (houses.length > 0) {
      const nearest = houses.reduce((best, building) => {
        const bestDistance = Math.abs(
          shortestAngleDelta(follower.angle, tileCenterAngle(best.tileIndex)),
        );
        const distance = Math.abs(
          shortestAngleDelta(follower.angle, tileCenterAngle(building.tileIndex)),
        );
        return distance < bestDistance ? building : best;
      });
      target = tileCenterAngle(nearest.tileIndex);
    } else if (altar) {
      target = tileCenterAngle(altar.tileIndex);
    }
    const goal =
      target !== null
        ? this.pickOpenAngle(
            target,
            [
              ...this.slotOffsets(6, REST_SPREAD_TILES),
              ...this.slotOffsets(4, WORK_INNER_SPREAD_TILES),
            ],
            follower.id,
            0.5,
          )
        : follower.angle;
    const direction = pickPathDirection(follower.angle, goal, (index) => this.isBlocked(index));
    follower.state = FollowerState.Rest;
    follower.stateTimer = 4.8;
    follower.stateTime = 0;
    follower.targetAngle = direction === 0 ? follower.angle : goal;
    follower.pathDir = direction;
    follower.arrived = direction === 0 || Math.abs(shortestAngleDelta(follower.angle, goal)) < 0.02;
  }

  private startFlee(follower: Follower, centerAngle: number): void {
    const delta = shortestAngleDelta(centerAngle, follower.angle);
    const away = delta >= 0 ? 1 : -1;
    let target: number | null = null;
    let direction: 1 | -1 | 0 = 0;

    for (const tilesAway of [5, 4, 3]) {
      const candidate = wrapPositive(follower.angle + away * tilesAway * TILE_ANGLE);
      const snapped = nearestWalkableAngle(candidate, 4, (index) =>
        this.ctx.world.isWalkable(index),
      );
      if (snapped === null) {
        continue;
      }
      const path = pickPathDirection(follower.angle, snapped, (index) => this.isBlocked(index));
      if (path !== 0) {
        target = snapped;
        direction = path;
        break;
      }
    }

    follower.sunJoy = 0;
    follower.state = FollowerState.Flee;
    follower.stateTimer = 2.6;
    follower.stateTime = 0;
    follower.targetAngle = target ?? follower.angle;
    follower.pathDir = direction;
    follower.arrived = target === null;
  }

  private setCheer(follower: Follower, target: number, timer: number): void {
    const goal = this.ensureWalkableAngle(target, 3);
    const direction = pickPathDirection(follower.angle, goal, (index) => this.isBlocked(index));
    follower.state = FollowerState.Cheer;
    follower.stateTimer = timer;
    follower.stateTime = 0;
    follower.targetAngle = direction === 0 ? follower.angle : goal;
    follower.pathDir = direction;
    follower.arrived =
      direction === 0 || Math.abs(shortestAngleDelta(follower.angle, follower.targetAngle)) < 0.02;
  }

  private fulfillWish(follower: Follower, type: WishType): boolean {
    if (follower.wish !== type) {
      return false;
    }
    follower.wish = null;
    follower.wishCooldown =
      WISH_COOLDOWN_MIN + this.ctx.random() * (WISH_COOLDOWN_MAX - WISH_COOLDOWN_MIN);
    this.ctx.addFaith(WISH_REWARD, 'wish');
    this.ctx.state.stats.wishesFulfilled += 1;

    const altitude = this.ctx.world.heightAtAngle(follower.angle) + 46;
    this.ctx.addFloatingText(
      `願望達成 +${WISH_REWARD} 信仰`,
      follower.angle,
      altitude,
      '#f0a62e',
      17,
    );
    const point = this.ctx.view.surfacePoint(follower.angle, altitude);
    this.ctx.particles.burst(point.x, point.y, {
      count: 14,
      colors: ['#ffe08a', '#ffd27a', '#fff4cf', '#f7a8c4'],
      speed: [40, 125],
      size: [3, 6],
      life: [0.5, 0.9],
      gravity: -30,
      kind: 'star',
    });
    this.ctx.emit({ type: 'sound', name: 'wish' });
    if (this.ctx.state.stats.wishesFulfilled === 1) {
      this.ctx.emit({
        type: 'toast',
        message: `信徒的願望達成了！信仰 +${WISH_REWARD}`,
        tone: 'good',
      });
    }
    return true;
  }

  private moveToward(follower: Follower, target: number, speed: number, dt: number): boolean {
    const delta = shortestAngleDelta(follower.angle, target);
    const direction = follower.pathDir !== 0 ? follower.pathDir : delta >= 0 ? 1 : -1;
    const step = speed * dt;
    if (Math.abs(delta) <= Math.max(ARRIVE_EPSILON, step)) {
      follower.angle = wrapPositive(target);
      follower.arrived = true;
      return true;
    }
    follower.angle = wrapPositive(follower.angle + direction * step);
    follower.facing = direction;
    return false;
  }

  private enterIdle(follower: Follower, timer: number): void {
    follower.state = FollowerState.Idle;
    follower.stateTimer = timer;
    follower.stateTime = 0;
    follower.arrived = true;
    follower.targetAngle = null;
    follower.pathDir = 0;
  }

  private workSlotAngle(follower: Follower, building: Building): number {
    const center = tileCenterAngle(building.tileIndex);
    const def = BUILDING_DEFS[building.type];
    const slots = levelValue(def.workerSlots ?? [1], building.level, 1);
    const offsets = [
      ...this.slotOffsets(slots, WORK_SPREAD_TILES),
      ...this.slotOffsets(slots, WORK_INNER_SPREAD_TILES),
    ];
    return this.pickOpenAngle(center, offsets, follower.id, 0.45);
  }

  private worshipSlotAngle(follower: Follower, altar: Building): number {
    const center = tileCenterAngle(altar.tileIndex);
    const slots = levelValue(BUILDING_DEFS.altar.worshipSlots, altar.level, 2);
    const offsets = [
      ...this.slotOffsets(slots, WORSHIP_SPREAD_TILES),
      ...this.slotOffsets(slots, 0.42),
    ];
    return this.pickOpenAngle(center, offsets, follower.id, 0.5);
  }

  private pickFollowerName(): string {
    const used = new Set(this.ctx.state.followers.map((follower) => follower.name));
    const start = this.ctx.state.nextId % FOLLOWER_NAMES.length;
    for (let step = 0; step < FOLLOWER_NAMES.length; step += 1) {
      const candidate = FOLLOWER_NAMES[(start + step) % FOLLOWER_NAMES.length] ?? '';
      if (candidate.length > 0 && !used.has(candidate)) {
        return candidate;
      }
    }
    const base = FOLLOWER_NAMES[start] ?? '信徒';
    return `${base}${Math.floor(this.ctx.state.nextId / FOLLOWER_NAMES.length) + 1}`;
  }

  private isStationary(follower: Follower): boolean {
    if (follower.held || !follower.arrived) {
      return false;
    }
    switch (follower.state) {
      case FollowerState.Idle:
      case FollowerState.Rest:
      case FollowerState.Work:
      case FollowerState.Worship:
      case FollowerState.Cheer:
        return true;
      default:
        return false;
    }
  }

  private separateStationaryFollowers(): void {
    const followers = this.ctx.state.followers;
    if (followers.length < 2) {
      return;
    }
    for (let first = 0; first < followers.length; first += 1) {
      const a = followers[first];
      if (!this.isStationary(a)) {
        continue;
      }
      for (let second = first + 1; second < followers.length; second += 1) {
        const b = followers[second];
        if (!this.isStationary(b)) {
          continue;
        }
        if (angleDistanceTiles(a.angle, b.angle) >= SEPARATION_TRIGGER_TILES) {
          continue;
        }
        const mover = a.id > b.id ? a : b;
        this.nudgeStationaryFollower(mover);
      }
    }
  }

  private nudgeStationaryFollower(mover: Follower): void {
    const constraint = this.stationaryConstraint(mover);
    const occupied = this.occupiedAngles(mover.id);
    let bestAngle: number | null = null;
    let bestGap = -1;
    for (const offset of this.ringOffsets(1.75, 0.25)) {
      const candidate = wrapPositive(mover.angle + offset * TILE_ANGLE);
      if (!this.ctx.world.isWalkable(this.ctx.world.getTileIndexAtAngle(candidate))) {
        continue;
      }
      if (
        constraint !== null &&
        angleDistanceTiles(candidate, constraint.angle) > constraint.maxOffsetTiles
      ) {
        continue;
      }
      let gap = Infinity;
      for (const other of occupied) {
        const distance = angleDistanceTiles(candidate, other);
        if (distance < gap) {
          gap = distance;
        }
      }
      if (gap >= SEPARATION_TARGET_TILES) {
        mover.angle = candidate;
        if (mover.targetAngle !== null) {
          mover.targetAngle = candidate;
        }
        return;
      }
      if (gap > bestGap) {
        bestGap = gap;
        bestAngle = candidate;
      }
    }
    if (bestAngle !== null && bestGap > SEPARATION_TRIGGER_TILES) {
      mover.angle = bestAngle;
      if (mover.targetAngle !== null) {
        mover.targetAngle = bestAngle;
      }
    }
  }

  private stationaryConstraint(
    follower: Follower,
  ): { angle: number; maxOffsetTiles: number } | null {
    if (follower.state === FollowerState.Worship) {
      const altar = getAltar(this.ctx.state.buildings);
      if (altar) {
        return { angle: tileCenterAngle(altar.tileIndex), maxOffsetTiles: 0.95 };
      }
      return null;
    }
    if (follower.state === FollowerState.Work && follower.jobId !== null) {
      const building = this.ctx.buildings.getById(follower.jobId);
      if (building) {
        return { angle: tileCenterAngle(building.tileIndex), maxOffsetTiles: 1.0 };
      }
    }
    return null;
  }

  private slotOffsets(count: number, maxSpreadTiles: number): number[] {
    if (count <= 1) {
      return [0];
    }
    const offsets: number[] = [];
    for (let index = 0; index < count; index += 1) {
      offsets.push(-maxSpreadTiles + (2 * maxSpreadTiles * index) / (count - 1));
    }
    return offsets.sort((a, b) => Math.abs(a) - Math.abs(b));
  }

  private ringOffsets(maxTiles: number, stepTiles: number): number[] {
    const offsets = [0];
    for (let offset = stepTiles; offset <= maxTiles + 1e-6; offset += stepTiles) {
      offsets.push(offset, -offset);
    }
    return offsets;
  }

  private occupiedAngles(excludeId: number): number[] {
    const angles: number[] = [];
    for (const other of this.ctx.state.followers) {
      if (other.id === excludeId || other.held) {
        continue;
      }
      angles.push(other.targetAngle ?? other.angle);
    }
    return angles;
  }

  private pickOpenAngle(
    center: number,
    offsetsTiles: number[],
    excludeId: number,
    minGapTiles: number,
  ): number {
    const occupied = this.occupiedAngles(excludeId);
    let bestAngle: number | null = null;
    let bestGap = -1;
    for (const offset of offsetsTiles) {
      const candidate = wrapPositive(center + offset * TILE_ANGLE);
      if (!this.ctx.world.isWalkable(this.ctx.world.getTileIndexAtAngle(candidate))) {
        continue;
      }
      let gap = Infinity;
      for (const other of occupied) {
        const distance = angleDistanceTiles(candidate, other);
        if (distance < gap) {
          gap = distance;
        }
      }
      if (gap >= minGapTiles) {
        return candidate;
      }
      if (gap > bestGap) {
        bestGap = gap;
        bestAngle = candidate;
      }
    }
    return bestAngle ?? wrapPositive(center);
  }

  private ensureWalkableAngle(angle: number, maxTiles: number): number {
    if (this.ctx.world.isWalkable(this.ctx.world.getTileIndexAtAngle(angle))) {
      return wrapPositive(angle);
    }
    return this.ctx.world.nearestWalkable(angle, maxTiles) ?? wrapPositive(angle);
  }

  private isBlocked(index: number): boolean {
    return !this.ctx.world.isWalkable(index);
  }
}
