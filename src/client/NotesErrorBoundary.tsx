/**
 * 笔记槽位的最后一道隔离。
 *
 * DSH 升级可能让某个渲染依赖的 props / 返回值形状变化。React 错误边界捕获后
 * 只卸载本插件这一小块，不让异常冒到 DSH 的槽位出口；随后入口层的 onFailure
 * 会主动释放自己的槽位注册，实现「插件自动停用、DSH 其他功能照常」。
 */
import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

export interface NotesErrorBoundaryProps {
  children: ReactNode;
  /** 捕获到渲染异常后调用，用于停用插件；本边界本身不抛任何异常。 */
  onFailure?: (error: unknown) => void;
}

interface NotesErrorBoundaryState {
  failed: boolean;
}

/** 只隔离笔记面板自身的渲染树。 */
export class NotesErrorBoundary extends Component<NotesErrorBoundaryProps, NotesErrorBoundaryState> {
  state: NotesErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): NotesErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    try {
      console.warn('[notes] 笔记插件渲染失败，已自动停用；DSH 其他功能不受影响。', error, info.componentStack);
    } catch {
      // 连日志都打不出来时也只保持静默，不让异常逃出错误边界。
    }
    queueMicrotask(() => {
      try {
        this.props.onFailure?.(error);
      } catch {
        // 停用动作失败也到此为止，绝不再向宿主抛。
      }
    });
  }

  render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}
