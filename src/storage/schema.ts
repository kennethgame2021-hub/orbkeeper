import { clamp } from '../core/math';
import { BUILDING_DEFS } from '../entities/buildings';
import type { Building, BuildingType } from '../entities/buildings';
import { BASE_FOLLOWER_SPEED, FollowerState } from '../entities/followers';
import type { Follower, WishType } from '../entities/followers';
import { clampLookValue, defaultFollowerLook } from '../entities/appearance';
import { INITIAL_FAITH } from '../systems/GameState';
import { TILE_COUNT, wrapPositive } from '../world/arc';
import { TERRAIN_INFO, TerrainType } from '../world/terrain';
import type { PlantType, Tile } from '../world/terrain';
import type { GameSettings, GameState, GameStats, Resources } from '../systems/GameState';

export const SAVE_VERSION = 1 as const;
export const MIN_ZOOM_FACTOR = 0.5;
export const MAX_ZOOM_FACTOR = 1.55;
export const LEGACY_TILE_COUNTS: readonly number[] = [80];

export interface SaveCamera {
  angle: number;
  zoomFactor: number;
}

export interface SaveData {
  version: 1;
  savedAt: number;
  seed: number;
  camera: SaveCamera;
  resources: Resources;
  tiles: Tile[];
  buildings: Building[];
  followers: Follower[];
  nextId: number;
  spawnTimer: number;
  stats: GameStats;
  settings: GameSettings;
}

export class SaveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveError';
  }
}

