<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from "vue";
import { useSettings, isListeningPaused, type DarkMode } from "../composables/useSettings";
import { registerGlobalShortcut, unregisterGlobalShortcut } from "../composables/useGlobalShortcut";
import { enable, disable } from "@tauri-apps/plugin-autostart";
import { open, save } from "@tauri-apps/plugin-dialog";
import { writeTextFile, readTextFile } from "@tauri-apps/plugin-fs";
import { exportHistory, importHistory } from "../composables/useDatabase";
import { useCustomCss } from "../composables/useCustomCss";

const {
  config, setThemeColor, setDarkMode, setBackgroundImage, clearBackgroundImage,
  setBgOpacity, setShortcutKey, setAutoStart, setAutoCleanupDays
} = useSettings();
const { customCss, saveCustomCss, clearCustomCss } = useCustomCss();

const customCssEditor = ref(customCss.value);
const showCssEditor = ref(false);
const showCssHelp = ref(false);

// 同步编辑器内容与状态
watch(customCss, (val) => { customCssEditor.value = val; });

async function handleSaveCss() {
  await saveCustomCss(customCssEditor.value);
  showCssEditor.value = false;
}
async function handleClearCss() {
  await clearCustomCss();
  customCssEditor.value = "";
  showCssEditor.value = false;
}

const isCapturingShortcut = ref(false);
const capturedShortcut = ref("");
const presetColors = [
  "#8b5cf6", // 紫色
  "#3b82f6", // 蓝色
  "#10b981", // 绿色
  "#f59e0b", // 琥珀色
  "#ef4444", // 红色
  "#ec4899", // 粉色
  "#06b6d4", // 青色
  "#f97316", // 橙色
];

const darkModeOptions: { value: DarkMode; label: string; icon: string }[] = [
  { value: "auto", label: "跟随系统", icon: "🔄" },
  { value: "light", label: "浅色", icon: "☀️" },
  { value: "dark", label: "深色", icon: "🌙" },
];

const cleanupOptions = [
  { value: 0, label: "不自动清理" },
  { value: 7, label: "7 天" },
  { value: 14, label: "14 天" },
  { value: 30, label: "30 天" },
  { value: 60, label: "60 天" },
  { value: 90, label: "90 天" },
];

const emit = defineEmits<{
  (e: "close"): void;
}>();

async function handleAutoStartToggle(val: boolean) {
  try {
    if (val) {
      await enable();
    } else {
      await disable();
    }
    await setAutoStart(val);
  } catch (e) {
    console.warn("[Settings] 自启动设置失败:", e);
    // dev 模式下没有真正的 exe，autostart 会报 os error 2，属于正常现象
    const msg = String(e);
    if (msg.includes("os error 2") || msg.includes("找不到指定的文件")) {
      alert("自启动功能仅在打包后的应用中可用，开发模式下无法设置。");
      await setAutoStart(false);
    } else {
      alert(`自启动设置失败: ${e}`);
    }
  }
}

/// 将 KeyboardEvent 转换为快捷键字符串
function formatShortcut(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  if (e.metaKey) parts.push("Super");

  // 忽略单独的修饰键
  const modKeys = ["Control", "Alt", "Shift", "Meta"];
  if (!modKeys.includes(e.key)) {
    // 字母键大写
    const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    parts.push(key);
  }

  return parts.join("+");
}

/// 开始捕获快捷键 — 注册 document 级键盘监听
function startCaptureShortcut() {
  isCapturingShortcut.value = true;
  capturedShortcut.value = "";
  console.log("[Settings] 开始捕获快捷键，请按下组合键...");
}

/// 停止捕获快捷键 — 移除 document 级键盘监听
function stopCapture() {
  isCapturingShortcut.value = false;
  capturedShortcut.value = "";
}

/// 全局键盘事件处理器（绑定在 document 上）
function onDocumentKeydown(e: KeyboardEvent) {
  if (!isCapturingShortcut.value) return;

  // 必须包含至少一个修饰键
  const hasMod = e.ctrlKey || e.altKey || e.shiftKey || e.metaKey;
  const modKeys = ["Control", "Alt", "Shift", "Meta"];
  const hasNormalKey = !modKeys.includes(e.key);

  if (!hasMod || !hasNormalKey) return;

  e.preventDefault();
  e.stopPropagation();

  const shortcut = formatShortcut(e);
  if (!shortcut) return;

  console.log("[Settings] 捕获到快捷键:", shortcut);
  capturedShortcut.value = shortcut;
  isCapturingShortcut.value = false;

  // 异步执行快捷键变更
  applyShortcutChange(shortcut);
}

