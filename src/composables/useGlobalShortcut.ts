import { register, unregister, unregisterAll } from "@tauri-apps/plugin-global-shortcut";
import { getCurrentWindow } from "@tauri-apps/api/window";

export async function registerGlobalShortcut(keys: string) {
  try {
    // 先注销所有已注册的快捷键（更可靠，避免残留）
    try {
      await unregisterAll();
    } catch {
      // 忽略注销失败
    }

    await register(keys, async (shortcut) => {
      if (shortcut.state === "Pressed") {
        const appWindow = getCurrentWindow();
        if (await appWindow.isVisible()) {
          await appWindow.hide();
        } else {
          await appWindow.show();
          await appWindow.setFocus();
        }
      }
    });
    console.log("[Shortcut] 全局快捷键已注册:", keys);
  } catch (e) {
    console.error("[Shortcut] 注册失败:", e);
  }
}

export async function unregisterGlobalShortcut(_keys: string) {
  try {
    await unregisterAll();
    console.log("[Shortcut] 快捷键已注销");
  } catch {
    // 忽略
  }
}
