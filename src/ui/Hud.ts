import type { Tool } from '../core/tools';
import { BUILDABLE_TYPES, BUILDING_DEFS } from '../entities/buildings';
import type { BuildingType } from '../entities/buildings';
import {
  LOOK_GROUPS,
  LOOK_TABS,
  getFollowerLook,
  groupChoicesBySection,
  isLookField,
  randomLook,
  randomLookFor,
} from '../entities/appearance';
import type {
  FollowerLook,
  FollowerLookPatch,
  LookGroup,
  LookPreset,
  LookTab,
} from '../entities/appearance';
import { FollowerState, createFollower } from '../entities/followers';
import type { Follower } from '../entities/followers';
import { POWER_DEFS, POWER_TYPES } from '../powers/powers';
import type { PowerType } from '../powers/powers';
import { drawFollowerBody } from '../render/followerArt';
import { TERRAIN_ACTIONS, TERRAIN_ACTION_DEFS } from '../world/terrain';
import type { TerrainAction } from '../world/terrain';
import { ICONS } from './icons';

export interface HudResources {
  mana: number;
  manaMax: number;
  faith: number;
  population: number;
  populationCap: number;
}

export interface TrayCardState {
  type: BuildingType;
  unlocked: boolean;
  reason: string;
  cost: number;
  affordable: boolean;
}

export interface InfoView {
  kind: 'tile' | 'building' | 'follower';
  eyebrow: string;
  mode: 'hover' | 'selected';
  title: string;
  subtitle: string;
  description: string;
  swatch: string;
  stats: Array<[string, string]>;
  upgrade?: {
    buildingId: number;
    label: string;
    canAfford: boolean;
    maxed: boolean;
    blocked?: boolean;
  };
  remove?: {
    buildingId: number;
    label: string;
  };
  rename?: {
    followerId: number;
    name: string;
  };
  look?: {
    followerId: number;
    name: string;
    look: FollowerLook;
  };
}

export interface DebugStats {
  fps: number;
  followers: number;
  buildings: number;
  effects: number;
  particles: number;
}

export interface MenuInfo {
  lastSavedAt: number | null;
}

export interface HudActions {
  onSelectTool(tool: Tool): void;
  onToggleBuildTray(): void;
  onZoomIn(): void;
  onZoomOut(): void;
  onResetView(): void;
  onToggleMute(): void;
  onOpenMenu(): void;
  onCloseMenu(): void;
  onMenuExport(): void;
  onMenuImportFile(file: File): void;
  onMenuReset(): void;
  onMenuToggleDebug(): void;
  onUpgradeBuilding(buildingId: number): void;
  onRemoveBuilding(buildingId: number): void;
  onRenameFollower(followerId: number, name: string): void;
  onCustomizeFollower(followerId: number, patch: FollowerLookPatch): void;
  onDebugFillMana(): void;
  onDebugAddFaith(): void;
  onDebugSpawnFollower(): void;
  onDebugClose(): void;
}

const TRAY_COPY: Record<BuildingType, string> = {
  altar: '信仰的中心',
  farm: '信徒耕種，成熟後收成信仰',
  orchard: '果樹慢熟，收成更豐厚',
  house: '人口上限 +2 並吸引新信徒',
  watchtower: '安撫信徒，提升附近收成',
  campfire: '信徒圍爐放鬆、願望冷卻加快',
  fountain: '範圍補體力、休息加成、雨天加倍',
  totem: '額外崇拜位，小量信仰與回魔',
  dock: '需緊鄰水域，漁夫釣魚收成信仰',
  playground: '信徒玩耍放鬆，回體力並加速願望',
  crystal: '持續散發魔力，加快魔力回復',
  windmill: '自動轉動，定時產出信仰',
};

function isPowerType(value: string | undefined): value is PowerType {
  return value !== undefined && (POWER_TYPES as string[]).includes(value);
}

function isBuildingType(value: string | undefined): value is BuildingType {
  return value !== undefined && (BUILDABLE_TYPES as string[]).includes(value);
}

function isTerrainAction(value: string | undefined): value is TerrainAction {
  return value !== undefined && (TERRAIN_ACTIONS as string[]).includes(value);
}

function isLookTab(value: string | undefined): value is LookTab {
  return value !== undefined && LOOK_TABS.some((tab) => tab.id === value);
}

function renderLookGroup(group: LookGroup): string {
  const sections =
    group.kind === 'text' ? groupChoicesBySection(group.choices) : [{ label: '', choices: group.choices }];
  const content = sections
    .map((section) => {
      const options = section.choices
        .map((choice) => {
          if (group.kind === 'color') {
            return `<button type="button" class="look-swatch-btn" data-look-field="${group.field}" data-look-value="${choice.value}" title="${choice.label}" aria-label="${group.label}：${choice.label}" aria-pressed="false"><span class="look-swatch" style="--swatch:${choice.color ?? '#cccccc'}"></span><span class="look-swatch-name">${choice.label}</span></button>`;
          }
          return `<button type="button" class="look-chip" data-look-field="${group.field}" data-look-value="${choice.value}" aria-pressed="false">${choice.label}</button>`;
        })
        .join('');
      const heading = section.label
        ? `<span class="look-section-label">${section.label}</span>`
        : '';
      const optionsClass =
        group.kind === 'color' ? 'look-options look-options--swatches' : 'look-options';
      return `${heading}<div class="${optionsClass}">${options}</div>`;
    })
    .join('');
  return `<div class="look-group">
    <span class="look-label">${group.label}</span>
    ${content}
  </div>`;
}

export class Hud {
  private readonly element: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly tray: HTMLElement;
  private readonly infoCard: HTMLElement;
  private readonly modal: HTMLElement;
  private readonly debugPanel: HTMLElement;
  private readonly importInput: HTMLInputElement;
  private readonly toastStack: HTMLElement;

