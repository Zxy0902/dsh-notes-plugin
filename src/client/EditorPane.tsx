/**
 * 单个 tab 的编辑 / 预览区。
 *
 * 包括：读取文件、草稿状态、Markdown 分栏编辑、只读预览、保存（⌘S）、
 * 显示方式切换（编辑 / 分栏 / 预览）、滚动同步、大纲栏。
 *
 * 为什么单独成文件：它是面板里最大的一块（约 330 行），而且与「技能浏览」
 * 完全无关 —— 技能那边只关心「左侧显示哪棵树、右侧显示哪份正文」。混在
 * `NotesPanel` 里时，改技能最容易碰到编辑器。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { SegmentedChoice } from './SegmentedChoice';
import type { MarkdownLabels } from './hostUi';
import { MarkdownView, ensureMermaidBefore } from './MarkdownView';
import {
  capturePreviewAnchor,
  previewAnchorTarget,
  previewScrollForAnchor,
} from './readingPosition';
import { CodeColorView } from './CodeColorView';
import { defaultViewMode, isCodeFile, languageOf } from './codeColor';
import type { NotesApi } from './api';
import { indent, outdent } from './indent';
import { isSkillFile, messageOf } from './paths';
import type { NoteTab, NotesStore } from './store';
import { useScrollSync } from './useScrollSync';
import { useOutline, OutlinePane } from './OutlinePane';
import { IconSearch } from './icons';
import { useFind } from './useFind';
import { useUndo } from './undo';
import {
  countTextChars,
  countTextLines,
  countUtf8Bytes,
  nextStatusMetric,
  type StatusMetric,
} from './textStats';
import type { JSX } from 'react';

/** MarkdownText 要求的本地化标签（稳定引用，避免打断解析缓存）。 */
const MARKDOWN_LABELS: MarkdownLabels = {
  code: { copyLabel: '复制', copiedLabel: '已复制' },
  footnotes: '脚注',
};

/** 底栏三项统计的显示名称（也用于按钮的可访问名称）。 */
const STATUS_METRIC_LABELS: Record<StatusMetric, string> = {
  chars: '字数',
  lines: '行数',
  bytes: '字节数',
};

/**
 * Markdown 的显示方式。
 * - `split`：左编辑 + 右预览
 * - `edit`：只编辑
 * - `preview`：只阅读（不渲染编辑框，纯看文档时最干净）
 */
export type ViewMode = 'split' | 'edit' | 'preview';

/**
 * 这个 tab 是不是 Markdown（要左编右渲、有大纲、有显示方式切换）。
 *
 * `global` 是 agent 指令文件，内容就是 Markdown，所以按 md 对待 ——
 * 少一种分支，也让它免费获得预览与大纲。
 *
 * @param tab - 要判断的 tab。
 * @returns 是 Markdown 则为 true。
 */
function isMarkdownTab(tab: NoteTab): boolean {
  return tab.kind === 'md' || tab.kind === 'global';
}

/** 显示方式的可选项（供 SegmentedChoice 使用）。 */
const VIEW_MODE_OPTIONS = [
  { value: 'edit' as const, label: '编辑' },
  { value: 'split' as const, label: '分栏' },
  { value: 'preview' as const, label: '预览' },
];

/** 编辑区属性。 */
export interface EditorPaneProps {
  tab: NoteTab;
  root: string;
  api: NotesApi;
  store: NotesStore;
  onNotice: (message: string) => void;
  /**
   * 有值时在文档头最左侧显示「← 标签」。
   *
   * 用于「从技能列表打开的文件」：它的打开效果与普通笔记完全一样，
   * 不给一个明确去处的话，用户会以为回不去了。
   */
  backLabel?: string | undefined;
  /** 点「←」时的动作。 */
  onBack?: (() => void) | undefined;
  /** 双栏时由 NotesPanel 受控的显示方式；单栏不传，沿用组件内部状态。 */
  viewModeOverride?: ViewMode;
  /** 受控模式下的切换请求（由父层决定只改本栏还是两栏同步）。 */
  onViewModeRequest?: (next: ViewMode) => void;
  /** 是否渲染公共文档头、大纲、查找条与底栏；双栏非聚焦栏只渲染正文。 */
  showChrome?: boolean;
  /** 双栏槽位（0 左 / 1 右），供网格定位与聚焦高亮样式使用。 */
  paneSlot?: 0 | 1;
  /** 此栏当前是否聚焦。 */
  paneFocused?: boolean;
  /** 鼠标按下此栏时请求聚焦（公共按钮与底栏随之作用于它）。 */
  onFocusPane?: (pane: 0 | 1) => void;
}

