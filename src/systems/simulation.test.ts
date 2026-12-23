import { describe, expect, it } from 'vitest';
import { BUILDING_DEFS, getPopulationCap, getUnlockStatus } from '../entities/buildings';
import {
  FollowerState,
  SKIN_TONES,
  WISH_COOLDOWN_MAX,
  WISH_COOLDOWN_MIN,
  WISH_REWARD,
} from '../entities/followers';
import { Simulation } from './Simulation';
import type { SimEvent, SimViewport } from './SimContext';
import { INITIAL_FAITH } from './GameState';
import { BASE_MANA_REGEN, SUN_MANA_REGEN } from './ResourceSystem';
import {
  SUN_REWARD_COOLDOWN,
  SUN_REWARD_FAITH,
  SUN_REWARD_MANA,
} from '../powers/rewards';
import { angleDistanceTiles, tileCenterAngle, tileIndexAtAngle } from '../world/arc';
import { DEFAULT_WORLD_SEED, TERRAIN_ACTION_DEFS, TerrainType } from '../world/terrain';

const view: SimViewport = {
  width: 1200,
  height: 760,
  zoom: 1,
  surfacePoint: () => ({ x: 600, y: 420 }),
  localTransform: () => ({ x: 600, y: 420, rotation: 0 }),
};

function createSim(): { sim: Simulation; events: SimEvent[] } {
  const events: SimEvent[] = [];
  const sim = new Simulation(DEFAULT_WORLD_SEED, view, (event) => events.push(event));
  return { sim, events };
}

function advance(sim: Simulation, seconds: number, step = 0.05): void {
  const iterations = Math.ceil(seconds / step);
  for (let index = 0; index < iterations; index += 1) {
    sim.update(step);
  }
}

function parkFollowers(sim: Simulation): void {
  for (const follower of sim.state.followers) {
    follower.state = FollowerState.Cheer;
    follower.stateTimer = 999;
    follower.arrived = true;
    follower.targetAngle = null;
    follower.sunJoy = 0;
  }
}

