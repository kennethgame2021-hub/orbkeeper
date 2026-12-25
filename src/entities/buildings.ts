import type { Follower } from './followers';

export type BuildingType =
  | 'altar'
  | 'farm'
  | 'orchard'
  | 'house'
  | 'watchtower'
  | 'campfire'
  | 'fountain'
  | 'totem'
  | 'dock'
  | 'playground'
  | 'crystal'
  | 'windmill';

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
  requiresWaterAdjacent?: boolean;
  restRecovery?: number[];
  auraRadius?: number[];
  refreshPerSec?: number[];
  restBoost?: number[];
  wishBoost?: number[];
  cozySlots?: number[];
  rainRadiusMultiplier?: number;
  rainBoostMultiplier?: number;
  manaRegenPerSec?: number[];
  intervalSec?: number[];
  faithPerInterval?: number[];
  playSlots?: number[];
  playEnergy?: number[];
  hitHeight: number;
}

export const BUILDING_DEFS: Record<BuildingType, BuildingDef> = {
  altar: {
    type: 'altar',
    name: '神壇',
    description: '星核信仰的中心。信徒會前來崇拜，產生信仰並加快魔力回復；升級可解鎖新建築與其他建築的等級上限。',
    cost: 0,
    buildable: false,
    maxLevel: 5,
    upgradeCosts: [30, 65, 110, 170],
    worshipSlots: [2, 3, 4, 5, 6],
    manaPerWorshipper: [0.06, 0.1, 0.16, 0.22, 0.28],
    faithPerWorshipper: [0.02, 0.035, 0.06, 0.08, 0.1],
    hitHeight: 118,
  },
  farm: {
    type: 'farm',
    name: '農田',
    description: '信徒在此照料作物；以降雨或日照補充能量，成熟後收成信仰。',
    cost: 18,
    buildable: true,
    maxLevel: 5,
    upgradeCosts: [26, 50, 85, 130],
    workerSlots: [2, 3, 4, 5, 5],
    harvestFaith: [3, 4, 6, 8, 10],
    growthRate: [0.022, 0.025, 0.028, 0.031, 0.034],
    powerDecay: 0.009,
    hitHeight: 44,
  },
  orchard: {
    type: 'orchard',
    name: '果園',
    description: '果樹生長較慢，但每次收成能帶來更多信仰。需要神壇 Lv.2。',
    cost: 34,
    buildable: true,
    maxLevel: 5,
    upgradeCosts: [42, 72, 115, 165],
    unlock: { altarLevel: 2 },
    workerSlots: [1, 2, 3, 3, 4],
    harvestFaith: [5, 7, 10, 13, 16],
    growthRate: [0.014, 0.016, 0.018, 0.02, 0.022],
    powerDecay: 0.008,
    hitHeight: 90,
  },
  house: {
    type: 'house',
    name: '民居',
    description: '為信徒提供溫暖的家，提高人口上限並吸引新信徒加入。',
    cost: 26,
    buildable: true,
    maxLevel: 5,
    upgradeCosts: [24, 42, 70, 105],
    popCapBonus: [2, 3, 4, 5, 6],
    hitHeight: 100,
  },
  watchtower: {
    type: 'watchtower',
    name: '瞭望塔',
    description: '安撫範圍內的信徒，使他們不再懼怕閃電；範圍內農田、果園與漁港收成增加。需要人口 5 與神壇 Lv.2。',
    cost: 42,
    buildable: true,
    maxLevel: 5,
    upgradeCosts: [36, 60, 95, 140],
    unlock: { altarLevel: 2, population: 5 },
    calmRadius: [5, 7, 9, 11, 13],
    harvestBonus: [0.1, 0.18, 0.28, 0.38, 0.48],
    hitHeight: 150,
  },
  campfire: {
    type: 'campfire',
    name: '營火',
    description: '信徒空閒時會來圍爐取暖、放鬆心情；範圍內願望冷卻加快，也可在此休息。',
    cost: 12,
    buildable: true,
    maxLevel: 5,
    upgradeCosts: [16, 30, 55, 90],
    auraRadius: [2.5, 3.5, 4.5, 5.5, 6.5],
    wishBoost: [0.5, 0.8, 1.1, 1.4, 1.7],
    restRecovery: [12, 13, 14, 15, 16],
    cozySlots: [2, 3, 4, 5, 6],
    hitHeight: 54,
  },
  fountain: {
    type: 'fountain',
    name: '噴泉',
    description: '清涼的噴泉，範圍內信徒會慢慢恢復體力；在此休息更有效率，下雨時效果加倍。',
    cost: 24,
    buildable: true,
    maxLevel: 5,
    upgradeCosts: [22, 42, 75, 115],
    auraRadius: [2.5, 3.5, 4.5, 5.5, 6.5],
    refreshPerSec: [0.7, 1.1, 1.5, 1.9, 2.3],
    restRecovery: [14, 16, 18, 20, 22],
    restBoost: [1.25, 1.4, 1.55, 1.7, 1.85],
    rainRadiusMultiplier: 1.5,
    rainBoostMultiplier: 2,
    hitHeight: 74,
  },
  totem: {
    type: 'totem',
    name: '圖騰',
    description: '雕刻的守護圖騰，提供額外的崇拜位置，產生少量信仰並加快魔力回復。需要神壇 Lv.2。',
    cost: 20,
    buildable: true,
    maxLevel: 5,
    upgradeCosts: [22, 42, 75, 115],
    unlock: { altarLevel: 2 },
    worshipSlots: [1, 2, 3, 4, 5],
    manaPerWorshipper: [0.02, 0.035, 0.055, 0.075, 0.095],
    faithPerWorshipper: [0.01, 0.016, 0.024, 0.032, 0.04],
    hitHeight: 96,
  },
  dock: {
    type: 'dock',
    name: '漁港',
    description: '需緊鄰水域的釣魚小屋。漁夫會在此釣魚，漁獲滿載時收成信仰。需要神壇 Lv.3。',
    cost: 32,
    buildable: true,
    maxLevel: 5,
    upgradeCosts: [30, 56, 95, 140],
    unlock: { altarLevel: 3 },
    requiresWaterAdjacent: true,
    workerSlots: [1, 2, 3, 4, 4],
    harvestFaith: [4, 5, 7, 9, 11],
    growthRate: [0.022, 0.028, 0.034, 0.04, 0.046],
    hitHeight: 58,
  },
  playground: {
    type: 'playground',
    name: '遊樂場',
    description: '有溜滑梯、鞦韆和沙坑的歡樂天地。信徒空閒時會來跑跳玩耍，快速恢復體力並大幅加快願望冷卻。',
    cost: 26,
    buildable: true,
    maxLevel: 5,
    upgradeCosts: [24, 44, 74, 112],
    auraRadius: [2.5, 3.5, 4.5, 5.5, 6.5],
    wishBoost: [0.8, 1.1, 1.4, 1.7, 2.0],
    playEnergy: [1.4, 1.8, 2.2, 2.6, 3.0],
    playSlots: [2, 3, 4, 5, 6],
    hitHeight: 108,
  },
  crystal: {
    type: 'crystal',
    name: '星能水晶',
    description: '漂浮的星能水晶持續散發魔力，即使沒有信徒崇拜也會自然回復魔力；升級後光輝更強、回復更多。',
    cost: 22,
    buildable: true,
    maxLevel: 5,
    upgradeCosts: [22, 40, 68, 104],
    manaRegenPerSec: [0.3, 0.5, 0.7, 0.9, 1.15],
    hitHeight: 104,
  },
  windmill: {
    type: 'windmill',
    name: '風車',
    description: '迎風轉動的可愛風車，每隔一段時間自動產生信仰，不需要信徒看管；升級後轉得更快、產出更多。',
    cost: 28,
    buildable: true,
    maxLevel: 5,
    upgradeCosts: [26, 48, 80, 120],
    intervalSec: [14, 13, 12, 11, 10],
    faithPerInterval: [1, 2, 2, 3, 4],
    hitHeight: 132,
  },
};

