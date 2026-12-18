/**
 * 多行标签栏的固定容量网格计算。
 *
 * 多行不是「固定高度里塞下所有标签再滚动」：用户选了几行，就只占几行，
 * 放不下的标签收进右侧溢出下拉（菜单默认只列这些隐藏标签）。这里把可用宽度换算成列数，
 * 再得到容量（列数 × 最大行数）、当前可见窗口和实际标签宽度。
 *
 * 纯函数、不依赖 DOM，便于直接验证容量与窗口边界。
 */

/** 单行模式沿用的标签最小/最大宽度（px）。 */
export const TAB_MIN_WIDTH = 104;
export const TAB_MAX_WIDTH = 190;
/** 标签之间与行之间的固定间隔（与 CSS gap 一致）。 */
export const TAB_GAP = 2;

/** 多行标签网格的参数。 */
export interface TabGridOptions {
  /** 可用宽度（标签区容器宽度，已扣掉右侧固定工具与文件夹切换按钮）。 */
  availableWidth: number;
  /** 已打开的标签总数。 */
  tabCount: number;
  /** 用户设置的最大显示行数（1..5）。 */
  maxRows: number;
  /** 当前激活标签在完整列表中的下标；-1 表示没有激活项。 */
  activeIndex: number;
}

/** 多行标签网格布局。 */
export interface TabGridLayout {
  /** 每行标签个数。 */
  columns: number;
  /** 网格最多能放下多少个标签（columns × maxRows）。 */
  capacity: number;
  /** 可见窗口在完整标签列表中的起始下标。 */
  start: number;
  /** 当前可见标签数量。 */
  visibleCount: number;
  /** 标签实际宽度（px，落在 104..190 之间）。 */
  tabWidth: number;
  /** 是否少于标签总数（有标签被折叠进溢出菜单）。 */
  overflow: boolean;
}

/**
 * 计算固定行数的标签布局。
 *
 * 列数取「当前宽度最多能放几列」与「实际标签数」的较小值（至少 1），
 * 这样只有几项时仍是一行、不会为了凑满最大行数把每个标签拉得很宽。
 * 可见窗口以激活项为准：激活项放不下时窗口前移，让它落在最后一行；
 * 不滚动、不改写标签顺序，折叠的标签统一从下拉进入。
 *
 * @param options - 宽度、标签总数、最大行数与激活下标。
 * @returns 列数、容量、可见窗口与标签宽度。
 */
export function computeTabGrid(options: TabGridOptions): TabGridLayout {
  const maxRows = Math.max(1, Math.floor(options.maxRows));
  const tabCount = Math.max(0, Math.floor(options.tabCount));
  const availableWidth = Math.max(0, options.availableWidth);

  // 至少一个间距时也按列公式算；宽度极窄时仍保留 1 列（标签自身可缩到 0）。
  const fitColumns = Math.floor((availableWidth + TAB_GAP) / (TAB_MIN_WIDTH + TAB_GAP));
  const columns = Math.max(1, Math.min(Math.max(tabCount, 1), fitColumns));
  const capacity = columns * maxRows;
  const safeActive = options.activeIndex >= 0 ? Math.min(options.activeIndex, Math.max(0, tabCount - 1)) : -1;
  // 窗口尽量从开头；只有激活项超过容量时才整体前移，保证激活项可见。
  const start = safeActive >= capacity ? Math.min(safeActive - capacity + 1, Math.max(0, tabCount - capacity)) : 0;
  const visibleCount = Math.max(0, Math.min(tabCount - start, capacity));
  const rawWidth = columns > 0 ? (availableWidth - TAB_GAP * (columns - 1)) / columns : TAB_MIN_WIDTH;
  const tabWidth = Math.max(TAB_MIN_WIDTH, Math.min(TAB_MAX_WIDTH, rawWidth));

  return { columns, capacity, start, visibleCount, tabWidth, overflow: tabCount > capacity };
}
