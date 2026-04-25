<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { appDataDir } from "@tauri-apps/api/path";
import { readTextFile, writeTextFile, exists } from "@tauri-apps/plugin-fs";

/// 代码片段项目
interface SnippetItem {
  id: string;
  title: string;
  content: string;
  language: string;
  category: string;
}

/// 分类
interface SnippetCategory {
  label: string;
  icon: string;
}

const categories: SnippetCategory[] = [
  { label: "全部", icon: "📋" },
  { label: "前端", icon: "🌐" },
  { label: "后端", icon: "⚙️" },
  { label: "数据库", icon: "🗄️" },
  { label: "脚本", icon: "📜" },
  { label: "配置", icon: "🔧" },
  { label: "其他", icon: "📁" },
];

const languages = [
  "JavaScript", "TypeScript", "Python", "Rust", "Go",
  "Java", "C/C++", "SQL", "HTML", "CSS",
  "Shell/Bash", "PowerShell", "JSON", "YAML", "TOML",
  "Markdown", "其他",
];

const items = ref<SnippetItem[]>([]);
const activeCategory = ref("全部");
const searchQuery = ref("");
const showAddDialog = ref(false);
const addTitle = ref("");
const addContent = ref("");
const addLanguage = ref("JavaScript");
const addCategory = ref("其他");
const addLoading = ref(false);
const editingItem = ref<SnippetItem | null>(null);
const expandedId = ref<string | null>(null);

/// 过滤后的片段
const filteredItems = computed(() => {
  let result = items.value;
  if (activeCategory.value !== "全部") {
    result = result.filter(i => i.category === activeCategory.value);
  }
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase();
    result = result.filter(
      i => i.title.toLowerCase().includes(q) || i.content.toLowerCase().includes(q)
    );
  }
  return result;
});

/// 加载代码片段数据
async function loadSnippets() {
  try {
    const dataDir = await appDataDir();
    const filePath = `${dataDir}/code_snippets.json`;
    if (await exists(filePath)) {
      const content = await readTextFile(filePath);
      const data = JSON.parse(content);
      if (Array.isArray(data)) {
        items.value = data;
      }
    }
  } catch (e) {
    console.warn("[CodeSnippets] 加载失败:", e);
  }
}

/// 保存代码片段数据
async function saveSnippets() {
  try {
    const dataDir = await appDataDir();
    const filePath = `${dataDir}/code_snippets.json`;
    await writeTextFile(filePath, JSON.stringify(items.value, null, 2));
  } catch (e) {
    console.error("[CodeSnippets] 保存失败:", e);
  }
}

/// 粘贴代码
async function handlePaste(item: SnippetItem) {
  try {
    await writeText(item.content);
    await getCurrentWindow().hide();
    setTimeout(async () => {
      await invoke("simulate_paste");
    }, 100);
  } catch (e) {
    console.error("[CodeSnippets] 粘贴失败:", e);
  }
}

/// 仅复制
async function handleCopy(item: SnippetItem) {
  try {
    await writeText(item.content);
  } catch (e) {
    console.error("[CodeSnippets] 复制失败:", e);
  }
}

/// 删除片段
async function handleDelete(id: string) {
  items.value = items.value.filter(i => i.id !== id);
  if (expandedId.value === id) expandedId.value = null;
  await saveSnippets();
}

/// 切换展开/折叠
function toggleExpand(id: string) {
  expandedId.value = expandedId.value === id ? null : id;
}

/// 打开添加弹窗
function openAddDialog() {
  editingItem.value = null;
  addTitle.value = "";
  addContent.value = "";
  addLanguage.value = "JavaScript";
  addCategory.value = "其他";
  showAddDialog.value = true;
}

/// 打开编辑弹窗
function openEditDialog(item: SnippetItem) {
  editingItem.value = item;
  addTitle.value = item.title;
  addContent.value = item.content;
  addLanguage.value = item.language;
  addCategory.value = item.category;
  showAddDialog.value = true;
}

/// 确认添加/编辑
async function confirmAdd() {
  if (addLoading.value) return;
  if (!addTitle.value.trim() || !addContent.value.trim()) return;

  addLoading.value = true;
  try {
    if (editingItem.value) {
      const idx = items.value.findIndex(i => i.id === editingItem.value!.id);
      if (idx !== -1) {
        items.value[idx] = {
          ...items.value[idx],
          title: addTitle.value.trim(),
          content: addContent.value.trim(),
          language: addLanguage.value,
          category: addCategory.value,
        };
      }
    } else {
      const newItem: SnippetItem = {
        id: `snippet_${Date.now()}`,
        title: addTitle.value.trim(),
        content: addContent.value.trim(),
        language: addLanguage.value,
        category: addCategory.value,
      };
      items.value.unshift(newItem);
    }
    await saveSnippets();
    showAddDialog.value = false;
  } catch (e) {
    console.error("[CodeSnippets] 保存失败:", e);
  } finally {
    addLoading.value = false;
  }
}

/// 获取语言对应的颜色标签
function getLangColor(lang: string): string {
  const colors: Record<string, string> = {
    "JavaScript": "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",
    "TypeScript": "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
    "Python": "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
    "Rust": "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
    "Go": "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400",
    "Java": "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
    "C/C++": "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
    "SQL": "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400",
    "HTML": "bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400",
    "CSS": "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400",
  };
  return colors[lang] || "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400";
}

onMounted(() => {
  loadSnippets();
});
</script>

