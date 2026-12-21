import type { BuildingType } from '../entities/buildings';
import type { PowerType } from '../powers/powers';

export type Tool =
  | { kind: 'move' }
  | { kind: 'power'; power: PowerType }
  | { kind: 'build'; building: BuildingType };

export type Selection =
  | { kind: 'tile'; tileIndex: number }
  | { kind: 'building'; buildingId: number }
  | { kind: 'follower'; followerId: number }
  | null;

export interface ToolPreview {
  kind: 'power' | 'build';
  angle: number;
  tileIndex: number;
  powerType?: PowerType;
  buildingType?: BuildingType;
  radiusTiles: number;
  valid: boolean;
  reason: string;
}

export function isBuildTool(tool: Tool): tool is { kind: 'build'; building: BuildingType } {
  return tool.kind === 'build';
}

export function isPowerTool(tool: Tool): tool is { kind: 'power'; power: PowerType } {
  return tool.kind === 'power';
}
