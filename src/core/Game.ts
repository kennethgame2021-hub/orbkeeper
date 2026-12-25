import { RAD_TO_DEG, clamp } from './math';
import { dragEdgePan } from './edgePan';
import { followerDragPose } from './dragPose';
import { GameLoop } from './GameLoop';
import { InputRouter } from './InputRouter';
import type { SurfacePointer, SurfaceToolHandler } from './InputRouter';
import { PlanetViewController } from './PlanetViewController';
import { isBuildTool, isPowerTool, isTerrainTool } from './tools';
import type { Selection, Tool, ToolPreview } from './tools';
import { AudioSynth } from '../audio/AudioSynth';
import {
  BUILDABLE_TYPES,
  BUILDING_DEFS,
  getPopulationCap,
  getRemoveRefund,
  getUnlockStatus,
  getUpgradeCost,
  levelValue,
} from '../entities/buildings';
import type { Building, BuildingType } from '../entities/buildings';
import {
  FollowerState,
  OUTFIT_COLORS,
  STATE_LABELS,
  WISH_LABELS,
  WISH_REWARD,
} from '../entities/followers';
import type { Follower } from '../entities/followers';
import { getFollowerLook } from '../entities/appearance';
import type { FollowerLookPatch } from '../entities/appearance';
import { POWER_DEFS } from '../powers/powers';
import type { PowerType } from '../powers/powers';
import type { SunReward } from '../powers/rewards';
import { GameRenderer } from '../render/GameRenderer';
import type { RenderState } from '../render/GameRenderer';
import type { InfoSource, SimEvent } from '../systems/SimContext';
import { Simulation } from '../systems/Simulation';
import { SaveManager } from '../storage/SaveManager';
import {
  SaveError,
  createSaveData,
  parseSaveJson,
  restoreStateFromSave,
} from '../storage/schema';
import type { SaveCamera, SaveData } from '../storage/schema';
import { Hud } from '../ui/Hud';
import type { DebugStats, HudActions, HudResources, InfoView, TrayCardState } from '../ui/Hud';
import { tileCenterAngle, tileIndexAtAngle, wrapAngle, wrapPositive } from '../world/arc';
import { DEFAULT_WORLD_SEED, PLANT_LABELS, TERRAIN_INFO } from '../world/terrain';
import type { TerrainAction } from '../world/terrain';

const BUILDING_SWATCHES: Record<BuildingType, string> = {
  altar: 'linear-gradient(140deg, #9fe9df, #2f9d94)',
  farm: 'linear-gradient(140deg, #f3d67a, #b8843f)',
  orchard: 'linear-gradient(140deg, #a8d67a, #e8785a)',
  house: 'linear-gradient(140deg, #ffd8b8, #e8785a)',
  watchtower: 'linear-gradient(140deg, #d7dde2, #7c8b99)',
  campfire: 'linear-gradient(140deg, #ffd27a, #e8613a)',
  fountain: 'linear-gradient(140deg, #bfe8ff, #3f95db)',
  totem: 'linear-gradient(140deg, #d9a86c, #8a5a3a)',
  dock: 'linear-gradient(140deg, #d9c39a, #4f8fd9)',
  playground: 'linear-gradient(140deg, #ffe08a, #f08a6c)',
  crystal: 'linear-gradient(140deg, #d6c2ff, #7a5fe0)',
  windmill: 'linear-gradient(140deg, #fff2c9, #d98b4a)',
};

const TILE_STATUS_LABELS = {
  fire: '燃燒中',
  building: '建築用地',
  wet: '濕潤',
  sunlit: '日照中',
};

interface DragStateBase {
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  pointerType: string;
  moved: boolean;
}

interface FollowerDragState extends DragStateBase {
  kind: 'follower';
  followerId: number;
}

interface BuildingDragState extends DragStateBase {
  kind: 'building';
  buildingId: number;
  tileIndex: number;
}

export class Game {
  private readonly view: PlanetViewController;
  private readonly renderer: GameRenderer;
  private readonly hud: Hud;
  private readonly audio: AudioSynth;
  private readonly saveManager = new SaveManager();
  private readonly input: InputRouter;
  private readonly loop: GameLoop;
  private readonly resizeObserver: ResizeObserver;
  private simulation: Simulation;

  private activeTool: Tool = { kind: 'move' };
  private trayOpen = false;
  private selection: Selection = null;
  private hover: InfoSource | null = null;
  private hoverKey = '';
  private preview: ToolPreview | null = null;
  private dragState: FollowerDragState | BuildingDragState | null = null;
  private currentInfoSource: InfoSource | null = null;
  private debugVisible = false;
  private uiTimer = 0;
  private autosaveTimer = 0;
  private disposed = false;