<template>
  <div class="h-full flex flex-col">
    <!-- 分类标签 + 搜索 + 添加 -->
    <div class="flex items-center gap-1 px-3 py-2 border-b border-gray-200/50 dark:border-gray-700/50 overflow-x-auto">
      <button
        v-for="cat in categories"
        :key="cat.label"
        @click="activeCategory = cat.label"
        class="px-2 py-1 text-xs rounded-full transition-colors shrink-0"
        :class="activeCategory === cat.label
          ? 'bg-[var(--theme-color)] text-white'
          : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'"
      >
        {{ cat.icon }} {{ cat.label }}
      </button>
      <div class="flex-1" />
      <button
        @click="openAddDialog"
        class="w-6 h-6 flex items-center justify-center rounded-full bg-[var(--theme-color)]/10 text-[var(--theme-color)] hover:bg-[var(--theme-color)]/20 transition-colors"
        title="添加代码片段"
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
          class="w-24 pl-7 pr-2 py-1 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-transparent focus:outline-none focus:border-[var(--theme-color)]"
        />
      </div>
    </div>

    <!-- 代码片段列表 -->
    <div class="flex-1 overflow-y-auto px-3 py-2">
      <div v-if="filteredItems.length === 0" class="flex flex-col items-center justify-center h-20 text-xs text-gray-400 gap-2">
        <span>{{ items.length === 0 ? '点击右上角 + 添加代码片段' : '没有找到匹配的内容' }}</span>
      </div>
      <div v-else class="space-y-1.5">
        <div
          v-for="item in filteredItems"
          :key="item.id"
          class="group rounded-lg border border-gray-200/50 dark:border-gray-700/50 hover:border-[var(--theme-color)]/30 transition-colors overflow-hidden"
        >
          <!-- 标题行 -->
          <div
            class="flex items-center gap-2 p-2.5 cursor-pointer"
            @click="handlePaste(item)"
            @contextmenu.prevent="handleCopy(item)"
          >
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-2">
                <span class="text-sm font-medium text-gray-700 dark:text-gray-300 truncate">{{ item.title }}</span>
                <span class="text-xs px-1.5 py-0.5 rounded shrink-0" :class="getLangColor(item.language)">{{ item.language }}</span>
              </div>
              <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5 font-mono truncate">{{ item.content.split('\n')[0] }}</p>
            </div>
            <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
              <button
                @click.stop="toggleExpand(item.id)"
                class="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                :title="expandedId === item.id ? '收起' : '展开'"
              >
                <svg class="w-3 h-3 text-gray-500 transition-transform" :class="{ 'rotate-180': expandedId === item.id }" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M6 9L12 15L18 9" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
              <button
                @click.stop="openEditDialog(item)"
                class="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                title="编辑"
              >
                <svg class="w-3 h-3 text-gray-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                </svg>
              </button>
              <button
                @click.stop="handleDelete(item.id)"
                class="w-6 h-6 flex items-center justify-center rounded hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors"
                title="删除"
              >
                <svg class="w-3 h-3 text-gray-400 hover:text-red-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M6 18L18 6M6 6L18 18" stroke-linecap="round" />
                </svg>
              </button>
            </div>
          </div>

          <!-- 展开的代码预览 -->
          <div v-if="expandedId === item.id" class="border-t border-gray-200/50 dark:border-gray-700/50">
            <pre class="p-3 text-xs font-mono text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-900/50 overflow-x-auto whitespace-pre-wrap break-all max-h-48 overflow-y-auto">{{ item.content }}</pre>
          </div>
        </div>
      </div>
    </div>

    <!-- 添加/编辑弹窗 -->
    <div v-if="showAddDialog" class="absolute inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-sm">
      <div class="w-96 bg-white dark:bg-gray-800 rounded-xl shadow-2xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold text-gray-800 dark:text-gray-200">{{ editingItem ? '✏️ 编辑代码片段' : '➕ 添加代码片段' }}</h3>
          <button @click="showAddDialog = false" class="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-100 dark:hover:bg-gray-700">
            <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M6 18L18 6M6 6L18 18" stroke-linecap="round" />
            </svg>
          </button>
        </div>

        <div>
          <label class="block text-xs text-gray-500 mb-1">标题</label>
          <input
            v-model="addTitle"
            placeholder="例如：React Hook 模板"
            class="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-transparent focus:outline-none focus:border-[var(--theme-color)]"
          />
        </div>

        <div>
          <label class="block text-xs text-gray-500 mb-1">代码内容</label>
          <textarea
            v-model="addContent"
            placeholder="粘贴或输入代码片段..."
            rows="8"
            class="w-full px-3 py-2 text-sm font-mono rounded-lg border border-gray-200 dark:border-gray-600 bg-transparent focus:outline-none focus:border-[var(--theme-color)] resize-none"
          />
        </div>

        <div class="flex gap-3">
          <div class="flex-1">
            <label class="block text-xs text-gray-500 mb-1">语言</label>
            <select
              v-model="addLanguage"
              class="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-transparent focus:outline-none focus:border-[var(--theme-color)]"
            >
              <option v-for="lang in languages" :key="lang" :value="lang">{{ lang }}</option>
            </select>
          </div>
          <div class="flex-1">
            <label class="block text-xs text-gray-500 mb-1">分类</label>
            <select
              v-model="addCategory"
              class="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-transparent focus:outline-none focus:border-[var(--theme-color)]"
            >
              <option v-for="cat in categories.filter(c => c.label !== '全部')" :key="cat.label" :value="cat.label">
                {{ cat.icon }} {{ cat.label }}
              </option>
            </select>
          </div>
        </div>

        <button
          @click="confirmAdd"
          :disabled="addLoading || !addTitle.trim() || !addContent.trim()"
          class="w-full py-2 text-sm rounded-lg bg-[var(--theme-color)] text-white hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {{ addLoading ? "保存中..." : editingItem ? "保存修改" : "确认添加" }}
        </button>
      </div>
    </div>
  </div>
</template>
