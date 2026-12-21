import './style.css';
import { Game } from './core/Game';

declare global {
  interface Window {
    __orbkeeper?: Game;
  }
}

const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const uiRoot = document.querySelector<HTMLElement>('#ui-root');
const bootScreen = document.querySelector<HTMLElement>('#boot-screen');

function setBootError(title: string, message: string): void {
  if (!bootScreen) {
    return;
  }
  bootScreen.classList.add('is-error');
  const titleElement = bootScreen.querySelector<HTMLElement>('[data-boot-title]');
  const subElement = bootScreen.querySelector<HTMLElement>('[data-boot-sub]');
  if (titleElement) {
    titleElement.textContent = title;
  }
  if (subElement) {
    subElement.textContent = message;
  }
}

function supportsCanvas2D(): boolean {
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('2d'));
  } catch {
    return false;
  }
}

function hideBootScreen(): void {
  if (!bootScreen) {
    return;
  }
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      bootScreen.classList.add('is-hidden');
      window.setTimeout(() => bootScreen.remove(), 650);
    });
  });
}

if (!canvas || !uiRoot) {
  setBootError('介面載入失敗', '找不到必要的畫布或介面容器，請重新整理頁面。');
} else if (!supportsCanvas2D()) {
  setBootError('無法啟用 Canvas 2D', '請改用支援 Canvas 2D 的現代瀏覽器（Chrome、Edge、Firefox 或 Safari）。');
} else {
  try {
    const game = new Game(canvas, uiRoot);
    game.start();
    if (import.meta.env.DEV) {
      window.__orbkeeper = game;
    }
    hideBootScreen();
    if (import.meta.hot) {
      import.meta.hot.dispose(() => game.dispose());
    }
  } catch (error) {
    console.error('[Orbkeeper] Failed to start the scene.', error);
    setBootError('場景啟動失敗', '遊戲初始化時發生錯誤。請重新整理頁面，或嘗試其他現代瀏覽器。');
  }
}
