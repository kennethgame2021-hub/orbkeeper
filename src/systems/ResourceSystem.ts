import { clamp } from '../core/math';
import { BUILDING_DEFS, levelValue } from '../entities/buildings';
import type { Resources } from './GameState';

export const BASE_MANA_REGEN = 0.35;
export const SUN_MANA_REGEN = 0.1;

export interface ResourceTickInfo {
  worshipers: number;
  sunEffects: number;
  altarLevel: number;
}

export class ResourceSystem {
  constructor(private readonly resources: Resources) {}

  update(dt: number, info: ResourceTickInfo): void {
    const worshipBonus =
      info.worshipers *
      levelValue(BUILDING_DEFS.altar.manaPerWorshipper, info.altarLevel, 0.06);
    const regen = BASE_MANA_REGEN + info.sunEffects * SUN_MANA_REGEN + worshipBonus;
    this.resources.mana = clamp(this.resources.mana + regen * dt, 0, this.resources.manaMax);
  }

  addMana(amount: number): void {
    this.resources.mana = clamp(this.resources.mana + amount, 0, this.resources.manaMax);
  }

  spendMana(amount: number): boolean {
    if (this.resources.mana + 1e-6 < amount) {
      return false;
    }
    this.resources.mana = Math.max(0, this.resources.mana - amount);
    return true;
  }

  addFaith(amount: number): void {
    if (amount <= 0) {
      return;
    }
    this.resources.faith += amount;
    this.resources.totalFaithEarned += amount;
  }

  spendFaith(amount: number): boolean {
    if (this.resources.faith + 1e-6 < amount) {
      return false;
    }
    this.resources.faith = Math.max(0, this.resources.faith - amount);
    return true;
  }

  setManaMax(value: number): void {
    this.resources.manaMax = value;
    this.resources.mana = Math.min(this.resources.mana, value);
  }

  fillMana(): void {
    this.resources.mana = this.resources.manaMax;
  }
}