  private readonly hudActions: HudActions = {
    onSelectTool: (tool) => this.selectTool(tool),
    onToggleBuildTray: () => this.toggleBuildTray(),
    onZoomIn: () => this.zoomBy(1.22),
    onZoomOut: () => this.zoomBy(0.82),
    onResetView: () => {
      this.view.resetView();
      this.audio.play('ui');
    },
    onToggleMute: () => this.toggleMute(),
    onOpenMenu: () => {
      this.audio.play('ui');
      this.hud.showMenu({ lastSavedAt: this.saveManager.getLastSavedAt() });
    },
    onCloseMenu: () => this.hud.hideMenu(),
    onMenuExport: () => this.exportSave(),
    onMenuImportFile: (file) => {
      void this.importSaveFile(file);
    },
    onMenuReset: () => this.resetWorld(),
    onMenuToggleDebug: () => {
      this.hud.hideMenu();
      this.setDebugVisible(!this.debugVisible);
    },
    onUpgradeBuilding: (buildingId) => this.upgradeBuilding(buildingId),
    onRemoveBuilding: (buildingId) => this.removeBuilding(buildingId),
    onRenameFollower: (followerId, name) => this.renameFollower(followerId, name),
    onCustomizeFollower: (followerId, patch) => this.customizeFollower(followerId, patch),
    onDebugFillMana: () => {
      this.simulation.resources.fillMana();
      this.hud.toast('魔力已補滿', 'good');
      this.refreshHud(true);
    },
    onDebugAddFaith: () => {
      this.simulation.resources.addFaith(50);
      this.hud.toast('信仰 +50', 'good');
      this.refreshHud(true);
    },
    onDebugSpawnFollower: () => {
      const follower = this.simulation.debugSpawnFollower();
      this.hud.toast(`已生成信徒：${follower.name}`, 'good');
      this.refreshHud(true);
    },
    onDebugClose: () => this.setDebugVisible(false),
  };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
  ) {
    this.view = new PlanetViewController();
    const initialRect = canvas.getBoundingClientRect();
    this.view.resize(initialRect.width || window.innerWidth, initialRect.height || window.innerHeight);
    this.renderer = new GameRenderer(canvas, this.view);
    this.handleResize();

    const loaded = this.saveManager.load();
    if (loaded) {
      this.audio = new AudioSynth(loaded.settings.muted);
      this.simulation = new Simulation(
        loaded.seed,
        this.view,
        this.handleSimEvent,
        restoreStateFromSave(loaded),
      );
      this.view.setPose(loaded.camera.angle, loaded.camera.zoomFactor);
    } else {
      this.audio = new AudioSynth(false);
      this.simulation = new Simulation(DEFAULT_WORLD_SEED, this.view, this.handleSimEvent);
    }

    this.hud = new Hud(uiRoot, this.hudActions);
    this.hud.setMuted(this.simulation.state.settings.muted);
    this.input = new InputRouter(canvas, this.view, {
      onHover: this.handleHover,
      onHoverEnd: this.handleHoverEnd,
      onTap: this.handleTap,
      onGrabStart: this.handleGrabStart,
      onGrabMove: this.handleGrabMove,
      onGrabEnd: this.handleGrabEnd,
    });
    this.loop = new GameLoop(this.frame);

    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(canvas);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('pointerdown', this.handleFirstGesture, { capture: true, once: true });
    window.addEventListener('keydown', this.handleFirstGesture, { capture: true, once: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('pagehide', this.handlePageHide);

    this.refreshHud(true);

    if (loaded) {
      this.hud.toast('已載入上次的星球存檔', 'good');
    } else if (this.saveManager.lastError) {
      this.hud.toast('本機存檔讀取失敗，已開始新世界', 'warn');
    } else {
      this.hud.toast('歡迎，牧語者！中間的青色水晶祭台就是神壇，上方有「神壇」標示', 'info');
    }
  }

  start(): void {
    this.loop.start();
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.saveNow(false);
    this.loop.stop();
    this.input.dispose();
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('pointerdown', this.handleFirstGesture, true);
    window.removeEventListener('keydown', this.handleFirstGesture, true);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pagehide', this.handlePageHide);
    this.hud.dispose();
  }

  private frame = (dt: number, elapsed: number): void => {
    const drag = this.dragState;
    if (drag && drag.moved) {
      this.view.rotateBy(dragEdgePan(drag.lastX, this.view.width, dt));
    }
    this.view.update(dt);
    if (drag && drag.moved) {
      this.applyDragTarget(drag);
    }
    this.simulation.update(dt);
    this.autosaveTimer += dt;
    if (this.autosaveTimer >= 10) {
      this.autosaveTimer = 0;
      this.saveNow(false);
    }
    this.uiTimer += dt;
    if (this.uiTimer >= 0.2) {
      this.uiTimer = 0;
      this.refreshHud(false);
    }
    this.renderer.draw(this.simulation, this.renderState(), dt, elapsed);
  };

  private renderState(): RenderState {
    const drag = this.dragState;
    let buildingDrag: RenderState['buildingDrag'] = null;
    if (drag && drag.kind === 'building' && drag.moved) {
      const building = this.simulation.buildings.getById(drag.buildingId);
      if (building) {
        const check = this.simulation.buildings.canMove(building.id, drag.tileIndex);
        buildingDrag = {
          buildingId: building.id,
          tileIndex: drag.tileIndex,
          valid: check.ok,
          reason: check.reason,
        };
      }
    }
    return {
      selection: this.selection,
      hover: this.hover,
      preview: this.preview,
      activeTool: this.activeTool,
      buildingDrag,
    };
  }

  private handleResize = (): void => {
    if (this.disposed) {
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    const width = rect.width || window.innerWidth;
    const height = rect.height || window.innerHeight;
    if (width <= 0 || height <= 0) {
      return;
    }
    this.view.resize(width, height);
    this.renderer.resize(width, height, Math.min(window.devicePixelRatio || 1, 2));
  };

  private handleFirstGesture = (): void => {
    this.audio.unlock();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.saveNow(false);
    }
  };

  private handlePageHide = (): void => {
    this.saveNow(false);
  };

  private handleSimEvent = (event: SimEvent): void => {
    switch (event.type) {
      case 'sound':
        this.audio?.play(event.name, event.variant);
        this.refreshHud(true);
        break;
      case 'toast':
        this.hud?.toast(event.message, event.tone ?? 'info');
        this.refreshHud(true);
        break;
      case 'shake':
        this.view.addShake(event.strength);
        break;
      case 'unlock': {
        const def = BUILDING_DEFS[event.building];
        this.hud?.toast(`解鎖新建築：${def.name}！`, 'good');
        this.audio?.play('unlock');
        this.refreshTray();
        break;
      }
      case 'building-changed':
        this.refreshTray();
        this.refreshHud(true);
        break;
      default:
        break;
    }
  };

  private zoomBy(factor: number): void {
    this.view.zoomBy(factor);
    this.audio.play('ui');
  }

  private toggleMute(): void {
    const next = !this.simulation.state.settings.muted;
    this.simulation.state.settings.muted = next;
    this.audio.setMuted(next);
    this.audio.unlock();
    this.hud.setMuted(next);
    if (!next) {
      this.audio.play('ui');
    }
    this.saveNow(false);
  }

  private setDebugVisible(visible: boolean): void {
    this.debugVisible = visible;
    this.hud.setDebugVisible(visible);
    if (visible) {
      this.refreshDebugStats();
    }
  }

  private refreshDebugStats(): void {
    const state = this.simulation.state;
    const stats: DebugStats = {
      fps: this.loop ? this.loop.fps : 60,
      followers: state.followers.length,
      buildings: state.buildings.length,
      effects: state.effects.length,
      particles: this.simulation.particles.particles.length,
    };
    this.hud.setDebugStats(stats);
  }

  private refreshTray(): void {
    const state = this.simulation.state;
    const cards: TrayCardState[] = BUILDABLE_TYPES.map((type) => {
      const def = BUILDING_DEFS[type];
      const unlock = getUnlockStatus(type, state);
      return {
        type,
        unlocked: unlock.unlocked,
        reason: unlock.reason,
        cost: def.cost,
        affordable: state.resources.faith + 1e-6 >= def.cost,
      };
    });
    this.hud.setTrayCards(cards);
  }

  private refreshHud(force: boolean): void {
    const state = this.simulation.state;
    const resources: HudResources = {
      mana: state.resources.mana,
      manaMax: state.resources.manaMax,
      faith: state.resources.faith,
      population: state.followers.length,
      populationCap: getPopulationCap(state.buildings),
    };
    this.hud.setResources(resources);
    if (this.trayOpen || force) {
      this.refreshTray();
    }
    if (this.activeTool.kind === 'move' && !this.trayOpen) {
      this.hud.setInfo(this.buildInfoView(this.currentInfoSource));
    }
    if (this.debugVisible) {
      this.refreshDebugStats();
    }
  }

  private selectTool(tool: Tool): void {
    if (
      tool.kind === 'power' &&
      this.activeTool.kind === 'power' &&
      this.activeTool.power === tool.power &&
      !this.trayOpen
    ) {
      this.selectTool({ kind: 'move' });
      return;
    }
    if (
      tool.kind === 'terrain' &&
      this.activeTool.kind === 'terrain' &&
      this.activeTool.action === tool.action &&
      !this.trayOpen
    ) {
      this.selectTool({ kind: 'move' });
      return;
    }
    if (tool.kind === 'build') {
      const unlock = getUnlockStatus(tool.building, this.simulation.state);
      if (!unlock.unlocked) {
        this.hud.toast(unlock.reason, 'warn');
        this.audio.play('error');
        return;
      }
    }

    this.activeTool = tool;
    this.preview = null;
    this.hover = null;
    this.hoverKey = '';
    this.trayOpen = false;
    this.input.setToolHandler(this.createToolHandler(tool));
    this.hud.setTool(tool);
    this.hud.setTrayOpen(false);
    this.audio.play('ui');

    if (tool.kind === 'move') {
      this.restoreInfoView();
    } else {
      this.currentInfoSource = null;
      this.hud.setInfo(null);
    }
    this.refreshTray();
  }

  private toggleBuildTray(): void {
    if (this.trayOpen) {
      if (this.activeTool.kind === 'build') {
        this.selectTool({ kind: 'move' });
      } else {
        this.trayOpen = false;
        this.hud.setTrayOpen(false);
        this.audio.play('ui');
        this.restoreInfoView();
      }
      return;
    }

    this.activeTool = { kind: 'move' };
    this.input.setToolHandler(null);
    this.preview = null;
    this.hover = null;
    this.hoverKey = '';
    this.trayOpen = true;
    this.currentInfoSource = null;
    this.hud.setTool(this.activeTool);
    this.hud.setTrayOpen(true);
    this.hud.setInfo(null);
    this.audio.play('ui');
    this.refreshTray();
  }

  private createToolHandler(tool: Tool): SurfaceToolHandler | null {
    if (tool.kind === 'move') {
      return null;
    }
    if (tool.kind === 'power') {
      return this.createPowerHandler(tool.power);
    }
    if (tool.kind === 'terrain') {
      return this.createTerrainHandler(tool.action);
    }
    return this.createBuildHandler(tool.building);
  }

  private createTerrainHandler(action: TerrainAction): SurfaceToolHandler {
    return {
      onStart: (pointer: SurfacePointer) => {
        if (this.tryCollectRewardAt(pointer.clientX, pointer.clientY)) {
          this.preview = null;
          return;
        }
        const angle = this.clientXToAngle(pointer.clientX);
        const tileIndex = tileIndexAtAngle(angle);
        const result = this.simulation.shapeTerrain(action, tileIndex);
        if (result.ok) {
          this.preview = null;
          this.hoverKey = '';
          this.refreshHud(true);
        } else {
          this.hud.toast(result.reason, 'warn');
          this.audio.play('error');
          this.preview = this.terrainPreview(action, tileIndex);
        }
      },
      onMove: (pointer: SurfacePointer) => {
        const angle = this.clientXToAngle(pointer.clientX);
        this.preview = this.terrainPreview(action, tileIndexAtAngle(angle));
      },
      onEnd: () => {
        this.preview = null;
      },
      onCancel: () => {
        this.preview = null;
      },
    };
  }

  private createPowerHandler(power: PowerType): SurfaceToolHandler {
    let castId: number | null = null;
    let castPointerId: number | null = null;

    return {
      onStart: (pointer: SurfacePointer) => {
        if (this.tryCollectRewardAt(pointer.clientX, pointer.clientY)) {
          this.preview = null;
          return;
        }
        const angle = this.clientXToAngle(pointer.clientX);
        if (power === 'lightning') {
          this.simulation.powers.cast('lightning', angle);
          this.preview = null;
          this.hoverKey = '';
          return;
        }
        const effect = this.simulation.powers.cast(power, angle);
        if (effect) {
          castId = effect.id;
          castPointerId = pointer.pointerId;
          this.preview = null;
        }
      },
      onMove: (pointer: SurfacePointer) => {
        if (castId !== null && castPointerId === pointer.pointerId) {
          this.simulation.powers.moveEffect(castId, this.clientXToAngle(pointer.clientX));
        }
      },
      onEnd: (pointer: SurfacePointer) => {
        if (castPointerId === pointer.pointerId) {
          castId = null;
          castPointerId = null;
        }
        this.preview = null;
      },
      onCancel: () => {
        castId = null;
        castPointerId = null;
        this.preview = null;
      },
    };
  }

  private createBuildHandler(building: BuildingType): SurfaceToolHandler {
    return {
      onStart: (pointer: SurfacePointer) => {
        if (this.tryCollectRewardAt(pointer.clientX, pointer.clientY)) {
          this.preview = null;
          return;
        }
        const angle = this.clientXToAngle(pointer.clientX);
        const tileIndex = tileIndexAtAngle(angle);
        const result = this.simulation.buildings.place(building, tileIndex);
        if (result.ok) {
          this.preview = null;
          this.hoverKey = '';
          this.refreshHud(true);
        } else {
          this.hud.toast(result.reason, 'warn');
          this.audio.play('error');
          this.preview = this.buildPreview(building, tileIndex);
        }
      },
      onMove: (pointer: SurfacePointer) => {
        const angle = this.clientXToAngle(pointer.clientX);
        this.preview = this.buildPreview(building, tileIndexAtAngle(angle));
      },
      onEnd: () => {
        this.preview = null;
      },
      onCancel: () => {
        this.preview = null;
      },
    };
  }

  private rewardAtLocal(localX: number, localY: number): SunReward | null {
    const radius = Math.max(26, 36 * this.view.zoom);
    const time = this.loop ? this.loop.time : 0;
    for (let index = this.simulation.rewards.length - 1; index >= 0; index -= 1) {
      const reward = this.simulation.rewards[index];
      const point = this.view.surfacePoint(reward.angle, reward.altitude);
      const bob = Math.sin(time * 2.6 + reward.wobble) * 5;
      if (Math.hypot(localX - point.x, localY - (point.y + bob)) <= radius) {
        return reward;
      }
    }
    return null;
  }

  private tryCollectRewardAt(clientX: number, clientY: number): boolean {
    const local = this.clientToLocal(clientX, clientY);
    const reward = this.rewardAtLocal(local.x, local.y);
    if (!reward) {
      return false;
    }
    const collected = this.simulation.collectReward(reward.id);
    if (!collected) {
      return false;
    }
    this.refreshHud(true);
    return true;
  }

  private clientToLocal(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  private clientXToAngle(clientX: number): number {
    const local = this.clientToLocal(clientX, 0);
    return this.view.screenToAngle(local.x);
  }

  private powerPreview(power: PowerType, angle: number): ToolPreview {
    const def = POWER_DEFS[power];
    return {
      kind: 'power',
      angle: wrapPositive(angle),
      tileIndex: tileIndexAtAngle(angle),
      powerType: power,
      radiusTiles: def.radiusTiles,
      valid: true,
      reason: '',
    };
  }

  private buildPreview(building: BuildingType, tileIndex: number): ToolPreview {
    const check = this.simulation.buildings.canPlace(building, tileIndex);
    return {
      kind: 'build',
      angle: tileCenterAngle(tileIndex),
      tileIndex,
      buildingType: building,
      radiusTiles: 0.5,
      valid: check.ok,
      reason: check.reason,
    };
  }

  private terrainPreview(action: TerrainAction, tileIndex: number): ToolPreview {
    const check = this.simulation.canShapeTerrain(action, tileIndex);
    return {
      kind: 'terrain',
      angle: tileCenterAngle(tileIndex),
      tileIndex,
      terrainAction: action,
      radiusTiles: 0.5,
      valid: check.ok,
      reason: check.reason,
    };
  }

  private handleHover = (clientX: number, clientY: number, pointerType: string): void => {
    const local = this.clientToLocal(clientX, clientY);
    if (this.activeTool.kind !== 'move') {
      if (pointerType === 'touch') {
        return;
      }
      const angle = this.view.screenToAngle(local.x);
      const tileIndex = tileIndexAtAngle(angle);
      this.preview = isPowerTool(this.activeTool)
        ? this.powerPreview(this.activeTool.power, angle)
        : isBuildTool(this.activeTool)
          ? this.buildPreview(this.activeTool.building, tileIndex)
          : isTerrainTool(this.activeTool)
            ? this.terrainPreview(this.activeTool.action, tileIndex)
            : null;
      return;
    }

    const hit = this.hitTest(local.x, local.y);
    const key = this.sourceKey(hit);
    if (key === this.hoverKey) {
      return;
    }
    this.hoverKey = key;
    this.hover = hit;
    this.currentInfoSource = hit ?? this.selectionToSource(this.selection);
    this.hud.setInfo(this.buildInfoView(this.currentInfoSource));
  };

  private handleHoverEnd = (): void => {
    if (this.activeTool.kind !== 'move') {
      this.preview = null;
      return;
    }
    this.hoverKey = '';
    this.hover = null;
    this.restoreInfoView();
  };

  private handleTap = (clientX: number, clientY: number): void => {
    if (this.tryCollectRewardAt(clientX, clientY)) {
      this.hoverKey = '';
      this.hover = null;
      return;
    }
    const local = this.clientToLocal(clientX, clientY);
    const hit = this.hitTest(local.x, local.y);
    this.hoverKey = '';
    this.hover = null;
    this.selection = this.sourceToSelection(hit);
    this.currentInfoSource = this.selectionToSource(this.selection);
    this.audio.play('select');
    this.hud.setInfo(this.buildInfoView(this.currentInfoSource));
  };

  private handleGrabStart = (clientX: number, clientY: number, pointerType: string): boolean => {
    if (this.activeTool.kind !== 'move' || this.trayOpen) {
      return false;
    }
    if (this.tryCollectRewardAt(clientX, clientY)) {
      this.hoverKey = '';
      this.hover = null;
      return true;
    }
    const local = this.clientToLocal(clientX, clientY);
    const follower = this.followerAtLocal(local.x, local.y);
    if (follower) {
      this.dragState = {
        kind: 'follower',
        followerId: follower.id,
        startX: local.x,
        startY: local.y,
        lastX: local.x,
        lastY: local.y,
        pointerType,
        moved: false,
      };
      this.hoverKey = '';
      this.hover = null;
      return true;
    }
    const building = this.buildingAtLocal(local.x, local.y);
    if (building) {
      this.dragState = {
        kind: 'building',
        buildingId: building.id,
        startX: local.x,
        startY: local.y,
        lastX: local.x,
        lastY: local.y,
        pointerType,
        moved: false,
        tileIndex: building.tileIndex,
      };
      this.hoverKey = '';
      this.hover = null;
      return true;
    }
    return false;
  };

  private handleGrabMove = (clientX: number, clientY: number): void => {
    const drag = this.dragState;
    if (!drag) {
      return;
    }
    const local = this.clientToLocal(clientX, clientY);
    drag.lastX = local.x;
    drag.lastY = local.y;
    if (!drag.moved) {
      const threshold = drag.pointerType === 'touch' ? 8 : 4;
      if (Math.hypot(local.x - drag.startX, local.y - drag.startY) <= threshold) {
        return;
      }
      if (drag.kind === 'follower') {
        drag.moved = true;
        if (!this.simulation.followers.beginDrag(drag.followerId)) {
          this.dragState = null;
          return;
        }
        this.selection = { kind: 'follower', followerId: drag.followerId };
        this.currentInfoSource = {
          kind: 'follower',
          followerId: drag.followerId,
          mode: 'selected',
        };
        this.hud.setInfo(this.buildInfoView(this.currentInfoSource));
        this.audio.play('select');
        this.canvas.classList.add('is-grabbing-follower');
      } else {
        const building = this.simulation.buildings.getById(drag.buildingId);
        if (!building) {
          this.dragState = null;
          return;
        }
        drag.moved = true;
        this.selection = { kind: 'building', buildingId: building.id };
        this.currentInfoSource = {
          kind: 'building',
          buildingId: building.id,
          mode: 'selected',
        };
        this.hud.setInfo(this.buildInfoView(this.currentInfoSource));
        this.audio.play('select');
        this.canvas.classList.add('is-grabbing-building');
      }
    }

    this.applyDragTarget(drag);
  };

  private applyDragTarget(drag: FollowerDragState | BuildingDragState): void {
    if (drag.kind === 'building') {
      drag.tileIndex = tileIndexAtAngle(this.dragAngleAt(drag.lastX));
      return;
    }
    const follower = this.simulation.state.followers.find(
      (item) => item.id === drag.followerId,
    );
    if (!follower || !follower.held) {
      return;
    }
    const pose = followerDragPose(
      this.view,
      (angle) => this.simulation.world.heightAtAngle(angle),
      drag.lastX,
      drag.lastY,
    );
    follower.angle = pose.angle;
    follower.heldLift = pose.lift;
  }

  private dragAngleAt(localX: number): number {
    return this.view.screenToAngle(clamp(localX, 0, this.view.width));
  }

  private handleGrabEnd = (clientX: number, clientY: number, cancelled: boolean): void => {
    const drag = this.dragState;
    this.dragState = null;
    this.canvas.classList.remove('is-grabbing-follower', 'is-grabbing-building');
    if (!drag) {
      return;
    }

    if (drag.kind === 'building') {
      if (!cancelled && drag.moved) {
        const local = this.clientToLocal(clientX, clientY);
        drag.lastX = local.x;
        drag.lastY = local.y;
        this.applyDragTarget(drag);
      }
      this.finishBuildingDrag(drag, cancelled);
      return;
    }

    if (!drag.moved) {
      this.selection = { kind: 'follower', followerId: drag.followerId };
      this.currentInfoSource = {
        kind: 'follower',
        followerId: drag.followerId,
        mode: 'selected',
      };
      this.hoverKey = '';
      this.hover = null;
      this.audio.play('select');
      this.hud.setInfo(this.buildInfoView(this.currentInfoSource));
      return;
    }

    const local = this.clientToLocal(clientX, clientY);
    if (!cancelled) {
      drag.lastX = local.x;
      drag.lastY = local.y;
      this.applyDragTarget(drag);
    }
    const current = this.simulation.state.followers.find(
      (item) => item.id === drag.followerId,
    );
    const angle = current?.angle ?? 0;
    const result = this.simulation.followers.dropFollower(drag.followerId, angle);
    this.audio.play('ui');
    if (!cancelled) {
      if (result.assignment === 'work') {
        const replaced = result.replacedName ? `（接替${result.replacedName}）` : '';
        this.hud.toast(`${result.followerName} 被指派到${result.buildingName}工作${replaced}`, 'good');
      } else if (result.assignment === 'worship') {
        this.hud.toast(`${result.followerName} 前往神壇崇拜`, 'good');
      } else if (result.assignment === 'rest') {
        this.hud.toast(`${result.followerName} 到${result.buildingName}休息`, 'info');
      }
    }
    this.selection = { kind: 'follower', followerId: drag.followerId };
    this.currentInfoSource = {
      kind: 'follower',
      followerId: drag.followerId,
      mode: 'selected',
    };
    this.hoverKey = '';
    this.hover = null;
    this.refreshHud(true);
  };

  private finishBuildingDrag(drag: BuildingDragState, cancelled: boolean): void {
    const building = this.simulation.buildings.getById(drag.buildingId);
    if (!building) {
      return;
    }

    if (!drag.moved) {
      this.selection = { kind: 'building', buildingId: building.id };
      this.currentInfoSource = {
        kind: 'building',
        buildingId: building.id,
        mode: 'selected',
      };
      this.hoverKey = '';
      this.hover = null;
      this.audio.play('select');
      this.hud.setInfo(this.buildInfoView(this.currentInfoSource));
      return;
    }

    if (!cancelled) {
      const targetTile = drag.tileIndex;
      if (targetTile !== building.tileIndex) {
        const result = this.simulation.buildings.move(building.id, targetTile);
        if (result.ok) {
          this.hud.toast(
            `已搬移${BUILDING_DEFS[building.type].name}到地塊 #${String(targetTile).padStart(2, '0')}`,
            'good',
          );
        } else {
          this.hud.toast(result.reason, 'warn');
          this.audio.play('error');
        }
      }
    }

    this.selection = { kind: 'building', buildingId: building.id };
    this.currentInfoSource = {
      kind: 'building',
      buildingId: building.id,
      mode: 'selected',
    };
    this.hoverKey = '';
    this.hover = null;
    this.preview = null;
    this.hud.setInfo(this.buildInfoView(this.currentInfoSource));
    this.refreshHud(true);
  }

  private followerAtLocal(localX: number, localY: number): Follower | null {
    const sim = this.simulation;
    const zoom = this.view.zoom;
    for (let index = sim.state.followers.length - 1; index >= 0; index -= 1) {
      const follower = sim.state.followers[index];
      const altitude =
        sim.world.heightAtAngle(follower.angle) + 26 + (follower.held ? follower.heldLift : 0);
      const t = this.view.localTransform(follower.angle, altitude);
      const radius = Math.max(20, 28 * zoom);
      if (Math.hypot(localX - t.x, localY - t.y) <= radius) {
        return follower;
      }
    }
    return null;
  }

  private buildingAtLocal(localX: number, localY: number): Building | null {
    const sim = this.simulation;
    const zoom = this.view.zoom;
    const sorted = [...sim.state.buildings].sort((a, b) => {
      const alphaA = wrapAngle(tileCenterAngle(a.tileIndex) - this.view.angle);
      const alphaB = wrapAngle(tileCenterAngle(b.tileIndex) - this.view.angle);
      return alphaA - alphaB;
    });
    for (let index = sorted.length - 1; index >= 0; index -= 1) {
      const building = sorted[index];
      const def = BUILDING_DEFS[building.type];
      const center = tileCenterAngle(building.tileIndex);
      const altitude = sim.world.heightAtAngle(center) + def.hitHeight * 0.45;
      const t = this.view.localTransform(center, altitude);
      const halfWidth = Math.max(28, 46 * zoom);
      const halfHeight = Math.max(24, def.hitHeight * 0.55 * zoom);
      if (Math.abs(localX - t.x) <= halfWidth && Math.abs(localY - t.y) <= halfHeight) {
        return building;
      }
    }
    return null;
  }

  private restoreInfoView(): void {
    this.hover = null;
    this.hoverKey = '';
    this.currentInfoSource = this.selectionToSource(this.selection);
    this.hud.setInfo(this.buildInfoView(this.currentInfoSource));
  }

  private sourceKey(source: InfoSource | null): string {
    if (!source) {
      return 'none';
    }
    if (source.kind === 'tile') {
      return `t:${source.tileIndex}`;
    }
    if (source.kind === 'building') {
      return `b:${source.buildingId}`;
    }
    return `f:${source.followerId}`;
  }

  private sourceToSelection(source: InfoSource | null): Selection {
    if (!source) {
      return null;
    }
    if (source.kind === 'tile') {
      return { kind: 'tile', tileIndex: source.tileIndex };
    }
    if (source.kind === 'building') {
      return { kind: 'building', buildingId: source.buildingId };
    }
    return { kind: 'follower', followerId: source.followerId };
  }

  private selectionToSource(selection: Selection): InfoSource | null {
    if (!selection) {
      return null;
    }
    if (selection.kind === 'tile') {
      return { kind: 'tile', tileIndex: selection.tileIndex, mode: 'selected' };
    }
    if (selection.kind === 'building') {
      return { kind: 'building', buildingId: selection.buildingId, mode: 'selected' };
    }
    return { kind: 'follower', followerId: selection.followerId, mode: 'selected' };
  }

  private hitTest(localX: number, localY: number): InfoSource | null {
    const follower = this.followerAtLocal(localX, localY);
    if (follower) {
      return { kind: 'follower', followerId: follower.id, mode: 'hover' };
    }

    const building = this.buildingAtLocal(localX, localY);
    if (building) {
      return { kind: 'building', buildingId: building.id, mode: 'hover' };
    }

    const angle = this.view.screenToAngle(localX);
    return { kind: 'tile', tileIndex: tileIndexAtAngle(angle), mode: 'hover' };
  }

  private buildInfoView(source: InfoSource | null): InfoView | null {
    if (!source) {
      return null;
    }
    const sim = this.simulation;
    const state = sim.state;

    if (source.kind === 'tile') {
      const tile = sim.world.getTile(source.tileIndex);
      const info = TERRAIN_INFO[tile.terrain];
      const degrees = (tileCenterAngle(tile.index) * RAD_TO_DEG) % 360;
      let status = '平靜';
      if (tile.fire > 0) {
        status = TILE_STATUS_LABELS.fire;
      } else if (tile.buildingId !== null) {
        status = TILE_STATUS_LABELS.building;
      } else if (tile.wet > 0.3) {
        status = TILE_STATUS_LABELS.wet;
      } else if (tile.sunlit > 0.3) {
        status = TILE_STATUS_LABELS.sunlit;
      }
      const plantLabel =
        tile.plant === 'none'
          ? '無'
          : `${PLANT_LABELS[tile.plant]} ${Math.round(tile.plantGrowth * 100)}%`;
      return {
        kind: 'tile',
        eyebrow: '地塊資訊',
        mode: source.mode,
        title: info.label,
        subtitle: `地塊 #${String(tile.index).padStart(2, '0')} · ${degrees.toFixed(0)}°`,
        description: info.description,
        swatch: `linear-gradient(140deg, ${info.accent}, ${info.color})`,
        stats: [
          ['濕度', `${Math.round(tile.moisture * 100)}%`],
          ['植被', plantLabel],
          ['狀態', status],
          ['可建造', info.buildable ? '是' : '否'],
        ],
      };
    }

    if (source.kind === 'building') {
      const building = sim.buildings.getById(source.buildingId);
      if (!building) {
        return null;
      }
      const def = BUILDING_DEFS[building.type];
      const center = tileCenterAngle(building.tileIndex);
      const upgradeCost = getUpgradeCost(def, building.level);
      const altar = sim.buildings.getAltar();
      const blockedByAltar =
        building.type !== 'altar' &&
        upgradeCost !== null &&
        (altar?.level ?? 0) < building.level + 1;
      let stats: Array<[string, string]>;
      if (building.type === 'altar' || building.type === 'totem') {
        const worshipers = sim.followers.countWorshipers(building.id);
        const slots = levelValue(def.worshipSlots, building.level, 2);
        const faithRate =
          levelValue(def.faithPerWorshipper, building.level, 0.02) * worshipers;
        const manaRate =
          levelValue(def.manaPerWorshipper, building.level, 0.06) * worshipers;
        stats = [
          ['崇拜者', `${worshipers} / ${slots}`],
          ['信仰產出', `+${faithRate.toFixed(2)} / 秒`],
          ['魔力加成', `+${manaRate.toFixed(2)} / 秒`],
          building.type === 'altar'
            ? ['魔力上限', `${Math.round(state.resources.manaMax)}`]
            : ['等級', `Lv.${building.level} / ${def.maxLevel}`],
        ];
      } else if (
        building.type === 'farm' ||
        building.type === 'orchard' ||
        building.type === 'dock'
      ) {
        const active = sim.buildings.getActiveWorkers(building.id).length;
        const assigned = sim.buildings.getAssignedWorkers(building.id).length;
        const slots = levelValue(def.workerSlots, building.level, 1);
        const baseYield = levelValue(def.harvestFaith, building.level, 5);
        const bonus = sim.buildings.getHarvestBonusAt(center);
        const yieldAmount = Math.round(baseYield * (1 + bonus));
        const hasWater =
          building.type !== 'dock' || sim.world.hasWaterAdjacent(building.tileIndex);
        const workingLabel = active > 0 && hasWater ? '・工作中' : '';
        if (building.type === 'dock') {
          stats = [
            ['漁獲', `${Math.round(building.crop * 100)}%`],
            ['水源', hasWater ? '有' : '無（需緊鄰水域）'],
            ['漁夫', `${assigned} / ${slots}${workingLabel}`],
            ['收成', `+${yieldAmount} 信仰`],
          ];
        } else {
          stats = [
            ['作物', `${Math.round(building.crop * 100)}%`],
            ['能量', `${Math.round(building.power * 100)}%`],
            ['工人', `${assigned} / ${slots}${workingLabel}`],
            ['收成', `+${yieldAmount} 信仰`],
          ];
        }
      } else if (building.type === 'house') {
        const cap = levelValue(def.popCapBonus, building.level, 2);
        stats = [
          ['人口上限', `+${cap}`],
          ['等級', `Lv.${building.level} / ${def.maxLevel}`],
          ['類型', '居住'],
          ['狀態', building.blessTimer > 0 ? '祝福中' : '運作中'],
        ];
      } else if (building.type === 'watchtower') {
        const radius = levelValue(def.calmRadius, building.level, 5);
        const bonus = Math.round(levelValue(def.harvestBonus, building.level, 0.1) * 100);
        stats = [
          ['安撫半徑', `${radius} 格`],
          ['收成加成', `+${bonus}%`],
          ['等級', `Lv.${building.level} / ${def.maxLevel}`],
          ['類型', '守護'],
        ];
      } else if (building.type === 'fountain') {
        const raining = sim.buildings.isRainingAt(center);
        const radiusScale = raining ? (def.rainRadiusMultiplier ?? 1) : 1;
        const boostScale = raining ? (def.rainBoostMultiplier ?? 1) : 1;
        const radius = levelValue(def.auraRadius, building.level, 2.5) * radiusScale;
        const refresh = levelValue(def.refreshPerSec, building.level, 0.7) * boostScale;
        const restBoost =
          1 + (levelValue(def.restBoost, building.level, 1.25) - 1) * boostScale;
        stats = [
          ['半徑', `${radius.toFixed(1)} 格`],
          ['體力回復', `+${refresh.toFixed(1)} / 秒`],
          ['休息加成', `×${restBoost.toFixed(2)}`],
          ['天氣', raining ? '降雨加成中' : '晴朗'],
        ];
      } else if (building.type === 'playground') {
        const radius = levelValue(def.auraRadius, building.level, 2.5);
        const wishBoost = Math.round(levelValue(def.wishBoost, building.level, 0.8) * 100);
        const energy = levelValue(def.playEnergy, building.level, 1.4);
        const slots = levelValue(def.playSlots, building.level, 2);
        const players = sim.buildings.countPlaygroundVisitors(building.id);
        stats = [
          ['半徑', `${radius.toFixed(1)} 格`],
          ['願望加速', `+${wishBoost}%`],
          ['體力回復', `+${energy.toFixed(1)} / 秒`],
          ['玩耍人數', `${players} / ${slots}`],
        ];
      } else if (building.type === 'crystal') {
        const manaRate = levelValue(def.manaRegenPerSec, building.level, 0.3);
        stats = [
          ['魔力回復', `+${manaRate.toFixed(2)} / 秒`],
          ['等級', `Lv.${building.level} / ${def.maxLevel}`],
          ['類型', '魔力增幅'],
          ['狀態', '閃耀中'],
        ];
      } else if (building.type === 'windmill') {
        const interval = levelValue(def.intervalSec, building.level, 14);
        const yieldAmount = Math.round(levelValue(def.faithPerInterval, building.level, 1));
        stats = [
          ['信仰進度', `${Math.round(building.crop * 100)}%`],
          ['產出間隔', `${interval} 秒`],
          ['每次產出', `+${yieldAmount} 信仰`],
          ['平均產出', `+${(yieldAmount / interval).toFixed(2)} / 秒`],
        ];
      } else {
        const radius = levelValue(def.auraRadius, building.level, 2.5);
        const wishBoost = Math.round(levelValue(def.wishBoost, building.level, 0.5) * 100);
        const recovery = levelValue(def.restRecovery, building.level, 12);
        const cozySlots = levelValue(def.cozySlots, building.level, 2);
        const visitors = sim.buildings.countCampfireVisitors(building.id);
        stats = [
          ['半徑', `${radius.toFixed(1)} 格`],
          ['願望加速', `+${wishBoost}%`],
          ['休息回復', `${recovery} / 秒`],
          ['圍爐人數', `${visitors} / ${cozySlots}`],
        ];
      }

      return {
        kind: 'building',
        eyebrow: '建築資訊',
        mode: source.mode,
        title: def.name,
        subtitle: `Lv.${building.level} / ${def.maxLevel} · 地塊 #${String(building.tileIndex).padStart(2, '0')}`,
        description: def.description,
        swatch: BUILDING_SWATCHES[building.type],
        stats,
        upgrade: {
          buildingId: building.id,
          maxed: upgradeCost === null,
          blocked: blockedByAltar,
          canAfford:
            upgradeCost !== null &&
            !blockedByAltar &&
            state.resources.faith + 1e-6 >= upgradeCost,
          label:
            upgradeCost === null
              ? '已達最高等級'
              : blockedByAltar
                ? `需要神壇 Lv.${building.level + 1}`
                : `升級至 Lv.${building.level + 1}（${upgradeCost} 信仰）`,
        },
        remove:
          source.mode === 'selected' && building.type !== 'altar'
            ? {
                buildingId: building.id,
                label: `移除（退還 ${getRemoveRefund(def, building.level)} 信仰）`,
              }
            : undefined,
      };
    }

    const follower = state.followers.find((item) => item.id === source.followerId);
    if (!follower) {
      return null;
    }
    const job =
      follower.jobId !== null
        ? (() => {
            const building = sim.buildings.getById(follower.jobId);
            return building ? BUILDING_DEFS[building.type].name : '自由';
          })()
        : '自由';
    const wishLabel = follower.wish
      ? WISH_LABELS[follower.wish]
      : follower.wishCooldown > 0
        ? `等待中（${Math.ceil(follower.wishCooldown)} 秒）`
        : '無';
    const stateLabel = follower.held ? '被抓著' : STATE_LABELS[follower.state];
    const moving = !follower.arrived && follower.targetAngle !== null ? '（移動中）' : '';
    let description = '在星球上生活，會自動找工作、崇拜與散步。';
    if (follower.held) {
      description =
        '被你抓在半空中！放到農田、果園或漁港會指派工作，放到神壇或圖騰會去崇拜，放到民居、噴泉或營火會休息。';
    } else if (follower.blessedTimer > 0) {
      description = '沐浴在祝福中，工作速度提升，散發著金色光芒。';
    } else if (follower.state === FollowerState.Flee) {
      description = '被閃電嚇到了，正逃向安全的地方！';
    } else if (follower.wish) {
      description = `頭上的氣泡是願望「${WISH_LABELS[follower.wish]}」，在附近施放對應神蹟可獲得 ${WISH_REWARD} 信仰。`;
    } else if (follower.state === FollowerState.Work) {
      description = '正在辛勤工作；降雨或日照能為農田補充能量，漁港則需要緊鄰水域。';
    } else if (follower.state === FollowerState.Worship) {
      description = '正在崇拜，持續產生信仰並加快魔力回復。';
    } else if (follower.state === FollowerState.Cozy) {
      description = '正在營火旁圍爐取暖，暖呼呼地放鬆，願望冷卻加快。';
    } else if (follower.state === FollowerState.Play) {
      description = '在遊樂場開心地溜滑梯、盪鞦韆，體力快速恢復，願望冷卻也加快了！';
    } else if (follower.state === FollowerState.Rest) {
      description = '正在休息恢復體力；在噴泉旁休息更有效率，下雨時效果加倍。';
    }

    const outfit = OUTFIT_COLORS[follower.outfit] ?? '#e8785a';
    return {
      kind: 'follower',
      eyebrow: '信徒資訊',
      mode: source.mode,
      title: follower.name,
      subtitle: `信徒 #${follower.id} · ${stateLabel}`,
      description,
      swatch: `linear-gradient(140deg, #fff3d6, ${outfit})`,
      stats: [
        ['狀態', `${stateLabel}${moving}`],
        ['能量', `${Math.round(follower.energy)}%`],
        ['願望', wishLabel],
        ['工作', job],
      ],
      rename:
        source.mode === 'selected'
          ? { followerId: follower.id, name: follower.name }
          : undefined,
      look:
        source.mode === 'selected'
          ? {
              followerId: follower.id,
              name: follower.name,
              look: getFollowerLook(follower),
            }
          : undefined,
    };
  }

  private upgradeBuilding(buildingId: number): void {
    const result = this.simulation.buildings.upgrade(buildingId);
    if (!result.ok) {
      this.hud.toast(result.reason, 'warn');
      this.audio.play('error');
    }
    this.refreshHud(true);
  }

  private removeBuilding(buildingId: number): void {
    const result = this.simulation.buildings.remove(buildingId);
    if (!result.ok) {
      this.hud.toast(result.reason, 'warn');
      this.audio.play('error');
      return;
    }
    this.hud.toast(
      result.refund > 0 ? `建築已移除，退還 ${result.refund} 信仰` : '建築已移除',
      'good',
    );
    if (this.selection?.kind === 'building' && this.selection.buildingId === buildingId) {
      this.selection = null;
    }
    if (
      this.currentInfoSource?.kind === 'building' &&
      this.currentInfoSource.buildingId === buildingId
    ) {
      this.currentInfoSource = null;
    }
    if (this.hover?.kind === 'building' && this.hover.buildingId === buildingId) {
      this.hover = null;
    }
    this.hoverKey = '';
    this.refreshHud(true);
    this.saveNow(false);
  }

  private renameFollower(followerId: number, name: string): void {
    const result = this.simulation.followers.renameFollower(followerId, name);
    if (!result.ok) {
      this.hud.toast(result.reason, 'warn');
      this.audio.play('error');
      this.refreshHud(true);
      return;
    }
    const follower = this.simulation.state.followers.find((item) => item.id === followerId);
    if (follower) {
      const altitude = this.simulation.world.heightAtAngle(follower.angle) + 74;
      this.simulation.addFloatingText(
        `我是${result.name}！`,
        follower.angle,
        altitude,
        '#fff7e0',
        16,
      );
    }
    this.hud.toast(`已改名為「${result.name}」`, 'good');
    this.audio.play('ui');
    this.refreshHud(true);
    this.saveNow(false);
  }

  private customizeFollower(followerId: number, patch: FollowerLookPatch): void {
    if (!this.simulation.followers.customizeFollower(followerId, patch)) {
      return;
    }
    this.audio.play('select');
    this.refreshHud(true);
    this.saveNow(false);
  }

  private saveNow(showToast: boolean): SaveData {
    const camera: SaveCamera = {
      angle: this.view.angle,
      zoomFactor: this.view.zoomFactor,
    };
    const save = createSaveData(this.simulation.state, camera);
    const ok = this.saveManager.save(save);
    if (showToast) {
      this.hud.toast(ok ? '已儲存世界' : '儲存失敗：瀏覽器不允許本機儲存', ok ? 'good' : 'warn');
    }
    return save;
  }

  private exportSave(): void {
    const save = this.saveNow(false);
    SaveManager.download(save);
    this.hud.hideMenu();
    this.hud.toast('已匯出存檔 JSON', 'good');
    this.audio.play('ui');
  }

  private async importSaveFile(file: File): Promise<void> {
    try {
      const text = await file.text();
      const save = parseSaveJson(text);
      this.applySave(save);
      this.hud.hideMenu();
      this.hud.toast('存檔匯入成功，已還原你的星球', 'good');
      this.audio.play('unlock');
    } catch (error) {
      const message = error instanceof SaveError ? error.message : '匯入失敗：無法讀取存檔';
      this.hud.toast(message, 'warn');
      this.audio.play('error');
    }
  }

  private applySave(save: SaveData): void {
    const restored = restoreStateFromSave(save);
    this.simulation = new Simulation(save.seed, this.view, this.handleSimEvent, restored);
    this.view.setPose(save.camera.angle, save.camera.zoomFactor);
    this.resetInteractionState();
    this.audio.setMuted(restored.settings.muted);
    this.hud.setMuted(restored.settings.muted);
    this.autosaveTimer = 0;
    this.saveManager.save(createSaveData(this.simulation.state, {
      angle: this.view.angle,
      zoomFactor: this.view.zoomFactor,
    }));
    this.refreshHud(true);
  }

  private resetWorld(): void {
    this.saveManager.clear();
    const seed = ((Date.now() & 0xffffffff) ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    this.simulation = new Simulation(seed, this.view, this.handleSimEvent);
    this.view.setPose(tileCenterAngle(0), 1);
    this.resetInteractionState();
    this.audio.setMuted(false);
    this.hud.setMuted(false);
    this.hud.hideMenu();
    this.autosaveTimer = 0;
    this.refreshHud(true);
    this.saveNow(false);
    this.hud.toast('世界已重置，一顆全新的星球誕生了！', 'good');
    this.audio.play('unlock');
  }

  private resetInteractionState(): void {
    this.dragState = null;
    this.canvas.classList.remove('is-grabbing-follower', 'is-grabbing-building');
    this.activeTool = { kind: 'move' };
    this.trayOpen = false;
    this.selection = null;
    this.hover = null;
    this.hoverKey = '';
    this.preview = null;
    this.currentInfoSource = null;
    this.input.setToolHandler(null);
    this.hud.setTool(this.activeTool);
    this.hud.setTrayOpen(false);
    this.hud.setInfo(null);
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return;
    }

    if (event.key === 'Escape') {
      if (this.hud.isLookModalOpen()) {
        this.hud.closeLookModal();
        return;
      }
      if (this.hud.isMenuOpen()) {
        this.hud.hideMenu();
        return;
      }
      if (this.trayOpen || this.activeTool.kind !== 'move') {
        this.selectTool({ kind: 'move' });
        return;
      }
      if (this.selection) {
        this.selection = null;
        this.restoreInfoView();
      }
      return;
    }

    if (this.hud.isMenuOpen() || this.hud.isLookModalOpen()) {
      return;
    }

    const key = event.key.toLowerCase();
    if (key === 'r') {
      this.view.resetView();
      return;
    }
    if (key === 'b') {
      this.toggleBuildTray();
      return;
    }
    if (key === '0' || key === 'm') {
      this.selectTool({ kind: 'move' });
      return;
    }
    if (key === '`') {
      this.setDebugVisible(!this.debugVisible);
      return;
    }
    if (key === '5') {
      this.selectTool({ kind: 'terrain', action: 'reclaim' });
      return;
    }
    if (key === '6') {
      this.selectTool({ kind: 'terrain', action: 'flood' });
      return;
    }
    const powerShortcut: Record<string, PowerType> = {
      '1': 'rain',
      '2': 'sunlight',
      '3': 'lightning',
      '4': 'bless',
    };
    const power = powerShortcut[key];
    if (power) {
      this.selectTool({ kind: 'power', power });
    }
  };
}