/// 异步执行快捷键变更
async function applyShortcutChange(shortcut: string) {
  const oldKey = config.value.shortcutKey;
  console.log("[Settings] 快捷键变更:", oldKey, "→", shortcut);

  // 第一步：注销旧快捷键
  try {
    await unregisterGlobalShortcut(oldKey);
    console.log("[Settings] ✅ 旧快捷键注销成功");
  } catch (e) {
    console.error("[Settings] ⚠️ 旧快捷键注销失败（继续尝试注册新键）:", e);
  }

  // 第二步：注册新快捷键
  try {
    await registerGlobalShortcut(shortcut);
    console.log("[Settings] ✅ 新快捷键注册成功，保存到设置");
    await setShortcutKey(shortcut);
  } catch (regErr) {
    console.error("[Settings] ❌ 新快捷键注册失败:", regErr);
    // 回滚：重新注册旧快捷键
    try {
      await registerGlobalShortcut(oldKey);
      console.log("[Settings] ✅ 回滚成功，旧快捷键已恢复:", oldKey);
    } catch (rollbackErr) {
      console.error("[Settings] ❌ 回滚也失败，所有快捷键已丢失！:", rollbackErr);
    }
    capturedShortcut.value = "";
    alert(`快捷键 "${shortcut}" 注册失败，可能是格式不支持或已被其他程序占用。\n错误: ${regErr}`);
  }
}

// 组件挂载时注册全局键盘监听
onMounted(() => {
  document.addEventListener("keydown", onDocumentKeydown, true);
  console.log("[Settings] 全局键盘监听已注册");
});

// 组件卸载时移除全局键盘监听
onUnmounted(() => {
  document.removeEventListener("keydown", onDocumentKeydown, true);
  console.log("[Settings] 全局键盘监听已移除");
});

async function handleSelectBackground() {
  try {
    const result = await open({
      filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] }],
      multiple: false,
    });
    if (result) {
      const filePath = Array.isArray(result) ? result[0] : result;
      if (filePath) {
        await setBackgroundImage(filePath);
      }
    }
  } catch (e) {
    console.error("选择背景图失败:", e);
  }
}

async function handleClearBackground() {
  try {
    await clearBackgroundImage();
  } catch (e) {
    console.error("移除背景图失败:", e);
  }
}

/// 导出数据
async function handleExport() {
  try {
    const json = await exportHistory();
    const result = await save({
      filters: [{ name: "JSON", extensions: ["json"] }],
      defaultPath: "clipboard_history.json",
    });
    if (result) {
      const filePath = Array.isArray(result) ? result[0] : result;
      if (filePath) {
        await writeTextFile(filePath, json);
      }
    }
  } catch (e) {
    console.error("导出失败:", e);
  }
}

/// 导入数据
async function handleImport() {
  try {
    const result = await open({
      filters: [{ name: "JSON", extensions: ["json"] }],
      multiple: false,
    });
    if (result) {
      const filePath = Array.isArray(result) ? result[0] : result;
      if (filePath) {
        const content = await readTextFile(filePath);
        const count = await importHistory(content);
        alert(`成功导入 ${count} 条记录`);
      }
    }
  } catch (e) {
    console.error("导入失败:", e);
  }
}
</script>

