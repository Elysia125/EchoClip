<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { appDataDir } from "@tauri-apps/api/path";
import { readTextFile, writeTextFile, exists } from "@tauri-apps/plugin-fs";
import { invalidateFilterCache, type FilterRule } from "../composables/useFilterRules";

const items = ref<FilterRule[]>([]);
const searchQuery = ref("");
const showAddDialog = ref(false);
const addName = ref("");
const addPattern = ref("");
const addType = ref<"keyword" | "regex">("keyword");
const addLoading = ref(false);
const editingItem = ref<FilterRule | null>(null);
const testText = ref("");
const testResult = ref<"match" | "nomatch" | null>(null);

const filteredItems = computed(() => {
  if (!searchQuery.value.trim()) return items.value;
  const q = searchQuery.value.toLowerCase();
  return items.value.filter(i => i.name.toLowerCase().includes(q) || i.pattern.toLowerCase().includes(q));
});

const enabledCount = computed(() => items.value.filter(r => r.enabled).length);

async function loadRules() {
  try {
    const dataDir = await appDataDir();
    const filePath = `${dataDir}/filter_rules.json`;
    if (await exists(filePath)) {
      const content = await readTextFile(filePath);
      const data = JSON.parse(content);
      if (Array.isArray(data)) {
        items.value = data;
      }
    }
  } catch (e) {
    console.warn("[FilterRules] 加载失败:", e);
  }
}

async function saveRules() {
  try {
    const dataDir = await appDataDir();
    const filePath = `${dataDir}/filter_rules.json`;
    await writeTextFile(filePath, JSON.stringify(items.value, null, 2));
    invalidateFilterCache();
  } catch (e) {
    console.error("[FilterRules] 保存失败:", e);
  }
}

async function toggleRule(id: string) {
  const rule = items.value.find(r => r.id === id);
  if (rule) {
    rule.enabled = !rule.enabled;
    await saveRules();
  }
}

async function handleDelete(id: string) {
  items.value = items.value.filter(i => i.id !== id);
  await saveRules();
}

function openAddDialog() {
  editingItem.value = null;
  addName.value = "";
  addPattern.value = "";
  addType.value = "keyword";
  testResult.value = null;
  showAddDialog.value = true;
}

function openEditDialog(item: FilterRule) {
  editingItem.value = item;
  addName.value = item.name;
  addPattern.value = item.pattern;
  addType.value = item.type;
  testResult.value = null;
  showAddDialog.value = true;
}

function testMatch() {
  if (!addPattern.value.trim() || !testText.value.trim()) {
    testResult.value = null;
    return;
  }
  if (addType.value === "keyword") {
    testResult.value = testText.value.toLowerCase().includes(addPattern.value.toLowerCase()) ? "match" : "nomatch";
  } else {
    try {
      const regex = new RegExp(addPattern.value, "i");
      testResult.value = regex.test(testText.value) ? "match" : "nomatch";
    } catch {
      testResult.value = null;
    }
  }
}

async function confirmAdd() {
  if (addLoading.value) return;
  if (!addName.value.trim() || !addPattern.value.trim()) return;

  // 验证正则表达式
  if (addType.value === "regex") {
    try {
      new RegExp(addPattern.value);
    } catch {
      alert("正则表达式语法无效，请检查后重试。");
      return;
    }
  }

  addLoading.value = true;
  try {
    if (editingItem.value) {
      const idx = items.value.findIndex(i => i.id === editingItem.value!.id);
      if (idx !== -1) {
        items.value[idx] = {
          ...items.value[idx],
          name: addName.value.trim(),
          pattern: addPattern.value.trim(),
          type: addType.value,
        };
      }
    } else {
      const newItem: FilterRule = {
        id: `filter_${Date.now()}`,
        name: addName.value.trim(),
        pattern: addPattern.value.trim(),
        type: addType.value,
        enabled: true,
      };
      items.value.unshift(newItem);
    }
    await saveRules();
    showAddDialog.value = false;
  } catch (e) {
    console.error("[FilterRules] 保存失败:", e);
  } finally {
    addLoading.value = false;
  }
}

onMounted(() => {
  loadRules();
});
</script>

