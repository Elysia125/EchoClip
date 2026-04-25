<script setup lang="ts">
import { ref, watch, onMounted } from "vue";
import { usePlugins, type PluginManifest } from "../composables/usePlugins";

const { plugins, loadPlugins, installPlugin, uninstallPlugin, togglePlugin } = usePlugins();

const showInstall = ref(false);
const showHelp = ref(false);
const installCode = ref("");
const installError = ref("");
const searchQuery = ref("");

onMounted(async () => {
  await loadPlugins();
});

const filteredPlugins = ref<PluginManifest[]>([]);

function updateFilteredList() {
  if (!searchQuery.value.trim()) {
    filteredPlugins.value = [...plugins.value];
  } else {
    const q = searchQuery.value.toLowerCase();
    filteredPlugins.value = plugins.value.filter(
      p => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
    );
  }
}

watch(plugins, updateFilteredList, { immediate: true, deep: true });
watch(searchQuery, updateFilteredList);

async function handleInstall() {
  installError.value = "";
  try {
    const code = installCode.value.trim();
    if (!code) {
      installError.value = "请输入插件代码";
      return;
    }

    const metaMatch = code.match(/\/\*\*\s*@plugin\s+(\S+)\s+"([^"]+)"\s+(\S+)\s+"([^"]+)"\s+"([^"]+)"\s+(\S+)/);
    if (!metaMatch) {
      installError.value = "插件代码格式错误，需要在开头添加元数据注释\n格式: /** @plugin plugin-id \"插件名\" 1.0.0 \"描述\" \"作者\" onCopy,onPaste */";
      return;
    }

    const [, id, name, version, description, author, triggersStr] = metaMatch;
    const triggers = triggersStr.split(",") as PluginManifest["triggers"];

    await installPlugin(
      { id, name, version, description, author, triggers, main: "index" },
      code
    );

    installCode.value = "";
    showInstall.value = false;
  } catch (e) {
    installError.value = String(e);
  }
}

async function handleUninstall(id: string) {
  if (!confirm("确定要卸载此插件吗？")) return;
  await uninstallPlugin(id);
}

async function handleToggle(id: string, enabled: boolean) {
  await togglePlugin(id, enabled);
}
</script>