describe('simulation: resources, wishes and powers', () => {
  it('starts with an altar, three followers with wishes and the documented resources', () => {
    const { sim } = createSim();
    expect(sim.state.buildings).toHaveLength(1);
    expect(sim.state.buildings[0].type).toBe('altar');
    expect(sim.state.buildings[0].tileIndex).toBe(0);
    expect(sim.state.followers).toHaveLength(3);
    expect(sim.state.followers.map((follower) => follower.wish)).toEqual([
      'rain',
      'sunlight',
      'bless',
    ]);
    expect(sim.state.resources.mana).toBe(60);
    expect(sim.state.resources.manaMax).toBe(100);
    expect(sim.state.resources.faith).toBe(INITIAL_FAITH);
    expect(INITIAL_FAITH).toBe(30);
  });

  it('fulfills wishes with matching wonders and rewards faith', () => {
    const { sim, events } = createSim();
    const center = tileCenterAngle(0);

    expect(sim.powers.cast('rain', center)).not.toBeNull();
    expect(sim.state.stats.wishesFulfilled).toBe(1);
    expect(sim.powers.cast('sunlight', center)).not.toBeNull();
    expect(sim.state.stats.wishesFulfilled).toBe(2);
    expect(sim.powers.cast('bless', center)).not.toBeNull();
    expect(sim.state.stats.wishesFulfilled).toBe(3);

    expect(sim.state.resources.faith).toBeCloseTo(INITIAL_FAITH + 3 * WISH_REWARD, 5);
    expect(WISH_REWARD).toBe(2);
    for (const follower of sim.state.followers) {
      expect(follower.wish).toBeNull();
      expect(follower.wishCooldown).toBeGreaterThanOrEqual(WISH_COOLDOWN_MIN);
      expect(follower.wishCooldown).toBeLessThanOrEqual(WISH_COOLDOWN_MAX);
    }
    expect(sim.state.followers.some((follower) => follower.state === FollowerState.Cheer)).toBe(true);
    expect(events.some((event) => event.type === 'sound' && event.name === 'wish')).toBe(true);
    expect(events.some((event) => event.type === 'toast' && event.message.includes('願望達成'))).toBe(true);
  });

  it('lets followers bask in sunlight, plays delight cues and spawns collectible sun rewards', () => {
    const { sim, events } = createSim();
    const cast = sim.powers.cast('sunlight', tileCenterAngle(0));
    expect(cast).not.toBeNull();

    advance(sim, 3.6);
    expect(sim.state.followers.some((follower) => follower.sunJoy > 0)).toBe(true);
    expect(events.some((event) => event.type === 'sound' && event.name === 'bask')).toBe(true);
    expect(sim.rewards.length).toBeGreaterThan(0);
    expect(events.some((event) => event.type === 'sound' && event.name === 'reward')).toBe(true);
    expect(
      events.some((event) => event.type === 'toast' && event.message.includes('獎勵小太陽')),
    ).toBe(true);

    const reward = sim.rewards[0];
    expect(reward.faith).toBe(SUN_REWARD_FAITH);
    expect(reward.mana).toBe(SUN_REWARD_MANA);
    expect(reward.faith).toBe(1);
    expect(reward.mana).toBe(1);
    const faithBefore = sim.state.resources.faith;
    sim.state.resources.mana = 10;
    const collected = sim.collectReward(reward.id);
    expect(collected).not.toBeNull();
    expect(sim.state.resources.faith).toBeCloseTo(faithBefore + reward.faith, 6);
    expect(sim.state.resources.mana).toBeCloseTo(10 + reward.mana, 6);
    expect(sim.rewards.some((item) => item.id === reward.id)).toBe(false);
    expect(events.some((event) => event.type === 'sound' && event.name === 'eat')).toBe(true);
    expect(sim.collectReward(reward.id)).toBeNull();
  });

  it('expires uncollected sun rewards after their lifetime', () => {
    const { sim } = createSim();
    sim.powers.cast('sunlight', tileCenterAngle(0));
    advance(sim, 3.6);
    expect(sim.rewards.length).toBeGreaterThan(0);
    advance(sim, 19);
    expect(sim.rewards).toHaveLength(0);
  });

  it('limits sun rewards with a per-follower cooldown', () => {
    const { sim } = createSim();
    sim.resources.addMana(100);
    sim.powers.cast('sunlight', tileCenterAngle(0));
    advance(sim, 3.6);
    const firstIds = new Set(sim.rewards.map((reward) => reward.id));
    expect(firstIds.size).toBeGreaterThan(0);
    expect(sim.state.followers.every((follower) => follower.sunRewardCooldown > 0)).toBe(true);

    sim.powers.cast('sunlight', tileCenterAngle(0));
    advance(sim, 3.6);
    expect(sim.rewards.every((reward) => firstIds.has(reward.id))).toBe(true);

    advance(sim, SUN_REWARD_COOLDOWN);
    expect(sim.state.followers.every((follower) => follower.sunRewardCooldown <= 0)).toBe(true);
    for (const follower of sim.state.followers) {
      follower.angle = tileCenterAngle(0);
      follower.arrived = true;
      follower.state = FollowerState.Idle;
      follower.stateTimer = 3;
      follower.sunJoy = 0;
    }
    sim.resources.addMana(100);
    sim.powers.cast('sunlight', tileCenterAngle(0));
    advance(sim, 3.6);
    expect(sim.rewards.some((reward) => !firstIds.has(reward.id))).toBe(true);
  });

  it('rejects powers when mana is insufficient', () => {
    const { sim, events } = createSim();
    sim.state.resources.mana = 3;
    expect(sim.powers.cast('rain', tileCenterAngle(0))).toBeNull();
    expect(sim.state.effects).toHaveLength(0);
    expect(events.some((event) => event.type === 'toast' && event.tone === 'warn')).toBe(true);
    expect(events.some((event) => event.type === 'sound' && event.name === 'error')).toBe(true);
  });

  it('regenerates mana slowly over time and slightly faster with sunlight', () => {
    const { sim } = createSim();
    parkFollowers(sim);
    sim.state.resources.mana = 10;
    advance(sim, 5);
    const baseGain = sim.state.resources.mana - 10;
    expect(baseGain).toBeCloseTo(BASE_MANA_REGEN * 5, 1);
    expect(baseGain).toBeLessThan(2.2);

    const { sim: sunny } = createSim();
    parkFollowers(sunny);
    sunny.state.resources.mana = 10;
    sunny.powers.cast('sunlight', tileCenterAngle(30));
    const manaAfterCast = sunny.state.resources.mana;
    advance(sunny, 4);
    const sunnyGain = sunny.state.resources.mana - manaAfterCast;
    expect(sunnyGain).toBeCloseTo((BASE_MANA_REGEN + SUN_MANA_REGEN) * 4, 1);
    expect(sunnyGain).toBeGreaterThan(baseGain * 0.75);
  });

  it('keeps level-1 altar worship bonuses modest', () => {
    const { sim } = createSim();
    const [first, second, third] = sim.state.followers;
    if (!first || !second || !third) {
      throw new Error('missing initial followers');
    }
    const center = tileCenterAngle(0);
    for (const follower of [first, second]) {
      follower.angle = center;
      follower.arrived = true;
      follower.state = FollowerState.Worship;
      follower.stateTime = 0;
      follower.energy = 100;
      follower.sunJoy = 0;
    }
    third.state = FollowerState.Cheer;
    third.stateTimer = 999;
    third.arrived = true;
    third.targetAngle = null;
    sim.state.resources.mana = 10;
    const faithBefore = sim.state.resources.totalFaithEarned;
    advance(sim, 5);
    expect(sim.state.resources.mana - 10).toBeCloseTo((BASE_MANA_REGEN + 2 * 0.06) * 5, 1);
    expect(sim.state.resources.totalFaithEarned - faithBefore).toBeCloseTo(2 * 0.02 * 5, 1);
  });
});

