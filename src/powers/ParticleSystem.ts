import { TAU } from '../core/math';

export type ParticleKind = 'dot' | 'spark' | 'drop' | 'smoke' | 'star' | 'heart' | 'confetti';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: ParticleKind;
  gravity: number;
  drag: number;
  rotation: number;
  spin: number;
}

export interface FloatingText {
  text: string;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  vy: number;
}

export interface RingPulse {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  width: number;
}

export interface BurstOptions {
  count?: number;
  colors?: string[];
  speed?: [number, number];
  size?: [number, number];
  life?: [number, number];
  gravity?: number;
  kind?: ParticleKind;
  angle?: number;
  spread?: number;
  drag?: number;
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export class ParticleSystem {
  readonly particles: Particle[] = [];
  readonly texts: FloatingText[] = [];
  readonly rings: RingPulse[] = [];

  emit(particle: Omit<Particle, 'maxLife' | 'rotation' | 'spin'> & { rotation?: number; spin?: number }): void {
    if (this.particles.length >= 760) {
      this.particles.splice(0, 24);
    }
    this.particles.push({
      ...particle,
      maxLife: particle.life,
      rotation: particle.rotation ?? 0,
      spin: particle.spin ?? 0,
    });
  }

  addText(text: string, x: number, y: number, color = '#fff7e0', size = 19): void {
    if (this.texts.length >= 40) {
      this.texts.shift();
    }
    this.texts.push({ text, x, y, life: 1.45, maxLife: 1.45, color, size, vy: -36 });
  }

  addRing(x: number, y: number, color: string, maxRadius: number, width = 4, life = 0.8): void {
    if (this.rings.length >= 28) {
      this.rings.shift();
    }
    this.rings.push({ x, y, radius: 0, maxRadius, life, maxLife: life, color, width });
  }

  burst(x: number, y: number, options: BurstOptions = {}): void {
    const count = options.count ?? 12;
    const colors = options.colors ?? ['#ffe08a', '#fff4cf', '#ffd27a'];
    const [minSpeed, maxSpeed] = options.speed ?? [40, 130];
    const [minSize, maxSize] = options.size ?? [3, 6];
    const [minLife, maxLife] = options.life ?? [0.45, 0.9];
    const baseAngle = options.angle ?? 0;
    const spread = options.spread ?? TAU;
    const gravity = options.gravity ?? 40;
    const drag = options.drag ?? 1.2;

    for (let index = 0; index < count; index += 1) {
      const angle = baseAngle + (Math.random() - 0.5) * spread;
      const speed = randomBetween(minSpeed, maxSpeed);
      this.emit({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: randomBetween(minLife, maxLife),
        size: randomBetween(minSize, maxSize),
        color: colors[Math.floor(Math.random() * colors.length)] ?? '#ffffff',
        kind: options.kind ?? 'spark',
        gravity,
        drag,
        rotation: Math.random() * TAU,
        spin: randomBetween(-4, 4),
      });
    }
  }

  update(dt: number): void {
    for (let index = this.particles.length - 1; index >= 0; index -= 1) {
      const particle = this.particles[index];
      particle.life -= dt;
      if (particle.life <= 0) {
        this.particles.splice(index, 1);
        continue;
      }
      particle.vy += particle.gravity * dt;
      const dragFactor = Math.exp(-particle.drag * dt);
      particle.vx *= dragFactor;
      particle.vy *= dragFactor;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.rotation += particle.spin * dt;
    }

    for (let index = this.rings.length - 1; index >= 0; index -= 1) {
      const ring = this.rings[index];
      ring.life -= dt;
      if (ring.life <= 0) {
        this.rings.splice(index, 1);
        continue;
      }
      const progress = 1 - ring.life / ring.maxLife;
      ring.radius = ring.maxRadius * (1 - (1 - progress) * (1 - progress));
    }

    for (let index = this.texts.length - 1; index >= 0; index -= 1) {
      const text = this.texts[index];
      text.life -= dt;
      if (text.life <= 0) {
        this.texts.splice(index, 1);
        continue;
      }
      text.y += text.vy * dt;
      text.vy *= Math.exp(-1.4 * dt);
    }
  }
}