<template>
  <div class="h-full flex flex-col">
    <!-- 搜索和操作栏 -->
    <div class="flex items-center gap-2 px-4 py-2 border-b border-gray-100 dark:border-gray-800">
      <input
        v-model="searchQuery"
        placeholder="搜索插件..."
        class="flex-1 px-3 py-1.5 text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-transparent focus:outline-none focus:border-[var(--theme-color)]"
      />
      <button
        @click="showHelp = true"
        class="px-2 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
        title="查看帮助文档"
      >
        📖 帮助
      </button>
      <button
        @click="showInstall = true"
        class="px-3 py-1.5 text-xs rounded-lg bg-[var(--theme-color)] text-white hover:opacity-90 transition-opacity flex items-center gap-1"
      >
        <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M12 5v14M5 12h14" stroke-linecap="round" />
        </svg>
        安装
      </button>
    </div>

    <!-- 插件列表 -->
    <div class="flex-1 overflow-y-auto p-4 space-y-3">
      <!-- 空状态 -->
      <div v-if="filteredPlugins.length === 0 && !showInstall" class="flex flex-col items-center justify-center h-full text-center">
        <p class="text-4xl mb-3">📦</p>
        <p class="text-sm text-gray-500 dark:text-gray-400 mb-1">{{ searchQuery ? "没有找到匹配的插件" : "还没有安装任何插件" }}</p>
        <p class="text-xs text-gray-400 dark:text-gray-500 mb-3">插件可以扩展剪贴板的功能</p>
        <div class="flex gap-2">
          <button
            @click="showHelp = true"
            class="px-4 py-2 text-xs rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
          >
            📖 了解如何编写插件
          </button>
          <button
            @click="showInstall = true"
            class="px-4 py-2 text-xs rounded-lg bg-[var(--theme-color)] text-white hover:opacity-90 transition-opacity"
          >
            安装插件
          </button>
        </div>
      </div>

      <!-- 插件卡片 -->
      <div
        v-for="plugin in filteredPlugins"
        :key="plugin.id"
        class="p-3 rounded-xl border transition-colors"
        :class="plugin.enabled
          ? 'border-[var(--theme-color)]/30 bg-[var(--theme-color)]/5'
          : 'border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50'"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2">
              <h3 class="text-sm font-medium text-gray-800 dark:text-gray-200">{{ plugin.name }}</h3>
              <span class="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400">
                v{{ plugin.version }}
              </span>
            </div>
            <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{{ plugin.description }}</p>
            <div class="flex items-center gap-2 mt-1.5">
              <span class="text-xs text-gray-400">by {{ plugin.author }}</span>
              <span class="text-xs text-gray-300">·</span>
              <div class="flex gap-1">
                <span
                  v-for="trigger in plugin.triggers"
                  :key="trigger"
                  class="text-xs px-1 py-0.5 rounded bg-blue-50 dark:bg-blue-900/30 text-blue-500"
                >
                  {{ trigger === "onCopy" ? "📋复制" : trigger === "onPaste" ? "📌粘贴" : trigger === "onLaunch" ? "🚀启动" : "📜历史" }}
                </span>
              </div>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button
              @click="handleToggle(plugin.id, !plugin.enabled)"
              class="relative w-9 h-5 rounded-full transition-colors"
              :class="plugin.enabled ? 'bg-[var(--theme-color)]' : 'bg-gray-300 dark:bg-gray-600'"
            >
              <div
                class="absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform"
                :class="plugin.enabled ? 'translate-x-[18px]' : 'translate-x-0.5'"
              />
            </button>
            <button
              @click="handleUninstall(plugin.id)"
              class="w-6 h-6 flex items-center justify-center rounded hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors"
              title="卸载"
            >
              <svg class="w-3.5 h-3.5 text-gray-400 hover:text-red-500 transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 安装弹窗 -->
    <div v-if="showInstall" class="absolute inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-sm">
      <div class="w-[480px] max-h-[80%] bg-white dark:bg-gray-800 rounded-xl shadow-2xl flex flex-col">
        <div class="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
          <h3 class="text-sm font-semibold text-gray-800 dark:text-gray-200">📦 安装插件</h3>
          <div class="flex items-center gap-2">
            <button @click="showHelp = true; showInstall = false"
              class="px-2 py-1 text-xs rounded border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
              📖 帮助
            </button>
            <button @click="showInstall = false; installCode = ''; installError = ''"
              class="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-100 dark:hover:bg-gray-700">
              <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M6 18L18 6M6 6L18 18" stroke-linecap="round" />
              </svg>
            </button>
          </div>
        </div>
        <div class="p-4 flex-1 overflow-y-auto space-y-3">
          <textarea
            v-model="installCode"
            rows="12"
            placeholder="粘贴插件代码...&#10;&#10;格式: /** @plugin 插件ID &quot;插件名&quot; 版本 &quot;描述&quot; &quot;作者&quot; 触发事件 */&#10;// module.exports = function(ctx) { ... }"
            class="w-full px-3 py-2 text-sm font-mono rounded-lg border border-gray-200 dark:border-gray-600 bg-transparent focus:outline-none focus:border-[var(--theme-color)] resize-none"
          />
          <p v-if="installError" class="text-xs text-red-500 whitespace-pre-wrap">{{ installError }}</p>
        </div>
        <div class="flex gap-2 p-4 border-t border-gray-200 dark:border-gray-700">
          <button @click="showInstall = false; installCode = ''; installError = ''"
            class="flex-1 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">取消</button>
          <button @click="handleInstall"
            class="flex-1 py-2 text-sm rounded-lg bg-[var(--theme-color)] text-white hover:opacity-90 transition-opacity">安装</button>
        </div>
      </div>
    </div>

    <!-- 帮助文档弹窗 -->
    <div v-if="showHelp" class="absolute inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-sm">
      <div class="w-[520px] max-h-[85%] bg-white dark:bg-gray-800 rounded-xl shadow-2xl flex flex-col">
        <div class="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
          <h3 class="text-sm font-semibold text-gray-800 dark:text-gray-200">📖 插件开发指南</h3>
          <button @click="showHelp = false"
            class="w-6 h-6 flex items-center justify-center rounded hover:bg-gray-100 dark:hover:bg-gray-700">
            <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M6 18L18 6M6 6L18 18" stroke-linecap="round" />
            </svg>
          </button>
        </div>
        <div class="flex-1 overflow-y-auto p-4 space-y-4 text-sm text-gray-700 dark:text-gray-300">
          <!-- 基本结构 -->
          <div>
            <h4 class="font-semibold text-gray-800 dark:text-gray-200 mb-2">📌 基本结构</h4>
            <p class="text-xs mb-2">每个插件由两部分组成：<strong>元数据注释</strong>和<strong>处理函数</strong>。</p>
            <pre class="text-xs p-3 bg-gray-50 dark:bg-gray-900 rounded-lg overflow-x-auto whitespace-pre-wrap">/**
 * @plugin &lt;插件ID&gt; "&lt;插件名&gt;" &lt;版本&gt; "&lt;描述&gt;" "&lt;作者&gt;" &lt;触发事件&gt;
 */

