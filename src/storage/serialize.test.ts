import { describe, expect, it } from 'vitest';
import { defaultFollowerLook } from '../entities/appearance';
import { FollowerState } from '../entities/followers';
import { createInitialState } from '../systems/GameState';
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
    expect(clamped.outfitStyle).toBe(12);
    expect(clamped.body).toBe(0);
    expect(clamped.face).toBe(defaultFollowerLook(clamped.id).face);
    expect(clamped.hairStyle).toBe(15);
    expect(clamped.accessory).toBe(25);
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
    ]) {
      delete legacy.followers[0][key];
    }
    const legacyFollower = parseSaveData(legacy).followers[0];
    const defaults = defaultFollowerLook(legacyFollower.id);
    expect(legacyFollower.outfitStyle).toBe(defaults.outfitStyle);
    expect(legacyFollower.hair).toBe(defaults.hair);
    expect(legacyFollower.body).toBe(defaults.body);
    expect(legacyFollower.sunRewardCooldown).toBe(0);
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
