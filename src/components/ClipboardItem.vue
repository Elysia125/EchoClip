<script setup lang="ts">
import { ref, computed } from "vue";
import type { ClipboardItem } from "../composables/useDatabase";
import { extractUrls, isLinkItem, getSiteInfo, getDomain } from "../composables/useUrlDetector";
import { openUrl } from "@tauri-apps/plugin-opener";

const props = defineProps<{
  item: ClipboardItem;
  imageUrl?: string;
  isSelected?: boolean;
  isFocused?: boolean;
  selectMode?: boolean;
  isDropTarget?: boolean;
  isDragging?: boolean;
}>();

const emit = defineEmits<{
  (e: "paste", item: ClipboardItem): void;
  (e: "delete", id: number): void;
  (e: "togglePin", id: number, pinned: boolean): void;
  (e: "toggleFavorite", id: number, favorite: boolean): void;
  (e: "toggleSelect", id: number): void;
  (e: "edit", item: ClipboardItem): void;
  (e: "ocr", item: ClipboardItem): void;
  (e: "previewImage", imageUrl: string, imageName?: string): void;
  (e: "dragStart", event: MouseEvent): void;
}>();

/// 预览弹窗
const showPreview = ref(false);
let previewTimer: ReturnType<typeof setTimeout> | null = null;

/// 链接信息计算
const linkInfo = computed(() => {
  if (props.item.data_type !== "text") return null;
  const text = props.item.content;
  const urls = extractUrls(text);
  if (urls.length === 0) return null;
  const mainUrl = urls[0];
  const site = getSiteInfo(mainUrl);
  return {
    isLink: isLinkItem(text),
    urls,
    mainUrl,
    site,
    domain: getDomain(mainUrl),
  };
});

function onMouseEnter() {
  previewTimer = setTimeout(() => {
    if (props.item.data_type === "text" && props.item.content.length > 100) {
      showPreview.value = true;
    }
  }, 500);
}

function onMouseLeave() {
  if (previewTimer) {
    clearTimeout(previewTimer);
    previewTimer = null;
  }
  showPreview.value = false;
}

function formatTime(dateStr: string): string {
  const d = new Date(dateStr + "Z");
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "刚刚";
  if (mins < 60) return `${mins}分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}天前`;
  return d.toLocaleDateString("zh-CN");
}

/// 在浏览器中打开链接
async function openLink(url: string) {
  try {
    await openUrl(url);
  } catch (e) {
    console.error("[ClipboardItem] 打开链接失败:", e);
  }
}

/// 点击图片缩略图打开大图预览
function handleImageClick() {
  if (props.imageUrl) {
    emit("previewImage", props.imageUrl, props.item.content);
  }
}
</script>

