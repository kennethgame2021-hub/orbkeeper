import { clamp } from './math';
import { PLANET_RADIUS, wrapPositive } from '../world/arc';

export interface FollowerDragView {
  readonly width: number;
  readonly zoom: number;
  readonly angle: number;
  screenToAngle(screenX: number): number;
  surfacePoint(theta: number, altitude?: number): { x: number; y: number };
}

const MAX_HELD_LIFT = 96;
const HELD_BODY_OFFSET = 22;
const EDGE_MARGIN_MIN = 24;
const EDGE_MARGIN_SCALE = 30;
const MAX_SINE = 0.985;

export function followerDragPose(
  view: FollowerDragView,
  heightAtAngle: (angle: number) => number,
  localX: number,
  localY: number,
): { angle: number; lift: number } {
  const pointerX = clamp(localX, 0, view.width);
  const centerX = view.width / 2;
  const margin = Math.max(EDGE_MARGIN_MIN, EDGE_MARGIN_SCALE * view.zoom);
  const maxOffset = Math.max(0, centerX - margin);
  let angle = view.screenToAngle(pointerX);
  let lift = 0;
  for (let step = 0; step < 3; step += 1) {
    const height = heightAtAngle(angle);
    const ground = view.surfacePoint(angle, height);
    lift = clamp((ground.y - localY) / view.zoom, 0, MAX_HELD_LIFT);
    const bodyRadius = (PLANET_RADIUS + height + HELD_BODY_OFFSET + lift) * view.zoom;
    if (bodyRadius <= 0) {
      break;
    }
    const offset = clamp(pointerX - centerX, -maxOffset, maxOffset);
    angle = wrapPositive(view.angle + Math.asin(clamp(offset / bodyRadius, -MAX_SINE, MAX_SINE)));
  }
  const height = heightAtAngle(angle);
  const ground = view.surfacePoint(angle, height);
  lift = clamp((ground.y - localY) / view.zoom, 0, MAX_HELD_LIFT);
  return { angle, lift };
}
