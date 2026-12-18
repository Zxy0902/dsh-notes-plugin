/**
 * 共用的内联 SVG 小图标。
 *
 * 为什么单独成文件：外壳（`NotesPanel`）与技能列表（`SkillListPane`）都要用
 * 同一批图标。复制粘贴两遍的话，日后改一个忘一个，两处就会长得不一样。
 *
 * 全部内联：不引外部资源，随主题色走（`currentColor`）。
 */

/**
 * 统一的描边规格。
 *
 * 【线宽为什么是 1 而不是 1.5】DSH 的 `*Regular` 图标按 **1 CSS px** 画，
 * `Medium` 才有 1.3。这里的本地图标副本也沿用这个规格，并在会被缩放的路径上
 * 标记 `non-scaling-stroke`；工具栏里的分栏、设置、交换、加号混排时才不会有的
 * 粗有的细。图标全部在插件内，不随宿主图标模块更新而失效。
 *
 * 想加粗只加在**需要强调的单个图标**上（如 `IconClose`），不要改这个基准。
 */

import type { JSX } from 'react';

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

/** 关闭（`×`）：tab 上的关闭键、弹层右上角。 */
export function IconClose({ size = 10 }: { size?: number }): JSX.Element {
  return (
    /* 小尺寸图标要按比例补偿线宽：渲染 10px 时，1.6 的设定值 = 实际 1px，
       与官方 Regular 在 16px 下的观感一致。下面 IconCaret / IconCheck 同理
       （1.78×9/16≈1.0、1.45×11/16≈1.0）。 */
    <svg width={size} height={size} viewBox="0 0 16 16" {...stroke} strokeWidth={1.6} aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}

/** 刷新图标：带箭头的开口圆环（Material 的 refresh 语义 = 重新读取）。 */
export function IconRefresh({ size = 13 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" {...stroke} aria-hidden="true">
      <path d="M13.4 8a5.4 5.4 0 1 1-1.6-3.8" />
      <path d="M13.6 1.8v3.2h-3.2" />
    </svg>
  );
}

/**
 * 技能图标：一个带折角的「技能卡」。
 *
 * 与文件图标明确区分开 —— 技能不是文件，用文件图标会让用户以为点开的是
 * 笔记根目录里的东西。
 */
export function IconSkill({ size = 13 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" {...stroke} aria-hidden="true">
      {/* 卡片主体 + 右上折角 */}
      <path d="M3 2.6h6.2L13 6.4v7a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-9.8a1 1 0 0 1 1-1Z" />
      <path d="M9 2.6v3.8h3.8" />
      {/* 中间一道星芒：表示「可被召唤使用的指令集」 */}
      <path d="M7.5 8.2v3" />
      <path d="M6 9.7h3" />
    </svg>
  );
}

/** 文件夹图标。 */
export function IconFolder({ size = 14 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" {...stroke} aria-hidden="true">
      <path d="M2 4.4a1 1 0 0 1 1-1h2.6l1.3 1.6H13a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4.4Z" />
    </svg>
  );
}

/** 折叠箭头。 */
export function IconCaret(): JSX.Element {
  return (
    <svg width="9" height="9" viewBox="0 0 16 16" {...stroke} strokeWidth={1.78} aria-hidden="true">
      <path d="M6 4l4 4-4 4" />
    </svg>
  );
}

/** 图钉图标。 */
export function IconPin({ size = 11 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" {...stroke} aria-hidden="true">
      <path d="M9.6 2.4 13.6 6.4M11 4.9 7.6 8.3c-.5.5-1.3.6-1.9.3L4 9.8 2.4 8.2 3.6 6.6c-.3-.6-.2-1.4.3-1.9l3.4-3.4" />
    </svg>
  );
}

/** 放大镜。 */
export function IconSearch({ size = 13 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" {...stroke} aria-hidden="true">
      <circle cx="7" cy="7" r="4.2" />
      <path d="M10.2 10.2 13.6 13.6" />
    </svg>
  );
}

/** 定位图标：准星，表示「定位到当前文件」。 */
export function IconLocate({ size = 13 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" {...stroke} aria-hidden="true">
      <circle cx="8" cy="8" r="5" />
      <path d="M8 1.4v2.2M8 12.4v2.2M1.4 8h2.2M12.4 8h2.2" />
      <circle cx="8" cy="8" r="1.4" />
    </svg>
  );
}

/** 展开图标：上下箭头朝外（Material 的 unfold_more 语义 = 打开全部）。 */
export function IconUnfoldMore({ size = 13 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" {...stroke} aria-hidden="true">
      <path d="M5 5.2 8 2.2l3 3M11 10.8 8 13.8l-3-3" />
    </svg>
  );
}

/** 收缩图标：上下箭头朝内（Material 的 unfold_less 语义 = 收起全部）。 */
export function IconUnfoldLess({ size = 13 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" {...stroke} aria-hidden="true">
      <path d="M5 2.6 8 5.6l3-3M11 13.4 8 10.4l-3 3" />
    </svg>
  );
}

/** 勾选：下拉里表示「当前选中的那一项」。 */
export function IconCheck({ size = 11 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" {...stroke} strokeWidth={1.45} aria-hidden="true">
      <path d="M3.4 8.4 6.6 11.6 12.6 4.8" />
    </svg>
  );
}

/** 加号。 */
export function IconPlus(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" {...stroke} aria-hidden="true">
      <path vectorEffect="non-scaling-stroke" d="M8 3.6v8.8M3.6 8h8.8" />
    </svg>
  );
}

