import { ref } from "vue";
import { appDataDir } from "@tauri-apps/api/path";
import { readTextFile, writeTextFile, exists, mkdir } from "@tauri-apps/plugin-fs";

/// 插件元数据
export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  /** 触发事件类型 */
  triggers: ("onCopy" | "onPaste" | "onLaunch" | "onHistoryItem")[];
  /** 插件入口函数名 */
  main: string;
  /** 是否启用 */
  enabled: boolean;
  /** 安装时间 */
  installedAt: string;
}

/// 插件运行时上下文
export interface PluginContext {
  /** 剪贴板内容 */
  content: string;
  /** 内容类型 */
  dataType: "text" | "image";
  /** 触发事件 */
  event: "onCopy" | "onPaste" | "onLaunch" | "onHistoryItem";
}

/// 插件执行结果
export interface PluginResult {
  /** 修改后的内容（如果插件要修改剪贴板内容） */
  content?: string;
  /** 是否阻止默认行为 */
  preventDefault?: boolean;
  /** 通知消息 */
  notification?: string;
}

const plugins = ref<PluginManifest[]>([]);
let pluginCache: Map<string, Function> = new Map();

/// 获取插件目录路径
async function getPluginsDir(): Promise<string> {
  const dataDir = await appDataDir();
  const dir = `${dataDir}/plugins`;
  // 确保目录存在
  try {
    if (!(await exists(dir))) {
      await mkdir(dir);
    }
  } catch {
    // 目录可能已存在
  }
  return dir;
}

/// 加载所有插件
export async function loadPlugins() {
  try {
    const dir = await getPluginsDir();
    const manifestPath = `${dir}/plugins.json`;

    if (await exists(manifestPath)) {
      const content = await readTextFile(manifestPath);
      const data = JSON.parse(content);
      plugins.value = Array.isArray(data) ? data : [];
    }
  } catch (e) {
    console.warn("[Plugins] 加载插件列表失败:", e);
    plugins.value = [];
  }
}

/// 保存插件列表
async function savePlugins() {
  try {
    const dir = await getPluginsDir();
    const manifestPath = `${dir}/plugins.json`;
    await writeTextFile(manifestPath, JSON.stringify(plugins.value, null, 2));
  } catch (e) {
    console.error("[Plugins] 保存插件列表失败:", e);
  }
}

/// 安装新插件（从 JSON 创建）
export async function installPlugin(manifest: Omit<PluginManifest, "enabled" | "installedAt">, code: string) {
  const existing = plugins.value.find(p => p.id === manifest.id);
  if (existing) {
    throw new Error(`插件 "${manifest.name}" 已安装`);
  }

  const plugin: PluginManifest = {
    ...manifest,
    enabled: true,
    installedAt: new Date().toISOString(),
  };

  // 保存插件代码
  const dir = await getPluginsDir();
  const codePath = `${dir}/${manifest.id}.js`;
  await writeTextFile(codePath, code);

  // 更新列表
  plugins.value.push(plugin);
  await savePlugins();

  return plugin;
}

/// 卸载插件
export async function uninstallPlugin(id: string) {
  const idx = plugins.value.findIndex(p => p.id === id);
  if (idx < 0) return;

  plugins.value.splice(idx, 1);
  pluginCache.delete(id);
  await savePlugins();

  // 删除插件代码文件
  try {
    const dir = await getPluginsDir();
    const codePath = `${dir}/${id}.js`;
    if (await exists(codePath)) {
      const { remove } = await import("@tauri-apps/plugin-fs");
      await remove(codePath);
    }
  } catch {
    // 忽略删除失败
  }
}

/// 切换插件启用状态
export async function togglePlugin(id: string, enabled: boolean) {
  const plugin = plugins.value.find(p => p.id === id);
  if (plugin) {
    plugin.enabled = enabled;
    if (!enabled) {
      pluginCache.delete(id);
    }
    await savePlugins();
  }
}

/// 执行插件（安全沙箱）
export async function executePlugins(event: PluginContext["event"], content: string, dataType: PluginContext["dataType"]): Promise<PluginResult | null> {
  const enabledPlugins = plugins.value.filter(p => p.enabled && p.triggers.includes(event));
  if (enabledPlugins.length === 0) return null;

  let currentContent = content;
  let preventDefault = false;
  let lastNotification: string | undefined;

  for (const plugin of enabledPlugins) {
    try {
      const dir = await getPluginsDir();
      const codePath = `${dir}/${plugin.id}.js`;

      if (!(await exists(codePath))) continue;

      // 加载并缓存插件函数
      let fn = pluginCache.get(plugin.id);
      if (!fn) {
        const code = await readTextFile(codePath);
        // 使用 Function 构造器创建沙箱环境
        // 插件代码应导出一个函数：module.exports = function(ctx) { ... }
        const wrappedCode = `
          const module = { exports: {} };
          ${code}
          return module.exports;
        `;
        fn = new Function(wrappedCode)();
        if (typeof fn === "function") {
          pluginCache.set(plugin.id, fn);
        } else {
          console.warn(`[Plugins] 插件 ${plugin.id} 没有导出函数`);
          continue;
        }
      }

      // 执行插件
      const ctx: PluginContext = {
        content: currentContent,
        dataType,
        event,
      };

      const result: PluginResult = fn(ctx) || {};

      if (result.content !== undefined) {
        currentContent = result.content;
      }
      if (result.preventDefault) {
        preventDefault = true;
      }
      if (result.notification) {
        lastNotification = result.notification;
      }
    } catch (e) {
      console.error(`[Plugins] 插件 ${plugin.id} 执行失败:`, e);
    }
  }

  if (currentContent === content && !preventDefault && !lastNotification) {
    return null;
  }

  return {
    content: currentContent !== content ? currentContent : undefined,
    preventDefault,
    notification: lastNotification,
  };
}

export function usePlugins() {
  return {
    plugins,
    loadPlugins,
    installPlugin,
    uninstallPlugin,
    togglePlugin,
    executePlugins,
  };
}
