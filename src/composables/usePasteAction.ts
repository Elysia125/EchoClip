import { writeText, writeImage } from "@tauri-apps/plugin-clipboard-manager";
import { appDataDir } from "@tauri-apps/api/path";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import type { ClipboardItem } from "./useDatabase";

export async function pasteItem(item: ClipboardItem) {
  try {
    // 1. 将内容写入系统剪贴板
    if (item.data_type === "text") {
      await writeText(item.content);
    } else if (item.data_type === "image") {
      // 从 appData/images/ 读取 PNG 字节
      const dataDir = await appDataDir();
      const filePath = `${dataDir}/images/${item.content}`;
      const imageBytes = await invoke<Array<number>>("read_file_bytes", { path: filePath });
      await writeImage(new Uint8Array(imageBytes));
    }

    // 2. 先隐藏窗口
    await getCurrentWindow().hide();

    // 3. 短暂延迟后模拟 Ctrl+V 粘贴
    setTimeout(async () => {
      try {
        await invoke("simulate_paste");
      } catch (e) {
        console.warn("[Paste] 模拟粘贴失败，内容已复制到剪贴板，请手动 Ctrl+V:", e);
      }
    }, 100);
  } catch (e) {
    console.error("[Paste] 回写剪贴板失败:", e);
  }
}