/** 向下的小尖头：tab 栏放不下时，点它下拉列出被遮挡的标签页。 */
export function IconChevronDown({ size = 13 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" {...stroke} aria-hidden="true">
      <path d="M4.2 6.4 8 10.2l3.8-3.8" />
    </svg>
  );
}

/** 左右互换：两支反向的箭头，双栏工具栏使用。 */
export function IconSwapPanes({ size = 16 }: { size?: number }): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" {...stroke} aria-hidden="true">
      <path vectorEffect="non-scaling-stroke" d="M2.4 5.2h10.8M10.8 2.8l2.4 2.4-2.4 2.4" />
      <path vectorEffect="non-scaling-stroke" d="M13.6 10.8H2.8M5.2 8.4 2.8 10.8l2.4 2.4" />
    </svg>
  );
}

/**
 * 左右分栏。
 *
 * 这是官方 IconCompareSplitOutlineRegular 的本地静态副本：固定 1px 描边
 * （non-scaling-stroke）与 16px 画布，不依赖 DSH 的客户端图标模块。
 */
export function IconCompareSplit({ size = 16 }: { size?: number }): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      aria-hidden="true"
    >
      <path
        vectorEffect="non-scaling-stroke"
        d="M6 1.5H2.5C1.94772 1.5 1.5 1.94772 1.5 2.5V13.5C1.5 14.0523 1.94772 14.5 2.5 14.5H6C6.55228 14.5 7 14.0523 7 13.5V2.5C7 1.94772 6.55228 1.5 6 1.5Z"
      />
      <path
        vectorEffect="non-scaling-stroke"
        d="M13.5 1.5H10C9.44772 1.5 9 1.94772 9 2.5V13.5C9 14.0523 9.44772 14.5 10 14.5H13.5C14.0523 14.5 14.5 14.0523 14.5 13.5V2.5C14.5 1.94772 14.0523 1.5 13.5 1.5Z"
      />
    </svg>
  );
}

/** 设置齿轮：固定 1px 描边，16px 画布，与工具栏其他图标同光学尺寸。 */
export function IconSettings({ size = 16 }: { size?: number }): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle vectorEffect="non-scaling-stroke" cx="8" cy="8" r="2.1" />
      <circle vectorEffect="non-scaling-stroke" cx="8" cy="8" r="4.3" />
      <path
        vectorEffect="non-scaling-stroke"
        d="M8 1.4v1.3M8 13.3v1.3M1.4 8h1.3M13.3 8h1.3M3.33 3.33l.92.92M11.75 11.75l.92.92M12.67 3.33l-.92.92M4.25 11.75l-.92.92"
      />
    </svg>
  );
}

/**
 * 左侧栏的笔记入口图标。
 *
 * 官方 list-pen-outline 的本地静态副本：外框与笔用 fill，两条横线用固定 1px
 * 描边。参考图标的几何尺寸为 16px。
 */
export function IconListPen({ size = 16 }: { size?: number }): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox=".5 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      aria-hidden="true"
    >
      <path vectorEffect="non-scaling-stroke" d="M4.9375 5.90295H11.0625" />
      <path vectorEffect="non-scaling-stroke" d="M4.9375 9.02991H8.27841" />
      <path
        fill="currentColor"
        stroke="none"
        d="M12.5 1.32617C13.3039 1.32617 14 1.95171 14 2.77637V7.61328L13 8.68164V2.77637C13 2.55186 12.8007 2.32617 12.5 2.32617H3.5C3.1993 2.32617 3 2.55186 3 2.77637V13.2246C3.00044 13.4489 3.19963 13.6738 3.5 13.6738H8.32812L7.39258 14.6738H3.5C2.69637 14.6738 2.00042 14.0489 2 13.2246V2.77637C2 1.95171 2.69613 1.32617 3.5 1.32617H12.5Z"
      />
      <path
        fill="currentColor"
        stroke="none"
        d="M8.97212 14.3693C9.17511 14.5723 9.37811 14.7753 9.5811 14.9783C9.67012 14.8953 9.75914 14.8123 9.84815 14.7293C11.4505 13.2352 13.0528 11.7411 14.6551 10.247C14.7441 10.164 14.8331 10.081 14.9221 9.99803C14.5989 9.6748 14.2756 9.35157 13.9524 9.02834C13.8694 9.11736 13.7864 9.20637 13.7034 9.29539C12.2093 10.8977 10.7152 12.5 9.22113 14.1023C9.13813 14.1913 9.05513 14.2803 8.97212 14.3693Z"
      />
      <path
        fill="currentColor"
        stroke="none"
        d="M11.6323 13.7841C11.6323 14.0395 11.6323 14.295 11.6323 14.5504C11.6812 14.5523 11.7301 14.5543 11.779 14.5562C12.659 14.5913 13.539 14.6263 14.419 14.6614C14.4679 14.6633 14.5168 14.6653 14.5657 14.6672C14.5657 14.3339 14.5657 14.0006 14.5657 13.6672C14.5168 13.6692 14.4679 13.6711 14.419 13.6731C13.539 13.7081 12.659 13.7432 11.779 13.7783C11.7301 13.7802 11.6812 13.7821 11.6323 13.7841Z"
      />
    </svg>
  );
}

