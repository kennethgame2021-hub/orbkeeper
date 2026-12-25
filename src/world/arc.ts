import { TAU } from '../core/math';
import type { Tile } from './terrain';

export const TILE_COUNT = 120;
export const TILE_ANGLE = TAU / TILE_COUNT;
export const PLANET_RADIUS = 1350;
export const TILE_ARC = PLANET_RADIUS * TILE_ANGLE;

export function wrapAngle(angle: number): number {
  let wrapped = (angle + Math.PI) % TAU;
  if (wrapped < 0) {
    wrapped += TAU;
  }
  return wrapped - Math.PI;
}

export function wrapPositive(angle: number): number {
  const wrapped = angle % TAU;
  return wrapped < 0 ? wrapped + TAU : wrapped;
}

export function shortestAngleDelta(from: number, to: number): number {
  return wrapAngle(to - from);
}

export function tileCenterAngle(index: number): number {
  return wrapPositive((index + 0.5) * TILE_ANGLE);
}

export function tileIndexAtAngle(angle: number): number {
  return Math.floor(wrapPositive(angle) / TILE_ANGLE) % TILE_COUNT;
}

export function angleDistanceTiles(a: number, b: number): number {
  return Math.abs(shortestAngleDelta(a, b)) / TILE_ANGLE;
}

export function tileDelta(fromIndex: number, toIndex: number): number {
  let delta = (toIndex - fromIndex) % TILE_COUNT;
  if (delta > TILE_COUNT / 2) {
    delta -= TILE_COUNT;
  }
  if (delta < -TILE_COUNT / 2) {
    delta += TILE_COUNT;
  }
  return delta;
}

export function boundaryHeight(tiles: Tile[], boundaryIndex: number): number {
  const count = tiles.length;
  const index = ((boundaryIndex % count) + count) % count;
  const previous = tiles[(index - 1 + count) % count];
  const current = tiles[index];
  return (previous.height + current.height) * 0.5;
}

export function surfaceHeightAtAngle(tiles: Tile[], angle: number): number {
  const count = tiles.length;
  const positive = wrapPositive(angle);
  const scaled = positive / (TAU / count);
  const index = Math.floor(scaled) % count;
  const t = scaled - Math.floor(scaled);
  const startHeight = boundaryHeight(tiles, index);
  const endHeight = boundaryHeight(tiles, index + 1);
  const controlHeight = tiles[index].height;
  const inverse = 1 - t;
  return inverse * inverse * startHeight + 2 * inverse * t * controlHeight + t * t * endHeight;
}

export function pickPathDirection(
  fromAngle: number,
  toAngle: number,
  isBlocked: (index: number) => boolean,
): 1 | -1 | 0 {
  const delta = shortestAngleDelta(fromAngle, toAngle);
  const fromIndex = tileIndexAtAngle(fromAngle);
  const toIndex = tileIndexAtAngle(toAngle);
  if (fromIndex === toIndex) {
    return delta >= 0 ? 1 : -1;
  }

  const directions: Array<1 | -1> = delta >= 0 ? [1, -1] : [-1, 1];
  for (const direction of directions) {
    let index = fromIndex;
    let clear = true;
    for (let guard = 0; guard < TILE_COUNT; guard += 1) {
      index = (index + direction + TILE_COUNT) % TILE_COUNT;
      if (index === toIndex) {
        break;
      }
      if (isBlocked(index)) {
        clear = false;
        break;
      }
    }
    if (clear) {
      return direction;
    }
  }
  return 0;
}

export function nearestWalkableAngle(
  angle: number,
  maxTiles: number,
  isWalkable: (index: number) => boolean,
): number | null {
  const base = tileIndexAtAngle(angle);
  for (let offset = 0; offset <= maxTiles; offset += 1) {
    const candidates = offset === 0 ? [0] : [offset, -offset];
    for (const shift of candidates) {
      const index = (base + shift + TILE_COUNT) % TILE_COUNT;
      if (isWalkable(index)) {
        return tileCenterAngle(index);
      }
    }
  }
  return null;
}