  private readonly manaValue: HTMLElement;
  private readonly manaMaxValue: HTMLElement;
  private readonly manaBar: HTMLElement;
  private readonly faithValue: HTMLElement;
  private readonly populationValue: HTMLElement;
  private readonly populationCapValue: HTMLElement;

  private readonly infoEyebrow: HTMLElement;
  private readonly infoBadge: HTMLElement;
  private readonly infoEmpty: HTMLElement;
  private readonly infoContent: HTMLElement;
  private readonly infoSwatch: HTMLElement;
  private readonly infoTitle: HTMLElement;
  private readonly infoSubtitle: HTMLElement;
  private readonly infoDesc: HTMLElement;
  private readonly infoStats: HTMLElement;
  private readonly upgradeButton: HTMLButtonElement;
  private readonly removeButton: HTMLButtonElement;
  private readonly renameForm: HTMLFormElement;
  private readonly renameInput: HTMLInputElement;
  private readonly lookButton: HTMLButtonElement;
  private readonly lookModal: HTMLElement;
  private readonly lookTitle: HTMLElement;
  private readonly lookPreview: HTMLCanvasElement;

  private readonly autosaveNote: HTMLElement;
  private readonly menuMain: HTMLElement;
  private readonly menuConfirm: HTMLElement;
  private readonly debugMenuLabel: HTMLElement;

  private readonly debugFps: HTMLElement;
  private readonly debugFollowers: HTMLElement;
  private readonly debugBuildings: HTMLElement;
  private readonly debugEffects: HTMLElement;
  private readonly debugParticles: HTMLElement;

  private resources: HudResources = {
    mana: 60,
    manaMax: 100,
    faith: 30,
    population: 3,
    populationCap: 4,
  };
  private currentTool: Tool = { kind: 'move' };
  private trayOpen = false;
  private menuOpen = false;
  private renameFollowerId: number | null = null;
  private currentLook: { followerId: number; name: string; look: FollowerLook } | null = null;
  private lookFollowerId: number | null = null;
  private lookState: FollowerLook | null = null;
  private lookTab: LookTab = 'outfit';
  private previewFollower: Follower | null = null;
  private lookPreviewRaf = 0;

  constructor(
    root: HTMLElement,
    private readonly actions: HudActions,
  ) {
    this.element = document.createElement('div');
    this.element.className = 'hud';
    this.element.innerHTML = this.buildMarkup();
    root.appendChild(this.element);

    this.hint = this.require('[data-hint]');
    this.tray = this.require('[data-tray]');
    this.infoCard = this.require('[data-info-card]');
    this.modal = this.require('[data-modal]');
    this.debugPanel = this.require('[data-debug-panel]');
    this.importInput = this.require<HTMLInputElement>('[data-import-input]');
    this.toastStack = this.require('[data-toast-stack]');

    this.manaValue = this.require('[data-resource="mana"]');
    this.manaMaxValue = this.require('[data-resource="mana-max"]');
    this.manaBar = this.require('[data-mana-bar]');
    this.faithValue = this.require('[data-resource="faith"]');
    this.populationValue = this.require('[data-resource="population"]');
    this.populationCapValue = this.require('[data-resource="pop-cap"]');

    this.infoEyebrow = this.require('[data-info-eyebrow]');
    this.infoBadge = this.require('[data-info-badge]');
    this.infoEmpty = this.require('[data-info-empty]');
    this.infoContent = this.require('[data-info-content]');
    this.infoSwatch = this.require('[data-info-swatch]');
    this.infoTitle = this.require('[data-info-title]');
    this.infoSubtitle = this.require('[data-info-subtitle]');
    this.infoDesc = this.require('[data-info-desc]');
    this.infoStats = this.require('[data-info-stats]');
    this.upgradeButton = this.require<HTMLButtonElement>('[data-action="upgrade"]');
    this.removeButton = this.require<HTMLButtonElement>('[data-action="remove"]');
    this.renameForm = this.require<HTMLFormElement>('[data-rename-form]');
    this.renameInput = this.require<HTMLInputElement>('[data-rename-input]');
    this.lookButton = this.require<HTMLButtonElement>('[data-action="customize"]');
    this.lookModal = this.require('[data-look-modal]');
    this.lookTitle = this.require('[data-look-title]');
    this.lookPreview = this.require<HTMLCanvasElement>('[data-look-preview]');

    this.autosaveNote = this.require('[data-autosave-note]');
    this.menuMain = this.require('[data-menu-main]');
    this.menuConfirm = this.require('[data-menu-confirm]');
    this.debugMenuLabel = this.require('[data-debug-menu-label]');

    this.debugFps = this.require('[data-debug-fps]');
    this.debugFollowers = this.require('[data-debug-followers]');
    this.debugBuildings = this.require('[data-debug-buildings]');
    this.debugEffects = this.require('[data-debug-effects]');
    this.debugParticles = this.require('[data-debug-particles]');

    this.element.addEventListener('click', this.handleClick);
    this.importInput.addEventListener('change', this.handleImportChange);
    this.renameForm.addEventListener('submit', this.handleRenameSubmit);
    this.renameInput.addEventListener('keydown', this.handleRenameKeyDown);

    this.setInfo(null);
    this.updateHint();
  }

  setResources(resources: HudResources): void {
    this.resources = resources;
    this.manaValue.textContent = Math.floor(resources.mana).toString();
    this.manaMaxValue.textContent = `/${Math.round(resources.manaMax)}`;
    const ratio = resources.manaMax > 0 ? Math.min(1, resources.mana / resources.manaMax) : 0;
    this.manaBar.style.width = `${(ratio * 100).toFixed(1)}%`;
    this.faithValue.textContent = Math.floor(resources.faith).toString();
    this.populationValue.textContent = resources.population.toString();
    this.populationCapValue.textContent = resources.populationCap.toString();
    this.updateAffordability();
  }

