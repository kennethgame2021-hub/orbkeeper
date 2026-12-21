export type FrameCallback = (dt: number, elapsed: number) => void;

const MAX_DELTA = 0.05;
const FPS_SMOOTHING = 0.08;

export class GameLoop {
  private frameHandle = 0;
  private lastTime = 0;
  private running = false;
  private elapsed = 0;
  private fpsEstimate = 60;

  constructor(private readonly onFrame: FrameCallback) {}

  start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.lastTime = performance.now();
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.frameHandle = requestAnimationFrame(this.tick);
  }

  stop(): void {
    if (!this.running) {
      return;
    }
    this.running = false;
    cancelAnimationFrame(this.frameHandle);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  get fps(): number {
    return this.fpsEstimate;
  }

  get time(): number {
    return this.elapsed;
  }

  private handleVisibilityChange = (): void => {
    if (!document.hidden) {
      this.lastTime = performance.now();
    }
  };

  private tick = (now: number): void => {
    if (!this.running) {
      return;
    }
    const rawDelta = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDelta, 0), MAX_DELTA);
    this.elapsed += dt;
    if (rawDelta > 0.0005) {
      const instantFps = Math.min(240, 1 / rawDelta);
      this.fpsEstimate += (instantFps - this.fpsEstimate) * FPS_SMOOTHING;
    }
    this.onFrame(dt, this.elapsed);
    this.frameHandle = requestAnimationFrame(this.tick);
  };
}
