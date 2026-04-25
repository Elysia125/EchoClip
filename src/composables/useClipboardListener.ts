import { readText } from "@tauri-apps/plugin-clipboard-manager";
import { appDataDir } from "@tauri-apps/api/path";
import { md5 } from "js-md5";
import { insertClipboardItem, normalizeText } from "./useDatabase";
import { invoke } from "@tauri-apps/api/core";
import { ref } from "vue";
import { isListeningPaused } from "./useSettings";
import { loadFilterRulesForListener, matchesFilter } from "./useFilterRules";

const isListening = ref(false);
let pollTimer: ReturnType<typeof setInterval> | null = null;
let lastTextHash: string | null = null;
let lastImageHash: string | null = null;
let onChangeCallback: (() => void) | null = null;

/// 过滤规则缓存
let filterRulesCache: Awaited<ReturnType<typeof loadFilterRulesForListener>> | null = null;
let filterRulesCacheTime = 0;
const FILTER_CACHE_TTL = 30000; // 30秒刷新一次过滤规则缓存

async function getFilterRules() {
  const now = Date.now();
  if (filterRulesCache && now - filterRulesCacheTime < FILTER_CACHE_TTL) {
    return filterRulesCache;
  }
  filterRulesCache = await loadFilterRulesForListener();
  filterRulesCacheTime = now;
  return filterRulesCache;
}

export function useClipboardListener() {
  const startListening = async (onChange?: () => void) => {
    if (isListening.value) return;

    if (onChange) {
      onChangeCallback = onChange;
    }

    // 每 500ms 轮询一次剪贴板
    pollTimer = setInterval(async () => {
      // 暂停监听时跳过
      if (isListeningPaused.value) return;

      try {
        // 1. 先检测剪贴板是否有图片（优先级高于文本）
        //    Windows 剪贴板可以同时存文本和图片，
        //    截图时 readText() 也会返回内容，所以必须先检测图片
        const hasImage = await invoke<boolean>("clipboard_has_image");
        if (hasImage) {
          try {
            const dataDir = await appDataDir();
            const imagesDir = `${dataDir}/images`;

            // Rust 端完成：读取剪贴板 → 编码 PNG → 计算 MD5 → 保存文件
            const result = await invoke<[string, string] | null>("read_clipboard_image", {
              imagesDir,
            });

            if (result) {
              const [fileName, hash] = result;
              if (hash !== lastImageHash) {
                lastImageHash = hash;
                lastTextHash = null;
                await insertClipboardItem("image", fileName, "图片", hash);
                console.log("[Clipboard] 图片已记录, hash:", hash.substring(0, 8));
                onChangeCallback?.();
              }
            }
          } catch (e) {
            console.warn("[Clipboard] 图片处理失败:", e);
          }
          return; // 有图片就不检测文本了
        }

        // 2. 没有图片，检测文本
        const text = await readText();
        if (text && text.trim()) {
          // 检查过滤规则
          try {
            const rules = await getFilterRules();
            if (rules.length > 0 && matchesFilter(text, rules)) {
              console.log("[Clipboard] 内容被过滤规则忽略");
              return;
            }
          } catch (e) {
            console.warn("[Clipboard] 过滤规则检查失败:", e);
          }

          const normalized = normalizeText(text);
          const hash = md5(normalized);
          if (hash !== lastTextHash) {
            lastTextHash = hash;
            lastImageHash = null;
            await insertClipboardItem("text", text, text.substring(0, 100), hash);
            console.log("[Clipboard] 文本已记录, hash:", hash.substring(0, 8));
            onChangeCallback?.();
          }
        }
      } catch (e) {
        // 静默忽略轮询错误
      }
    }, 500);

    isListening.value = true;
    console.log("[Clipboard] 轮询监听已启动");
  };

  const stopListening = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    isListening.value = false;
    console.log("[Clipboard] 轮询监听已停止");
  };

  return {
    isListening,
    startListening,
    stopListening,
  };
}
