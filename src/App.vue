<script setup lang="ts">
import { ref, onMounted, computed, nextTick } from "vue";
import TitleBar from "./components/TitleBar.vue";
import ClipboardItemComponent from "./components/ClipboardItem.vue";
import SettingsPanel from "./components/SettingsPanel.vue";
import ExpressPanel from "./components/ExpressPanel.vue";
import QuickPhrasesPanel from "./components/QuickPhrasesPanel.vue";
import CodeSnippetsPanel from "./components/CodeSnippetsPanel.vue";
import FilterRulesPanel from "./components/FilterRulesPanel.vue";
import PluginsPanel from "./components/PluginsPanel.vue";
import ImageViewer from "./components/ImageViewer.vue";
import CopyNotification from "./components/CopyNotification.vue";
import {
  getClipboardHistory, searchClipboardHistory, deleteClipboardItem,
  togglePinClipboardItem, toggleFavoriteClipboardItem, updateClipboardItemContent,
  clearClipboardHistory, batchDeleteItems, mergeItems, autoCleanup,
  getFavoriteItems, type ClipboardItem,
} from "./composables/useDatabase";
import { useClipboardListener } from "./composables/useClipboardListener";
import { pasteItem } from "./composables/usePasteAction";
import { useSettings } from "./composables/useSettings";
import { registerGlobalShortcut } from "./composables/useGlobalShortcut";
import { useDragSort } from "./composables/useDragSort";
import { useCustomCss } from "./composables/useCustomCss";
import { usePlugins } from "./composables/usePlugins";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

const { startListening } = useClipboardListener();
const { config, loadSettings, setWindowSize } = useSettings();
const { loadCustomCss } = useCustomCss();
const { loadPlugins } = usePlugins();

const items = ref<ClipboardItem[]>([]);
const favoriteItems = ref<ClipboardItem[]>([]);
const searchQuery = ref("");
const showSettings = ref(false);
const isLoading = ref(true);
const activeMainTab = ref<"clipboard" | "express" | "phrases" | "snippets" | "filter" | "plugins">("clipboard");
const activeClipSubTab = ref<"all" | "text" | "image" | "favorites">("all");
const selectMode = ref(false);
const selectedIds = ref<Set<number>>(new Set());
const focusedIndex = ref(-1);
const editingItem = ref<ClipboardItem | null>(null);
const editContent = ref("");
const ocrLoading = ref(false);
const ocrResult = ref("");
const showOcrResult = ref(false);
const imageUrls = ref<Map<number, string>>(new Map());

/// 图片预览大图
const imageViewerVisible = ref(false);
const imageViewerUrl = ref("");
const imageViewerName = ref("");

/// 复制提醒通知
const copyNotifyVisible = ref(false);
const copyNotifyMessage = ref("");
const copyNotifyType = ref<"success" | "warning" | "info">("success");
let notifyTimer: ReturnType<typeof setTimeout> | null = null;

/// 拖拽排序（使用鼠标事件，非 HTML5 drag API）
const { dragState, startDrag, isDropTarget, isDragging } = useDragSort((fromIdx, toIdx) => {
  // 执行实际重排序：操作 items 数组
  const fromItem = filteredItems.value[fromIdx];
  const toItem = filteredItems.value[toIdx];
  if (!fromItem || !toItem) return;
  const srcIdx = items.value.findIndex(i => i.id === fromItem.id);
  const dstIdx = items.value.findIndex(i => i.id === toItem.id);
  if (srcIdx === -1 || dstIdx === -1 || srcIdx === dstIdx) return;
  const [removed] = items.value.splice(srcIdx, 1);
  // 移除后目标索引可能偏移
  const newDstIdx = items.value.findIndex(i => i.id === toItem.id);
  items.value.splice(fromIdx < toIdx ? newDstIdx + 1 : newDstIdx, 0, removed);
});

/// 拖拽手柄触发拖拽
function handleDragStart(idx: number, e: MouseEvent) {
  startDrag(idx, e);
}

/// 显示复制通知
function showCopyNotify(message: string, type: "success" | "warning" | "info" = "success") {
  copyNotifyMessage.value = message;
  copyNotifyType.value = type;
  copyNotifyVisible.value = true;
  // 通知组件会自动隐藏
}

