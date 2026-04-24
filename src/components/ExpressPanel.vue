<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from "vue";
import { kaomojiCategories, emojiCategories, memeCategories, allCategories, type EmojiCategory } from "../data/emojiData";
import { Store } from "@tauri-apps/plugin-store";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { readTextFile, readDir, mkdir, exists, writeTextFile } from "@tauri-apps/plugin-fs";
import { appDataDir } from "@tauri-apps/api/path";
import { open } from "@tauri-apps/plugin-dialog";

/// 表情项目类型
interface EmojiItem {
  text: string;
  display: string;
  type: "kaomoji" | "emoji" | "meme" | "image";
  imageUrl?: string;
}

/// 最近使用记录
const recentItems = ref<EmojiItem[]>([]);
const maxRecent = 30;

/// 当前选中大分类
const activeTab = ref("kaomoji");

/// 当前子分类索引
const activeSubIndex = ref(0);

/// 搜索关键词
const searchQuery = ref("");

/// 自定义表情数据（从文件热加载）
const customCategories = ref<EmojiCategory[]>([]);

/// 自定义图片表情
const customImageItems = ref<EmojiItem[]>([]);

/// ============ 添加表情弹窗状态 ============
const showAddDialog = ref(false);
const addType = ref<"text" | "image">("text");
const addText = ref("");
const addCategoryName = ref("");
const addCategoryIcon = ref("📝");
const addTargetCategory = ref("");  // 空字符串=新建分类
const addImagePath = ref("");
const addImagePreview = ref("");
const addLoading = ref(false);
const addError = ref("");

/// 图标选择列表
const iconOptions = ["📝", "💜", "🔥", "⭐", "🎮", "🎵", "💼", "🐟", "🐱", "🌈", "🎉", "☀️", "🍀", "🎯", "💡", "🎭"];

/// 所有分类（包含自定义）
const allTabList = computed(() => {
  const tabs = [...allCategories];
  if (customCategories.value.length > 0 || customImageItems.value.length > 0) {
    tabs.push({ key: "custom", label: "自定义", icon: "📂", categories: customCategories.value });
  }
  return tabs;
});

/// 当前大分类的子分类列表
const currentCategories = computed<EmojiCategory[]>(() => {
  if (activeTab.value === "custom") return customCategories.value;
  switch (activeTab.value) {
    case "kaomoji": return kaomojiCategories;
    case "emoji": return emojiCategories;
    case "meme": return memeCategories;
    default: return [];
  }
});

/// 当前列表的显示类型
const currentItemType = computed(() => {
  if (activeTab.value === "custom") return "meme" as const;
  return activeTab.value as "kaomoji" | "emoji" | "meme";
});

/// 过滤后的项目
const filteredItems = computed<EmojiItem[]>(() => {
  let rawItems: string[] = [];

  if (activeTab.value === "custom" && customImageItems.value.length > 0 && activeSubIndex.value >= customCategories.value.length) {
    return customImageItems.value;
  }

  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase();
    for (const cat of currentCategories.value) {
      for (const item of cat.items) {
        if (item.toLowerCase().includes(q)) {
          rawItems.push(item);
        }
      }
    }
  } else {
    const cat = currentCategories.value[activeSubIndex.value];
    if (cat) rawItems = cat.items;
  }

  return rawItems.map(text => ({
    text,
    display: text,
    type: currentItemType.value,
  }));
});

/// 已有自定义分类名称列表（供"添加到已有分类"选择）
const existingCategoryNames = computed(() => {
  return customCategories.value.map(c => c.label);
});

// ========== 最近使用 ==========

async function loadRecent() {
  try {
    const store = await Store.load("emoji_recent.json");
    const data = await store.get<EmojiItem[]>("recent");
    if (data) recentItems.value = data;
  } catch { /* 首次不存在 */ }
}

async function saveRecent() {
  try {
    const store = await Store.load("emoji_recent.json");
    await store.set("recent", recentItems.value);
    await store.save();
  } catch (e) {
    console.error("[ExpressPanel] 保存最近使用失败:", e);
  }
}