<template>
  <div
    class="h-full w-72 bg-white/90 dark:bg-gray-900/90 backdrop-blur-md border-l border-gray-200/50 dark:border-gray-700/50 overflow-y-auto p-4"
  >
    <!-- 头部 -->
    <div class="flex items-center justify-between mb-6">
      <h2 class="text-base font-semibold text-gray-800 dark:text-gray-200">⚙️ 设置</h2>
      <button
        @click="emit('close')"
        class="w-7 h-7 flex items-center justify-center rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
      >
        <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M6 18L18 6M6 6L18 18" stroke-linecap="round" />
        </svg>
      </button>
    </div>

    <!-- 暗色模式 -->
    <div class="mb-6">
      <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">外观模式</label>
      <div class="flex gap-1.5">
        <button
          v-for="opt in darkModeOptions"
          :key="opt.value"
          @click="setDarkMode(opt.value)"
          class="flex-1 py-1.5 text-xs rounded-lg border transition-colors"
          :class="config.darkMode === opt.value
            ? 'border-[var(--theme-color)] bg-[var(--theme-color)]/10 text-[var(--theme-color)]'
            : 'border-gray-200 dark:border-gray-600 text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800'"
        >
          {{ opt.icon }} {{ opt.label }}
        </button>
      </div>
    </div>

    <!-- 主题色 -->
    <div class="mb-6">
      <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">主题色</label>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="color in presetColors"
          :key="color"
          @click="setThemeColor(color)"
          class="w-7 h-7 rounded-full border-2 transition-transform hover:scale-110"
          :style="{
            backgroundColor: color,
            borderColor: config.themeColor === color ? '#fff' : 'transparent',
            boxShadow: config.themeColor === color ? `0 0 0 2px ${color}` : 'none',
          }"
        />
      </div>
    </div>

    <!-- 背景图 -->
    <div class="mb-6">
      <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">背景图</label>
      <button
        @click="handleSelectBackground"
        class="w-full py-2 px-3 text-sm rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
      >
        {{ config.bgImagePath ? "更换背景图" : "选择背景图" }}
      </button>
      <div
        v-if="config.bgImageUrl"
        class="mt-2 w-full h-20 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800"
      >
        <img :src="config.bgImageUrl!" class="w-full h-full object-cover" />
      </div>
      <button
        v-if="config.bgImagePath"
        @click="handleClearBackground"
        class="mt-2 w-full py-1.5 px-3 text-xs rounded-lg border border-red-200 dark:border-red-800 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
      >
        移除背景图
      </button>
    </div>

    <!-- 背景透明度 -->
    <div class="mb-6">
      <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
        界面透明度 <span class="text-gray-400">{{ config.bgOpacity }}%</span>
      </label>
      <input
        type="range"
        min="10"
        max="95"
        :value="config.bgOpacity"
        @input="setBgOpacity(Number(($event.target as HTMLInputElement).value))"
        class="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-gray-200 dark:bg-gray-700 accent-[var(--theme-color)]"
      />
      <div class="flex justify-between text-xs text-gray-400 mt-1">
        <span>透明</span>
        <span>不透明</span>
      </div>
    </div>

    <!-- 全局快捷键 -->
    <div class="mb-6">
      <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">全局快捷键</label>
      <div v-if="isCapturingShortcut" class="flex flex-col gap-2">
        <div
          class="w-full py-2 px-3 text-sm rounded-lg border-2 border-[var(--theme-color)] bg-[var(--theme-color)]/5 text-center animate-pulse"
        >
          请按下快捷键组合...
        </div>
        <button
          @click="stopCapture"
          class="w-full py-1.5 text-xs rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
        >
          取消
        </button>
      </div>
      <div v-else class="flex gap-2">
        <div
          class="flex-1 py-2 px-3 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-800 text-center font-mono"
        >
          {{ capturedShortcut || config.shortcutKey }}
        </div>
        <button
          @click="startCaptureShortcut"
          class="px-3 py-1.5 text-sm rounded-lg bg-[var(--theme-color)] text-white hover:opacity-90 transition-opacity"
        >
          录入
        </button>
      </div>
      <p class="text-xs text-gray-400 mt-1">需要至少一个修饰键 (Ctrl/Alt/Shift) + 普通键</p>
    </div>

    <!-- 监听暂停 -->
    <div class="mb-6">
      <label class="flex items-center gap-3 cursor-pointer">
        <div
          class="relative w-10 h-5 rounded-full transition-colors"
          :class="isListeningPaused ? 'bg-amber-500' : 'bg-[var(--theme-color)]'"
          @click="isListeningPaused = !isListeningPaused"
        >
          <div
            class="absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform"
            :class="isListeningPaused ? 'translate-x-5' : 'translate-x-0.5'"
          />
        </div>
        <div>
          <span class="text-sm text-gray-700 dark:text-gray-300">暂停监听</span>
          <p class="text-xs text-gray-400">{{ isListeningPaused ? "剪贴板变更不会被记录" : "正在监听剪贴板变更" }}</p>
        </div>
      </label>
    </div>

    <!-- 自动清理 -->
    <div class="mb-6">
      <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">自动清理</label>
      <select
        :value="config.autoCleanupDays"
        @change="setAutoCleanupDays(Number(($event.target as HTMLSelectElement).value))"
        class="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent focus:outline-none focus:border-[var(--theme-color)]"
      >
        <option v-for="opt in cleanupOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
      </select>
      <p class="text-xs text-gray-400 mt-1">置顶和收藏的记录不会被清理</p>
    </div>

    <!-- 开机自启 -->
    <div class="mb-6">
      <label class="flex items-center gap-3 cursor-pointer">
        <div
          class="relative w-10 h-5 rounded-full transition-colors"
          :class="config.autoStart ? 'bg-[var(--theme-color)]' : 'bg-gray-300 dark:bg-gray-600'"
          @click="handleAutoStartToggle(!config.autoStart)"
        >
          <div
            class="absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform"
            :class="config.autoStart ? 'translate-x-5' : 'translate-x-0.5'"
          />
        </div>
        <span class="text-sm text-gray-700 dark:text-gray-300">开机自启动</span>
      </label>
    </div>

    <!-- 数据管理 -->
    <div class="mb-6">
      <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">数据管理</label>
      <div class="flex gap-2">
        <button
          @click="handleExport"
          class="flex-1 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
        >
          📤 导出
        </button>
        <button
          @click="handleImport"
          class="flex-1 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
        >
          📥 导入
        </button>
      </div>
    </div>

    <!-- 自定义 CSS -->
    <div class="mb-6">
      <div class="flex items-center justify-between mb-2">
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300">🎨 自定义 CSS</label>
        <button
          @click="showCssHelp = true"
          class="px-2 py-0.5 text-xs rounded border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
        >
          📖 帮助
        </button>
      </div>
      <p class="text-xs text-gray-400 mb-2">通过自定义 CSS 深度定制界面外观</p>
      <div v-if="!showCssEditor" class="flex gap-2">
        <button
          @click="showCssEditor = true"
          class="flex-1 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
        >
          {{ customCss ? '✏️ 编辑 CSS' : '➕ 添加 CSS' }}
        </button>
        <button
          v-if="customCss"
          @click="handleClearCss"
          class="py-2 px-3 text-xs rounded-lg border border-red-200 dark:border-red-800 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
        >
          清除
        </button>
      </div>
      <div v-else class="space-y-2">
        <textarea
          v-model="customCssEditor"
          rows="8"
          placeholder="/* 输入自定义 CSS 样式 */&#10;/* 示例：修改列表项间距 */&#10;/* .clipboard-item { padding: 8px; } */"
          class="w-full px-3 py-2 text-xs font-mono rounded-lg border border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 focus:outline-none focus:border-[var(--theme-color)] resize-none"
        />
        <div class="flex gap-2">
          <button
            @click="showCssEditor = false"
            class="flex-1 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
          >
            取消
          </button>
          <button
            @click="handleSaveCss"
            class="flex-1 py-1.5 text-xs rounded-lg bg-[var(--theme-color)] text-white hover:opacity-90 transition-opacity"
          >
            💾 保存并应用
          </button>
        </div>
      </div>
      <div v-if="customCss && !showCssEditor" class="mt-2 p-2 bg-gray-50 dark:bg-gray-900 rounded-lg max-h-20 overflow-y-auto">
        <pre class="text-xs font-mono text-gray-500 dark:text-gray-400 whitespace-pre-wrap">{{ customCss.substring(0, 200) }}{{ customCss.length > 200 ? '...' : '' }}</pre>
      </div>
    </div>

    <!-- CSS 帮助文档弹窗 -->
    <Teleport to="body">
      <div v-if="showCssHelp" class="fixed inset-0 z-[9999] flex items-center justify-center bg-black/30 backdrop-blur-sm">
        <div class="w-[500px] max-h-[80%] bg-white dark:bg-gray-800 rounded-xl shadow-2xl flex flex-col">
          <div class="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
            <h3 class="text-sm font-semibold text-gray-800 dark:text-gray-200">📖 自定义 CSS 帮助</h3>
            <button @click="showCssHelp = false"
              class="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-100 dark:hover:bg-gray-700">
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M6 18L18 6M6 6L18 18" stroke-linecap="round" />
              </svg>
            </button>
          </div>
          <div class="flex-1 overflow-y-auto p-4 space-y-4 text-sm text-gray-700 dark:text-gray-300">
            <!-- 简介 -->
            <div>
              <h4 class="font-semibold text-gray-800 dark:text-gray-200 mb-2">📌 什么是自定义 CSS？</h4>
              <p class="text-xs">CSS（层叠样式表）是控制网页外观的语言。通过自定义 CSS，你可以深度定制剪贴板管理器的界面外观——修改颜色、字号、间距、圆角、阴影等几乎所有视觉元素。</p>
            </div>

            <!-- 常用选择器 -->
            <div>
              <h4 class="font-semibold text-gray-800 dark:text-gray-200 mb-2">🎯 常用 CSS 选择器</h4>
              <p class="text-xs mb-2">以下是可以用来修改界面元素的选择器：</p>
              <div class="space-y-1">
                <div class="p-2 bg-gray-50 dark:bg-gray-900 rounded-lg">
                  <code class="text-xs text-blue-600 dark:text-blue-400">.clipboard-list</code>
                  <span class="text-xs text-gray-400 ml-2">— 剪贴板列表容器</span>
                </div>
                <div class="p-2 bg-gray-50 dark:bg-gray-900 rounded-lg">
                  <code class="text-xs text-blue-600 dark:text-blue-400">.clipboard-item-wrapper</code>
                  <span class="text-xs text-gray-400 ml-2">— 每个剪贴板条目</span>
                </div>
                <div class="p-2 bg-gray-50 dark:bg-gray-900 rounded-lg">
                  <code class="text-xs text-blue-600 dark:text-blue-400">.clipboard-item-wrapper:hover</code>
                  <span class="text-xs text-gray-400 ml-2">— 条目悬停状态</span>
                </div>
                <div class="p-2 bg-gray-50 dark:bg-gray-900 rounded-lg">
                  <code class="text-xs text-blue-600 dark:text-blue-400">header</code>
                  <span class="text-xs text-gray-400 ml-2">— 搜索栏/工具栏</span>
                </div>
                <div class="p-2 bg-gray-50 dark:bg-gray-900 rounded-lg">
                  <code class="text-xs text-blue-600 dark:text-blue-400">footer</code>
                  <span class="text-xs text-gray-400 ml-2">— 底部 Tab 栏</span>
                </div>
              </div>
            </div>

            <!-- CSS 变量 -->
            <div>
              <h4 class="font-semibold text-gray-800 dark:text-gray-200 mb-2">🎨 CSS 变量</h4>
              <p class="text-xs mb-2">你可以覆盖这些全局变量来快速改变外观：</p>
              <pre class="text-xs p-3 bg-gray-50 dark:bg-gray-900 rounded-lg overflow-x-auto whitespace-pre-wrap">:root {
  --theme-color: #8b5cf6;   /* 主题色 */
}</pre>
            </div>

            <!-- 示例 -->
            <div>
              <h4 class="font-semibold text-gray-800 dark:text-gray-200 mb-2">💡 示例</h4>
              <p class="text-xs mb-2 text-gray-500">示例1：增大列表项间距</p>
              <pre class="text-xs p-3 bg-gray-50 dark:bg-gray-900 rounded-lg overflow-x-auto whitespace-pre-wrap">.clipboard-item-wrapper {
  padding: 12px 16px !important;
  margin-bottom: 4px;
}</pre>
              <p class="text-xs mt-3 mb-2 text-gray-500">示例2：圆角卡片风格</p>
              <pre class="text-xs p-3 bg-gray-50 dark:bg-gray-900 rounded-lg overflow-x-auto whitespace-pre-wrap">.clipboard-item-wrapper {
  border-radius: 12px !important;
  border: 1px solid rgba(0,0,0,0.05) !important;
  margin: 4px 8px !important;
  border-bottom: none !important;
  box-shadow: 0 1px 3px rgba(0,0,0,0.06) !important;
}</pre>
              <p class="text-xs mt-3 mb-2 text-gray-500">示例3：搜索栏字体加粗</p>
              <pre class="text-xs p-3 bg-gray-50 dark:bg-gray-900 rounded-lg overflow-x-auto whitespace-pre-wrap">header input {
  font-weight: 600;
  font-size: 14px;
}</pre>
              <p class="text-xs mt-3 mb-2 text-gray-500">示例4：自定义主题色渐变</p>
              <pre class="text-xs p-3 bg-gray-50 dark:bg-gray-900 rounded-lg overflow-x-auto whitespace-pre-wrap">:root {
  --theme-color: linear-gradient(135deg, #667eea, #764ba2);
}</pre>
            </div>

            <!-- 提示 -->
            <div class="p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
              <h4 class="font-semibold text-amber-700 dark:text-amber-300 mb-1">💡 提示</h4>
              <ul class="text-xs space-y-1 text-amber-600 dark:text-amber-400">
                <li>• 使用 <code class="bg-amber-100 dark:bg-amber-800/50 px-1 rounded">!important</code> 确保覆盖默认样式</li>
                <li>• 修改后点击「保存并应用」即时预览效果</li>
                <li>• 可以通过浏览器开发者工具（F12）检查元素，找到更精确的选择器</li>
                <li>• 如果样式出错，点击「清除」即可恢复默认</li>
              </ul>
            </div>
          </div>
          <div class="p-4 border-t border-gray-200 dark:border-gray-700">
            <button @click="showCssHelp = false"
              class="w-full py-2 text-sm rounded-lg bg-[var(--theme-color)] text-white hover:opacity-90 transition-opacity">知道了</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