export const BUILDABLE_TYPES: BuildingType[] = [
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
];

export const REMOVE_REFUND_RATE = 0.5;

export function getTotalInvestedFaith(def: BuildingDef, level: number): number {
  let total = def.cost;
  for (let index = 0; index < level - 1 && index < def.upgradeCosts.length; index += 1) {
    total += def.upgradeCosts[index] ?? 0;
  }
  return total;
}

export function getRemoveRefund(def: BuildingDef, level: number): number {
  return Math.floor(getTotalInvestedFaith(def, level) * REMOVE_REFUND_RATE);
}

export function getBuildingDef(type: BuildingType): BuildingDef {
  return BUILDING_DEFS[type];
}

export function isWorshipBuilding(type: BuildingType): boolean {
  return (BUILDING_DEFS[type].worshipSlots?.length ?? 0) > 0;
}

export function isWorkerBuilding(type: BuildingType): boolean {
  return (BUILDING_DEFS[type].workerSlots?.length ?? 0) > 0;
}

export function isRestSite(type: BuildingType): boolean {
  return type === 'house' || type === 'fountain' || type === 'campfire';
}

export function createBuilding(id: number, type: BuildingType, tileIndex: number, level = 1): Building {
  return {
    id,
    type,
    tileIndex,
    level,
    crop: type === 'dock' ? 0.15 : 0,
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