describe('simulation: lightning, fire and rock', () => {
  it('clears rock into soil, rewards faith and scares nearby followers', () => {
    const { sim, events } = createSim();
    const rock = sim.state.tiles.find((tile) => tile.terrain === TerrainType.Rock);
    expect(rock).toBeDefined();
    if (!rock) {
      return;
    }
    const faithBefore = sim.state.resources.faith;
    sim.powers.cast('lightning', tileCenterAngle(rock.index));
    expect(rock.terrain).toBe(TerrainType.Soil);
    expect(rock.targetHeight).toBeGreaterThan(0);
    expect(sim.state.resources.faith).toBeGreaterThanOrEqual(faithBefore + 5);
    expect(events.some((event) => event.type === 'toast' && event.message.includes('遠古岩層'))).toBe(true);
    expect(events.some((event) => event.type === 'shake')).toBe(true);

    sim.resources.addMana(60);
    sim.powers.cast('lightning', tileCenterAngle(3));
    expect(
      sim.state.followers.some((follower) => follower.state === FollowerState.Flee),
    ).toBe(true);
  });

  it('rain extinguishes burning tiles', () => {
    const { sim } = createSim();
    const tile = sim.world.getTile(4);
    tile.fire = 0.9;
    sim.powers.cast('rain', tileCenterAngle(4));
    advance(sim, 1.5);
    expect(tile.fire).toBe(0);
  });

  it('watchtowers calm nearby followers during lightning', () => {
    const { sim } = createSim();
    sim.debugSpawnFollower();
    sim.debugSpawnFollower();
    sim.resources.addFaith(200);
    expect(getUnlockStatus('watchtower', sim.state).unlocked).toBe(true);
    const placed = sim.buildings.place('watchtower', 2);
    expect(placed.ok).toBe(true);
    expect(sim.buildings.isCalmedAt(tileCenterAngle(0))).toBe(true);

    sim.resources.addMana(100);
    sim.powers.cast('lightning', tileCenterAngle(0));
    expect(
      sim.state.followers.every((follower) => follower.state !== FollowerState.Flee),
    ).toBe(true);
  });
});