  setTool(tool: Tool): void {
    this.currentTool = tool;
    this.updateToolStates();
    this.updateHint();
  }

  setTrayOpen(open: boolean): void {
    this.trayOpen = open;
    this.element.classList.toggle('tray-open', open);
    this.tray.classList.toggle('is-open', open);
    this.updateToolStates();
    this.updateHint();
  }

  setTrayCards(cards: TrayCardState[]): void {
    for (const card of cards) {
      const button = this.tray.querySelector<HTMLButtonElement>(`[data-build="${card.type}"]`);
      if (!button) {
        continue;
      }
      button.disabled = !card.unlocked;
      button.classList.toggle('is-locked', !card.unlocked);
      button.classList.toggle('is-unaffordable', card.unlocked && !card.affordable);
      button.classList.toggle(
        'is-active',
        this.currentTool.kind === 'build' && this.currentTool.building === card.type,
      );
      const lock = button.querySelector<HTMLElement>('[data-build-lock]');
      if (lock) {
        lock.hidden = card.unlocked;
        lock.textContent = card.unlocked ? '' : card.reason;
      }
      const cost = button.querySelector<HTMLElement>('[data-build-cost]');
      if (cost) {
        cost.textContent = `${card.cost} 信仰`;
      }
      const desc = button.querySelector<HTMLElement>('[data-build-desc]');
      if (desc) {
        desc.textContent = card.unlocked ? TRAY_COPY[card.type] : card.reason;
      }
    }
  }

  setInfo(view: InfoView | null): void {
    const hasInfo = view !== null;
    this.element.classList.toggle('has-info', hasInfo);
    this.infoCard.classList.toggle('is-empty', !hasInfo);
    this.infoCard.classList.toggle('info-card--tile', view?.kind === 'tile');
    this.infoCard.classList.toggle('info-card--building', view?.kind === 'building');
    this.infoCard.classList.toggle('info-card--follower', view?.kind === 'follower');
    this.infoEmpty.hidden = hasInfo;
    this.infoContent.hidden = !hasInfo;
    if (!view) {
      this.upgradeButton.hidden = true;
      this.removeButton.hidden = true;
      delete this.removeButton.dataset.buildingId;
      this.hideFollowerEditor();
      return;
    }

    this.infoEyebrow.textContent = view.eyebrow;
    this.infoBadge.textContent = view.mode === 'selected' ? '已選取' : '懸停中';
    this.infoCard.classList.toggle('is-selected', view.mode === 'selected');
    this.infoSwatch.style.background = view.swatch;
    this.infoTitle.textContent = view.title;
    this.infoSubtitle.textContent = view.subtitle;
    this.infoDesc.textContent = view.description;
    this.infoStats.innerHTML = view.stats
      .map(
        ([label, value]) =>
          `<div class="info-stat"><span class="info-stat-label">${label}</span><span class="info-stat-value">${value}</span></div>`,
      )
      .join('');

    if (view.upgrade) {
      this.upgradeButton.hidden = false;
      this.upgradeButton.dataset.buildingId = String(view.upgrade.buildingId);
      const blocked = view.upgrade.blocked === true;
      this.upgradeButton.disabled = view.upgrade.maxed || blocked;
      this.upgradeButton.classList.toggle(
        'is-unaffordable',
        !view.upgrade.maxed && !blocked && !view.upgrade.canAfford,
      );
      this.upgradeButton.innerHTML = `${ICONS.upgrade}<span>${view.upgrade.label}</span>`;
    } else {
      this.upgradeButton.hidden = true;
      delete this.upgradeButton.dataset.buildingId;
    }

    if (view.remove) {
      this.removeButton.hidden = false;
      this.removeButton.dataset.buildingId = String(view.remove.buildingId);
      this.removeButton.innerHTML = `${ICONS.trash}<span>${view.remove.label}</span>`;
    } else {
      this.removeButton.hidden = true;
      delete this.removeButton.dataset.buildingId;
    }

    if (view.rename) {
      this.renameForm.hidden = false;
      this.renameForm.dataset.followerId = String(view.rename.followerId);
      const changed = this.renameFollowerId !== view.rename.followerId;
      this.renameFollowerId = view.rename.followerId;
      if (changed || document.activeElement !== this.renameInput) {
        this.renameInput.value = view.rename.name;
      }
    } else {
      this.renameForm.hidden = true;
      delete this.renameForm.dataset.followerId;
      this.renameFollowerId = null;
    }

    if (view.look) {
      this.lookButton.hidden = false;
      this.currentLook = {
        followerId: view.look.followerId,
        name: view.look.name,
        look: getFollowerLook(view.look.look),
      };
    } else {
      this.lookButton.hidden = true;
      this.currentLook = null;
    }

    if (this.lookFollowerId !== null) {
      if (!view.look || view.look.followerId !== this.lookFollowerId) {
        this.closeLookModal();
      } else {
        this.lookState = getFollowerLook(view.look.look);
        this.lookTitle.textContent = `${view.look.name}的造型沙龍`;
        this.updatePreviewFollower();
        this.syncLookOptions();
      }
    }
  }

  isLookModalOpen(): boolean {
    return this.lookFollowerId !== null;
  }

  closeLookModal(): void {
    if (this.lookFollowerId === null && !this.lookModal.classList.contains('is-open')) {
      return;
    }
    this.lookFollowerId = null;
    this.lookState = null;
    this.previewFollower = null;
    this.lookModal.classList.remove('is-open');
    this.stopLookPreview();
  }

