/**
 * 几种小弹层：新建笔记、右键菜单、确认。
 *
 * 它们的共同点：都是「临时浮在上面、做完就消失」，没有跨页面的状态，
 * 因此集中放一起，不占主面板的篇幅。
 *
 * 视觉与交互参照官方 ui-primitives 的 Modal / Menu：
 *   · 都 Portal 到 document.body —— 不被主面板的 overflow/transform 裁切；
 *   · 对话框：标题 + 关闭按钮 + 内容 + 底部动作区，Esc 只关最上层、Tab 圈在
 *     弹窗内、关闭后焦点回到触发控件（useModalLayer）；
 *   · 右键菜单：role=menu / menuitem，方向键与 Home/End 移动、Esc 关闭，
 *     点击空白或窗口缩放收起。
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { NotesApi } from './api';
import { IconClose } from './icons';
import { messageOf } from './paths';
import type { NoteTab } from './store';
import { useModalLayer } from './useModalLayer';
import type { JSX, ReactNode } from 'react';

// ---------------------------------------------------------------------------
// 模态对话框骨架（ConfirmDialog / CreateDialog 共用）
// ---------------------------------------------------------------------------

export interface ModalShellProps {
  title: string;
  /** Esc / 关闭按钮 / 点遮罩时调用。 */
  onClose: () => void;
  /** 标题下方的内容。 */
  children: ReactNode;
  /** 底部动作区（右对齐）。 */
  footer: ReactNode;
  /** 卡片变体类名（如设置弹窗的加宽尺寸）；默认保持官方 380px。 */
  className?: string;
}

/**
 * 官方 Modal 的结构：遮罩 + 居中卡片。
 *
 * 标题用 `aria-labelledby` 关联（不用 aria-label），关闭按钮带可读名称；
 * 遮罩点击关闭，卡片内点击不冒泡到遮罩。
 */
export function ModalShell({ title, onClose, children, footer, className }: ModalShellProps): ReactNode {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const titleId = useId();
  useModalLayer(dialogRef, true, onClose);

  return createPortal(
    <div className="dsh-notes__modal" role="presentation">
      <div className="dsh-notes__modal-mask" aria-hidden="true" onClick={onClose} />
      <div
        ref={dialogRef}
        className={`dsh-notes__dialog${className === undefined ? '' : ` ${className}`}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="dsh-notes__dialog-head">
          <h2 id={titleId} className="dsh-notes__dialog-title">
            {title}
          </h2>
          <button type="button" className="dsh-notes__dialog-x" aria-label="关闭" onClick={onClose}>
            <IconClose size={14} />
          </button>
        </div>
        <div className="dsh-notes__dialog-body">{children}</div>
        <div className="dsh-notes__dialog-foot">{footer}</div>
      </div>
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------
// 新建弹层
// ---------------------------------------------------------------------------

/** 新建弹层属性。 */
export interface CreateDialogProps {
  root: string;
  api: NotesApi;
  onClose: () => void;
  onCreated: (tab: NoteTab) => void;
  onError: (message: string) => void;
}

/** 新建笔记：先选类型（Markdown / txt），再填文件名。 */
export function CreateDialog(props: CreateDialogProps): JSX.Element {
  const [kind, setKind] = useState<'md' | 'txt'>('md');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** 提交新建。 */
  const submit = useCallback(async () => {
    const trimmed = name.trim();
    if (trimmed === '' || busy) return;

    // 用户可能只写了名字没写扩展名，按选的类型补上。
    const withExt = /\.(md|markdown|txt)$/i.test(trimmed) ? trimmed : `${trimmed}.${kind}`;
    const finalName = kind === 'md' ? withExt.replace(/\.markdown$/i, '.md') : withExt.replace(/\.(md|markdown)$/i, '.txt');

    setBusy(true);
    try {
      const created = await props.api.create(
        props.root,
        finalName,
        kind === 'md' ? `# ${finalName.replace(/\.md$/i, '')}\n\n` : '',
      );
      props.onCreated({
        id: created.path,
        name: finalName,
        path: created.path,
        kind,
      });
    } catch (cause) {
      setError(messageOf(cause));
      props.onError(`新建失败：${messageOf(cause)}`);
    } finally {
      setBusy(false);
    }
  }, [kind, name, busy, props]);

  return (
    <ModalShell
      title="新建笔记"
      onClose={props.onClose}
      footer={
        <>
          <button type="button" className="dsh-notes__btn dsh-notes__btn--md" onClick={props.onClose}>
            取消
          </button>
          <button
            type="button"
            className="dsh-notes__btn dsh-notes__btn--md dsh-notes__btn--primary"
            disabled={name.trim() === '' || busy}
            onClick={() => void submit()}
          >
            {busy ? '创建中…' : '创建'}
          </button>
        </>
      }
    >
      <p className="dsh-notes__dialog-desc">文件会平铺保存在当前文件夹（{props.root}）下。</p>

      <div className="dsh-notes__kind" role="radiogroup" aria-label="文件类型">
        <button
          type="button"
          role="radio"
          aria-checked={kind === 'md'}
          className={`dsh-notes__kind-btn${kind === 'md' ? ' dsh-notes__kind-btn--on' : ''}`}
          onClick={() => setKind('md')}
        >
          <b>Markdown</b>
          <span>左编辑右实时预览</span>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={kind === 'txt'}
          className={`dsh-notes__kind-btn${kind === 'txt' ? ' dsh-notes__kind-btn--on' : ''}`}
          onClick={() => setKind('txt')}
        >
          <b>纯文本 txt</b>
          <span>单栏直接编辑</span>
        </button>
      </div>

      <input
        data-modal-autofocus
        className="dsh-notes__input"
        value={name}
        placeholder={kind === 'md' ? '例如：周会纪要' : '例如：备忘'}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) void submit();
        }}
      />

      {error !== null && (
        <div className="dsh-notes__err" role="alert">
          {error}
        </div>
      )}
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// 右键菜单
// ---------------------------------------------------------------------------