/// 加载图片条目的缩略图
async function loadImageThumbnails(itemList: ClipboardItem[]) {
  const { appDataDir } = await import("@tauri-apps/api/path");
  const dataDir = await appDataDir();
  for (const item of itemList) {
    if (item.data_type === "image" && !imageUrls.value.has(item.id)) {
      try {
        const url = await invoke<string>("load_image_as_base64", { path: `${dataDir}/images/${item.content}` });
        imageUrls.value.set(item.id, url);
      } catch {
        // 图片可能已删除，跳过
      }
    }
  }
}

const filteredItems = computed(() => {
  let result = activeClipSubTab.value === "favorites" ? favoriteItems.value : items.value;
  if (activeClipSubTab.value === "text") result = result.filter(i => i.data_type === "text");
  else if (activeClipSubTab.value === "image") result = result.filter(i => i.data_type === "image");
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase();
    result = result.filter(i => i.preview?.toLowerCase().includes(q) || i.content?.toLowerCase().includes(q));
  }
  return result;
});

async function refreshList() {
  try {
    items.value = searchQuery.value.trim()
      ? await searchClipboardHistory(searchQuery.value)
      : await getClipboardHistory(200);
    favoriteItems.value = await getFavoriteItems(100);
    // 异步加载图片缩略图
    loadImageThumbnails(items.value);
    loadImageThumbnails(favoriteItems.value);
  } catch (e) { console.error("刷新列表失败:", e); }
}

async function handlePaste(item: ClipboardItem) {
  if (selectMode.value) return;
  await pasteItem(item);
  showCopyNotify(item.data_type === "image" ? "📷 图片已粘贴" : "📋 已粘贴到剪贴板", "success");
  await refreshList();
}
async function handleDelete(id: number) {
  await deleteClipboardItem(id);
  selectedIds.value.delete(id);
  await refreshList();
}
async function handleTogglePin(id: number, pinned: boolean) {
  await togglePinClipboardItem(id, pinned);
  await refreshList();
}
async function handleToggleFavorite(id: number, fav: boolean) {
  await toggleFavoriteClipboardItem(id, fav);
  await refreshList();
}
async function handleClear() {
  await clearClipboardHistory();
  selectedIds.value.clear();
  await refreshList();
}

function toggleSelectMode() {
  selectMode.value = !selectMode.value;
  if (!selectMode.value) selectedIds.value.clear();
}
function handleToggleSelect(id: number) {
  selectedIds.value.has(id) ? selectedIds.value.delete(id) : selectedIds.value.add(id);
}
function toggleSelectAll() {
  selectedIds.value = selectedIds.value.size === filteredItems.value.length
    ? new Set() : new Set(filteredItems.value.map(i => i.id));
}
async function handleBatchDelete() {
  if (selectedIds.value.size === 0) return;
  await batchDeleteItems(Array.from(selectedIds.value));
  selectedIds.value.clear(); selectMode.value = false;
  await refreshList();
}
async function handleMerge() {
  if (selectedIds.value.size < 2) return;
  await mergeItems(Array.from(selectedIds.value));
  selectedIds.value.clear(); selectMode.value = false;
  await refreshList();
}
function openEditDialog(item: ClipboardItem) {
  editingItem.value = item; editContent.value = item.content;
}
async function confirmEdit() {
  if (!editingItem.value) return;
  await updateClipboardItemContent(editingItem.value.id, editContent.value, editContent.value.substring(0, 100));
  editingItem.value = null; editContent.value = "";
  await refreshList();
}
async function handleOcr(item: ClipboardItem) {
  if (item.data_type !== "image") return;
  ocrLoading.value = true; ocrResult.value = ""; showOcrResult.value = true;
  try {
    const { appDataDir } = await import("@tauri-apps/api/path");
    const dataDir = await appDataDir();
    const text = await invoke<string>("ocr_image", { path: `${dataDir}/images/${item.content}` });
    ocrResult.value = text;
  } catch (e) { ocrResult.value = `识别失败: ${e}`; }
  finally { ocrLoading.value = false; }
}
async function copyOcrResult() {
  if (!ocrResult.value) return;
  const { writeText } = await import("@tauri-apps/plugin-clipboard-manager");
  await writeText(ocrResult.value); showOcrResult.value = false;
  showCopyNotify("OCR 结果已复制", "success");
}

