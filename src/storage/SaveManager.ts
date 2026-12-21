import { serializeSave, parseSaveJson, SaveError } from './schema';
import type { SaveData } from './schema';

export const STORAGE_KEY = 'orbkeeper.save.v2';

export class SaveManager {
  lastError: string | null = null;
  private lastSavedAt: number | null = null;

  load(): SaveData | null {
    this.lastError = null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const save = parseSaveJson(raw);
      this.lastSavedAt = save.savedAt;
      return save;
    } catch (error) {
      this.lastError =
        error instanceof SaveError ? error.message : '讀取本機存檔時發生錯誤';
      return null;
    }
  }

  save(save: SaveData): boolean {
    try {
      const payload = serializeSave(save);
      window.localStorage.setItem(STORAGE_KEY, payload);
      this.lastSavedAt = save.savedAt;
      return true;
    } catch {
      return false;
    }
  }

  clear(): void {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Storage can be unavailable in private or restricted contexts.
    }
    this.lastSavedAt = null;
  }

  getLastSavedAt(): number | null {
    return this.lastSavedAt;
  }

  static download(save: SaveData): void {
    const blob = new Blob([serializeSave(save)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const stamp = new Date(save.savedAt);
    const pad = (value: number): string => value.toString().padStart(2, '0');
    const filename = `orbkeeper-save-${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(
      stamp.getDate(),
    )}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}.json`;
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
