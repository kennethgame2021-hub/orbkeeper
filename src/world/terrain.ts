import { clamp01 } from '../core/math';
import { TILE_COUNT, tileCenterAngle, tileDelta } from './arc';
import { createRng, fbm3 } from './noise';

export enum TerrainType {
  Water = 'water',
  Grass = 'grass',
  Dry = 'dry',
  Soil = 'soil',
  Rock = 'rock',
}

export type PlantType = 'none' | 'grass' | 'flower' | 'tree';

export interface Tile {
  index: number;
  terrain: TerrainType;
  height: number;
  targetHeight: number;
  moisture: number;
  growth: number;
  fire: number;
  plant: PlantType;
  plantGrowth: number;
  plantSeed: number;
  wet: number;
  sunlit: number;
  buildingId: number | null;
}

export interface TerrainInfo {
  type: TerrainType;
  label: string;
  description: string;
  color: string;
  accent: string;
  earth: string;
  baseHeight: number;
  buildable: boolean;
  walkable: boolean;
}

export const TERRAIN_INFO: Record<TerrainType, TerrainInfo> = {
  [TerrainType.Water]: {
    type: TerrainType.Water,
    label: '靜水湖',
    description: '清涼的湖水，無法建造；雨後會映著天光。可用建造選單的「填海」化為草地。',
    color: '#2f93d6',
    accent: '#9adcf8',
    earth: '#5f4c3e',
    baseHeight: -14,
    buildable: false,
    walkable: false,
  },
  [TerrainType.Grass]: {
    type: TerrainType.Grass,
    label: '翠茵草原',
    description: '柔軟肥沃的草地，適合定居、耕種與種植。',
    color: '#5fbd58',
    accent: '#a8e86f',
    earth: '#7a5238',
    baseHeight: 5,
    buildable: true,
    walkable: true,
  },
  [TerrainType.Dry]: {
    type: TerrainType.Dry,
    label: '乾燥旱地',
    description: '缺水的旱地；連續降雨後會復甦成草原。',
    color: '#d9b56c',
    accent: '#f5dd9c',
    earth: '#8a6244',
    baseHeight: 5,
    buildable: true,
    walkable: true,
  },
  [TerrainType.Soil]: {
    type: TerrainType.Soil,
    label: '濕潤沃土',
    description: '養分充沛的深色土壤，作物與樹木長得特別快。',
    color: '#a4714a',
    accent: '#d2a272',
    earth: '#724a35',
    baseHeight: 6,
    buildable: true,
    walkable: true,
  },
  [TerrainType.Rock]: {
    type: TerrainType.Rock,
    label: '遠古岩層',
    description: '堅硬的裸露岩層，無法建造；閃電可將其淨化為沃土。',
    color: '#8893a0',
    accent: '#c8d1da',
    earth: '#6f5a49',
    baseHeight: 20,
    buildable: false,
    walkable: false,
  },
};

export const PLANT_LABELS: Record<PlantType, string> = {
  none: '無',
  grass: '草叢',
  flower: '野花',
  tree: '小樹',
};

export type TerrainAction = 'reclaim' | 'flood';

export interface TerrainActionDef {
  action: TerrainAction;
  name: string;
  description: string;
  hint: string;
  cost: number;
  color: string;
  accent: string;
}

export const TERRAIN_ACTION_DEFS: Record<TerrainAction, TerrainActionDef> = {
  reclaim: {
    action: 'reclaim',
    name: '填海',
    description: '把水域化為可建造的草地（12 信仰）',
    hint: '點擊水域化為可建造的草地',
    cost: 12,
    color: '#5fbd58',
    accent: '#a8e86f',
  },
  flood: {
    action: 'flood',
    name: '造湖',
    description: '把陸地化為湖水（6 信仰）；有建築或信徒時不可',
    hint: '點擊陸地化為湖水（有建築或信徒時不可）',
    cost: 6,
    color: '#2f93d6',
    accent: '#9adcf8',
  },
};

export const TERRAIN_ACTIONS: TerrainAction[] = ['reclaim', 'flood'];