describe('simulation: followers and buildings economy', () => {
  it('followers worship at the altar and generate faith', () => {
    const { sim } = createSim();
    const startFaith = sim.state.resources.faith;
    advance(sim, 30);
    expect(sim.state.resources.totalFaithEarned).toBeGreaterThan(startFaith);
    expect(sim.state.resources.mana).toBeLessThanOrEqual(sim.state.resources.manaMax);
  });

  it('keeps passive faith income slow without wishes or farm harvests', () => {
    const { sim } = createSim();
    const startFaith = sim.state.resources.totalFaithEarned;
    advance(sim, 60);
    const gained = sim.state.resources.totalFaithEarned - startFaith;
    expect(gained).toBeGreaterThan(0);
    expect(gained).toBeLessThan(4);
  });

  it('farms auto-assign workers, grow crops and harvest faith', () => {
    const { sim } = createSim();
    const placed = sim.buildings.place('farm', 79);
    expect(placed.ok).toBe(true);
    expect(placed.building).toBeDefined();
    const faithAfterBuild = sim.state.resources.faith;
    expect(faithAfterBuild).toBe(INITIAL_FAITH - BUILDING_DEFS.farm.cost);

    advance(sim, 55);
    expect(sim.state.stats.harvests).toBeGreaterThanOrEqual(1);
    expect(sim.state.resources.faith).toBeGreaterThanOrEqual(
      faithAfterBuild + (BUILDING_DEFS.farm.harvestFaith?.[0] ?? 0),
    );
    const farm = placed.building;
    if (farm) {
      expect(farm.crop).toBeGreaterThanOrEqual(0);
      expect(farm.crop).toBeLessThanOrEqual(1);
      expect(farm.power).toBeLessThan(1);
    }
  });

  it('renames and customizes followers with clamped appearance values', () => {
    const { sim } = createSim();
    const follower = sim.state.followers[0];
    expect(sim.followers.renameFollower(follower.id, '  小星星  ')).toEqual({
      ok: true,
      name: '小星星',
      reason: '',
    });
    expect(follower.name).toBe('小星星');
    expect(sim.followers.renameFollower(follower.id, '   ').ok).toBe(false);
    expect(follower.name).toBe('小星星');
    expect(sim.followers.renameFollower(follower.id, '一二三四五六七八九十十一十二十三').name).toBe(
      '一二三四五六七八九十十一',
    );
    expect(sim.followers.renameFollower(999, '無人').ok).toBe(false);

    expect(
      sim.followers.customizeFollower(follower.id, {
        outfitStyle: 2,
        body: 1,
        face: 3,
        skin: 99,
        hairStyle: -4,
      }),
    ).toBe(true);
    expect(follower.outfitStyle).toBe(2);
    expect(follower.body).toBe(1);
    expect(follower.face).toBe(3);
    expect(follower.skin).toBe(SKIN_TONES.length - 1);
    expect(follower.hairStyle).toBe(0);
    expect(sim.followers.customizeFollower(999, { body: 1 })).toBe(false);
  });

  it('houses raise the cap and spawn followers, while altar upgrades unlock the orchard', () => {
    const { sim } = createSim();
    sim.resources.addFaith(200);
    expect(getPopulationCap(sim.state.buildings)).toBe(4);

    const house = sim.buildings.place('house', 1);
    expect(house.ok).toBe(true);
    expect(getPopulationCap(sim.state.buildings)).toBe(6);
    expect(sim.state.followers).toHaveLength(4);

    expect(sim.buildings.place('orchard', 2).ok).toBe(false);
    const altar = sim.state.buildings.find((building) => building.type === 'altar');
    expect(altar).toBeDefined();
    if (!altar) {
      return;
    }

    expect(sim.buildings.upgrade(altar.id).ok).toBe(true);
    expect(altar.level).toBe(2);
    expect(sim.state.resources.manaMax).toBe(120);
    expect(getUnlockStatus('orchard', sim.state).unlocked).toBe(true);
    expect(sim.buildings.place('orchard', 2).ok).toBe(true);

    expect(sim.buildings.upgrade(altar.id).ok).toBe(true);
    expect(altar.level).toBe(3);
    expect(sim.state.resources.manaMax).toBe(140);
    expect(sim.buildings.upgrade(altar.id).ok).toBe(false);
  });

  it('supports dragging followers: held followers pause, drops assign work, worship or rest', () => {
    const { sim } = createSim();
    sim.resources.addFaith(200);
    const farm = sim.buildings.place('farm', 79).building;
    expect(farm).toBeDefined();
    const house = sim.buildings.place('house', 1).building;
    expect(house).toBeDefined();

    const [worker, worshipper, rester] = sim.state.followers;
    expect(sim.followers.beginDrag(worker.id)).toBe(true);
    expect(worker.held).toBe(true);
    const heldAngle = worker.angle;
    advance(sim, 1.2);
    expect(worker.angle).toBe(heldAngle);

    const workDrop = sim.followers.dropFollower(worker.id, tileCenterAngle(79));
    expect(workDrop.assignment).toBe('work');
    expect(workDrop.buildingName).toBe('農田');
    expect(worker.held).toBe(false);
    expect(worker.jobId).toBe(farm?.id);
    expect(worker.state).toBe(FollowerState.Work);

    sim.followers.beginDrag(worshipper.id);
    const worshipDrop = sim.followers.dropFollower(worshipper.id, tileCenterAngle(0));
    expect(worshipDrop.assignment).toBe('worship');
    expect(worshipper.state).toBe(FollowerState.Worship);
    expect(worshipper.jobId).toBeNull();

    sim.followers.beginDrag(rester.id);
    const restDrop = sim.followers.dropFollower(rester.id, tileCenterAngle(1));
    expect(restDrop.assignment).toBe('rest');
    expect(rester.state).toBe(FollowerState.Rest);
  });

  it('spreads newcomers around the altar and keeps stationary followers from piling up', () => {
    const { sim } = createSim();
    for (let index = 0; index < 11; index += 1) {
      sim.debugSpawnFollower();
    }
    expect(sim.state.followers).toHaveLength(14);
    const names = sim.state.followers.map((follower) => follower.name);
    expect(new Set(names).size).toBe(names.length);

    const sorted = [...sim.state.followers].sort((a, b) => a.angle - b.angle);
    let minSpawnGap = Infinity;
    for (let index = 1; index < sorted.length; index += 1) {
      minSpawnGap = Math.min(minSpawnGap, angleDistanceTiles(sorted[index - 1].angle, sorted[index].angle));
    }
    expect(minSpawnGap).toBeGreaterThanOrEqual(0.45);

    advance(sim, 12);
    const stationaryStates: FollowerState[] = [
      FollowerState.Idle,
      FollowerState.Rest,
      FollowerState.Work,
      FollowerState.Worship,
      FollowerState.Cheer,
    ];
    const stationary = sim.state.followers.filter(
      (follower) => follower.arrived && stationaryStates.includes(follower.state),
    );
    for (let first = 0; first < stationary.length; first += 1) {
      for (let second = first + 1; second < stationary.length; second += 1) {
        expect(
          angleDistanceTiles(stationary[first].angle, stationary[second].angle),
        ).toBeGreaterThanOrEqual(0.35);
      }
    }
  });

  it('reclaims water into buildable grass and spends faith', () => {
    const { sim, events } = createSim();
    const water = sim.state.tiles.find((tile) => tile.terrain === TerrainType.Water);
    expect(water).toBeDefined();
    if (!water) {
      return;
    }
    const faithBefore = sim.state.resources.faith;
    const cost = TERRAIN_ACTION_DEFS.reclaim.cost;

    expect(sim.shapeTerrain('reclaim', water.index)).toEqual({ ok: true, reason: '' });
    expect(sim.state.resources.faith).toBeCloseTo(faithBefore - cost, 5);
    expect(water.terrain).toBe(TerrainType.Grass);
    expect(water.targetHeight).toBeGreaterThan(0);
    expect(water.moisture).toBeLessThan(0.6);
    expect(water.plant).toBe('none');
    expect(sim.buildings.canPlace('farm', water.index).ok).toBe(true);
    expect(events.some((event) => event.type === 'sound' && event.name === 'reclaim')).toBe(true);

    const faithAfterReclaim = sim.state.resources.faith;
    expect(sim.shapeTerrain('reclaim', water.index).ok).toBe(false);
    expect(sim.state.resources.faith).toBeCloseTo(faithAfterReclaim, 5);

    advance(sim, 2);
    expect(water.height).toBeCloseTo(water.targetHeight, 2);
  });

  it('floods empty land into water but refuses buildings, followers and water', () => {
    const { sim, events } = createSim();
    const grass = sim.state.tiles.find(
      (tile) =>
        tile.terrain === TerrainType.Grass &&
        tile.buildingId === null &&
        !sim.state.followers.some((follower) => tileIndexAtAngle(follower.angle) === tile.index),
    );
    expect(grass).toBeDefined();
    if (!grass) {
      return;
    }
    const faithBefore = sim.state.resources.faith;
    const cost = TERRAIN_ACTION_DEFS.flood.cost;

    expect(sim.shapeTerrain('flood', grass.index)).toEqual({ ok: true, reason: '' });
    expect(sim.state.resources.faith).toBeCloseTo(faithBefore - cost, 5);
    expect(grass.terrain).toBe(TerrainType.Water);
    expect(grass.targetHeight).toBeLessThan(0);
    expect(grass.plant).toBe('none');
    expect(grass.moisture).toBe(1);
    expect(events.some((event) => event.type === 'sound' && event.name === 'flood')).toBe(true);

    const faithAfterFlood = sim.state.resources.faith;
    expect(sim.shapeTerrain('flood', grass.index).ok).toBe(false);
    expect(sim.state.resources.faith).toBeCloseTo(faithAfterFlood, 5);

    const buildingCheck = sim.canShapeTerrain('flood', 0);
    expect(buildingCheck.ok).toBe(false);
    expect(buildingCheck.reason).toContain('建築');

    const followerTile = tileIndexAtAngle(sim.state.followers[0].angle);
    const followerCheck = sim.canShapeTerrain('flood', followerTile);
    expect(followerCheck.ok).toBe(false);
    expect(followerCheck.reason).toContain('信徒');
    expect(sim.state.resources.faith).toBeCloseTo(faithAfterFlood, 5);

    const poorTile = sim.state.tiles.find(
      (tile) =>
        tile.index !== grass.index &&
        tile.terrain !== TerrainType.Water &&
        tile.buildingId === null &&
        !sim.state.followers.some((follower) => tileIndexAtAngle(follower.angle) === tile.index),
    );
    expect(poorTile).toBeDefined();
    if (poorTile) {
      sim.state.resources.faith = 2;
      const poor = sim.shapeTerrain('flood', poorTile.index);
      expect(poor.ok).toBe(false);
      expect(poor.reason).toContain('信仰不足');
      expect(sim.state.resources.faith).toBe(2);
    }
  });

  it('cannot build on water, rock or occupied tiles, or without enough faith', () => {
    const { sim } = createSim();
    const water = sim.state.tiles.find((tile) => tile.terrain === TerrainType.Water);
    const rock = sim.state.tiles.find((tile) => tile.terrain === TerrainType.Rock);
    if (water) {
      expect(sim.buildings.place('farm', water.index).ok).toBe(false);
    }
    if (rock) {
      expect(sim.buildings.place('farm', rock.index).ok).toBe(false);
    }
    expect(sim.buildings.place('farm', 0).ok).toBe(false);
    sim.state.resources.faith = 5;
    expect(sim.buildings.place('farm', 3).ok).toBe(false);
    expect(sim.buildings.canPlace('farm', 3).reason).toContain('信仰不足');
  });
});
