/**
 * 模态层的键盘归属与焦点生命周期。
 *
 * 行为对齐官方 `ui-primitives` 的 `useModalLayer`（只取本插件用得到的那部分）：
 *   · 打开时把焦点移进对话框：优先 `[data-modal-autofocus]`，否则对话框自身；
 *   · Esc 只关**最上层**；输入法组字中不抢键（否则会中断中文候选框）；
 *   · Tab / Shift+Tab 在弹窗内循环，不把焦点漏到背后页面；
 *   · 关闭时把焦点还给打开它的那个控件（触发按钮/文件行），键盘操作不会断档。
 *
 * 为什么不用官方 hook 本体：它是 ui-primitives 的内部实现，版本升级可能改名或
 * 调整；交互自己实现一份，只依赖稳定的 `--dsw-*` 主题 token，接口掌握在自己手里。
 */
import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';

/** 弹窗里可聚焦元素（与官方 useModalLayer 同一份选择器）。 */
const FOCUSABLE = [
  'a[href]',
  'button:not(:disabled)',
  'input:not(:disabled)',
  'textarea:not(:disabled)',
  'select:not(:disabled)',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

interface Layer {
  element: HTMLElement;
  close: () => void;
}

/** 当前打开的模态层栈（按打开顺序），Esc/Tab 只归栈顶。 */
const layers: Layer[] = [];

/**
 * 把一个已挂载的对话框注册为模态层。
 *
 * @param dialog - 对话框根元素 ref。
 * @param open - 是否生效（本插件里的弹窗是条件渲染的，挂载期间恒为 true）。
 * @param onClose - 栈顶时按 Esc 触发的回调。
 */
export function useModalLayer(
  dialog: RefObject<HTMLElement | null>,
  open: boolean,
  onClose: () => void,
): void {
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    if (!open) return undefined;
    const element = dialog.current;
    if (element === null) return undefined;
    const doc = element.ownerDocument;
    const previous = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;

    const layer: Layer = {
      element,
      close: () => {
        close.current();
      },
    };
    layers.push(layer);

    // 首焦点：数据属性优先（如输入框 / 取消按钮），否则对话框自身（tabIndex=-1）。
    const initial = element.querySelector<HTMLElement>('[data-modal-autofocus]') ?? element;
    initial.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent): void => {
      if (layers.at(-1) !== layer) return;
      // 组字中的 Esc 属于输入法，不能用来关弹窗；带修饰键的（⌘W 之类）也不归这里。
      if (event.defaultPrevented || event.isComposing) return;
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === 'Escape' && !event.shiftKey) {
        event.preventDefault();
        if (!event.repeat) close.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = Array.from(element.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (item) => !item.hasAttribute('disabled') && item.tabIndex !== -1,
      );
      const first = items[0] ?? element;
      const last = items.at(-1) ?? element;
      const active = doc.activeElement;
      if (active === element || !element.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    doc.addEventListener('keydown', onKey);

    return () => {
      doc.removeEventListener('keydown', onKey);
      const index = layers.indexOf(layer);
      if (index >= 0) layers.splice(index, 1);
      // 焦点还给打开它的控件；元素已卸载或不可聚焦时安静放弃。
      if (previous !== null && previous.isConnected && typeof previous.focus === 'function') {
        previous.focus({ preventScroll: true });
      }
    };
  }, [open, dialog]);
}