<template>
  <div class="h-full flex flex-col">
    <!-- 标题栏 -->
    <div class="flex items-center gap-2 px-3 py-2 border-b border-gray-200/50 dark:border-gray-700/50">
      <span class="text-xs text-gray-400">
        🛡️ {{ enabledCount }} 条规则生效中
      </span>
      <div class="flex-1" />
      <button
        @click="openAddDialog"
        class="w-6 h-6 flex items-center justify-center rounded-full bg-[var(--theme-color)]/10 text-[var(--theme-color)] hover:bg-[var(--theme-color)]/20 transition-colors"
        title="添加过滤规则"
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
          placeholder="搜索规则..."
          class="w-24 pl-7 pr-2 py-1 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-transparent focus:outline-none focus:border-[var(--theme-color)]"
        />
      </div>
    </div>

    <!-- 规则列表 -->
    <div class="flex-1 overflow-y-auto px-3 py-2">
      <div v-if="filteredItems.length === 0" class="flex flex-col items-center justify-center h-32 text-xs text-gray-400 gap-2">
        <span class="text-3xl">🛡️</span>
        <span>{{ items.length === 0 ? '添加过滤规则，自动忽略不需要的剪贴板内容' : '没有找到匹配的规则' }}</span>
        <div class="text-xs text-gray-300 mt-1 space-y-0.5 text-left">
          <p>💡 关键词规则：包含指定文字的内容将被忽略</p>
          <p>💡 正则规则：匹配正则表达式的内容将被忽略</p>
        </div>
      </div>
      <div v-else class="space-y-1.5">
        <div
          v-for="item in filteredItems"
          :key="item.id"
          class="group flex items-center gap-3 p-2.5 rounded-lg border border-gray-200/50 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-800/30 transition-colors"
          :class="{ 'opacity-50': !item.enabled }"
        >
          <!-- 启用开关 -->
          <button @click="toggleRule(item.id)" class="shrink-0" :title="item.enabled ? '禁用' : '启用'">
            <div
              class="relative w-8 h-4 rounded-full transition-colors"
              :class="item.enabled ? 'bg-[var(--theme-color)]' : 'bg-gray-300 dark:bg-gray-600'"
            >
              <div
                class="absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform"
                :class="item.enabled ? 'translate-x-4' : 'translate-x-0.5'"
              />
            </div>
          </button>

          <!-- 规则内容 -->
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2">
              <span class="text-sm font-medium text-gray-700 dark:text-gray-300 truncate">{{ item.name }}</span>
              <span
                class="text-xs px-1.5 py-0.5 rounded shrink-0"
                :class="item.type === 'regex'
                  ? 'bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400'
                  : 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'"
              >
                {{ item.type === 'regex' ? '正则' : '关键词' }}
              </span>
            </div>
            <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5 font-mono truncate">{{ item.pattern }}</p>
          </div>

          <!-- 操作 -->
          <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
            <button
              @click="openEditDialog(item)"
              class="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
              title="编辑"
            >
              <svg class="w-3 h-3 text-gray-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
              </svg>
            </button>
            <button
              @click="handleDelete(item.id)"
              class="w-6 h-6 flex items-center justify-center rounded hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors"
              title="删除"
            >
              <svg class="w-3 h-3 text-gray-400 hover:text-red-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M6 18L18 6M6 6L18 18" stroke-linecap="round" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 添加/编辑弹窗 -->
    <div v-if="showAddDialog" class="absolute inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-sm">
      <div class="w-96 bg-white dark:bg-gray-800 rounded-xl shadow-2xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold text-gray-800 dark:text-gray-200">{{ editingItem ? '✏️ 编辑规则' : '➕ 添加过滤规则' }}</h3>
          <button @click="showAddDialog = false" class="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-100 dark:hover:bg-gray-700">
            <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M6 18L18 6M6 6L18 18" stroke-linecap="round" />
            </svg>
          </button>
        </div>

        <div>
          <label class="block text-xs text-gray-500 mb-1">规则名称</label>
          <input
            v-model="addName"
            placeholder="例如：忽略验证码"
            class="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-transparent focus:outline-none focus:border-[var(--theme-color)]"
          />
        </div>

        <!-- 规则类型 -->
        <div>
          <label class="block text-xs text-gray-500 mb-1">匹配方式</label>
          <div class="flex gap-2">
            <button
              @click="addType = 'keyword'"
              class="flex-1 py-1.5 text-xs rounded-lg border transition-colors"
              :class="addType === 'keyword'
                ? 'border-[var(--theme-color)] bg-[var(--theme-color)]/10 text-[var(--theme-color)]'
                : 'border-gray-200 dark:border-gray-600 text-gray-500'"
            >
              🔤 关键词
            </button>
            <button
              @click="addType = 'regex'"
              class="flex-1 py-1.5 text-xs rounded-lg border transition-colors"
              :class="addType === 'regex'
                ? 'border-[var(--theme-color)] bg-[var(--theme-color)]/10 text-[var(--theme-color)]'
                : 'border-gray-200 dark:border-gray-600 text-gray-500'"
            >
              🎯 正则表达式
            </button>
          </div>
        </div>

        <div>
          <label class="block text-xs text-gray-500 mb-1">{{ addType === 'keyword' ? '关键词' : '正则表达式' }}</label>
          <input
            v-model="addPattern"
            :placeholder="addType === 'keyword' ? '例如：验证码' : '例如：^\\d{6}$'"
            class="w-full px-3 py-2 text-sm font-mono rounded-lg border border-gray-200 dark:border-gray-600 bg-transparent focus:outline-none focus:border-[var(--theme-color)]"
          />
          <p class="text-xs text-gray-400 mt-1">
            {{ addType === 'keyword' ? '剪贴板内容包含此关键词时将被忽略' : '剪贴板内容匹配此正则时将被忽略' }}
          </p>
        </div>

        <!-- 测试区 -->
        <div>
          <label class="block text-xs text-gray-500 mb-1">🧪 测试匹配</label>
          <div class="flex gap-2">
            <input
              v-model="testText"
              placeholder="输入测试文本..."
              class="flex-1 px-3 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-gray-600 bg-transparent focus:outline-none focus:border-[var(--theme-color)]"
              @input="testResult = null"
            />
            <button
              @click="testMatch"
              :disabled="!addPattern.trim() || !testText.trim()"
              class="px-3 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors disabled:opacity-40"
            >
              测试
            </button>
          </div>
          <p v-if="testResult === 'match'" class="text-xs text-red-500 mt-1">⛔ 匹配！此内容将被过滤</p>
          <p v-else-if="testResult === 'nomatch'" class="text-xs text-green-500 mt-1">✅ 不匹配，此内容不会被过滤</p>
        </div>

        <button
          @click="confirmAdd"
          :disabled="addLoading || !addName.trim() || !addPattern.trim()"
          class="w-full py-2 text-sm rounded-lg bg-[var(--theme-color)] text-white hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {{ addLoading ? "保存中..." : editingItem ? "保存修改" : "确认添加" }}
        </button>
      </div>
    </div>
  </div>
</template>
