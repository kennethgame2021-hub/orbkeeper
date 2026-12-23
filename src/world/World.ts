import { clamp, clamp01 } from '../core/math';
import {
  TILE_COUNT,
  angleDistanceTiles,
  boundaryHeight as computeBoundaryHeight,
  nearestWalkableAngle,
  surfaceHeightAtAngle,
  tileCenterAngle,
  tileIndexAtAngle,
} from './arc';
import { TERRAIN_INFO, TerrainType } from './terrain';
import type { Tile } from './terrain';

export interface LightningResult {
  clearedRock: boolean;
  ignited: boolean;
  hitWater: boolean;
  hitBuilding: boolean;
}

export class World {
  constructor(public tiles: Tile[]) {}

  getTile(index: number): Tile {
    return this.tiles[((index % TILE_COUNT) + TILE_COUNT) % TILE_COUNT];
  }

  getTileAtAngle(angle: number): Tile {
    return this.tiles[tileIndexAtAngle(angle)];
  }

  getTileIndexAtAngle(angle: number): number {
    return tileIndexAtAngle(angle);
  }

  isWalkable(index: number): boolean {
    return TERRAIN_INFO[this.getTile(index).terrain].walkable;
  }

  waterSideAt(tileIndex: number): -1 | 0 | 1 {
    if (this.getTile(tileIndex - 1).terrain === TerrainType.Water) {
      return -1;
    }
    if (this.getTile(tileIndex + 1).terrain === TerrainType.Water) {
      return 1;
    }
    return 0;
  }

  hasWaterAdjacent(tileIndex: number): boolean {
    return this.waterSideAt(tileIndex) !== 0;
  }

  isPlantable(tile: Tile): boolean {
    return (
      tile.terrain !== TerrainType.Water &&
      tile.terrain !== TerrainType.Rock &&
      tile.buildingId === null &&
      tile.fire <= 0
    );
  }

  forEachInRadius(
    centerAngle: number,
    radiusTiles: number,
    callback: (tile: Tile, distanceTiles: number) => void,
  ): void {
    const center = tileIndexAtAngle(centerAngle);
    const span = Math.ceil(radiusTiles) + 1;
    for (let offset = -span; offset <= span; offset += 1) {
      const index = (center + offset + TILE_COUNT) % TILE_COUNT;
      const distance = angleDistanceTiles(centerAngle, tileCenterAngle(index));
      if (distance <= radiusTiles + 0.35) {
        callback(this.tiles[index], distance);
      }
    }
  }

  applyRain(centerAngle: number, radiusTiles: number, dt: number): void {
    this.forEachInRadius(centerAngle, radiusTiles, (tile) => {
      tile.wet = 1;
      if (tile.terrain === TerrainType.Water) {
        return;
      }
      tile.moisture = clamp01(tile.moisture + dt * 0.72);
      tile.fire = Math.max(0, tile.fire - dt * 1.25);
      if (tile.buildingId === null) {
        if (tile.plant !== 'none') {
          tile.plantGrowth = clamp01(tile.plantGrowth + dt * 0.15);
        } else if (this.isPlantable(tile)) {
          tile.growth = clamp01(tile.growth + dt * 0.32);
        }
      }
      if (tile.terrain === TerrainType.Dry && tile.moisture > 0.6) {
        tile.growth = clamp01(tile.growth + dt * 0.1);
      }
    });
  }

  applySun(centerAngle: number, radiusTiles: number, dt: number): void {
    this.forEachInRadius(centerAngle, radiusTiles, (tile) => {
      tile.sunlit = 1;
      if (tile.terrain === TerrainType.Water) {
        return;
      }
      tile.moisture = Math.max(0, tile.moisture - dt * 0.045);
      if (tile.buildingId === null && tile.fire <= 0) {
        if (tile.plant !== 'none') {
          tile.plantGrowth = clamp01(tile.plantGrowth + dt * 0.12);
        } else if (this.isPlantable(tile)) {
          tile.growth = clamp01(tile.growth + dt * 0.26);
        }
      }
    });
  }

  strikeTile(tile: Tile, random: () => number): LightningResult {
    if (tile.buildingId !== null) {
      return { clearedRock: false, ignited: false, hitWater: false, hitBuilding: true };
    }
    if (tile.terrain === TerrainType.Rock) {
      this.setTerrain(tile, TerrainType.Soil);
      tile.plant = 'none';
      tile.plantGrowth = 0;
      tile.fire = 0;
      tile.growth = 0.5;
      tile.wet = 0;
      return { clearedRock: true, ignited: false, hitWater: false, hitBuilding: false };
    }
    if (tile.terrain === TerrainType.Water) {
      tile.wet = 1;
      return { clearedRock: false, ignited: false, hitWater: true, hitBuilding: false };
    }
    const igniteChance = tile.plant !== 'none' ? 0.9 : 0.55;
    const ignited = random() < igniteChance;
    if (ignited) {
      tile.fire = 0.72 + random() * 0.18;
    }
    return { clearedRock: false, ignited, hitWater: false, hitBuilding: false };
  }

  canReclaim(tile: Tile): boolean {
    return tile.terrain === TerrainType.Water;
  }

