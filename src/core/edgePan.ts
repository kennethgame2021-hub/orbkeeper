import { clamp } from './math';

const EDGE_ZONE_RATIO = 0.09;
const EDGE_ZONE_MIN = 48;
const EDGE_ZONE_MAX = 110;
const MAX_EDGE_PAN_SPEED = 0.9;
const MAX_STEP_DT = 0.05;

export function dragEdgePan(pointerX: number, viewportWidth: number, dt: number): number {
  if (!(viewportWidth > 0) || !(dt > 0)) {
    return 0;
  }
  const zone = clamp(viewportWidth * EDGE_ZONE_RATIO, EDGE_ZONE_MIN, EDGE_ZONE_MAX);
  const leftDistance = pointerX;
  const rightDistance = viewportWidth - pointerX;
  let direction = 0;
  let distance = 0;
  if (leftDistance < zone && leftDistance <= rightDistance) {
    direction = -1;
    distance = leftDistance;
  } else if (rightDistance < zone) {
    direction = 1;
    distance = rightDistance;
  }
  if (direction === 0) {
    return 0;
  }
  const intensity = clamp(1 - distance / zone, 0, 1);
  const eased = intensity * intensity * (3 - 2 * intensity);
  return direction * MAX_EDGE_PAN_SPEED * eased * Math.min(dt, MAX_STEP_DT);
}
