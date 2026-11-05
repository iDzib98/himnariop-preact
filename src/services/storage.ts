import type { Settings, ColorOption, FontFamily, Theme } from '../types/himno';
import { DEFAULT_BIBLE_VERSION } from '../data/bibleVersions';
import {
  DEFAULT_FONT_SIZE_INDEX,
  clampFontSizeIndex,
  migrateLegacyFontSize
} from '../data/fontSizes';

const KEYS = {
  COLOR: 'color',
  FONT_SIZE: 'fontSize',
  FONT_SIZE_VALUE: 'fontSizeValue',
  FONT_SIZE_SCALE_VERSION: 'fontSizeScaleVersion',
  FONT_FAMILY: 'fontFamily',
  THEME: 'theme',
  BIBLE_VERSION: 'bibleVersion',
  FAVORITOS: 'favoritos',
  HIMNO_ACTUAL: 'himnoActual',
  CACHE_META: 'cache_meta'
} as const;

const FONT_SIZE_SCALE_VERSION = 2;

const DEFAULTS: Settings = {
  color: 'indigo',
  fontSizeValue: DEFAULT_FONT_SIZE_INDEX,
  fontFamily: 'sans-serif',
  theme: 'dark',
  bibleVersion: DEFAULT_BIBLE_VERSION,
};

type SettingsListener = (settings: Settings) => void;
type FavoritesListener = (favorites: number[]) => void;

class StorageService {
  private settingsListeners: Set<SettingsListener> = new Set();
  private favoritesListeners: Set<FavoritesListener> = new Set();

  private getItem<T>(key: string, defaultValue: T): T {
    const stored = localStorage.getItem(key);
    if (stored === null) return defaultValue;
    try {
      return JSON.parse(stored) as T;
    } catch {
      return stored as unknown as T;
    }
  }

  private setItem(key: string, value: unknown): void {
    localStorage.setItem(key, JSON.stringify(value));
  }

  private notifySettings(): void {
    const settings = this.getSettings();
    this.settingsListeners.forEach(listener => listener(settings));
  }

  private notifyFavorites(): void {
    this.favoritesListeners.forEach(listener => listener(this.favoritos));
  }

  get color(): ColorOption {
    return this.getItem(KEYS.COLOR, DEFAULTS.color);
  }
  set color(value: ColorOption) {
    this.setItem(KEYS.COLOR, value);
    this.notifySettings();
  }

  private migrateFontSizeScale(): number {
    const storedVersion = localStorage.getItem(KEYS.FONT_SIZE_SCALE_VERSION);

    if (storedVersion === String(FONT_SIZE_SCALE_VERSION)) {
      return clampFontSizeIndex(this.getItem(KEYS.FONT_SIZE_VALUE, DEFAULTS.fontSizeValue));
    }

    const rawLegacyName = localStorage.getItem(KEYS.FONT_SIZE);
    const rawLegacyValue = localStorage.getItem(KEYS.FONT_SIZE_VALUE);

    let legacyName: string | null = null;
    let legacyValue: number | null = null;

    if (rawLegacyName !== null) {
      try {
        const parsed = JSON.parse(rawLegacyName);
        legacyName = typeof parsed === 'string' ? parsed : null;
      } catch {
        legacyName = rawLegacyName;
      }
    }

    if (rawLegacyValue !== null) {
      try {
        const parsed = JSON.parse(rawLegacyValue);
        legacyValue = typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : null;
      } catch {
        const parsed = Number(rawLegacyValue);
        legacyValue = Number.isFinite(parsed) ? parsed : null;
      }
    }

    const migratedValue = migrateLegacyFontSize(legacyName, legacyValue);
    this.setItem(KEYS.FONT_SIZE_VALUE, migratedValue);
    this.setItem(KEYS.FONT_SIZE_SCALE_VERSION, FONT_SIZE_SCALE_VERSION);
    return migratedValue;
  }

  get fontSizeValue(): number {
    return this.migrateFontSizeScale();
  }
  set fontSizeValue(value: number) {
    this.setItem(KEYS.FONT_SIZE_VALUE, clampFontSizeIndex(value));
    this.setItem(KEYS.FONT_SIZE_SCALE_VERSION, FONT_SIZE_SCALE_VERSION);
    this.notifySettings();
  }

  get fontFamily(): FontFamily {
    return this.getItem(KEYS.FONT_FAMILY, DEFAULTS.fontFamily);
  }
  set fontFamily(value: FontFamily) {
    this.setItem(KEYS.FONT_FAMILY, value);
    this.notifySettings();
  }

  get theme(): Theme {
    return this.getItem(KEYS.THEME, DEFAULTS.theme);
  }
  set theme(value: Theme) {
    this.setItem(KEYS.THEME, value);
    this.notifySettings();
  }

  get bibleVersion(): string {
    return this.getItem(KEYS.BIBLE_VERSION, DEFAULTS.bibleVersion);
  }
  set bibleVersion(value: string) {
    this.setItem(KEYS.BIBLE_VERSION, value);
    this.notifySettings();
  }

  get favoritos(): number[] {
    const stored = localStorage.getItem(KEYS.FAVORITOS);
    if (!stored) return [];
    try {
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  set favoritos(value: number[]) {
    this.setItem(KEYS.FAVORITOS, value);
    this.notifyFavorites();
  }

  getBibleFavorites(): string[] {
    const stored = localStorage.getItem('biblia_favoritos');
    if (!stored) return [];
    try {
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  setBibleFavorites(value: string[]): void {
    this.setItem('biblia_favoritos', value);
  }

  get himnoActual(): number | null {
    const stored = localStorage.getItem(KEYS.HIMNO_ACTUAL);
    return stored ? parseInt(stored, 10) : null;
  }
  set himnoActual(value: number | null) {
    if (value === null) {
      localStorage.removeItem(KEYS.HIMNO_ACTUAL);
    } else {
      this.setItem(KEYS.HIMNO_ACTUAL, value.toString());
    }
  }

  getSettings(): Settings {
    return {
      color: this.color,
      fontSizeValue: this.fontSizeValue,
      fontFamily: this.fontFamily,
      theme: this.theme,
      bibleVersion: this.bibleVersion,
    };
  }

  initializeDefaults(): void {
    if (!localStorage.getItem(KEYS.COLOR)) this.color = DEFAULTS.color;
    this.migrateFontSizeScale();
    if (!localStorage.getItem(KEYS.FONT_FAMILY)) this.fontFamily = DEFAULTS.fontFamily;
    if (!localStorage.getItem(KEYS.THEME)) this.theme = DEFAULTS.theme;
  }

  subscribeSettings(listener: SettingsListener): () => void {
    this.settingsListeners.add(listener);
    return () => this.settingsListeners.delete(listener);
  }

  subscribeFavorites(listener: FavoritesListener): () => void {
    this.favoritesListeners.add(listener);
    return () => this.favoritesListeners.delete(listener);
  }
}

export const storage = new StorageService();
