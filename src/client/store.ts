/**
 * 笔记面板的状态仓库。
 *
 * 这是你要的「记忆功能」：tab 列表、当前 tab、置顶列表、展开的目录、根目录、
 * 滚动位置都存在这里，并写入 localStorage。DSH 的中间主面板会在打开会话时切回
 * 对话，笔记面板被顶掉后再回来，状态从这份仓库原样恢复。
 *
 * 同时它是「未保存草稿」的唯一持有者：编辑中的内容不落盘，切 tab 也不丢，
 * 只有 Cmd+S / 保存按钮才写回文件。
 */
import type { ReadingPosition } from './readingPosition';
import type { StatusMetric } from './textStats';
export type { StatusMetric } from './textStats';

/** 一个打开的 tab。 */
export interface NoteTab {
  /** 稳定 id（用文件绝对路径，或新建草稿的临时 id）。 */
  id: string;
  /** 文件名（tab 上显示）。 */
  name: string;
  /** 文件绝对路径；新建草稿在保存前为 null。 */
  path: string | null;
  /**
   * 文件类型：
   * - `md` 走左编右渲；
   * - `txt` 走单栏编辑；
   * - `external` 阅读器打不开（.doc/.pdf/.sql 等），只显示提示 + 「打开方式」控件。
   *
   * 技能的 SKILL.md 也走 `md`（它就是 markdown），不单列一种类型 —— 少一种
   * 类型就少一处要同步的分支。技能与笔记的区别只在「怎么打开的」。
   * - `skills` 是技能目录页本身（单例 tab）。把它做成 tab 而不是独立视图，
   *   是为了让「看过某个技能、想回到列表」有天然的返回路径：点左边的 tab 即可。
   * - `global` 是 DSH 的**全局 agent 指令文件**（`~/.dsh/AGENTS.md` 等）——
   *   读写走专用的白名单通道，不依附任何根，也不进「技能/笔记」的树。
   */
  kind: 'md' | 'txt' | 'external' | 'skills' | 'global';
  /**
   * 打开这个文件时所在的根目录。
   *
   * 用途：切到别的文件夹之后，这个 tab 仍然要能读能存。宿主的路由按「根」
   * 做围栏，只报当前根的话旧 tab 就会被 403 拒绝，所以要把「自己属于哪个根」
   * 一起带上去。
   *
   * 不填（`undefined`）表示不依附任何根：新建的草稿、技能页、技能文件。
   * 它们的读写各走各的通道，不需要根。
   */
  root?: string;
}

/** 文件夹历史最多保留几个。太多会让下拉变成又一份文件树。 */
export const MAX_RECENT_ROOTS = 8;

/** 面板的持久状态。 */
export interface NotesState {
  /** 用户选中的根目录（浏览范围）。 */
  root: string | null;
  /**
   * 最近用过的文件夹（最近一次在最前，不含当前的 `root`）。
   *
   * 多工作区场景下反复弹系统选择框成本很高，所以把历史留在下拉里直接切换；
   * 每项可以单独删除（只删记录，不碰磁盘）。
   */
  recentRoots: string[];
  /** 打开的 tab。 */
  tabs: NoteTab[];
  /** 当前激活的 tab id。 */
  activeTabId: string | null;
  /**
   * 阅读区栏数：`1` 单栏（常规），`2` 左右双栏。
   *
   * 双栏时 paneIds 分别是左、右栏正在显示的 tab（右栏可为空待选择）；每个
   * tab 同一时间最多出现在一个栏位里。隐藏的已开标签仍留在 tabs 中。
   */
  paneCount: 1 | 2;
  /** 左右栏位显示的 tab id；单栏时只用 paneIds[0]。 */
  paneIds: [string | null, string | null];
  /** 当前聚焦（高亮）的栏位下标；公共工具条与底栏作用于它。 */
  focusedPane: 0 | 1;
  /**
   * 双栏时公共「编辑 / 预览」切换的作用范围：
   * `focused` 只改聚焦栏，`both` 两栏的 Markdown 同时切换。默认只改聚焦栏。
   */
  splitViewScope: SplitViewScope;
  /** 置顶的文件路径（最多 6 个）。 */
  pinned: string[];
  /** 展开的目录路径集合。 */
  expanded: string[];
  /**
   * 每个 tab 的阅读位置。
   *
   * 编辑态记 scrollTop，预览态记「内容块下标 + 块内比例」；两者互不覆盖，
   * 所以编辑/分栏/预览之间来回切、切走再切回都能回到原本看到的位置。
   */
  readingPositions: Record<string, ReadingPosition>;
  /** 每个 tab 的未保存草稿；键是 tab id。 */
  drafts: Record<string, string>;
  /**
   * 文件树可见范围：
   * - `editable`：只列出能在阅读器里打开的文件（默认，行为与之前一致）；
   * - `all`：连同 .doc/.pdf 这类不可阅读的文件一起列出，点它们用系统默认程序打开。
   */
  fileVisibility: FileVisibility;
  /**
   * 打开 Markdown 文件时的默认展示方式（分栏 / 编辑 / 阅读）。
   *
   * 与 `fileVisibility` 一样是全局偏好：立刻落盘，下一次打开 md 沿用。
   */
  mdViewMode: MdViewMode;
  /**
   * 是否给代码文件染色（`.sql`、`.java`、`.py` 等按语法着色）。
   *
   * 全局偏好：读者对「要不要看颜色」的习惯是稳定的，不该每个文件问一次。
   * 默认关 —— 染色会把显示方式限制成「预览」，改变既有行为，所以让用户
   * 自己开，而不是升级后突然发现编辑框没了。
   */
  codeColor: boolean;
  /**
   * 大纲栏是否展开。
   *
   * 也是全局偏好而不是每个 tab 一份：读者对「要不要看目录」的习惯是稳定的，
   * 而且 EditorPane 每个 tab 一个实例，不记住的话切一次 tab 就得重开一次。
   */
  outlineOpen: boolean;
  /**
   * 编辑框是否自动换行（软换行：只改显示，**不往文件里写 `\n`**）。
   *
   * 全局偏好，默认**开** —— 默认不折行时长句子会一路向右顶、只留一条横向
   * 滚动条，写笔记的人第一反应是「文字跑没了」。代码类文件同理，折行与否
   * 由用户自己切；但代码染色开着时强制不折行（着色层有行号列，折行会让
   * 行号与正文对不上，见 EditorPane）。
   */
  wordWrap: boolean;
  /**
   * 标签栏最多显示几行，取值 1..5，默认 1。
   *
   * 只是显示上限：超出的标签仍留在共享标签列表里，从溢出下拉可以点到。
   */
  tabMaxRows: TabMaxRows;
  /**
   * 多行标签折叠时的溢出下拉内容：`hidden` 只列被折叠的标签（默认），`all` 列全部标签。
   *
   * 单行没有折叠（靠横向滚动看全），下拉始终列出全部标签，不受此项影响。
   */
  tabOverflowMenu: TabOverflowMenuMode;
  /** 底栏统计按钮当前显示哪一项；点击循环切换，默认字数。 */
  statusMetric: StatusMetric;
  /**
   * 置顶区排版：`one` 单栏（每项一行，文件名完整可读）或 `two` 双栏（省空间）。
   * 默认 `two`（与历史行为一致）。
   */
  pinLayout: PinLayout;
  /**
   * 用户自己添加的 agent 指令文件路径（绝对路径，按添加顺序）。
   *
   * **DSH 预置的那一条不在这个数组里** —— 它由宿主按 `$DSH_HOME` 算出来、
   * 每次现取（用户可能改了 home 位置），存下来反而是过期的副本。
   * 这里只放用户亲手加的，所以它同时也是「授权清单」：
   * 数组里有这个路径，才认为用户允许读写它。
   */
  agentFiles: string[];
  /**
   * 文件树刷新令牌。
   *
   * 目录内容是存在各树节点自己的 state 里的（懒加载、按展开状态拉取），
   * 所以「新建了文件」这类外部变化不会自动反映到树上。递增这个值并让树节点
   * 订阅它，就能在需要时强制重新列目录，而不必重建整棵树。
   *
   * 它是纯运行期信号，不持久化。
   */
  treeRevision: number;
}

