import type { BuildingType } from '../entities/buildings';
import type { SoundName } from '../audio/sounds';
import type { BuildingSystem } from '../entities/BuildingSystem';
import type { FollowerSystem } from '../entities/FollowerSystem';
import type { ParticleSystem } from '../powers/ParticleSystem';
import type { PowerSystem } from '../powers/PowerSystem';
import type { GameState } from './GameState';
import type { ResourceSystem } from './ResourceSystem';
import type { World } from '../world/World';

export interface SimViewport {
  readonly width: number;
  readonly height: number;
  readonly zoom: number;
  surfacePoint(theta: number, altitude?: number): { x: number; y: number };
  localTransform(theta: number, altitude?: number): { x: number; y: number; rotation: number };
}

export type SimEvent =
  | { type: 'sound'; name: SoundName; variant?: number }
  | { type: 'toast'; message: string; tone?: 'info' | 'good' | 'warn' }
  | { type: 'shake'; strength: number }
  | { type: 'unlock'; building: BuildingType }
  | { type: 'building-changed' };

export interface SimulationContext {
  readonly state: GameState;
  readonly world: World;
  readonly resources: ResourceSystem;
  readonly particles: ParticleSystem;
  readonly buildings: BuildingSystem;
  readonly followers: FollowerSystem;
  readonly powers: PowerSystem;
  readonly view: SimViewport;
  random(): number;
  emit(event: SimEvent): void;
  addFaith(amount: number, source: string): void;
  addFloatingText(text: string, angle: number, altitude: number, color?: string, size?: number): void;
  surfaceScreenPoint(angle: number, altitude?: number): { x: number; y: number };
}

export type InfoSource =
  | { kind: 'tile'; tileIndex: number; mode: 'hover' | 'selected' }
  | { kind: 'building'; buildingId: number; mode: 'hover' | 'selected' }
  | { kind: 'follower'; followerId: number; mode: 'hover' | 'selected' };