  canFlood(tile: Tile): boolean {
    return tile.terrain !== TerrainType.Water && tile.buildingId === null;
  }

  reclaim(tile: Tile): boolean {
    if (!this.canReclaim(tile)) {
      return false;
    }
    this.setTerrain(tile, TerrainType.Grass);
    tile.moisture = 0.5;
    tile.growth = 0;
    tile.wet = 0;
    tile.fire = 0;
    tile.plant = 'none';
    tile.plantGrowth = 0;
    return true;
  }

  flood(tile: Tile): boolean {
    if (!this.canFlood(tile)) {
      return false;
    }
    this.setTerrain(tile, TerrainType.Water);
    tile.growth = 0;
    tile.wet = 1;
    tile.sunlit = 0;
    return true;
  }

  setTerrain(tile: Tile, terrain: TerrainType): void {
    tile.terrain = terrain;
    const info = TERRAIN_INFO[terrain];
    tile.targetHeight = info.baseHeight + tile.plantSeed * (terrain === TerrainType.Rock ? 10 : 5);
    if (terrain === TerrainType.Water) {
      tile.plant = 'none';
      tile.plantGrowth = 0;
      tile.moisture = 1;
      tile.fire = 0;
    } else if (terrain === TerrainType.Soil) {
      tile.moisture = Math.max(tile.moisture, 0.55);
    } else if (terrain === TerrainType.Grass) {
      tile.moisture = Math.max(tile.moisture, 0.42);
    }
  }

  update(dt: number, random: () => number): void {
    for (const tile of this.tiles) {
      tile.wet = Math.max(0, tile.wet - dt * 0.45);
      tile.sunlit = Math.max(0, tile.sunlit - dt * 0.7);
      tile.height += clamp(tile.targetHeight - tile.height, -dt * 14, dt * 14);

      if (tile.terrain === TerrainType.Water) {
        tile.moisture = 1;
        tile.fire = 0;
        continue;
      }

      if (tile.fire > 0) {
        tile.fire = Math.max(0, tile.fire - dt * 0.085);
        tile.moisture = Math.max(0, tile.moisture - dt * 0.07);
        if (tile.plant !== 'none') {
          tile.plantGrowth = Math.max(0, tile.plantGrowth - dt * 0.22);
          if (tile.plantGrowth <= 0.02) {
            tile.plant = 'none';
            tile.plantGrowth = 0;
          }
        }
        if (tile.fire <= 0) {
          tile.fire = 0;
          tile.growth = 0;
        }
        continue;
      }

      const equilibrium =
        tile.terrain === TerrainType.Dry
          ? 0.12
          : tile.terrain === TerrainType.Rock
            ? 0.15
            : tile.terrain === TerrainType.Soil
              ? 0.5
              : 0.42;
      if (tile.moisture > equilibrium) {
        tile.moisture = Math.max(equilibrium, tile.moisture - dt * 0.012);
      } else if (tile.moisture < equilibrium && tile.sunlit <= 0) {
        tile.moisture = Math.min(equilibrium, tile.moisture + dt * 0.006);
      }

      if (tile.terrain === TerrainType.Dry && tile.moisture > 0.62) {
        tile.growth = Math.min(1, tile.growth + dt * 0.06);
        if (tile.growth >= 1) {
          this.setTerrain(tile, TerrainType.Grass);
          tile.growth = 0;
        }
        continue;
      }

      const canGrow =
        tile.buildingId === null &&
        (tile.terrain === TerrainType.Grass ||
          tile.terrain === TerrainType.Soil ||
          tile.terrain === TerrainType.Dry);
      if (!canGrow) {
        continue;
      }

      if (tile.plant === 'none') {
        if (tile.moisture > 0.55 || tile.sunlit > 0.15) {
          tile.growth = clamp01(
            tile.growth +
              dt * (0.03 + tile.sunlit * 0.09 + (tile.moisture > 0.78 ? 0.05 : 0)),
          );
          if (tile.growth >= 1) {
            const roll = random();
            tile.plant =
              tile.moisture > 0.7 && roll < 0.35 ? 'tree' : roll < 0.62 ? 'flower' : 'grass';
            tile.plantGrowth = 0.15;
            tile.growth = 0;
          }
        }
      } else if (tile.moisture > 0.42) {
        tile.plantGrowth = clamp01(
          tile.plantGrowth +
            dt * (0.016 + tile.sunlit * 0.1 + (tile.moisture > 0.82 ? 0.03 : 0)),
        );
      } else if (tile.terrain === TerrainType.Dry) {
        tile.plantGrowth = Math.max(0.15, tile.plantGrowth - dt * 0.02);
      }
    }
  }

  nearestWalkable(angle: number, maxTiles = 6): number | null {
    return nearestWalkableAngle(angle, maxTiles, (index) => this.isWalkable(index));
  }

  boundaryHeight(boundaryIndex: number): number {
    return computeBoundaryHeight(this.tiles, boundaryIndex);
  }

  heightAtAngle(angle: number): number {
    return surfaceHeightAtAngle(this.tiles, angle);
  }
}
