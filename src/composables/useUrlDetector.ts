/// URL 检测与提取工具

/// URL 正则表达式（匹配 http/https 链接）
const URL_REGEX = /https?:\/\/[^\s<>"{}|\\^`\[\]]+/gi;

/// 检测文本中是否包含 URL
export function containsUrl(text: string): boolean {
  URL_REGEX.lastIndex = 0;
  return URL_REGEX.test(text);
}

/// 提取文本中所有 URL
export function extractUrls(text: string): string[] {
  URL_REGEX.lastIndex = 0;
  const matches = text.match(URL_REGEX);
  return matches ? [...new Set(matches)] : [];
}

/// 获取文本中第一个 URL
export function getFirstUrl(text: string): string | null {
  const urls = extractUrls(text);
  return urls.length > 0 ? urls[0] : null;
}

/// 判断一条剪贴板记录是否主要是链接
export function isLinkItem(text: string): boolean {
  const trimmed = text.trim();
  // 整个文本就是一个 URL
  if (/^https?:\/\/[^\s]+$/.test(trimmed)) return true;
  // 短文本包含 URL
  if (trimmed.length < 200 && containsUrl(trimmed)) return true;
  return false;
}

/// 获取 URL 的域名
export function getDomain(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname;
  } catch {
    return url;
  }
}

/// 常见域名对应的图标/名称
export function getSiteInfo(url: string): { name: string; icon: string } {
  const domain = getDomain(url).toLowerCase();
  
  const siteMap: Record<string, { name: string; icon: string }> = {
    "github.com": { name: "GitHub", icon: "🐙" },
    "stackoverflow.com": { name: "StackOverflow", icon: "📚" },
    "google.com": { name: "Google", icon: "🔍" },
    "bilibili.com": { name: "B站", icon: "📺" },
    "baidu.com": { name: "百度", icon: "🔵" },
    "zhihu.com": { name: "知乎", icon: "💡" },
    "juejin.cn": { name: "掘金", icon: "⛏️" },
    "twitter.com": { name: "Twitter", icon: "🐦" },
    "x.com": { name: "X", icon: "✖️" },
    "youtube.com": { name: "YouTube", icon: "🎬" },
    "docs.rs": { name: "docs.rs", icon: "🦀" },
    "crates.io": { name: "crates.io", icon: "📦" },
    "npmjs.com": { name: "npm", icon: "📦" },
    "vuejs.org": { name: "Vue", icon: "💚" },
    "react.dev": { name: "React", icon: "⚛️" },
    "tauri.app": { name: "Tauri", icon: "🦀" },
    "rust-lang.org": { name: "Rust", icon: "🦀" },
    "segmentfault.com": { name: "思否", icon: "🔧" },
    "csdn.net": { name: "CSDN", icon: "📄" },
    "weibo.com": { name: "微博", icon: "🔴" },
    "douyin.com": { name: "抖音", icon: "🎵" },
    "notion.so": { name: "Notion", icon: "📝" },
    "figma.com": { name: "Figma", icon: "🎨" },
  };

  for (const [key, info] of Object.entries(siteMap)) {
    if (domain.includes(key)) return info;
  }
  
  return { name: domain, icon: "🔗" };
}
