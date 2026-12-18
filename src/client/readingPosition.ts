/**
 * 阅读位置记忆的纯逻辑。
 *
 * 预览区不能只记 scrollTop：切显示方式、窗口变宽变窄、Mermaid 图异步撑开高度，
 * 同样的像素值会落到完全不同的段落。这里把当前位置记成「第几个内容块 + 块内比例」，
 * 恢复时按最新的布局换算回像素；找不到布局时才退回原始像素。
 *
 * 行内只提供直接操作 DOM 的小函数，不依赖 React，便于单独验证。
 */

/** 预览区里的一个位置锚点。 */
export interface PreviewAnchor {
  /** 顶层内容块下标（从 0 开始，对应 Markdown 渲染根节点的第几个子元素）。 */
  block: number;
  /** 视口顶部落在该内容块内的比例（0..1）。 */
  ratio: number;
  /** 记录时的原始 scrollTop，无内容块可锚定时兜底用。 */
  top: number;
}

/** 一个标签页记住的阅读位置。 */
export interface ReadingPosition {
  /** 编辑框的滚动偏移（像素）；未在编辑态看过则缺省。 */
  editorTop?: number;
  /** 预览区的语义锚点；未在预览态看过则缺省。 */
  preview?: PreviewAnchor;
}

/**
 * 取预览区内的内容块列表。
 *
 * 官方 MarkdownText 的外层是一个 div，块级元素都是直接子元素；Mermaid 等委托块
 * 自身也只替换内部内容，不改变外层块数量，所以下标在重渲染后保持稳定。
 */
function previewBlocks(container: HTMLElement): HTMLElement[] {
  const root = container.firstElementChild;
  if (root === null) return [];
  return Array.from(root.children).filter((node): node is HTMLElement => node instanceof HTMLElement);
}

/**
 * 读取当前预览区顶部的语义锚点。
 *
 * @param container - `.dsh-notes__preview` 滚动容器。
 * @returns 锚点；容器为空或没有内容块时返回 undefined。
 */
export function capturePreviewAnchor(container: HTMLElement | null): PreviewAnchor | undefined {
  if (container === null) return undefined;
  const top = container.scrollTop;
  const blocks = previewBlocks(container);
  if (blocks.length === 0) return { block: 0, ratio: 0, top };

  const containerTop = container.getBoundingClientRect().top;
  let index = blocks.findIndex((block) => {
    const rect = block.getBoundingClientRect();
    const offset = rect.top - containerTop + top;
    return offset + rect.height > top + 1;
  });
  if (index < 0) index = blocks.length - 1;

  const rect = blocks[index]!.getBoundingClientRect();
  const blockTop = rect.top - containerTop + top;
  const ratio = rect.height > 0 ? Math.min(1, Math.max(0, (top - blockTop) / rect.height)) : 0;
  return { block: index, ratio, top };
}

/**
 * 按锚点算出在最新布局下应恢复到的 scrollTop。
 *
 * 内容块数量变化（例如上一次在编辑态、或文档刚重渲染）时对下标做边界收拢；
 * 完全无法定位时退回原始像素，至少不会抛错。
 *
 * @param container - 预览滚动容器。
 * @param anchor - 之前记录的锚点。
 * @returns 应该设置的 scrollTop；容器已卸载时返回 null。
 */
export function previewScrollForAnchor(container: HTMLElement | null, anchor: PreviewAnchor): number | null {
  if (container === null) return null;
  const blocks = previewBlocks(container);
  if (blocks.length === 0) return anchor.top;
  const index = Math.min(blocks.length - 1, Math.max(0, Math.floor(anchor.block)));
  const block = blocks[index]!;
  const rect = block.getBoundingClientRect();
  const blockTop = rect.top - container.getBoundingClientRect().top + container.scrollTop;
  return Math.max(0, blockTop + rect.height * Math.min(1, Math.max(0, anchor.ratio)));
}

/**
 * 取预览区顶部锚点对应的内容块元素（供恢复前预渲染它上方的 Mermaid 图）。
 *
 * @param container - 预览滚动容器。
 * @param anchor - 位置锚点。
 * @returns 目标元素；没有内容块时返回 null。
 */
export function previewAnchorTarget(
  container: HTMLElement | null,
  anchor: PreviewAnchor,
): HTMLElement | null {
  if (container === null) return null;
  const blocks = previewBlocks(container);
  if (blocks.length === 0) return null;
  return blocks[Math.min(blocks.length - 1, Math.max(0, Math.floor(anchor.block)))] ?? null;
}
