import type { Building } from '../entities/buildings';
import { createBuilding } from '../entities/buildings';
import type { Follower } from '../entities/followers';
import { createFollower } from '../entities/followers';
import type { ActiveEffect } from '../powers/powers';
import { TILE_ANGLE, tileCenterAngle } from '../world/arc';
import type { Tile } from '../world/terrain';
import { createTiles } from '../world/terrain';

export const INITIAL_MANA = 60;
export const INITIAL_MANA_MAX = 100;
export const INITIAL_FAITH = 30;
export const BASE_POPULATION_CAP = 4;
export const INITIAL_SPAWN_TIMER = 30;

export interface Resources {
  mana: number;
  manaMax: number;
  faith: number;
  totalFaithEarned: number;
}

export interface GameStats {
  wishesFulfilled: number;
  harvests: number;
  powersCast: number;
  playTime: number;
}

export interface GameSettings {
  muted: boolean;
}

export interface GameState {
  seed: number;
  resources: Resources;
  tiles: Tile[];
  buildings: Building[];
  followers: Follower[];
  effects: ActiveEffect[];
  nextId: number;
  spawnTimer: number;
  stats: GameStats;
  settings: GameSettings;
}

export function createInitialState(seed: number): GameState {
  const tiles = createTiles(seed);
  const altar = createBuilding(1, 'altar', 0);
  tiles[0].buildingId = altar.id;
  tiles[0].plant = 'none';
  tiles[0].plantGrowth = 0;
  tiles[0].growth = 0;

  const center = tileCenterAngle(0);
  const followers: Follower[] = [
    createFollower(2, center - TILE_ANGLE * 1.53, { name: '露露', wish: 'rain', stateTimer: 1.0 }),
    createFollower(3, center + TILE_ANGLE * 1.4, { name: '阿栗', wish: 'sunlight', stateTimer: 1.6 }),
    createFollower(4, center + TILE_ANGLE * 2.55, { name: '米豆', wish: 'bless', stateTimer: 2.2 }),
  ];

  return {
    seed,
    resources: {
      mana: INITIAL_MANA,
      manaMax: INITIAL_MANA_MAX,
      faith: INITIAL_FAITH,
      totalFaithEarned: INITIAL_FAITH,
    },
    tiles,
    buildings: [altar],
    followers,
    effects: [],
    nextId: 5,
    spawnTimer: INITIAL_SPAWN_TIMER,
    stats: {
      wishesFulfilled: 0,
      harvests: 0,
      powersCast: 0,
      playTime: 0,
    },
    settings: {
      muted: false,
    },
  };
}