<template>
  <div
    class="group relative flex items-start gap-3 p-3 border-b border-gray-200/50 dark:border-gray-700/50 hover:bg-[var(--theme-color)]/5 transition-colors"
    :class="{
      'bg-amber-50/50 dark:bg-amber-900/20': item.is_pinned && !isSelected,
      'bg-[var(--theme-color)]/10 ring-1 ring-[var(--theme-color)]/30': isSelected,
      'bg-blue-50/50 dark:bg-blue-900/20 ring-1 ring-blue-200 dark:ring-blue-800': isFocused && !isSelected,
      'ring-2 ring-[var(--theme-color)]/50 ring-inset': isDropTarget,
      'opacity-40 scale-[0.98]': isDragging,
    }"
    @click="selectMode ? emit('toggleSelect', item.id) : emit('paste', item)"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
  >
    <!-- 拖拽手柄 -->
    <div
      v-if="!selectMode"
      class="drag-handle mt-1 flex-shrink-0 cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-40 hover:!opacity-100 transition-opacity select-none"
      title="拖拽排序"
      @mousedown.prevent.stop="emit('dragStart', $event)"
    >
      <svg class="w-4 h-4 text-gray-400" viewBox="0 0 24 24" fill="currentColor">
        <circle cx="9" cy="6" r="1.5" />
        <circle cx="15" cy="6" r="1.5" />
        <circle cx="9" cy="12" r="1.5" />
        <circle cx="15" cy="12" r="1.5" />
        <circle cx="9" cy="18" r="1.5" />
        <circle cx="15" cy="18" r="1.5" />
      </svg>
    </div>

    <!-- 多选复选框 -->
    <div v-if="selectMode" class="mt-1 flex-shrink-0">
      <div
        class="w-4 h-4 rounded border-2 flex items-center justify-center transition-colors"
        :class="isSelected
          ? 'bg-[var(--theme-color)] border-[var(--theme-color)]'
          : 'border-gray-300 dark:border-gray-600'"
      >
        <svg v-if="isSelected" class="w-3 h-3 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
          <path d="M5 12l5 5L20 7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </div>
    </div>

    <!-- 置顶标记 -->
    <button
      v-if="!selectMode"
      class="mt-0.5 flex-shrink-0"
      @click.stop="emit('togglePin', item.id, !item.is_pinned)"
    >
      <svg
        class="w-4 h-4 transition-colors"
        :class="
          item.is_pinned
            ? 'text-[var(--theme-color)] fill-[var(--theme-color)]'
            : 'text-gray-300 dark:text-gray-600 group-hover:text-gray-400'
        "
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <path d="M12 2L12 12M12 12L8 8M12 12L16 8M7 22H17M10 22V16H14V22" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>

    <!-- 内容区 -->
    <div class="flex-1 min-w-0">
      <!-- 图片预览 -->
      <div v-if="item.data_type === 'image'" class="flex items-center gap-2">
        <div
          class="w-16 h-12 rounded overflow-hidden bg-gray-100 dark:bg-gray-800 flex-shrink-0 flex items-center justify-center cursor-zoom-in hover:ring-2 hover:ring-[var(--theme-color)] transition-all"
          @click.stop="handleImageClick"
          title="点击查看大图"
        >
          <img v-if="imageUrl" :src="imageUrl" class="w-full h-full object-cover" alt="剪贴板图片" />
          <span v-else class="text-xs text-gray-400">🖼️</span>
        </div>
        <div class="flex flex-col gap-0.5">
          <span class="text-xs text-gray-500 dark:text-gray-400">图片 · {{ formatTime(item.created_at) }}</span>
          <!-- 操作按钮行 -->
          <div class="flex items-center gap-2">
            <button
              @click.stop="emit('ocr', item)"
              class="flex items-center gap-1 text-xs text-blue-500 hover:text-blue-600 dark:text-blue-400 transition-colors w-fit"
            >
              <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="9" y1="13" x2="15" y2="13" />
                <line x1="9" y1="17" x2="15" y2="17" />
              </svg>
              识别文字
            </button>
            <button
              v-if="imageUrl"
              @click.stop="emit('previewImage', imageUrl, item.content)"
              class="flex items-center gap-1 text-xs text-[var(--theme-color)] hover:underline transition-colors w-fit"
            >
              <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              大图
            </button>
          </div>
        </div>
      </div>

      <!-- 链接类型预览 -->
      <div v-else-if="linkInfo && linkInfo.isLink" class="flex flex-col gap-1">
        <div class="flex items-center gap-2">
          <span class="text-base shrink-0">{{ linkInfo.site.icon }}</span>
          <div class="flex-1 min-w-0">
            <p class="text-sm text-gray-800 dark:text-gray-200 truncate font-medium">{{ linkInfo.site.name }}</p>
            <p class="text-xs text-blue-500 dark:text-blue-400 truncate">{{ linkInfo.mainUrl }}</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-xs text-gray-400">链接 · {{ formatTime(item.created_at) }}</span>
          <button
            @click.stop="openLink(linkInfo.mainUrl)"
            class="flex items-center gap-1 text-xs text-[var(--theme-color)] hover:underline transition-colors"
          >
            <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
              <polyline points="15 3 21 3 21 9" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
            打开
          </button>
        </div>
      </div>

      <!-- 包含链接的文本预览 -->
      <div v-else-if="linkInfo && !linkInfo.isLink" class="flex flex-col gap-1">
        <p class="text-sm text-gray-800 dark:text-gray-200 truncate">
          {{ item.preview || item.content.substring(0, 100) }}
        </p>
        <div class="flex items-center gap-2">
          <span class="text-xs text-gray-400">{{ formatTime(item.created_at) }}</span>
          <button
            @click.stop="openLink(linkInfo.mainUrl)"
            class="flex items-center gap-1 text-xs text-[var(--theme-color)] hover:underline transition-colors"
            :title="'打开 ' + linkInfo.mainUrl"
          >
            <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
              <polyline points="15 3 21 3 21 9" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
            {{ linkInfo.site.icon }} {{ linkInfo.site.name }}
          </button>
        </div>
      </div>

      <!-- 普通文本预览 -->
      <div v-else class="flex flex-col gap-1">
        <p class="text-sm text-gray-800 dark:text-gray-200 truncate">
          {{ item.preview || item.content.substring(0, 100) }}
        </p>
        <span class="text-xs text-gray-400">{{ formatTime(item.created_at) }}</span>
      </div>
    </div>

    <!-- 操作按钮组 -->
    <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
      <!-- 收藏 -->
      <button
        @click.stop="emit('toggleFavorite', item.id, !item.is_favorite)"
        class="w-6 h-6 flex items-center justify-center rounded hover:bg-yellow-100 dark:hover:bg-yellow-900/30 transition-colors"
        :title="item.is_favorite ? '取消收藏' : '收藏'"
      >
        <svg
          class="w-3.5 h-3.5 transition-colors"
          :class="item.is_favorite ? 'text-yellow-500 fill-yellow-500' : 'text-gray-400 hover:text-yellow-500'"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      </button>
      <!-- 编辑（仅文本） -->
      <button
        v-if="item.data_type === 'text'"
        @click.stop="emit('edit', item)"
        class="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
        title="编辑"
      >
        <svg class="w-3 h-3 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
        </svg>
      </button>
      <!-- 删除 -->
      <button
        @click.stop="emit('delete', item.id)"
        class="w-6 h-6 flex items-center justify-center rounded hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors"
        title="删除"
      >
        <svg class="w-3.5 h-3.5 text-gray-400 hover:text-red-500 transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M6 18L18 6M6 6L18 18" stroke-linecap="round" />
        </svg>
      </button>
    </div>

    <!-- 悬浮预览弹窗 -->
    <div
      v-if="showPreview && item.data_type === 'text'"
      class="absolute left-3 right-3 top-full z-30 mt-1 p-3 bg-white dark:bg-gray-800 rounded-lg shadow-xl border border-gray-200 dark:border-gray-700 max-h-48 overflow-y-auto"
    >
      <p class="text-xs text-gray-700 dark:text-gray-300 whitespace-pre-wrap break-all">{{ item.content }}</p>
      <!-- 预览中的链接列表 -->
      <div v-if="linkInfo && linkInfo.urls.length > 1" class="mt-2 pt-2 border-t border-gray-200 dark:border-gray-700 space-y-1">
        <p class="text-xs text-gray-400">📎 链接 ({{ linkInfo.urls.length }})</p>
        <button
          v-for="(url, i) in linkInfo.urls.slice(0, 5)"
          :key="i"
          @click.stop="openLink(url)"
          class="block text-xs text-blue-500 hover:underline truncate w-full text-left"
        >
          {{ getSiteInfo(url).icon }} {{ url }}
        </button>
      </div>
    </div>
  </div>
</template>
