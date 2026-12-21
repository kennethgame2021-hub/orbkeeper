import type { BuildingType } from '../entities/buildings';
import type { PowerType } from '../powers/powers';
import type { TerrainAction } from '../world/terrain';

export type Tool =
  | { kind: 'move' }
  | { kind: 'power'; power: PowerType }
  | { kind: 'build'; building: BuildingType }
  | { kind: 'terrain'; action: TerrainAction };

export type Selection =
  | { kind: 'tile'; tileIndex: number }
  | { kind: 'building'; buildingId: number }
  | { kind: 'follower'; followerId: number }
  | null;

export interface ToolPreview {
  kind: 'power' | 'build' | 'terrain';
  angle: number;
  tileIndex: number;
  powerType?: PowerType;
  buildingType?: BuildingType;
  terrainAction?: TerrainAction;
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

export function isTerrainTool(tool: Tool): tool is { kind: 'terrain'; action: TerrainAction } {
  return tool.kind === 'terrain';
}