/** 置顶上限。 */
export const MAX_PINNED = 6;

/** 文件树可见范围。 */
export type FileVisibility = 'editable' | 'all';

/**
 * 打开 Markdown 文件时的默认展示方式。
 *
 * - `split`：左编辑 + 右预览（历史行为，默认值保持不变）
 * - `edit`：只显示编辑器
 * - `preview`：只显示渲染结果
 *
 * 这是**跨文件的全局偏好**：用户选了「阅读」之后，下次打开任何 md 都还是阅读。
 * 与「当前这个 tab 临时切一下」是两件事 —— 后者不落盘，见面板里的 viewMode。
 */
export type MdViewMode = 'split' | 'edit' | 'preview';

/** 置顶区排版。 */
export type PinLayout = 'one' | 'two';

/** 标签栏最多显示的行数。 */
export type TabMaxRows = 1 | 2 | 3 | 4 | 5;

/** 多行折叠时标签溢出下拉的内容模式。 */
export type TabOverflowMenuMode = 'hidden' | 'all';

/** 双栏时公共显示方式按钮作用的范围。 */
export type SplitViewScope = 'focused' | 'both';

/** 设置弹窗一次保存的界面偏好。 */
export interface ReadingPreferences {
  wordWrap: boolean;
  mdViewMode: MdViewMode;
  outlineOpen: boolean;
  tabMaxRows: TabMaxRows;
  tabOverflowMenu: TabOverflowMenuMode;
  splitViewScope: SplitViewScope;
  statusMetric: StatusMetric;
}

/**
 * 关闭方式：单个 / 其他 / 右侧 / 全部。
 *
 * 界面在真正关闭前要用它预检「有哪些 tab 会被关、其中哪些还有未保存草稿」，
 * 所以这四种方式必须和关闭实现走同一套规则（见 `idsForClose`）。
 */
export type CloseKind = 'one' | 'others' | 'right' | 'all';

/** localStorage 键名（带版本，便于后续迁移）。 */
const STORAGE_KEY = 'dsh.notes.v1';

/** 初始状态。 */
function emptyState(): NotesState {
  return {
    root: null,
    recentRoots: [],
    tabs: [],
    activeTabId: null,
    paneCount: 1,
    paneIds: [null, null],
    focusedPane: 0,
    splitViewScope: 'focused',
    pinned: [],
    expanded: [],
    readingPositions: {},
    drafts: {},
    fileVisibility: 'editable',
    mdViewMode: 'split',
    outlineOpen: true,
    wordWrap: true,
    tabMaxRows: 1,
    tabOverflowMenu: 'hidden',
    statusMetric: 'chars',
    codeColor: false,
    pinLayout: 'two',
    agentFiles: [],
    treeRevision: 0,
  };
}