/**
 * 文件类型图标（插件自有简化版）。
 *
 * 之前直接使用 DSH 的 FileTypeIcon。它只是装饰，不应该成为「DSH 一更新插件
 * 就加载失败」的硬依赖。这里保留官方的纸张 + 折角轮廓与分类色，用本地少量
 * 记号区分 Markdown、代码和图片；无法识别的文件显示中性纸张。
 */
export function FileGlyph({ path, size = 14 }: { path: string; size?: number }): JSX.Element {
  const base = path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1).toLowerCase();
  const dot = base.lastIndexOf('.');
  const ext = dot < 0 ? '' : base.slice(dot + 1);
  const markdown =
    ['md', 'mdx', 'markdown'].includes(ext) ||
    ['readme', 'changelog', 'contributing'].includes(base);
  const code = [
    'c', 'cc', 'cpp', 'cxx', 'h', 'hpp', 'cs', 'css', 'scss', 'sass', 'less',
    'go', 'java', 'js', 'jsx', 'ts', 'tsx', 'json', 'kt', 'kts', 'lua', 'php',
    'py', 'rb', 'rs', 'sh', 'bash', 'zsh', 'sql', 'swift', 'vue', 'svelte',
    'html', 'htm', 'xml', 'yml', 'yaml', 'toml', 'ini', 'conf', 'properties',
  ].includes(ext);
  const image = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'].includes(ext);
  const kind = markdown ? 'markdown' : code ? 'code' : image ? 'image' : 'other';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={`dsh-notes__fileglyph dsh-notes__fileglyph--${kind}`}
    >
      <path
        fill="currentColor"
        d="M8.48924 28H19.5108C21.6479 28 22.7165 28 23.5594 27.6509C24.6833 27.1853 25.5762 26.2924 26.0417 25.1685C26.3909 24.3256 26.3909 23.257 26.3909 21.1199V8.79443C26.3909 8.32877 26.3909 8.09593 26.3471 7.87507C26.2887 7.58058 26.173 7.30042 26.0067 7.05048C25.882 6.86303 25.7177 6.69799 25.3893 6.36792L20.0611 1.01354C19.7304 0.681235 19.5651 0.515081 19.3769 0.38885C19.126 0.220541 18.8443 0.103463 18.5481 0.0443412C18.3259 0 18.0915 0 17.6226 0H8.48924C6.35209 0 5.28351 0 4.4406 0.349145C3.31672 0.814671 2.4238 1.70759 1.95828 2.83147C1.60913 3.67438 1.60913 4.74296 1.60913 6.88011V21.1199C1.60913 23.257 1.60913 24.3256 1.95828 25.1685C2.4238 26.2924 3.31672 27.1853 4.4406 27.6509C5.28351 28 6.35209 28 8.48924 28Z"
      />
      <path fill="var(--dsw-static-neutral-00, #fff)" fillOpacity=".7" d="M26.3909 7.37445L19.0525 0V3.77445C19.0525 4.89271 19.0525 5.45184 19.2352 5.89289C19.4788 6.48096 19.946 6.94818 20.5341 7.19176C20.9751 7.37445 21.5342 7.37445 22.6525 7.37445H26.3909Z" />
      {markdown ? (
        <g
          transform="translate(14 16) scale(1.22) translate(-14 -16)"
          stroke="var(--dsw-static-neutral-00, #fff)"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9.2 19.2v-4.4l2.2 3 2.2-3v4.4M16.1 14.8v4.4m0 0-1.7-1.7m1.7 1.7 1.7-1.7" />
        </g>
      ) : code ? (
        <g
          transform="translate(14 16) scale(1.12) translate(-14 -16)"
          stroke="var(--dsw-static-neutral-00, #fff)"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M10.0053 13.126L7.0236 16.3788C6.96052 16.4476 6.96052 16.5532 7.0236 16.622L10.0053 19.8748" />
          <path d="M17.9941 13.126L20.9759 16.3788C21.039 16.4476 21.039 16.5532 20.9759 16.622L17.9941 19.8748" />
          <path d="M15.2652 12.957L12.7344 20.0433" />
        </g>
      ) : image ? (
        <g transform="translate(14 16) scale(1.12) translate(-14 -16)" fill="var(--dsw-static-neutral-00, #fff)">
          <path d="M9.4 20.4 12.6 15.1 15.4 19.4 17.2 16.6 20 20.4Z" />
          <circle cx="10.4" cy="11.8" r="1.4" />
        </g>
      ) : null}
    </svg>
  );
}
