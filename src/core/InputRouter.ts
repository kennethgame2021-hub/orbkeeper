import type { PlanetViewController } from './PlanetViewController';

export interface SurfacePointer {
  pointerId: number;
  clientX: number;
  clientY: number;
  pointerType: string;
  timeStamp: number;
}

export interface SurfaceToolHandler {
  onStart(pointer: SurfacePointer): void;
  onMove(pointer: SurfacePointer): void;
  onEnd(pointer: SurfacePointer): void;
  onCancel(): void;
}

export interface InputCallbacks {
  onHover(clientX: number, clientY: number, pointerType: string): void;
  onHoverEnd(): void;
  onTap(clientX: number, clientY: number, pointerType: string): void;
  onGrabStart?(clientX: number, clientY: number, pointerType: string): boolean;
  onGrabMove?(clientX: number, clientY: number): void;
  onGrabEnd?(clientX: number, clientY: number, cancelled: boolean): void;
}

type Gesture = 'idle' | 'pending' | 'pan' | 'pinch' | 'tool' | 'grab' | 'absorb';

interface PointerTrack {
  id: number;
  pointerType: string;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  lastTime: number;
  startTime: number;
}

export class InputRouter {
  private readonly pointers = new Map<number, PointerTrack>();
  private gesture: Gesture = 'idle';
  private navPointerId: number | null = null;
  private toolPointerId: number | null = null;
  private grabPointerId: number | null = null;
  private pinchIds: number[] = [];
  private lastPanMoveAt = 0;
  private toolHandler: SurfaceToolHandler | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly view: PlanetViewController,
    private readonly callbacks: InputCallbacks,
  ) {
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('pointercancel', this.handlePointerCancel);
    canvas.addEventListener('pointerleave', this.handlePointerLeave);
    canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('blur', this.handleWindowBlur);
  }

  setToolHandler(handler: SurfaceToolHandler | null): void {
    if (this.toolHandler === handler) {
      return;
    }
    this.cancelAll();
    this.toolHandler = handler;
  }

  dispose(): void {
    this.cancelAll();
    this.toolHandler = null;
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerCancel);
    this.canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('blur', this.handleWindowBlur);
  }

  private handlePointerDown = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    if (this.pointers.has(event.pointerId)) {
      return;
    }
    event.preventDefault();

    const now = performance.now();
    const track: PointerTrack = {
      id: event.pointerId,
      pointerType: event.pointerType || 'mouse',
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      lastTime: now,
      startTime: now,
    };
    this.pointers.set(event.pointerId, track);
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic events may not support pointer capture.
    }

    if (this.gesture === 'tool') {
      if (this.toolPointerId !== null && this.toolHandler) {
        this.toolHandler.onCancel();
      }
      this.toolPointerId = null;
      this.beginPinchFromPointers();
      return;
    }

    if (this.gesture === 'idle') {
      if (this.toolHandler) {
        this.gesture = 'tool';
        this.toolPointerId = event.pointerId;
        this.callbacks.onHoverEnd();
        this.toolHandler.onStart(this.makeSurfacePointer(track, event));
      } else if (this.pointers.size === 1) {
        if (
          this.callbacks.onGrabStart &&
          this.callbacks.onGrabStart(event.clientX, event.clientY, track.pointerType)
        ) {
          this.gesture = 'grab';
          this.grabPointerId = event.pointerId;
          this.callbacks.onHoverEnd();
          this.canvas.classList.add('is-dragging');
          return;
        }
        this.gesture = 'pending';
        this.navPointerId = event.pointerId;
        if (track.pointerType !== 'touch') {
          this.callbacks.onHover(event.clientX, event.clientY, track.pointerType);
        }
      } else {
        this.beginPinchFromPointers();
      }
      return;
    }

    if (this.gesture === 'pending' || this.gesture === 'pan' || this.gesture === 'grab') {
      if (this.gesture === 'grab') {
        this.cancelGrab();
      }
      if (this.navPointerId !== null) {
        this.view.endPan(false);
      }
      this.navPointerId = null;
      this.canvas.classList.remove('is-dragging');
      this.beginPinchFromPointers();
      return;
    }

    if (this.gesture === 'pinch' || this.gesture === 'absorb') {
      if (this.pointers.size >= 2) {
        this.beginPinchFromPointers();
      }
    }
  };

  private handlePointerMove = (event: PointerEvent): void => {
    const track = this.pointers.get(event.pointerId);
    if (!track) {
      if (event.pointerType !== 'touch' && this.gesture === 'idle') {
        this.callbacks.onHover(event.clientX, event.clientY, event.pointerType || 'mouse');
      }
      return;
    }

    const now = performance.now();
    const dx = event.clientX - track.lastX;
    const dy = event.clientY - track.lastY;
    const dt = Math.min(0.05, Math.max(0.008, (now - track.lastTime) / 1000));
    track.lastX = event.clientX;
    track.lastY = event.clientY;
    track.lastTime = now;

    if (this.gesture === 'pending' && track.id === this.navPointerId) {
      const totalDx = event.clientX - track.startX;
      const totalDy = event.clientY - track.startY;
      const threshold = track.pointerType === 'touch' ? 9 : 4;
      if (Math.hypot(totalDx, totalDy) > threshold) {
        this.gesture = 'pan';
        this.canvas.classList.add('is-dragging');
        this.callbacks.onHoverEnd();
        this.view.beginPan();
        this.lastPanMoveAt = now;
        const elapsed = Math.max(0.016, (now - track.startTime) / 1000);
        this.view.panByPixels(totalDx, elapsed);
      }
      return;
    }

    if (this.gesture === 'pan' && track.id === this.navPointerId) {
      event.preventDefault();
      if (dx !== 0 || dy !== 0) {
        this.view.panByPixels(dx, dt);
        this.lastPanMoveAt = now;
      }
      return;
    }

    if (this.gesture === 'grab' && track.id === this.grabPointerId) {
      event.preventDefault();
      this.callbacks.onGrabMove?.(event.clientX, event.clientY);
      return;
    }

    if (this.gesture === 'tool' && track.id === this.toolPointerId && this.toolHandler) {
      event.preventDefault();
      this.toolHandler.onMove(this.makeSurfacePointer(track, event));
      return;
    }

    if (this.gesture === 'pinch' && this.pinchIds.includes(track.id)) {
      event.preventDefault();
      this.updatePinchFromPointers();
    }
  };

  private handlePointerUp = (event: PointerEvent): void => {
    const track = this.pointers.get(event.pointerId);
    if (!track) {
      return;
    }
    event.preventDefault();

    const now = performance.now();
    this.pointers.delete(event.pointerId);
    this.releaseCapture(event.pointerId);

    if (this.gesture === 'tool' && track.id === this.toolPointerId) {
      const handler = this.toolHandler;
      this.toolPointerId = null;
      this.gesture = this.pointers.size === 0 ? 'idle' : 'absorb';
      handler?.onEnd(this.makeSurfacePointer(track, event));
      return;
    }

    if (this.gesture === 'grab' && track.id === this.grabPointerId) {
      this.grabPointerId = null;
      this.gesture = this.pointers.size === 0 ? 'idle' : 'absorb';
      this.canvas.classList.remove('is-dragging');
      this.callbacks.onGrabEnd?.(event.clientX, event.clientY, false);
      return;
    }

    if (this.gesture === 'pending' && track.id === this.navPointerId) {
      this.navPointerId = null;
      this.gesture = this.pointers.size === 0 ? 'idle' : 'absorb';
      const distance = Math.hypot(event.clientX - track.startX, event.clientY - track.startY);
      const duration = now - track.startTime;
      const maxDistance = track.pointerType === 'touch' ? 10 : 5;
      if (distance <= maxDistance && duration <= 650) {
        this.callbacks.onTap(event.clientX, event.clientY, track.pointerType);
      }
      return;
    }

    if (this.gesture === 'pan' && track.id === this.navPointerId) {
      const keepInertia = now - this.lastPanMoveAt < 90;
      this.navPointerId = null;
      this.view.endPan(keepInertia);
      this.canvas.classList.remove('is-dragging');
      this.gesture = this.pointers.size === 0 ? 'idle' : 'absorb';
      return;
    }

    if (this.gesture === 'pinch' && this.pinchIds.includes(track.id)) {
      if (this.pointers.size >= 2) {
        this.beginPinchFromPointers();
      } else {
        this.view.endPinch();
        this.pinchIds = [];
        this.gesture = this.pointers.size === 1 ? 'absorb' : 'idle';
      }
      return;
    }

    if (this.pointers.size === 0) {
      this.gesture = 'idle';
      this.pinchIds = [];
      this.navPointerId = null;
      this.toolPointerId = null;
    }
  };

  private handlePointerCancel = (): void => {
    this.cancelAll();
    this.callbacks.onHoverEnd();
  };

  private handlePointerLeave = (): void => {
    if (this.pointers.size === 0 && this.gesture === 'idle') {
      this.callbacks.onHoverEnd();
    }
  };

  private handleWindowBlur = (): void => {
    this.cancelAll();
    this.callbacks.onHoverEnd();
  };

  private handleWheel = (event: WheelEvent): void => {
    event.preventDefault();
    let delta = event.deltaY;
    if (event.deltaMode === 1) {
      delta *= 16;
    } else if (event.deltaMode === 2) {
      delta *= 400;
    }
    delta = Math.max(-280, Math.min(280, delta));
    this.view.zoomBy(Math.exp(-delta * 0.0011));
  };

  private handleContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  private beginPinchFromPointers(): void {
    const tracks = Array.from(this.pointers.values());
    if (tracks.length < 2) {
      this.gesture = tracks.length === 1 ? 'absorb' : 'idle';
      this.pinchIds = [];
      this.navPointerId = null;
      this.toolPointerId = null;
      return;
    }

    const [first, second] = tracks as [PointerTrack, PointerTrack];
    this.gesture = 'pinch';
    this.pinchIds = [first.id, second.id];
    this.navPointerId = null;
    this.toolPointerId = null;
    this.canvas.classList.remove('is-dragging');
    this.callbacks.onHoverEnd();
    this.view.beginPinch(this.pointerDistance(first, second));
  }

  private updatePinchFromPointers(): void {
    const [firstId, secondId] = this.pinchIds;
    const first = firstId === undefined ? undefined : this.pointers.get(firstId);
    const second = secondId === undefined ? undefined : this.pointers.get(secondId);
    if (!first || !second) {
      return;
    }
    this.view.updatePinch(this.pointerDistance(first, second));
  }

  private pointerDistance(a: PointerTrack, b: PointerTrack): number {
    return Math.hypot(a.lastX - b.lastX, a.lastY - b.lastY);
  }

  private cancelGrab(): void {
    if (this.gesture !== 'grab' || this.grabPointerId === null) {
      return;
    }
    const track = this.pointers.get(this.grabPointerId);
    this.grabPointerId = null;
    this.canvas.classList.remove('is-dragging');
    this.callbacks.onGrabEnd?.(track?.lastX ?? 0, track?.lastY ?? 0, true);
  }

  private cancelAll(): void {
    if (this.gesture === 'grab') {
      this.cancelGrab();
    }
    if (this.gesture === 'tool' && this.toolHandler) {
      this.toolHandler.onCancel();
    }
    if (this.gesture === 'pan' || this.gesture === 'pending') {
      this.view.endPan(false);
    }
    if (this.gesture === 'pinch') {
      this.view.endPinch();
    }
    for (const pointerId of this.pointers.keys()) {
      this.releaseCapture(pointerId);
    }
    this.pointers.clear();
    this.pinchIds = [];
    this.navPointerId = null;
    this.toolPointerId = null;
    this.grabPointerId = null;
    this.gesture = 'idle';
    this.canvas.classList.remove('is-dragging');
  }

  private releaseCapture(pointerId: number): void {
    try {
      if (this.canvas.hasPointerCapture(pointerId)) {
        this.canvas.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore already-released capture handles.
    }
  }

  private makeSurfacePointer(track: PointerTrack, event: PointerEvent): SurfacePointer {
    return {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      pointerType: track.pointerType,
      timeStamp: performance.now(),
    };
  }
}
