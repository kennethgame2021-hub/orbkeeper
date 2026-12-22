import type { Follower } from './followers';

export type BuildingType = 'altar' | 'farm' | 'orchard' | 'house' | 'watchtower';

export interface Building {
  id: number;
  type: BuildingType;
  tileIndex: number;
  level: number;
  crop: number;
  power: number;
  harvestTimer: number;
  blessTimer: number;
  anim: number;
}

export interface BuildingUnlock {
  altarLevel?: number;
  population?: number;
}

export interface BuildingDef {
  type: BuildingType;
  name: string;
  description: string;
  cost: number;
  buildable: boolean;
  maxLevel: number;
  upgradeCosts: number[];
  unlock?: BuildingUnlock;
  workerSlots?: number[];
  harvestFaith?: number[];
  growthRate?: number[];
  powerDecay?: number;
  popCapBonus?: number[];
  calmRadius?: number[];
  harvestBonus?: number[];
  worshipSlots?: number[];
  manaPerWorshipper?: number[];
  faithPerWorshipper?: number[];
  hitHeight: number;
}

export const BUILDING_DEFS: Record<BuildingType, BuildingDef> = {
  altar: {
    type: 'altar',
    name: '神壇',
    description: '星核信仰的中心。信徒會前來崇拜，產生信仰並加快魔力回復。',
    cost: 0,
    buildable: false,
    maxLevel: 3,
    upgradeCosts: [30, 65],
    worshipSlots: [2, 3, 4],
    manaPerWorshipper: [0.22, 0.34, 0.48],
    faithPerWorshipper: [0.05, 0.08, 0.13],
    hitHeight: 118,
  },
  farm: {
    type: 'farm',
    name: '農田',
    description: '信徒在此照料作物；以降雨或日照補充能量，成熟後收成信仰。',
    cost: 18,
    buildable: true,
    maxLevel: 3,
    upgradeCosts: [26, 50],
    workerSlots: [2, 3, 4],
    harvestFaith: [5, 7, 9],
    growthRate: [0.022, 0.025, 0.028],
    powerDecay: 0.009,
    hitHeight: 44,
  },
  orchard: {
    type: 'orchard',
    name: '果園',
    description: '果樹生長較慢，但每次收成能帶來更多信仰。需要神壇 Lv.2。',
    cost: 34,
    buildable: true,
    maxLevel: 3,
    upgradeCosts: [42, 72],
    unlock: { altarLevel: 2 },
    workerSlots: [1, 2, 3],
    harvestFaith: [8, 11, 15],
    growthRate: [0.014, 0.016, 0.018],
    powerDecay: 0.008,
    hitHeight: 90,
  },
  house: {
    type: 'house',
    name: '民居',
    description: '為信徒提供溫暖的家，提高人口上限並吸引新信徒加入。',
    cost: 26,
    buildable: true,
    maxLevel: 3,
    upgradeCosts: [24, 42],
    popCapBonus: [2, 3, 4],
    hitHeight: 100,
  },
  watchtower: {
    type: 'watchtower',
    name: '瞭望塔',
    description: '安撫範圍內的信徒，使他們不再懼怕閃電；範圍內農田與果園收成增加。需要人口 5。',
    cost: 42,
    buildable: true,
    maxLevel: 3,
    upgradeCosts: [36, 60],
    unlock: { population: 5 },
    calmRadius: [5, 7, 9],
    harvestBonus: [0.1, 0.18, 0.28],
    hitHeight: 150,
  },
};

export const BUILDABLE_TYPES: BuildingType[] = ['farm', 'orchard', 'house', 'watchtower'];

export function getBuildingDef(type: BuildingType): BuildingDef {
  return BUILDING_DEFS[type];
}

export function createBuilding(id: number, type: BuildingType, tileIndex: number, level = 1): Building {
  return {
    id,
    type,
    tileIndex,
    level,
    crop: 0,
    power: type === 'farm' ? 0.35 : type === 'orchard' ? 0.3 : 0,
    harvestTimer: 0,
    blessTimer: 0,
    anim: type === 'altar' ? 1 : 0,
  };
}

export function levelValue<T>(values: T[] | undefined, level: number, fallback: T): T {
  if (!values || values.length === 0) {
    return fallback;
  }
  const index = Math.min(values.length - 1, Math.max(0, level - 1));
  return values[index];
}

export function getUpgradeCost(def: BuildingDef, currentLevel: number): number | null {
  if (currentLevel >= def.maxLevel) {
    return null;
  }
  return def.upgradeCosts[currentLevel - 1] ?? null;
}

export function getAltar(buildings: Building[]): Building | null {
  return buildings.find((building) => building.type === 'altar') ?? null;
}

export function getPopulationCap(buildings: Building[]): number {
  let cap = 4;
  for (const building of buildings) {
    if (building.type === 'house') {
      cap += levelValue(BUILDING_DEFS.house.popCapBonus, building.level, 2);
    }
  }
  return cap;
}

export function getUnlockStatus(
  type: BuildingType,
  state: { buildings: Building[]; followers: Follower[] },
): { unlocked: boolean; reason: string } {
  const def = BUILDING_DEFS[type];
  if (!def.unlock) {
    return { unlocked: true, reason: '' };
  }
  if (def.unlock.altarLevel) {
    const altar = getAltar(state.buildings);
    const level = altar?.level ?? 0;
    if (level < def.unlock.altarLevel) {
      return { unlocked: false, reason: `需要神壇 Lv.${def.unlock.altarLevel}` };
    }
  }
  if (def.unlock.population && state.followers.length < def.unlock.population) {
    return { unlocked: false, reason: `需要人口 ${def.unlock.population}` };
  }
  return { unlocked: true, reason: '' };
}

export function getUnlockedBuildableTypes(state: {
  buildings: Building[];
  followers: Follower[];
}): Set<BuildingType> {
  const unlocked = new Set<BuildingType>();
  for (const type of BUILDABLE_TYPES) {
    if (getUnlockStatus(type, state).unlocked) {
      unlocked.add(type);
    }
  }
  return unlocked;
}
