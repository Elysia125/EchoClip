import { register, unregister, unregisterAll, isRegistered } from "@tauri-apps/plugin-global-shortcut";
import { getCurrentWindow } from "@tauri-apps/api/window";

/// 注册全局快捷键（错误会向上抛出，由调用方处理）
export async function registerGlobalShortcut(keys: string) {
  console.log("[Shortcut] 开始注册快捷键:", keys);

  // 先注销所有已注册的快捷键
  try {
    await unregisterAll();
    console.log("[Shortcut] 已注销所有旧快捷键");
  } catch (e) {
    console.warn("[Shortcut] 注销旧快捷键失败（可能没有已注册的快捷键）:", e);
  }

  // 注册新快捷键
  try {
    await register(keys, async (shortcut) => {
      console.log("[Shortcut] 快捷键触发:", shortcut.shortcut, "状态:", shortcut.state);
      if (shortcut.state === "Pressed") {
        const appWindow = getCurrentWindow();
        const visible = await appWindow.isVisible();
        console.log("[Shortcut] 窗口当前可见:", visible);
        if (visible) {
          await appWindow.hide();
          console.log("[Shortcut] 窗口已隐藏");
        } else {
          await appWindow.show();
          await appWindow.setFocus();
          console.log("[Shortcut] 窗口已显示并聚焦");
        }
      }
    });
    console.log("[Shortcut] ✅ 快捷键注册成功:", keys);
  } catch (e) {
    console.error("[Shortcut] ❌ 快捷键注册失败:", e);
    throw e; // 向上抛出，让调用方处理
  }

  // 验证注册结果
  try {
    const registered = await isRegistered(keys);
    console.log("[Shortcut] 验证注册状态:", keys, "→", registered);
  } catch (e) {
    console.warn("[Shortcut] 验证注册状态失败:", e);
  }
}

/// 注销全局快捷键
export async function unregisterGlobalShortcut(_keys: string) {
  try {
    await unregisterAll();
    console.log("[Shortcut] ✅ 快捷键已注销");
  } catch (e) {
    console.error("[Shortcut] ❌ 快捷键注销失败:", e);
    throw e; // 向上抛出
  }
}
