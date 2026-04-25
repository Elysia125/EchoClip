<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from "vue";

const props = defineProps<{
  visible: boolean;
  imageUrl: string;
  imageName?: string;
}>();

const emit = defineEmits<{
  (e: "close"): void;
}>();

const scale = ref(1);
const translateX = ref(0);
const translateY = ref(0);
const isDragging = ref(false);
const dragStart = ref({ x: 0, y: 0 });
const lastTranslate = ref({ x: 0, y: 0 });

/// 鼠标滚轮缩放
function onWheel(e: WheelEvent) {
  e.preventDefault();
  const delta = e.deltaY > 0 ? -0.1 : 0.1;
  scale.value = Math.max(0.1, Math.min(10, scale.value + delta));
}

/// 拖拽移动
function onMouseDown(e: MouseEvent) {
  if (e.button !== 0) return;
  isDragging.value = true;
  dragStart.value = { x: e.clientX, y: e.clientY };
  lastTranslate.value = { x: translateX.value, y: translateY.value };
}

function onMouseMove(e: MouseEvent) {
  if (!isDragging.value) return;
  translateX.value = lastTranslate.value.x + (e.clientX - dragStart.value.x);
  translateY.value = lastTranslate.value.y + (e.clientY - dragStart.value.y);
}

function onMouseUp() {
  isDragging.value = false;
}

/// 重置视图
function resetView() {
  scale.value = 1;
  translateX.value = 0;
  translateY.value = 0;
}

/// 缩放控制
function zoomIn() {
  scale.value = Math.min(10, scale.value + 0.25);
}
function zoomOut() {
  scale.value = Math.max(0.1, scale.value - 0.25);
}

/// 适配窗口
function fitToWindow() {
  scale.value = 1;
  translateX.value = 0;
  translateY.value = 0;
}

/// 键盘快捷键
function onKeydown(e: KeyboardEvent) {
  if (!props.visible) return;
  if (e.key === "Escape") {
    emit("close");
  } else if (e.key === "+" || e.key === "=") {
    zoomIn();
  } else if (e.key === "-") {
    zoomOut();
  } else if (e.key === "0") {
    fitToWindow();
  }
}

watch(() => props.visible, (val) => {
  if (val) {
    resetView();
    document.addEventListener("keydown", onKeydown);
  } else {
    document.removeEventListener("keydown", onKeydown);
  }
});

onUnmounted(() => {
  document.removeEventListener("keydown", onKeydown);
});
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="visible"
        class="fixed inset-0 z-[9999] bg-black/90 flex flex-col select-none"
        @click.self="emit('close')"
        @wheel="onWheel"
      >
        <!-- 顶部工具栏 -->
        <div class="flex items-center justify-between px-4 py-2 bg-black/50 text-white">
          <div class="flex items-center gap-3">
            <span class="text-sm text-gray-300">{{ imageName || "图片预览" }}</span>
          </div>
          <div class="flex items-center gap-2">
            <button
              @click="zoomOut"
              class="w-8 h-8 flex items-center justify-center rounded hover:bg-white/20 transition-colors"
              title="缩小 (-)"
            >
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M5 12h14" stroke-linecap="round" />
              </svg>
            </button>
            <span class="text-xs text-gray-300 w-12 text-center">{{ Math.round(scale * 100) }}%</span>
            <button
              @click="zoomIn"
              class="w-8 h-8 flex items-center justify-center rounded hover:bg-white/20 transition-colors"
              title="放大 (+)"
            >
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 5v14M5 12h14" stroke-linecap="round" />
              </svg>
            </button>
            <button
              @click="fitToWindow"
              class="w-8 h-8 flex items-center justify-center rounded hover:bg-white/20 transition-colors"
              title="适应窗口 (0)"
            >
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
              </svg>
            </button>
            <div class="w-px h-5 bg-white/20 mx-1" />
            <button
              @click="emit('close')"
              class="w-8 h-8 flex items-center justify-center rounded hover:bg-white/20 transition-colors"
              title="关闭 (Esc)"
            >
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M6 18L18 6M6 6L18 18" stroke-linecap="round" />
              </svg>
            </button>
          </div>
        </div>

        <!-- 图片展示区 -->
        <div
          class="flex-1 overflow-hidden cursor-grab flex items-center justify-center"
          :class="{ 'cursor-grabbing': isDragging }"
          @mousedown="onMouseDown"
          @mousemove="onMouseMove"
          @mouseup="onMouseUp"
          @mouseleave="onMouseUp"
        >
          <img
            :src="imageUrl"
            :style="{
              transform: `translate(${translateX}px, ${translateY}px) scale(${scale})`,
              transition: isDragging ? 'none' : 'transform 0.1s ease-out',
            }"
            class="max-w-none pointer-events-none"
            alt="图片预览"
            draggable="false"
          />
        </div>

        <!-- 底部提示 -->
        <div class="flex items-center justify-center px-4 py-1.5 bg-black/50 text-xs text-gray-400">
          滚轮缩放 · 拖拽移动 · Esc 关闭
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
