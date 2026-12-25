import { describe, expect, it } from 'vitest';
import { defaultFollowerLook } from '../entities/appearance';
import { createBuilding } from '../entities/buildings';
import { FollowerState } from '../entities/followers';
import { createInitialState } from '../systems/GameState';
import { TILE_COUNT } from '../world/arc';
import {
  SaveError,
  createSaveData,
  parseSaveData,
  parseSaveJson,
  restoreStateFromSave,
  serializeSave,
} from './schema';

describe('save serialization', () => {
  it('round-trips a fresh world through JSON without losing data', () => {
    const state = createInitialState(20261221);
    state.followers[0].state = FollowerState.Work;
    state.followers[0].jobId = 1;
    const save = createSaveData(state, { angle: 0.25, zoomFactor: 1.1 });
    const json = serializeSave(save);
    const parsed = parseSaveJson(json);

    expect(parsed.version).toBe(1);
    expect(parsed.seed).toBe(state.seed);
    expect(parsed.camera.angle).toBeCloseTo(0.25, 10);
    expect(parsed.camera.zoomFactor).toBeCloseTo(1.1, 10);
    expect(parsed.tiles).toEqual(save.tiles);
    expect(parsed.buildings).toEqual(save.buildings);
    expect(parsed.followers).toEqual(save.followers);
    expect(parsed.resources).toEqual(state.resources);
    expect(parsed.nextId).toBe(state.nextId);

    const restored = restoreStateFromSave(parsed);
    expect(restored.tiles).toEqual(state.tiles);
    expect(restored.followers).toHaveLength(state.followers.length);
    expect(restored.effects).toEqual([]);
  });

  it('clamps tampered numbers and resets transient fear or cheer states', () => {
    const state = createInitialState(20261221);
    state.followers[0].state = FollowerState.Flee;
    state.followers[0].jobId = 9999;
    state.followers[1].energy = 500;
    state.followers[1].angle = -1.5;
    const save = createSaveData(state, { angle: -0.4, zoomFactor: 99 });
    const tampered = JSON.parse(JSON.stringify(save)) as Record<string, unknown>;
    const resources = tampered.resources as Record<string, unknown>;
    resources.mana = 99999;
    resources.manaMax = 5;
    resources.faith = -50;
    const camera = tampered.camera as Record<string, unknown>;
    camera.angle = -0.4;
    const parsed = parseSaveData(tampered);

    expect(parsed.camera.angle).toBeCloseTo(Math.PI * 2 - 0.4, 6);
    expect(parsed.camera.zoomFactor).toBeLessThanOrEqual(1.55);
    expect(parsed.resources.manaMax).toBe(60);
    expect(parsed.resources.mana).toBeLessThanOrEqual(60);
    expect(parsed.resources.faith).toBe(0);
    expect(parsed.followers[0].state).toBe(FollowerState.Idle);
    expect(parsed.followers[0].jobId).toBeNull();
    expect(parsed.followers[1].energy).toBe(100);
    expect(parsed.followers[1].angle).toBeGreaterThan(0);
    expect(parsed.followers[1].held).toBe(false);
    expect(parsed.followers[1].heldLift).toBe(0);
  });

  it('round-trips follower names and appearance and clamps look values', () => {
    const state = createInitialState(20261221);
    state.followers[0].name = '小星星';
    state.followers[0].outfitStyle = 2;
    state.followers[0].hair = 7;
    state.followers[0].hairStyle = 3;
    state.followers[0].body = 1;
    state.followers[0].face = 2;
    state.followers[0].accessory = 4;
    const save = createSaveData(state, { angle: 0, zoomFactor: 1 });
    const parsed = parseSaveData(JSON.parse(JSON.stringify(save)));
    const follower = parsed.followers[0];
    expect(follower.name).toBe('小星星');
    expect(follower.outfitStyle).toBe(2);
    expect(follower.hair).toBe(7);
    expect(follower.hairStyle).toBe(3);
    expect(follower.body).toBe(1);
    expect(follower.face).toBe(2);
    expect(follower.accessory).toBe(4);

    const tampered = JSON.parse(JSON.stringify(save)) as {
      followers: Array<Record<string, unknown>>;
    };
    tampered.followers[0].outfitStyle = 99;
    tampered.followers[0].body = -5;
    tampered.followers[0].face = 'cat';
    tampered.followers[0].hairStyle = 99;
    tampered.followers[0].accessory = 99;
    tampered.followers[0].sunRewardCooldown = 9999;
    const clamped = parseSaveData(tampered).followers[0];
    expect(clamped.outfitStyle).toBe(16);
    expect(clamped.body).toBe(0);
    expect(clamped.face).toBe(defaultFollowerLook(clamped.id).face);
    expect(clamped.hairStyle).toBe(19);
    expect(clamped.accessory).toBe(33);
    expect(clamped.sunRewardCooldown).toBe(120);

    const legacy = JSON.parse(JSON.stringify(save)) as {
      followers: Array<Record<string, unknown>>;
    };
    for (const key of [
      'outfitStyle',
      'hair',
      'hairStyle',
      'body',
      'face',
      'accessory',
      'sunRewardCooldown',
      'worshipId',
    ]) {
      delete legacy.followers[0][key];
    }
    const legacyFollower = parseSaveData(legacy).followers[0];
    const defaults = defaultFollowerLook(legacyFollower.id);
    expect(legacyFollower.outfitStyle).toBe(defaults.outfitStyle);
    expect(legacyFollower.hair).toBe(defaults.hair);
    expect(legacyFollower.body).toBe(defaults.body);
    expect(legacyFollower.sunRewardCooldown).toBe(0);
    expect(legacyFollower.worshipId).toBeNull();
  });

  it('round-trips new building types, cozy state and worship ids', () => {
    const state = createInitialState(20261221);
    const totem = createBuilding(10, 'totem', 3);
    const fountain = createBuilding(11, 'fountain', 4);
    const dock = createBuilding(12, 'dock', 5);
    const campfire = createBuilding(13, 'campfire', 6);
    const playground = createBuilding(14, 'playground', 7);
    const crystal = createBuilding(15, 'crystal', 8);
    const windmill = createBuilding(16, 'windmill', 9);
    windmill.crop = 0.5;
    for (const building of [
      totem,
      fountain,
      dock,
      campfire,
      playground,
      crystal,
      windmill,
    ]) {
      state.buildings.push(building);
      state.tiles[building.tileIndex].buildingId = building.id;
    }
    state.followers[0].state = FollowerState.Worship;
    state.followers[0].worshipId = totem.id;
    state.followers[1].state = FollowerState.Cozy;
    state.followers[2].state = FollowerState.Work;
    state.followers[2].jobId = dock.id;
    const save = createSaveData(state, { angle: 0, zoomFactor: 1 });
    const parsed = parseSaveData(JSON.parse(JSON.stringify(save)));
    expect(parsed.buildings.map((building) => building.type)).toEqual(
      expect.arrayContaining([
        'totem',
        'fountain',
        'dock',
        'campfire',
        'playground',
        'crystal',
        'windmill',
      ]),
    );
    expect(parsed.buildings.find((building) => building.id === windmill.id)?.crop).toBeCloseTo(
      0.5,
      5,
    );
    expect(parsed.followers[0].state).toBe(FollowerState.Worship);
    expect(parsed.followers[0].worshipId).toBe(totem.id);
    expect(parsed.followers[1].state).toBe(FollowerState.Idle);
    expect(parsed.followers[2].jobId).toBe(dock.id);

    const tampered = JSON.parse(JSON.stringify(save)) as {
      followers: Array<Record<string, unknown>>;
    };
    tampered.followers[0].worshipId = 9999;
    expect(parseSaveData(tampered).followers[0].worshipId).toBeNull();
    tampered.followers[0].worshipId = totem.id;
    tampered.followers[0].state = FollowerState.Idle;
    expect(parseSaveData(tampered).followers[0].worshipId).toBeNull();

    const unknown = JSON.parse(JSON.stringify(save)) as {
      buildings: Array<Record<string, unknown>>;
    };
    unknown.buildings[1].type = 'castle';
    expect(() => parseSaveData(unknown)).toThrow(/未知的建築類型/);
  });

  it('migrates legacy 80-tile saves onto the larger planet', () => {
    const state = createInitialState(20261221);
    const farm = createBuilding(10, 'farm', 2);
    state.buildings.push(farm);
    state.tiles[2].buildingId = farm.id;
    state.followers[0].angle = 0.5;
    const save = createSaveData(state, { angle: 0.25, zoomFactor: 0.62 });
    const legacy = JSON.parse(JSON.stringify(save)) as {
      tiles: Array<Record<string, unknown>>;
      buildings: Array<Record<string, unknown>>;
      followers: Array<Record<string, unknown>>;
    };
    const oldCount = 80;
    legacy.tiles = Array.from({ length: oldCount }, (_, index) => ({
      index,
      terrain: index === 40 ? 'rock' : 'grass',
      height: index === 40 ? 24 : 5,
      targetHeight: index === 40 ? 24 : 5,
      moisture: 0.5,
      growth: 0,
      fire: 0,
      plant: 'none',
      plantGrowth: 0,
      plantSeed: 0.5,
      wet: 0,
      sunlit: 0,
      buildingId: null,
    }));
    legacy.buildings = [
      { ...(save.buildings[0] as unknown as Record<string, unknown>), tileIndex: 0 },
      { ...(farm as unknown as Record<string, unknown>), tileIndex: 2 },
    ];
    legacy.followers[0].speed = 0.095;

    const parsed = parseSaveData(legacy);
    expect(parsed.tiles).toHaveLength(TILE_COUNT);
    expect(parsed.tiles[0].buildingId).toBe(1);
    const parsedFarm = parsed.buildings.find((building) => building.type === 'farm');
    expect(parsedFarm?.tileIndex).toBe(3);
    expect(parsed.tiles[3].buildingId).toBe(parsedFarm?.id);
    expect(parsed.tiles[3].terrain).toBe('grass');
    expect(parsed.tiles[60].terrain).toBe('rock');
    expect(parsed.tiles[60].height).toBe(24);
    expect(parsed.tiles[61].terrain).toBe('grass');
    expect(parsed.followers[0].angle).toBeCloseTo(0.5, 10);
    expect(parsed.followers[0].speed).toBeCloseTo(0.095 * (80 / TILE_COUNT), 4);
    expect(parsed.camera.zoomFactor).toBeCloseTo(0.62, 5);
  });

  it('clears a held follower when loading a save', () => {
    const state = createInitialState(20261221);
    const save = createSaveData(state, { angle: 0, zoomFactor: 1 });
    const tampered = JSON.parse(JSON.stringify(save)) as {
      followers: Array<Record<string, unknown>>;
    };
    tampered.followers[0].held = true;
    tampered.followers[0].heldLift = 48;
    const parsed = parseSaveData(tampered);
    expect(parsed.followers[0].held).toBe(false);
    expect(parsed.followers[0].heldLift).toBe(0);
  });

  it('rejects invalid JSON, unsupported versions and incomplete worlds', () => {
    expect(() => parseSaveJson('{not json')).toThrow(SaveError);
    expect(() => parseSaveJson('[]')).toThrow(SaveError);

    const state = createInitialState(20261221);
    const save = createSaveData(state, { angle: 0, zoomFactor: 1 });
    const wrongVersion = JSON.parse(JSON.stringify(save)) as Record<string, unknown>;
    wrongVersion.version = 2;
    expect(() => parseSaveData(wrongVersion)).toThrow(/版本/);

    const missingTiles = JSON.parse(JSON.stringify(save)) as Record<string, unknown>;
    (missingTiles.tiles as unknown[]).pop();
    expect(() => parseSaveData(missingTiles)).toThrow(/地塊/);

    const noAltar = JSON.parse(JSON.stringify(save)) as Record<string, unknown>;
    noAltar.buildings = [];
    expect(() => parseSaveData(noAltar)).toThrow(/神壇/);

    const duplicateTile = JSON.parse(JSON.stringify(save)) as Record<string, unknown>;
    (duplicateTile.buildings as Array<Record<string, unknown>>).push({
      id: 99,
      type: 'farm',
      tileIndex: 0,
      level: 1,
      crop: 0,
      power: 0,
      harvestTimer: 0,
      blessTimer: 0,
      anim: 1,
    });
    expect(() => parseSaveData(duplicateTile)).toThrow(SaveError);
  });
});
