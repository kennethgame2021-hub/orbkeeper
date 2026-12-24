import { describe, expect, it } from 'vitest';
import { PlanetViewController } from './PlanetViewController';
import { shortestAngleDelta } from '../world/arc';

function settle(view: PlanetViewController, frames = 180): void {
  for (let frame = 0; frame < frames; frame += 1) {
    view.update(1 / 60);
  }
}

describe('PlanetViewController', () => {
  it('rotates smoothly in both directions with rotateBy', () => {
    const view = new PlanetViewController();
    view.resize(1200, 760);
    const pivot = view.angle;

    view.rotateBy(Math.PI / 2);
    settle(view);
    expect(shortestAngleDelta(pivot, view.angle)).toBeCloseTo(Math.PI / 2, 4);

    view.rotateBy(-Math.PI);
    settle(view);
    expect(shortestAngleDelta(pivot, view.angle)).toBeCloseTo(-Math.PI / 2, 4);
  });

  it('ignores non-finite rotation steps', () => {
    const view = new PlanetViewController();
    view.resize(1200, 760);
    const start = view.angle;
    view.rotateBy(Number.NaN);
    settle(view, 60);
    expect(shortestAngleDelta(start, view.angle)).toBeCloseTo(0, 6);
  });
});