function addToRecent(item: EmojiItem) {
  recentItems.value = recentItems.value.filter((r) => r.text !== item.text);
  recentItems.value.unshift(item);
  if (recentItems.value.length > maxRecent) {
    recentItems.value = recentItems.value.slice(0, maxRecent);
  }
  saveRecent();
}

// ========== 粘贴/复制 ==========

async function handlePaste(item: EmojiItem) {
  try {
    addToRecent(item);
    await writeText(item.text);
    await getCurrentWindow().hide();
    setTimeout(async () => {
      await invoke("simulate_paste");
    }, 100);
  } catch (e) {
    console.error("[ExpressPanel] 粘贴失败:", e);
  }
}

async function handleCopy(item: EmojiItem) {
  try {
    addToRecent(item);
    await writeText(item.text);
  } catch (e) {
    console.error("[ExpressPanel] 复制失败:", e);
  }
}

function switchTab(key: string) {
  activeTab.value = key;
  activeSubIndex.value = 0;
  searchQuery.value = "";
}

function isSingleEmoji(item: EmojiItem): boolean {
  return item.type === "emoji" && item.text.length <= 2;
}

// ========== 添加表情 ==========

function openAddDialog() {
  showAddDialog.value = true;
  addType.value = "text";
  addText.value = "";
  addCategoryName.value = "";
  addCategoryIcon.value = "📝";
  addTargetCategory.value = customCategories.value.length > 0 ? customCategories.value[0].label : "";
  addImagePath.value = "";
  addImagePreview.value = "";
  addError.value = "";
}

function closeAddDialog() {
  showAddDialog.value = false;
}

async function selectAddImage() {
  try {
    const result = await open({
      filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "gif", "webp"] }],
      multiple: false,
    });
    if (result) {
      const filePath = Array.isArray(result) ? result[0] : result;
      if (filePath) {
        addImagePath.value = filePath;
        // 预览
        try {
          addImagePreview.value = await invoke<string>("load_image_as_base64", { path: filePath });
        } catch {
          addImagePreview.value = "";
        }
      }
    }
  } catch (e) {
    console.error("[ExpressPanel] 选择图片失败:", e);
  }
}

/// 确认添加
async function confirmAdd() {
  if (addLoading.value) return;

  if (addType.value === "text" && !addText.value.trim()) {
    addError.value = "请输入表情内容";
    return;
  }
  if (addType.value === "image" && !addImagePath.value) {
    addError.value = "请选择图片";
    return;
  }

  addLoading.value = true;
  addError.value = "";
  try {
    const dataDir = await appDataDir();
    const customDir = `${dataDir}/custom_emoji`;
    if (!(await exists(customDir))) {
      await mkdir(customDir, { recursive: true });
    }

    if (addType.value === "image") {
      // === 添加图片表情：通过 Rust 端复制文件 ===
      const srcPath = addImagePath.value;
      const fileName = srcPath.split(/[/\\]/).pop() || "image.png";
      const destPath = `${customDir}/images/${fileName}`;

      // copy_file 会自动创建目标目录
      await invoke("copy_file", { src: srcPath, dest: destPath });

    } else {
      // === 添加文字/颜文字/表情包 ===
      const text = addText.value.trim();

      if (addTargetCategory.value) {
        // 添加到已有分类：找到对应的 JSON 文件，追加 item
        const entries = await readDir(customDir);
        const jsonFiles = entries.filter(e => e.name.endsWith(".json") && !e.isDirectory);

        let found = false;
        for (const file of jsonFiles) {
          const filePath = `${customDir}/${file.name}`;
          try {
            const content = await readTextFile(filePath);
            const data = JSON.parse(content);
            const cats: EmojiCategory[] = Array.isArray(data) ? data : [data];

            for (const cat of cats) {
              if (cat.label === addTargetCategory.value) {
                if (!cat.items.includes(text)) {
                  cat.items.push(text);
                }
                found = true;
                break;
              }
            }

            if (found) {
              await writeTextFile(filePath, JSON.stringify(cats, null, 2));
              break;
            }
          } catch {
            // 跳过解析失败的文件
          }
        }

        if (!found) {
          addError.value = `未找到分类「${addTargetCategory.value}」，请新建分类`;
          return;
        }
      } else {
        // 新建分类：创建新的 JSON 文件
        const catName = addCategoryName.value.trim() || "我的表情";
        const newCat: EmojiCategory = {
          label: catName,
          icon: addCategoryIcon.value,
          items: [text],
        };
        const fileName = `${catName}_${Date.now()}.json`;
        await writeTextFile(`${customDir}/${fileName}`, JSON.stringify(newCat, null, 2));
      }
    }

    // 立即刷新自定义数据
    await loadCustomData();

    // 切换到自定义 Tab
    if (activeTab.value !== "custom") {
      switchTab("custom");
    }

    closeAddDialog();
  } catch (e) {
    console.error("[ExpressPanel] 添加表情失败:", e);
    addError.value = `添加失败: ${e}`;
  } finally {
    addLoading.value = false;
  }
}

