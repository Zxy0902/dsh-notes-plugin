/**
 * 笔记面板样式。
 *
 * 颜色一律走 DSH 主题 token（--dsw-*），所以明暗主题自动跟随，
 * 插件不硬编码任何颜色。样式在挂载时注入，卸载时移除，不污染全局。
 */

/** 样式表内容。 */
const CSS = `
/* 作用域限定的盒模型 reset。
   DSH 的 base.css 没有全局 box-sizing reset，默认的 content-box 会让
   「width:100% + padding」的元素比容器宽出内边距之和。已实测到的后果：
   .dsh-notes__editor 宽出 60px，textarea 的原生滚动条被挤出所在栏、
   压在右侧预览正文上，看起来像两个界面叠在一起，且在编辑栏右缘下拉时
   实际拖到的是预览栏的滚动条。

   选择器**只匹配本插件自己的类名**（全部以 dsh-notes__ 开头），刻意不用
   「.dsh-notes 加空格星号」这种后代通配写法：预览区里渲染着官方
   MarkdownText / CodeBlock 等组件，而官方 ui-primitives 有 36 条规则依赖
   content-box（例如 MarkdownText 的表格单元格是 max-width:320px +
   padding:10px 16px）。若把它们一并改成 border-box，这些官方组件在笔记面板
   里就会比在原生会话面板里窄，属于对 DSH 自身产生副作用 —— 必须避免。 */
.dsh-notes,
.dsh-notes [class^="dsh-notes__"],
.dsh-notes [class*=" dsh-notes__"],
.dsh-notes__modal [class^="dsh-notes__"],
.dsh-notes__modal [class*=" dsh-notes__"],
.dsh-notes__menu [class^="dsh-notes__"],
.dsh-notes__menu [class*=" dsh-notes__"] {
  box-sizing: border-box;
}

/* ---------------- 视觉 token 层（参照官方 ui-primitives / ui-theme） ----------------
   规则：样式里只用下面这些语义变量，不直接写死颜色、圆角、阴影、动效时长。
   它们全部映射到 DSH 主题 token（带兜底），明暗主题自动跟随；Portal 到 body 的
   弹层自己带上 .dsh-notes__modal / .dsh-notes__menu / .dsh-notes__tip 以便继承。
   改统一风格只改这里，不要在下面各处零散覆写数值。 */
.dsh-notes,
.dsh-notes__modal,
.dsh-notes__menu,
.dsh-notes__tip {
  /* 形状 */
  --dsh-notes-radius-xs: var(--dsw-radius-xs, 4px);
  --dsh-notes-radius-sm: var(--dsw-radius-sm, 8px);
  --dsh-notes-radius-md: var(--dsw-radius-md, 12px);
  --dsh-notes-radius-lg: var(--dsw-radius-lg, 16px);
  --dsh-notes-radius-xl: var(--dsw-radius-xl, 20px);
  --dsh-notes-radius-panel: var(--dsw-radius-panel, 28px);
  /* 字阶：11 caption / 12 sm / 13 body / 14 lg / 16 title；行高一律像素 */
  --dsh-notes-font-caption: 11px;
  --dsh-notes-font-sm: 12px;
  --dsh-notes-font-body: 13px;
  --dsh-notes-font-lg: 14px;
  --dsh-notes-font-title: 16px;
  --dsh-notes-lh-caption: 16px;
  --dsh-notes-lh-sm: 18px;
  --dsh-notes-lh-body: 20px;
  --dsh-notes-lh-lg: 22px;
  --dsh-notes-lh-title: 24px;
  /* 文档头高度：容纳 36px 的分段控件（上下各 4px 留白）；查找条盖同高 */
  --dsh-notes-dochead-h: 44px;
  /* 间距刻度：4 / 8 / 12 / 16 / 24 */
  --dsh-notes-gap-xs: 4px;
  --dsh-notes-gap-sm: 8px;
  --dsh-notes-gap-md: 12px;
  --dsh-notes-gap-lg: 16px;
  --dsh-notes-gap-xl: 24px;
  /* 动效 */
  --dsh-notes-ease: var(--ds-ease-in-out, cubic-bezier(0.4, 0, 0.2, 1));
  --dsh-notes-dur: var(--ds-transition-duration, 0.2s);
  --dsh-notes-dur-fast: var(--ds-transition-duration-fast, 0.1s);
  /* 焦点环 */
  --dsh-notes-focus-color: var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  --dsh-notes-focus-width: var(--dsw-focus-ring-width, 2px);
  /* 浮层 */
  --dsh-notes-elevation: var(--dsw-elevation-prominent, 0 0 0 0.5px var(--dsw-alias-border-l3), 0 12px 32px rgba(0, 0, 0, 0.12));
  --dsh-notes-elevation-soft: var(--dsw-elevation-soft, 0 0 0 0.5px var(--dsw-alias-border-l3), 0 4px 16px rgba(0, 0, 0, 0.04));
  --dsh-notes-menu-bg: var(--dsw-menu-surface-fill, var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-2)));
  --dsh-notes-menu-blur: var(--dsw-menu-backdrop-filter, none);
  --dsh-notes-mask-bg: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.32));
  --dsh-notes-mask-blur: var(--dsw-mask-blur, none);
}

/* 统一的键盘焦点环：与官方 ui-primitives 一致的 2px business token，不依赖 :focus。 */
.dsh-notes :where(button, [role="button"], [role="tab"], [role="menuitem"], [role="radio"]):focus-visible,
.dsh-notes__modal :where(button, [role="button"]):focus-visible,
.dsh-notes__menu :where(button):focus-visible {
  outline: var(--dsh-notes-focus-width) solid var(--dsh-notes-focus-color);
  outline-offset: 2px;
}

@keyframes dsh-notes-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .dsh-notes__modal,
  .dsh-notes__modal *,
  .dsh-notes__menu,
  .dsh-notes__menu *,
  .dsh-notes__tip {
    animation-duration: 0ms !important;
    transition-duration: 0ms !important;
  }
}

.dsh-notes {
  display: flex;
  height: 100%;
  width: 100%;
  min-height: 0;
  /* 折叠会话栏后，macOS 把交通灯 + 展开按钮浮在窗口左上角，并通过
     --dsh-frame-leading-clearance 公布这条带子的宽度（折叠 160px / 全屏 84px；
     未折叠时该变量不存在，回退 0px）。

     避让只由**左侧文件夹栏**承担，右侧阅读区（tab 栏 + 正文）保持不动：
     阅读区是用户视线的主战场，折叠会话栏时它整块下移会在顶部留一条空白带，
     观感上像面板"缩"了一下。而交通灯只压在左栏那一角，让左栏单独避让即可。

     这里给出一个恒定的 14px 顶部基线：未折叠时左栏就停在这条线上；折叠时
     左栏在此基础上再往下让 30px（合计 44px，正好是交通灯带的高度）。
     阅读区始终从这 14px 基线开始，与折叠与否无关。 */
  --dsh-notes-top-band: 14px;
  --dsh-notes-sidebar-extra: calc(clamp(14px, var(--dsh-frame-leading-clearance, 0px), 44px) - 14px);
  padding-top: var(--dsh-notes-top-band);
  /* height:100% 与 padding-top 并存时必须用 border-box：
     默认的 content-box 会让内容盒高度 = 100% + 14px，底部被挤出面板。 */
  box-sizing: border-box;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', Helvetica, Arial, sans-serif);
  font-size: 13px;
  line-height: 20px;
  overflow: hidden;
  /* dragband 靠绝对定位铺在这条 padding 带里 */
  position: relative;
}

/* 窗口最上沿的拖拽带。
   macOS 上 DSH 的 frame 自己不声明拖拽区，而是让每个 chrome 行自己标
   data-window-drag（ui-web base.css 把它变成 -webkit-app-region: drag）。
   主面板顶部的这 14px 留白原本没有任何元素认领，鼠标落在这里按下时窗口
   拖不动 —— 这条带子就是来认领它的。高度跟顶部基线同源，改基线自动跟随。
   只在 darwin 出现：其他平台没有拖拽语义，留着只是个看不见的遮挡层。 */
.dsh-notes__dragband {
  display: none;
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: var(--dsh-notes-top-band);
  z-index: 2;
}
html[data-platform='darwin'] .dsh-notes__dragband {
  display: block;
}

/* ---------------- 左侧：文件夹栏 ----------------
   它是「面板内部的一块内容区」，不是第二条导航栏。所以：
   1) 用圆角 + 内缩边距，和 DSH 的会话栏轨道明确分开，不贴着也不等高；
   2) 底色比面板浅一档、边框更克制，避免和轨道抢视觉层级；
   3) 顶部留出与折叠轨道对齐的呼吸空间，不覆盖缩放按钮所在的区域。 */
.dsh-notes__left {
  width: 248px;
  flex: 0 0 248px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  /* 只保留左侧 10px 内缩，让它看起来是嵌在面板里的一个区块。
     左边不随 clearance 右移：整列右移会在交通灯下方留一条空白。
     顶部在面板基线之上再加 --dsh-notes-sidebar-extra：折叠会话栏时它
     变成 30px，左栏因此下移到 44px 处避开交通灯；未折叠时为 0，停在基线。
     阅读区不加这一项，所以折叠与否都不动。 */
  margin: var(--dsh-notes-sidebar-extra) 0 10px 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsh-notes-radius-lg);
  background: var(--dsw-alias-bg-layer-1);
  overflow: hidden;
}

.dsh-notes__folder {
  margin: 8px 8px 6px;
  width: calc(100% - 16px);
  height: 32px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  border: 0.5px solid var(--dsw-alias-border-l4);
  border-radius: var(--dsh-notes-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  cursor: pointer;
  transition: border-color var(--dsh-notes-dur-fast) var(--dsh-notes-ease);
}
@media (hover: hover) {
  .dsh-notes__folder:hover { border-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-label-primary); }
}
.dsh-notes__folder-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}

/* ---------------- 置顶区 ----------------
   置顶区与文件树是两类东西，给它自己的边界：下方一条分隔线、更松的内边距，
   否则两块内容挤在一起，看起来像同一棵树。 */
.dsh-notes__pinned {
  flex: 0 0 auto;
  padding: 6px 8px 9px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.dsh-notes__pinned-head {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 4px 6px;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: .3px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-notes__pinned-count { margin-left: auto; font-weight: 500; }

/* 1 个占满一行；>=2 个两列并排；更多自动往下延伸。
   两列在容器够宽时才启用（第 3 个起也保持两列）。
   窄容器由 .dsh-notes--narrow 强制回单列，否则中文名会被截成两三个字。 */
.dsh-notes__pins { display: grid; grid-template-columns: 1fr; gap: 5px; }
.dsh-notes__pins--two { grid-template-columns: repeat(2, minmax(0, 1fr)); }

.dsh-notes__pin {
  display: flex;
  align-items: center;
  gap: 5px;
  width: 100%;
  min-width: 0;
  height: 30px;
  padding: 0 6px 0 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsh-notes-radius-sm);
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  text-align: left;
  /* 排序是「按住后移动鼠标」的手势：不允许这里起选文，否则拖动时会划出一片
     蓝色选区。点按行为（打开文件 / 取消置顶）不受影响。 */
  user-select: none;
}
.dsh-notes__pin:hover {
  border-color: var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
}
.dsh-notes__pin--active { border-color: var(--dsw-alias-brand-primary); }
.dsh-notes__pin-ic { flex: 0 0 14px; display: grid; place-items: center; }
.dsh-notes__pin-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}


.dsh-notes__hint {
  padding: 4px 10px 8px;
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  color: var(--dsw-alias-label-secondary);
}

/* 短暂提示条：官方 Toast 规格（固定顶部居中、z-index 1100、toast 专用色面）。
   用在该插件自己的短暂操作反馈上；正文流里的辅助说明仍用 __hint。 */
.dsh-notes__notice {
  position: fixed;
  top: 40px;
  left: 50%;
  /* 挂在 .dsh-notes 内部但 position:fixed 相对视口，不会受溢出裁剪影响。 */
  transform: translateX(-50%);
  z-index: 1100;
  pointer-events: none;
  display: flex;
  align-items: center;
  gap: 10px;
  width: max-content;
  max-width: min(640px, calc(100vw - 48px));
  padding: 12px 16px;
  border-radius: var(--dsh-notes-radius-lg);
  background: var(--dsw-alias-toast-bg, var(--dsw-alias-bg-overlay));
  color: var(--dsw-alias-toast-label, var(--dsw-alias-label-primary));
  font-size: var(--dsh-notes-font-lg);
  line-height: var(--dsh-notes-lh-lg);
  box-shadow: var(--dsw-shadow-lv3, 0 12px 32px rgba(0, 0, 0, 0.2));
  animation: dsh-notes-fade-in 160ms ease-out;
}

/* ---------------- 文件名搜索 ---------------- */
/* 夹在置顶区与文件树之间。下拉用绝对定位浮在树上方，不挤动树的布局。 */
.dsh-notes__search {
  position: relative;
  /* 必须在文件树之上：下拉是绝对定位的浮层，而树在 DOM 里排在后面，
     不给这里抬层级的话，树会画在浮层上面 —— 表现为「候选条目被树压着、
     两层文字重叠」。 */
  z-index: 5;
  padding: 6px 10px 2px;
  flex: 0 0 auto;
}
.dsh-notes__search-field {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 8px;
  border: 0.5px solid var(--dsw-alias-border-l4);
  border-radius: var(--dsh-notes-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-tertiary);
  transition: border-color var(--dsh-notes-dur-fast) var(--dsh-notes-ease);
}
.dsh-notes__search-field:focus-within {
  border-color: var(--dsw-alias-state-business-primary);
}
.dsh-notes__search-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: var(--dsh-notes-font-body);
  line-height: var(--dsh-notes-lh-body);
}
.dsh-notes__search-input::placeholder {
  color: var(--dsw-alias-label-tertiary);
}
.dsh-notes__search-clear {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-notes__search-clear:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
}
.dsh-notes__search-list {
  position: absolute;
  z-index: 1100;
  left: 10px;
  right: 10px;
  top: 40px;
  max-height: 260px;
  overflow-y: auto;
  padding: 4px;
  border: 0;
  border-radius: var(--dsh-notes-radius-lg);
  background: var(--dsh-notes-menu-bg);
  -webkit-backdrop-filter: var(--dsh-notes-menu-blur);
  backdrop-filter: var(--dsh-notes-menu-blur);
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
  box-shadow: var(--dsh-notes-elevation);
}
.dsh-notes__search-item {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 34px;
  padding: 6px 8px;
  border: none;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: var(--dsh-notes-font-body);
  line-height: var(--dsh-notes-lh-body);
  text-align: left;
  cursor: pointer;
}
.dsh-notes__search-item--on {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-notes__search-ic {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  color: var(--dsw-alias-label-secondary);
}
.dsh-notes__search-name {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-notes__search-dir {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dsw-alias-label-tertiary);
  font-size: var(--dsh-notes-font-caption);
  line-height: var(--dsh-notes-lh-caption);
}
.dsh-notes__search-tip {
  padding: 8px 6px;
  color: var(--dsw-alias-label-tertiary);
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  text-align: center;
}
.dsh-notes__search-tip--error {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-notes__search-tip--action {
  display: block;
  width: 100%;
  margin: 0;
  border: none;
  background: transparent;
  font: inherit;
  cursor: pointer;
}

/* ---------------- 文件树 ---------------- */
/* 文件树的标题行：左边是分组名，右边是可见范围开关。
   放在这里而不是顶部工具栏，是因为它管的就是「这棵树显示什么」。 */
.dsh-notes__treehead {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px 2px;
}
.dsh-notes__treehead-label {
  flex: 1;
  min-width: 0;
  font-size: var(--dsh-notes-font-caption);
  font-weight: 500;
  letter-spacing: .3px;
  color: var(--dsw-alias-label-secondary);
}
/* 可见范围切换：做成一个小胶囊，两种状态一眼可辨 */
.dsh-notes__vis {
  flex: 0 0 auto;
  height: 22px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l3);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: var(--dsh-notes-font-caption);
  line-height: var(--dsh-notes-lh-caption);
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-notes__vis:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
}

/* 树操作按钮（定位 / 全部展开 / 全部收起）：方形图标按钮，
   与右侧的「可编辑 / 全部」文字胶囊并排但更紧凑。 */
.dsh-notes__treebtn {
  flex: 0 0 auto;
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-notes__treebtn:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
}
.dsh-notes__treebtn:disabled {
  opacity: .4;
  cursor: default;
}

/* 点刷新后的旋转反馈：让「重新读取」这个动作看得见。
   减少动态效果模式下不动画，避免对前庭敏感用户造成不适。 */
.dsh-notes__treebtn--spin svg {
  animation: dsh-notes-spin .48s ease-in-out;
}
@keyframes dsh-notes-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-notes__treebtn--spin svg {
    animation: none;
  }
}

/* 定位到文件后的短暂高亮：与 hover/active 区分开，用品牌色描边闪一下 */
.dsh-notes__node--located {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent);
  outline: 1px solid var(--dsw-alias-brand-primary);
  outline-offset: -1px;
}

.dsh-notes__tree { flex: 1; min-height: 0; overflow: auto; padding: 10px 8px 12px; }
/* 树里的分组标题（文件夹 / 根目录文件）：
   比正文小一档、加粗、次要色，起到分隔作用但不抢视线。 */
.dsh-notes__group {
  padding: 10px 8px 4px;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: .3px;
  color: var(--dsw-alias-label-secondary);
}
/* 第一组不需要上间距（置顶区已经给了分隔线） */
.dsh-notes__tree > .dsh-notes__group:first-child { padding-top: 2px; }
.dsh-notes__node {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 6px;
  border-radius: var(--dsh-notes-radius-sm);
  font-size: 13px;
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
  user-select: none;
}
.dsh-notes__node:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-notes__node--active {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, transparent);
  color: var(--dsw-alias-brand-primary);
  font-weight: 500;
}
.dsh-notes__node--muted { color: var(--dsw-alias-label-secondary); cursor: default; }
.dsh-notes__node--muted:hover { background: transparent; }
.dsh-notes__caret {
  flex: 0 0 12px;
  display: grid;
  place-items: center;
  color: var(--dsw-alias-label-secondary);
  transition: transform .12s ease;
}
.dsh-notes__caret--open { transform: rotate(90deg); }
.dsh-notes__label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* 行内重命名输入框：替换掉那一行的文件名标签。
   宽度要跟着行走（flex:1），否则长文件名会被输入框截断、看不见自己在改什么。
   边框走品牌色，一眼能看出「这一行正在编辑」。 */
.dsh-notes__rename {
  flex: 1;
  min-width: 0;
  height: 22px;
  padding: 0 4px;
  border: 0.5px solid var(--dsw-alias-state-business-primary);
  border-radius: var(--dsh-notes-radius-xs);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  outline: none;
  user-select: text;
}
.dsh-notes__pinmark {
  flex: 0 0 16px;
  height: 16px;
  display: grid;
  place-items: center;
  border-radius: var(--dsh-notes-radius-xs);
  opacity: 0;
  color: var(--dsw-alias-label-secondary);
}
.dsh-notes__node:hover .dsh-notes__pinmark { opacity: 1; }
.dsh-notes__pinmark--on { opacity: 1; color: var(--dsw-alias-brand-primary); }
.dsh-notes__pinmark:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-notes__children { margin-left: 11px; border-left: 1px solid var(--dsw-alias-border-l1); padding-left: 2px; }
.dsh-notes__tree-msg { padding: 6px 10px; font-size: 12px; color: var(--dsw-alias-label-secondary); line-height: 1.5; }

/* ---------------- 右侧：tab 栏 + 内容 ---------------- */
.dsh-notes__right { flex: 1; min-width: 0; display: flex; flex-direction: column; }

/* tab 栏外层：负责整条的高度、底边与固定区布局。
   真正的标签滚动交给里面的 .dsh-notes__tabs，这样右侧的「下拉尖头 + 新建」
   可以固定不动，不会被标签一起滚走。 */
.dsh-notes__tabsbar {
  flex: 0 0 38px;
  height: 38px;
  /* 下拉面板以这条栏为定位基准（top:100% 即紧贴栏下沿）。 */
  position: relative;
  /* 必须 border-box：默认 content-box 会让 flex-basis/height 只约束内容盒，
     再加 padding-top:6px 后整条实际高 44px，标签贴底居中就落到 28px 处；
     而左栏文件夹按钮中心在 22px，两者差 6px，看起来就不在同一行。
     改成 border-box 后内容盒 32px，标签正好铺满，中心与文件夹按钮对齐。 */
  box-sizing: border-box;
  display: flex;
  align-items: flex-end;
  padding: 6px 8px 0;
  /* tab 栏不需要为交通灯让位：它位于左栏右侧，起点早就越过了交通灯
     （交通灯只到 x≈68）。这里若再加 clearance 内边距，就是二次内缩 ——
     会在左栏和第一个标签之间凭空多出一段空白。
     顶部让位已由面板的 padding-top 统一处理，左栏顶边与 tab 栏顶边因此对齐。 */
  padding-left: 8px;
  /* 底边通栏，视觉上才连贯。 */
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}

.dsh-notes__tabs {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: flex-end;
  gap: 2px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}
.dsh-notes__tabs::-webkit-scrollbar { height: 0; }

/* 多行标签：只在用户把最大行数设为 2..5 时启用。
   固定容量网格：列数 × 最大行数就是能显示的标签上限，放不下的只进溢出菜单。
   容器不滚动、不裁切，所以「2 行」就是最多两行高度，绝不会在内部滚出第三行。 */
.dsh-notes__tabsbar--multirow {
  flex: 0 0 auto;
  height: auto;
  min-height: 38px;
  align-items: flex-start;
}
.dsh-notes__tabs--multirow {
  flex-wrap: nowrap;
  align-items: flex-start;
  gap: 2px;
  overflow: visible;
}
.dsh-notes__tabs--multirow > .dsh-notes__tab-add {
  margin-top: 2px;
  margin-bottom: 0;
}
.dsh-notes__tabgrid {
  flex: 1 1 0;
  min-width: 0;
  display: grid;
  grid-auto-rows: 32px;
  align-content: start;
  justify-content: start;
  gap: 2px;
}
.dsh-notes__tabgrid .dsh-notes__tab {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  max-width: none;
  height: 32px;
  border-radius: var(--dsh-notes-radius-sm);
}
.dsh-notes__tabgrid .dsh-notes__tab--active {
  background: var(--dsw-alias-interactive-bg-hover);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-state-business-primary);
}
.dsh-notes__tabgrid .dsh-notes__tab--shown {
  background: var(--dsw-alias-bg-layer-1);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l2);
}
.dsh-notes__tabgrid .dsh-notes__tab--active::after { display: none; }
/* 右侧工具在任意行数下都固定在第一行，不随标签行数上下浮动。 */
.dsh-notes__tabsbar--multirow .dsh-notes__tabsend {
  align-items: flex-start;
  height: 32px;
}
.dsh-notes__tabsbar--multirow .dsh-notes__tabsend > button {
  margin-top: 2px;
  margin-bottom: 0;
}

/* 右侧固定区：下拉尖头与新建按钮，始终贴在栏右端 */
.dsh-notes__tabsend {
  flex: 0 0 auto;
  display: flex;
  align-items: flex-end;
  gap: 2px;
  padding-left: 4px;
}

/* 溢出下拉的尖头：与新建按钮同尺寸，风格一致 */
.dsh-notes__tab-more {
  flex: 0 0 28px;
  width: 28px; height: 28px;
  margin-bottom: 2px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.dsh-notes__tab-more:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }

/* 下拉面板：右对齐挂在 tab 栏下方 */
.dsh-notes__tablist {
  position: absolute;
  top: 100%;
  right: 8px;
  z-index: 70;
  min-width: 220px;
  max-width: 340px;
  max-height: 320px;
  overflow-y: auto;
  padding: 4px;
  border: 0;
  border-radius: var(--dsh-notes-radius-lg);
  background: var(--dsh-notes-menu-bg);
  -webkit-backdrop-filter: var(--dsh-notes-menu-blur);
  backdrop-filter: var(--dsh-notes-menu-blur);
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
  box-shadow: var(--dsh-notes-elevation);
}
.dsh-notes__tablist-head {
  padding: 6px 8px 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  font-weight: 500;
  user-select: none;
}
.dsh-notes__tablist-item {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  height: 34px;
  padding: 0 6px 0 8px;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: var(--dsh-notes-font-body);
  line-height: var(--dsh-notes-lh-body);
  text-align: left;
  cursor: pointer;
}
.dsh-notes__tablist-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-notes__tablist-item--active {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, transparent);
  color: var(--dsw-alias-brand-primary);
  font-weight: 500;
}
/* 下拉里的关闭按钮常显：这是列表，没有 hover 才出现的余地 */
.dsh-notes__tablist-item .dsh-notes__tab-x { visibility: visible; }
.dsh-notes__tablist-item .dsh-notes__dot { grid-area: auto; width: auto; height: auto; flex: 0 0 auto; }

/* 下拉的点击遮罩：点空白处收起。不能用 .dsh-notes__menu-mask 的深色，
   那会像弹了个对话框；这里只要一个透明的点击层。 */
.dsh-notes__menu-mask {
  position: fixed;
  inset: 0;
  z-index: 69;
  background: transparent;
}

.dsh-notes__tab {
  position: relative;
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 104px;
  max-width: 190px;
  height: 32px;
  padding: 0 6px 0 10px;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm) var(--dsh-notes-radius-sm) 0 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.dsh-notes__tab:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dsh-notes__tab--active {
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-notes__tab--active::after {
  content: "";
  position: absolute;
  left: 8px; right: 8px; bottom: 0;
  height: 2px;
  border-radius: 2px 2px 0 0;
  background: var(--dsw-alias-brand-primary);
}
/* 双栏时另一栏正在显示的标签：次级标识，区别于当前聚焦标签的强高亮。 */
.dsh-notes__tab--shown {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dsh-notes__tab-ic { flex: 0 0 14px; display: grid; place-items: center; }
.dsh-notes__tab-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* 尾部槽位：圆点与关闭按钮叠在同一格，避免切换时文字抖动 */
.dsh-notes__tabend {
  position: relative;
  flex: 0 0 16px;
  height: 16px;
  display: grid;
  place-items: center;
}
.dsh-notes__tab-x {
  grid-area: 1 / 1;
  width: 16px; height: 16px;
  display: grid;
  place-items: center;
  border-radius: var(--dsh-notes-radius-xs);
  color: var(--dsw-alias-label-secondary);
}
.dsh-notes__tab-x:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dsh-notes__tab-x--idle { visibility: hidden; }
.dsh-notes__tab:hover .dsh-notes__tab-x--idle { visibility: visible; }
/* 未保存：圆点默认显示，hover 时让位给关闭按钮 */
.dsh-notes__dot {
  grid-area: 1 / 1;
  width: 16px; height: 16px;
  display: grid;
  place-items: center;
}
.dsh-notes__dot::before {
  content: "";
  width: 6px; height: 6px;
  border-radius: 50%;
  background: var(--dsw-alias-brand-primary);
}
.dsh-notes__tab:hover .dsh-notes__dot { visibility: hidden; }
.dsh-notes__tab-x--dirty { visibility: hidden; }
.dsh-notes__tab:hover .dsh-notes__tab-x--dirty { visibility: visible; }

.dsh-notes__tab-add {
  flex: 0 0 28px;
  width: 28px; height: 28px;
  margin-bottom: 2px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.dsh-notes__tab-add:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dsh-notes__tab-add:focus-visible {
  outline: var(--dsh-notes-focus-width) solid var(--dsh-notes-focus-color);
  outline-offset: -2px;
}
.dsh-notes__tab-tool--on {
  background: var(--dsw-alias-interactive-bg-hover);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-state-business-primary);
  color: var(--dsw-alias-label-primary);
}

/* ---------------- 文档头 ---------------- */
.dsh-notes__dochead {
  /* 高度跟随内容：官方分段控件 36px + 上下 4px = 44px。
     旧写法写死 30px，换成官方尺寸的按钮/分段控件后会溢出压到正文第一行。 */
  flex: 0 0 auto;
  min-height: var(--dsh-notes-dochead-h);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  color: var(--dsw-alias-label-secondary);
}
.dsh-notes__dochead > * { flex-shrink: 0; }
.dsh-notes__dochead > .dsh-notes__docpath { flex: 1 1 auto; min-width: 0; }
.dsh-notes__dochead > .dsh-notes__segmented { flex: 0 0 auto; }
/* 文档头里的纯图标按钮（查找）：与文字按钮同高，但只占 22px 宽。
   图标用 currentColor，随主题走，不需要单独配色。 */
.dsh-notes__iconbtn {
  flex: 0 0 auto;
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-notes__iconbtn:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
}
.dsh-notes__iconbtn[aria-expanded="true"] {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}

.dsh-notes__docpath {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 11px;
}
/* 按钮：对齐官方 ui-primitives 的 Button 规格（sm 28px / md 36px，radius-sm/md）。
   默认走官方 outline 的写法：发丝描边用 inset box-shadow，不占布局。 */
.dsh-notes__btn {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l3);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  cursor: pointer;
  transition: background var(--dsh-notes-dur-fast) var(--dsh-notes-ease);
}
@media (hover: hover) {
  .dsh-notes__btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
}
.dsh-notes__btn:active:not(:disabled) { background: var(--dsw-alias-interactive-bg-active, var(--dsw-alias-interactive-bg-hover)); }
.dsh-notes__btn:disabled { cursor: not-allowed; opacity: .4; }
/* 对话框里的动作按钮用官方 md 尺寸：36 高、14/22 字、radius-md。 */
.dsh-notes__btn--md {
  height: 36px;
  padding: 0 14px;
  border-radius: var(--dsh-notes-radius-md);
  font-size: var(--dsh-notes-font-lg);
  line-height: var(--dsh-notes-lh-lg);
}
/* 主按钮：用官方配对 token。--dsw-alias-brand-primary 是反色语义，
   不能拿来当文字底色，也不能把前景写死 #fff（暗色主题会白压白）。 */
.dsh-notes__btn--primary {
  box-shadow: none;
  background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
  font-weight: 500;
}
@media (hover: hover) {
  .dsh-notes__btn--primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
}

/* 悬停提示：自绘气泡（原生 title 延迟 0.5 秒以上，Electron 里还常常不弹）。
   fixed 定位，不参与布局；用等宽字体，长路径读起来更清楚。 */
.dsh-notes__tip {
  position: fixed;
  /* 层级按官方四档：100 内联 / 1000 Modal / 1100 菜单与 Portal 提示 / 1101 子菜单。 */
  z-index: 1100;
  box-sizing: border-box;
  max-width: min(50vw, calc(100vw - 24px));
  padding: 3px 7px;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  background: var(--dsw-alias-tooltip-bg, var(--dsw-alias-bg-overlay));
  color: var(--dsw-alias-tooltip-label, var(--dsw-alias-label-primary));
  font-size: var(--dsh-notes-font-body);
  line-height: var(--dsh-notes-lh-body);
  overflow-wrap: anywhere;
  white-space: pre-line;
  pointer-events: none;
  animation: dsh-notes-fade-in 150ms var(--dsh-notes-ease);
}

/* ---------------- Mermaid 图表 ----------------
   由 MarkdownView 的 renderCode 委托接管 mermaid 围栏；容器放在官方 fenceSeat
   里，所以不需要外边距。颜色由 Mermaid 自己按主题生成，这里只提供中性底与溢出处理。 */
.dsh-notes__mermaid {
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: var(--dsh-notes-gap-md);
  border-radius: var(--dsh-notes-radius-md);
  background: var(--dsw-alias-bg-layer-1);
}
.dsh-notes__mermaid svg {
  display: block;
  max-width: 100%;
  height: auto;
}
.dsh-notes__mermaid--loading {
  justify-content: flex-start;
  min-height: 44px;
  color: var(--dsw-alias-label-tertiary);
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
}
.dsh-notes__mermaid--error {
  flex-direction: column;
  align-items: stretch;
  gap: var(--dsh-notes-gap-sm);
}
.dsh-notes__mermaid-msg {
  color: var(--dsw-alias-state-error-primary);
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  overflow-wrap: anywhere;
}
.dsh-notes__mermaid-source {
  margin: 0;
  overflow-x: auto;
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: var(--dsh-notes-font-caption);
  line-height: var(--dsh-notes-lh-caption);
  color: var(--dsw-alias-label-secondary);
  white-space: pre;
}

/* ---------------- 编辑区 ---------------- */

/* 文档头 + 正文 + 状态栏 的定位容器：查找条以它为基准浮起，
   这样不用把标签栏的高度算进来（那 38px 在本组件之外）。 */
.dsh-notes__editorwrap {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/* ---------------- 左右双栏阅读 ----------------
   两个 EditorPane 的根节点用 display:contents 拆掉自己的盒子，让子元素直接参与
   外层网格：聚焦栏提供唯一可见的公共文档头（第1行通栏）、公共底栏（第3行通栏），
   两栏正文并排在第2行。非聚焦栏不渲染 outline / 查找条，文档头与底栏虽保留在
   网格中以固定行高，但用 visibility 隐藏、不接收交互，因此界面上仍只有一份
   公共按钮；尤其当聚焦栏为空时，有文档的一侧仍撑着首尾两行，正文不会上下跳动。 */
.dsh-notes__splitreader {
  position: relative;
  flex: 1;
  min-height: 0;
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto;
}
.dsh-notes__splitreader > .dsh-notes__editorwrap { display: contents; }
.dsh-notes__splitreader .dsh-notes__dochead { grid-column: 1 / -1; grid-row: 1; }
.dsh-notes__splitreader .dsh-notes__body { grid-row: 2; min-width: 0; min-height: 0; }
.dsh-notes__splitreader .dsh-notes__editorwrap--pane-0 .dsh-notes__body { grid-column: 1; }
.dsh-notes__splitreader .dsh-notes__editorwrap--pane-1 .dsh-notes__body {
  grid-column: 2;
  border-left: 1px solid var(--dsw-alias-border-l1);
}
.dsh-notes__splitreader .dsh-notes__statusbar { grid-column: 1 / -1; grid-row: 3; }
/* 非聚焦栏用于占位的公共栏：保留在网格流里撑住行高，但不绘制、不参与命中与无障碍树。 */
.dsh-notes__chrome--inactive {
  visibility: hidden;
  pointer-events: none;
}
/* 聚焦栏顶部一条状态色细线；不改变高度和正文排版。 */
.dsh-notes__splitreader .dsh-notes__editorwrap--focused .dsh-notes__body {
  box-shadow: inset 0 2px 0 var(--dsw-alias-state-business-primary);
}
.dsh-notes__splitempty {
  grid-row: 2;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--dsh-notes-gap-sm);
  padding: 32px;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-tertiary);
  text-align: center;
  cursor: pointer;
  user-select: none;
}
.dsh-notes__splitempty--left { grid-column: 1; }
.dsh-notes__splitempty--right {
  grid-column: 2;
  border-left: 1px solid var(--dsw-alias-border-l1);
}
.dsh-notes__splitempty--focused {
  box-shadow: inset 0 2px 0 var(--dsw-alias-state-business-primary);
}
.dsh-notes__splitempty:focus-visible {
  outline: var(--dsh-notes-focus-width) solid var(--dsh-notes-focus-color);
  outline-offset: -2px;
}
.dsh-notes__splitempty-title {
  color: var(--dsw-alias-label-secondary);
  font-size: var(--dsh-notes-font-body);
  line-height: var(--dsh-notes-lh-body);
  font-weight: 500;
}
.dsh-notes__splitempty p {
  margin: 0;
  max-width: 320px;
  color: var(--dsw-alias-label-tertiary);
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
}

.dsh-notes__body { flex: 1; min-height: 0; display: flex; }

/* 底部状态栏：文档统计与换行快捷开关。
   至少 36px 高，给官方 28px 小按钮（radius 8、12/18 字）留足上下呼吸位；
   右侧多留 70px：DSH 自己在窗口右下角有一颗悬浮圆形指示器，不留白会把统计文字盖住。 */
.dsh-notes__statusbar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  box-sizing: border-box;
  min-height: 36px;
  padding: 4px 70px 4px 14px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
  user-select: none;
}
/* 换行快捷按钮直接复用 .dsh-notes__btn 的官方规格，只调整底栏里的颜色与选中态。 */
.dsh-notes__statuswrap {
  flex: none;
  color: var(--dsw-alias-label-secondary);
}
.dsh-notes__statuswrap[aria-pressed='true'] {
  background: var(--dsw-alias-interactive-bg-hover);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-state-business-primary);
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
/* 文档统计按钮：平时像一段可点的次要文字，悬停/聚焦才浮出底色；
   不直接改掉指标值，因此没有危险色。数字使用等宽数字防止跳动。 */
.dsh-notes__statusstat {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: pointer;
  transition: background var(--dsh-notes-dur-fast) var(--dsh-notes-ease), color var(--dsh-notes-dur-fast) var(--dsh-notes-ease);
}
@media (hover: hover) {
  .dsh-notes__statusstat:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-secondary);
  }
}
.dsh-notes__statusstat:active {
  background: var(--dsw-alias-interactive-bg-active, var(--dsw-alias-interactive-bg-hover));
}

/* 查找条：正好盖住文档头那一行。
   三种放法都试过：贴右上角显得挤在角落、居中会压住正文中间、浮在正文顶部会挡
   第一段。文档头本来就是一条工具栏，让它暂时变成查找栏，既不遮正文也不偏，
   位置还固定 —— 关闭后原样恢复。 */
.dsh-notes__findbar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: var(--dsh-notes-dochead-h);
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-module-platform);
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  color: var(--dsw-alias-label-secondary);
}
.dsh-notes__findinput {
  flex: 1;
  min-width: 0;
  height: 32px;
  padding: 0 8px;
  border: 0.5px solid var(--dsw-alias-border-l4);
  border-radius: var(--dsh-notes-radius-md);
  outline: none;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: var(--dsh-notes-font-body);
  line-height: var(--dsh-notes-lh-body);
  transition: border-color var(--dsh-notes-dur-fast) var(--dsh-notes-ease);
}
.dsh-notes__findinput:focus { border-color: var(--dsw-alias-state-business-primary); }
.dsh-notes__findinput::placeholder { color: var(--dsw-alias-label-tertiary); }
.dsh-notes__findcount {
  flex: 0 0 auto;
  min-width: 52px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.dsh-notes__findbtn {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  line-height: 1;
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-notes__findbtn:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
}
/* 窄容器下把查找条收窄，别顶到边线 */
.dsh-notes--narrow .dsh-notes__findbar { padding: 0 10px; }

/* 预览区的匹配底色：用 CSS Custom Highlight API 上色，不改 DOM
   （往 MarkdownText 的节点里插标记会破坏 React 对节点的所有权）。
   半透明黄在明暗两套主题下都看得见，不需要分别定义。 */
::highlight(dsh-notes-find) { background-color: rgba(255, 193, 7, 0.3); }
::highlight(dsh-notes-find-active) { background-color: rgba(255, 152, 0, 0.62); }
.dsh-notes__pane {
  position: relative;   /* 查找命中块以它为基准绝对定位 */
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.dsh-notes__pane + .dsh-notes__pane { border-left: 1px solid var(--dsw-alias-border-l1); }


/* 单栏模式（仅编辑 / 仅预览）：唯一的面板占满宽度，不留分栏边线 */
.dsh-notes__body--single .dsh-notes__pane { flex: 1 1 auto; }

/* ---------------- 大纲栏 ----------------
   常驻内容区最右，216px。与正文区用左边线 + 浅底区分开：
   它是「导航」而不是「内容」，视觉上必须退后一层。 */

.dsh-notes__outline {
  flex: 0 0 216px;
  width: 216px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  overflow: hidden;
}

.dsh-notes__outline-head {
  flex: 0 0 auto;
  padding: 9px 10px 7px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
  letter-spacing: 0.04em;
}

.dsh-notes__outline-list {
  flex: 1 1 auto;
  min-height: 0;
  margin: 0;
  padding: 4px 0 12px;
  list-style: none;
  overflow-y: auto;
  /* 滚到大纲底部时不要把滚动传给正文，否则读者会莫名其妙地跟着跳 */
  overscroll-behavior: contain;
}

.dsh-notes__outline-item {
  display: block;
  width: 100%;
  box-sizing: border-box;
  /* 左侧 2px 是层级指示线的位置；实际左内边距由行内 style 按层级覆盖 */
  padding: 4px 10px 4px 8px;
  border: none;
  border-left: 2px solid transparent;
  background: none;
  color: var(--dsw-alias-label-secondary);
  font-family: inherit;
  font-size: 12px;
  line-height: 17px;
  text-align: left;
  cursor: pointer;
}

/* 标题文本单独套一层做两行截断。
   不直接写在 button 上：button 的匿名内容框在 Chromium 下对 line-clamp
   支持不稳，套 span 才靠得住。单行 216px 只够十来个汉字，中文标题常被
   切成半句话；两行基本够用，且不依赖悬停（触控板/慢速鼠标都别扭）。 */
.dsh-notes__outline-text {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  white-space: normal;
  overflow: hidden;
  /* 折行优先在词间断，长英文串/URL 允许硬断，避免撑出边界 */
  overflow-wrap: anywhere;
}
.dsh-notes__outline-item:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dsh-notes__outline-item:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}
/* 当前阅读位置：左侧色条 + 提亮，位置一眼可见 */
.dsh-notes__outline-item--active {
  border-left-color: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}

/* 层级用字号递进表达，缩进交给行内 style（每级 10px） */
.dsh-notes__outline-item[data-level='1'] {
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  font-weight: 500;
}
.dsh-notes__outline-item[data-level='4'],
.dsh-notes__outline-item[data-level='5'],
.dsh-notes__outline-item[data-level='6'] {
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary);
}

/* 极窄容器（<560px）下大纲整块不出现 —— 连按钮一起。
   注意：这是唯一的「看不见」情况，只在窗口窄到正文本身都难读时发生；
   正常宽度下按钮一定在，不会被宽度悄悄藏掉。 */
.dsh-notes--narrow .dsh-notes__outline,
.dsh-notes--narrow .dsh-notes__btn--outline {
  display: none;
}

/* 文档头里「大纲」按钮的开启态 */
.dsh-notes__btn--on {
  box-shadow: inset 0 0 0 1px var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-brand-primary);
}

/* 分段选择器：本地组件，几何与官方 SegmentedControl 一致，语义改为 radio。 */
.dsh-notes__segmented { flex: 0 0 auto; }
.dsh-notes__segmentcontrol {
  position: relative;
  display: inline-grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 2px;
  padding: 4px;
  border-radius: var(--dsh-notes-radius-md);
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-notes__segmentcontrol-indicator {
  position: absolute;
  top: 4px;
  left: 4px;
  width: calc((100% - 8px - 2px * (var(--dsh-notes-segment-count) - 1)) / var(--dsh-notes-segment-count));
  height: calc(100% - 8px);
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
  box-shadow: var(--dsh-notes-elevation-soft);
  transform: translateX(calc(var(--dsh-notes-segment-index) * (100% + 2px)));
  transition: transform 160ms ease;
  pointer-events: none;
}
.dsh-notes__segmentcontrol-tab {
  box-sizing: border-box;
  position: relative;
  z-index: 1;
  height: 28px;
  padding: 0 16px;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: var(--dsh-notes-font-body);
  line-height: 20px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: color 120ms ease;
}
.dsh-notes__segmentcontrol-tab[aria-checked='true'] {
  color: var(--dsw-alias-label-primary);
}
@media (hover: hover) {
  .dsh-notes__segmentcontrol-tab:hover:not(:disabled) {
    color: var(--dsw-alias-label-primary);
  }
}
.dsh-notes__segmentcontrol-tab:disabled {
  cursor: default;
  opacity: 0.4;
}
.dsh-notes__segmentcontrol-tab:focus-visible {
  outline: var(--dsh-notes-focus-width) solid var(--dsh-notes-focus-color);
  outline-offset: -2px;
}
@media (prefers-reduced-motion: reduce) {
  .dsh-notes__segmentcontrol-indicator,
  .dsh-notes__segmentcontrol-tab {
    transition: none;
  }
}
/* 文档头空间比设置弹窗窄：沿用之前 12px 字号，与相邻的 12px 按钮一致。 */
.dsh-notes__dochead .dsh-notes__segmentcontrol-tab { font-size: var(--dsh-notes-font-sm); }

/* 本地文件类型图标：保留官方分类色，不依赖宿主图标组件。 */
.dsh-notes__fileglyph {
  flex: none;
  color: var(--dsw-static-neutral-bluish-300, var(--dsw-alias-label-tertiary));
}
.dsh-notes__fileglyph--code,
.dsh-notes__fileglyph--markdown,
.dsh-notes__fileglyph--image {
  color: var(--dsw-static-deepseek-500, var(--dsw-alias-state-business-primary));
}

/* 宿主 Markdown 能力意外缺失时的纯文本兜底；正常路径不会显示。 */
.dsh-notes__markdown-fallback {
  margin: 0;
  padding: 12px;
  overflow: auto;
  color: var(--dsw-alias-label-primary);
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

/* ---------------- 窄容器适配 ----------------
   面板被压窄时（窗口小 / 右侧栏被拉宽），左右分栏会让每栏只剩一两百像素、
   中文被逐字折断，所以改为上下堆叠：编辑在上、预览在下，各占一半高度。
   左侧文件夹栏的收放由 JS 按同一个断点控制。 */
.dsh-notes--narrow .dsh-notes__body { flex-direction: column; }
.dsh-notes--narrow .dsh-notes__pane { min-height: 120px; }
.dsh-notes--narrow .dsh-notes__pane + .dsh-notes__pane {
  border-left: 0;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
/* 窄容器下置顶改为单列：两列时每个胶囊只剩 ~100px，
   中文名会被截成两三个字，单列反而更好认。 */
.dsh-notes--narrow .dsh-notes__pins--two { grid-template-columns: 1fr; }

/* 窄容器下缩一缩内边距，把宽度尽量留给正文。
   这里同样保持「顶部 padding 为 0」——原因见 .dsh-notes__preview 的注释，
   否则窄窗下代码块工具条一样会悬空。 */
.dsh-notes--narrow .dsh-notes__editor {
  /* 右内边距记成变量：折行模式要从中扣掉滚动条宽度（见下一条规则）。 */
  --dsh-notes-pad-right: 16px;
  padding: 14px 16px 40px;
}
.dsh-notes--narrow .dsh-notes__preview { padding: 0 16px 40px; }
/* 窄容器下左右边距只有 16px，行号列必须跟着收窄，否则整块左移超过边距、
   行号会被切到可视区外。 */
.dsh-notes--narrow .dsh-notes__codecolor { --dsh-notes-gutter: 16px; }
.dsh-notes--narrow .dsh-notes__preview > *:first-child { margin-top: 14px; }

/* 窄容器下左栏不渲染，贴着窗口左上角的就是阅读区，此时改由它承担避让：
   没有左栏挡在交通灯前面，tab 栏会直接落到控件底下。 */
.dsh-notes--narrow .dsh-notes__right { padding-top: var(--dsh-notes-sidebar-extra); }

.dsh-notes__editor {
  flex: 1;
  min-height: 0;
  width: 100%;
  /* 必须 border-box：DSH 的 base.css 没有全局 box-sizing reset，默认 content-box
     会让 width:100% 之外再叠加 30+30 的左右内边距，textarea 因此比所在栏宽出
     60px，它自己的原生滚动条被挤出栏外，压在右侧预览正文上 —— 看起来像"两个
     界面叠在一起"，而且在编辑栏右缘下拉时其实拖到的是预览栏的滚动条。
     预览栏靠 flex 撑开、没有显式 width，不受影响，但为一致性也一并声明。 */
  box-sizing: border-box;
  padding: 22px 30px 60px;
  /* 右内边距的基准值。折行模式要用它减去滚动条宽度 —— 见 .dsh-notes__editor--wrap。
     抽成变量是为了窄容器（16px）时不用再写一遍补偿公式。 */
  --dsh-notes-pad-right: 30px;
  border: 0;
  outline: none;
  resize: none;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 13px;
  line-height: 1.75;
  tab-size: 2;
  /* 不折行时的断行规则：**显式写死**，不依赖浏览器默认值。
     useFind 折行测量要逐项复制下面几条（见 measureWrappedHits），任何一项
     跟着环境变（父级 word-break、UA 样式的 hyphens），镜像层就会在另一个字
     处折行，后面整段色块一起偏位。 */
  white-space: pre;
  overflow-wrap: normal;
  word-break: normal;
  line-break: normal;
}

/* 自动换行（对应 wrap="soft"）。
   规则按 CSS Text / UAX #14 的通用做法，每条都有原因，不要随手简化：
   · white-space: pre-wrap —— 保留空格、制表符和用户自己的换行，同时放不下
     时折行。写 pre 会横向溢出、写 normal 会把连续空格压成一个，都不行。
   · overflow-wrap: break-word —— 长 URL、无空白的长串、连续英文也能断开。
     不加这条，一条超长链接照样把整行顶出可视区，等于没开换行。
   · word-break: normal —— **绝不能**用 break-all：那会把英文单词从中间切开
     （"exa / mple"），读起来比横向滚动更糟。
   · line-break: normal —— 中日文禁则处理：行首不放 。，）」】 等闭合标点，
     行尾不留 「（【 等开启标点，由浏览器按 UAX #14 断行规则处理。
   · hyphens: manual —— 不自动加连字符：中文用不上，英文里加了也偏离原文。
   这几条同时是 useFind 镜像层的排版前提，改这里要同步 measureWrappedHits。 */
.dsh-notes__editor.dsh-notes__editor--wrap {
  white-space: pre-wrap;
  overflow-wrap: break-word;
  word-break: normal;
  line-break: normal;
  hyphens: manual;
  /*
   * 折行时把垂直滚动条占掉的宽度从右内边距里扣回来。
   *
   * 折行后文字宽度 = clientWidth − 左右内边距，而 clientWidth 里已经被垂直
   * 滚动条吃掉一条（macOS 悬浮式滚动条不占位，Windows 等平台占 15px 左右）。
   * 不补偿的话，左边留 30px、右边只剩 15px —— 每一段折行文字整体偏右，
   * 越到段末越明显。
   *
   * 宽度 CSS 拿不到，由 EditorPane 量出来写进 --dsh-notes-scrollbar
   * （悬浮滚动条环境里是 0，等于不改）。用 max() 兜底，防止某个环境里
   * 滚动条比内边距还宽时算出负数。
   */
  padding-right: max(0px, calc(var(--dsh-notes-pad-right, 30px) - var(--dsh-notes-scrollbar, 0px)));
}
.dsh-notes__preview {
  flex: 1;
  min-height: 0;
  overflow: auto;
  box-sizing: border-box;
  /* 顶部**不能**用 padding：代码块工具条（官方 CodeBlock 的 .bannerWrap）是
     position: sticky + top: 0，吸顶时贴的是滚动容器的 padding box 上沿。
     若容器带 padding-top，工具条就会停在 padding 下沿，上方留出一条空隙，
     视觉上「悬空」而不贴住阅读区顶边 —— 这正是之前的 bug。
     官方 ui-sidebar-documentpreview 的滚动容器同样是 padding: 0。
     顶部留白改由首个子元素的 margin 承担（见下一条规则），静止时观感不变。 */
  padding: 0 30px 60px;
}
/* 顶部留白：给首个子元素加 margin。用通配是因为 MarkdownText 的首个节点
   可能是段落、标题或列表，不固定；:first-child 保证只作用于第一个。 */
.dsh-notes__preview > *:first-child { margin-top: 22px; }

/* 标签拖动排序：拖动期间的视觉反馈，DOM 顺序不变、只改 order。 */
.dsh-notes__tab--dragging { cursor: grabbing; }
/* 被拖的那个标签半透明 + 轻微抬起，表示「正被拿着」。 */
.dsh-notes__tab--ghost {
  opacity: .55;
  box-shadow: var(--dsh-notes-elevation-soft);
}
/* 拖动期间整体禁掉文字选中，避免拖着拖着把标签名选蓝。 */
.dsh-notes__tabs--reordering { user-select: none; }

/* 文档头最左侧的「← 技能列表」：从技能打开的文件用它与普通笔记区分。 */
.dsh-notes__back {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 22px;
  padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;
}
.dsh-notes__back:hover {
  border-color: var(--dsw-alias-border-l2);
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}

/* 技能列表的分组标题：系统内置 / 我的技能。 */
.dsh-notes__skillgroup + .dsh-notes__skillgroup { margin-top: 14px; }
.dsh-notes__skillgroup-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px 6px;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: .02em;
  color: var(--dsw-alias-label-tertiary);
}
.dsh-notes__skillgroup-count {
  padding: 0 5px;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
  font-weight: 500;
}

/* ---------------- 代码染色 ---------------- */
/*
 * 【染色是「叠加」而不是「另一种显示方式」】
 *
 * 下面一层 CodeColorView 画出带颜色的文字，上面一层 textarea 的文字设为全透明，
 * 只保留光标和选区。两层共用同一套字号 / 行高 / 内边距 / 制表符宽度，
 * 所以彩色文字与光标位置严丝合缝 —— 开了染色照样能打字、选中、滚动、保存。
 *
 * 为什么不让 textarea 自己上色：textarea 只能显示纯文本，这是浏览器限制，
 * 没有别的办法。也不要改成 contenteditable —— 那会毁掉撤销、输入法和
 * ⌘S 那套现有逻辑。
 */
/* 查找命中层：叠在编辑栏上（textarea 内部无法着色）。
   配色与 Markdown 预览区一致 —— 全部匹配浅黄、当前那处深橙。
   色块用文档坐标，滚动时整层平移（.dsh-notes__findlayer 的 transform），
   逐个重算位置在大文件里会明显掉帧。 */
.dsh-notes__finds {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 6;
}
.dsh-notes__findlayer {
  position: absolute;
  inset: 0;
  will-change: transform;
}
.dsh-notes__findhit {
  position: absolute;
  border-radius: 2px;
  background: rgba(255, 193, 7, 0.28);
}
.dsh-notes__findhit--active {
  background: rgba(255, 152, 0, 0.62);
}

.dsh-notes__codewrap {
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
}
.dsh-notes__codepaint {
  position: absolute;
  inset: 0;
  /* 滚不滚动由上面的 textarea 事件驱动，这里只负责裁剪。 */
  overflow: hidden;
  /* 绝不能接收鼠标事件：否则会挡住编辑框的点击、拖选和光标定位。 */
  pointer-events: none;
}
/* 这一层由 JS 用 translate 平移来跟随编辑框滚动（见 EditorPane 的 onPaintScroll），
   自己**不能**滚动：两层各滚一份就会错位。 */
.dsh-notes__preview--paint {
  overflow: visible;
  will-change: transform;
}
.dsh-notes__editor--paint {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  /* 文字透明：颜色全由下面那层画。caret-color 必须给，否则光标也跟着透明。 */
  color: transparent;
  background: transparent;
  caret-color: var(--dsw-alias-label-primary);
  overflow: auto;
}
/* 选区底色要半透明：不透明的话会把下面的彩色文字整块盖住，
   选中一段就变成一片纯色，看不清选了什么。 */
.dsh-notes__editor--paint::selection {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, #4dabf7) 28%, transparent);
}
/* 输入法组字（打中文）期间：把文字显示回来，同时藏起着色层。
   否则组字中的候选字是透明的，等于闭着眼睛打字。 */
.dsh-notes__codewrap--composing .dsh-notes__codepaint {
  display: none;
}
.dsh-notes__codewrap--composing .dsh-notes__editor--paint {
  color: var(--dsw-alias-label-primary);
}
/*
 * 【自带色板】为什么需要它
 *
 * shiki 不写死颜色，它给每个 token 挂 color: var(--shiki-token-keyword)
 * 这类**引用**，真实色值由 DSH 主题插件注入的 shiki.css 提供。只要那个变量
 * 在运行环境里不存在，CSS 的 var() 就解析失败并**静默回落到继承色**（正文黑），
 * 不报错、不崩溃 —— 表现就是「只有个别 token 有颜色，其余全黑」。
 * 实测过：某环境里主题表只剩一个变量，于是 SQL 里只有反引号标识符显绿，
 * SELECT / WHERE / 字符串 / 数字全是黑的。
 *
 * 所以渲染时把颜色写成三级回落：
 *   var(--shiki-x, var(--dsh-notes-color-x, inherit))
 * 主题提供了就用主题色（明暗主题照常跟随），没提供就用下面这套自带色板。
 *
 * 这段变量只挂在本插件自己的根类上，**不定义、不覆盖任何全局 --shiki-* **，
 * 因此对 DSH 自身零影响 —— 只是我们自己的兜底，和主题表互不干涉。
 */
.dsh-notes__codecolor {
  --dsh-notes-color-foreground: var(--dsw-alias-label-primary);
  --dsh-notes-color-token-constant: #1c7ed6;
  --dsh-notes-color-token-string: #2f9e44;
  --dsh-notes-color-token-comment: #868e96;
  --dsh-notes-color-token-keyword: #d6336c;
  --dsh-notes-color-token-parameter: #e8590c;
  --dsh-notes-color-token-function: #6741d9;
  --dsh-notes-color-token-string-expression: #2b8a3e;
  --dsh-notes-color-token-punctuation: #495057;
  --dsh-notes-color-token-link: #1971c2;

  /* 行号列宽 = 阅读区左边距。行号就住在这段留白里，正文起点因此和编辑框
     完全一致 —— 点「染色」时正文不会左右跳，光标也压得准。 */
  --dsh-notes-gutter: 30px;

  /* 【把整块左移一个行号列宽】行号落进左边距那 30px，正文起点保持在 30px。
     这是「切染色内容不跳位」的关键，别的写法都做不到既显示行号又不挪正文。 */
  margin-left: calc(-1 * var(--dsh-notes-gutter));

  /* 顶部**不能**有 padding：预览首个子元素已有 margin-top: 22px，
     正好等于编辑框的 padding-top，两边的首行基线才对得上。 */
  padding: 0 0 12px;

  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace);
  /* 字号、行高、制表符宽度**必须和编辑框（.dsh-notes__editor）逐项一致**：
     两层文字是叠在一起显示的（上面那层 textarea 文字透明），任何一项不同，
     彩色文字和光标就会对不上，看起来像重影。tab-size 尤其容易漏 ——
     它是元素自身属性、不继承，浏览器默认 8 列，漏了就整套缩进垮掉。 */
  font-size: 13px;
  line-height: 1.75;
  tab-size: 2;
  /* 代码不能折行：折了就看不出缩进层级，行号也会错位。超宽由外层横向滚动。 */
  white-space: pre;
}
/* 暗色主题的兜底色板。选择器沿用 DSH 自己的暗色约定；
   将来若 DSH 换了暗色标记，最坏结果只是兜底色偏亮，不会崩、不会丢失染色。 */
body[data-ds-dark-theme] .dsh-notes__codecolor {
  --dsh-notes-color-token-constant: #4dabf7;
  --dsh-notes-color-token-string: #69db7c;
  --dsh-notes-color-token-comment: #adb5bd;
  --dsh-notes-color-token-keyword: #faa2c1;
  --dsh-notes-color-token-parameter: #ffa94d;
  --dsh-notes-color-token-function: #b197fc;
  --dsh-notes-color-token-string-expression: #8ce99a;
  --dsh-notes-color-token-punctuation: #ced4da;
  --dsh-notes-color-token-link: #74c0fc;
}
.dsh-notes__codeline {
  display: flex;
  /* 悬停整行高亮时，行号列也要一起亮，所以高亮挂在行上而不是内容上。 */
  border-radius: 3px;
}
.dsh-notes__codeline:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dsh-notes__codeln {
  flex: 0 0 var(--dsh-notes-gutter);
  /* 右对齐：行数从 9 涨到 10 时，正文不会整体右移一格。 */
  display: flex;
  align-items: center;      /* 行号在自己那一格里垂直居中 */
  justify-content: flex-end;
  /* 比正文小一档：行号是辅助信息，字号小才塞得进 30px 边距里的 4 位数。
     【line-height 必须写 1】若继承正文的 1.75，行号自己的行盒与正文高矮不同，
     整行会被撑成两份高（实测每行 43.75px，正好两倍）。 */
  font-size: 10px;
  line-height: 1;
  padding-right: 6px;
  color: var(--dsw-alias-label-tertiary);
  user-select: none;
  /* 行号不参与选中：复制代码时不会把行号一起带走。 */
}
.dsh-notes__codetext {
  flex: 1;
  min-width: 0;
  white-space: pre;
}
/* 截断提示：只在大文件出现。用次要色、与代码区分开，别让人以为这是代码的一部分。 */
.dsh-notes__codemore {
  /* 与正文左对齐（整块已左移，这里补回一个行号列宽）。 */
  padding: 10px 0 2px var(--dsh-notes-gutter);
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', Helvetica, Arial, sans-serif);
  font-size: 12px;
  line-height: 1.5;
  color: var(--dsw-alias-label-tertiary);
}

/* ---------------- agent 指令区 ---------------- */
/* 放在技能列表之上：它是「配置级」的东西，与一条条技能不是同一层。 */
.dsh-notes__agenthint {
  padding: 0 10px 6px;
  font-size: 11px;
  line-height: 1.5;
  color: var(--dsw-alias-label-tertiary);
}
.dsh-notes__agentadd {
  display: flex;
  gap: 6px;
  padding: 2px 10px 8px;
}
.dsh-notes__agentinput {
  flex: 1;
  min-width: 0;
  height: 26px;
  padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsh-notes-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
}
.dsh-notes__agentinput:focus {
  outline: none;
  border-color: var(--dsw-alias-brand-primary);
}
/* 一整行可点：名称与路径都在按钮里，点哪都能打开。 */
.dsh-notes__agentrow {
  display: flex;
  align-items: stretch;
  gap: 2px;
  border-left: 2px solid transparent;
  border-radius: var(--dsh-notes-radius-sm);
}
/* 刚添加的那一行：整行淡淡地亮起来 + 左侧竖条。
   只靠一个「刚添加」标签不够 —— 列表长的时候用户扫不到那行具体在哪。
   用品牌色（不是状态色）：这是「注意这里」，不是警告。 */
.dsh-notes__agentrow--new {
  border-left-color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent);
}
/* 「刚添加」标签。
   【为什么不用品牌色实心底】踩过一次：品牌色（dsw-alias-brand-primary）与它
   的 invert 变体在部分主题下是同一个值，且品牌色本身可能是
   dsw-alias-label-primary（前景文字色）—— 拿文字色当背景就是黑底黑字。
   改成官方 badge 的稳妥画法：浅色层底 + 细边框 + label token 文字。
   强调感由「整行浅底 + 左边框」承担，标签只负责说清事实。 */
.dsh-notes__agenttag-new {
  padding: 0 5px;
  border: 1px solid var(--dsw-alias-brand-primary);
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-brand-primary);
  font-size: 10px;
  font-weight: 500;
  line-height: 15px;
}
.dsh-notes__agentpick {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 1px;
  padding: 5px 8px;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.dsh-notes__agentpick:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-notes__agentname {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  font-weight: 500;
}
.dsh-notes__agentpath {
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 「尚未创建」：用次要色，不要像错误 —— 没建过是正常状态。 */
.dsh-notes__agenttag-missing {
  padding: 0 5px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  font-size: 10px;
  font-weight: 500;
  color: var(--dsw-alias-label-tertiary);
}
.dsh-notes__agentx {
  flex: 0 0 22px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  opacity: 0;
}
.dsh-notes__agentrow:hover .dsh-notes__agentx { opacity: 1; }
.dsh-notes__agentx:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-state-error-primary, #e5484d);
}

/* ---------------- 文件夹下拉 ---------------- */
/* 触发器外面包一层相对定位容器：下拉浮层要相对它定位，且不能占布局高度。 */
.dsh-notes__folderwrap { position: relative; z-index: 6; }
.dsh-notes__foldermenu {
  position: absolute;
  z-index: 30;
  left: 8px;
  right: 8px;
  top: calc(100% - 2px);
  max-height: 340px;
  overflow-y: auto;
  padding: 4px;
  border: 0;
  border-radius: var(--dsh-notes-radius-lg);
  /* 官方 MenuSurface 的毛玻璃面；主题不提供时回退到不透明浮层色。 */
  background: var(--dsh-notes-menu-bg);
  -webkit-backdrop-filter: var(--dsh-notes-menu-blur);
  backdrop-filter: var(--dsh-notes-menu-blur);
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
  box-shadow: var(--dsh-notes-elevation);
}
.dsh-notes__foldermenu-label {
  padding: 6px 8px 2px;
  font-size: var(--dsh-notes-font-caption);
  line-height: var(--dsh-notes-lh-caption);
  color: var(--dsw-alias-label-tertiary);
}
.dsh-notes__foldermenu-row {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 34px;
  border-radius: var(--dsh-notes-radius-sm);
  color: var(--dsw-alias-label-primary);
  font-size: var(--dsh-notes-font-body);
  line-height: var(--dsh-notes-lh-body);
}
.dsh-notes__foldermenu-row:hover { background: var(--dsw-alias-interactive-bg-hover); }
/* 当前项不可点，只做标识。 */
.dsh-notes__foldermenu-row--current { padding: 0 8px; color: var(--dsw-alias-label-secondary); }
.dsh-notes__foldermenu-row--current:hover { background: transparent; }
.dsh-notes__foldermenu-pick {
  flex: 1;
  min-width: 0;
  height: 34px;
  padding: 0 8px;
  border: none;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
.dsh-notes__foldermenu-name {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* 删除按钮单独一块点击区：点它只删历史，不会顺带切换目录。 */
.dsh-notes__foldermenu-x {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  margin-right: 4px;
  padding: 0;
  border: none;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  cursor: pointer;
  opacity: 0;
}
.dsh-notes__foldermenu-row:hover .dsh-notes__foldermenu-x { opacity: 1; }
.dsh-notes__foldermenu-x:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dsh-notes__foldermenu-sep {
  height: 0.5px;
  margin: 3px 8px;
  background: var(--dsw-alias-border-l1);
}
.dsh-notes__foldermenu-action {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 7px;
  height: 34px;
  padding: 0 8px;
  border: none;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: var(--dsh-notes-font-body);
  line-height: var(--dsh-notes-lh-body);
  text-align: left;
  cursor: pointer;
}
.dsh-notes__foldermenu-action:hover { background: var(--dsw-alias-interactive-bg-hover); }

/* ---------------- 技能目录页 ---------------- */
/* 技能页顶替整个阅读区（含 tab 栏）。它是一块独立视图，不是又一个文件 tab。 */
.dsh-notes__skillpane {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.dsh-notes__skillhead {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.dsh-notes__skilltitle {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-notes__skillcount {
  padding: 0 5px;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  font-weight: 500;
}
.dsh-notes__skillsearch { flex: 1; min-width: 0; display: flex; justify-content: flex-end; }
.dsh-notes__skillinput {
  width: 200px;
  max-width: 100%;
  height: 24px;
  padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsh-notes-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  outline: none;
}
.dsh-notes__skillinput:focus { border-color: var(--dsw-alias-brand-primary); }
.dsh-notes__skillbody {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 14px 24px;
}
.dsh-notes__skilllist { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.dsh-notes__skillitem {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 9px 10px;
  border: 1px solid transparent;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.dsh-notes__skillitem:hover {
  border-color: var(--dsw-alias-border-l1);
  background: var(--dsw-alias-interactive-bg-hover);
}

/* ---------------- 技能列表行 ----------------
   一行一个按钮：图标 + 名字/说明。点整行 = 读 SKILL.md，并把左侧换成该技能的
   文件夹树。
   不在行内展开文件树 —— 技能常把正文拆进多个子目录，塞在这一行里会把列表
   撑得很长；左侧那一栏本来就是「文件导航」的位置。 */
.dsh-notes__skillrow { display: flex; flex-direction: column; }

/* ---------------- 左侧：技能文件夹栏 ----------------
   浏览技能时，左侧整块换成这条技能的文件树。
   它替换的是笔记文件树的位置 —— 同一个位置、同样的宽度，用户不用重新建立
   空间感；切走就自动变回笔记目录。 */
.dsh-notes__skillpane-left {
  width: 248px;
  flex: 0 0 248px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  margin: 0 10px 10px 0;
  /* 与笔记栏一致：折叠会话栏时给交通灯让位 */
  margin-top: var(--dsh-notes-sidebar-extra);
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsh-notes-radius-lg);
  background: var(--dsw-alias-bg-layer-1);
  overflow: hidden;
}

.dsh-notes__skillleft-head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.dsh-notes__skillleft-name {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  font-weight: 500;
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace);
}

.dsh-notes__skillleft-bar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 18px;
}

.dsh-notes__skillleft-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  padding: 4px 4px 12px;
  overscroll-behavior: contain;
}

/* ---------------- 技能详情页 ----------------
   头部一行（返回 / 技能名 / 内容·文件切页 / 关闭）+ 内容区。
   列表与详情共用「技能」这个 tab，所以详情不需要自己的 tab 位。 */
.dsh-notes__skilldetail {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.dsh-notes__sd-head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}

.dsh-notes__sd-back {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  /* 带文字时给点横向内边距；比纯图标好认，也更像「退出」而不是「翻页」 */
  min-width: 26px;
  height: 26px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.dsh-notes__sd-back:hover {
  border-color: var(--dsw-alias-border-l1);
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dsh-notes__sd-back:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}

/* 返回按钮上的文字：小一号，别抢技能名的位置 */
.dsh-notes__sd-backtext { font-size: 12px; line-height: 18px; }

/* 技能名右边的小标签（内置 / 仅手动） */
.dsh-notes__sd-chip {
  flex: 0 0 auto;
  padding: 0 6px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
}

/* 技能名：视觉重心。等宽字体让 /name 与正文里的引用写法一致 */
.dsh-notes__sd-name {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-primary);
}


.dsh-notes__sd-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  padding: 14px 20px 40px;
}
.dsh-notes__sd-origin {
  margin-bottom: 10px;
  padding-bottom: 8px;
  border-bottom: 1px dashed var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 18px;
}

.dsh-notes__sd-fileswitch {
  padding: 1px 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 11px;
  line-height: 18px;
  cursor: pointer;
}
.dsh-notes__sd-fileswitch:hover {
  border-color: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-brand-primary);
}

.dsh-notes__sd-treewrap {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  padding: 4px 8px 16px;
  /* 树滚到底时不要把外层带着滚 */
  overscroll-behavior: contain;
}

/* 文件树：缩进全部由行内 padding-left（depth × 14）算，这里只管行样式 */
.dsh-notes__stree { list-style: none; margin: 0; padding: 0; }
.dsh-notes__stree-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  /* 左内边距由行内 style 按层级覆盖 */
  padding: 3px 8px 3px 0;
  border: none;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  line-height: 22px;
  text-align: left;
  cursor: pointer;
  min-width: 0;
}
.dsh-notes__stree-row:hover {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dsh-notes__stree-row:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}
.dsh-notes__stree-row--dir { color: var(--dsw-alias-label-primary); font-weight: 500; }
/* 当前正在阅读的那个文件：左侧色条 + 提亮，与大纲的高亮语言一致 */
.dsh-notes__stree-row--active {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-brand-primary);
  font-weight: 500;
}
.dsh-notes__stree-caret {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: 11px;
  color: var(--dsw-alias-label-tertiary);
}
/* 折叠态箭头朝右，展开态朝下 */
.dsh-notes__stree-row--dir .dsh-notes__stree-caret svg { transform: rotate(-90deg); transition: transform 120ms ease; }
.dsh-notes__stree-row--dir[aria-expanded='true'] .dsh-notes__stree-caret svg { transform: none; }
.dsh-notes__stree-row svg { flex: 0 0 auto; }
.dsh-notes__stree-name {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

/* 正文读取失败：醒目但不刺眼，读者一眼知道是「没读到」而不是「没有内容」 */
.dsh-notes__sd-error {
  margin: 8px 0;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-state-error-primary);
  border-radius: var(--dsh-notes-radius-sm);
  color: var(--dsw-alias-state-error-primary);
  font-size: 12px;
  line-height: 18px;
}

.dsh-notes__sd-treetip {
  padding: 10px 20px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 20px;
}

/* 内联技能正文（详情页内容切页）的排版：与阅读器预览一致 */
.dsh-notes__sd-md { max-width: 760px; }

.dsh-notes__skillicon {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  margin-top: 1px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-notes__skillicon img { border-radius: var(--dsh-notes-radius-xs); object-fit: contain; }
.dsh-notes__skilltext { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.dsh-notes__skillname {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--dsw-alias-label-primary);
}
.dsh-notes__skillname code {
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 12px;
  padding: 0 3px;
  border-radius: var(--dsh-notes-radius-xs);
  background: var(--dsw-alias-bg-layer-2);
}
.dsh-notes__skilltag {
  padding: 0 5px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 15px;
}
/* 描述可能很长：最多两行，超出省略。点进详情页能看到全文。 */
.dsh-notes__skilldesc {
  font-size: 12px;
  line-height: 1.55;
  color: var(--dsw-alias-label-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
/* 收起态只给一行，展开态才把完整介绍铺到下面。
   两处都显示全文等于说两遍 —— 列表里那一行只是「这条技能大概是什么」。 */
.dsh-notes__skillrow:not(.dsh-notes__skillrow--open) .dsh-notes__skilldesc {
  -webkit-line-clamp: 1;
  line-clamp: 1;
}
.dsh-notes__skillfoot {
  margin-top: 10px;
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary);
}
.dsh-notes__skillempty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 56px 24px;
  text-align: center;
  color: var(--dsw-alias-label-secondary);
}
.dsh-notes__skillempty h3 { font-size: 13px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.dsh-notes__skillempty p { max-width: 380px; font-size: 12px; line-height: 1.65; }
.dsh-notes__skillerror {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsh-notes-radius-sm);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
}
/* 内置技能正文：标题栏里显示 /name，右侧标注只读。 */
.dsh-notes__inlineskill-name {
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 12px;
  font-weight: 500;
}
.dsh-notes__inlineskill-note {
  justify-content: flex-end;
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary);
}
/* 未选文件夹时的技能页：顶部一条返回栏。 */
.dsh-notes__skillbar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
/* 引导页的两个按钮并排（选择文件夹 / 看技能）。 */
.dsh-notes__emptyactions { display: flex; align-items: center; gap: 8px; }
/* 技能按钮与树操作按钮之间有明显分界：它通向另一个页面，不是树的开关。 */

/* ---------------- 空状态 ---------------- */
.dsh-notes__empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 40px;
  text-align: center;
  color: var(--dsw-alias-label-secondary);
}
.dsh-notes__empty h3 { font-size: 14px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.dsh-notes__empty p { font-size: 12px; line-height: 1.6; max-width: 320px; }

/* ---------------- 不可预览文件（打开方式） ---------------- */
.dsh-notes__external {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px 24px;
  overflow: auto;
}
.dsh-notes__external-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  text-align: center;
  max-width: 420px;
}
.dsh-notes__external-glyph {
  width: 64px;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--dsh-notes-radius-lg);
  background: var(--dsw-alias-bg-layer-1);
  margin-bottom: 4px;
}
.dsh-notes__external-title {
  font-size: var(--dsh-notes-font-lg);
  line-height: var(--dsh-notes-lh-lg);
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
  word-break: break-all;
}
.dsh-notes__external-hint {
  font-size: var(--dsh-notes-font-body);
  line-height: var(--dsh-notes-lh-body);
  color: var(--dsw-alias-label-secondary);
}
.dsh-notes__external-note {
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  color: var(--dsw-alias-label-tertiary);
}
.dsh-notes__external-path {
  margin-top: 2px;
  font-size: var(--dsh-notes-font-caption);
  line-height: var(--dsh-notes-lh-caption);
  color: var(--dsw-alias-label-tertiary);
  word-break: break-all;
}

/* 分裂按钮：与官方 ui-open-in-app 的紧凑尺寸一致（高 28，左圆右圆拼接） */
.dsh-notes__external-actions { position: relative; margin-top: 8px; }
.dsh-notes__openwith {
  display: inline-flex;
  align-items: stretch;
  height: 28px;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l3);
  background: transparent;
  overflow: hidden;
}
.dsh-notes__openwith[data-busy] { opacity: 0.6; }
.dsh-notes__openwith-main {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 220px;
  padding: 0 10px;
  font: inherit;
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  color: var(--dsw-alias-label-primary);
  background: transparent;
  border: 0;
  cursor: pointer;
}
.dsh-notes__openwith-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-notes__openwith-caret {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  padding: 0;
  background: transparent;
  border: 0;
  border-left: 0.5px solid var(--dsw-alias-border-l3);
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-notes__openwith-main:hover:not(:disabled),
  .dsh-notes__openwith-caret:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
}
.dsh-notes__openwith-main:disabled,
.dsh-notes__openwith-caret:disabled { cursor: not-allowed; opacity: 0.4; }

.dsh-notes__openwith-menu {
  position: absolute;
  top: calc(100% + 4px);
  left: 50%;
  transform: translateX(-50%);
  /* 高于本面板里所有浮层的遮罩（1100 同档，DOM 在其后因此盖在上面）。 */
  z-index: 1100;
  min-width: 200px;
  max-width: 300px;
  max-height: 280px;
  overflow-y: auto;
  padding: 4px;
  border: 0;
  border-radius: var(--dsh-notes-radius-lg);
  background: var(--dsh-notes-menu-bg);
  -webkit-backdrop-filter: var(--dsh-notes-menu-blur);
  backdrop-filter: var(--dsh-notes-menu-blur);
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
  box-shadow: var(--dsh-notes-elevation);
  text-align: left;
}
.dsh-notes__openwith-item {
  display: block;
  width: 100%;
  min-height: 34px;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  font: inherit;
  font-size: var(--dsh-notes-font-body);
  line-height: var(--dsh-notes-lh-body);
  color: var(--dsw-alias-label-primary);
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (hover: hover) {
  .dsh-notes__openwith-item:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
}
.dsh-notes__openwith-item:disabled { color: var(--dsw-alias-label-tertiary); cursor: not-allowed; opacity: 0.4; }
.dsh-notes__openwith-sep { height: 0.5px; margin: 3px 8px; background: var(--dsw-alias-border-l1); }
.dsh-notes__openwith-loading {
  padding: 6px 8px;
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
}

/* ---------------- 右键菜单 ---------------- */
.dsh-notes__menu {
  position: fixed;
  z-index: 1100;
  box-sizing: border-box;
  min-width: 160px;
  max-width: min(360px, calc(100vw - 24px));
  display: flex;
  flex-direction: column;
  padding: 4px;
  border: 0;
  border-radius: var(--dsh-notes-radius-lg);
  background: var(--dsh-notes-menu-bg);
  -webkit-backdrop-filter: var(--dsh-notes-menu-blur);
  backdrop-filter: var(--dsh-notes-menu-blur);
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
  box-shadow: var(--dsh-notes-elevation);
  --dsh-menu-row-height: 34px;
  animation: dsh-notes-fade-in 40ms ease-out;
}
.dsh-notes__menu-item {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: var(--dsh-menu-row-height, 34px);
  padding: 6px 8px;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: var(--dsh-notes-font-body);
  line-height: var(--dsh-notes-lh-body);
  text-align: left;
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-notes__menu-item:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
}
/* 菜单行用底色表示键盘焦点（与官方 Menu 一致），不用外圈 outline。 */
.dsh-notes__menu-item:focus-visible { outline: none; background: var(--dsw-alias-interactive-bg-hover); }
.dsh-notes__menu-item:active:not(:disabled) { background: var(--dsw-alias-interactive-bg-active, var(--dsw-alias-interactive-bg-hover)); }
.dsh-notes__menu-item--danger { color: var(--dsw-alias-state-error-primary); }
@media (hover: hover) {
  .dsh-notes__menu-item--danger:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover-danger); }
}
.dsh-notes__menu-item:disabled { cursor: not-allowed; opacity: .4; }
.dsh-notes__menu-sep {
  height: 0.5px;
  margin: 3px 8px;
  background: var(--dsw-alias-border-l1);
}

/* 危险按钮：官方 Menu.danger 的语义 —— 错误色文字 + 淡红 hover 底，
   不用「红底白字」。红字用主题 token，明暗主题自动跟随。 */
.dsh-notes__btn--danger {
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-state-error-primary);
  background: transparent;
  color: var(--dsw-alias-state-error-primary);
  font-weight: 500;
}
@media (hover: hover) {
  .dsh-notes__btn--danger:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover-danger);
  }
}
.dsh-notes__btn--danger:active:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover-danger);
}

/* 弹层里的补充说明，比正文更小更淡 */
.dsh-notes__dialog-note {
  margin-top: -8px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}

/* 拖动排序时的被拖项：半透明虚影，示意它正被拿起 */
.dsh-notes__pin--ghost { opacity: .45; }
/* 拖动排序中：手势光标 + 禁止选中文字（指针拖拽会划过其他卡片） */
.dsh-notes__pins--dragging { cursor: grabbing; }
.dsh-notes__pins--dragging .dsh-notes__pin { user-select: none; }

/* 插入缝隙指示线：绝对定位在卡片左缘外一点，表示「插到这张卡前面」；
   --after 变体贴右缘，表示「插到最后」。 */
.dsh-notes__pin { position: relative; }
.dsh-notes__pin-gap {
  position: absolute;
  top: 2px;
  bottom: 2px;
  left: -3.5px;
  width: 2px;
  border-radius: 1px;
  background: var(--dsw-alias-brand-primary);
  pointer-events: none;
}
.dsh-notes__pin-gap--after {
  left: auto;
  right: -3.5px;
}

/* 拖拽时文件夹高亮 */
.dsh-notes__node--drop {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent);
  outline: 1px solid var(--dsw-alias-brand-primary);
  outline-offset: -1px;
}

/* ---------------- 模态对话框（对齐官方 Modal 规范） ----------------
   结构：.dsh-notes__modal（固定层）> .dsh-notes__modal-mask + .dsh-notes__dialog
   几何取官方数值：宽 min(380px, 100%)、radius-panel (28)、elevation-prominent、
   标题 16/24/500、内容 14/22、左右内边距 24、底部 gap 20、动作区右对齐 8。 */
.dsh-notes__modal {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: max(24px, var(--dsh-frame-overlay-top, 24px)) 24px;
  color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', Helvetica, Arial, sans-serif);
  font-size: var(--dsh-notes-font-lg);
  line-height: var(--dsh-notes-lh-lg);
}
.dsh-notes__modal-mask {
  position: absolute;
  inset: var(--dsh-frame-chrome-top, 0px) 0 0;
  background: var(--dsh-notes-mask-bg);
  backdrop-filter: var(--dsh-notes-mask-blur);
  animation: dsh-notes-fade-in var(--dsh-notes-dur) var(--dsh-notes-ease);
}
.dsh-notes__dialog {
  position: relative;
  z-index: 1;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 20px;
  width: min(380px, 100%);
  max-height: 100%;
  padding: 0 0 24px;
  overflow: hidden;
  border: 0;
  border-radius: var(--dsh-notes-radius-panel);
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-overlay));
  box-shadow: var(--dsh-notes-elevation);
  animation: dsh-notes-fade-in var(--dsh-notes-dur) var(--dsh-notes-ease);
}
.dsh-notes__dialog:focus { outline: none; }
.dsh-notes__dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 22px 24px 12px;
}
.dsh-notes__dialog-title {
  margin: 0;
  overflow-wrap: anywhere;
  font-size: var(--dsh-notes-font-title);
  line-height: var(--dsh-notes-lh-title);
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-notes__dialog-x {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  transition: background var(--dsh-notes-dur-fast) var(--dsh-notes-ease);
}
@media (hover: hover) {
  .dsh-notes__dialog-x:hover { background: var(--dsw-alias-interactive-bg-hover); }
}
.dsh-notes__dialog-body {
  display: flex;
  flex-direction: column;
  gap: var(--dsh-notes-gap-md);
  min-width: 0;
  padding: 0 24px;
  overflow-y: auto;
  overscroll-behavior: contain;
  font-size: var(--dsh-notes-font-lg);
  line-height: var(--dsh-notes-lh-lg);
}
.dsh-notes__dialog-desc {
  margin: 0;
  font-size: var(--dsh-notes-font-lg);
  line-height: var(--dsh-notes-lh-lg);
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dsh-notes__dialog-note {
  margin: 0;
  font-size: var(--dsh-notes-font-body);
  line-height: var(--dsh-notes-lh-body);
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
.dsh-notes__dialog-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--dsh-notes-gap-sm);
  padding: 0 24px;
}
/* 设置弹窗沿用同一个官方 Modal，仅加宽容纳说明与分段控件。 */
.dsh-notes__dialog--settings { width: min(560px, 100%); }
.dsh-notes__dialog--settings .dsh-notes__dialog-body { min-height: 0; }
.dsh-notes__dialog--settings .dsh-notes__dialog-foot { flex-wrap: wrap; }

/* 新建弹层：类型选择卡片 + 名称输入 */
.dsh-notes__kind {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--dsh-notes-gap-sm);
}
.dsh-notes__kind-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--dsh-notes-gap-xs);
  padding: 10px 12px;
  border: 0.5px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsh-notes-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background var(--dsh-notes-dur-fast) var(--dsh-notes-ease), border-color var(--dsh-notes-dur-fast) var(--dsh-notes-ease);
}
@media (hover: hover) {
  .dsh-notes__kind-btn:hover { background: var(--dsw-alias-interactive-bg-hover); }
}
.dsh-notes__kind-btn--on {
  border-color: var(--dsw-alias-state-business-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 8%, transparent);
}
.dsh-notes__kind-btn b {
  font-size: var(--dsh-notes-font-body);
  line-height: var(--dsh-notes-lh-body);
  font-weight: 500;
}
.dsh-notes__kind-btn span {
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  color: var(--dsw-alias-label-secondary);
}
.dsh-notes__input {
  box-sizing: border-box;
  width: 100%;
  height: 32px;
  padding: 0 8px;
  border: 0.5px solid var(--dsw-alias-border-l4);
  border-radius: var(--dsh-notes-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: var(--dsh-notes-font-lg);
  line-height: var(--dsh-notes-lh-lg);
  outline: none;
  transition: border-color var(--dsh-notes-dur-fast) var(--dsh-notes-ease);
}
.dsh-notes__input::placeholder { color: var(--dsw-alias-label-tertiary); }
.dsh-notes__input:focus { border-color: var(--dsw-alias-state-business-primary); }
@media (pointer: coarse) {
  .dsh-notes__input { font-size: 16px; }
}
.dsh-notes__err {
  margin: 0;
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  color: var(--dsw-alias-state-error-primary);
}

/* ---- 统一设置弹窗里的表单（原插件页配置项并入） ---- */
.dsh-notes__settings {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.dsh-notes__settings .dsh-notes__configintro { margin: 0; }
/* 分组标题与卡片沿用官方设置页：13/22、500，无分隔线，靠 10px 间距成组。 */
.dsh-notes__settings-title {
  margin: 12px 0 -2px;
  padding: 0;
  border: 0;
  color: var(--dsw-alias-label-primary);
  font-size: var(--dsh-notes-font-body);
  line-height: var(--dsh-notes-lh-lg);
  font-weight: 500;
}
.dsh-notes__settings-title:first-of-type {
  margin-top: 0;
}
/* 官方设置卡片：xl 圆角、半透明分组底色、0.5px 发丝边框、左右 16px 内边距。 */
.dsh-notes__settings-card {
  min-width: 0;
  padding: 0 16px;
  border: 0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2));
  border-radius: var(--dsh-notes-radius-xl);
  background: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1));
}
.dsh-notes__settings-card > .dsh-notes__configfield {
  gap: 4px;
  padding: 16px 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
}
.dsh-notes__settings-card > .dsh-notes__configfield:last-child {
  border-bottom: 0;
}
.dsh-notes__settings .dsh-notes__configfield-head {
  flex-wrap: wrap;
  gap: 8px 16px;
}
.dsh-notes__settings .dsh-notes__configfield-head > .dsh-notes__configfield-labels {
  flex: 1 1 240px;
}
.dsh-notes__settings-segments {
  flex: 0 0 auto;
  align-self: flex-start;
}
.dsh-notes__settings-segments--rows { min-width: 168px; }
.dsh-notes__settings-error {
  flex: 1 1 160px;
  min-width: 0;
  color: var(--dsw-alias-state-error-primary);
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  overflow-wrap: anywhere;
}
.dsh-notes__config {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 560px;
}
.dsh-notes__configintro {
  margin: 0 0 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}
.dsh-notes__confignote {
  margin: 0;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-notes__configfield {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 16px 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
}
.dsh-notes__configfield-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.dsh-notes__configfield-labels {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.dsh-notes__configfield-label {
  color: var(--dsw-alias-label-primary);
  font-size: var(--dsh-notes-font-lg);
  line-height: var(--dsh-notes-lh-lg);
}
.dsh-notes__configfield-hint {
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-notes__configinput,
.dsh-notes__configtextarea {
  width: 100%;
  box-sizing: border-box;
  padding: 6px 8px;
  border: 0.5px solid var(--dsw-alias-border-l4);
  border-radius: var(--dsh-notes-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: var(--dsh-notes-font-body);
  line-height: var(--dsh-notes-lh-body);
  outline: none;
  transition: border-color var(--dsh-notes-dur-fast) var(--dsh-notes-ease);
}
.dsh-notes__configinput { height: 32px; }
.dsh-notes__configtextarea {
  resize: vertical;
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
}
/* 带单位的输入框：后缀贴在框内右侧，看起来是同一个控件 */
.dsh-notes__configunit {
  position: relative;
  display: flex;
  align-items: center;
}
.dsh-notes__configinput--unit {
  padding-right: 40px;
}
.dsh-notes__configunit-suffix {
  position: absolute;
  right: 10px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  pointer-events: none;
}

.dsh-notes__configinput:focus,
.dsh-notes__configtextarea:focus {
  border-color: var(--dsw-alias-state-business-primary);
}
@media (pointer: coarse) {
  .dsh-notes__configinput { font-size: 16px; }
}
.dsh-notes__configinput[aria-invalid='true'] {
  border-color: var(--dsw-alias-state-error-primary);
}
.dsh-notes__configinput:disabled,
.dsh-notes__configtextarea:disabled {
  opacity: 0.6;
  cursor: default;
}

/* 开关：手绘，不依赖 primitives 的 Switch（那边是私有实现，版本可能变） */
.dsh-notes__configswitch {
  position: relative;
  flex: none;
  box-sizing: border-box;
  width: 36px;
  height: 20px;
  padding: 2px;
  border: 0;
  border-radius: 999px;
  corner-shape: round;
  background: var(--dsw-alias-border-l3);
  cursor: pointer;
  transition: background var(--dsh-notes-dur-fast) var(--dsh-notes-ease);
}
.dsh-notes__configswitch[aria-checked='true'],
.dsh-notes__configswitch--on {
  background: var(--dsw-alias-brand-primary);
}
.dsh-notes__configswitch:disabled {
  opacity: 0.5;
  cursor: default;
}
.dsh-notes__configswitch:focus-visible {
  outline: var(--dsh-notes-focus-width) solid var(--dsh-notes-focus-color);
  outline-offset: 2px;
}
.dsh-notes__configswitch-thumb {
  display: block;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  corner-shape: round;
  background: var(--dsw-alias-switch-thumb, var(--dsw-alias-label-primary-foreground));
  transition: transform 120ms ease;
}
.dsh-notes__configswitch[aria-checked='true'] .dsh-notes__configswitch-thumb,
.dsh-notes__configswitch--on .dsh-notes__configswitch-thumb {
  background: var(--dsw-alias-label-primary-foreground);
  transform: translateX(16px);
}

.dsh-notes__configerror {
  margin: 0;
  color: var(--dsw-alias-state-error-primary);
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
}
.dsh-notes__configfield--lead {
  border-bottom: none;
}

/* 高级折叠区：整条是一颗可点的胶囊，视觉上明确「这里能展开」 */
.dsh-notes__advanced {
  margin-top: 12px;
}
.dsh-notes__advanced-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  box-sizing: border-box;
  padding: 9px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsh-notes-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  text-align: left;
  cursor: pointer;
  transition: border-color 120ms ease, background 120ms ease, color 120ms ease;
}
.dsh-notes__advanced-toggle:hover {
  border-color: var(--dsw-alias-border-l2);
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.dsh-notes__advanced-toggle:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-notes__advanced-toggle--open {
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
  border-bottom-color: transparent;
  color: var(--dsw-alias-label-primary);
}
.dsh-notes__advanced-caret {
  flex: none;
  width: 10px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 10px;
}
.dsh-notes__advanced-title {
  flex: none;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-notes__advanced-dot {
  flex: none;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--dsw-alias-brand-primary);
}
.dsh-notes__advanced-hint {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--dsw-alias-label-tertiary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 右侧「展开 / 收起」：告诉用户点哪里会发生什么 */
.dsh-notes__advanced-action {
  flex: none;
  padding-left: 4px;
  color: var(--dsw-alias-brand-primary);
  font-size: 12px;
}
.dsh-notes__advanced-body {
  display: flex;
  flex-direction: column;
  padding: 4px 12px 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-top: none;
  border-bottom-left-radius: 8px;
  border-bottom-right-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
}
.dsh-notes__advanced-body .dsh-notes__configfield:last-child {
  border-bottom: none;
}

.dsh-notes__configactions {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-top: 12px;
}
.dsh-notes__configbtn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--dsh-notes-radius-sm);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l3);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: var(--dsh-notes-font-sm);
  line-height: var(--dsh-notes-lh-sm);
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-notes__configbtn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
}
.dsh-notes__configbtn--primary {
  box-shadow: none;
  background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
  font-weight: 500;
}
@media (hover: hover) {
  .dsh-notes__configbtn--primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
}
.dsh-notes__configbtn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.dsh-notes__configsaved {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
}
`;

/** 样式标签的 data 属性，用于识别本插件注入的样式。 */
const STYLE_ID = 'dsh-notes-styles';

/**
 * 注入样式表。
 * @returns 释放函数，移除注入的样式标签。
 */
export function injectStyles(): () => void {
  const existing = document.querySelector<HTMLStyleElement>(`style[data-dsh-notes="${STYLE_ID}"]`);
  if (existing !== null) {
    // 已被别的实例注入：不重复插入，也不需要移除。
    return () => {};
  }

  const style = document.createElement('style');
  style.setAttribute('data-dsh-notes', STYLE_ID);
  style.textContent = CSS;
  document.head.appendChild(style);

  return () => {
    style.remove();
  };
}