/** 菜单项：普通项或分隔线。 */
export type MenuItem = { separator: true } | { separator?: false; label: string; danger?: boolean; onPick: () => void };

/** 右键菜单属性。 */
export interface ContextMenuProps {
  /** 屏幕坐标（clientX/clientY）。 */
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}

/**
 * 文件行的右键菜单。
 *
 * Portal 到 body、fixed 定位，按视口收边。键盘对齐官方 Menu：方向键循环、
 * Home/End 首尾、Esc 关闭；Tab 不困在菜单里（直接收起让焦点走正常顺序）。
 * 点空白处、滚动、窗口缩放都关闭。
 */
export function ContextMenu({ x, y, items, onClose }: ContextMenuProps): JSX.Element {
  const ref = useRef<HTMLDivElement | null>(null);
  // 先隐藏渲染，布局阶段量出真实尺寸后收进视口再显示，避免从边缘闪一下。
  const [pos, setPos] = useState({ left: x, top: y, ready: false });

  useLayoutEffect(() => {
    const node = ref.current;
    if (node === null) return;
    const rect = node.getBoundingClientRect();
    const left = Math.min(x, window.innerWidth - rect.width - 8);
    const top = Math.min(y, window.innerHeight - rect.height - 8);
    setPos({ left: Math.max(8, left), top: Math.max(8, top), ready: true });
    // 打开后焦点落在第一项，方向键与 Enter 直接可用；打开前记下焦点用于关闭时归还。
    const previous = node.ownerDocument.activeElement;
    const first = node.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)');
    first?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [x, y]);

  useEffect(() => {
    const node = ref.current;
    const onDown = (event: MouseEvent): void => {
      if (node !== null && event.target instanceof Node && node.contains(event.target)) return;
      onClose();
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'Tab') {
        onClose();
        return;
      }
      if (node === null) return;
      if (
        event.key !== 'ArrowDown' &&
        event.key !== 'ArrowUp' &&
        event.key !== 'Home' &&
        event.key !== 'End'
      ) {
        return;
      }
      event.preventDefault();
      const buttons = Array.from(
        node.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'),
      );
      if (buttons.length === 0) return;
      const active = node.ownerDocument.activeElement;
      const index = buttons.findIndex((button) => button === active);
      let next = index;
      if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % buttons.length;
      else if (event.key === 'ArrowUp') next = index <= 0 ? buttons.length - 1 : index - 1;
      else if (event.key === 'Home') next = 0;
      else next = buttons.length - 1;
      buttons[next]?.focus();
    };
    const onDismiss = (): void => onClose();
    // 捕获阶段：在别的点击处理之前先收起，避免一次点击同时触发背后元素。
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onDismiss);
    window.addEventListener('blur', onDismiss);
    window.addEventListener('scroll', onDismiss, true);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onDismiss);
      window.removeEventListener('blur', onDismiss);
      window.removeEventListener('scroll', onDismiss, true);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={ref}
      className="dsh-notes__menu"
      style={{ left: pos.left, top: pos.top, visibility: pos.ready ? 'visible' : 'hidden' }}
      role="menu"
      aria-label="文件操作菜单"
      data-menu-material="translucent"
    >
      {items.map((item, index) =>
        item.separator === true ? (
          // 分隔线用下标做 key：顺序固定，不存在重排。
          <div key={`sep-${index}`} className="dsh-notes__menu-sep" role="separator" />
        ) : (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            className={`dsh-notes__menu-item${item.danger === true ? ' dsh-notes__menu-item--danger' : ''}`}
            onClick={() => {
              onClose();
              item.onPick();
            }}
          >
            {item.label}
          </button>
        ),
      )}
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------
// 确认弹层
// ---------------------------------------------------------------------------

/** 确认弹层属性。 */
export interface ConfirmDialogProps {
  title: string;
  message: string;
  /** 补充说明，例如「会移到回收站」。 */
  detail?: string;
  confirmLabel: string;
  danger?: boolean;
  /**
   * 可选的第二个动作，显示在「取消」与主按钮之间。
   *
   * 用于三选场景（如关闭未保存的标签页：保存并关闭 / 不保存 / 取消）。
   * 不传就只有「取消 + 主按钮」两个，与历史行为一致。
   */
  secondaryLabel?: string;
  onSecondary?: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}

/** 通用二次确认弹层。 */
export function ConfirmDialog(props: ConfirmDialogProps): JSX.Element {
  return (
    <ModalShell
      title={props.title}
      onClose={props.onCancel}
      footer={
        <>
          {/* 默认焦点放在「取消」：危险操作不该一按回车就执行。 */}
          <button
            type="button"
            data-modal-autofocus
            className="dsh-notes__btn dsh-notes__btn--md"
            onClick={props.onCancel}
          >
            取消
          </button>
          {props.secondaryLabel !== undefined && (
            <button
              type="button"
              className="dsh-notes__btn dsh-notes__btn--md dsh-notes__btn--danger"
              onClick={props.onSecondary}
            >
              {props.secondaryLabel}
            </button>
          )}
          <button
            type="button"
            className={`dsh-notes__btn dsh-notes__btn--md${props.danger === true ? ' dsh-notes__btn--danger' : ' dsh-notes__btn--primary'}`}
            onClick={props.onConfirm}
          >
            {props.confirmLabel}
          </button>
        </>
      }
    >
      <p className="dsh-notes__dialog-desc">{props.message}</p>
      {props.detail !== undefined && <p className="dsh-notes__dialog-note">{props.detail}</p>}
    </ModalShell>
  );
}
