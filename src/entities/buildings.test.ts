import { describe, expect, it } from 'vitest';
import {
  BUILDABLE_TYPES,
  BUILDING_DEFS,
  createBuilding,
  getAltar,
  getPopulationCap,
  getRemoveRefund,
  getTotalInvestedFaith,
  getUnlockStatus,
  getUpgradeCost,
  getUnlockedBuildableTypes,
  levelValue,
} from './buildings';
import type { Building } from './buildings';
import { createFollower } from './followers';

function worldWithAltar(level = 1): { buildings: Building[]; followers: ReturnType<typeof createFollower>[] } {
  const altar = createBuilding(1, 'altar', 0, level);
  return {
    buildings: [altar],
    followers: [createFollower(2, 0.1), createFollower(3, 0.2), createFollower(4, 0.3)],
  };
}

describe('buildings: unlocks and upgrades', () => {
  it('unlocks campfire and fountain at start, orchard and totem at altar Lv.2, dock at altar Lv.3, watchtower at pop 5 + altar Lv.2', () => {
    const state = worldWithAltar(1);
    expect(getUnlockStatus('farm', state).unlocked).toBe(true);
    expect(getUnlockStatus('house', state).unlocked).toBe(true);
    expect(getUnlockStatus('campfire', state).unlocked).toBe(true);
    expect(getUnlockStatus('fountain', state).unlocked).toBe(true);
    expect(getUnlockStatus('playground', state).unlocked).toBe(true);
    expect(getUnlockStatus('crystal', state).unlocked).toBe(true);
    expect(getUnlockStatus('windmill', state).unlocked).toBe(true);
    expect(getUnlockStatus('orchard', state)).toEqual({ unlocked: false, reason: '需要神壇 Lv.2' });
    expect(getUnlockStatus('totem', state)).toEqual({ unlocked: false, reason: '需要神壇 Lv.2' });
    expect(getUnlockStatus('dock', state)).toEqual({ unlocked: false, reason: '需要神壇 Lv.3' });
    expect(getUnlockStatus('watchtower', state)).toEqual({
      unlocked: false,
      reason: '需要神壇 Lv.2',
    });

    state.buildings[0].level = 2;
    expect(getUnlockStatus('orchard', state).unlocked).toBe(true);
    expect(getUnlockStatus('totem', state).unlocked).toBe(true);
    expect(getUnlockStatus('dock', state)).toEqual({ unlocked: false, reason: '需要神壇 Lv.3' });
    expect(getUnlockStatus('watchtower', state)).toEqual({
      unlocked: false,
      reason: '需要人口 5',
    });

    while (state.followers.length < 5) {
      state.followers.push(createFollower(10 + state.followers.length, 0.4));
    }
    expect(getUnlockStatus('watchtower', state).unlocked).toBe(true);

    state.buildings[0].level = 3;
    expect(getUnlockStatus('dock', state).unlocked).toBe(true);

    const unlocked = getUnlockedBuildableTypes(state);
    for (const type of BUILDABLE_TYPES) {
      expect(unlocked.has(type)).toBe(true);
    }
  });

  it('computes upgrade costs through level 5 and stops at max level', () => {
    const farm = BUILDING_DEFS.farm;
    expect(farm.maxLevel).toBe(5);
    expect(getUpgradeCost(farm, 1)).toBe(26);
    expect(getUpgradeCost(farm, 2)).toBe(50);
    expect(getUpgradeCost(farm, 3)).toBe(85);
    expect(getUpgradeCost(farm, 4)).toBe(130);
    expect(getUpgradeCost(farm, 5)).toBeNull();
    expect(levelValue(farm.harvestFaith, 3, 0)).toBe(6);
    expect(levelValue(farm.harvestFaith, 5, 0)).toBe(10);
    expect(levelValue(farm.harvestFaith, 99, 0)).toBe(10);
    expect(levelValue(BUILDING_DEFS.orchard.harvestFaith, 1, 0)).toBe(5);
    expect(levelValue(BUILDING_DEFS.orchard.harvestFaith, 5, 0)).toBe(16);
    expect(levelValue(BUILDING_DEFS.altar.faithPerWorshipper, 1, 0)).toBe(0.02);
    expect(levelValue(BUILDING_DEFS.altar.faithPerWorshipper, 5, 0)).toBe(0.1);
    expect(levelValue(BUILDING_DEFS.altar.manaPerWorshipper, 1, 0)).toBe(0.06);
    expect(levelValue(BUILDING_DEFS.altar.manaPerWorshipper, 5, 0)).toBe(0.28);
    expect(levelValue(BUILDING_DEFS.altar.worshipSlots, 5, 0)).toBe(6);
    expect(getUpgradeCost(BUILDING_DEFS.altar, 4)).toBe(170);
    expect(getUpgradeCost(BUILDING_DEFS.altar, 5)).toBeNull();
    expect(levelValue(undefined, 1, 7)).toBe(7);
  });

  it('defines the four new buildings with five levels and special rules', () => {
    expect(BUILDABLE_TYPES).toEqual([
      'farm',
      'house',
      'campfire',
      'fountain',
      'playground',
      'crystal',
      'windmill',
      'orchard',
      'totem',
      'dock',
      'watchtower',
    ]);
    expect(BUILDING_DEFS.campfire.cost).toBe(12);
    expect(BUILDING_DEFS.fountain.cost).toBe(24);
    expect(BUILDING_DEFS.totem.cost).toBe(20);
    expect(BUILDING_DEFS.dock.cost).toBe(32);
    expect(BUILDING_DEFS.dock.requiresWaterAdjacent).toBe(true);
    expect(BUILDING_DEFS.totem.worshipSlots).toEqual([1, 2, 3, 4, 5]);
    expect(BUILDING_DEFS.campfire.cozySlots).toEqual([2, 3, 4, 5, 6]);
    expect(BUILDING_DEFS.fountain.rainRadiusMultiplier).toBe(1.5);
    expect(BUILDING_DEFS.fountain.rainBoostMultiplier).toBe(2);
    for (const type of BUILDABLE_TYPES) {
      const def = BUILDING_DEFS[type];
      expect(def.maxLevel).toBe(5);
      expect(def.upgradeCosts).toHaveLength(4);
    }
    for (const values of [
      BUILDING_DEFS.campfire.auraRadius,
      BUILDING_DEFS.campfire.wishBoost,
      BUILDING_DEFS.campfire.restRecovery,
      BUILDING_DEFS.fountain.auraRadius,
      BUILDING_DEFS.fountain.refreshPerSec,
      BUILDING_DEFS.fountain.restRecovery,
      BUILDING_DEFS.fountain.restBoost,
      BUILDING_DEFS.totem.faithPerWorshipper,
      BUILDING_DEFS.totem.manaPerWorshipper,
      BUILDING_DEFS.dock.workerSlots,
      BUILDING_DEFS.dock.harvestFaith,
      BUILDING_DEFS.dock.growthRate,
    ]) {
      expect(values).toHaveLength(5);
    }
  });

  it('defines playground, crystal and windmill with five-level curves and removal refunds', () => {
    expect(BUILDING_DEFS.playground.cost).toBe(26);
    expect(BUILDING_DEFS.playground.playSlots).toEqual([2, 3, 4, 5, 6]);
    expect(BUILDING_DEFS.playground.playEnergy).toEqual([1.4, 1.8, 2.2, 2.6, 3.0]);
    expect(BUILDING_DEFS.playground.wishBoost).toEqual([0.8, 1.1, 1.4, 1.7, 2.0]);
    expect(BUILDING_DEFS.crystal.cost).toBe(22);
    expect(BUILDING_DEFS.crystal.manaRegenPerSec).toEqual([0.3, 0.5, 0.7, 0.9, 1.15]);
    expect(BUILDING_DEFS.windmill.cost).toBe(28);
    expect(BUILDING_DEFS.windmill.intervalSec).toEqual([14, 13, 12, 11, 10]);
    expect(BUILDING_DEFS.windmill.faithPerInterval).toEqual([1, 2, 2, 3, 4]);
    for (const type of ['playground', 'crystal', 'windmill'] as const) {
      const def = BUILDING_DEFS[type];
      expect(def.maxLevel).toBe(5);
      expect(def.upgradeCosts).toHaveLength(4);
      expect(getUnlockStatus(type, worldWithAltar(1)).unlocked).toBe(true);
    }

    expect(getTotalInvestedFaith(BUILDING_DEFS.farm, 1)).toBe(18);
    expect(getTotalInvestedFaith(BUILDING_DEFS.farm, 3)).toBe(18 + 26 + 50);
    expect(getRemoveRefund(BUILDING_DEFS.farm, 1)).toBe(9);
    expect(getRemoveRefund(BUILDING_DEFS.farm, 2)).toBe(22);
    expect(getRemoveRefund(BUILDING_DEFS.playground, 1)).toBe(13);
    expect(getRemoveRefund(BUILDING_DEFS.altar, 5)).toBe(187);
  });

  it('raises the population cap with houses', () => {
    const state = worldWithAltar();
    expect(getPopulationCap(state.buildings)).toBe(4);
    state.buildings.push(createBuilding(5, 'house', 2, 1));
    expect(getPopulationCap(state.buildings)).toBe(6);
    state.buildings.push(createBuilding(6, 'house', 3, 2));
    expect(getPopulationCap(state.buildings)).toBe(9);
    expect(getPopulationCap([...state.buildings, createBuilding(7, 'house', 4, 5)])).toBe(15);
    expect(getAltar(state.buildings)?.level).toBe(1);
  });
});
