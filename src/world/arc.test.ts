import { describe, expect, it } from 'vitest';
import {
  TILE_ANGLE,
  TILE_COUNT,
  angleDistanceTiles,
  boundaryHeight,
  nearestWalkableAngle,
  pickPathDirection,
  shortestAngleDelta,
  surfaceHeightAtAngle,
  tileCenterAngle,
  tileDelta,
  tileIndexAtAngle,
  wrapAngle,
  wrapPositive,
} from './arc';
import { createTiles } from './terrain';

describe('arc: angle helpers', () => {
  it('wraps angles to their canonical ranges', () => {
    expect(wrapAngle(0)).toBe(0);
    expect(wrapAngle(Math.PI * 2)).toBeCloseTo(0, 10);
    expect(wrapAngle(-Math.PI * 2)).toBeCloseTo(0, 10);
    expect(wrapAngle(Math.PI + 0.5)).toBeCloseTo(-Math.PI + 0.5, 10);
    expect(wrapPositive(-0.5)).toBeCloseTo(Math.PI * 2 - 0.5, 10);
    expect(wrapPositive(Math.PI * 4 + 1)).toBeCloseTo(1, 10);
  });

  it('returns the shortest signed delta between angles', () => {
    expect(shortestAngleDelta(0.1, 0.4)).toBeCloseTo(0.3, 10);
    expect(shortestAngleDelta(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2, 10);
    expect(shortestAngleDelta(Math.PI * 2 - 0.1, 0.1)).toBeCloseTo(0.2, 10);
    expect(Math.abs(shortestAngleDelta(0, Math.PI))).toBeCloseTo(Math.PI, 10);
  });
});

describe('arc: tile mapping', () => {
  it('round-trips every tile center through tileIndexAtAngle', () => {
    for (let index = 0; index < TILE_COUNT; index += 1) {
      const angle = tileCenterAngle(index);
      expect(tileIndexAtAngle(angle)).toBe(index);
      expect(angleDistanceTiles(angle, tileCenterAngle(index))).toBeCloseTo(0, 10);
    }
  });

  it('maps boundary angles to the tile on their clockwise side', () => {
    expect(tileIndexAtAngle(0)).toBe(0);
    expect(tileIndexAtAngle(TILE_ANGLE * 0.999)).toBe(0);
    expect(tileIndexAtAngle(TILE_ANGLE * 1.001)).toBe(1);
    expect(tileIndexAtAngle(-0.001)).toBe(TILE_COUNT - 1);
    expect(tileIndexAtAngle(Math.PI * 2 + TILE_ANGLE * 2.5)).toBe(2);
  });

  it('computes signed circular tile deltas', () => {
    expect(tileDelta(0, 3)).toBe(3);
    expect(tileDelta(TILE_COUNT - 1, 1)).toBe(2);
    expect(tileDelta(1, TILE_COUNT - 1)).toBe(-2);
    expect(tileDelta(0, TILE_COUNT / 2)).toBe(TILE_COUNT / 2);
  });
});

describe('arc: path finding', () => {
  const blocked = (index: number): boolean => index === 2 || index === 3;

  it('takes the short way when it is clear', () => {
    const blockedFar = (index: number): boolean => index === 20 || index === 21;
    expect(pickPathDirection(tileCenterAngle(0), tileCenterAngle(4), blockedFar)).toBe(1);
    expect(pickPathDirection(tileCenterAngle(6), tileCenterAngle(4), blockedFar)).toBe(-1);
  });

  it('detours around blocked tiles', () => {
    expect(pickPathDirection(tileCenterAngle(1), tileCenterAngle(4), blocked)).toBe(-1);
    expect(pickPathDirection(tileCenterAngle(4), tileCenterAngle(1), blocked)).toBe(1);
  });

  it('returns zero when both directions are blocked', () => {
    const wall = (index: number): boolean => index === 2 || index === TILE_COUNT - 1;
    expect(pickPathDirection(tileCenterAngle(0), tileCenterAngle(40), wall)).toBe(0);
  });

  it('snaps to the nearest walkable tile angle', () => {
    const isWalkable = (index: number): boolean => index !== 5 && index !== 6;
    const snapped = nearestWalkableAngle(tileCenterAngle(5), 3, isWalkable);
    expect(snapped).not.toBeNull();
    expect(Math.abs(tileDelta(5, tileIndexAtAngle(snapped ?? 0)))).toBeLessThanOrEqual(2);
    expect(isWalkable(tileIndexAtAngle(snapped ?? 0))).toBe(true);
    expect(nearestWalkableAngle(tileCenterAngle(5), 3, () => false)).toBeNull();
  });
});

describe('arc: surface heights', () => {
  const tiles = createTiles(20261221);

  it('matches the average of neighbouring tile heights at tile boundaries', () => {
    for (let index = 0; index < TILE_COUNT; index += 1) {
      const previous = tiles[(index - 1 + TILE_COUNT) % TILE_COUNT];
      const current = tiles[index];
      const expected = (previous.height + current.height) / 2;
      expect(boundaryHeight(tiles, index)).toBeCloseTo(expected, 10);
      expect(surfaceHeightAtAngle(tiles, index * TILE_ANGLE)).toBeCloseTo(expected, 8);
    }
  });

  it('stays continuous and bounded across every tile boundary', () => {
    for (let index = 0; index < TILE_COUNT; index += 1) {
      const boundary = index * TILE_ANGLE;
      const expected = boundaryHeight(tiles, index);
      const left = surfaceHeightAtAngle(tiles, boundary - 1e-6);
      const right = surfaceHeightAtAngle(tiles, boundary + 1e-6);
      expect(Math.abs(left - expected)).toBeLessThan(2e-3);
      expect(Math.abs(right - expected)).toBeLessThan(2e-3);
    }
    let minHeight = Number.POSITIVE_INFINITY;
    let maxHeight = Number.NEGATIVE_INFINITY;
    for (const tile of tiles) {
      minHeight = Math.min(minHeight, tile.height);
      maxHeight = Math.max(maxHeight, tile.height);
    }
    for (let index = 0; index < 800; index += 1) {
      const height = surfaceHeightAtAngle(tiles, (index / 800) * Math.PI * 2);
      expect(height).toBeGreaterThanOrEqual(minHeight - 1e-6);
      expect(height).toBeLessThanOrEqual(maxHeight + 1e-6);
    }
  });
});
