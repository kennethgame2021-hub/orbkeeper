import { describe, expect, it } from 'vitest';
import { TILE_COUNT, tileDelta } from './arc';
import { DEFAULT_WORLD_SEED, TERRAIN_INFO, TerrainType, createTiles } from './terrain';

describe('2D planet terrain generation', () => {
  it('is deterministic for a given seed', () => {
    expect(createTiles(DEFAULT_WORLD_SEED)).toEqual(createTiles(DEFAULT_WORLD_SEED));
  });

  it(`creates ${TILE_COUNT} valid tiles with every terrain type present`, () => {
    const tiles = createTiles(DEFAULT_WORLD_SEED);
    expect(tiles).toHaveLength(TILE_COUNT);
    const counts = new Map<TerrainType, number>();
    tiles.forEach((tile, index) => {
      expect(tile.index).toBe(index);
      expect(Number.isFinite(tile.height)).toBe(true);
      expect(tile.moisture).toBeGreaterThanOrEqual(0);
      expect(tile.moisture).toBeLessThanOrEqual(1);
      expect(tile.buildingId).toBeNull();
      counts.set(tile.terrain, (counts.get(tile.terrain) ?? 0) + 1);
    });
    for (const type of Object.values(TerrainType)) {
      expect(counts.get(type) ?? 0, `terrain ${type}`).toBeGreaterThan(0);
    }
  });

  it('keeps the starting zone buildable and free of obstacles', () => {
    const tiles = createTiles(DEFAULT_WORLD_SEED);
    for (let index = 0; index < TILE_COUNT; index += 1) {
      if (Math.abs(tileDelta(0, index)) <= 10) {
        expect(TERRAIN_INFO[tiles[index].terrain].buildable).toBe(true);
        expect(tiles[index].fire).toBe(0);
        expect(tiles[index].plantGrowth === 0 || tiles[index].plant === 'grass').toBe(true);
      }
    }
    expect(tiles[0].plant).toBe('none');
  });

  it('treats water and rock as non-buildable obstacles', () => {
    expect(TERRAIN_INFO[TerrainType.Water].buildable).toBe(false);
    expect(TERRAIN_INFO[TerrainType.Water].walkable).toBe(false);
    expect(TERRAIN_INFO[TerrainType.Rock].buildable).toBe(false);
    expect(TERRAIN_INFO[TerrainType.Rock].walkable).toBe(false);
    expect(TERRAIN_INFO[TerrainType.Grass].buildable).toBe(true);
    expect(TERRAIN_INFO[TerrainType.Dry].buildable).toBe(true);
    expect(TERRAIN_INFO[TerrainType.Soil].buildable).toBe(true);
  });
});
