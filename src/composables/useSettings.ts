import { ref } from "vue";
import { Store } from "@tauri-apps/plugin-store";
import { invoke } from "@tauri-apps/api/core";

export type DarkMode = "auto" | "light" | "dark";

export interface UserConfig {
  themeColor: string;
  bgImagePath: string | null;
  bgImageUrl: string | null;
  bgOpacity: number;
  shortcutKey: string;
  autoStart: boolean;
  darkMode: DarkMode;
  autoCleanupDays: number; // 0 = 禁用
  windowWidth: number | null;
  windowHeight: number | null;
}

const config = ref<UserConfig>({
  themeColor: "#8b5cf6",
  bgImagePath: null,
  bgImageUrl: null,
  bgOpacity: 70,
  shortcutKey: "Alt+C",
  autoStart: false,
  darkMode: "auto",
  autoCleanupDays: 0,
  windowWidth: null,
  windowHeight: null,
});

/// 暂停监听状态（不持久化，仅运行时）
export const isListeningPaused = ref(false);

let store: Store | null = null;

async function getStore(): Promise<Store> {
  if (!store) {
    store = await Store.load("settings.json");
  }
  return store;
}

export async function loadSettings() {
  const s = await getStore();

  const themeColor = await s.get<string>("themeColor");
  const bgImagePath = await s.get<string>("bgImagePath");
  const bgOpacity = await s.get<number>("bgOpacity");
  const shortcutKey = await s.get<string>("shortcutKey");
  const autoStart = await s.get<boolean>("autoStart");
  const darkMode = await s.get<string>("darkMode");
  const autoCleanupDays = await s.get<number>("autoCleanupDays");
  const windowWidth = await s.get<number>("windowWidth");
  const windowHeight = await s.get<number>("windowHeight");

  if (themeColor) config.value.themeColor = themeColor;
  if (bgOpacity !== undefined && bgOpacity !== null) config.value.bgOpacity = bgOpacity;
  if (shortcutKey) config.value.shortcutKey = shortcutKey;
  if (autoStart !== undefined) config.value.autoStart = autoStart;
  if (darkMode === "auto" || darkMode === "light" || darkMode === "dark") {
    config.value.darkMode = darkMode as DarkMode;
  }
  if (autoCleanupDays !== undefined && autoCleanupDays !== null) {
    config.value.autoCleanupDays = autoCleanupDays;
  }
  if (windowWidth) config.value.windowWidth = windowWidth;
  if (windowHeight) config.value.windowHeight = windowHeight;

  // 背景图需要通过 Rust 端读取为 base64
  if (bgImagePath) {
    config.value.bgImagePath = bgImagePath;
    try {
      const dataUrl = await invoke<string>("load_image_as_base64", { path: bgImagePath });
      config.value.bgImageUrl = dataUrl;
    } catch (e) {
      console.warn("[Settings] 加载背景图失败:", e);
    }
  }

  // 应用主题色
  applyThemeColor(config.value.themeColor);

  // 应用暗色模式
  applyDarkMode(config.value.darkMode);
}

export function applyThemeColor(hex: string) {
  document.documentElement.style.setProperty("--theme-color", hex);
}

/// 应用暗色模式
export function applyDarkMode(mode: DarkMode) {
  const root = document.documentElement;
  if (mode === "dark") {
    root.classList.add("dark");
  } else if (mode === "light") {
    root.classList.remove("dark");
  } else {
    // auto: 跟随系统
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (prefersDark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }
}

export async function setThemeColor(hex: string) {
  config.value.themeColor = hex;
  applyThemeColor(hex);
  const s = await getStore();
  await s.set("themeColor", hex);
  await s.save();
}

export async function setDarkMode(mode: DarkMode) {
  config.value.darkMode = mode;
  applyDarkMode(mode);
  const s = await getStore();
  await s.set("darkMode", mode);
  await s.save();
}

/// 选择背景图后，通过 Rust 端读取为 base64 data URL
export async function setBackgroundImage(path: string) {
  try {
    const dataUrl = await invoke<string>("load_image_as_base64", { path });
    config.value.bgImagePath = path;
    config.value.bgImageUrl = dataUrl;

    const s = await getStore();
    await s.set("bgImagePath", path);
    await s.save();
  } catch (e) {
    console.error("[Settings] 设置背景图失败:", e);
  }
}

/// 移除背景图
export async function clearBackgroundImage() {
  config.value.bgImagePath = null;
  config.value.bgImageUrl = null;
  const s = await getStore();
  await s.set("bgImagePath", null);
  await s.save();
}

export async function setBgOpacity(opacity: number) {
  config.value.bgOpacity = opacity;
  const s = await getStore();
  await s.set("bgOpacity", opacity);
  await s.save();
}

export async function setShortcutKey(key: string) {
  config.value.shortcutKey = key;
  const s = await getStore();
  await s.set("shortcutKey", key);
  await s.save();
}

export async function setAutoStart(enabled: boolean) {
  config.value.autoStart = enabled;
  const s = await getStore();
  await s.set("autoStart", enabled);
  await s.save();
}

export async function setAutoCleanupDays(days: number) {
  config.value.autoCleanupDays = days;
  const s = await getStore();
  await s.set("autoCleanupDays", days);
  await s.save();
}

export async function setWindowSize(width: number, height: number) {
  config.value.windowWidth = width;
  config.value.windowHeight = height;
  const s = await getStore();
  await s.set("windowWidth", width);
  await s.set("windowHeight", height);
  await s.save();
}

// 监听系统暗色模式变化（auto 模式下跟随）
if (typeof window !== "undefined") {
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (config.value.darkMode === "auto") {
      applyDarkMode("auto");
    }
  });
}

export function useSettings() {
  return {
    config,
    isListeningPaused,
    loadSettings,
    setThemeColor,
    setDarkMode,
    setBackgroundImage,
    clearBackgroundImage,
    setBgOpacity,
    setShortcutKey,
    setAutoStart,
    setAutoCleanupDays,
    setWindowSize,
  };
}