module.exports = function(ctx) {
  // 处理逻辑
  return { content: "修改后的内容" };
};</pre>
          </div>

          <!-- 元数据格式 -->
          <div>
            <h4 class="font-semibold text-gray-800 dark:text-gray-200 mb-2">📝 元数据格式</h4>
            <div class="text-xs space-y-1">
              <p><code class="bg-gray-100 dark:bg-gray-700 px-1 rounded">插件ID</code> — 唯一标识符，只能包含字母、数字、连字符（如 <code class="bg-gray-100 dark:bg-gray-700 px-1 rounded">my-plugin</code>）</p>
              <p><code class="bg-gray-100 dark:bg-gray-700 px-1 rounded">插件名</code> — 显示名称，用双引号包裹</p>
              <p><code class="bg-gray-100 dark:bg-gray-700 px-1 rounded">版本</code> — 语义化版本号（如 <code class="bg-gray-100 dark:bg-gray-700 px-1 rounded">1.0.0</code>）</p>
              <p><code class="bg-gray-100 dark:bg-gray-700 px-1 rounded">描述</code> — 功能说明，用双引号包裹</p>
              <p><code class="bg-gray-100 dark:bg-gray-700 px-1 rounded">作者</code> — 你的名字，用双引号包裹</p>
              <p><code class="bg-gray-100 dark:bg-gray-700 px-1 rounded">触发事件</code> — 逗号分隔，可选值：</p>
            </div>
            <div class="mt-2 text-xs grid grid-cols-2 gap-1">
              <div class="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                <p class="font-medium text-blue-700 dark:text-blue-300">📋 onCopy</p>
                <p class="text-gray-500">复制内容到剪贴板时触发</p>
              </div>
              <div class="p-2 bg-green-50 dark:bg-green-900/20 rounded-lg">
                <p class="font-medium text-green-700 dark:text-green-300">📌 onPaste</p>
                <p class="text-gray-500">从列表粘贴内容时触发</p>
              </div>
              <div class="p-2 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                <p class="font-medium text-purple-700 dark:text-purple-300">🚀 onLaunch</p>
                <p class="text-gray-500">应用启动时触发</p>
              </div>
              <div class="p-2 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
                <p class="font-medium text-amber-700 dark:text-amber-300">📜 onHistoryItem</p>
                <p class="text-gray-500">浏览历史记录时触发</p>
              </div>
            </div>
          </div>

          <!-- 上下文对象 -->
          <div>
            <h4 class="font-semibold text-gray-800 dark:text-gray-200 mb-2">🔧 上下文对象 (ctx)</h4>
            <pre class="text-xs p-3 bg-gray-50 dark:bg-gray-900 rounded-lg overflow-x-auto whitespace-pre-wrap">ctx = {
  content: string,    // 剪贴板内容文本
  dataType: "text" | "image",  // 内容类型
  event: "onCopy" | "onPaste" | "onLaunch" | "onHistoryItem"
}</pre>
          </div>

          <!-- 返回值 -->
          <div>
            <h4 class="font-semibold text-gray-800 dark:text-gray-200 mb-2">📤 返回值</h4>
            <pre class="text-xs p-3 bg-gray-50 dark:bg-gray-900 rounded-lg overflow-x-auto whitespace-pre-wrap">return {
  content: "修改后的内容",     // 可选：替换剪贴板内容
  preventDefault: true,       // 可选：阻止默认粘贴行为
  notification: "提示信息"     // 可选：显示通知
};

