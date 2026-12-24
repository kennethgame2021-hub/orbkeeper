import { describe, expect, it } from 'vitest';
import { dragEdgePan } from './edgePan';
import { PlanetViewController } from './PlanetViewController';
import { shortestAngleDelta } from '../world/arc';

describe('dragEdgePan', () => {
  it('does not pan away from the viewport edges', () => {
    expect(dragEdgePan(640, 1280, 1 / 60)).toBe(0);
    expect(dragEdgePan(200, 1280, 1 / 60)).toBe(0);
    expect(dragEdgePan(1080, 1280, 1 / 60)).toBe(0);
  });

  it('rotates right near the right edge and left near the left edge', () => {
    const right = dragEdgePan(1250, 1280, 1 / 60);
    const left = dragEdgePan(30, 1280, 1 / 60);
    expect(right).toBeGreaterThan(0);
    expect(left).toBeLessThan(0);
    expect(right).toBeCloseTo(-left, 10);
  });

  it('speeds up toward the edge and clamps beyond the viewport', () => {
    const mid = dragEdgePan(1200, 1280, 1 / 60);
    const near = dragEdgePan(1260, 1280, 1 / 60);
    const edge = dragEdgePan(1280, 1280, 1 / 60);
    expect(near).toBeGreaterThan(mid);
    expect(edge).toBeGreaterThan(near);
    expect(dragEdgePan(1600, 1280, 1 / 60)).toBeCloseTo(edge, 10);
    expect(dragEdgePan(-400, 1280, 1 / 60)).toBeCloseTo(-edge, 10);
  });

  it('scales with dt and caps long frames at 50ms', () => {
    const short = dragEdgePan(1280, 1280, 0.02);
    const long = dragEdgePan(1280, 1280, 0.04);
    expect(long).toBeCloseTo(short * 2, 10);
    expect(dragEdgePan(1280, 1280, 0.5)).toBeCloseTo(dragEdgePan(1280, 1280, 0.05), 10);
    expect(dragEdgePan(1280, 1280, 0)).toBe(0);
  });

  it('uses a narrower pixel zone on phones', () => {
    expect(dragEdgePan(195, 390, 1 / 60)).toBe(0);
    expect(dragEdgePan(350, 390, 1 / 60)).toBeGreaterThan(0);
    expect(dragEdgePan(30, 390, 1 / 60)).toBeLessThan(0);
  });

  it('can rotate the planet beyond a full turn while a follower is held', () => {
    const view = new PlanetViewController();
    view.resize(1200, 760);
    let total = 0;
    let travelled = 0;
    for (let frame = 0; frame < 500; frame += 1) {
      const before = view.angle;
      const step = dragEdgePan(1200, 1200, 1 / 60);
      total += step;
      view.rotateBy(step);
      view.update(1 / 60);
      travelled += shortestAngleDelta(before, view.angle);
    }
    expect(total).toBeGreaterThan(Math.PI * 2);
    expect(travelled).toBeGreaterThan(Math.PI * 2);
    expect(travelled).toBeLessThan(total);
    expect(total - travelled).toBeLessThan(0.2);
    expect(view.angle).toBeGreaterThanOrEqual(0);
    expect(view.angle).toBeLessThan(Math.PI * 2);
  });
});
