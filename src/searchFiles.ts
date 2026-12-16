/**
 * 文件名搜索的宿主侧索引与分页。
 *
 * 为什么搜索放到宿主做：笔记根目录可能有几万个文件、上万个目录（例如把整个
 * IdeaProjects 当成根）。以前客户端逐目录 HTTP 遍历并硬截前 5000 个文件，既慢
 * 又会漏掉后面的文件，还只能提示「只索引了前 5000 个」。宿主直接读文件名：
 * 不 stat 每个文件、不跟符号链接，全量扫描 4 万多个文件只需几百毫秒；
 * 索引按根短暂缓存，客户端按页取结果，下拉滚到底再取下一页，不会一次把全部
 * 路径发给浏览器，也不再有「后面的文件搜不到」。
 */
import { readdir } from 'node:fs/promises';
import { join, sep } from 'node:path';

/** 单个命中文件（与客户端 `FileSearchHit` 对齐）。 */
export interface SearchFileHit {
  /** 绝对路径。 */
  path: string;
  /** 文件名（不含目录）。 */
  name: string;
  /** 相对搜索根的目录部分；根目录下的文件为空串。 */
  dir: string;
}

/** 一页搜索结果与完整性信息。 */
export interface FileSearchPage {
  /** 当前页命中，按相关度排序。 */
  files: SearchFileHit[];
  /** 全量命中总数（不受当前页大小限制）。 */
  total: number;
  /** 本次索引实际读到的文件名总数。 */
  indexed: number;
  /** 读取失败而跳过的目录数。 */
  skippedDirs: number;
  /** 是否完整扫描了所有应扫描的目录（没有任何目录读取失败）。 */
  complete: boolean;
}

interface FileSearchIndex {
  builtAt: number;
  files: SearchFileHit[];
  skippedDirs: number;
}

/** 同名隐藏项与 node_modules 与文件树保持同一套排除规则。 */
function isSkippedName(name: string): boolean {
  return name.startsWith('.') || name === 'node_modules';
}

/** 索引缓存有效期：足够连续输入/翻页复用，外部增删也能很快反映。 */
const INDEX_TTL_MS = 5000;

/** 最多缓存几个根目录（切目录后旧根淘汰，避免内存无限增长）。 */
const MAX_CACHED_ROOTS = 8;

const indexCache = new Map<string, FileSearchIndex>();
const indexBuilding = new Map<string, Promise<FileSearchIndex>>();

/** 写操作使缓存失效的代次：在飞的重建结果若跨了代次就不回填。 */
let indexGeneration = 0;

/** 清空文件名索引。新建、删除、移动、重命名成功后调用，保证马上能搜到新名字。 */
export function invalidateFilenameIndex(): void {
  indexGeneration += 1;
  indexCache.clear();
  indexBuilding.clear();
}

/**
 * 遍历根目录，只收集常规文件的路径与名字。
 *
 * 不统计文件大小/时间（搜索用不到），不进入隐藏目录与 node_modules，不跟随
 * 符号链接（`dirent.isDirectory()` 对链接为 false），避免环和越界。个别目录
 * 读不到时跳过并计数，用 `complete: false` 告诉用户结果可能不全，而不是假装
 * 「没有匹配」。
 */
async function collectFileIndex(root: string): Promise<FileSearchIndex> {
  const files: SearchFileHit[] = [];
  let skippedDirs = 0;
  const pending: Array<{ dir: string; rel: string }> = [{ dir: root, rel: '' }];

  while (pending.length > 0) {
    const current = pending.pop() as { dir: string; rel: string };
    let entries;
    try {
      entries = await readdir(current.dir, { withFileTypes: true });
    } catch {
      skippedDirs += 1;
      continue;
    }
    for (const entry of entries) {
      if (isSkippedName(entry.name)) continue;
      const full = join(current.dir, entry.name);
      if (entry.isDirectory()) {
        pending.push({ dir: full, rel: current.rel === '' ? entry.name : `${current.rel}${sep}${entry.name}` });
        continue;
      }
      // 只认常规文件；符号链接、socket 等一律不列入（与文件树一致）。
      if (!entry.isFile()) continue;
      files.push({ path: full, name: entry.name, dir: current.rel });
    }
  }

  return { builtAt: Date.now(), files, skippedDirs };
}

/** 取某根目录的索引：缓存命中直接用，否则扫描（同根的并发请求共用一次扫描）。 */
async function fileIndexFor(root: string): Promise<FileSearchIndex> {
  const cached = indexCache.get(root);
  if (cached !== undefined && Date.now() - cached.builtAt < INDEX_TTL_MS) return cached;

  const building = indexBuilding.get(root);
  if (building !== undefined) return building;

  const generation = indexGeneration;
  const task = collectFileIndex(root).then(
    (index) => {
      if (indexBuilding.get(root) === task) indexBuilding.delete(root);
      if (generation === indexGeneration) {
        // Map 插入顺序兼作 LRU：命中时 refreshCache 会重新插入。
        indexCache.delete(root);
        indexCache.set(root, index);
        while (indexCache.size > MAX_CACHED_ROOTS) {
          const oldest = indexCache.keys().next().value;
          if (oldest === undefined) break;
          indexCache.delete(oldest);
        }
      }
      return index;
    },
    (error: unknown) => {
      if (indexBuilding.get(root) === task) indexBuilding.delete(root);
      throw error;
    },
  );
  indexBuilding.set(root, task);
  return task;
}

/**
 * 在根目录下按文件名查找，返回一页结果。
 *
 * 匹配规则与原先客户端一致：只匹配文件名、不区分大小写、包含即可；排序为
 * 完全同名 → 前缀匹配 → 中间包含，其次文件名更短、路径字典序更靠前。
 * 分页按排序后的稳定结果切分；同一索引缓存期内多次翻页不会重复或遗漏。
 *
 * @param root - 已规范化的根目录绝对路径。
 * @param rawQuery - 用户输入的文件名关键词。
 * @param offset - 从第几条命中开始（用于向下滚动加载更多）。
 * @param limit - 本页最多返回多少条。
 */
export async function searchFilenames(
  root: string,
  rawQuery: string,
  offset: number,
  limit: number,
): Promise<FileSearchPage> {
  const index = await fileIndexFor(root);
  // 命中缓存时刷新 LRU 顺序（上面的阈值判断已确保仍在有效期内）。
  if (indexCache.get(root) === index) {
    indexCache.delete(root);
    indexCache.set(root, index);
  }

  const needle = rawQuery.trim().toLowerCase();
  const scored: Array<{ hit: SearchFileHit; score: number }> = [];
  if (needle !== '') {
    for (const file of index.files) {
      const name = file.name.toLowerCase();
      const at = name.indexOf(needle);
      if (at < 0) continue;
      const score = name === needle ? 0 : at === 0 ? 1 : 2;
      scored.push({ hit: file, score });
    }
  }
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      a.hit.name.length - b.hit.name.length ||
      a.hit.path.localeCompare(b.hit.path),
  );

  return {
    files: scored.slice(offset, offset + limit).map((item) => item.hit),
    total: scored.length,
    indexed: index.files.length,
    skippedDirs: index.skippedDirs,
    complete: index.skippedDirs === 0,
  };
}
