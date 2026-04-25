<script setup lang="ts">
import { ref, watch } from "vue";

const props = defineProps<{
  visible: boolean;
  message: string;
  type?: "success" | "warning" | "info";
}>();

const show = ref(false);
const progress = ref(100);

let timer: ReturnType<typeof setTimeout> | null = null;
let progressTimer: ReturnType<typeof setInterval> | null = null;

const DURATION = 2000; // 2秒显示时间
const ICONS = {
  success: "✅",
  warning: "⚠️",
  info: "ℹ️",
};

const BG_COLORS = {
  success: "bg-green-500/90",
  warning: "bg-amber-500/90",
  info: "bg-blue-500/90",
};

watch(() => props.visible, (val) => {
  if (val) {
    show.value = true;
    progress.value = 100;

    // 清除之前的计时器
    if (timer) clearTimeout(timer);
    if (progressTimer) clearInterval(progressTimer);

    // 进度条动画
    const step = 100 / (DURATION / 50);
    progressTimer = setInterval(() => {
      progress.value = Math.max(0, progress.value - step);
    }, 50);

    // 自动关闭
    timer = setTimeout(() => {
      show.value = false;
      if (progressTimer) clearInterval(progressTimer);
    }, DURATION);
  } else {
    show.value = false;
    if (timer) clearTimeout(timer);
    if (progressTimer) clearInterval(progressTimer);
  }
});
</script>

<template>
  <Teleport to="body">
    <Transition name="slide-down">
      <div
        v-if="show"
        class="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] min-w-[200px] max-w-[400px]"
      >
        <div
          class="px-4 py-2.5 rounded-lg shadow-lg text-white text-sm flex items-center gap-2 overflow-hidden"
          :class="BG_COLORS[type || 'success']"
        >
          <span class="text-base shrink-0">{{ ICONS[type || 'success'] }}</span>
          <span class="truncate">{{ message }}</span>
          <!-- 进度条 -->
          <div
            class="absolute bottom-0 left-0 h-0.5 bg-white/40 transition-all duration-50"
            :style="{ width: progress + '%' }"
          />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.slide-down-enter-active {
  transition: all 0.3s ease-out;
}
.slide-down-leave-active {
  transition: all 0.2s ease-in;
}
.slide-down-enter-from {
  opacity: 0;
  transform: translate(-50%, -20px);
}
.slide-down-leave-to {
  opacity: 0;
  transform: translate(-50%, -10px);
}
</style>