const TERRAIN_TYPES = new Set<string>(Object.values(TerrainType));
const PLANT_TYPES = new Set<string>(['none', 'grass', 'flower', 'tree']);
const BUILDING_TYPES = new Set<string>(Object.keys(BUILDING_DEFS));
const FOLLOWER_STATES = new Set<string>(Object.values(FollowerState));
const WISH_TYPES = new Set<string>(['rain', 'sunlight', 'bless']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function bounded(value: unknown, fallback: number, min: number, max: number): number {
  return clamp(finiteNumber(value, fallback), min, max);
}

function integer(value: unknown, fallback: number): number {
  return Number.isFinite(value) ? Math.trunc(value as number) : fallback;
}

function parseTile(raw: unknown, index: number): Tile {
  if (!isRecord(raw)) {
    throw new SaveError(`第 ${index} 個地塊資料無效`);
  }
  const terrain = typeof raw.terrain === 'string' && TERRAIN_TYPES.has(raw.terrain)
    ? (raw.terrain as TerrainType)
    : TerrainType.Grass;
  const plant = typeof raw.plant === 'string' && PLANT_TYPES.has(raw.plant)
    ? (raw.plant as PlantType)
    : 'none';
  const buildingId =
    typeof raw.buildingId === 'number' && Number.isInteger(raw.buildingId) && raw.buildingId > 0
      ? raw.buildingId
      : null;
  const height = bounded(raw.height, TERRAIN_INFO[terrain].baseHeight, -40, 90);
  const targetHeight = bounded(raw.targetHeight, height, -40, 90);
  const moisture = bounded(raw.moisture, terrain === TerrainType.Water ? 1 : 0.4, 0, 1);
  const growth = bounded(raw.growth, 0, 0, 1);
  const fire = bounded(raw.fire, 0, 0, 1);
  const plantGrowth = bounded(raw.plantGrowth, plant === 'none' ? 0 : 0.6, 0, 1);
  const plantSeed = bounded(raw.plantSeed, 0.5, 0, 1);
  const wet = bounded(raw.wet, 0, 0, 1);
  const sunlit = bounded(raw.sunlit, 0, 0, 1);
  return {
    index,
    terrain,
    height,
    targetHeight,
    moisture,
    growth,
    fire,
    plant,
    plantGrowth,
    plantSeed,
    wet,
    sunlit,
    buildingId,
  };
}

function stretchLegacyTiles(oldTiles: Tile[]): Tile[] {
  const oldCount = oldTiles.length;
  const tiles: Tile[] = [];
  for (let index = 0; index < TILE_COUNT; index += 1) {
    const oldIndex = Math.min(
      oldCount - 1,
      Math.floor(((index + 0.5) * oldCount) / TILE_COUNT),
    );
    const source = oldTiles[oldIndex];
    if (!source) {
      throw new SaveError('存檔中的地塊資料無效');
    }
    tiles.push({ ...source, index, buildingId: null });
  }
  return tiles;
}

function parseBuilding(raw: unknown, tileCount: number): Building {
  if (!isRecord(raw)) {
    throw new SaveError('存檔中的建築資料無效');
  }
  const type = raw.type;
  if (typeof type !== 'string' || !BUILDING_TYPES.has(type)) {
    throw new SaveError('存檔包含未知的建築類型');
  }
  const def = BUILDING_DEFS[type as BuildingType];
  const id = integer(raw.id, 0);
  const tileIndex = integer(raw.tileIndex, -1);
  if (id <= 0 || tileIndex < 0 || tileIndex >= tileCount) {
    throw new SaveError('存檔中的建築位置無效');
  }
  return {
    id,
    type: type as BuildingType,
    tileIndex,
    level: clamp(integer(raw.level, 1), 1, def.maxLevel),
    crop: bounded(raw.crop, 0, 0, 1),
    power: bounded(raw.power, 0, 0, 1),
    harvestTimer: bounded(raw.harvestTimer, 0, 0, 2),
    blessTimer: bounded(raw.blessTimer, 0, 0, 30),
    anim: bounded(raw.anim, 1, 0, 1),
  };
}

function parseFollower(raw: unknown, buildingIds: Set<number>, speedScale = 1): Follower {
  if (!isRecord(raw)) {
    throw new SaveError('存檔中的信徒資料無效');
  }
  const id = integer(raw.id, 0);
  if (id <= 0) {
    throw new SaveError('存檔中的信徒編號無效');
  }
  const name =
    typeof raw.name === 'string' && raw.name.trim().length > 0
      ? raw.name.trim().slice(0, 20)
      : '信徒';
  const rawState = typeof raw.state === 'string' && FOLLOWER_STATES.has(raw.state)
    ? (raw.state as FollowerState)
    : FollowerState.Idle;
  const state =
    rawState === FollowerState.Flee ||
    rawState === FollowerState.Cheer ||
    rawState === FollowerState.Cozy
      ? FollowerState.Idle
      : rawState;
  const wish =
    typeof raw.wish === 'string' && WISH_TYPES.has(raw.wish) ? (raw.wish as WishType) : null;
  const jobCandidate = integer(raw.jobId, 0);
  const jobId = jobCandidate > 0 && buildingIds.has(jobCandidate) ? jobCandidate : null;
  const worshipCandidate = integer(raw.worshipId, 0);
  const worshipId =
    state === FollowerState.Worship &&
    worshipCandidate > 0 &&
    buildingIds.has(worshipCandidate)
      ? worshipCandidate
      : null;
  const targetAngle =
    typeof raw.targetAngle === 'number' && Number.isFinite(raw.targetAngle)
      ? wrapPositive(raw.targetAngle)
      : null;
  const pathDirRaw = integer(raw.pathDir, 0);
  const pathDir = pathDirRaw === 1 || pathDirRaw === -1 ? pathDirRaw : 0;
  const look = defaultFollowerLook(id);

  return {
    id,
    name,
    angle: wrapPositive(finiteNumber(raw.angle, 0)),
    facing: integer(raw.facing, 1) < 0 ? -1 : 1,
    state,
    stateTimer: bounded(raw.stateTimer, 1, 0, 60),
    stateTime: bounded(raw.stateTime, 0, 0, 120),
    arrived: raw.arrived !== false,
    targetAngle,
    pathDir,
    jobId,
    worshipId,
    energy: bounded(raw.energy, 100, 0, 100),
    wish,
    wishCooldown: bounded(raw.wishCooldown, 0, 0, 120),
    blessedTimer: bounded(raw.blessedTimer, 0, 0, 60),
    sunJoy: bounded(raw.sunJoy, 0, 0, 10),
    held: false,
    heldLift: 0,
    outfit: clampLookValue('outfit', integer(raw.outfit, look.outfit)),
    outfitStyle: clampLookValue('outfitStyle', integer(raw.outfitStyle, look.outfitStyle)),
    hair: clampLookValue('hair', integer(raw.hair, look.hair)),
    hairStyle: clampLookValue('hairStyle', integer(raw.hairStyle, look.hairStyle)),
    skin: clampLookValue('skin', integer(raw.skin, look.skin)),
    body: clampLookValue('body', integer(raw.body, look.body)),
    face: clampLookValue('face', integer(raw.face, look.face)),
    accessory: clampLookValue('accessory', integer(raw.accessory, look.accessory)),
    sunRewardCooldown: bounded(raw.sunRewardCooldown, 0, 0, 120),
    speed:
      typeof raw.speed === 'number' && Number.isFinite(raw.speed)
        ? bounded(raw.speed * speedScale, BASE_FOLLOWER_SPEED, 0.03, 0.3)
        : BASE_FOLLOWER_SPEED,
    seed: bounded(raw.seed, 0.5, 0, 1),
    spawnAnim: bounded(raw.spawnAnim, 1, 0, 1),
  };
}

export function createSaveData(state: GameState, camera: SaveCamera): SaveData {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    seed: state.seed,
    camera: {
      angle: wrapPositive(camera.angle),
      zoomFactor: clamp(camera.zoomFactor, MIN_ZOOM_FACTOR, MAX_ZOOM_FACTOR),
    },
    resources: { ...state.resources },
    tiles: state.tiles.map((tile) => ({ ...tile })),
    buildings: state.buildings.map((building) => ({ ...building })),
    followers: state.followers.map((follower) => ({ ...follower })),
    nextId: state.nextId,
    spawnTimer: state.spawnTimer,
    stats: { ...state.stats },
    settings: { ...state.settings },
  };
}