/** 校验并规范从 localStorage 读回的状态；坏数据只丢自己，不拖垮面板。 */
function reviveState(raw: unknown): NotesState {
  const base = emptyState();
  if (typeof raw !== 'object' || raw === null) return base;
  const input = raw as Partial<NotesState>;
  const savedRoot = typeof input.root === 'string' && input.root !== '' ? input.root : null;

  const tabs: NoteTab[] = [];
  if (Array.isArray(input.tabs)) {
    for (const item of input.tabs) {
      if (typeof item !== 'object' || item === null) continue;
      const tab = item as Partial<NoteTab>;
      if (typeof tab.id !== 'string' || typeof tab.name !== 'string') continue;
      if (tab.kind !== 'md' && tab.kind !== 'txt' && tab.kind !== 'external' && tab.kind !== 'skills' && tab.kind !== 'global') continue;
      const path = typeof tab.path === 'string' ? tab.path : null;
      // external tab 完全以路径为身份，没有路径就无法恢复，直接丢弃。
      if (tab.kind === 'external' && path === null) continue;
      // global tab 同理：没有路径就没法用白名单通道读写。
      if (tab.kind === 'global' && path === null) continue;
      // root 必须一起恢复：它记录文件属于哪个笔记根。漏掉它的话，重启时当前根
      // 一旦是另一个文件夹，旧根里的标签全部会被宿主 403 拒绝（path is outside…）。
      const root = typeof tab.root === 'string' && tab.root !== '' ? tab.root : undefined;
      tabs.push({ id: tab.id, name: tab.name, path, kind: tab.kind, ...(root === undefined ? {} : { root }) });
    }
  }

  const ids = new Set(tabs.map((tab) => tab.id));
  const legacyActive =
    typeof input.activeTabId === 'string' && ids.has(input.activeTabId) ? input.activeTabId : (tabs[0]?.id ?? null);
  const rawPaneIds = Array.isArray(input.paneIds) ? input.paneIds : null;
  const paneIds: [string | null, string | null] = [null, null];
  if (rawPaneIds !== null) {
    for (const index of [0, 1] as const) {
      const candidate = rawPaneIds[index];
      if (typeof candidate === 'string' && ids.has(candidate) && !paneIds.includes(candidate)) {
        paneIds[index] = candidate;
      }
    }
  }
  if (rawPaneIds === null || (paneIds[0] === null && paneIds[1] === null && legacyActive !== null)) {
    // 旧版本没有双栏字段：当前激活的标签落在左栏，单栏。
    paneIds[0] = legacyActive;
    paneIds[1] = null;
  }
  let paneCount: 1 | 2 =
    rawPaneIds !== null && input.paneCount === 2 && (paneIds[0] !== null || paneIds[1] !== null)
      ? 2
      : 1;
  if (paneCount === 1) paneIds[1] = null;
  const focusedPane: 0 | 1 = paneCount === 2 && input.focusedPane === 1 ? 1 : 0;
  const activeTabId = paneIds[focusedPane];

  const recentRoots = Array.isArray(input.recentRoots)
    ? input.recentRoots
        .filter((item): item is string => typeof item === 'string' && item !== '')
        .slice(0, MAX_RECENT_ROOTS)
    : [];
  // 旧版读回时漏存过 tab.root；用当前根与历史根按最长路径前缀补回归属。
  // 只补落在已知笔记根里的路径，找不到的维持无根（仍可按当前根读取）。
  const rootCandidates = [savedRoot, ...recentRoots].filter((item): item is string => item !== null && item !== '');
  for (const tab of tabs) {
    if (tab.root !== undefined || tab.path === null) continue;
    let best: string | null = null;
    for (const candidate of rootCandidates) {
      const slash = candidate.endsWith('/') || candidate.endsWith('\\') ? candidate : candidate + '/';
      const backslash = candidate.endsWith('/') || candidate.endsWith('\\') ? candidate : candidate + '\\';
      const inside = tab.path === candidate || tab.path.startsWith(slash) || tab.path.startsWith(backslash);
      if (inside && (best === null || candidate.length > best.length)) best = candidate;
    }
    if (best !== null) tab.root = best;
  }

  const pinned = Array.isArray(input.pinned)
    ? input.pinned.filter((p): p is string => typeof p === 'string').slice(0, MAX_PINNED)
    : [];

  const expanded = Array.isArray(input.expanded)
    ? input.expanded.filter((p): p is string => typeof p === 'string')
    : [];

  const readingPositions: Record<string, ReadingPosition> = {};
  // 旧版本只记了编辑框一个数字（字段名 scroll）；读回来迁移为新的分栏位置结构。
  const legacyScroll = (input as unknown as { scroll?: unknown }).scroll;
  if (typeof legacyScroll === 'object' && legacyScroll !== null) {
    for (const [key, value] of Object.entries(legacyScroll)) {
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        readingPositions[key] = { editorTop: value };
      }
    }
  }
  if (typeof input.readingPositions === 'object' && input.readingPositions !== null) {
    for (const [key, raw] of Object.entries(input.readingPositions)) {
      if (typeof raw !== 'object' || raw === null) continue;
      const item = raw as Partial<ReadingPosition>;
      const position: ReadingPosition = {};
      if (typeof item.editorTop === 'number' && Number.isFinite(item.editorTop) && item.editorTop >= 0) {
        position.editorTop = item.editorTop;
      }
      if (typeof item.preview === 'object' && item.preview !== null) {
        const block = item.preview.block;
        const ratio = item.preview.ratio;
        const top = item.preview.top;
        if (
          typeof block === 'number' &&
          Number.isFinite(block) &&
          block >= 0 &&
          typeof ratio === 'number' &&
          Number.isFinite(ratio) &&
          typeof top === 'number' &&
          Number.isFinite(top) &&
          top >= 0
        ) {
          position.preview = {
            block: Math.floor(block),
            ratio: Math.min(1, Math.max(0, ratio)),
            top,
          };
        }
      }
      if (position.editorTop !== undefined || position.preview !== undefined) {
        readingPositions[key] = position;
      }
    }
  }

  const drafts: Record<string, string> = {};
  if (typeof input.drafts === 'object' && input.drafts !== null) {
    for (const [key, value] of Object.entries(input.drafts)) {
      if (typeof value === 'string') drafts[key] = value;
    }
  }

  return {
    root: savedRoot,
    recentRoots,
    tabs,
    activeTabId,
    paneCount,
    paneIds,
    focusedPane,
    pinned,
    expanded,
    readingPositions,
    drafts,
    // 旧版本数据没有这个字段，回落到默认值，不影响已有用户的记忆。
    fileVisibility: input.fileVisibility === 'all' ? 'all' : 'editable',
    // 旧数据没有这个字段：回落到 split，与历史行为一致。
    mdViewMode:
      input.mdViewMode === 'edit' ? 'edit' : input.mdViewMode === 'preview' ? 'preview' : 'split',
    // 旧数据没有这个字段：默认展开（大多数人第一次就想要目录）。
    outlineOpen: input.outlineOpen !== false,
    // 旧数据没有这个字段：默认折行（不折行的长行会向右顶出去，见字段说明）。
    wordWrap: input.wordWrap !== false,
    // 旧数据没有这个字段：默认单行标签，与历史行为一致。
    tabMaxRows:
      input.tabMaxRows === 2 ||
      input.tabMaxRows === 3 ||
      input.tabMaxRows === 4 ||
      input.tabMaxRows === 5
        ? input.tabMaxRows
        : 1,
    // 旧数据没有这个字段：多行溢出箭头默认只列被折叠的标签；单行仍列全部。
    tabOverflowMenu: input.tabOverflowMenu === 'all' ? 'all' : 'hidden',
    splitViewScope: input.splitViewScope === 'both' ? 'both' : 'focused',
    // 旧数据没有这个字段：默认展示字数；不合法的值回落到字数。
    statusMetric:
      input.statusMetric === 'lines' || input.statusMetric === 'bytes' ? input.statusMetric : 'chars',
    // 旧数据没有这个字段：默认关（见字段说明）。
    codeColor: input.codeColor === true,
    pinLayout: input.pinLayout === 'one' ? 'one' : 'two',
    agentFiles: Array.isArray(input.agentFiles)
      ? input.agentFiles.filter((p): p is string => typeof p === 'string' && p !== '')
      : [],
    treeRevision: 0,
  };
}

/** 读一次持久状态。 */
function load(): NotesState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return emptyState();
    return reviveState(JSON.parse(raw) as unknown);
  } catch {
    // 隐私模式 / 配额错误 / 坏 JSON：退化成内存态，面板照常可用。
    return emptyState();
  }
}

/**
 * 面板状态仓库：极简的外部 store + 订阅，配 React 的 useSyncExternalStore。
 */
export class NotesStore {
  private state: NotesState = load();

  private readonly listeners = new Set<() => void>();

  /** 写盘时的防抖句柄。 */
  private persistTimer: ReturnType<typeof setTimeout> | null = null;

  /** 读取当前快照（引用稳定，直到下次提交）。 */
  getSnapshot = (): NotesState => this.state;

  /** 订阅变更。 */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /**
   * 提交一份新状态并通知订阅者。
   *
   * @param immediate - true 表示结构性变更（开/关 tab、置顶、切根目录），
   *   立即落盘；false（默认）走防抖，供打字/滚动这类高频更新使用。
   *   结构性变更必须立即写：否则用户在 400ms 内刷新或切走，状态就丢了。
   */
  private commit(next: NotesState, immediate = false): void {
    this.state = next;
    for (const listener of this.listeners) listener();
    if (immediate) this.persistNow();
    else this.schedulePersist();
  }

