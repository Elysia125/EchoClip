# 📋 Clipboard Manager

一款基于 **Tauri 2.0 + Vue 3 + TypeScript** 构建的轻量级剪贴板管理器，支持文本与图片历史记录、表情面板、快捷短语、OCR 识别等功能。运行于 Windows 系统，常驻系统托盘，全局快捷键一键唤起。

![Tauri](https://img.shields.io/badge/Tauri-2.0-blue?logo=tauri)
![Vue](https://img.shields.io/badge/Vue-3.5-green?logo=vue.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5.6-blue?logo=typescript)
![License](https://img.shields.io/badge/License-MIT-yellow)

---

## ✨ 功能概览

### 📋 剪贴板历史

| 功能 | 说明 |
|------|------|
| 自动记录 | 每 500ms 轮询系统剪贴板，自动捕获文本和图片 |
| 一键粘贴 | 点击记录 → 自动写入剪贴板 → 隐藏窗口 → 模拟 Ctrl+V |
| 置顶 | 重要记录置顶固定，不会被新记录挤走 |
| 收藏 | 独立收藏区，高频内容随时取用 |
| 搜索 | 模糊搜索历史记录，快速定位 |
| 类型过滤 | 全部 / 文本 / 图片 / 收藏 四个 Tab 快速切换 |
| 编辑 | 点击编辑按钮修改记录内容 |
| 多选批量操作 | Ctrl+点击多选 → 批量删除 / 合并 / 全选 |
| 记录合并 | 选中多条文本记录合并为一条（如分次复制的代码片段） |
| 长文本预览 | 鼠标悬停 500ms 自动弹出完整内容预览 |
| 图片缩略图 | 图片记录显示真实缩略图预览 |
| 键盘导航 | ↑↓ 选择记录 → Enter 粘贴 → Delete 删除 → Esc 退出 |
| 自动去重 | 规范化文本后 MD5 去重，同内容不重复记录 |
| 智能清理 | 设置保留天数，启动时自动清理超期记录 |
| 手动清空 | 一键清空非置顶、非收藏的历史记录 |
| 暂停监听 | 隐私场景一键暂停剪贴板监听 |
| 导出 / 导入 | 导出为 JSON 文件 / 导入 JSON 恢复数据，换电脑不丢失 |

### 🎭 表情面板

| 功能 | 说明 |
|------|------|
| 颜文字 | 内置 10+ 分类颜文字（开心、生气、卖萌、动物等） |
| Emoji | 内置完整 Emoji 分类（表情、手势、动物、食物等） |
| 表情包 | 内置文字表情包合集 |
| 自定义表情 | 支持添加文字/颜文字/图片到自定义分类 |
| 添加到已有分类 | 可选择已有分类追加，或新建分类 |
| 图片表情 | 选择本地图片添加为图片表情 |
| 最近使用 | 自动记录最近使用的 30 个表情 |
| 热更新 | 自定义表情 JSON 文件每 5 秒自动刷新 |
| 搜索 | 在表情面板内搜索表情 |
| 左键粘贴 / 右键复制 | 左键直接粘贴到当前应用，右键仅复制到剪贴板 |

### 📝 快捷短语

| 功能 | 说明 |
|------|------|
| 自定义短语 | 添加常用文本模板（签名、地址、邮箱、周报格式等） |
| 分类管理 | 为短语设置分类，快速筛选 |
| 一键粘贴 | 点击短语直接粘贴到当前应用 |
| 搜索 | 按关键词搜索短语 |
| JSON 持久化 | 数据保存在 `quick_phrases.json`，可手动编辑 |

### 🔍 图片 OCR 识别

| 功能 | 说明 |
|------|------|
| 一键识别 | 图片记录旁的「识别文字」按钮，调用 Windows OCR 引擎 |
| 结果弹窗 | 识别结果在弹窗中展示，支持滚动查看 |
| 复制结果 | 识别完成后一键复制文字到剪贴板 |

### ⚙️ 个性化设置

| 功能 | 说明 |
|------|------|
| 暗色模式 | 跟随系统 / 手动切换亮色 / 手动切换暗色 |
| 主题色 | 自定义主题强调色 |
| 背景图 | 选择本地图片作为窗口背景 |
| 透明度 | 调节窗口透明度 + 毛玻璃效果 |
| 全局快捷键 | 自定义唤起窗口的快捷键（默认 Alt+V） |
| 开机自启 | 开机自动启动并最小化到托盘 |
| 窗口大小记忆 | 拖拽调整窗口后记住尺寸 |
| 自动清理天数 | 设置历史记录保留天数 |
| 暂停监听 | 在设置中开关剪贴板监听 |

---

## 🏗️ 技术架构

```
clipboard-manager/
├── src/                          # Vue 3 前端
│   ├── App.vue                   # 主入口（剪贴板列表 + 编辑弹窗 + OCR 弹窗）
│   ├── main.ts                   # Vue 挂载入口
│   ├── components/
│   │   ├── TitleBar.vue          # 自定义标题栏（无边框窗口）
│   │   ├── ClipboardItem.vue     # 剪贴板记录项（预览/操作/OCR）
│   │   ├── ExpressPanel.vue      # 表情面板（颜文字/Emoji/自定义）
│   │   ├── QuickPhrasesPanel.vue # 快捷短语面板
│   │   └── SettingsPanel.vue     # 设置面板
│   ├── composables/
│   │   ├── useClipboardListener.ts  # 剪贴板轮询监听
│   │   ├── useDatabase.ts           # SQLite 数据库操作
│   │   ├── usePasteAction.ts        # 粘贴动作（写剪贴板+模拟按键）
│   │   ├── useSettings.ts           # 用户配置管理
│   │   └── useGlobalShortcut.ts     # 全局快捷键注册
│   └── data/
│       └── emojiData.ts          # 颜文字/Emoji/表情包数据
├── src-tauri/                    # Tauri 2.0 Rust 后端
│   ├── src/
│   │   └── lib.rs                # 核心命令（粘贴模拟/图片处理/OCR/文件操作）
│   ├── Cargo.toml                # Rust 依赖
│   ├── tauri.conf.json           # Tauri 配置
│   ├── capabilities/
│   │   └── default.json          # 权限声明
│   └── icons/                    # 应用图标（全平台）
└── package.json
```

### 技术栈

| 层级 | 技术 |
|------|------|
| 前端框架 | Vue 3 + TypeScript + `<script setup>` |
| 样式 | Tailwind CSS v4 |
| 桌面框架 | Tauri 2.0 |
| 后端语言 | Rust |
| 数据库 | SQLite（tauri-plugin-sql） |
| 配置存储 | tauri-plugin-store |
| 图片编码 | image crate (Rust) |
| OCR | Windows OCR (PowerShell 调用) |
| 剪贴板 | tauri-plugin-clipboard-manager |
| 全局快捷键 | tauri-plugin-global-shortcut |
| 文件系统 | tauri-plugin-fs |
| 对话框 | tauri-plugin-dialog |
| 自动启动 | tauri-plugin-autostart |

---

## 🚀 快速开始

### 环境要求

- [Node.js](https://nodejs.org/) >= 18
- [Rust](https://www.rust-lang.org/tools/install) >= 1.70
- [Tauri CLI](https://tauri.app/start/prerequisites/) (通过 npm 安装)

### 安装依赖

```bash
# 克隆项目
git clone https://gitee.com/elysia1250/clipboard.git
cd clipboard

# 安装前端依赖
npm install

# Rust 依赖会在首次构建时自动安装
```

### 开发模式

```bash
npm run tauri dev
```

启动后会在系统托盘出现图标，通过全局快捷键 `Alt+V` 唤起窗口。

### 生产构建

```bash
npm run tauri build
```

构建产物在 `src-tauri/target/release/bundle/` 下，包含 `.msi` 和 `.exe` 安装包。

---

## 📖 使用指南

### 基本操作

1. **启动应用** — 运行后自动最小化到系统托盘
2. **唤起窗口** — 按 `Alt+V`（可自定义）或点击托盘图标
3. **粘贴记录** — 点击任意历史记录，自动粘贴到当前活跃窗口
4. **关闭窗口** — 点击 × 或按 Esc，窗口隐藏到托盘（不退出）
5. **完全退出** — 右键托盘图标 → 退出

### 剪贴板 Tab

| 操作 | 说明 |
|------|------|
| 点击记录 | 一键粘贴到当前应用 |
| 置顶按钮 | 左侧📌图标，置顶/取消置顶 |
| 收藏按钮 | ⭐星标图标，收藏/取消收藏 |
| 编辑按钮 | ✏️图标，编辑文本内容（仅文本类型） |
| 删除按钮 | ✕图标，删除该条记录 |
| 多选模式 | 点击工具栏「多选」按钮，进入多选模式 |
| 类型过滤 | 全部 / 文本 / 图片 / 收藏 Tab 切换 |
| 搜索框 | 输入关键词模糊搜索 |

### 表情面板

| 操作 | 说明 |
|------|------|
| 左键点击表情 | 直接粘贴到当前应用 |
| 右键点击表情 | 仅复制到剪贴板 |
| 搜索 | 输入关键词过滤表情 |
| ➕ 按钮 | 添加自定义表情（文字或图片） |
| 自定义分类 | 添加时选择已有分类或新建分类 |

### 快捷短语

| 操作 | 说明 |
|------|------|
| ➕ 按钮 | 添加新短语 |
| 粘贴按钮 | 一键粘贴到当前应用 |
| 编辑/删除 | 管理已有短语 |

### 图片 OCR

1. 复制一张包含文字的图片（截图或右键复制图片）
2. 在剪贴板列表找到该图片记录
3. 点击图片下方的蓝色「🔍 识别文字」链接
4. 在弹窗中查看识别结果，点击「复制结果」

---

## ⌨️ 快捷键

| 快捷键 | 作用 |
|---------|------|
| `Alt+V` | 全局唤起/隐藏窗口（可自定义） |
| `↑` / `↓` | 在剪贴板列表中上下移动焦点 |
| `Enter` | 粘贴当前焦点记录 |
| `Delete` | 删除当前焦点记录 |
| `Esc` | 退出多选模式 / 取消焦点 |

---

## 📂 数据存储

应用数据存储在系统 AppData 目录下：

```
%APPDATA%/org.xing.clipboard/
├── history.db                    # SQLite 历史记录数据库
├── images/                       # 图片记录（PNG 格式）
│   ├── a1b2c3d4e5f6...png
│   └── ...
├── custom_emoji/                 # 自定义表情数据
│   ├── 我的收藏_1713900000.json
│   └── images/                   # 自定义图片表情
│       └── sticker.png
├── quick_phrases.json            # 快捷短语数据
├── emoji_recent.json             # 表情最近使用记录
├── settings.json                 # 用户设置
└── window_size.json              # 窗口大小记忆
```

---

## 🔧 自定义表情数据格式

自定义表情存储在 `custom_emoji/` 目录下的 JSON 文件中，格式如下：

```json
{
  "label": "我的收藏",
  "icon": "📝",
  "items": [
    "(╯°□°)╯︵ ┻━┻",
    "ヽ(✿ﾟ▽ﾟ)ノ"
  ]
}
```

你可以手动创建 JSON 文件放入 `custom_emoji/` 目录，应用会在 5 秒内自动加载。

---

## 🛠️ Rust 后端命令

| 命令 | 说明 |
|------|------|
| `simulate_paste` | 模拟 Ctrl+V 按键 |
| `load_image_as_base64` | 读取图片文件并返回 base64 Data URL |
| `copy_file` | 复制文件（用于添加自定义图片表情） |
| `save_rgba_as_png` | 将 RGBA 像素数据编码为 PNG 并保存 |
| `read_file_bytes` | 读取文件字节（用于粘贴图片回写剪贴板） |
| `ocr_image` | Windows OCR 识别图片中的文字 |

---

## 📝 开发笔记

### 图片处理流程

剪贴板图片的完整处理流程：

```
系统剪贴板 → readImage() → RGBA 原始像素 + 尺寸
    ↓
save_rgba_as_png (Rust) → 编码为合法 PNG → 保存到 appData/images/
    ↓
数据库记录 → data_type="image", content="hash.png"
    ↓
缩略图 → load_image_as_base64 → base64 Data URL → <img> 标签
    ↓
粘贴 → read_file_bytes → writeImage() → 模拟 Ctrl+V
```

### 去重策略

- **文本**：先规范化（去除首尾空白、统一换行、合并连续空白），再计算 MD5
- **图片**：对 RGBA 像素数据计算 MD5
- **互斥**：文本和图片互斥，获取到新文本时清除图片 hash，反之亦然

---

## 📜 License

MIT License

---

<p align="center">
  Made with ❤️ by Elysia
</p>
