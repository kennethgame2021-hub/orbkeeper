import {
  TILE_COUNT,
  pickPathDirection,
  tileCenterAngle,
  tileIndexAtAngle,
  wrapPositive,
} from '../world/arc';
import {
  OUTFIT_COLORS,
  SKIN_TONES,
  clampLookValue,
  defaultFollowerLook,
} from './appearance';
import type { FollowerLook } from './appearance';

export { OUTFIT_COLORS, SKIN_TONES };

export enum FollowerState {
  Idle = 'idle',
  Wander = 'wander',
  Work = 'work',
  Worship = 'worship',
  Flee = 'flee',
  Cheer = 'cheer',
  Rest = 'rest',
  Cozy = 'cozy',
  Play = 'play',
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
  worshipId: number | null;
  energy: number;
  wish: WishType | null;
  wishCooldown: number;
  blessedTimer: number;
  sunJoy: number;
  held: boolean;
  heldLift: number;
  outfit: number;
  outfitStyle: number;
  hair: number;
  hairStyle: number;
  skin: number;
  body: number;
  face: number;
  accessory: number;
  sunRewardCooldown: number;
  speed: number;
  seed: number;
  spawnAnim: number;
}

export const BASE_FOLLOWER_SPEED = 0.0633;
export const FOLLOWER_SPEED_VARIATION = 0.001;
export const WISH_REWARD = 2;
export const WISH_COOLDOWN_MIN = 90;
export const WISH_COOLDOWN_MAX = 140;
export const FIRST_WISH_COOLDOWN_MIN = 40;
export const FIRST_WISH_COOLDOWN_MAX = 70;

export function firstWishCooldown(random: () => number = Math.random): number {
  return FIRST_WISH_COOLDOWN_MIN + random() * (FIRST_WISH_COOLDOWN_MAX - FIRST_WISH_COOLDOWN_MIN);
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
  '布丁',
  '麻糬',
  '湯圓',
  '芋圓',
  '珍珠',
  '粉圓',
  '紅豆',
  '抹茶',
  '芝麻',
  '花生',
  '奶昔',
  '豆漿',
  '饅頭',
  '包子',
  '年糕',
  '橘子',
];

export const STATE_LABELS: Record<FollowerState, string> = {
  [FollowerState.Idle]: '發呆',
  [FollowerState.Wander]: '散步',
  [FollowerState.Work]: '工作',
  [FollowerState.Worship]: '崇拜',
  [FollowerState.Flee]: '逃跑',
  [FollowerState.Cheer]: '歡呼',
  [FollowerState.Rest]: '休息',
  [FollowerState.Cozy]: '圍爐',
  [FollowerState.Play]: '玩耍',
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
  look?: Partial<FollowerLook>;
}

export function createFollower(id: number, angle: number, options: FollowerSpawnOptions = {}): Follower {
  const fallbackName = FOLLOWER_NAMES[id % FOLLOWER_NAMES.length];
  const look = defaultFollowerLook(id);
  for (const field of Object.keys(look) as Array<keyof FollowerLook>) {
    const value = options.look?.[field];
    if (typeof value === 'number' && Number.isFinite(value)) {
      look[field] = clampLookValue(field, value);
    }
  }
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
    worshipId: null,
    energy: options.energy ?? 100,
    wish: options.wish ?? null,
    wishCooldown: options.wishCooldown ?? 0,
    blessedTimer: 0,
    sunJoy: 0,
    held: false,
    heldLift: 0,
    outfit: look.outfit,
    outfitStyle: look.outfitStyle,
    hair: look.hair,
    hairStyle: look.hairStyle,
    skin: look.skin,
    body: look.body,
    face: look.face,
    accessory: look.accessory,
    sunRewardCooldown: 0,
    speed: BASE_FOLLOWER_SPEED + ((id * 13) % 7) * FOLLOWER_SPEED_VARIATION,
    seed: ((id * 97) % 1000) / 1000,
    spawnAnim: 0,
  };
}

export function isFollowerBasking(follower: Follower): boolean {
  return (
    !follower.held &&
    follower.sunJoy > 0.05 &&
    follower.arrived &&
    (follower.state === FollowerState.Cheer || follower.state === FollowerState.Idle)
  );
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