  /** 立即写盘。 */
  private persistNow(): void {
    if (this.persistTimer !== null) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // 配额不足等写入失败不影响内存态。
    }
  }

  /**
   * 清掉持久化状态（卸载插件时用）。
   *
   * 目的是「不留痕迹」：DSH 的卸载只做 `pnpm remove` + 重载组合，
   * 不会碰浏览器存储。不清的话，tab / 置顶 / 文件夹历史会一直留在
   * localStorage 里，重装后突然「复活」一批可能已失效的旧路径。
   *
   * 只清存储、不动内存态：插件正在卸载，界面马上就要消失，
   * 这时候把内存清空反而可能触发一次无意义的重渲染报错。
   */
  clearPersistedState(): void {
    if (this.persistTimer !== null) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // 存储不可用就不用清：本来也没写进去。
    }
  }

  /** 防抖落盘：输入过程中不写 localStorage，停手 400ms 再写。 */
  private schedulePersist(): void {
    if (this.persistTimer !== null) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      this.persistNow();
    }, 400);
  }

  /**
   * 页面卸载前把未落盘的改动补写一次。
   *
   * 返回释放函数；面板卸载时应调用，避免监听器泄漏。
   */
  attachFlushOnUnload(): () => void {
    if (typeof window === 'undefined') return () => {};
    const flush = () => this.persistNow();
    window.addEventListener('beforeunload', flush);
    // 页面进后台（切标签页/移动端切走）也补写一次，比 beforeunload 更可靠。
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });
    return () => {
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
    };
  }

  // -------------------------------------------------------------------------
  // 根目录
  // -------------------------------------------------------------------------

  /**
   * 切换浏览根目录：清空 tab 之外的浏览状态，避免残留别的目录的树。
   *
   * 同时把这个目录推进历史（最近的在最前，去掉重复、去掉它自己），
   * 这样「换回去」不必再弹一次系统选择框。
   *
   * @param root - 新根目录。
   * @param options - `{ remember: false }` 表示这次切换不进历史。
   *   「打开技能时临时换根」就走这个：技能目录不是用户的工作区，
   *   把它塞进历史会污染下拉列表、也顶掉用户真正用过的目录。
   */
  setRoot(root: string, options: { remember?: boolean } = {}): void {
    if (this.state.root === root) return;
    const remember = options.remember !== false;
    const previous = this.state.root;
    if (typeof console !== 'undefined' && (globalThis as { __NOTES_DEBUG__?: boolean }).__NOTES_DEBUG__) {
      console.log('[notes][setRoot]', { from: previous, to: root, remember, recent: this.state.recentRoots });
    }
    const recentRoots = remember
      ? [previous, ...this.state.recentRoots].filter(
          (item): item is string => typeof item === 'string' && item !== '' && item !== root,
        )
      : this.state.recentRoots;
    // 去重（同一个目录可能出现在不同位置）。
    const unique = [...new Set(recentRoots)].slice(0, MAX_RECENT_ROOTS);
    this.commit({ ...this.state, root, recentRoots: unique, expanded: [], readingPositions: {} }, true);
  }

  /**
   * 从历史里删掉一个文件夹。
   *
   * 只删这条记录，不碰磁盘、也不影响当前根。
   *
   * @param path - 要忘记的目录。
   */
  forgetRoot(path: string): void {
    if (!this.state.recentRoots.includes(path)) return;
    this.commit(
      { ...this.state, recentRoots: this.state.recentRoots.filter((item) => item !== path) },
      true,
    );
  }

  /**
   * 切换文件树的可见范围。
   *
   * 立即落盘：这是用户的显式偏好，下次打开应当保持，不能因为 400ms 内刷新而丢。
   */
  setFileVisibility(mode: FileVisibility): void {
    if (this.state.fileVisibility === mode) return;
    this.commit({ ...this.state, fileVisibility: mode }, true);
  }

  /**
   * 记住 Markdown 的默认展示方式。
   *
   * 立即落盘：这是用户的显式偏好，下次打开 md 沿用，不能因为 400ms 内刷新而丢。
   */
  setMdViewMode(mode: MdViewMode): void {
    if (this.state.mdViewMode === mode) return;
    this.commit({ ...this.state, mdViewMode: mode }, true);
  }

  /**
   * 开关代码染色。
   *
   * 立即落盘：显式偏好，下次打开应当保持。
   */
  setCodeColor(on: boolean): void {
    if (this.state.codeColor === on) return;
    this.commit({ ...this.state, codeColor: on }, true);
  }

  /**
   * 展开 / 收起大纲栏。
   *
   * 立即落盘：这是显式偏好，下次打开应当保持。
   */
  setOutlineOpen(open: boolean): void {
    if (this.state.outlineOpen === open) return;
    this.commit({ ...this.state, outlineOpen: open }, true);
  }

  /**
   * 开关编辑框自动换行。
   *
   * 立即落盘：显式偏好，下次打开应当保持。只影响**显示**，回读文件不会
   * 多出任何换行符。
   */
  setWordWrap(on: boolean): void {
    if (this.state.wordWrap === on) return;
    this.commit({ ...this.state, wordWrap: on }, true);
  }

  /**
   * 设置标签栏最多显示的行数（1..5）。显式偏好，立即落盘。
   *
   * 超过上限的标签不会被丢弃，而是留在标签列表里、从溢出下拉进入。
   */
  setTabMaxRows(rows: TabMaxRows): void {
    if (this.state.tabMaxRows === rows) return;
    this.commit({ ...this.state, tabMaxRows: rows }, true);
  }

  /**
   * 切换底栏统计指标（字数 → 行数 → 字节数 → 字数）。
   *
   * 这是可记忆的显式偏好，立即落盘；刷新或切换标签后保留上次选择。
   */
  setStatusMetric(metric: StatusMetric): void {
    if (this.state.statusMetric === metric) return;
    this.commit({ ...this.state, statusMetric: metric }, true);
  }

  /**
   * 设置多行折叠时溢出菜单列隐藏标签还是全部标签；立即落盘。
   *
   * @param mode - `hidden` 仅折叠标签（默认）或 `all` 全部标签。
   */
  setTabOverflowMenu(mode: TabOverflowMenuMode): void {
    if (this.state.tabOverflowMenu === mode) return;
    this.commit({ ...this.state, tabOverflowMenu: mode }, true);
  }

  /**
   * 双栏时公共编辑/预览按钮作用范围：只改聚焦栏，或两栏同步。
   *
   * @param scope - `focused`（默认）或 `both`。
   */
  setSplitViewScope(scope: SplitViewScope): void {
    if (this.state.splitViewScope === scope) return;
    this.commit({ ...this.state, splitViewScope: scope }, true);
  }

  /**
   * 设置弹窗一次保存全部阅读界面偏好：只提交一次、只通知一次。
   *
   * @param next - 设置弹窗保存后的界面偏好。
   */
  setReadingPreferences(next: ReadingPreferences): void {
    const {
      wordWrap,
      mdViewMode,
      outlineOpen,
      tabMaxRows,
      tabOverflowMenu,
      splitViewScope,
      statusMetric,
    } = next;
    if (
      this.state.wordWrap === wordWrap &&
      this.state.mdViewMode === mdViewMode &&
      this.state.outlineOpen === outlineOpen &&
      this.state.tabMaxRows === tabMaxRows &&
      this.state.tabOverflowMenu === tabOverflowMenu &&
      this.state.splitViewScope === splitViewScope &&
      this.state.statusMetric === statusMetric
    ) {
      return;
    }
    this.commit(
      {
        ...this.state,
        wordWrap,
        mdViewMode,
        outlineOpen,
        tabMaxRows,
        tabOverflowMenu,
        splitViewScope,
        statusMetric,
      },
      true,
    );
  }

  /**
   * 切换置顶区排版：单栏（每项一行，看得全）或双栏（省纵向空间）。
   *
   * 立即落盘：显式偏好，下次打开应当保持。旧版本数据没有这个字段，
   * reviveState 会回落到默认值，不影响已有用户。
   */
  setPinLayout(layout: PinLayout): void {
    if (this.state.pinLayout === layout) return;
    this.commit({ ...this.state, pinLayout: layout }, true);
  }

  // -------------------------------------------------------------------------
  // agent 指令文件（用户自加的那些）
  // -------------------------------------------------------------------------

  /**
   * 添加一个 agent 指令文件路径。
   *
   * 只做本地登记 —— 文件是否存在由读的时候判断（不存在就显示「尚未创建」，
   * 允许用户直接写第一行）。已存在则不重复添加。
   *
   * @param path - 绝对路径。
   */
  addAgentFile(path: string): void {
    const trimmed = path.trim();
    if (trimmed === '') return;
    if (this.state.agentFiles.includes(trimmed)) return;
    this.commit({ ...this.state, agentFiles: [...this.state.agentFiles, trimmed] }, true);
  }

  /**
   * 从列表里移除一个 agent 指令文件。
   *
   * **只删这条记录，不删磁盘上的文件** —— 「我不想在这里看到它」和
   * 「我要删掉这个文件」是两件事，后者走文件树那边。
   *
   * @param path - 绝对路径。
   */
  removeAgentFile(path: string): void {
    if (!this.state.agentFiles.includes(path)) return;
    this.commit(
      { ...this.state, agentFiles: this.state.agentFiles.filter((item) => item !== path) },
      true,
    );
  }

  // -------------------------------------------------------------------------
  // tab
  // -------------------------------------------------------------------------

  /** 打开（或聚焦）一个文件 tab。 */
  openTab(tab: NoteTab): void {
    const existing = this.state.tabs.find((item) => item.id === tab.id);
    if (existing !== undefined) {
      this.activateTab(existing.id);
      return;
    }
    const placement = this.placementFor(tab.id, tab.kind);
    this.commit({ ...this.state, tabs: [...this.state.tabs, tab], ...placement }, true);
  }

  /**
   * 把一个标签放进当前阅读区：单栏就是当前标签；双栏时优先聚焦已有栏，
   * 否则使用聚焦栏；若聚焦栏非空而另一栏为空（刚开双栏），自动填到空栏。
   *
   * @param id - 要显示并聚焦的标签 id。
   * @returns 更新后的栏数、栏位、聚焦栏与 activeTabId。
   */
  private placementFor(id: string, knownKind?: NoteTab['kind']): {
    paneCount: 1 | 2;
    paneIds: [string | null, string | null];
    focusedPane: 0 | 1;
    activeTabId: string | null;
  } {
    const { paneCount, paneIds, focusedPane } = this.state;
    if (paneCount === 1) {
      return { paneCount: 1, paneIds: [id, null], focusedPane: 0, activeTabId: id };
    }
    const kind = knownKind ?? this.state.tabs.find((tab) => tab.id === id)?.kind;
    if (kind === 'skills' || kind === 'external') {
      // 技能目录页 / 不可读文件提示页没有左右阅读表面：退出双栏，用单栏完整展示。
      return { paneCount: 1, paneIds: [id, null], focusedPane: 0, activeTabId: id };
    }
    const existing = paneIds.indexOf(id);
    if (existing === 0 || existing === 1) {
      return { paneCount: 2, paneIds, focusedPane: existing, activeTabId: id };
    }
    const next: [string | null, string | null] = [paneIds[0], paneIds[1]];
    const other = focusedPane === 0 ? 1 : 0;
    if (next[focusedPane] !== null && next[other] === null) {
      next[other] = id;
      return { paneCount: 2, paneIds: next, focusedPane: other, activeTabId: id };
    }
    next[focusedPane] = id;
    return { paneCount: 2, paneIds: next, focusedPane, activeTabId: id };
  }

  /**
   * 进入左右双栏阅读：当前激活标签留在左栏，右栏空着等待选择；焦点仍在左栏。
   *
   * 随后点另一个未显示标签 / 从文件树打开文件会自动填入右栏（见 placementFor）。
   * 没有激活标签时不做任何事。
   */
  splitPane(): void {
    if (this.state.paneCount === 2) return;
    const current = this.state.activeTabId;
    if (current === null) return;
    this.commit(
      {
        ...this.state,
        paneCount: 2,
        paneIds: [current, null],
        focusedPane: 0,
        activeTabId: current,
      },
      true,
    );
  }

  /** 退出双栏：保留当前聚焦栏的标签（空则取另一栏）占满单栏；其余标签仍打开。 */
  closeSplit(): void {
    if (this.state.paneCount === 1) return;
    const keep = this.state.paneIds[this.state.focusedPane] ?? this.state.paneIds[1 - this.state.focusedPane];
    this.commit(
      { ...this.state, paneCount: 1, paneIds: [keep, null], focusedPane: 0, activeTabId: keep },
      true,
    );
  }

  /** 聚焦左栏或右栏；聚焦空栏时 activeTabId 为 null，公共工具条暂时不出现。 */
  focusPane(index: 0 | 1): void {
    if (this.state.paneCount !== 2 || this.state.focusedPane === index) return;
    this.commit(
      { ...this.state, focusedPane: index, activeTabId: this.state.paneIds[index] ?? null },
      true,
    );
  }

  /** 交换左右栏的文档与顺序；焦点跟随原文档移动到另一侧。 */
  swapPanes(): void {
    if (this.state.paneCount !== 2) return;
    const paneIds: [string | null, string | null] = [this.state.paneIds[1], this.state.paneIds[0]];
    const focusedPane: 0 | 1 = this.state.focusedPane === 0 ? 1 : 0;
    this.commit({ ...this.state, paneIds, focusedPane, activeTabId: paneIds[focusedPane] ?? null }, true);
  }

  /**
   * 把标签指定到左/右栏。
   *
   * 已显示在另一栏：两栏都有文档则互换；目标为空则移过去。
   * 原本隐藏：替换目标栏当前文档（原文档仍打开，退回隐藏标签）。
   */
  moveTabToPane(id: string, paneIndex: 0 | 1): void {
    if (this.state.paneCount !== 2 || !this.state.tabs.some((tab) => tab.id === id)) return;
    const next: [string | null, string | null] = [this.state.paneIds[0], this.state.paneIds[1]];
    const source = next.indexOf(id);
    if (source === paneIndex) {
      this.focusPane(paneIndex);
      return;
    }
    if (source === 0 || source === 1) {
      next[source] = next[paneIndex];
      next[paneIndex] = id;
    } else {
      next[paneIndex] = id;
    }
    this.commit({ ...this.state, paneIds: next, focusedPane: paneIndex, activeTabId: id }, true);
  }

  /**
   * 所有「已打开文件」所属的根目录（去重，不含当前根也不含空值）。
   *
   * 切文件夹不会关掉已有的 tab 与置顶，它们的文件因此可能落在别的根下。
   * 客户端读写这些文件时把这份清单一起报给宿主，宿主只把它们当作**额外的
   * 允许范围**，围栏本身仍然生效。
   *
   * @returns 根目录列表。
   */
  knownRoots(): string[] {
    const roots = new Set<string>();
    for (const tab of this.state.tabs) {
      if (tab.root !== undefined && tab.root !== '') roots.add(tab.root);
    }
    if (this.state.root !== null) roots.delete(this.state.root);
    return [...roots];
  }

  /**
   * 猜一个已置顶文件属于哪个根。
   *
   * 置顶只存路径（为了不破坏已有数据），切根之后要把它打开就得知道它自己
   * 的根。候选是所有「用过的文件夹」：当前根 + 历史根。取**最长的匹配**，
   * 因为嵌套目录下更深的那层才是它真正的归属。
   *
   * 找不到时退回当前根：那会得到一次 403，与改动前的行为一致，不会更坏。
   *
   * @param path - 文件绝对路径。
   * @returns 该文件应当使用的根。
   */
  rootForPinned(path: string): string {
    const candidates = [
      ...(this.state.root === null ? [] : [this.state.root]),
      ...this.state.recentRoots,
    ].filter((candidate) => candidate !== '');

    let best: string | null = null;
    for (const candidate of candidates) {
      const base = candidate.endsWith('/') || candidate.endsWith('\\') ? candidate : candidate + '/';
      if (path === candidate || path.startsWith(base)) {
        if (best === null || candidate.length > best.length) best = candidate;
      }
    }
    return best ?? this.state.root ?? '';
  }

  /** 关闭一个 tab：同时丢弃它的草稿与滚动记忆。 */
  closeTab(id: string): void {
    const index = this.state.tabs.findIndex((tab) => tab.id === id);
    if (index < 0) return;

    const tabs = this.state.tabs.filter((tab) => tab.id !== id);
    // 关掉当前 tab 时，落到它左边那个；没有左边就落到新的第一个。
    let activeTabId = this.state.activeTabId;
    if (activeTabId === id) {
      activeTabId = tabs[Math.max(0, index - 1)]?.id ?? null;
    }

    const drafts = { ...this.state.drafts };
    delete drafts[id];
    const readingPositions = { ...this.state.readingPositions };
    delete readingPositions[id];

    let paneCount = this.state.paneCount;
    let paneIds: [string | null, string | null] = [this.state.paneIds[0], this.state.paneIds[1]];
    let focusedPane = this.state.focusedPane;

    if (paneCount === 2 && (paneIds[0] === id || paneIds[1] === id)) {
      // 关闭双栏里显示的任一篇：另一篇（若还在）回到单栏占满；没有就取相邻剩余标签。
      const survivor =
        paneIds.find((paneId) => paneId !== null && paneId !== id) ??
        tabs[Math.max(0, index - 1)]?.id ??
        tabs[0]?.id ??
        null;
      activeTabId = survivor;
      paneCount = 1;
      paneIds = [survivor, null];
      focusedPane = 0;
    } else if (paneCount === 1) {
      paneIds = [activeTabId, null];
      focusedPane = 0;
    }

    this.commit(
      { ...this.state, tabs, activeTabId, paneCount, paneIds, focusedPane, drafts, readingPositions },
      true,
    );
  }

  /**
   * 关闭若干 tab（批量入口）。
   *
   * 单个关闭的语义（落到左边那个）在这里不适用：批量关闭是用户明确指定的
   * 集合，被保留下来的 tab 顺序不变。若当前 tab 被关掉，就落到保留集合里
   * 离它最近的一个 —— 优先右边（视觉上更贴近原来位置），没有再取左边。
   *
   * @param ids - 要关闭的 tab id 集合。
   * @param preferId - 保留集合中优先激活的 id（关闭其他时用，通常是右键的那个）。
   */
  private closeMany(ids: Set<string>, preferId?: string): void {
    if (ids.size === 0) return;

    const removed = this.state.tabs.filter((tab) => ids.has(tab.id));
    if (removed.length === 0) return;

    const tabs = this.state.tabs.filter((tab) => !ids.has(tab.id));

    let activeTabId = this.state.activeTabId;
    if (activeTabId !== null && ids.has(activeTabId)) {
      // 被关掉的当前 tab 在原数组里的位置，用于找最近的保留项。
      const at = this.state.tabs.findIndex((tab) => tab.id === activeTabId);
      const right = this.state.tabs.slice(at + 1).find((tab) => !ids.has(tab.id));
      const left = this.state.tabs.slice(0, at).reverse().find((tab) => !ids.has(tab.id));
      activeTabId = (right ?? left)?.id ?? null;
    }

    // 指定的保留项优先激活（它一定还在 tabs 里）。
    if (preferId !== undefined && tabs.some((tab) => tab.id === preferId)) {
      activeTabId = preferId;
    }

    const drafts = { ...this.state.drafts };
    const readingPositions = { ...this.state.readingPositions };
    for (const tab of removed) {
      delete drafts[tab.id];
      delete readingPositions[tab.id];
    }

    let paneCount = this.state.paneCount;
    let paneIds: [string | null, string | null] = [this.state.paneIds[0], this.state.paneIds[1]];
    let focusedPane = this.state.focusedPane;
    const displayedRemoved =
      paneCount === 2 && paneIds.some((paneId) => paneId !== null && ids.has(paneId));

    if (paneCount === 2 && displayedRemoved) {
      const survivor =
        paneIds.find((paneId) => paneId !== null && !ids.has(paneId)) ?? null;
      if (survivor !== null) {
        activeTabId = survivor;
      } else if (activeTabId === null || ids.has(activeTabId)) {
        if (activeTabId === null || !tabs.some((tab) => tab.id === activeTabId)) {
          activeTabId = tabs[0]?.id ?? null;
        }
      }
      paneCount = 1;
      paneIds = [activeTabId, null];
      focusedPane = 0;
    } else if (paneCount === 1) {
      paneIds = [activeTabId, null];
      focusedPane = 0;
    }

    this.commit(
      { ...this.state, tabs, activeTabId, paneCount, paneIds, focusedPane, drafts, readingPositions },
      true,
    );
  }

  /**
   * 按关闭方式算出要关掉的 tab id 集合。
   *
   * 单一来源：三个批量关闭方法与界面预检（`tabsToClose`）共用这套规则 ——
   * 预检和实际关闭的集合一旦漂移，就会出现「提示说没有未保存内容、关下去却丢了
   * 草稿」这种最难查的 bug。
   */
  private idsForClose(kind: CloseKind, id?: string): Set<string> {
    const tabs = this.state.tabs;
    if (kind === 'all') return new Set(tabs.map((tab) => tab.id));
    if (id === undefined) return new Set();
    if (kind === 'others') {
      return new Set(tabs.filter((tab) => tab.id !== id).map((tab) => tab.id));
    }
    if (kind === 'right') {
      const at = tabs.findIndex((tab) => tab.id === id);
      return at < 0 ? new Set() : new Set(tabs.slice(at + 1).map((tab) => tab.id));
    }
    // one：只关自己；不在列表里就当没这回事。
    return tabs.some((tab) => tab.id === id) ? new Set([id]) : new Set();
  }

  /**
   * 预检：按关闭方式列出将被关闭的 tab。
   *
   * 界面用它先判断有没有未保存草稿；用户确认之后**仍调用原来的关闭方法**，
   * 这样「关完落到哪个 tab」的语义只有 `closeTab` / `closeMany` 一处实现。
   */
  tabsToClose(kind: CloseKind, id?: string): NoteTab[] {
    const ids = this.idsForClose(kind, id);
    return this.state.tabs.filter((tab) => ids.has(tab.id));
  }

  /** 关闭除 id 之外的全部 tab，并把 id 置为当前。 */
  closeOthers(id: string): void {
    if (!this.state.tabs.some((tab) => tab.id === id)) return;
    this.closeMany(this.idsForClose('others', id), id);
  }

  /** 关闭 id 右侧的全部 tab。 */
  closeToRight(id: string): void {
    this.closeMany(this.idsForClose('right', id));
  }

  /** 关闭全部 tab。 */
  closeAll(): void {
    this.closeMany(this.idsForClose('all'));
  }

  /** 聚焦一个 tab。 */
  activateTab(id: string): void {
    if (this.state.activeTabId === id) return;
    if (!this.state.tabs.some((tab) => tab.id === id)) return;
    this.commit({ ...this.state, ...this.placementFor(id) }, true);
  }

  /** 把草稿写回 tab 的正式内容（保存成功后调用）。 */
  clearDraft(id: string): void {
    if (!(id in this.state.drafts)) return;
    const drafts = { ...this.state.drafts };
    delete drafts[id];
    this.commit({ ...this.state, drafts });
  }

  /** 记录某个 tab 的未保存草稿。 */
  setDraft(id: string, content: string): void {
    if (this.state.drafts[id] === content) return;
    this.commit({ ...this.state, drafts: { ...this.state.drafts, [id]: content } });
  }

  /**
   * 记住某个 tab 的阅读位置（只更新传入的表面，另一个表面原样保留）。
   *
   * 滚动是高频事件，所以这里**不通知订阅者**：只静默改内存状态并排一次落盘。
   * 否则每滚一像素都会触发 NotesPanel 重渲染，长文档下纯属浪费 ——
   * 而滚动位置本身不影响任何已渲染的内容。
   *
   * @param id - 标签 id。
   * @param patch - 要更新的编辑/预览位置。
   */
  setReadingPosition(id: string, patch: ReadingPosition): void {
    const previous = this.state.readingPositions[id] ?? {};
    const next: ReadingPosition = { ...previous, ...patch };
    const unchanged =
      previous.editorTop === next.editorTop &&
      previous.preview?.block === next.preview?.block &&
      previous.preview?.ratio === next.preview?.ratio &&
      previous.preview?.top === next.preview?.top;
    if (unchanged) return;
    this.state = { ...this.state, readingPositions: { ...this.state.readingPositions, [id]: next } };
    this.schedulePersist();
  }

  /** 新建后拿到真实路径：把草稿 tab 转正。 */
  adoptTab(id: string, path: string, name: string): void {
    const tabs = this.state.tabs.map((tab) => (tab.id === id ? { ...tab, id: path, path, name } : tab));
    const drafts = { ...this.state.drafts };
    const draft = drafts[id];
    delete drafts[id];
    const readingPositions = { ...this.state.readingPositions };
    const position = readingPositions[id];
    delete readingPositions[id];

    const paneIds: [string | null, string | null] = [
      this.state.paneIds[0] === id ? path : this.state.paneIds[0],
      this.state.paneIds[1] === id ? path : this.state.paneIds[1],
    ];
    const next: NotesState = { ...this.state, tabs, paneIds, drafts, readingPositions };
    if (draft !== undefined) drafts[path] = draft;
    if (position !== undefined) readingPositions[path] = position;
    if (this.state.activeTabId === id) next.activeTabId = path;
    this.commit(next, true);
  }

  // -------------------------------------------------------------------------
  // 置顶
  // -------------------------------------------------------------------------

  /**
   * 切换置顶。
   * @param path - 文件绝对路径。
   * @returns 操作结果：是否成功、以及是否因为超上限被拒。
   */
  togglePin(path: string): { ok: boolean; reason?: 'limit' } {
    const pinned = this.state.pinned;
    const index = pinned.indexOf(path);

    if (index >= 0) {
      this.commit({ ...this.state, pinned: pinned.filter((item) => item !== path) }, true);
      return { ok: true };
    }
    if (pinned.length >= MAX_PINNED) {
      return { ok: false, reason: 'limit' };
    }
    this.commit({ ...this.state, pinned: [...pinned, path] }, true);
    return { ok: true };
  }

  /** 取消置顶（拖动排序等场景用）。 */
  unpin(path: string): void {
    if (!this.state.pinned.includes(path)) return;
    this.commit({ ...this.state, pinned: this.state.pinned.filter((item) => item !== path) }, true);
  }

  /**
   * 拖动排序：把一个置顶项插到指定「缝隙」位置。
   *
   * 用缝隙下标而不是「插到某项前面」做锚点：锚点若是标签，插入后标签移位
   * 会让锚点漂移，指针不动列表也会来回重排（闪烁）。缝隙是位置锚点，
   * 预览重排后依然指向同一个地方，视觉稳定。
   *
   * @param path - 被拖动的置顶项路径。
   * @param slot - 插入缝隙下标（按「摘除被拖项后」的数组计）；超出按末尾处理。
   * @returns 是否真的发生了顺序变化（原地放置返回 false）。
   */
  reorderPinned(path: string, slot: number): boolean {
    const pinned = this.state.pinned;
    if (!pinned.includes(path)) return false;

    // 先摘下来再算插入点，slot 按「摘除后」的数组计算才正确。
    const rest = pinned.filter((item) => item !== path);
    const index = Math.max(0, Math.min(slot, rest.length));
    const next = [...rest.slice(0, index), path, ...rest.slice(index)];
    if (next.every((item, i) => item === pinned[i])) return false;

    this.commit({ ...this.state, pinned: next }, true);
    return true;
  }

  /**
   * 把某个 tab 移到另一个位置（拖动排序）。
   *
   * 与 `reorderPinned` 同一套约定：用「摘除被拖项后」的目标下标做锚点，
   * 先摘下来再插入，避免边拖边重排时下标漂移。
   *
   * @param id - 被拖动的 tab id。
   * @param slot - 摘除后数组里的插入位置；超出按末尾处理。
   * @returns 顺序是否真的变了（回原位返回 false）。
   */
  moveTab(id: string, slot: number): boolean {
    const tabs = this.state.tabs;
    const index = tabs.findIndex((tab) => tab.id === id);
    if (index < 0) return false;
    const rest = tabs.filter((tab) => tab.id !== id);
    const at = Math.max(0, Math.min(slot, rest.length));
    const next = [...rest.slice(0, at), tabs[index]!, ...rest.slice(at)];
    if (next.every((tab, i) => tab.id === tabs[i]?.id)) return false;
    this.commit({ ...this.state, tabs: next }, true);
    return true;
  }

  // -------------------------------------------------------------------------
  // 目录展开
  // -------------------------------------------------------------------------

  /** 切换一个目录的展开状态。 */
  toggleExpanded(path: string): void {
    const expanded = this.state.expanded;
    const next = expanded.includes(path)
      ? expanded.filter((item) => item !== path)
      : [...expanded, path];
    this.commit({ ...this.state, expanded: next }, true);
  }

  /**
   * 全部收起：清空展开集合。
   *
   * 不必遍历目录树 —— 树的展开状态就是一串路径，清空即全部收拢。
   */
  collapseAll(): void {
    if (this.state.expanded.length === 0) return;
    this.commit({ ...this.state, expanded: [] }, true);
  }

  /**
   * 整体替换展开集合（「全部展开」与「定位到当前文件」用）。
   *
   * 去重后与原集合完全一致就不写入，避免无意义的重渲染与落盘。
   *
   * @param paths - 需要处于展开状态的目录路径。
   */
  setExpanded(paths: readonly string[]): void {
    const next = [...new Set(paths)];
    const same =
      next.length === this.state.expanded.length &&
      next.every((item, index) => this.state.expanded[index] === item);
    if (same) return;
    this.commit({ ...this.state, expanded: next }, true);
  }

  /**
   * 文件被移动或重命名后，把引用旧路径的地方全部改到新路径。
   *
   * 涉及四处：已打开的 tab（id/path）、置顶列表、滚动记忆、未保存草稿。
   * 不改的话，那个 tab 再保存就会写回一个不存在的位置，置顶项也会变成死链。
   *
   * **目录改名要连带改子树**：目录改了名，里面每个文件的绝对路径都变了。
   * 所以这里按「路径前缀」匹配，而不是全等匹配 —— 移动一个目录时，
   * 目录里已打开的文件同样要跟着改。
   *
   * @param from - 移动前的绝对路径。
   * @param to - 移动后的绝对路径。
   */
  remapPath(from: string, to: string): void {
    /**
     * 把一个路径映射到新路径。
     *
     * 命中条件：路径正好等于 `from`，或以 `from + 分隔符` 开头（目录子树）。
     */
    const remap = (path: string): string => {
      if (path === from) return to;
      const prefix = from.endsWith('/') || from.endsWith('\\') ? from : from + '/';
      const winPrefix = from.endsWith('/') || from.endsWith('\\') ? from : from + '\\';
      if (path.startsWith(prefix)) return to + path.slice(from.length);
      if (path.startsWith(winPrefix)) return to + path.slice(from.length);
      return path;
    };

    const tabs = this.state.tabs.map((tab) => {
      const newId = remap(tab.id);
      const newPath = tab.path === null ? null : remap(tab.path);
      if (newId === tab.id && newPath === tab.path) return tab;
      const name = basenameOfPath(newPath ?? newId);
      return {
        ...tab,
        id: newId,
        path: newPath,
        // 文件名跟着路径走：目录改名时，里面的文件名不变，但顶层那条要改。
        name,
        // 改了扩展名就要换编辑方式：`a.md` 改成 `a.txt` 之后不该再走
        // 左编右渲。只在 md/txt 之间换 —— external（阅读器打不开的文件）
        // 不由扩展名决定，保持原样。
        kind: tab.kind === 'md' || tab.kind === 'txt' ? kindForName(name) : tab.kind,
      };
    });
    const pinned = this.state.pinned.map((p) => remap(p));

    /**
     * 把记忆数据（滚动位置、草稿）里的键整体搬家。
     *
     * 键是 tab id（就是路径），所以键与值都要按同一套规则改。
     */
    const remapRecord = (record: Record<string, string>): Record<string, string> => {
      const next: Record<string, string> = {};
      for (const [key, value] of Object.entries(record)) {
        next[remap(key)] = value;
      }
      return next;
    };

    const readingPositions: Record<string, ReadingPosition> = {};
    for (const [key, value] of Object.entries(this.state.readingPositions)) {
      readingPositions[remap(key)] = value;
    }
    const drafts = remapRecord(this.state.drafts);

    // 展开的目录路径也要跟着改：目录改名后不更新的话，那棵子树在树上会
    // 「合起来」（展开状态指向了一个已不存在的路径）。
    const expanded = this.state.expanded.map((item) => remap(item));

    const activeTabId = this.state.activeTabId === null ? null : remap(this.state.activeTabId);
    const paneIds: [string | null, string | null] = [
      this.state.paneIds[0] === null ? null : remap(this.state.paneIds[0]),
      this.state.paneIds[1] === null ? null : remap(this.state.paneIds[1]),
    ];

    this.commit(
      { ...this.state, tabs, pinned, readingPositions, drafts, expanded, activeTabId, paneIds },
      true,
    );
  }

  // -------------------------------------------------------------------------
  // 文件树刷新
  // -------------------------------------------------------------------------

  /**
   * 请求文件树重新列目录。
   *
   * 在「新建 / 删除文件」这类会改变目录内容之后调用。递增令牌而不是重建树，
   * 这样已展开的层级与滚动位置都能保留，只是内容重新拉一次。
   */
  refreshTree(): void {
    // 纯运行期信号：不落盘，所以走静默更新 + 通知订阅者。
    this.state = { ...this.state, treeRevision: this.state.treeRevision + 1 };
    for (const listener of this.listeners) listener();
  }
}

/**
 * 按文件名判断该用哪种编辑方式。
 *
 * `.md` / `.markdown` 走左编右渲，其余走单栏纯文本。
 *
 * @param name - 文件名。
 * @returns `'md'` 或 `'txt'`。
 */
function kindForName(name: string): 'md' | 'txt' {
  const lower = name.toLowerCase();
  return lower.endsWith('.md') || lower.endsWith('.markdown') ? 'md' : 'txt';
}

/**
 * 取路径的文件名部分（同时识别 `/` 与 `\`）。
 *
 * 浏览器里没有 node:path，只能自己切；而 Windows 上 host 返回的是反斜杠路径，
 * 只认 `/` 会让整个路径被当成文件名。
 *
 * @param path - 绝对或相对路径。
 * @returns 最后一个分隔符之后的部分；没有分隔符时原样返回。
 */
function basenameOfPath(path: string): string {
  const i = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return i < 0 ? path : path.slice(i + 1);
}
