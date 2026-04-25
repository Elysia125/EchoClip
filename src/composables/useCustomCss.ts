import { ref } from "vue";
import { Store } from "@tauri-apps/plugin-store";

/// 自定义 CSS 状态
const customCss = ref<string>("");
let styleEl: HTMLStyleElement | null = null;
let store: Store | null = null;

async function getStore(): Promise<Store> {
  if (!store) {
    store = await Store.load("settings.json");
  }
  return store;
}

/// 加载自定义 CSS
export async function loadCustomCss() {
  const s = await getStore();
  const css = await s.get<string>("customCss");
  if (css) {
    customCss.value = css;
    applyCustomCss(css);
  }
}

/// 应用自定义 CSS 到 DOM
export function applyCustomCss(css: string) {
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.setAttribute("data-custom-css", "true");
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = css;
}

/// 保存自定义 CSS
export async function saveCustomCss(css: string) {
  customCss.value = css;
  applyCustomCss(css);
  const s = await getStore();
  await s.set("customCss", css);
  await s.save();
}

/// 清除自定义 CSS
export async function clearCustomCss() {
  customCss.value = "";
  if (styleEl) {
    styleEl.textContent = "";
  }
  const s = await getStore();
  await s.set("customCss", "");
  await s.save();
}

export function useCustomCss() {
  return {
    customCss,
    loadCustomCss,
    saveCustomCss,
    clearCustomCss,
  };
}
