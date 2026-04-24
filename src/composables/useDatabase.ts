import Database from "@tauri-apps/plugin-sql";

let db: Database | null = null;

export async function getDb(): Promise<Database> {
  if (!db) {
    db = await Database.load("sqlite:history.db");
    await initDb(db);
  }
  return db;
}

async function initDb(db: Database) {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS clipboard_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      data_type TEXT NOT NULL,
      content TEXT NOT NULL,
      preview TEXT,
      hash TEXT UNIQUE NOT NULL,
      is_pinned BOOLEAN DEFAULT 0,
      is_favorite BOOLEAN DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 迁移：添加 is_favorite 列（如果不存在）
  try {
    await db.execute(`ALTER TABLE clipboard_history ADD COLUMN is_favorite BOOLEAN DEFAULT 0`);
  } catch {
    // 列已存在，忽略
  }

  await db.execute(`
    CREATE INDEX IF NOT EXISTS idx_created_at ON clipboard_history(created_at DESC)
  `);
  await db.execute(`
    CREATE INDEX IF NOT EXISTS idx_hash ON clipboard_history(hash)
  `);
  await db.execute(`
    CREATE INDEX IF NOT EXISTS idx_is_favorite ON clipboard_history(is_favorite)
  `);
}

export interface ClipboardItem {
  id: number;
  data_type: "text" | "image" | "html" | "rtf";
  content: string;
  preview: string | null;
  hash: string;
  is_pinned: number;
  is_favorite: number;
  created_at: string;
}

/// 规范化文本（用于去重：去除首尾空白、统一换行、合并连续空白）
export function normalizeText(text: string): string {
  return text
    .trim()
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]+/g, " ");
}

export async function insertClipboardItem(
  dataType: string,
  content: string,
  preview: string | null,
  hash: string
): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT OR REPLACE INTO clipboard_history (data_type, content, preview, hash, is_pinned, is_favorite, created_at)
     VALUES ($1, $2, $3, $4,
       COALESCE((SELECT is_pinned FROM clipboard_history WHERE hash = $5), 0),
       COALESCE((SELECT is_favorite FROM clipboard_history WHERE hash = $6), 0),
       CURRENT_TIMESTAMP)`,
    [dataType, content, preview, hash, hash, hash]
  );
}

export async function getClipboardHistory(
  limit = 100,
  offset = 0,
  typeFilter?: "text" | "image"
): Promise<ClipboardItem[]> {
  const db = await getDb();
  if (typeFilter) {
    return await db.select<ClipboardItem[]>(
      `SELECT * FROM clipboard_history WHERE data_type = $1
       ORDER BY is_pinned DESC, created_at DESC LIMIT $2 OFFSET $3`,
      [typeFilter, limit, offset]
    );
  }
  return await db.select<ClipboardItem[]>(
    `SELECT * FROM clipboard_history ORDER BY is_pinned DESC, created_at DESC LIMIT $1 OFFSET $2`,
    [limit, offset]
  );
}

export async function getFavoriteItems(
  limit = 100
): Promise<ClipboardItem[]> {
  const db = await getDb();
  return await db.select<ClipboardItem[]>(
    `SELECT * FROM clipboard_history WHERE is_favorite = 1
     ORDER BY created_at DESC LIMIT $1`,
    [limit]
  );
}

export async function searchClipboardHistory(
  query: string,
  limit = 100
): Promise<ClipboardItem[]> {
  const db = await getDb();
  return await db.select<ClipboardItem[]>(
    `SELECT * FROM clipboard_history
     WHERE preview LIKE $1
     ORDER BY is_pinned DESC, created_at DESC LIMIT $2`,
    [`%${query}%`, limit]
  );
}

export async function deleteClipboardItem(id: number): Promise<void> {
  const db = await getDb();
  await db.execute(`DELETE FROM clipboard_history WHERE id = $1`, [id]);
}

export async function togglePinClipboardItem(
  id: number,
  pinned: boolean
): Promise<void> {
  const db = await getDb();
  await db.execute(`UPDATE clipboard_history SET is_pinned = $1 WHERE id = $2`, [
    pinned ? 1 : 0,
    id,
  ]);
}

export async function toggleFavoriteClipboardItem(
  id: number,
  favorite: boolean
): Promise<void> {
  const db = await getDb();
  await db.execute(`UPDATE clipboard_history SET is_favorite = $1 WHERE id = $2`, [
    favorite ? 1 : 0,
    id,
  ]);
}

export async function updateClipboardItemContent(
  id: number,
  content: string,
  preview: string | null
): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE clipboard_history SET content = $1, preview = $2 WHERE id = $3`,
    [content, preview, id]
  );
}

export async function clearClipboardHistory(): Promise<void> {
  const db = await getDb();
  await db.execute(`DELETE FROM clipboard_history WHERE is_pinned = 0 AND is_favorite = 0`);
}

/// 批量删除
export async function batchDeleteItems(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  const placeholders = ids.map((_, i) => `$${i + 1}`).join(",");
  await db.execute(
    `DELETE FROM clipboard_history WHERE id IN (${placeholders})`,
    ids
  );
}

/// 合并多条文本记录为一条
export async function mergeItems(ids: number[], separator: string = "\n\n"): Promise<ClipboardItem | null> {
  if (ids.length < 2) return null;
  const db = await getDb();
  const placeholders = ids.map((_, i) => `$${i + 1}`).join(",");
  const items = await db.select<ClipboardItem[]>(
    `SELECT * FROM clipboard_history WHERE id IN (${placeholders}) ORDER BY created_at ASC`,
    ids
  );

  const textItems = items.filter(i => i.data_type === "text");
  if (textItems.length < 2) return null;

  const mergedContent = textItems.map(i => i.content).join(separator);
  const mergedPreview = mergedContent.substring(0, 100);

  // 删除原记录
  await batchDeleteItems(ids);

  // 插入合并后的记录
  const { md5 } = await import("js-md5");
  const hash = md5(mergedContent);
  await insertClipboardItem("text", mergedContent, mergedPreview, hash);

  // 返回新记录
  const results = await db.select<ClipboardItem[]>(
    `SELECT * FROM clipboard_history WHERE hash = $1 ORDER BY created_at DESC LIMIT 1`,
    [hash]
  );
  return results[0] || null;
}

/// 自动清理超期记录
export async function autoCleanup(days: number): Promise<number> {
  if (days <= 0) return 0;
  const db = await getDb();
  const result = await db.execute(
    `DELETE FROM clipboard_history
     WHERE is_pinned = 0 AND is_favorite = 0
     AND created_at < datetime('now', '-' || $1 || ' days')`,
    [days]
  );
  return result.rowsAffected;
}

/// 导出历史记录为 JSON
export async function exportHistory(): Promise<string> {
  const db = await getDb();
  const items = await db.select<ClipboardItem[]>(
    `SELECT * FROM clipboard_history ORDER BY created_at DESC`
  );
  return JSON.stringify(items, null, 2);
}

/// 导入历史记录
export async function importHistory(jsonStr: string): Promise<number> {
  const items: ClipboardItem[] = JSON.parse(jsonStr);
  let count = 0;
  for (const item of items) {
    try {
      await insertClipboardItem(item.data_type, item.content, item.preview, item.hash);
      count++;
    } catch {
      // 去重跳过
    }
  }
  return count;
}
