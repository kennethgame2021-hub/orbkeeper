import { TAU, clamp, damp } from './math';
import {
  PLANET_RADIUS,
  shortestAngleDelta,
  tileCenterAngle,
  wrapAngle,
  wrapPositive,
} from '../world/arc';
import type { SimViewport } from '../systems/SimContext';

const INITIAL_ANGLE = tileCenterAngle(0);
const MIN_ZOOM_FACTOR = 0.62;
const MAX_ZOOM_FACTOR = 1.55;
const ANGLE_SMOOTHING = 12;
const ZOOM_SMOOTHING = 9;
const INERTIA_FRICTION = 6.2;
const INERTIA_SCALE = 0.5;
const MAX_INERTIA_SPEED = 2.2;

export class PlanetViewController implements SimViewport {
  width = 1;
  height = 1;
  fitZoom = 0.9;
  anchorY = 0;

  private targetAngle = INITIAL_ANGLE;
  private angleValue = INITIAL_ANGLE;
  private angleVelocity = 0;
  private targetZoomFactor = 1;
  private zoomFactorValue = 1;
  private panning = false;
  private pinching = false;
  private pinchStartSpan = 1;
  private pinchStartZoom = 1;
  private shake = 0;
  private shakePhase = 0;
  private shakeXValue = 0;
  private shakeYValue = 0;

  resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) {
      return;
    }
    this.width = width;
    this.height = height;
    const aspect = width / height;
    this.fitZoom = clamp(width / 1400, 0.5, 1.0);
    if (aspect < 0.8) {
      this.anchorY = height * 0.5;
    } else if (aspect > 2 && height < 560) {
      this.anchorY = height * 0.62;
    } else {
      this.anchorY = height * 0.58;
    }
  }

  get angle(): number {
    return this.angleValue;
  }

  get zoom(): number {
    return this.fitZoom * this.zoomFactorValue;
  }

  get zoomFactor(): number {
    return this.zoomFactorValue;
  }

  get shakeX(): number {
    return this.shakeXValue;
  }

  get shakeY(): number {
    return this.shakeYValue;
  }

  update(dt: number): void {
    const safeDt = clamp(dt, 0, 0.05);

    if (!this.panning && !this.pinching && Math.abs(this.angleVelocity) > 0.0004) {
      this.targetAngle += this.angleVelocity * safeDt;
      const decay = Math.exp(-INERTIA_FRICTION * safeDt);
      this.angleVelocity *= decay;
      if (Math.abs(this.angleVelocity) < 0.0004) {
        this.angleVelocity = 0;
      }
    }

    const delta = shortestAngleDelta(this.angleValue, this.targetAngle);
    this.angleValue = wrapPositive(this.angleValue + delta * (1 - Math.exp(-ANGLE_SMOOTHING * safeDt)));
    if (Math.abs(this.targetAngle - this.angleValue) > TAU * 2) {
      this.targetAngle = this.angleValue + shortestAngleDelta(this.angleValue, this.targetAngle);
    }

    this.zoomFactorValue = damp(this.zoomFactorValue, this.targetZoomFactor, ZOOM_SMOOTHING, safeDt);

    if (this.shake > 0.05) {
      this.shakePhase += safeDt * 46;
      this.shakeXValue = Math.sin(this.shakePhase * 1.7) * this.shake;
      this.shakeYValue = Math.cos(this.shakePhase * 2.3) * this.shake * 0.7;
      this.shake *= Math.exp(-9 * safeDt);
    } else {
      this.shake = 0;
      this.shakeXValue = 0;
      this.shakeYValue = 0;
    }
  }

  beginPan(): void {
    this.panning = true;
    this.pinching = false;
    this.angleVelocity = 0;
  }

  panByPixels(dx: number, dt: number): void {
    const radians = -dx / (PLANET_RADIUS * this.zoom);
    this.targetAngle += radians;
    const safeDt = Math.max(dt, 0.008);
    const velocity =
      clamp(radians / safeDt, -MAX_INERTIA_SPEED, MAX_INERTIA_SPEED) * INERTIA_SCALE;
    this.angleVelocity += (velocity - this.angleVelocity) * 0.45;
  }

  endPan(keepInertia: boolean): void {
    this.panning = false;
    if (!keepInertia) {
      this.angleVelocity = 0;
    }
  }

  rotateBy(radians: number): void {
    if (Number.isFinite(radians)) {
      this.targetAngle += radians;
    }
    this.angleVelocity = 0;
  }

  beginPinch(spanPx: number): void {
    this.pinching = true;
    this.panning = false;
    this.angleVelocity = 0;
    this.pinchStartSpan = Math.max(spanPx, 24);
    this.pinchStartZoom = this.targetZoomFactor;
  }

  updatePinch(spanPx: number): void {
    if (!this.pinching) {
      return;
    }
    const ratio = spanPx / this.pinchStartSpan;
    this.targetZoomFactor = clamp(
      this.pinchStartZoom * ratio,
      MIN_ZOOM_FACTOR,
      MAX_ZOOM_FACTOR,
    );
  }

  endPinch(): void {
    this.pinching = false;
  }

  zoomBy(factor: number): void {
    this.targetZoomFactor = clamp(
      this.targetZoomFactor * factor,
      MIN_ZOOM_FACTOR,
      MAX_ZOOM_FACTOR,
    );
  }

  resetView(): void {
    this.targetAngle = this.angleValue + shortestAngleDelta(this.angleValue, INITIAL_ANGLE);
    this.targetZoomFactor = 1;
    this.angleVelocity = 0;
    this.panning = false;
    this.pinching = false;
  }

  focusAngle(angle: number, minZoomFactor = 1): void {
    const target = wrapPositive(angle);
    this.targetAngle = this.angleValue + shortestAngleDelta(this.angleValue, target);
    this.targetZoomFactor = clamp(
      Math.max(this.targetZoomFactor, minZoomFactor),
      MIN_ZOOM_FACTOR,
      MAX_ZOOM_FACTOR,
    );
    this.angleVelocity = 0;
    this.panning = false;
    this.pinching = false;
  }

  setPose(angle: number, zoomFactor: number): void {
    const nextAngle = wrapPositive(angle);
    this.angleValue = nextAngle;
    this.targetAngle = nextAngle;
    this.zoomFactorValue = clamp(zoomFactor, MIN_ZOOM_FACTOR, MAX_ZOOM_FACTOR);
    this.targetZoomFactor = this.zoomFactorValue;
    this.angleVelocity = 0;
  }

  addShake(strength: number): void {
    this.shake = Math.max(this.shake, strength);
  }

  surfacePoint(theta: number, altitude = 0): { x: number; y: number } {
    const alpha = wrapAngle(theta - this.angleValue);
    const radius = (PLANET_RADIUS + altitude) * this.zoom;
    return {
      x: this.width / 2 + radius * Math.sin(alpha),
      y: this.anchorY + PLANET_RADIUS * this.zoom - radius * Math.cos(alpha),
    };
  }

  localTransform(theta: number, altitude = 0): { x: number; y: number; rotation: number } {
    const alpha = wrapAngle(theta - this.angleValue);
    const radius = (PLANET_RADIUS + altitude) * this.zoom;
    return {
      x: this.width / 2 + radius * Math.sin(alpha),
      y: this.anchorY + PLANET_RADIUS * this.zoom - radius * Math.cos(alpha),
      rotation: alpha,
    };
  }

  screenToAngle(screenX: number): number {
    const dx = screenX - this.width / 2;
    const ratio = clamp(dx / (PLANET_RADIUS * this.zoom), -0.985, 0.985);
    return wrapPositive(this.angleValue + Math.asin(ratio));
  }
}