// 或者不修改任何内容
return {};</pre>
          </div>

          <!-- 完整示例 -->
          <div>
            <h4 class="font-semibold text-gray-800 dark:text-gray-200 mb-2">💡 完整示例</h4>
            <p class="text-xs mb-2 text-gray-500">示例1：自动去除文本首尾空白</p>
            <pre class="text-xs p-3 bg-gray-50 dark:bg-gray-900 rounded-lg overflow-x-auto whitespace-pre-wrap">/**
 * @plugin trim-text "去除空白" 1.0.0 "自动去除复制文本的首尾空白" "爱弥斯" onCopy
 */

module.exports = function(ctx) {
  if (ctx.dataType === "text") {
    const trimmed = ctx.content.trim();
    if (trimmed !== ctx.content) {
      return {
        content: trimmed,
        notification: "已去除首尾空白"
      };
    }
  }
  return {};
};</pre>
            <p class="text-xs mt-3 mb-2 text-gray-500">示例2：敏感信息提醒</p>
            <pre class="text-xs p-3 bg-gray-50 dark:bg-gray-900 rounded-lg overflow-x-auto whitespace-pre-wrap">/**
 * @plugin sensitive-warn "敏感信息提醒" 1.0.0 "检测剪贴板中的敏感信息" "爱弥斯" onCopy
 */

module.exports = function(ctx) {
  if (ctx.dataType === "text") {
    const patterns = [
      { regex: /\b\d{16,19}\b/g, name: "银行卡号" },
      { regex: /\b1[3-9]\d{9}\b/g, name: "手机号" },
      { regex: /\b\d{6}(18|19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{3}[\dXx]\b/g, name: "身份证号" },
    ];
    for (const p of patterns) {
      if (p.regex.test(ctx.content)) {
        return {
          notification: "⚠️ 检测到" + p.name + "，请注意信息安全"
        };
      }
    }
  }
  return {};
};</pre>
          </div>

          <!-- 注意事项 -->
          <div class="p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
            <h4 class="font-semibold text-amber-700 dark:text-amber-300 mb-1">⚠️ 注意事项</h4>
            <ul class="text-xs space-y-1 text-amber-600 dark:text-amber-400">
              <li>• 插件在沙箱环境中执行，无法访问文件系统或网络</li>
              <li>• 插件 ID 必须唯一，重复 ID 的插件无法安装</li>
              <li>• 多个插件会按安装顺序依次执行，前一个插件的输出会成为下一个的输入</li>
              <li>• 如果插件执行出错，会自动跳过，不影响其他插件</li>
            </ul>
          </div>
        </div>
        <div class="p-4 border-t border-gray-200 dark:border-gray-700">
          <button @click="showHelp = false"
            class="w-full py-2 text-sm rounded-lg bg-[var(--theme-color)] text-white hover:opacity-90 transition-opacity">知道了</button>
        </div>
      </div>
    </div>
  </div>
</template>
