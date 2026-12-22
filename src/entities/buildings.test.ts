import { describe, expect, it } from 'vitest';
import {
  BUILDABLE_TYPES,
  BUILDING_DEFS,
  createBuilding,
  getAltar,
  getPopulationCap,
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
  it('unlocks farm and house from the start, orchard at altar Lv.2, watchtower at 5 followers', () => {
    const state = worldWithAltar(1);
    expect(getUnlockStatus('farm', state).unlocked).toBe(true);
    expect(getUnlockStatus('house', state).unlocked).toBe(true);
    expect(getUnlockStatus('orchard', state)).toEqual({ unlocked: false, reason: '需要神壇 Lv.2' });
    expect(getUnlockStatus('watchtower', state)).toEqual({ unlocked: false, reason: '需要人口 5' });

    state.buildings[0].level = 2;
    expect(getUnlockStatus('orchard', state).unlocked).toBe(true);

    while (state.followers.length < 5) {
      state.followers.push(createFollower(10 + state.followers.length, 0.4));
    }
    expect(getUnlockStatus('watchtower', state).unlocked).toBe(true);

    const unlocked = getUnlockedBuildableTypes(state);
    for (const type of BUILDABLE_TYPES) {
      expect(unlocked.has(type)).toBe(true);
    }
  });

  it('computes upgrade costs and stops at max level', () => {
    const farm = BUILDING_DEFS.farm;
    expect(getUpgradeCost(farm, 1)).toBe(26);
    expect(getUpgradeCost(farm, 2)).toBe(50);
    expect(getUpgradeCost(farm, 3)).toBeNull();
    expect(levelValue(farm.harvestFaith, 3, 0)).toBe(6);
    expect(levelValue(farm.harvestFaith, 99, 0)).toBe(6);
    expect(levelValue(BUILDING_DEFS.orchard.harvestFaith, 1, 0)).toBe(5);
    expect(levelValue(BUILDING_DEFS.altar.faithPerWorshipper, 1, 0)).toBe(0.02);
    expect(levelValue(BUILDING_DEFS.altar.manaPerWorshipper, 1, 0)).toBe(0.06);
    expect(levelValue(undefined, 1, 7)).toBe(7);
  });

  it('raises the population cap with houses', () => {
    const state = worldWithAltar();
    expect(getPopulationCap(state.buildings)).toBe(4);
    state.buildings.push(createBuilding(5, 'house', 2, 1));
    expect(getPopulationCap(state.buildings)).toBe(6);
    state.buildings.push(createBuilding(6, 'house', 3, 2));
    expect(getPopulationCap(state.buildings)).toBe(9);
    expect(getAltar(state.buildings)?.level).toBe(1);
  });
});