// ========== 热更新 ==========

let watchTimer: ReturnType<typeof setInterval> | null = null;

async function loadCustomData() {
  try {
    const dataDir = await appDataDir();
    const customDir = `${dataDir}/custom_emoji`;

    if (!(await exists(customDir))) {
      await mkdir(customDir, { recursive: true });
    }

    const entries = await readDir(customDir);
    const jsonFiles = entries.filter(e => e.name.endsWith(".json") && !e.isDirectory);

    const loadedCategories: EmojiCategory[] = [];
    const loadedImages: EmojiItem[] = [];

    for (const file of jsonFiles) {
      try {
        const content = await readTextFile(`${customDir}/${file.name}`);
        const data = JSON.parse(content) as EmojiCategory | EmojiCategory[];
        const cats = Array.isArray(data) ? data : [data];
        loadedCategories.push(...cats);
      } catch (e) {
        console.warn(`[ExpressPanel] 加载 ${file.name} 失败:`, e);
      }
    }

    // 图片
    const imagesDir = `${customDir}/images`;
    if (await exists(imagesDir)) {
      try {
        const imgEntries = await readDir(imagesDir);
        const imgFiles = imgEntries.filter(e =>
          !e.isDirectory && /\.(png|jpg|jpeg|gif|webp)$/i.test(e.name)
        );

        for (const img of imgFiles) {
          const imgPath = `${imagesDir}/${img.name}`;
          try {
            const dataUrl = await invoke<string>("load_image_as_base64", { path: imgPath });
            const name = img.name.replace(/\.[^.]+$/, "");
            loadedImages.push({
              text: `[${name}]`,
              display: name,
              type: "image",
              imageUrl: dataUrl,
            });
          } catch (e) {
            console.warn(`[ExpressPanel] 加载图片 ${img.name} 失败:`, e);
          }
        }
      } catch (e) {
        console.warn("[ExpressPanel] 读取 images 目录失败:", e);
      }
    }

    if (loadedImages.length > 0) {
      loadedCategories.push({
        label: "图片表情",
        icon: "🖼️",
        items: loadedImages.map(i => i.text),
      });
    }

    customCategories.value = loadedCategories;
    customImageItems.value = loadedImages;

  } catch (e) {
    console.warn("[ExpressPanel] 加载自定义数据失败:", e);
  }
}

function startWatching() {
  loadCustomData();
  watchTimer = setInterval(() => {
    loadCustomData();
  }, 5000);
}

function stopWatching() {
  if (watchTimer) {
    clearInterval(watchTimer);
    watchTimer = null;
  }
}

onMounted(() => {
  loadRecent();
  startWatching();
});

onUnmounted(() => {
  stopWatching();
});
</script>