export const DEFAULT_WORLD_SEED = 20261221;

export function classifyTerrain(elevation: number, moisture: number): TerrainType {
  if (elevation < 0.32) return TerrainType.Water;
  if (elevation > 0.68) return TerrainType.Rock;
  if (moisture < 0.4) return TerrainType.Dry;
  if (moisture > 0.6) return TerrainType.Soil;
  return TerrainType.Grass;
}

export function cssHex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

export function createTiles(seed: number): Tile[] {
  const rng = createRng(seed ^ 0x9e3779b9);
  const tiles: Tile[] = [];

  for (let index = 0; index < TILE_COUNT; index += 1) {
    const angle = tileCenterAngle(index);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    const elevationNoise = fbm3(cos * 1.45 + 3.1, sin * 1.45 - 2.2, 0.7, seed, 4);
    const moistureNoise = fbm3(cos * 2.1 - 1.4, sin * 2.1 + 5.3, 3.1, seed + 7919, 4);
    const elevation = clamp01((elevationNoise - 0.5) * 2.1 + 0.5);
    const moistureValue = clamp01((moistureNoise - 0.5) * 2.0 + 0.5);

    let terrain = classifyTerrain(elevation, moistureValue);
    const distanceFromStart = Math.abs(tileDelta(0, index));
    const forced = distanceFromStart <= 10;
    if (forced) {
      terrain = distanceFromStart <= 8 && index % 3 === 1 ? TerrainType.Soil : TerrainType.Grass;
    }

    const variation = rng();
    const plantSeed = rng();
    let height: number;
    switch (terrain) {
      case TerrainType.Water:
        height = -14 + (elevation - 0.2) * 6;
        break;
      case TerrainType.Rock:
        height = 18 + Math.max(0, elevation - 0.68) * 70 + variation * 6;
        break;
      case TerrainType.Dry:
        height = 5 + variation * 4;
        break;
      case TerrainType.Soil:
        height = 6 + variation * 4;
        break;
      default:
        height = 5 + variation * 6;
    }
    if (forced) {
      height = 5 + variation * 5;
    }

    let plant: PlantType = 'none';
    let plantGrowth = 0;
    if (!forced && terrain !== TerrainType.Water && terrain !== TerrainType.Rock) {
      const roll = rng();
      if (roll < 0.32) {
        plant = 'tree';
        plantGrowth = 0.6 + rng() * 0.4;
      } else if (roll < 0.6) {
        plant = 'flower';
        plantGrowth = 0.6 + rng() * 0.4;
      } else if (roll < 0.86) {
        plant = 'grass';
        plantGrowth = 0.55 + rng() * 0.45;
      }
    } else if (forced && distanceFromStart >= 6 && rng() < 0.5) {
      plant = 'grass';
      plantGrowth = 0.6 + rng() * 0.3;
    }

    let moisture: number;
    if (terrain === TerrainType.Water) {
      moisture = 1;
    } else if (terrain === TerrainType.Dry) {
      moisture = 0.12 + rng() * 0.1;
    } else if (terrain === TerrainType.Soil) {
      moisture = 0.5 + rng() * 0.15;
    } else if (terrain === TerrainType.Rock) {
      moisture = 0.15 + rng() * 0.1;
    } else {
      moisture = forced ? 0.45 + rng() * 0.1 : 0.36 + rng() * 0.2;
    }

    tiles.push({
      index,
      terrain,
      height,
      targetHeight: height,
      moisture,
      growth: 0,
      fire: 0,
      plant,
      plantGrowth,
      plantSeed,
      wet: 0,
      sunlit: 0,
      buildingId: null,
    });
  }

  let treesPlaced = 0;
  for (const index of [11, 109, 12, 108, 13, 107]) {
    const tile = tiles[index];
    if (
      treesPlaced < 2 &&
      tile.terrain !== TerrainType.Water &&
      tile.terrain !== TerrainType.Rock
    ) {
      tile.plant = 'tree';
      tile.plantGrowth = 0.88 + treesPlaced * 0.08;
      treesPlaced += 1;
    }
  }

  return tiles;
}
