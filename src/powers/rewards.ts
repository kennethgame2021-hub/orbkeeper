export interface SunReward {
  id: number;
  angle: number;
  altitude: number;
  age: number;
  ttl: number;
  wobble: number;
  faith: number;
  mana: number;
}

export const SUN_REWARD_FAITH = 1;
export const SUN_REWARD_MANA = 2;
export const SUN_REWARD_TTL = 18;
export const SUN_REWARD_BASK_TIME = 1.1;
export const SUN_REWARD_COOLDOWN = 30;
export const SUN_REWARD_MAX_ACTIVE = 12;
