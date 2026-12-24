import { describe, expect, it } from 'vitest';
import { followerDragPose } from './dragPose';
import { PlanetViewController } from './PlanetViewController';
import { wrapPositive } from '../world/arc';

function bodyPoint(
  view: PlanetViewController,
  heightAtAngle: (angle: number) => number,
  pose: { angle: number; lift: number },
): { x: number; y: number } {
  return view.surfacePoint(pose.angle, heightAtAngle(pose.angle) + 22 + pose.lift);
}

describe('followerDragPose', () => {
  it('keeps the lifted follower under the pointer away from the edges', () => {
    const view = new PlanetViewController();
    view.resize(1200, 760);
    const heightAtAngle = () => 0;
    const pose = followerDragPose(view, heightAtAngle, 900, 410);
    const body = bodyPoint(view, heightAtAngle, pose);
    expect(body.x).toBeCloseTo(900, 0);
    expect(pose.lift).toBeGreaterThan(0);
    expect(pose.lift).toBeLessThanOrEqual(96);
  });

  it('clamps the follower visibly inside the right and left edges', () => {
    const view = new PlanetViewController();
    view.resize(1200, 760);
    const heightAtAngle = () => 0;
    view.setPose(0, 1);
    const right = followerDragPose(view, heightAtAngle, 1192, 415);
    const rightBody = bodyPoint(view, heightAtAngle, right);
    const margin = Math.max(24, 30 * view.zoom);
    expect(right.lift).toBe(96);
    expect(rightBody.x).toBeCloseTo(view.width - margin, 0);
    expect(rightBody.x).toBeLessThan(view.width);

    view.setPose(wrapPositive(view.angle + Math.PI), 1);
    const left = followerDragPose(view, heightAtAngle, -180, 415);
    const leftBody = bodyPoint(view, heightAtAngle, left);
    expect(leftBody.x).toBeCloseTo(margin, 0);
    expect(leftBody.x).toBeGreaterThan(0);
  });

  it('follows the pointer right as the camera rotates and never leaves the surface lift range', () => {
    const view = new PlanetViewController();
    view.resize(390, 844);
    const heightAtAngle = (angle: number) => 18 + Math.sin(angle) * 12;
    view.setPose(0.4, 1);
    const before = followerDragPose(view, heightAtAngle, 350, 390);
    for (let frame = 0; frame < 120; frame += 1) {
      view.rotateBy(0.01);
      view.update(1 / 60);
    }
    const after = followerDragPose(view, heightAtAngle, 350, 390);
    expect(after.angle).not.toBeCloseTo(before.angle, 2);
    expect(after.lift).toBeGreaterThanOrEqual(0);
    expect(after.lift).toBeLessThanOrEqual(96);
    const body = bodyPoint(view, heightAtAngle, after);
    const margin = Math.max(24, 30 * view.zoom);
    expect(body.x).toBeGreaterThan(view.width / 2);
    expect(body.x).toBeLessThanOrEqual(view.width - margin + 0.5);
  });
});
