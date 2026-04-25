import { appDataDir } from "@tauri-apps/api/path";
import { readTextFile, exists } from "@tauri-apps/plugin-fs";

/// 过滤规则项
export interface FilterRule {
  id: string;
  name: string;
  pattern: string;
  type: "keyword" | "regex";
  enabled: boolean;
}

/// 过滤规则缓存
let cachedRules: FilterRule[] | null = null;

/// 加载启用的过滤规则（供剪贴板监听器使用）
export async function loadFilterRulesForListener(): Promise<FilterRule[]> {
  if (cachedRules !== null) return cachedRules;
  try {
    const dataDir = await appDataDir();
    const filePath = `${dataDir}/filter_rules.json`;
    if (await exists(filePath)) {
      const content = await readTextFile(filePath);
      const data = JSON.parse(content);
      if (Array.isArray(data)) {
        cachedRules = data.filter((r: FilterRule) => r.enabled);
        return cachedRules;
      }
    }
  } catch { /* 首次不存在 */ }
  cachedRules = [];
  return cachedRules;
}

/// 清除缓存（规则变更时调用）
export function invalidateFilterCache() {
  cachedRules = null;
}

/// 测试文本是否匹配任一启用的过滤规则
export function matchesFilter(text: string, rules: FilterRule[]): boolean {
  for (const rule of rules) {
    if (!rule.enabled) continue;
    if (rule.type === "keyword") {
      if (text.toLowerCase().includes(rule.pattern.toLowerCase())) return true;
    } else {
      try {
        const regex = new RegExp(rule.pattern, "i");
        if (regex.test(text)) return true;
      } catch {
        // 无效正则，跳过
      }
    }
  }
  return false;
}