/** 单个 tab 的编辑/预览区。 */
export function EditorPane(props: EditorPaneProps): JSX.Element {
  const { tab, root, api, store } = props;

  const [loaded, setLoaded] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const draft = store.getSnapshot().drafts[tab.id];
  const dirty = draft !== undefined;
  const text = draft ?? loaded ?? '';

  /**
   * 撤销 / 重做（⌘Z / ⌘⇧Z）。
   *
   * 为什么自己记历史而不靠浏览器：textarea 是受控组件，程序化写一次 value
   * （切标签页回来恢复草稿、撤销后写回）就会清空浏览器撤销栈 —— 症状正是
   * 「按 ⌘Z 没反应」。原理与合并规则见 undo.ts 的头注释。
   */
  const undo = useUndo();

  /**
   * 挂载时以当前文本为基线；之后 text 的变化若**不是**历史自己记下的
   * （历史内部会同步自己的 lastText），就说明文本被外部整个换掉了 ——
   * 载入文件、恢复草稿、外部重载 —— 旧历史对不上新文本，必须作废重来，
   * 否则 ⌘Z 会把别人写的内容「撤」回旧版本。
   */
  useEffect(() => {
    undo.reset(text);
    // 只在挂载时定基线；后续变化由下面那个 effect 处理。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (undo.isComposing()) return; // 组字中间态不重置（compositionEnd 会补记）
    if (text !== undo.text) undo.reset(text);
  }, [text, undo]);

  /**
   * 底栏统计：字数（不计空白）、逻辑行数、UTF-8 原始字节数。
   *
   * 三项都随当前编辑文本（含未保存改动）计算；字节数是保存后实际写入磁盘的
   * 编码长度，不用磁盘上尚未更新的旧文件大小冒充。
   */
  const stats = useMemo(
    () => ({ chars: countTextChars(text), lines: countTextLines(text), bytes: countUtf8Bytes(text) }),
    [text],
  );
  /** 当前显示的统计项；偏好存在 store，与设置弹窗共用一份。 */
  const statusMetric = store.getSnapshot().statusMetric;

  // 打开 tab 时读文件（已有草稿则跳过，避免覆盖未保存内容）。
  useEffect(() => {
    if (tab.path === null) {
      setLoaded('');
      return undefined;
    }
    if (store.getSnapshot().drafts[tab.id] !== undefined) {
      setLoaded(null);
      return undefined;
    }

    let alive = true;
    setLoading(true);
    // 技能文件走专用只读接口：它不需要根目录，因此在技能 tab 里，
    // 用户当前的笔记文件夹与历史完全不受影响。
    //
    // 全局 agent 指令文件也走专用通道（白名单围栏）：它同样不在笔记目录里。
    //
    // 普通文件用 **tab 自己的根**，不是当前根：切过文件夹之后，旧 tab 的文件
    // 落在别的根下。同时把「其他已打开文件的根」一并报给宿主，让它知道这些
    // 也是允许范围（否则宿主会按单个根围栏拒绝）。
    const request =
      tab.kind === 'global'
        ? api.readAgentFile(tab.path)
        : isSkillFile(tab.path)
          ? api.readSkillFile(tab.path)
          : api.read(tab.root ?? root, tab.path, store.knownRoots());
    request
      .then((file) => {
        if (!alive) return;
        setLoaded(file.content);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!alive) return;
        setError(messageOf(cause));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });



    return () => {
      alive = false;
    };
  }, [api, root, tab.id, tab.path, tab.kind, store]);

  /**
   * 记录编辑栏滚动位置，用于「记忆功能」。
   * 用 ref 包一层，避免每次渲染换函数身份导致同步钩子反复重建。
   */
  const rememberEditorScroll = useCallback(
    (top: number) => {
      store.setReadingPosition(tab.id, { editorTop: Math.max(0, top) });
    },
    [store, tab.id],
  );

  /** 同步滚动开关；关闭后两侧各自独立滚动。 */
  const [syncScroll, setSyncScroll] = useState(true);

  /**
   * 这份内容能不能染色。
   *
   * 只有「整份文件都是代码」的类型才可以（`.sql`、`.java`…）；Markdown 的
   * 代码块由 MarkdownText 自己处理，不归这条路。
   */
  const colorable = isCodeFile(tab.path);
  /** 染色语言 id（`sql`、`java`…）。 */
  const colorLanguage = languageOf(tab.path);
  /**
   * 当前是否正在染色。
   *
   * 两个条件同时成立：用户开了这个偏好，且这份文件是可染色的类型。
   * 后者很重要 —— 偏好是全局的，但 `.md`/`.txt` 不该被它影响。
   */
  const [codeColor, setCodeColor] = useState(() => store.getSnapshot().codeColor && colorable);
  /**
   * 编辑框是否自动换行。全局偏好，见 store 的 wordWrap。
   *
   * 直接从 store 快照读、不在组件里另存一份：底栏按钮与设置弹窗都会改它，
   * 两份状态会不同步。
   */
  const wordWrap = store.getSnapshot().wordWrap;

  /* ---------------- 染色叠加层 ----------------
   *
   * 染色**不是**只读预览，而是盖在编辑框之上的一层「着色显示」：
   *   · 下面一层：CodeColorView 画出带颜色的文字；
   *   · 上面一层：textarea 的文字设为全透明，只留光标与选区。
   * 两层共用同一套字号/行高/内边距/制表符宽度，所以彩色文字和光标位置严丝合缝，
   * 打字、选中、滚动、保存照常可用 —— 染色再也不会把文件变成只能看的图片。
   *
   * 为什么不让 textarea 自己上色：textarea 只能显示纯文本，这是浏览器的限制。
   */
  const paintRef = useRef<HTMLDivElement | null>(null);
  /**
   * 滚动同步用**位移**而不是 scrollTop。
   *
   * 两层的内容高度不可能分毫不差（编辑框有 border/内边距差异，着色层有行号列），
   * 用 scrollTop 同步时，可滚动范围短的那一侧滚到底就停住，颜色会比光标落后
   * 几十像素。平移没有「可滚动范围」这个概念，滚多少就移多少，永远严格相等。
   */
  /**
   * 输入法组字（打中文）期间临时撤掉着色层。
   *
   * 组字时文字是透明的，候选字看不见就成了瞎打；所以组字期间把 textarea 的
   * 文字显示出来、并隐藏下面的着色层，组字结束再切回去。
   */
  const [composing, setComposing] = useState(false);



  /**
   * Markdown 的显示方式。txt 没有渲染概念，永远是 edit，不受此状态影响。
   * - split：左编辑 + 右预览
   * - edit：只显示编辑框
   * - preview：只显示渲染结果，不渲染编辑框 —— 纯阅读时最省空间也最干净
   *
   * 初值取**用户记住的默认值**（`store.state.mdViewMode`），而不是写死的 split：
   * 习惯只读的人每次打开 md 都要手动切一下，很烦。
   * 这个初值**不使用** useState 的惰性初始化之外的任何同步逻辑 —— 用户在本
   * 面板里切换时走 `chooseView`，那里会同时更新偏好；而「打开另一个文件」时
   * EditorPane 会重新挂载（key 是 tab.id），因此自然读到最新的偏好。
   */
  const [internalViewMode, setInternalViewMode] = useState<ViewMode>(() =>
    // 统一由 codeColor.ts 判定：染色时只能 preview，md 沿用偏好，其余编辑。
    defaultViewMode(tab.kind, tab.path, store.getSnapshot().mdViewMode),
  );
  /** 双栏由父层统一管理两栏模式；单栏继续用内部 state。 */
  const viewMode = props.viewModeOverride ?? internalViewMode;
  /** 非聚焦栏不渲染公共栏；默认（单栏）始终渲染。 */
  const chromeVisible = props.showChrome !== false;
  /** 双栏槽位由 NotesPanel 显式传入；单栏不传。 */
  const splitPane = props.paneSlot !== undefined;
  /**
   * 非聚焦栏的文档头 / 底栏虽然看不见，仍要占据双栏网格的首尾两行。
   * 尤其当聚焦栏为空时，有文档的一侧会失去 chromeVisible：若此时直接卸载两栏，
   * 网格行高会塌陷，另一侧正文在左右切换焦点时上下跳动。
   */
  const renderChrome = chromeVisible || splitPane;

  /**
   * 切换显示方式，并把它记成默认。
   *
   * 只在**手动切换**时记录：那是用户明确表达的偏好。打开文件时按偏好初始化
   * 不算，否则「split 被初始化成 split」也会写一次盘。
   */
  const chooseView = useCallback(
    (next: ViewMode) => {
      if (props.onViewModeRequest !== undefined) {
        props.onViewModeRequest(next);
        return;
      }
      setInternalViewMode(next);
      /*
       * agent 指令文件**不写入** md 的默认偏好。
       *
       * 这个偏好是「打开笔记时默认用哪种方式」；用户为一份 AGENTS.md 临时切到
       * 预览，不该连带改掉他以后打开所有笔记的习惯。两者是不同意图，
       * 混在一起会让人莫名其妙地发现「我的笔记怎么变预览了」。
       */
      if (tab.kind !== 'global') store.setMdViewMode(next);
    },
    [props, store, tab.kind],
  );

  /** 只有分栏时才需要同步滚动。 */
  const sync = useScrollSync(isMarkdownTab(tab) && viewMode === 'split' && syncScroll, rememberEditorScroll);
  const previewRef = sync.previewRef;
  /** 正文已经可用（首次读取完成，或本来就有草稿）才恢复位置。 */
  const contentReady = error === null && !loading && (loaded !== null || draft !== undefined);
  /** 预览位置恢复的代次：用户主动滚动或切换后旧的一次异步恢复作废。 */
  const restorePreviewSeq = useRef(0);
  /**
   * 叠加编辑框滚动时：① 平移着色层；② 交给同步钩子记录位置、并在
   * Markdown 分栏时把右侧渲染结果一起对齐。
   */
  const onPaintScroll = useCallback(
    (event: { currentTarget: HTMLTextAreaElement }) => {
      const paint = paintRef.current;
      if (paint !== null) {
        const { scrollLeft, scrollTop } = event.currentTarget;
        paint.style.transform = `translate3d(${-scrollLeft}px, ${-scrollTop}px, 0)`;
      }
      // 位置记忆与分栏同步都在这里（enabled=false 时内部自动跳过同步）。
      sync.onEditorScroll();
    },
    [sync],
  );
  const draftRef = sync.editorRef;

  /**
   * 这一份内容此刻“有没有源码栏可看”。
   *
   * Markdown 切到「预览」时完全没有编辑框，也就没有可染色的东西；
   * 代码文件与 txt 永远有源码栏。
   */
  const sourceVisible = !isMarkdownTab(tab) || viewMode !== 'preview';
  /**
   * 是否走「编辑框 + 底下着色层」这条叠加渲染路径。
   *
   * 只有代码文档会走到这里：Markdown 不在染色白名单里，`colorable` 为 false，
   * 它的 `codeColor` 状态恒为 false（见 codeColor.ts 的 COLORABLE_LANGUAGES）。
   */
  const paintCode = codeColor;
  /** 是否显示编辑框（染色时由叠加层接管，见上）。 */
  const showEditor = !paintCode && sourceVisible;
  /** 是否显示渲染结果（Markdown 预览）。 */
  const showPreview = isMarkdownTab(tab) && viewMode !== 'edit';
  /** 双栏时每个 Markdown 栏只能单视图（编辑或预览），不允许内部再分栏成四块。 */
  const viewOptions =
    props.paneSlot === undefined
      ? VIEW_MODE_OPTIONS
      : VIEW_MODE_OPTIONS.filter((option) => option.value !== 'split');
  /**
   * 编辑框此刻是否自动换行。
   *
   * 三个条件缺一不可：
   *   · 用户开着这个偏好（全局，默认开）；
   *   · 当前**不是**染色视图 —— 着色层左边有行号列，折行后一条逻辑行会占好
   *     几个视觉行，行号就和正文对不上了，颜色会串到别的行上。这是染色特有
   *     的限制，退出染色立刻恢复折行；
   *   · 编辑框真的显示着（Markdown 的「预览」模式没有编辑框，折行无从谈起）。
   */
  const wrapOn = wordWrap && !paintCode && showEditor;

  /**
   * 量出垂直滚动条的宽度，交给 CSS 补偿折行模式下的右边距。
   *
   * 为什么需要：折行后文字宽度 = clientWidth − 左右内边距，而 clientWidth 里
   * 已经被垂直滚动条吃掉一条（悬浮式滚动条不占位，传统滚动条占 15px 左右）。
   * 不补的话左边留 30px、右边只剩 15px，每一段折行文字都整体偏右。
   *
   * 只能用 JS 量：CSS 没有「滚动条宽度」这个值，各平台还不一样。
   * 悬浮滚动条环境量到 0，样式上等于什么都没改。
   */
  useEffect(() => {
    const node = draftRef.current;
    if (node === null) return undefined;
    const measure = (): void => {
      // 编辑框 border 为 0，所以外框与内容盒的差就是滚动条宽度。
      const bar = Math.max(0, node.offsetWidth - node.clientWidth);
      const next = `${String(bar)}px`;
      // 值没变就别写：ResizeObserver 回调里改样式容易触发循环告警。
      if (node.style.getPropertyValue('--dsh-notes-scrollbar') === next) return;
      node.style.setProperty('--dsh-notes-scrollbar', next);
    };
    measure();
    // 内容从「不满一屏」长到「超过一屏」时滚动条才出现：外框尺寸不变，只有
    // 内容盒变窄 —— ResizeObserver 盯的正是内容盒，能捕捉到这次变化。
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [draftRef, wrapOn, paintCode]);

  // 文档内查找。刻意不注册全局快捷键（会与快捷键类插件抢键），入口在文档头。
  // 放在这里是因为要读 showPreview：分栏时编辑框与预览区都要处理。
  const find = useFind({
    text,
    editorRef: sync.editorRef,
    previewRef: sync.previewRef,
    sourceVisible,
    previewVisible: showPreview,
    wrapped: wrapOn,
  });


  /** 命中层容器：跟着编辑框滚动整体平移。 */
  const findLayerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const editor = draftRef.current;
    if (editor === null) return undefined;
    const move = (): void => {
      const layer = findLayerRef.current;
      if (layer === null) return;
      layer.style.transform = `translate3d(${String(-editor.scrollLeft)}px, ${String(-editor.scrollTop)}px, 0)`;
    };
    move();
    editor.addEventListener('scroll', move);
    return () => editor.removeEventListener('scroll', move);
  }, [find.hits.length, showEditor, paintCode, wrapOn]);
  /** 只有代码文档才显示染色开关。 */
  const canToggleColor = colorable;

  // ---- 大纲 ----
  /**
   * 是否提取大纲。
   *
   * **只跟「有没有预览」有关，不跟大纲开没开有关** —— 这点很关键：
   * 若把「已收起」也算进禁用条件，items 会变空，dochead 上的按钮就会因为
   * 「没有标题」而消失，用户再也打不开它。
   */
  const outlineAvailable = isMarkdownTab(tab) && showPreview;
  const outline = useOutline(sync.previewRef, text, outlineAvailable);
  /** 有没有正文标题可列。 */
  const hasOutline = outlineAvailable && outline.items.length > 0;
  /**
   * 最终是否渲染大纲栏。
   *
   * **故意不按窗口宽度做门槛。** 早先的版本会在窗口不够宽时把按钮一起隐藏，
   * 结果是：用户根本看不到这个功能存在，以为没做。开关不该有「看不见」的状态 ——
   * 挤不挤让用户自己判断，他随时可以收起。宽度只由 CSS 兜底（见
   * `.dsh-notes__outline` 的 flex 收缩规则）。
   */
  /** 大纲只属于聚焦栏的公共工具区；双栏非聚焦栏不渲染大纲列，避免挤占正文。 */
  const showOutline = chromeVisible && hasOutline && store.getSnapshot().outlineOpen;

  /**
   * 把记住的滚动位置套到当前编辑框上，并让下面的着色层跟着对齐。
   *
   * 【为什么需要单独抽出来】切换「染色」会换掉整个编辑框元素（普通 textarea
   * 与叠加层里的透明 textarea 不是同一个节点），新节点滚动位置是 0 ——
   * 于是在一份长文件中间点一下染色，画面直接跳回文件顶部。
   */
  const applyScroll = useCallback((top: number) => {
    const node = draftRef.current;
    if (node === null || top === 0) return;
    node.scrollTop = top;
    const paint = paintRef.current;
    if (paint !== null) {
      paint.style.transform = `translate3d(${-node.scrollLeft}px, ${-node.scrollTop}px, 0)`;
    }
  }, []);

  /**
   * 恢复编辑框的阅读位置。
   *
   * 不能在挂载瞬间就设 scrollTop：首次读文件时 textarea 先以空文本出现，
   * 没有滚动范围，写进去的值会被浏览器钳回 0。必须等内容读取完成再恢复；
   * 切换显示方式或开关代码染色会换掉编辑框元素，也要把位置补回去。
   */
  useEffect(() => {
    if (!contentReady || !sourceVisible) return;
    applyScroll(store.getSnapshot().readingPositions[tab.id]?.editorTop ?? 0);
  }, [applyScroll, contentReady, paintCode, sourceVisible, store, tab.id]);

  /**
   * 恢复预览区的阅读位置。
   *
   * 先用语义锚点（第几个内容块 + 块内比例）立即定位一次；目标上方若有尚未
   * 渲染的 Mermaid 图，再等它们撑开真实高度后按最新布局重算一次。用户如果
   * 在这期间用滚轮/触摸/按住滚动条自己滚了，就放弃后续的异步重算。
   */
  useEffect(() => {
    if (!contentReady || !showPreview) return undefined;
    const container = previewRef.current;
    if (container === null) return undefined;
    const anchor = store.getSnapshot().readingPositions[tab.id]?.preview;
    if (anchor === undefined || (anchor.top === 0 && anchor.block === 0 && anchor.ratio === 0)) {
      return undefined;
    }

    const seq = (restorePreviewSeq.current += 1);
    let cancelled = false;
    const cancel = (): void => {
      if (cancelled) return;
      cancelled = true;
      if (restorePreviewSeq.current === seq) restorePreviewSeq.current += 1;
    };
    // 只取消真实的用户滚动；程序化设置 scrollTop 产生的 scroll 事件不算。
    container.addEventListener('wheel', cancel, { passive: true });
    container.addEventListener('touchstart', cancel, { passive: true });
    container.addEventListener('pointerdown', cancel, { passive: true });

    const apply = (): void => {
      if (cancelled || restorePreviewSeq.current !== seq) return;
      const top = previewScrollForAnchor(container, anchor);
      if (top !== null) container.scrollTop = top;
    };
    apply();
    const target = previewAnchorTarget(container, anchor);
    if (target !== null) {
      void ensureMermaidBefore(target).then(() => {
        if (cancelled || restorePreviewSeq.current !== seq) return;
        requestAnimationFrame(() => {
          if (!cancelled && restorePreviewSeq.current === seq) apply();
        });
      });
    }

    return () => {
      cancelled = true;
      if (restorePreviewSeq.current === seq) restorePreviewSeq.current += 1;
      container.removeEventListener('wheel', cancel);
      container.removeEventListener('touchstart', cancel);
      container.removeEventListener('pointerdown', cancel);
    };
  }, [contentReady, previewRef, showPreview, store, tab.id]);

  /**
   * 预览区滚动：保持原有的分栏同步，同时记录语义锚点。
   *
   * 此前预览滚动没有写进记忆（旧代码只在编辑框滚动时记一个数字），
   * 纯预览阅读切走再回来必然回到顶部。现在两个表面各记各的，互不覆盖。
   */
  const onPreviewScroll = useCallback(() => {
    sync.onPreviewScroll();
    const container = previewRef.current;
    if (container === null) return;
    const anchor = capturePreviewAnchor(container);
    if (anchor !== undefined) store.setReadingPosition(tab.id, { preview: anchor });
  }, [previewRef, store, sync, tab.id]);

  /**
   * 保存：把草稿写回磁盘。
   *
   * 【顺序很重要】编辑器显示的是 `draft ?? loaded`，`loaded` 是**打开文件时**读到的
   * 那份内容。清掉草稿后 `draft` 变 undefined，显示就会退回 `loaded` —— 也就是
   * 保存前的旧内容，表现为「点保存后界面回滚，切换文件再回来才正常」。
   * 所以必须先把 `loaded` 推进到刚写入的新内容，再清草稿，两步之间没有空档。
   */
  const save = useCallback(async () => {
    if (tab.path === null || !dirty || saving) return;
    setSaving(true);
    try {
      const content = store.getSnapshot().drafts[tab.id] ?? '';
      if (tab.kind === 'global') {
        // agent 指令文件走专用通道（宿主按「绝对路径 + 文本扩展名」围栏），
        // 不走笔记那套「根目录之内」的规则 —— 它本来就不在笔记目录里。
        await api.writeAgentFile(tab.path, content);
      } else {
        if (isSkillFile(tab.path)) {
          props.onNotice('技能文件是只读的，不能保存修改');
          return;
        }
        // 与读同一套规则：用 tab 自己的根，并把其他已打开文件的根一并报上去。
        await api.write(tab.root ?? root, tab.path, content, store.knownRoots());
      }
      // 先更新基线，再清草稿：否则中间那一帧会显示旧内容。
      setLoaded(content);
      store.clearDraft(tab.id);
      props.onNotice('已保存');
    } catch (cause) {
      props.onNotice(`保存失败：${messageOf(cause)}`);
    } finally {
      setSaving(false);
    }
  }, [api, root, tab.id, tab.path, tab.kind, dirty, saving, store, props]);

  // Cmd/Ctrl+S 保存。
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save]);

  const onChange = useCallback(
    (value: string) => {
      // 与磁盘内容一致就清掉草稿，圆点自然消失。
      if (loaded !== null && value === loaded) {
        store.clearDraft(tab.id);
        return;
      }
      store.setDraft(tab.id, value);
    },
    [loaded, store, tab.id],
  );

  /**
   * 编辑框统一的文本入口：先记历史，再走草稿。
   *
   * 打字、粘贴、回格都从 textarea 的 onChange 进来；Tab 缩进与撤销/重做是
   * 程序化改文本，各自单独调 record（见 onEditorKeyDown 与 applyUndo）。
   */
  const onEditText = useCallback(
    (event: { target: HTMLTextAreaElement }) => {
      const node = event.target;
      undo.record(node.value, node);
      onChange(node.value);
    },
    [onChange, undo],
  );

  /**
   * Tab 键：缩进 / 反缩进，而不是把焦点挪走。
   *
   * textarea 里的 Tab 默认是「跳到下一个可聚焦元素」，在面板里表现为按一下
   * Tab 编辑光标就丢了、DSH 整个界面被抢走焦点。对写 Markdown 的人而言，
   * Tab 应该是缩进（列表嵌套、代码块）。
   *
   * 焦点仍然留在编辑框里 —— 这正是用户要的「在阅读器里面进行 tab 缩进」。
   *
   * 逃生口：⌘/Ctrl + Tab 保留浏览器默认的「移动焦点」。偶尔需要跳出编辑框
   * 去点别处时用它；纯 Tab 则永远是缩进。
   */
  const [pendingSelection, setPendingSelection] = useState<{ start: number; end: number } | null>(null);

  /**
   * 撤销 / 重做的应用：历史吐出「新文本 + 落点」，文本走 onChange 进草稿，
   * 落点复用 Tab 缩进的 pendingSelection 机制 —— 等 React 把新值写进 DOM
   * 之后再设光标，否则会被旧值覆盖。
   */
  const applyUndo = useCallback(() => {
    const result = undo.undo();
    if (result === null) return;
    onChange(result.text);
    setPendingSelection(result.selection);
  }, [onChange, undo]);

  const applyRedo = useCallback(() => {
    const result = undo.redo();
    if (result === null) return;
    onChange(result.text);
    setPendingSelection(result.selection);
  }, [onChange, undo]);

  const onEditorKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
      const node = event.currentTarget;
      // 先喂光标：此刻 DOM 还没变，拿到的是**编辑前**的光标位置 ——
      // 撤销步的回退落点靠它。selectionchange 监听是兜底，这里最可靠。
      undo.noteSelection(node);

      // 撤销 / 重做。必须 preventDefault：不拦的话浏览器先跑原生撤销，
      // 把受控组件的 value 与历史记录搅在一起。组字进行中不接管 —— 此时
      // ⌘Z 该交给输入法自己处理，插进来会把候选字状态搅乱。
      const mod = event.metaKey || event.ctrlKey;
      if (mod && (event.key === 'z' || event.key === 'Z') && !undo.isComposing()) {
        event.preventDefault();
        if (event.shiftKey) applyRedo();
        else applyUndo();
        return;
      }
      if (mod && (event.key === 'y' || event.key === 'Y') && !undo.isComposing()) {
        event.preventDefault();
        applyRedo();
        return;
      }

      if (event.key !== 'Tab') return;
      // ⌘/Ctrl + Tab：交回默认行为（移动焦点），当作跳出编辑框的出口。
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      // 阻止默认行为：不然后台会先跑一遍「移动焦点」，光标就跑了。
      event.preventDefault();

      const result = event.shiftKey
        ? outdent(text, node.selectionStart, node.selectionEnd)
        : indent(text, node.selectionStart, node.selectionEnd);

      if (result.text === text) return;
      // 缩进也是一次编辑，一样进历史 —— 否则历史内部文本对不上，下一条
      // 记录会把它当成「一段巨大的差异」。
      undo.record(result.text, { start: result.start, end: result.end });
      onChange(result.text);
      // 选区要等 React 把新值写回 DOM 之后再设，否则会被旧值覆盖。
      setPendingSelection({ start: result.start, end: result.end });
    },
    [text, onChange, undo, applyUndo, applyRedo],
  );

  // 新文本落进 textarea 之后，把选区挪到新位置。
  useEffect(() => {
    if (pendingSelection === null) return;
    const node = draftRef.current;
    if (node === null) return;
    node.setSelectionRange(pendingSelection.start, pendingSelection.end);
    setPendingSelection(null);
    /**
     * 光标不在可视区时把它带回来 —— 撤销一大段后常见（那段文本可能早已
     * 被滚出视野）。折行模式下「行号 × 行高」不成立，不硬算，留给浏览器；
     * 不折行时用与查找跳转同一套公式。
     */
    if (wrapOn) return;
    const style = getComputedStyle(node);
    const lineHeight = Number.parseFloat(style.lineHeight) || 21.875;
    const padTop = Number.parseFloat(style.paddingTop) || 0;
    const top =
      padTop + (text.slice(0, pendingSelection.start).split('\n').length - 1) * lineHeight;
    if (top < node.scrollTop) {
      node.scrollTop = Math.max(0, top - lineHeight);
    } else if (top > node.scrollTop + node.clientHeight - lineHeight * 2) {
      node.scrollTop = top - node.clientHeight / 3;
    }
  }, [pendingSelection, text, wrapOn]);

  /**
   * 查找命中层：全部匹配浅色、当前那处深色 —— 与 Markdown 预览区的口径一致。
   *
   * textarea 内部不是 DOM，没法给文字上色，只能在它上面叠色块。色块用**文档
   * 坐标**（行号 × 行高、canvas 量出的文字宽度），滚动偏移不逐块重算，而是把
   * 整层平移 —— 同染色层的做法，几十上百处也不会随着滚动变卡。
   */
  const findLayer =
    find.hits.length === 0 ? null : (
      <div className="dsh-notes__finds" aria-hidden="true">
        <div ref={findLayerRef} className="dsh-notes__findlayer">
          {find.hits.map((hit, position) => (
            <div
              key={`${String(hit.top)}:${String(hit.left)}:${String(position)}`}
              /* 按 hit.match 判「当前那处」而不是按下标：折行时一处匹配可能
                 拆成跨行的好几块，此时色块下标与匹配下标不再一致。 */
              className={`dsh-notes__findhit${hit.match === find.active ? ' dsh-notes__findhit--active' : ''}`}
              style={{
                top: `${String(hit.top)}px`,
                left: `${String(hit.left)}px`,
                width: `${String(hit.width)}px`,
                height: `${String(hit.height)}px`,
              }}
            />
          ))}
        </div>
      </div>
    );


  return (
    // 包一层定位容器：查找条要相对「文档头正下方」绝对定位，
    // 而上层 .dsh-notes__right 的顶部还有 38px 的标签栏，直接相对它算容易算错。
    <div
      className={`dsh-notes__editorwrap${props.paneSlot === undefined ? '' : ` dsh-notes__editorwrap--pane-${String(props.paneSlot)}`}${props.paneFocused === true ? ' dsh-notes__editorwrap--focused' : ''}`}
      onMouseDownCapture={
        props.paneSlot === undefined || props.onFocusPane === undefined
          ? undefined
          : () => props.onFocusPane?.(props.paneSlot as 0 | 1)
      }
    >
      {renderChrome && (
      <div className={`dsh-notes__dochead${chromeVisible ? '' : ' dsh-notes__chrome--inactive'}`}>
        {/* 从技能列表打开的文件：最左边给一个明确的返回入口。 */}
        {props.backLabel !== undefined && props.onBack !== undefined && (
          <button
            type="button"
            className="dsh-notes__back"
            title={`回到${props.backLabel}`}
            onClick={props.onBack}
          >
            ← {props.backLabel}
          </button>
        )}
        {/* 查找入口：放左侧、只用放大镜图标 —— 这是通用符号，不必占一行文字。
            点下去就地展开成查找栏，鼠标不用上下跑。 */}
        <button
          type="button"
          className="dsh-notes__iconbtn"
          onClick={find.toggle}
          aria-expanded={find.open}
          title="在本文档中查找"
        >
          <IconSearch />
        </button>
        <span className="dsh-notes__docpath" title={tab.path ?? tab.name}>
          {tab.path ?? tab.name}
        </span>
        <span style={{ flex: '0 0 auto' }}>{dirty ? '未保存' : '已保存'}</span>

        {/* 顺序有意为之：变化宽度的按钮排在左边，显示方式选择器固定在最右侧。
            同步滚动只在「分栏」出现、保存只在「预览」或未保存时出现，两者宽度
            还不一样；若把选择器放在它们左侧，切模式时选择器就会被推来推去 ——
            而它本质上是同一组选项，位置必须稳定。
            .dsh-notes__docpath 是 flex:1，会把后面这一串一起顶到最右，
            所以选择器贴在右端不会因左侧按钮增删而移动。 */}

        {/* 同步滚动开关：只在分栏时有意义 */}
        {isMarkdownTab(tab) && viewMode === 'split' && (
          <button
            type="button"
            className="dsh-notes__btn"
            onClick={() => setSyncScroll((on) => !on)}
            title={syncScroll ? '关闭同步滚动' : '开启同步滚动'}
            aria-pressed={syncScroll}
          >
            {syncScroll ? '同步滚动' : '不同步'}
          </button>
        )}

        {/* 预览模式下不显示常规保存按钮，避免工具栏噪声；
            但若切到预览时仍有未保存改动，保留一个保存入口，防止改动无处可存。
            【判据用 sourceVisible，不能用 showEditor】染色时编辑框由叠加层接管，
            showEditor 为 false，用它会误判成“没有编辑框”，保存按钮就常驻工具栏了 ——
            保存该由「有没有未保存改动」决定，与染色开关无关。 */}
        {(!sourceVisible || dirty) && (
          <button
            type="button"
            className={`dsh-notes__btn${dirty ? ' dsh-notes__btn--primary' : ''}`}
            disabled={!dirty || saving}
            onClick={() => void save()}
            title="⌘S / Ctrl+S"
          >
            {saving ? '保存中…' : '保存'}
          </button>
        )}

        {/* 大纲开关：只要有正文标题就出现。
            放在显示方式选择器左边 —— 那个选择器位置必须稳定，不能被挤动。 */}
        {hasOutline && (
          <button
            type="button"
            className={`dsh-notes__btn dsh-notes__btn--outline${showOutline ? ' dsh-notes__btn--on' : ''}`}
            onClick={() => store.setOutlineOpen(!store.getSnapshot().outlineOpen)}
            title={showOutline ? '收起大纲' : '展开大纲'}
            aria-pressed={showOutline}
          >
            大纲
          </button>
        )}

        {/* 代码染色开关：只在这个文件是可染色的代码类型时出现（.sql/.java/...）。
            放在显示方式选择器左边 —— 那个选择器位置必须稳定，不能被挤动。
            染色是叠在编辑框上的一层着色，开了照样能编辑。 */}
        {canToggleColor && (
          <button
            type="button"
            className={`dsh-notes__btn dsh-notes__btn--outline${codeColor ? ' dsh-notes__btn--on' : ''}`}
            onClick={() => {
              const next = !codeColor;
              setCodeColor(next);
              // 记成偏好，下次打开别的代码文件也直接用。
              store.setCodeColor(next);
            }}
            title={codeColor ? '关闭代码染色（回到纯文本）' : '按语法给代码染色'}
            aria-pressed={codeColor}
          >
            染色
          </button>
        )}

        {/* 显示方式：仅 markdown 需要（txt 没有渲染概念）。固定在最右端。 */}
        {isMarkdownTab(tab) && (
          <SegmentedChoice
            id={`notes-view-${tab.id}`}
            value={viewMode}
            options={viewOptions}
            // 走 chooseView 而不是裸 setViewMode：切换的同时记住为默认，
            // 下次打开任何 md 都从这一种开始。
            onChange={chooseView}
            label="显示方式"
            className="dsh-notes__segmented"
          />
        )}
      </div>
      )}

      {/* 两个栏是否并存：源码栏（普通编辑框 或 染色叠加层）＋ 渲染栏。
          染色时 showEditor 为 false，但源码栏其实还在，不能据此判成单栏。 */}
      <div className={`dsh-notes__body${sourceVisible && showPreview ? '' : ' dsh-notes__body--single'}`}>
        {error !== null ? (
          <div className="dsh-notes__pane dsh-notes__pane--state">
            <div className="dsh-notes__empty">
              <h3>打不开这个文件</h3>
              <p>{error}</p>
            </div>
          </div>
        ) : loading ? (
          <div className="dsh-notes__pane dsh-notes__pane--state">
            <div className="dsh-notes__empty">
              <p>载入中…</p>
            </div>
          </div>
        ) : (
        <>
        {/* 染色叠加：下面着色层 + 上面透明文字的编辑框。
            两层共用同一套排版，所以颜色和光标位置完全重合。 */}
        {paintCode && (
          <div className="dsh-notes__pane">
            <div className={`dsh-notes__codewrap${composing ? ' dsh-notes__codewrap--composing' : ''}`}>
              {/* 着色层：纯展示，不接收鼠标事件（否则会挡住编辑框的点击和选区）。 */}
              <div className="dsh-notes__codepaint" aria-hidden="true">
                <div ref={paintRef} className="dsh-notes__preview dsh-notes__preview--paint">
                  {/* 这里**不能**用 MarkdownText —— 它会把 `#`、`|`、`*`
                      当 Markdown 语法解析，代码会被改得面目全非。 */}
                  <CodeColorView text={text} language={colorLanguage} />
                </div>
              </div>
              <textarea
                ref={draftRef}
                className="dsh-notes__editor dsh-notes__editor--paint"
                value={text}
                spellCheck={false}
                /* 染色视图**永远不折行**，与上面的偏好无关：下面的着色层左边
                   有一列行号（住在左边距里），折行后一条逻辑行会占好几个视觉
                   行，行号就与正文错位、颜色串到别的行上。要折行就先关掉染色。 */
                wrap="off"
                placeholder=""
                onChange={onEditText}
                onKeyDown={onEditorKeyDown}
                onScroll={onPaintScroll}
                onCompositionStart={() => {
                  setComposing(true);
                  undo.compositionStart();
                }}
                onCompositionEnd={(event) => {
                  setComposing(false);
                  // 组字整个过程只算一步：结束时把最终文本一次记进历史。
                  undo.compositionEnd(event.target as HTMLTextAreaElement);
                }}
              />
              {findLayer}
            </div>
          </div>
        )}

        {/* 编辑栏：txt 恒有；md 在「预览」模式下完全不渲染，省掉整块编辑区 */}
        {showEditor && (
          <div className="dsh-notes__pane">
            <textarea
              ref={draftRef}
              className={`dsh-notes__editor${wrapOn ? ' dsh-notes__editor--wrap' : ''}`}
              value={text}
              spellCheck={false}
              /* 折行用 `wrap="soft"`：只改显示，**不会**往文件里写换行符
                 （`hard` 才会，那会把一个段落存成一堆短行，绝不能用）。
                 断行规则见 styles.ts 的 `.dsh-notes__editor--wrap`。

                 这里折行的话，「行号 × 行高」就不再等于视觉位置：一条超长行会
                 折成好几个视觉行。所以查找命中的位置也跟着换算法 —— 折行时
                 改用镜像层 + Range 让浏览器自己量（useFind 的
                 measureWrappedHits），不会因为折行而偏位。 */
              wrap={wrapOn ? 'soft' : 'off'}
              placeholder={isMarkdownTab(tab) ? '开始写 Markdown…' : '开始写点什么…'}
              onChange={onEditText}
              onKeyDown={onEditorKeyDown}
              onScroll={sync.onEditorScroll}
              /* 组字（打中文）事件：历史要在这里跳过中间态。普通编辑框此前
                 没挂组字事件（只有染色叠加层需要它切透明度），现在两边都挂。 */
              onCompositionStart={() => {
                setComposing(true);
                undo.compositionStart();
              }}
              onCompositionEnd={(event) => {
                setComposing(false);
                undo.compositionEnd(event.target as HTMLTextAreaElement);
              }}
            />
            {findLayer}
          </div>
        )}

        {/* 预览栏：Markdown 渲染。分栏时与编辑栏按比例同步滚动。 */}
        {showPreview && (
          <div className="dsh-notes__pane">
            <div ref={sync.previewRef} className="dsh-notes__preview" onScroll={onPreviewScroll}>
              <MarkdownView text={text} labels={MARKDOWN_LABELS} variant="body" />
            </div>
          </div>
        )}

        {/* 大纲栏：常驻在内容区最右。它不参与滚动同步 —— 自己是一列导航，
            滚动的是里面的列表，与正文位置无关。 */}
        {showOutline && (
          <OutlinePane
            items={outline.items}
            activeIndex={outline.activeIndex}
            onJump={outline.jumpTo}
          />
        )}
        </>
        )}
      </div>

      {/* 查找条：浮在阅读区右上角，不参与布局（父级 .dsh-notes__right 是定位基准）。
          键盘只在输入框内响应，关闭后不监听任何按键。 */}
      {chromeVisible && find.open && (
        <div className="dsh-notes__findbar" role="search">
          <input
            ref={find.inputRef}
            className="dsh-notes__findinput"
            value={find.query}
            placeholder="查找…"
            aria-label="在本文档中查找"
            onChange={(event) => find.setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                if (event.shiftKey) find.prev();
                else find.next();
              } else if (event.key === 'Escape') {
                event.preventDefault();
                find.close();
              }
            }}
          />
          <span className="dsh-notes__findcount">
            {find.query === '' ? '' : find.total === 0 ? '无结果' : `${String(find.current)} / ${String(find.total)}`}
          </span>
          <button type="button" className="dsh-notes__findbtn" onClick={find.prev} title="上一处（Shift+Enter）">
            ↑
          </button>
          <button type="button" className="dsh-notes__findbtn" onClick={find.next} title="下一处（Enter）">
            ↓
          </button>
          <button type="button" className="dsh-notes__findbtn" onClick={find.close} title="关闭（Esc）">
            ✕
          </button>
        </div>
      )}

      {/* 底部状态栏：文档统计与换行快捷开关。
          采用与文档头相同的官方小按钮规格：28px 高、12/18 字号；统计按钮做成
          轻量的可点文字按钮，点击循环切换 字数 → 行数 → 字节数。 */}
      {renderChrome && (
      <div className={`dsh-notes__statusbar${chromeVisible ? '' : ' dsh-notes__chrome--inactive'}`}>
        <button
          type="button"
          className="dsh-notes__btn dsh-notes__statuswrap"
          disabled={paintCode || !showEditor}
          aria-pressed={wordWrap}
          title={
            paintCode
              ? '代码染色时不支持自动换行（行号会与正文错位），先关掉染色'
              : !showEditor
                ? '纯阅读模式没有编辑框，换行无从谈起'
                : wrapOn
                  ? '自动换行：已开启（只影响显示，不会往文件里写换行符），点击改为不换行'
                  : '自动换行：已关闭，长行靠横向滚动查看，点击开启'
          }
          onClick={() => {
            const next = !store.getSnapshot().wordWrap;
            store.setWordWrap(next);
            /*
             * 折行状态一变，同一个 scrollTop 对应的内容位置就变了（折行后
             * 内容更矮/更高），画面会莫名其妙飘走。等布局生效后把光标重新
             * 滚进视野 —— 用户眼睛刚才停在光标附近，这样才「还在原地」。
             * 放 rAF 里是因为此刻新布局还没算完。
             */
            requestAnimationFrame(() => {
              const node = draftRef.current;
              if (node === null) return;
              node.setSelectionRange(node.selectionStart, node.selectionEnd);
            });
          }}
        >
          换行
        </button>
        <button
          type="button"
          className="dsh-notes__statusstat"
          data-metric={statusMetric}
          aria-label={`文档统计：${STATUS_METRIC_LABELS[statusMetric]}，点击切换为${STATUS_METRIC_LABELS[nextStatusMetric(statusMetric)]}`}
          title={
            `字数 ${stats.chars.toLocaleString()}（不计空白）\n` +
            `行数 ${stats.lines.toLocaleString()}（逻辑行，不受自动换行影响）\n` +
            `字节数 ${stats.bytes.toLocaleString()}（UTF-8 原始字节，含空白与换行）\n` +
            `点击切换为：${STATUS_METRIC_LABELS[nextStatusMetric(statusMetric)]}`
          }
          onClick={() => store.setStatusMetric(nextStatusMetric(statusMetric))}
        >
          {statusMetric === 'chars'
            ? `${stats.chars.toLocaleString()} 字`
            : statusMetric === 'lines'
              ? `${stats.lines.toLocaleString()} 行`
              : `${stats.bytes.toLocaleString()} 字节`}
        </button>
      </div>
      )}
    </div>
  );
}
