<script setup lang="ts">
import { getCurrentWindow } from "@tauri-apps/api/window";

const minimize = async () => {
  await getCurrentWindow().minimize();
};

const toggleMaximize = async () => {
  const window = getCurrentWindow();
  await window.toggleMaximize();
};

const close = async () => {
  await getCurrentWindow().hide();
};
</script>

<template>
  <div
    class="titlebar-drag flex items-center justify-between h-9 px-3 backdrop-blur-md bg-white/60 dark:bg-gray-900/60 border-b border-white/20"
  >
    <div class="flex items-center gap-2">
      <span class="text-xs font-medium text-gray-600 dark:text-gray-300">
        📋 Clipboard Manager
      </span>
    </div>
    <div class="titlebar-no-drag flex items-center gap-1">
      <button
        @click="minimize"
        class="w-7 h-7 flex items-center justify-center rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
      >
        <svg class="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none">
          <rect y="5" width="12" height="2" rx="1" fill="currentColor" />
        </svg>
      </button>
      <button
        @click="toggleMaximize"
        class="w-7 h-7 flex items-center justify-center rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
      >
        <svg class="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none">
          <rect x="1" y="1" width="10" height="10" rx="1" stroke="currentColor" stroke-width="1.5" />
        </svg>
      </button>
      <button
        @click="close"
        class="w-7 h-7 flex items-center justify-center rounded hover:bg-red-500/80 hover:text-white transition-colors"
      >
        <svg class="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none">
          <path d="M2 2L10 10M10 2L2 10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
      </button>
    </div>
  </div>
</template>