<template>
  <div class="h-full flex flex-col relative">
    <!-- 顶部：大分类 Tab + 搜索 + 添加按钮 -->
    <div class="flex items-center gap-1 px-3 py-2 border-b border-gray-200/50 dark:border-gray-700/50">
      <button
        v-for="tab in allTabList"
        :key="tab.key"
        @click="switchTab(tab.key)"
        class="px-3 py-1 text-xs rounded-full transition-colors"
        :class="activeTab === tab.key
          ? 'bg-[var(--theme-color)] text-white'
          : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'"
      >
        {{ tab.icon }} {{ tab.label }}
      </button>
      <div class="flex-1" />
      <!-- 添加按钮 -->
      <button
        @click="openAddDialog"
        class="w-6 h-6 flex items-center justify-center rounded-full bg-[var(--theme-color)]/10 text-[var(--theme-color)] hover:bg-[var(--theme-color)]/20 transition-colors"
        title="添加自定义表情"
      >
        <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <path d="M12 5v14M5 12h14" stroke-linecap="round" />
        </svg>
      </button>
      <div class="relative">
        <svg class="w-3.5 h-3.5 text-gray-400 absolute left-2 top-1/2 -translate-y-1/2" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="11" cy="11" r="8" />
          <path d="M21 21L16.65 16.65" stroke-linecap="round" />
        </svg>
        <input
          v-model="searchQuery"
          placeholder="搜索..."
          class="w-28 pl-7 pr-2 py-1 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-transparent focus:outline-none focus:border-[var(--theme-color)]"
        />
      </div>
    </div>

    <!-- 子分类标签 -->
    <div v-if="!searchQuery.trim() && currentCategories.length > 0" class="flex items-center gap-1 px-3 py-1.5 overflow-x-auto border-b border-gray-100 dark:border-gray-800">
      <button
        v-for="(cat, idx) in currentCategories"
        :key="cat.label"
        @click="activeSubIndex = idx"
        class="shrink-0 px-2 py-0.5 text-xs rounded-md transition-colors"
        :class="activeSubIndex === idx
          ? 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200'
          : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'"
      >
        {{ cat.icon }} {{ cat.label }}
      </button>
    </div>

    <!-- 最近使用 -->
    <div v-if="recentItems.length > 0 && !searchQuery.trim()" class="px-3 py-2 border-b border-gray-100 dark:border-gray-800">
      <div class="flex items-center justify-between mb-1.5">
        <span class="text-xs text-gray-400">🕐 最近使用</span>
        <button @click="recentItems = []; saveRecent()" class="text-xs text-gray-300 hover:text-red-400 transition-colors">清空</button>
      </div>
      <div class="flex flex-wrap gap-1">
        <button
          v-for="(item, i) in recentItems.slice(0, 15)"
          :key="'r-' + i"
          @click="handlePaste(item)"
          @contextmenu.prevent="handleCopy(item)"
          class="px-1.5 py-0.5 text-sm rounded hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
          :title="item.text + ' (左键粘贴，右键复制)'"
        >
          <img v-if="item.type === 'image' && item.imageUrl" :src="item.imageUrl" class="w-6 h-6 object-contain inline-block" />
          <span v-else>{{ item.display }}</span>
        </button>
      </div>
    </div>

    <!-- 表情列表 -->
    <div class="flex-1 overflow-y-auto px-3 py-2">
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="(item, i) in filteredItems"
          :key="'e-' + i"
          @click="handlePaste(item)"
          @contextmenu.prevent="handleCopy(item)"
          class="rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer leading-tight"
          :class="isSingleEmoji(item)
            ? 'w-10 h-10 flex items-center justify-center text-xl'
            : item.type === 'image'
              ? 'w-14 h-14 flex items-center justify-center p-1'
              : 'px-2 py-1 text-sm'"
          :title="item.text + ' (左键粘贴，右键复制)'"
        >
          <img v-if="item.type === 'image' && item.imageUrl" :src="item.imageUrl" class="w-full h-full object-contain rounded" />
          <span v-else-if="isSingleEmoji(item)" class="text-xl">{{ item.display }}</span>
          <span v-else>{{ item.display }}</span>
        </button>
      </div>
      <div v-if="filteredItems.length === 0" class="flex flex-col items-center justify-center h-20 text-xs text-gray-400 gap-2">
        <span>{{ activeTab === 'custom' ? '点击右上角 + 添加自定义表情' : '没有找到匹配的内容' }}</span>
      </div>
    </div>

    <!-- ========== 添加表情弹窗 ========== -->
    <div v-if="showAddDialog" class="absolute inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-sm">
      <div class="w-80 bg-white dark:bg-gray-800 rounded-xl shadow-2xl p-4 space-y-4">
        <!-- 标题 -->
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold text-gray-800 dark:text-gray-200">➕ 添加表情</h3>
          <button @click="closeAddDialog" class="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-100 dark:hover:bg-gray-700">
            <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M6 18L18 6M6 6L18 18" stroke-linecap="round" />
            </svg>
          </button>
        </div>

        <!-- 类型选择 -->
        <div class="flex gap-2">
          <button
            @click="addType = 'text'"
            class="flex-1 py-1.5 text-xs rounded-lg border transition-colors"
            :class="addType === 'text'
              ? 'border-[var(--theme-color)] bg-[var(--theme-color)]/10 text-[var(--theme-color)]'
              : 'border-gray-200 dark:border-gray-600 text-gray-500'"
          >
            ✏️ 文字/颜文字
          </button>
          <button
            @click="addType = 'image'"
            class="flex-1 py-1.5 text-xs rounded-lg border transition-colors"
            :class="addType === 'image'
              ? 'border-[var(--theme-color)] bg-[var(--theme-color)]/10 text-[var(--theme-color)]'
              : 'border-gray-200 dark:border-gray-600 text-gray-500'"
          >
            🖼️ 图片表情
          </button>
        </div>

        <!-- 文字输入 -->
        <div v-if="addType === 'text'">
          <label class="block text-xs text-gray-500 mb-1">表情内容</label>
          <input
            v-model="addText"
            placeholder="输入颜文字、表情包文字、Emoji..."
            class="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-transparent focus:outline-none focus:border-[var(--theme-color)]"
            @keydown.enter="confirmAdd"
          />
          <!-- 预览 -->
          <div v-if="addText.trim()" class="mt-2 px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-900 text-center text-lg">
            {{ addText }}
          </div>
        </div>

        <!-- 图片选择 -->
        <div v-if="addType === 'image'">
          <label class="block text-xs text-gray-500 mb-1">选择图片</label>
          <button
            @click="selectAddImage"
            class="w-full py-2 px-3 text-sm rounded-lg border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
          >
            {{ addImagePath ? "更换图片" : "点击选择图片" }}
          </button>
          <!-- 图片预览 -->
          <div v-if="addImagePreview" class="mt-2 w-full h-24 rounded-lg overflow-hidden bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
            <img :src="addImagePreview" class="max-w-full max-h-full object-contain" />
          </div>
        </div>

        <!-- 分类选择（仅文字类型） -->
        <div v-if="addType === 'text'">
          <label class="block text-xs text-gray-500 mb-1">添加到分类</label>
          <select
            v-model="addTargetCategory"
            class="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-transparent focus:outline-none focus:border-[var(--theme-color)]"
          >
            <option value="">➕ 新建分类...</option>
            <option v-for="name in existingCategoryNames" :key="name" :value="name">{{ name }}</option>
          </select>
        </div>

        <!-- 新建分类信息 -->
        <div v-if="addType === 'text' && !addTargetCategory" class="space-y-2">
          <div>
            <label class="block text-xs text-gray-500 mb-1">分类名称</label>
            <input
              v-model="addCategoryName"
              placeholder="例如：我的收藏"
              class="w-full px-3 py-1.5 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-transparent focus:outline-none focus:border-[var(--theme-color)]"
            />
          </div>
          <div>
            <label class="block text-xs text-gray-500 mb-1">分类图标</label>
            <div class="flex flex-wrap gap-1">
              <button
                v-for="icon in iconOptions"
                :key="icon"
                @click="addCategoryIcon = icon"
                class="w-7 h-7 flex items-center justify-center rounded-md text-sm transition-colors"
                :class="addCategoryIcon === icon
                  ? 'bg-[var(--theme-color)]/15 ring-1 ring-[var(--theme-color)]'
                  : 'hover:bg-gray-100 dark:hover:bg-gray-700'"
              >
                {{ icon }}
              </button>
            </div>
          </div>
        </div>

        <!-- 确认按钮 -->
        <button
          @click="confirmAdd"
          :disabled="addLoading || (addType === 'text' && !addText.trim()) || (addType === 'image' && !addImagePath)"
          class="w-full py-2 text-sm rounded-lg bg-[var(--theme-color)] text-white hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {{ addLoading ? "添加中..." : "确认添加" }}
        </button>
        <!-- 错误提示 -->
        <p v-if="addError" class="text-xs text-red-500 text-center">{{ addError }}</p>
      </div>
    </div>
  </div>
</template>
