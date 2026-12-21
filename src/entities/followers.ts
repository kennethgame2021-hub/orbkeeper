import {
  TILE_COUNT,
  pickPathDirection,
  tileCenterAngle,
  tileIndexAtAngle,
  wrapPositive,
} from '../world/arc';

export enum FollowerState {
  Idle = 'idle',
  Wander = 'wander',
  Work = 'work',
  Worship = 'worship',
  Flee = 'flee',
  Cheer = 'cheer',
  Rest = 'rest',
}

export type WishType = 'rain' | 'sunlight' | 'bless';

export interface Follower {
  id: number;
  name: string;
  angle: number;
  facing: 1 | -1;
  state: FollowerState;
  stateTimer: number;
  stateTime: number;
  arrived: boolean;
  targetAngle: number | null;
  pathDir: 1 | -1 | 0;
  jobId: number | null;
  energy: number;
  wish: WishType | null;
  wishCooldown: number;
  blessedTimer: number;
  sunJoy: number;
  held: boolean;
  heldLift: number;
  outfit: number;
  skin: number;
  speed: number;
  seed: number;
  spawnAnim: number;
}

export const FOLLOWER_NAMES = [
  '露露',
  '阿栗',
  '米豆',
  '波波',
  '果果',
  '小滿',
  '芙芙',
  '奇奇',
  '星醬',
  '栗子',
  '糰子',
  '芽芽',
  '可可',
  '跳跳',
  '綿綿',
  '柚柚',
];

export const OUTFIT_COLORS = [
  '#e8785a',
  '#2f9d94',
  '#7a6bd6',
  '#e3a53a',
  '#d95f8a',
  '#4f8fd9',
  '#7bb05a',
  '#c96a3a',
];

export const SKIN_TONES = ['#ffe0c2', '#f7c9a3', '#e8b48c', '#d69b78'];

export const STATE_LABELS: Record<FollowerState, string> = {
  [FollowerState.Idle]: '發呆',
  [FollowerState.Wander]: '散步',
  [FollowerState.Work]: '工作',
  [FollowerState.Worship]: '崇拜',
  [FollowerState.Flee]: '逃跑',
  [FollowerState.Cheer]: '歡呼',
  [FollowerState.Rest]: '休息',
};

export const WISH_LABELS: Record<WishType, string> = {
  rain: '想要降雨',
  sunlight: '想要日照',
  bless: '想要祝福',
};

export const WISH_COLORS: Record<WishType, string> = {
  rain: '#3f95db',
  sunlight: '#f0a62e',
  bless: '#ee7c61',
};

export interface FollowerSpawnOptions {
  name?: string;
  wish?: WishType | null;
  wishCooldown?: number;
  stateTimer?: number;
  jobId?: number | null;
  energy?: number;
}

export function createFollower(id: number, angle: number, options: FollowerSpawnOptions = {}): Follower {
  const fallbackName = FOLLOWER_NAMES[id % FOLLOWER_NAMES.length];
  return {
    id,
    name: options.name ?? fallbackName,
    angle: wrapPositive(angle),
    facing: 1,
    state: FollowerState.Idle,
    stateTimer: options.stateTimer ?? 0.8 + ((id * 37) % 10) * 0.12,
    stateTime: 0,
    arrived: true,
    targetAngle: null,
    pathDir: 0,
    jobId: options.jobId ?? null,
    energy: options.energy ?? 100,
    wish: options.wish ?? null,
    wishCooldown: options.wishCooldown ?? 0,
    blessedTimer: 0,
    sunJoy: 0,
    held: false,
    heldLift: 0,
    outfit: id % OUTFIT_COLORS.length,
    skin: (id * 3) % SKIN_TONES.length,
    speed: 0.095 + ((id * 13) % 7) * 0.0015,
    seed: ((id * 97) % 1000) / 1000,
    spawnAnim: 0,
  };
}

export function nearestWalkableAngle(
  angle: number,
  maxTiles: number,
  isWalkable: (index: number) => boolean,
): number | null {
  const base = tileIndexAtAngle(angle);
  for (let offset = 0; offset <= maxTiles; offset += 1) {
    const shifts = offset === 0 ? [0] : [offset, -offset];
    for (const shift of shifts) {
      const index = (base + shift + TILE_COUNT) % TILE_COUNT;
      if (isWalkable(index)) {
        return tileCenterAngle(index);
      }
    }
  }
  return null;
}

export function walkDirection(
  fromAngle: number,
  toAngle: number,
  isBlocked: (index: number) => boolean,
): 1 | -1 | 0 {
  return pickPathDirection(fromAngle, toAngle, isBlocked);
}
