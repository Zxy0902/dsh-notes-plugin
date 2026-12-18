/**
 * 浏览器式 tab 栏：切换 / 关闭 / 右键菜单 / 溢出下拉 / 新建。
 *
 * 单独成文件的原因：它有一整套自己的交互状态（右键菜单坐标、溢出判断、
 * 标签拖动重排），与外层面板的文件状态无关。
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { NoteTab, TabMaxRows, TabOverflowMenuMode } from './store';
import { computeTabGrid, TAB_MAX_WIDTH } from './tabGrid';
import {
  FileGlyph,
  IconChevronDown,
  IconClose,
  IconCompareSplit,
  IconFolder,
  IconPlus,
  IconSettings,
  IconSwapPanes,
} from './icons';
import { ContextMenu, type MenuItem } from './Dialogs';
import type { JSX } from 'react';

// ---------------------------------------------------------------------------
// tab 栏
// ---------------------------------------------------------------------------

/** tab 栏属性。 */
export interface TabStripProps {
  tabs: NoteTab[];
  activeId: string | null;
  drafts: Record<string, string>;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
  /** 关闭除该 tab 之外的全部。 */
  onCloseOthers: (id: string) => void;
  /** 关闭该 tab 右侧的全部。 */
  onCloseToRight: (id: string) => void;
  /** 关闭全部。 */
  onCloseAll: () => void;
  onCreate: () => void;
  /** 窄容器下左侧文件夹栏已收起，这里补一个切换文件夹的入口。 */
  showFolderToggle: boolean;
  /** 点切换文件夹。 */
  onToggleFolder: () => void;
  /** 当前根目录（按钮 title 用）。 */
  root: string;
  /** 标签栏最多显示的行数（1..5）；1 行保持原来的单行横向滚动。 */
  maxRows: TabMaxRows;
  /** 多行折叠时的溢出下拉内容：仅隐藏标签或全部标签；单行固定列出全部。 */
  overflowMenuMode: TabOverflowMenuMode;
  /** 打开阅读器的统一设置弹窗。 */
  onOpenSettings: () => void;
  /** 当前是否处于左右双栏阅读。 */
  splitOpen: boolean;
  /** 左 / 右栏当前显示的标签 id（单栏时右为 null）；右键菜单据此给「移到另一栏」。 */
  paneIds: readonly [string | null, string | null];
  /** 进入或退出双栏阅读。 */
  onToggleSplit: () => void;
  /** 交换左右两栏的文档。 */
  onSwapPanes: () => void;
  /** 把标签指定到左/右栏（双栏时的右键菜单入口，拖放到栏位也复用同一规则）。 */
  onMoveToPane: (id: string, paneIndex: 0 | 1) => void;
  /** 拖动后把某个 tab 放到新位置（坑位按「摘除后」的数组计）。 */
  onMove: (id: string, slot: number) => void;
}