/// 图片预览大图
function handlePreviewImage(url: string, name?: string) {
  imageViewerUrl.value = url;
  imageViewerName.value = name || "图片预览";
  imageViewerVisible.value = true;
}
function closeImageViewer() {
  imageViewerVisible.value = false;
}

let searchTimer: ReturnType<typeof setTimeout> | null = null;
function handleSearch() {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => refreshList(), 300);
}

/// 搜索栏 placeholder
const searchPlaceholder = computed(() => {
  switch (activeMainTab.value) {
    case "clipboard": return "搜索历史记录...";
    case "express": return "搜索表情...";
    case "phrases": return "搜索短语...";
    case "snippets": return "搜索代码片段...";
    case "filter": return "搜索过滤规则...";
    case "plugins": return "搜索插件...";
    default: return "搜索...";
  }
});

function handleKeydown(e: KeyboardEvent) {
  if (activeMainTab.value !== "clipboard" || editingItem.value || showOcrResult.value || imageViewerVisible.value) return;
  const list = filteredItems.value;
  if (list.length === 0) return;
  if (e.key === "ArrowDown") { e.preventDefault(); focusedIndex.value = Math.min(focusedIndex.value + 1, list.length - 1); scrollToFocused(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); focusedIndex.value = Math.max(focusedIndex.value - 1, 0); scrollToFocused(); }
  else if (e.key === "Enter" && focusedIndex.value >= 0) { e.preventDefault(); selectMode.value ? handleToggleSelect(list[focusedIndex.value].id) : handlePaste(list[focusedIndex.value]); }
  else if (e.key === "Delete" && focusedIndex.value >= 0) { e.preventDefault(); handleDelete(list[focusedIndex.value].id); }
  else if (e.key === "Escape") { selectMode.value ? (selectMode.value = false, selectedIds.value.clear()) : (focusedIndex.value = -1); }
}
function scrollToFocused() { nextTick(() => { document.querySelector(`[data-idx="${focusedIndex.value}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }); }

let resizeTimer: ReturnType<typeof setTimeout> | null = null;
function handleWindowResize() {
  if (resizeTimer) clearTimeout(resizeTimer);
  resizeTimer = setTimeout(async () => {
    try {
      const win = getCurrentWindow();
      const physicalSize = await win.innerSize();
      const scaleFactor = await win.scaleFactor();
      // 保存逻辑像素（innerSize 返回物理像素，需要转换）
      const logicalWidth = Math.round(physicalSize.width / scaleFactor);
      const logicalHeight = Math.round(physicalSize.height / scaleFactor);
      if (logicalWidth > 0 && logicalHeight > 0) {
        await setWindowSize(logicalWidth, logicalHeight);
      }
    } catch (e) {
      console.error("[App] 保存窗口大小失败:", e);
    }
  }, 500);
}

onMounted(async () => {
  try {
    await loadSettings();
    await loadCustomCss();
    await loadPlugins();
    await refreshList();
    await startListening(refreshList);
    // 快捷键注册单独 try/catch，不阻塞其他初始化
    try {
      await registerGlobalShortcut(config.value.shortcutKey);
      console.log("[App] ✅ 初始全局快捷键注册完成:", config.value.shortcutKey);
    } catch (e) {
      console.error("[App] ❌ 初始全局快捷键注册失败:", e);
    }
    if (config.value.autoCleanupDays > 0) { await autoCleanup(config.value.autoCleanupDays); await refreshList(); }
    // 恢复窗口大小
    if (config.value.windowWidth && config.value.windowHeight) {
      await getCurrentWindow().setSize(new (await import("@tauri-apps/api/dpi")).LogicalSize(config.value.windowWidth, config.value.windowHeight));
    }
    isLoading.value = false;
  } catch (e) { console.error("[App] 初始化失败:", e); isLoading.value = false; }
  getCurrentWindow().onResized(() => handleWindowResize());
});
</script>

<template>
  <div class="h-screen w-screen flex flex-col rounded-xl overflow-hidden shadow-2xl"
    :style="{ backgroundImage: config.bgImageUrl ? `url(${config.bgImageUrl})` : 'none', backgroundSize: 'cover', backgroundPosition: 'center' }"
    @keydown="handleKeydown">
    <!-- 毛玻璃遮罩层 -->
    <div class="absolute inset-0 transition-all duration-200"
      :style="{ backgroundColor: `rgba(255, 255, 255, ${config.bgOpacity / 100})`, backdropFilter: config.bgImageUrl && config.bgOpacity > 40 ? `blur(${Math.max(0, (config.bgOpacity - 40) / 10)}px)` : 'none' }" />

    <!-- 内容层 -->
    <div class="relative z-10 flex flex-col h-full">
      <TitleBar />

      <!-- 搜索栏与工具栏 -->
      <header
        class="h-12 backdrop-blur-md bg-white/40 dark:bg-gray-800/40 flex items-center px-4 gap-3 border-b border-white/20">
        <svg class="w-4 h-4 text-gray-400 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="2">
          <circle cx="11" cy="11" r="8" />
          <path d="M21 21L16.65 16.65" stroke-linecap="round" />
        </svg>
        <input v-model="searchQuery"
          :placeholder="searchPlaceholder"
          class="flex-1 bg-transparent outline-none text-sm text-gray-700 dark:text-gray-300 placeholder-gray-400"
          @input="handleSearch" />

        <!-- 剪贴板模式工具按钮 -->
        <template v-if="activeMainTab === 'clipboard'">
          <button v-if="selectMode && selectedIds.size > 0" @click="handleBatchDelete"
            class="text-xs px-2 py-1 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-red-500 transition-colors">删除({{
              selectedIds.size }})</button>
          <button v-if="selectMode && selectedIds.size >= 2" @click="handleMerge"
            class="text-xs px-2 py-1 rounded hover:bg-blue-100 dark:hover:bg-blue-900/30 text-blue-500 transition-colors">合并</button>
          <button v-if="selectMode" @click="toggleSelectAll"
            class="text-xs px-2 py-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 transition-colors">全选</button>
          <button @click="toggleSelectMode" class="text-xs px-2 py-1 rounded transition-colors"
            :class="selectMode ? 'bg-[var(--theme-color)] text-white' : 'hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500'">多选</button>
          <button v-if="!selectMode" @click="handleClear"
            class="text-xs px-2 py-1 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-red-500 transition-colors">清空</button>
        </template>
        <button @click="showSettings = !showSettings"
          class="w-7 h-7 flex items-center justify-center rounded hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
          <svg class="w-4 h-4 text-gray-500 transition-transform" :class="{ 'rotate-90': showSettings }"
            viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path
              d="M12.22 2h-.44a2 2 0 00-2 2v.18a2 2 0 01-1 1.73l-.43.25a2 2 0 01-2 0l-.15-.08a2 2 0 00-2.73.73l-.22.38a2 2 0 00.73 2.73l.15.1a2 2 0 011 1.72v.51a2 2 0 01-1 1.74l-.15.09a2 2 0 00-.73 2.73l.22.38a2 2 0 002.73.73l.15-.08a2 2 0 012 0l.43.25a2 2 0 011 1.73V20a2 2 0 002 2h.44a2 2 0 002-2v-.18a2 2 0 011-1.73l.43-.25a2 2 0 012 0l.15.08a2 2 0 002.73-.73l.22-.39a2 2 0 00-.73-2.73l-.15-.08a2 2 0 01-1-1.74v-.5a2 2 0 011-1.74l.15-.09a2 2 0 00.73-2.73l-.22-.38a2 2 0 00-2.73-.73l-.15.08a2 2 0 01-2 0l-.43-.25a2 2 0 01-1-1.73V4a2 2 0 00-2-2z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>
      </header>

      <!-- 主内容区 -->
      <main class="flex-1 flex overflow-hidden">
        <!-- 剪贴板列表 -->
        <section v-if="activeMainTab === 'clipboard'" class="flex-1 flex flex-col overflow-hidden">
          <!-- 类型过滤 Tab -->
          <div
            class="flex items-center gap-1 px-4 py-1.5 border-b border-gray-100 dark:border-gray-800 bg-white/30 dark:bg-gray-900/30">
            <button v-for="tab in [
              { key: 'all', label: '全部', icon: '📋' },
              { key: 'text', label: '文本', icon: '📝' },
              { key: 'image', label: '图片', icon: '🖼️' },
              { key: 'favorites', label: '收藏', icon: '⭐' },
            ]" :key="tab.key" @click="activeClipSubTab = tab.key as any; focusedIndex = -1"
              class="px-3 py-1 text-xs rounded-full transition-colors"
              :class="activeClipSubTab === tab.key ? 'bg-[var(--theme-color)] text-white' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'">{{
              tab.icon }} {{ tab.label }}</button>
          </div>

          <!-- 列表区域 -->
          <div class="flex-1 overflow-y-auto">
            <div v-if="isLoading" class="flex items-center justify-center h-full">
              <div class="flex flex-col items-center gap-2">
                <div
                  class="w-6 h-6 border-2 border-[var(--theme-color)] border-t-transparent rounded-full animate-spin" />
                <span class="text-xs text-gray-400">加载中...</span>
              </div>
            </div>
            <div v-else-if="filteredItems.length === 0" class="flex items-center justify-center h-full">
              <div class="text-center">
                <p class="text-4xl mb-2">📋</p>
                <p class="text-sm text-gray-400">{{ searchQuery ? "没有找到匹配的记录" : activeClipSubTab === 'favorites' ?
                  '还没有收藏记录' :
                  "还没有剪贴板记录" }}</p>
                <p class="text-xs text-gray-300 mt-1">复制内容后会自动出现在这里</p>
              </div>
            </div>
            <div v-else class="clipboard-list">
              <div
                v-for="(item, idx) in filteredItems"
                :key="item.id"
                :data-idx="idx"
                class="clipboard-item-wrapper"
                :class="{
                  'drop-target': isDropTarget(idx),
                  'dragging-item': isDragging(idx),
                }"
              >
                <ClipboardItemComponent
                  :item="item"
                  :image-url="imageUrls.get(item.id)"
                  :select-mode="selectMode"
                  :is-selected="selectedIds.has(item.id)"
                  :is-focused="focusedIndex === idx"
                  :is-drop-target="isDropTarget(idx)"
                  :is-dragging="isDragging(idx)"
                  @paste="handlePaste"
                  @delete="handleDelete"
                  @toggle-pin="handleTogglePin"
                  @toggle-favorite="handleToggleFavorite"
                  @toggle-select="handleToggleSelect"
                  @edit="openEditDialog"
                  @ocr="handleOcr"
                  @preview-image="handlePreviewImage"
                  @drag-start="handleDragStart(idx, $event)"
                />
              </div>
            </div>
          </div>
        </section>

        <!-- 表情面板 -->
        <section v-else-if="activeMainTab === 'express'" class="flex-1 overflow-hidden">
          <ExpressPanel />
        </section>

        <!-- 快捷短语面板 -->
        <section v-else-if="activeMainTab === 'phrases'" class="flex-1 overflow-hidden">
          <QuickPhrasesPanel />
        </section>

        <!-- 代码片段面板 -->
        <section v-else-if="activeMainTab === 'snippets'" class="flex-1 overflow-hidden">
          <CodeSnippetsPanel />
        </section>

        <!-- 过滤规则面板 -->
        <section v-else-if="activeMainTab === 'filter'" class="flex-1 overflow-hidden">
          <FilterRulesPanel />
        </section>

        <!-- 插件面板 -->
        <section v-else-if="activeMainTab === 'plugins'" class="flex-1 overflow-hidden">
          <PluginsPanel />
        </section>

        <!-- 设置面板 -->
        <SettingsPanel v-if="showSettings" @close="showSettings = false" />
      </main>

      <!-- 底部 Tab 栏 -->
      <footer class="h-10 backdrop-blur-md bg-white/40 dark:bg-gray-800/40 flex items-center border-t border-white/20">
        <button v-for="tab in [
          { key: 'clipboard', label: '剪贴板', icon: 'M3 3h18v18H3zM9 3v18' },
          { key: 'express', label: '表情', icon: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01' },
          { key: 'phrases', label: '短语', icon: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zM14 2v6h6M16 13H8M16 17H8M10 9H8' },
          { key: 'snippets', label: '代码', icon: 'M16 18l6-6-6-6M8 6l-6 6 6 6' },
          { key: 'filter', label: '过滤', icon: 'M3 4h18l-7 8.5V18l-4 2v-7.5L3 4z' },
          { key: 'plugins', label: '插件', icon: 'M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5' },
        ]" :key="tab.key" @click="activeMainTab = tab.key as any; focusedIndex = -1"
          class="flex-1 h-full flex items-center justify-center gap-1 text-xs transition-colors"
          :class="activeMainTab === tab.key ? 'text-[var(--theme-color)] font-medium' : 'text-gray-400 hover:text-gray-600'">
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path :d="tab.icon" />
          </svg>
          <span class="hidden sm:inline">{{ tab.label }}</span>
        </button>
      </footer>
    </div>

    <!-- 编辑弹窗 -->
    <div v-if="editingItem" class="absolute inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-sm">
      <div class="w-96 bg-white dark:bg-gray-800 rounded-xl shadow-2xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold text-gray-800 dark:text-gray-200">✏️ 编辑内容</h3>
          <button @click="editingItem = null"
            class="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-100 dark:hover:bg-gray-700">
            <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M6 18L18 6M6 6L18 18" stroke-linecap="round" />
            </svg>
          </button>
        </div>
        <textarea v-model="editContent" rows="6"
          class="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-transparent focus:outline-none focus:border-[var(--theme-color)] resize-none" />
        <div class="flex gap-2">
          <button @click="editingItem = null"
            class="flex-1 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">取消</button>
          <button @click="confirmEdit"
            class="flex-1 py-2 text-sm rounded-lg bg-[var(--theme-color)] text-white hover:opacity-90 transition-opacity">保存</button>
        </div>
      </div>
    </div>

    <!-- OCR 结果弹窗 -->
    <div v-if="showOcrResult"
      class="absolute inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-sm">
      <div class="w-96 bg-white dark:bg-gray-800 rounded-xl shadow-2xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold text-gray-800 dark:text-gray-200">🔍 OCR 识别结果</h3>
          <button @click="showOcrResult = false"
            class="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-100 dark:hover:bg-gray-700">
            <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M6 18L18 6M6 6L18 18" stroke-linecap="round" />
            </svg>
          </button>
        </div>
        <div v-if="ocrLoading" class="flex items-center justify-center py-8">
          <div class="w-6 h-6 border-2 border-[var(--theme-color)] border-t-transparent rounded-full animate-spin" />
        </div>
        <div v-else class="p-3 max-h-48 overflow-y-auto bg-gray-50 dark:bg-gray-900 rounded-lg">
          <p class="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">{{ ocrResult }}</p>
        </div>
        <button v-if="ocrResult && !ocrLoading" @click="copyOcrResult"
          class="w-full py-2 text-sm rounded-lg bg-[var(--theme-color)] text-white hover:opacity-90 transition-opacity">复制结果</button>
      </div>
    </div>

    <!-- 图片预览大图 -->
    <ImageViewer
      :visible="imageViewerVisible"
      :image-url="imageViewerUrl"
      :image-name="imageViewerName"
      @close="closeImageViewer"
    />

    <!-- 复制通知 -->
    <CopyNotification
      :visible="copyNotifyVisible"
      :message="copyNotifyMessage"
      :type="copyNotifyType"
    />
  </div>
</template>

<style scoped>
/* 拖拽排序样式 */
.clipboard-item-wrapper {
  transition: transform 0.15s ease, opacity 0.15s ease;
}

.clipboard-item-wrapper.dragging-item {
  opacity: 0.4;
  transform: scale(0.98);
}

.clipboard-item-wrapper.drop-target {
  box-shadow: 0 -2px 0 0 var(--theme-color, #8b5cf6);
}
</style>