  private hideFollowerEditor(): void {
    this.renameForm.hidden = true;
    delete this.renameForm.dataset.followerId;
    this.renameFollowerId = null;
    this.lookButton.hidden = true;
    this.currentLook = null;
    if (this.lookFollowerId !== null) {
      this.closeLookModal();
    }
  }

  private openLookModal(): void {
    const current = this.currentLook;
    if (!current) {
      return;
    }
    this.lookFollowerId = current.followerId;
    this.lookState = getFollowerLook(current.look);
    this.lookTitle.textContent = `${current.name}的造型沙龍`;
    this.lookModal.classList.add('is-open');
    this.updatePreviewFollower();
    this.setLookTab(this.lookTab);
    this.syncLookOptions();
    this.startLookPreview();
  }

  private setLookTab(tab: LookTab): void {
    this.lookTab = tab;
    this.lookModal.querySelectorAll<HTMLButtonElement>('[data-look-tab]').forEach((button) => {
      const active = button.dataset.lookTab === tab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    this.lookModal.querySelectorAll<HTMLElement>('[data-look-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.lookPanel !== tab;
    });
    const groups = this.lookModal.querySelector<HTMLElement>('.look-groups');
    if (groups) {
      groups.scrollTop = 0;
    }
  }

  private updatePreviewFollower(): void {
    if (!this.lookState) {
      this.previewFollower = null;
      return;
    }
    const base = createFollower(0, 0);
    this.previewFollower = {
      ...base,
      ...this.lookState,
      name: base.name,
      state: FollowerState.Idle,
      stateTimer: 1,
      stateTime: 0,
      arrived: true,
      targetAngle: null,
      held: false,
      heldLift: 0,
      sunJoy: 0,
      blessedTimer: 0,
      spawnAnim: 1,
      facing: 1,
      seed: 0.37,
    };
  }

  private syncLookOptions(): void {
    if (!this.lookState) {
      return;
    }
    const buttons = this.lookModal.querySelectorAll<HTMLButtonElement>('[data-look-field]');
    buttons.forEach((button) => {
      const field = button.dataset.lookField;
      if (!isLookField(field)) {
        return;
      }
      const value = Number(button.dataset.lookValue);
      const active = this.lookState !== null && this.lookState[field] === value;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  private startLookPreview(): void {
    if (this.lookPreviewRaf !== 0) {
      return;
    }
    const tick = (now: number): void => {
      if (this.lookFollowerId === null) {
        this.lookPreviewRaf = 0;
        return;
      }
      this.drawLookPreview(now / 1000);
      this.lookPreviewRaf = window.requestAnimationFrame(tick);
    };
    this.lookPreviewRaf = window.requestAnimationFrame(tick);
  }

  private stopLookPreview(): void {
    if (this.lookPreviewRaf !== 0) {
      window.cancelAnimationFrame(this.lookPreviewRaf);
      this.lookPreviewRaf = 0;
    }
  }

  private drawLookPreview(time: number): void {
    const follower = this.previewFollower;
    const canvas = this.lookPreview;
    const ctx = canvas.getContext('2d');
    if (!follower || !ctx) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const cssWidth = Math.max(80, rect.width || 150);
    const cssHeight = Math.max(96, rect.height || 172);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(cssWidth * dpr);
    const pixelHeight = Math.round(cssHeight * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);
    const bg = ctx.createLinearGradient(0, 0, 0, cssHeight);
    bg.addColorStop(0, '#d9f6ff');
    bg.addColorStop(0.55, '#eefbe6');
    bg.addColorStop(1, '#fff3d4');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssWidth, cssHeight);
    const glow = ctx.createRadialGradient(
      cssWidth / 2,
      cssHeight * 0.5,
      4,
      cssWidth / 2,
      cssHeight * 0.5,
      cssHeight * 0.62,
    );
    glow.addColorStop(0, 'rgba(255, 236, 170, 0.72)');
    glow.addColorStop(1, 'rgba(255, 236, 170, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, cssWidth, cssHeight);
    const scale = Math.max(1.05, Math.min(2.05, cssHeight / 94));
    ctx.save();
    ctx.translate(cssWidth / 2, cssHeight * 0.88);
    ctx.scale(scale, scale);
    drawFollowerBody(ctx, follower, time, true);
    ctx.restore();
  }

  private randomizeLook(): void {
    this.applyLook(randomLook());
  }

  private applyLookPreset(preset: LookPreset): void {
    this.applyLook(randomLookFor(preset));
  }

  private applyLook(look: FollowerLook): void {
    if (this.lookFollowerId === null) {
      return;
    }
    this.lookState = look;
    this.updatePreviewFollower();
    this.syncLookOptions();
    this.actions.onCustomizeFollower(this.lookFollowerId, look);
  }

  private handleRenameSubmit = (event: Event): void => {
    event.preventDefault();
    const followerId = this.renameFollowerId;
    if (followerId === null) {
      return;
    }
    const name = this.renameInput.value.trim();
    this.renameInput.blur();
    this.actions.onRenameFollower(followerId, name);
  };

  private handleRenameKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.renameInput.blur();
    }
  };

  toast(message: string, tone: 'info' | 'good' | 'warn' = 'info'): void {
    while (this.toastStack.children.length >= 3) {
      this.toastStack.firstElementChild?.remove();
    }
    const toast = document.createElement('div');
    toast.className = `toast toast--${tone}`;
    toast.textContent = message;
    this.toastStack.appendChild(toast);
    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), 320);
    }, 2800);
  }

  setMuted(muted: boolean): void {
    const button = this.require<HTMLButtonElement>('[data-action="sound"]');
    button.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
    button.setAttribute('aria-label', muted ? '開啟音效' : '關閉音效');
    button.title = muted ? '開啟音效' : '關閉音效';
    button.setAttribute('aria-pressed', String(muted));
  }

  setDebugVisible(visible: boolean): void {
    this.debugPanel.classList.toggle('is-open', visible);
    this.debugMenuLabel.textContent = visible ? '關閉除錯面板' : '開啟除錯面板';
  }

  setDebugStats(stats: DebugStats): void {
    this.debugFps.textContent = stats.fps.toFixed(0);
    this.debugFollowers.textContent = String(stats.followers);
    this.debugBuildings.textContent = String(stats.buildings);
    this.debugEffects.textContent = String(stats.effects);
    this.debugParticles.textContent = String(stats.particles);
  }

  showMenu(info: MenuInfo): void {
    this.menuOpen = true;
    this.modal.classList.add('is-open');
    this.menuMain.hidden = false;
    this.menuConfirm.hidden = true;
    this.autosaveNote.textContent =
      info.lastSavedAt !== null
        ? `上次存檔：${new Date(info.lastSavedAt).toLocaleTimeString('zh-Hant', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })} · 每 10 秒自動存檔`
        : '世界每 10 秒自動存檔，離開頁面時也會保存。';
  }

  hideMenu(): void {
    this.menuOpen = false;
    this.modal.classList.remove('is-open');
    this.menuMain.hidden = false;
    this.menuConfirm.hidden = true;
  }

  isMenuOpen(): boolean {
    return this.menuOpen;
  }

  isTrayOpen(): boolean {
    return this.trayOpen;
  }

  dispose(): void {
    this.stopLookPreview();
    this.element.removeEventListener('click', this.handleClick);
    this.importInput.removeEventListener('change', this.handleImportChange);
    this.renameForm.removeEventListener('submit', this.handleRenameSubmit);
    this.renameInput.removeEventListener('keydown', this.handleRenameKeyDown);
    this.element.remove();
  }

  private buildMarkup(): string {
    const powerButtons = POWER_TYPES.map((type) => {
      const def = POWER_DEFS[type];
      return `<button type="button" class="tool-btn" data-tool="${type}" title="${def.name}：${def.description}">
        <span class="tool-icon">${ICONS[type]}</span>
        <span class="tool-label">${def.name}</span>
        <span class="tool-cost" data-cost="${type}">${def.cost} 魔力</span>
      </button>`;
    }).join('');

    const trayCards = BUILDABLE_TYPES.map((type) => {
      const def = BUILDING_DEFS[type];
      return `<button type="button" class="build-card" data-build="${type}">
        <span class="build-icon">${ICONS[type]}</span>
        <span class="build-body">
          <span class="build-head"><strong>${def.name}</strong><span class="build-cost" data-build-cost>${def.cost} 信仰</span></span>
          <span class="build-desc" data-build-desc>${TRAY_COPY[type]}</span>
          <span class="build-lock" data-build-lock hidden></span>
        </span>
      </button>`;
    }).join('');

    const terrainButtons = TERRAIN_ACTIONS.map((action) => {
      const def = TERRAIN_ACTION_DEFS[action];
      return `<button type="button" class="terrain-btn" data-terrain="${action}" title="${def.description}">
        <span class="terrain-icon" aria-hidden="true">${ICONS[action]}</span>
        <span class="terrain-name">${def.name}</span>
        <span class="terrain-cost" data-terrain-cost="${action}">${def.cost} 信仰</span>
      </button>`;
    }).join('');

    const lookTabs = LOOK_TABS.map(
      (tab) =>
        `<button type="button" class="look-tab" role="tab" id="look-tab-${tab.id}" data-look-tab="${tab.id}" aria-controls="look-panel-${tab.id}" aria-selected="false" tabindex="-1">${tab.label}</button>`,
    ).join('');

    const lookPanels = LOOK_TABS.map((tab) => {
      const groups = LOOK_GROUPS.filter((group) => group.tab === tab.id)
        .map((group) => renderLookGroup(group))
        .join('');
      return `<div class="look-panel" role="tabpanel" id="look-panel-${tab.id}" aria-labelledby="look-tab-${tab.id}" data-look-panel="${tab.id}" hidden>${groups}</div>`;
    }).join('');

    return `
      <header class="hud-top">
        <div class="brand panel">
          <div class="brand-mark" aria-hidden="true">${ICONS.logo}</div>
          <div class="brand-text">
            <span class="brand-kicker">Orbkeeper · 2D Prototype</span>
            <h1 class="brand-title">星核牧語</h1>
          </div>
        </div>
        <div class="resources panel" role="group" aria-label="世界資源">
          <div class="resource resource--mana" title="魔力：施放神蹟的能源，會隨時間自然回復">
            <span class="resource-icon" aria-hidden="true">${ICONS.mana}</span>
            <span class="resource-body">
              <span class="resource-label">魔力</span>
              <span class="resource-value"><b data-resource="mana">60</b><i data-resource="mana-max">/100</i></span>
              <span class="mana-bar"><span class="mana-bar-fill" data-mana-bar></span></span>
            </span>
          </div>
          <span class="resource-divider" aria-hidden="true"></span>
          <div class="resource resource--faith" title="信仰：建造、升級與解鎖新建築的資源">
            <span class="resource-icon" aria-hidden="true">${ICONS.faith}</span>
            <span class="resource-body">
              <span class="resource-label">信仰</span>
              <span class="resource-value"><b data-resource="faith">30</b><i>點</i></span>
            </span>
          </div>
          <span class="resource-divider" aria-hidden="true"></span>
          <div class="resource resource--people" title="人口：目前信徒數／上限">
            <span class="resource-icon" aria-hidden="true">${ICONS.people}</span>
            <span class="resource-body">
              <span class="resource-label">人口</span>
              <span class="resource-value"><b data-resource="population">3</b><i>/<span data-resource="pop-cap">4</span></i></span>
            </span>
          </div>
        </div>
        <nav class="top-actions panel" aria-label="檢視與系統">
          <button type="button" class="icon-btn" data-action="zoom-in" aria-label="放大" title="放大">${ICONS.plus}</button>
          <button type="button" class="icon-btn" data-action="zoom-out" aria-label="縮小" title="縮小">${ICONS.minus}</button>
          <button type="button" class="icon-btn" data-action="reset-view" aria-label="重設視角" title="重設視角 (R)">${ICONS.reset}</button>
          <button type="button" class="icon-btn" data-action="sound" aria-label="關閉音效" title="關閉音效">${ICONS.soundOn}</button>
          <button type="button" class="icon-btn" data-action="menu" aria-label="開啟選單" title="選單">${ICONS.menu}</button>
        </nav>
      </header>

      <div class="toast-stack" data-toast-stack aria-live="polite"></div>

      <aside class="info-card panel is-empty" data-info-card aria-live="polite">
        <div class="info-head">
          <span class="info-eyebrow" data-info-eyebrow>世界資訊</span>
          <span class="info-badge" data-info-badge>已選取</span>
        </div>
        <div class="info-empty" data-info-empty>
          <span class="info-empty-icon" aria-hidden="true">${ICONS.faith}</span>
          <div>
            <strong>點選地塊、信徒或建築</strong>
            <span>查看狀態；頭頂氣泡是他們的願望</span>
          </div>
        </div>
        <div class="info-content" data-info-content hidden>
          <div class="info-main">
            <span class="info-swatch" data-info-swatch aria-hidden="true"></span>
            <div class="info-titles">
              <div class="info-title" data-info-title></div>
              <div class="info-subtitle" data-info-subtitle></div>
            </div>
          </div>
          <div class="info-desc" data-info-desc></div>
          <div class="info-stats" data-info-stats></div>
          <form class="rename-form" data-rename-form hidden>
            <input class="rename-input" data-rename-input type="text" maxlength="12" placeholder="輸入新名字" aria-label="信徒名稱" autocomplete="off" spellcheck="false" />
            <button type="submit" class="rename-btn">改名</button>
          </form>
          <button type="button" class="look-btn" data-action="customize" hidden>${ICONS.look}<span>造型沙龍</span></button>
          <button type="button" class="upgrade-btn" data-action="upgrade" hidden></button>
          <button type="button" class="remove-btn" data-action="remove" hidden></button>
        </div>
      </aside>

      <div class="hint-pill" data-hint></div>

      <section class="build-tray panel" data-tray aria-label="建造選單">
        <div class="tray-head">
          <span class="tray-title">建造</span>
          <span class="tray-note">選擇建築或地形改造後，點擊星球上放置（可拖曳轉動星球）</span>
        </div>
        <div class="tray-grid">${trayCards}</div>
        <div class="tray-terrain">
          <span class="tray-terrain-label">地形改造</span>
          <div class="terrain-grid">${terrainButtons}</div>
        </div>
      </section>

      <nav class="dock panel" aria-label="神蹟與建造工具">
        <button type="button" class="tool-btn tool-btn--move" data-tool="move" title="移動視角：拖曳環繞星球，拖曳信徒或建築可搬移（靠近畫面左右邊緣會自動轉動），點擊選取">
          <span class="tool-icon">${ICONS.move}</span>
          <span class="tool-label">移動</span>
          <span class="tool-cost">拖曳／選取</span>
        </button>
        <span class="dock-sep" aria-hidden="true"></span>
        ${powerButtons}
        <span class="dock-sep" aria-hidden="true"></span>
        <button type="button" class="tool-btn tool-btn--build" data-tool="build-toggle" title="打開建造選單">
          <span class="tool-icon">${ICONS.build}</span>
          <span class="tool-label">建造</span>
          <span class="tool-cost">${BUILDABLE_TYPES.length} 種建築</span>
        </button>
      </nav>

      <aside class="debug-panel panel" data-debug-panel aria-label="除錯面板">
        <div class="debug-head">
          <span>DEBUG</span>
          <button type="button" class="debug-close" data-debug="close" aria-label="關閉除錯面板">${ICONS.close}</button>
        </div>
        <dl class="debug-stats">
          <div><dt>FPS</dt><dd data-debug-fps>60</dd></div>
          <div><dt>信徒</dt><dd data-debug-followers>0</dd></div>
          <div><dt>建築</dt><dd data-debug-buildings>0</dd></div>
          <div><dt>神蹟</dt><dd data-debug-effects>0</dd></div>
          <div><dt>粒子</dt><dd data-debug-particles>0</dd></div>
        </dl>
        <div class="debug-actions">
          <button type="button" data-debug="fill-mana">補滿魔力</button>
          <button type="button" data-debug="add-faith">+50 信仰</button>
          <button type="button" data-debug="spawn-follower">生成信徒</button>
        </div>
      </aside>

      <div class="modal-backdrop look-backdrop" data-look-modal>
        <section class="modal look-modal panel" role="dialog" aria-modal="true" aria-labelledby="look-title">
          <div class="modal-head">
            <div>
              <span class="modal-eyebrow">Dress Up</span>
              <h2 id="look-title" data-look-title>造型沙龍</h2>
            </div>
            <button type="button" class="icon-btn" data-look-action="close" aria-label="關閉造型沙龍">${ICONS.close}</button>
          </div>
          <div class="look-body">
            <div class="look-preview-wrap">
              <canvas class="look-preview" data-look-preview aria-label="造型預覽"></canvas>
              <p class="look-tip">點選選項，立即換裝</p>
            </div>
            <div class="look-customize">
              <div class="look-tabs" role="tablist" aria-label="造型分類">${lookTabs}</div>
              <div class="look-groups">${lookPanels}</div>
            </div>
          </div>
          <div class="look-footer">
            <div class="look-presets">
              <button type="button" class="look-preset" data-look-action="boy">男生造型</button>
              <button type="button" class="look-preset" data-look-action="girl">女生造型</button>
            </div>
            <div class="look-footer-actions">
              <button type="button" class="btn-secondary look-random" data-look-action="random">${ICONS.shuffle}<span>隨機造型</span></button>
              <button type="button" class="look-done" data-look-action="close">完成</button>
            </div>
          </div>
        </section>
      </div>

      <div class="modal-backdrop" data-modal>
        <section class="modal panel" role="dialog" aria-modal="true" aria-labelledby="menu-title">
          <div class="modal-head">
            <div>
              <span class="modal-eyebrow">World Keeper</span>
              <h2 id="menu-title">星核手札</h2>
            </div>
            <button type="button" class="icon-btn" data-menu-action="close" aria-label="關閉選單">${ICONS.close}</button>
          </div>
          <p class="modal-note" data-autosave-note></p>
          <div class="modal-actions" data-menu-main>
            <button type="button" class="menu-btn" data-menu-action="export">
              <span class="menu-icon">${ICONS.export}</span>
              <span><strong>匯出存檔 JSON</strong><small>下載目前世界的完整備份</small></span>
            </button>
            <button type="button" class="menu-btn" data-menu-action="import">
              <span class="menu-icon">${ICONS.import}</span>
              <span><strong>匯入存檔 JSON</strong><small>從備份檔還原你的星球</small></span>
            </button>
            <button type="button" class="menu-btn" data-menu-action="debug">
              <span class="menu-icon">${ICONS.bug}</span>
              <span><strong data-debug-menu-label>開啟除錯面板</strong><small>FPS、實體數量與測試按鈕</small></span>
            </button>
            <button type="button" class="menu-btn menu-btn--danger" data-menu-action="reset">
              <span class="menu-icon">${ICONS.trash}</span>
              <span><strong>重置世界</strong><small>清除存檔並生成一顆全新的星球</small></span>
            </button>
          </div>
          <div class="modal-confirm" data-menu-confirm hidden>
            <h3>確定要重置世界？</h3>
            <p>目前的信徒、建築與本機存檔都會消失，此動作無法復原。</p>
            <div class="confirm-actions">
              <button type="button" class="btn-secondary" data-menu-action="cancel-reset">取消</button>
              <button type="button" class="btn-danger" data-menu-action="confirm-reset">確認重置</button>
            </div>
          </div>
          <input type="file" accept="application/json,.json" data-import-input hidden />
        </section>
      </div>
    `;
  }

  private require<T extends HTMLElement = HTMLElement>(selector: string): T {
    const element = this.element.querySelector<T>(selector);
    if (!element) {
      throw new Error(`HUD element not found: ${selector}`);
    }
    return element;
  }

  private updateAffordability(): void {
    for (const type of POWER_TYPES) {
      const button = this.element.querySelector<HTMLButtonElement>(`[data-tool="${type}"]`);
      if (!button) {
        continue;
      }
      button.classList.toggle('is-unaffordable', this.resources.mana < POWER_DEFS[type].cost);
    }
    for (const action of TERRAIN_ACTIONS) {
      const button = this.tray.querySelector<HTMLButtonElement>(`[data-terrain="${action}"]`);
      if (!button) {
        continue;
      }
      button.classList.toggle(
        'is-unaffordable',
        this.resources.faith + 1e-6 < TERRAIN_ACTION_DEFS[action].cost,
      );
    }
  }

  private updateToolStates(): void {
    const buttons = this.element.querySelectorAll<HTMLButtonElement>('.dock [data-tool]');
    buttons.forEach((button) => {
      const value = button.dataset.tool;
      let active = false;
      if (value === 'move') {
        active = this.currentTool.kind === 'move' && !this.trayOpen;
      } else if (value === 'build-toggle') {
        active = this.trayOpen || this.currentTool.kind === 'build';
      } else if (isPowerType(value)) {
        active = this.currentTool.kind === 'power' && this.currentTool.power === value;
      }
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });

    const buildCards = this.tray.querySelectorAll<HTMLButtonElement>('[data-build]');
    buildCards.forEach((button) => {
      const value = button.dataset.build;
      const active =
        this.currentTool.kind === 'build' && value === this.currentTool.building;
      button.classList.toggle('is-active', active);
    });

    const terrainButtons = this.tray.querySelectorAll<HTMLButtonElement>('[data-terrain]');
    terrainButtons.forEach((button) => {
      const value = button.dataset.terrain;
      const active =
        this.currentTool.kind === 'terrain' && value === this.currentTool.action;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  private updateHint(): void {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    let text: string;
    if (this.trayOpen && this.currentTool.kind !== 'build') {
      text = '選擇建築或地形改造 · 點選「移動」或再次點擊「建造」可收起';
    } else if (this.currentTool.kind === 'build') {
      const def = BUILDING_DEFS[this.currentTool.building];
      text = `${def.name}：點擊空地放置（${def.cost} 信仰）· 拖曳可轉動星球 · 點「建造」可換建築／「移動」取消`;
    } else if (this.currentTool.kind === 'terrain') {
      const def = TERRAIN_ACTION_DEFS[this.currentTool.action];
      text = `${def.name}：${def.hint}（${def.cost} 信仰）· 拖曳可轉動星球 · 點「移動」可取消`;
    } else if (this.currentTool.kind === 'power') {
      const def = POWER_DEFS[this.currentTool.power];
      if (def.gesture === 'point') {
        text = `${def.name}：點擊星球落雷（${def.cost} 魔力）· 施放後自動回到移動`;
      } else {
        text = `${def.name}：點擊或按住拖曳星球施放（${def.cost} 魔力）· 施放後自動回到移動`;
      }
    } else if (coarse) {
      text = '拖曳星球／信徒／建築 · 靠左右邊緣自動轉動星球 · 雙指縮放';
    } else {
      text = '拖曳星球 · 拖曳信徒／建築搬移（靠近左右邊緣會自動轉動星球）· 滾輪縮放';
    }
    this.hint.innerHTML = `<span class="hint-dot" aria-hidden="true"></span><span>${text}</span>`;
  }

  private handleClick = (event: MouseEvent): void => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) {
      return;
    }

    if (target === this.lookModal) {
      this.closeLookModal();
      return;
    }

    const lookTabButton = target.closest<HTMLButtonElement>('[data-look-tab]');
    if (lookTabButton) {
      const tab = lookTabButton.dataset.lookTab;
      if (isLookTab(tab)) {
        this.setLookTab(tab);
      }
      return;
    }

    const lookAction = target.closest<HTMLButtonElement>('[data-look-action]');
    if (lookAction) {
      const action = lookAction.dataset.lookAction;
      if (action === 'random') {
        this.randomizeLook();
      } else if (action === 'boy' || action === 'girl') {
        this.applyLookPreset(action);
      } else {
        this.closeLookModal();
      }
      return;
    }

    const lookOption = target.closest<HTMLButtonElement>('[data-look-field]');
    if (lookOption) {
      const field = lookOption.dataset.lookField;
      const value = Number(lookOption.dataset.lookValue);
      if (
        this.lookFollowerId !== null &&
        this.lookState !== null &&
        isLookField(field) &&
        Number.isFinite(value)
      ) {
        this.lookState = { ...this.lookState, [field]: value };
        this.updatePreviewFollower();
        this.syncLookOptions();
        const patch: FollowerLookPatch = {};
        patch[field] = value;
        this.actions.onCustomizeFollower(this.lookFollowerId, patch);
      }
      return;
    }

    if (target === this.modal) {
      this.actions.onCloseMenu();
      return;
    }

    const debugButton = target.closest<HTMLButtonElement>('[data-debug]');
    if (debugButton) {
      switch (debugButton.dataset.debug) {
        case 'fill-mana':
          this.actions.onDebugFillMana();
          break;
        case 'add-faith':
          this.actions.onDebugAddFaith();
          break;
        case 'spawn-follower':
          this.actions.onDebugSpawnFollower();
          break;
        case 'close':
          this.actions.onDebugClose();
          break;
        default:
          break;
      }
      return;
    }

    const menuButton = target.closest<HTMLButtonElement>('[data-menu-action]');
    if (menuButton) {
      switch (menuButton.dataset.menuAction) {
        case 'export':
          this.actions.onMenuExport();
          break;
        case 'import':
          this.importInput.click();
          break;
        case 'debug':
          this.actions.onMenuToggleDebug();
          break;
        case 'reset':
          this.menuMain.hidden = true;
          this.menuConfirm.hidden = false;
          break;
        case 'cancel-reset':
          this.menuMain.hidden = false;
          this.menuConfirm.hidden = true;
          break;
        case 'confirm-reset':
          this.actions.onMenuReset();
          break;
        case 'close':
          this.actions.onCloseMenu();
          break;
        default:
          break;
      }
      return;
    }

    const buildButton = target.closest<HTMLButtonElement>('[data-build]');
    if (buildButton && !buildButton.disabled) {
      const value = buildButton.dataset.build;
      if (isBuildingType(value)) {
        this.actions.onSelectTool({ kind: 'build', building: value });
      }
      return;
    }

    const terrainButton = target.closest<HTMLButtonElement>('[data-terrain]');
    if (terrainButton) {
      const value = terrainButton.dataset.terrain;
      if (isTerrainAction(value)) {
        this.actions.onSelectTool({ kind: 'terrain', action: value });
      }
      return;
    }

    const actionButton = target.closest<HTMLButtonElement>('[data-action]');
    if (actionButton) {
      switch (actionButton.dataset.action) {
        case 'zoom-in':
          this.actions.onZoomIn();
          break;
        case 'zoom-out':
          this.actions.onZoomOut();
          break;
        case 'reset-view':
          this.actions.onResetView();
          break;
        case 'sound':
          this.actions.onToggleMute();
          break;
        case 'menu':
          this.actions.onOpenMenu();
          break;
        case 'upgrade': {
          const id = Number(actionButton.dataset.buildingId);
          if (Number.isFinite(id)) {
            this.actions.onUpgradeBuilding(id);
          }
          break;
        }
        case 'remove': {
          const id = Number(actionButton.dataset.buildingId);
          if (Number.isFinite(id)) {
            this.actions.onRemoveBuilding(id);
          }
          break;
        }
        case 'customize':
          this.openLookModal();
          break;
        default:
          break;
      }
      return;
    }

    const toolButton = target.closest<HTMLButtonElement>('[data-tool]');
    if (toolButton) {
      const value = toolButton.dataset.tool;
      if (value === 'move') {
        this.actions.onSelectTool({ kind: 'move' });
      } else if (value === 'build-toggle') {
        this.actions.onToggleBuildTray();
      } else if (isPowerType(value)) {
        this.actions.onSelectTool({ kind: 'power', power: value });
      }
    }
  };

  private handleImportChange = (): void => {
    const file = this.importInput.files?.[0];
    if (file) {
      this.actions.onMenuImportFile(file);
    }
    this.importInput.value = '';
  };
}