export function serializeSave(save: SaveData): string {
  return JSON.stringify(save, null, 2);
}

export function parseSaveData(raw: unknown): SaveData {
  if (!isRecord(raw)) {
    throw new SaveError('存檔格式無效');
  }
  if (raw.version !== SAVE_VERSION) {
    throw new SaveError(`不支援的存檔版本：${String(raw.version)}`);
  }
  if (!Array.isArray(raw.tiles)) {
    throw new SaveError('存檔中的地塊數量不正確');
  }
  const legacyTileCount =
    raw.tiles.length === TILE_COUNT
      ? null
      : LEGACY_TILE_COUNTS.includes(raw.tiles.length)
        ? raw.tiles.length
        : undefined;
  if (legacyTileCount === undefined) {
    throw new SaveError('存檔中的地塊數量不正確');
  }
  if (!Array.isArray(raw.buildings)) {
    throw new SaveError('存檔中的建築資料無效');
  }
  if (!Array.isArray(raw.followers)) {
    throw new SaveError('存檔中的信徒資料無效');
  }

  let tiles = raw.tiles.map((tile, index) => parseTile(tile, index));
  if (legacyTileCount !== null) {
    tiles = stretchLegacyTiles(tiles);
  } else {
    for (const tile of tiles) {
      tile.buildingId = null;
    }
  }

  const buildings = raw.buildings.map((building) => {
    const parsed = parseBuilding(building, legacyTileCount ?? TILE_COUNT);
    if (legacyTileCount !== null) {
      parsed.tileIndex = Math.min(
        TILE_COUNT - 1,
        Math.floor(((parsed.tileIndex + 0.5) * TILE_COUNT) / legacyTileCount),
      );
    }
    return parsed;
  });
  const buildingIds = new Set<number>();
  const occupiedTiles = new Set<number>();
  for (const building of buildings) {
    if (buildingIds.has(building.id) || occupiedTiles.has(building.tileIndex)) {
      throw new SaveError('存檔中的建築編號或位置重複');
    }
    buildingIds.add(building.id);
    occupiedTiles.add(building.tileIndex);
    tiles[building.tileIndex].buildingId = building.id;
  }
  if (!buildings.some((building) => building.type === 'altar')) {
    throw new SaveError('存檔缺少神壇，無法載入世界');
  }

  const followerSpeedScale = legacyTileCount === null ? 1 : legacyTileCount / TILE_COUNT;
  const followers = raw.followers.map((follower) =>
    parseFollower(follower, buildingIds, followerSpeedScale),
  );
  const followerIds = new Set<number>();
  for (const follower of followers) {
    if (followerIds.has(follower.id)) {
      throw new SaveError('存檔中的信徒編號重複');
    }
    followerIds.add(follower.id);
  }

  const maxBuildingId = buildings.reduce((max, building) => Math.max(max, building.id), 0);
  const maxFollowerId = followers.reduce((max, follower) => Math.max(max, follower.id), 0);
  const nextId = Math.max(integer(raw.nextId, 5), maxBuildingId + 1, maxFollowerId + 1, 5);

  const resourcesRaw = isRecord(raw.resources) ? raw.resources : {};
  const manaMax = bounded(resourcesRaw.manaMax, 100, 60, 400);
  const resources: Resources = {
    manaMax,
    mana: bounded(resourcesRaw.mana, 60, 0, manaMax),
    faith: Math.max(0, finiteNumber(resourcesRaw.faith, INITIAL_FAITH)),
    totalFaithEarned: Math.max(0, finiteNumber(resourcesRaw.totalFaithEarned, INITIAL_FAITH)),
  };

  const statsRaw = isRecord(raw.stats) ? raw.stats : {};
  const stats: GameStats = {
    wishesFulfilled: Math.max(0, integer(statsRaw.wishesFulfilled, 0)),
    harvests: Math.max(0, integer(statsRaw.harvests, 0)),
    powersCast: Math.max(0, integer(statsRaw.powersCast, 0)),
    playTime: Math.max(0, finiteNumber(statsRaw.playTime, 0)),
  };

  const settingsRaw = isRecord(raw.settings) ? raw.settings : {};
  const cameraRaw = isRecord(raw.camera) ? raw.camera : {};
  const angle = wrapPositive(finiteNumber(cameraRaw.angle, 0.0392699));

  return {
    version: SAVE_VERSION,
    savedAt: Math.max(0, finiteNumber(raw.savedAt, Date.now())),
    seed: integer(raw.seed, 20261221) >>> 0,
    camera: {
      angle,
      zoomFactor: bounded(cameraRaw.zoomFactor, 1, MIN_ZOOM_FACTOR, MAX_ZOOM_FACTOR),
    },
    resources,
    tiles,
    buildings,
    followers,
    nextId,
    spawnTimer: bounded(raw.spawnTimer, 18, 0, 120),
    stats,
    settings: { muted: settingsRaw.muted === true },
  };
}

export function parseSaveJson(text: string): SaveData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new SaveError('存檔不是有效的 JSON 檔案');
  }
  return parseSaveData(parsed);
}

export function restoreStateFromSave(save: SaveData): GameState {
  return {
    seed: save.seed,
    resources: { ...save.resources },
    tiles: save.tiles.map((tile) => ({ ...tile })),
    buildings: save.buildings.map((building) => ({ ...building })),
    followers: save.followers.map((follower) => ({ ...follower })),
    effects: [],
    nextId: save.nextId,
    spawnTimer: save.spawnTimer,
    stats: { ...save.stats },
    settings: { ...save.settings },
  };
}