/** 多行拖动时记录每个标签在拖动开始前的位置，作为不随预览重排漂移的固定格子。 */
interface DragRect {
  id: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** 标签页右键菜单项。 */
function buildTabMenu(id: string, props: TabStripProps): MenuItem[] {
  const at = props.tabs.findIndex((tab) => tab.id === id);
  const items: MenuItem[] = [
    { label: '关闭', onPick: () => props.onClose(id) },
    { label: '关闭其他', onPick: () => props.onCloseOthers(id) },
  ];
  // 已经是最后一个就不给「关闭右侧」，避免出现点了没反应的菜单项。
  if (at >= 0 && at < props.tabs.length - 1) {
    items.push({ label: '关闭右侧标签页', onPick: () => props.onCloseToRight(id) });
  }
  if (props.splitOpen) {
    if (props.paneIds[0] === id) {
      items.push({ label: '移到右栏', onPick: () => props.onMoveToPane(id, 1) });
    } else if (props.paneIds[1] === id) {
      items.push({ label: '移到左栏', onPick: () => props.onMoveToPane(id, 0) });
    } else {
      items.push({ label: '在左栏打开', onPick: () => props.onMoveToPane(id, 0) });
      items.push({ label: '在右栏打开', onPick: () => props.onMoveToPane(id, 1) });
    }
  }
  items.push({ separator: true });
  items.push({ label: '关闭全部', danger: true, onPick: () => props.onCloseAll() });
  return items;
}

/** 浏览器式 tab 栏。 */
export function TabStrip(props: TabStripProps): JSX.Element {
  /** 右键菜单：屏幕坐标 + 目标 tab。 */
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  /** 溢出下拉是否展开。 */
  const [listOpen, setListOpen] = useState(false);
  /** 单行模式是否有标签被横向裁掉（含向右溢出，以及已滚出左边界的情况）。 */
  const [overflowing, setOverflowing] = useState(false);
  /** 多行网格的可用宽度；由 ResizeObserver 实测，初值 0 等 useLayoutEffect 首测。 */
  const [gridWidth, setGridWidth] = useState(0);

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const tabsRef = useRef<HTMLDivElement | null>(null);

  const multiRow = props.maxRows > 1;
  const activeIndex = props.tabs.findIndex((tab) => tab.id === props.activeId);
  /**
   * 多行只渲染固定容量窗口内的标签，其余全部折叠到溢出菜单。
   * 不依赖容器内部滚动——2 行就是最多两行高度，不出现第三行，也没有隐藏的滚动状态。
   */
  const grid =
    multiRow
      ? computeTabGrid({
          availableWidth: gridWidth,
          tabCount: props.tabs.length,
          maxRows: props.maxRows,
          activeIndex,
        })
      : null;
  const visibleTabs =
    grid === null ? props.tabs : props.tabs.slice(grid.start, grid.start + grid.visibleCount);
  const visibleStart = grid === null ? 0 : grid.start;
  const showOverflow = grid === null ? overflowing : grid.overflow;
  /**
   * 多行固定容量下，被折叠的标签就是完整列表里不在可见窗口中的那些。
   * 溢出箭头默认只列它们（对齐 JetBrains 的 Show Hidden Tabs）；
   * 设置改为 `all` 时才列全部标签（类似 Firefox 的 List all tabs）。
   */
  const visibleIdSet = new Set(visibleTabs.map((tab) => tab.id));
  const hiddenTabs = multiRow ? props.tabs.filter((tab) => !visibleIdSet.has(tab.id)) : [];
  /** 单行靠横向滚动看全、没有折叠，所以下拉总是列出全部标签。 */
  const listsAllTabs = !multiRow || props.overflowMenuMode === 'all';
  const menuTabs = listsAllTabs ? props.tabs : hiddenTabs;
  const menuTitle = listsAllTabs
    ? `全部标签（${String(props.tabs.length)}）`
    : `隐藏的标签（${String(hiddenTabs.length)}）`;
  const overflowTitle = listsAllTabs
    ? `显示全部标签（${String(props.tabs.length)} 个）`
    : `显示被隐藏的标签（${String(hiddenTabs.length)} 个）`;

  /**
   * 正在拖动的 tab id，以及拖动过程中的落点预览。
   *
   * 与置顶区同一套做法（那边踩过两次坑）：
   * 1. 用**指针事件**而不是原生 HTML5 拖拽 —— 原生拖拽会把拖动源从 DOM 里
   *    「摘出来」，一旦重排就触发 dragend，表现为「往后拖不动」。
   * 2. 拖动期间只改 CSS `order` 做**视觉重排**，DOM 顺序纹丝不动，
   *    拖动源永远不会被挪走，也就不会中断拖动。
   */
  const [dragId, setDragId] = useState<string | null>(null);
  const [previewOrder, setPreviewOrder] = useState<string[] | null>(null);
  /** 拖动状态放进 ref：指针回调在闭包里读 state 会读到旧值。 */
  const dragRef = useRef<{
    id: string;
    order: string[];
    rects?: DragRect[];
    /** 多行窗口在完整列表中的起始下标；存在它表示 order 只是可见标签的顺序。 */
    windowStart?: number;
  } | null>(null);
  /** 刚拖完的那一次 click 要丢掉，否则会误触发「激活」。 */
  const suppressClickRef = useRef(false);

  /** 越过相邻标签多少像素就切换预览（不必拖过中线）。 */
  const DRAG_SWAP_EDGE_PX = 8;

  /**
   * 根据指针横坐标算出落点，并更新预览顺序。
   *
   * 判定用的是**相邻标签的内侧边缘**，不是中线：指针一越过邻居的边缘
   * （再多走几个像素，避免边界抖动）就立刻换位。
   *
   * 为什么不用中线：拖过中线意味着指针已经压到邻居的「后半段」，
   * 视觉上要等很久才动一下，和置顶区的手感不一致。
   * 用边缘则「刚压上去就让位」，与所见即所得一致。
   *
   * @param clientX - 指针横坐标。
   * @param clientY - 指针纵坐标（多行时用于判定在哪一行）。
   */
  const updateDragOrder = useCallback((clientX: number, clientY: number) => {
    const current = dragRef.current;
    const container = tabsRef.current;
    if (current === null || container === null) return;

    const nodes = Array.from(container.querySelectorAll<HTMLElement>('[data-tab-id]'));
    const rest = current.order.filter((id) => id !== current.id);

    if (current.rects !== undefined) {
      /*
       * 多行模式：用拖动开始前缓存的格子位置，按「行优先」数有多少个其他标签
       * 的中心在指针之前。指针在某个格子中心右侧算越过它；换到下一行则整行都
       * 算在指针之前。固定格子不随 CSS order 的预览重排移动，判定不会来回抖。
       */
      let slot = 0;
      for (const rect of current.rects) {
        if (rect.id === current.id) continue;
        const sameRow = clientY >= rect.top && clientY <= rect.bottom;
        const before = sameRow
          ? clientX > (rect.left + rect.right) / 2
          : clientY > rect.bottom;
        if (before) slot += 1;
      }
      slot = Math.max(0, Math.min(slot, rest.length));
      const order = [...rest.slice(0, slot), current.id, ...rest.slice(slot)];
      current.order = order;
      setPreviewOrder(order);
      return;
    }

    // 【关键】用**指针所在的格子**决定落点，而不是「指针相对某个邻居的位置」。
    //
    // 之前按邻居边缘/中线判断，两个方向容易不对称：拖动时邻居靠 CSS order
    // 让位，读到的矩形一直在变，往回拖时判定会差一格（表现为「向左必须拖到
    // 最左边」）。改成「指针落在第几格」之后，左右完全对称：
    // 指针进入某一格 = 目标位置就是那一格。
    //
    // 格子边界用**所有标签（含被拖的）**的矩形取，它们的位置不会因为 order 变化。
    const rects = nodes
      .map((node) => {
        const rect = node.getBoundingClientRect();
        return { id: node.getAttribute('data-tab-id'), left: rect.left, right: rect.right };
      })
      .filter((item): item is { id: string; left: number; right: number } => item.id !== null)
      .sort((a, b) => a.left - b.left);

    // 指针越过第 i 个标签的左边界，就说明目标格 >= i；算到最后一个越过的为止。
    let slot = 0;
    for (let i = 0; i < rects.length; i += 1) {
      if (clientX >= rects[i]!.left + DRAG_SWAP_EDGE_PX) slot = i;
    }
    // 被拖标签自己也算一格，但插入点是「摘除后」的下标，所以不能超过 rest 长度。
    slot = Math.max(0, Math.min(slot, rest.length));

    const order = [...rest.slice(0, slot), current.id, ...rest.slice(slot)];
    current.order = order;
    setPreviewOrder(order);
  }, []);

  /** 开始拖动：记录起点并挂全局监听（指针移出标签栏也要继续跟）。 */
  const startTabDrag = useCallback(
    (event: React.MouseEvent, id: string) => {
      // 只认左键；点在关闭按钮上不算拖动。
      if (event.button !== 0) return;
      if ((event.target as HTMLElement).closest('.dsh-notes__tab-x') !== null) return;

      const fullOrder = props.tabs.map((tab) => tab.id);
      /** 多行时只重排当前可见窗口，折叠在溢出菜单里的标签保持原位。 */
      const order = multiRow ? visibleTabs.map((tab) => tab.id) : fullOrder;
      /** 多行时固定拖动开始前的格子；单行沿用原来的相邻边缘判定。 */
      const rects =
        multiRow
          ? Array.from(tabsRef.current?.querySelectorAll<HTMLElement>('[data-tab-id]') ?? [])
              .map((node) => {
                const rect = node.getBoundingClientRect();
                const tabId = node.getAttribute('data-tab-id');
                return tabId === null
                  ? null
                  : { id: tabId, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
              })
              .filter((item): item is DragRect => item !== null)
          : undefined;
      dragRef.current =
        rects === undefined
          ? { id, order }
          : { id, order, rects, windowStart: visibleStart };
      setDragId(id);
      setPreviewOrder(order);

      let moved = false;
      const onMove = (e: MouseEvent) => {
        // 拖动超过一点距离才算「拖」，否则当成普通点击。
        if (!moved && Math.abs(e.clientX - event.clientX) < 4 && Math.abs(e.clientY - event.clientY) < 4) return;
        moved = true;
        updateDragOrder(e.clientX, e.clientY);
      };
      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        const final = dragRef.current;
        dragRef.current = null;
        setDragId(null);
        setPreviewOrder(null);
        if (!moved || final === null) return;
        // 拖过就不该再触发一次 onClick 激活。
        suppressClickRef.current = true;
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
        // 单行整表直接重排；多行把重排后的可见窗口放回完整顺序原来的那段，
        // 再计算摘除后的插入下标交给 moveTab。折叠项的位置不变。
        let slot = final.order.indexOf(final.id);
        if (final.windowStart !== undefined) {
          const startAt = final.windowStart;
          const merged = [
            ...fullOrder.slice(0, startAt),
            ...final.order,
            ...fullOrder.slice(startAt + final.order.length),
          ];
          slot = merged.indexOf(final.id);
        }
        props.onMove(final.id, slot);
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    },
    [props, updateDragOrder, multiRow, visibleTabs, visibleStart],
  );

  /**
   * 单行：检测标签是否超出可视范围。
   *
   * scrollWidth > clientWidth 只覆盖「右侧还有内容」；用户把标签栏滚到中间时，
   * 左边也会有看不到的标签，所以再加上 scrollLeft > 0 这一条。
   */
  const measureSingle = useCallback(() => {
    if (multiRow) return;
    const node = scrollerRef.current;
    if (node === null) return;
    const hidden = node.scrollWidth - node.clientWidth;
    setOverflowing(hidden > 1 || node.scrollLeft > 1);
  }, [multiRow]);

  /**
   * 多行：只测一次网格可用宽度。容量、可见窗口全部由宽度推导，不读内容高度，
   * 因而不存在「容器内还能再滚出隐藏行」的路径。
   */
  const measureGrid = useCallback(() => {
    if (!multiRow) return;
    const node = tabsRef.current;
    if (node === null) return;
    const width = node.clientWidth;
    setGridWidth((previous) => (previous === width ? previous : width));
  }, [multiRow]);

  // 多行首帧在绘制前量出宽度，避免先按 1 列显示再跳成多列。
  useLayoutEffect(() => {
    measureGrid();
    const node = tabsRef.current;
    if (node === null || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => measureGrid());
    observer.observe(node);
    return () => observer.disconnect();
  }, [measureGrid, props.tabs.length, props.maxRows, props.showFolderToggle]);

  // 单行保持原来的横向溢出判断，ResizeObserver 盯住滚动容器宽度。
  useEffect(() => {
    measureSingle();
    const node = scrollerRef.current;
    if (node === null || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => measureSingle());
    observer.observe(node);
    return () => observer.disconnect();
  }, [measureSingle, props.tabs.length, props.activeId, props.maxRows, props.showFolderToggle]);

  /**
   * 单行把当前激活标签横向滚进可视区域。
   *
   * 多行不滚动：可见窗口已由 `computeTabGrid` 根据激活项整体前移，选中折叠标签时
   * 它会直接出现在网格的可见位置（并占最后一格），无需也不允许滚动容器。
   */
  const revealActive = useCallback(() => {
    if (multiRow) return;
    const node = scrollerRef.current;
    if (node === null) return;
    const active = node.querySelector<HTMLElement>('.dsh-notes__tab--active');
    if (active === null) return;
    const outer = node.getBoundingClientRect();
    const inner = active.getBoundingClientRect();
    if (inner.left < outer.left) node.scrollLeft += inner.left - outer.left;
    else if (inner.right > outer.right) node.scrollLeft += inner.right - outer.right;
  }, [multiRow]);

  // 单行：激活标签、标签数或栏宽变化后把它带回视野。
  useEffect(() => {
    if (multiRow) return undefined;
    const frame = requestAnimationFrame(revealActive);
    return () => cancelAnimationFrame(frame);
  }, [multiRow, props.activeId, props.tabs.length, props.showFolderToggle, revealActive]);

  // 展开下拉时，把当前标签滚进视野，用户点开就能看到自己在哪。
  useEffect(() => {
    if (multiRow || !listOpen) return;
    revealActive();
  }, [multiRow, listOpen, revealActive]);

  // 标签被关到不再溢出时收起下拉，避免留下一个没有入口可以打开的浮层。
  useEffect(() => {
    if (listOpen && !showOverflow) setListOpen(false);
  }, [listOpen, showOverflow]);

  /** 关掉下拉后把焦点还给按钮，键盘用户不会丢失位置。 */
  const closeList = useCallback(() => setListOpen(false), []);

  /** 渲染一个可见标签（单行全部标签、多行仅当前窗口内的标签共用）。 */
  const renderTab = (tab: NoteTab): JSX.Element => {
    const active = tab.id === props.activeId;
    const dirty = tab.id in props.drafts;
    const shownInOtherPane =
      props.splitOpen && !active && (props.paneIds[0] === tab.id || props.paneIds[1] === tab.id);
    // 拖动预览：按预览顺序给 order，DOM 顺序保持不变（见 startTabDrag 的说明）。
    const orderIndex = previewOrder === null ? -1 : previewOrder.indexOf(tab.id);
    return (
      <div
        key={tab.id}
        data-tab-id={tab.id}
        className={`dsh-notes__tab${active ? ' dsh-notes__tab--active' : ''}${shownInOtherPane ? ' dsh-notes__tab--shown' : ''}${dragId === tab.id ? ' dsh-notes__tab--ghost' : ''}${dragId !== null ? ' dsh-notes__tab--dragging' : ''}`}
        data-tip={tab.name}
        role="button"
        tabIndex={0}
        style={orderIndex >= 0 ? { order: orderIndex } : undefined}
        onMouseDown={(event) => startTabDrag(event, tab.id)}
        onClick={() => {
          if (suppressClickRef.current) return;
          props.onActivate(tab.id);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') props.onActivate(tab.id);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          setMenu({ id: tab.id, x: event.clientX, y: event.clientY });
        }}
        onAuxClick={(event) => {
          // 中键关闭，和浏览器一致。
          if (event.button === 1) {
            event.preventDefault();
            props.onClose(tab.id);
          }
        }}
      >
        <span className="dsh-notes__tab-ic">
          <FileGlyph path={tab.name} size={13} />
        </span>
        <span className="dsh-notes__tab-name">{tab.name}</span>

        {/* 未保存时圆点占位；hover 时圆点隐藏、关闭按钮出现（两者同格叠放） */}
        <span className="dsh-notes__tabend">
          {dirty && <span className="dsh-notes__dot" title="未保存" />}
          <span
            className={`dsh-notes__tab-x${dirty ? ' dsh-notes__tab-x--dirty' : ' dsh-notes__tab-x--idle'}`}
            title="关闭"
            role="button"
            onClick={(event) => {
              event.stopPropagation();
              props.onClose(tab.id);
            }}
          >
            <IconClose />
          </span>
        </span>
      </div>
    );
  };

  const gridColumns = grid?.columns ?? 1;

  return (
    // 整条标签栏都是 chrome：空白处按住可拖整窗。栏里的标签、按钮命中
    // base.css 的 :is(button, [role=button], [tabindex] …) 规则自动 no-drag，
    // 点击和标签拖动重排都不受影响。
    <div className={`dsh-notes__tabsbar${multiRow ? ' dsh-notes__tabsbar--multirow' : ''}`} data-window-drag="">
      {/* 真正滚动的标签区。左右两侧的箭头是它的兄弟节点，不随内容滚走。 */}
      <div
        className={`dsh-notes__tabs${multiRow ? ' dsh-notes__tabs--multirow' : ''}${dragId !== null ? ' dsh-notes__tabs--reordering' : ''}`}
        ref={(node) => {
          scrollerRef.current = node;
          if (!multiRow) tabsRef.current = node;
        }}
        onScroll={multiRow ? undefined : measureSingle}
      >
        {/* 窄容器下文件夹栏被收起，把「切换文件夹」挪到 tab 栏最左 */}
        {props.showFolderToggle && (
          <button
            type="button"
            className="dsh-notes__tab-add"
            style={{ marginRight: 4 }}
            title={`切换文件夹（当前 ${props.root}）`}
            onClick={props.onToggleFolder}
          >
            <IconFolder size={15} />
          </button>
        )}

        {multiRow ? (
          <div
            className="dsh-notes__tabgrid"
            ref={(node) => {
              // 卸载时不要把下一模式刚挂上的 ref 清成 null；只接非空节点。
              if (node !== null) tabsRef.current = node;
            }}
            style={{ gridTemplateColumns: `repeat(${String(gridColumns)}, minmax(0, ${String(TAB_MAX_WIDTH)}px))` }}
          >
            {visibleTabs.map(renderTab)}
          </div>
        ) : (
          visibleTabs.map(renderTab)
        )}
      </div>

      {/* 右侧固定区：溢出时出现下拉尖头，再是新建按钮。两者都不随标签滚动。 */}
      <div className="dsh-notes__tabsend">
        {showOverflow && (
          <button
            type="button"
            className="dsh-notes__tab-more"
            title={overflowTitle}
            aria-label={overflowTitle}
            data-tip={overflowTitle}
            aria-haspopup="menu"
            aria-expanded={listOpen}
            onClick={() => setListOpen((open) => !open)}
          >
            <IconChevronDown />
          </button>
        )}

        <button
          type="button"
          className="dsh-notes__tab-add"
          title="新建笔记"
          aria-label="新建笔记"
          data-tip="新建笔记"
          onClick={props.onCreate}
        >
          <IconPlus />
        </button>
        {props.splitOpen && (
          <button
            type="button"
            className="dsh-notes__tab-add"
            title="交换左右两栏文档"
            aria-label="交换左右两栏文档"
            data-tip="交换左右两栏文档"
            onClick={props.onSwapPanes}
          >
            <IconSwapPanes />
          </button>
        )}
        <button
          type="button"
          className={`dsh-notes__tab-add${props.splitOpen ? ' dsh-notes__tab-tool--on' : ''}`}
          title={props.splitOpen ? '退出双栏阅读' : '左右分栏阅读'}
          aria-label={props.splitOpen ? '退出双栏阅读' : '左右分栏阅读'}
          data-tip={props.splitOpen ? '退出双栏阅读' : '左右分栏阅读'}
          aria-pressed={props.splitOpen}
          onClick={props.onToggleSplit}
        >
          <IconCompareSplit />
        </button>
        <button
          type="button"
          className="dsh-notes__tab-add"
          title="笔记设置"
          aria-label="笔记设置"
          data-tip="笔记设置"
          onClick={props.onOpenSettings}
        >
          <IconSettings />
        </button>
      </div>

      {/* 溢出下拉：标题明确当前列的是「隐藏的标签」还是「全部标签」。
          多行默认只列被折叠项，避免重复已经看得见的标签；单行或设置选 all 时列全部。 */}
      {listOpen && (
        <>
          <div className="dsh-notes__menu-mask" onClick={closeList} role="presentation" />
          <div className="dsh-notes__tablist" role="menu">
            <div className="dsh-notes__tablist-head" role="presentation">
              {menuTitle}
            </div>
            {menuTabs.map((tab) => {
              const active = tab.id === props.activeId;
              const dirty = tab.id in props.drafts;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="menuitem"
                  className={`dsh-notes__tablist-item${active ? ' dsh-notes__tablist-item--active' : ''}`}
                  data-tip={tab.name}
                  onClick={() => {
                    props.onActivate(tab.id);
                    closeList();
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setMenu({ id: tab.id, x: event.clientX, y: event.clientY });
                  }}
                >
                  <span className="dsh-notes__tab-ic">
                    <FileGlyph path={tab.name} size={13} />
                  </span>
                  <span className="dsh-notes__tab-name">{tab.name}</span>
                  {dirty && <span className="dsh-notes__dot" title="未保存" />}
                  <span
                    className="dsh-notes__tab-x dsh-notes__tab-x--idle"
                    title="关闭"
                    role="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      props.onClose(tab.id);
                    }}
                  >
                    <IconClose />
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {menu !== null && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={buildTabMenu(menu.id, props)}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
