/**
 * 编辑框的撤销 / 重做（⌘Z / ⌘⇧Z / Ctrl+Y）。
 *
 * 【为什么不能靠浏览器原生撤销】textarea 在 React 里是受控组件，任何一次
 * 程序化写 value（切标签页回来恢复草稿、撤销后写回……）都会把浏览器的
 * 撤销栈整个清空 —— 表现就是「按了 ⌘Z 没反应」，切一次标签页历史就没了。
 * 所以历史必须自己记。
 *
 * 【记录的是增量不是快照】快照做法每个撤销步存一份全文，长文件 × 几百步
 * 轻松吃掉几十 MB。这里每步只存被改的那一小段：
 *   `{ start, removed, inserted, before, after }`
 * 撤销把 inserted 换回 removed，重做反向。内存与编辑量成正比，与文件大小无关。
 *
 * 【合并规则】决定「哪些连续按键算同一步」：
 *   · 连续打字（光标正好接在上一步插入内容的末尾、间隔 500ms 内）并成
 *     一步 —— ⌘Z 一次回退一小段，而不是一个字符；一步最多活 4 秒，
 *     长时间快打也会切成多段，不会「一按 ⌘Z 整段蒸发」；
 *   · 回车强制另起一步 —— 段落是天然的回退边界；
 *   · 删除另起一步，但连续删除彼此合并 —— 先打字再回格，第一下 ⌘Z 恢复
 *     被删的内容，第二下才回退打字，与原生编辑器手感一致；
 *   · 选区替换、粘贴、拖入文字：动了选区或内容超过一个字符的，单独成步；
 *   · 中文输入法（composition）整个过程只算一步，中间的候选字状态不记录。
 */
/** 两条相邻按键记成同一步的最大间隔（毫秒）。 */
const MERGE_MS = 500;

/**
 * 一步最多「活」多久（毫秒）。
 *
 * 只看相邻间隔有个漏洞：只要不停手，间隔永远小于 500ms，五分钟的字会并成
 * **一步**，⌘Z 一按整段蒸发。所以一步从诞生起最多活 4 秒，到点强制封笔 ——
 * 连续快打也会被切成约一句话一段的粒度。
 */
const GROUP_MS = 4000;

/** 最多保留多少步。增量很小，250 步足够覆盖一整次写作会话。 */
const MAX_STEPS = 250;

/** 一个撤销步：把文本中 [start, start + inserted.length) 换成 removed。 */
interface Step {
  /**
   * 变更起点。它同时是变更前文本和变更后文本里这段内容的起点 ——
   * 差异计算取的是公共前缀长度，所以两个口径天然一致。
   */
  start: number;
  /** 被删掉的内容（撤销时放回去）。 */
  removed: string;
  /** 新写入的内容（重做时放回去）。 */
  inserted: string;
  /** 这步**之前**的光标：撤销落到这里，用户接着删接着打都顺手。 */
  before: { start: number; end: number };
  /** 这步**之后**的光标：重做落到这里。 */
  after: { start: number; end: number };
  /** 最后一次并入这步的时刻，用于相邻间隔判断。 */
  time: number;
  /** 这步诞生的时刻，用于整体时长封顶（见 GROUP_MS）。 */
  born: number;
}

/** 撤销 / 重做的结果：新文本 + 要恢复到的光标。 */
export interface UndoResult {
  text: string;
  selection: { start: number; end: number };
}

/** 纯逻辑类，不依赖 React —— 这样能在页面里脱离组件直接验证。 */
export class UndoHistory {
  private steps: Step[] = [];
  private redoSteps: Step[] = [];
  /** 还没「封笔」的当前步：连续打字期间不断往里并，撤销时它先被回退。 */
  private open: Step | null = null;
  /** 类内部记录的最新文本；record / undo / redo 都会同步它。 */
  private lastText = '';
  /** 编辑**前**的光标。由调用方通过 selectionchange / keydown 喂进来。 */
  private lastSelection = { start: 0, end: 0 };
  /** 输入法组字期间不记录（见 compositionStart / compositionEnd）。 */
  private composing_ = false;

  /** 供外部判断「text 变化是否来自编辑」：相等就是自己记过的，不用重置。 */
  get text(): string {
    return this.lastText;
  }

  get canUndo(): boolean {
    return this.open !== null || this.steps.length > 0;
  }

  get canRedo(): boolean {
    return this.redoSteps.length > 0;
  }

  /** 输入法组字进行中（外部据此跳过「文本变了 → 重置历史」的检查）。 */
  get composing(): boolean {
    return this.composing_;
  }

  /** 输入法组字开始：中间状态不进历史。 */
  compositionStart(): void {
    this.composing_ = true;
  }

  /** 输入法组字结束：整段候选结果只算一步。 */
  compositionEnd(editor: HTMLTextAreaElement): void {
    this.composing_ = false;
    // 组字期间 record 被跳过，lastText 还停在组字前 —— 现在把整段差异
    // 一次记进来。取消组字（什么都没打）时差异为空，record 自己会跳过。
    this.record(editor.value, { start: editor.selectionStart, end: editor.selectionEnd });
  }

  /** 光标变了（点击、方向键、程序化 setSelectionRange 都算）。 */
  noteSelection(start: number, end: number): void {
    this.lastSelection = { start, end };
  }

  /** 外部把文本整个换掉（载入文件、恢复草稿、外部重载）时调用：历史作废。 */
  reset(text: string): void {
    this.steps = [];
    this.redoSteps = [];
    this.open = null;
    this.lastText = text;
  }

  /**
   * 记录一次编辑。
   *
   * `selection` 是**本次编辑之后**的光标（textarea 的 selectionStart/End）。
   * 编辑**之前**的光标不从这里拿 —— onChange 触发时 DOM 光标已经动了，
   * 只能靠 noteSelection 持续跟踪。
   */
  record(nextText: string, selection: { start: number; end: number }, now = Date.now()): void {
    if (this.composing_) return; // 组字中间态：不记（compositionEnd 统一补记）
    const prev = this.lastText;
    const change = this.locateChange(prev, nextText);
    this.lastText = nextText;
    // 内容没变（选区拖动、空组字）：只同步文本，不动历史。
    if (change.inserted.length === 0 && change.removed.length === 0) return;

    const open = this.open;
    const mergeable =
      open !== null &&
      now - open.time <= MERGE_MS &&
      now - open.born <= GROUP_MS &&
      this.tryMerge(open, change, selection, now);
    if (mergeable) return;
    // 并不进去：封笔上一步，另起新步。新步意味着历史分叉，重做作废。
    this.seal();
    this.open = {
      start: change.start,
      removed: change.removed,
      inserted: change.inserted,
      before: this.lastSelection,
      after: { ...selection },
      time: now,
      born: now,
    };
    this.redoSteps = [];
    this.trim();
  }

  /** 撤销一步；没有可撤的返回 null。 */
  undo(): UndoResult | null {
    let step = this.open;
    if (step === null) {
      step = this.steps.pop() ?? null;
      if (step === null) return null;
    } else {
      this.open = null;
    }
    const text = applyStep(this.lastText, step, 'undo');
    this.lastText = text;
    this.redoSteps.push(step);
    return { text, selection: step.before };
  }

  /** 重做一步；没有可重的返回 null。 */
  redo(): UndoResult | null {
    const step = this.redoSteps.pop();
    if (step === undefined) return null;
    const text = applyStep(this.lastText, step, 'redo');
    this.lastText = text;
    // 重做回来的步重新入栈：继续撤销能再次回到它。
    this.steps.push(step);
    return { text, selection: step.after };
  }

  // -------------------------------------------------------------------------

  /**
   * 把一次编辑并入当前步。能并才并，不能就返回 false（调用方另起新步）。
   *
   * 只认「纯插入的延伸」与「纯删除的延伸」；一步里同时有插有删（替换）会
   * 让回退语义变糊，所以纯度不够就独立成步。
   */
  private tryMerge(
    open: Step,
    change: { start: number; removed: string; inserted: string },
    selection: { start: number; end: number },
    now: number,
  ): boolean {
    // 编辑前的光标不是上一步的落点 —— 用户点过别处，不并。
    if (this.lastSelection.start !== open.after.start || this.lastSelection.end !== open.after.end) {
      return false;
    }
    // 动了选区（替换/剪切）：单独成步。
    if (this.lastSelection.start !== this.lastSelection.end) return false;
    // 粘贴、拖入（一次进来一段）：单独成步。
    if (change.inserted.length > 1) return false;
    // 回车是段落边界：即使间隔很短也另起一步，⌘Z 才能按段落回退。
    if (change.inserted.includes('\n') || change.removed.includes('\n')) return false;

    if (change.inserted.length === 1 && change.removed.length === 0) {
      // 连续打字：上一步必须是纯插入，且新字符正好接在它末尾。
      if (open.removed === '' && change.start === open.start + open.inserted.length) {
        open.inserted += change.inserted;
        open.after = { ...selection };
        open.time = now;
        return true;
      }
      return false;
    }
    if (change.inserted.length === 0 && change.removed.length === 1) {
      // 连续删除：上一步必须是纯删除。
      if (open.inserted !== '') return false;
      // 回格往左扩：新删的区间正好贴在已删区间左侧。
      if (change.start + change.removed.length === open.start) {
        open.start = change.start;
        open.removed = change.removed + open.removed;
        open.after = { ...selection };
        open.time = now;
        return true;
      }
      // Delete 往右扩：新删的区间正好从已删区间起点开始。
      if (change.start === open.start) {
        open.removed += change.removed;
        open.after = { ...selection };
        open.time = now;
        return true;
      }
      return false;
    }
    return false;
  }

  /** 把当前步封进撤销栈。 */
  private seal(): void {
    const open = this.open;
    if (open === null) return;
    this.open = null;
    this.steps.push(open);
    this.trim();
  }

  private trim(): void {
    // 未封笔的当前步也是一步 —— 只数 steps 的话，总历史上限会悄悄多出一步。
    const total = this.steps.length + (this.open !== null ? 1 : 0);
    if (total > MAX_STEPS) this.steps.splice(0, total - MAX_STEPS);
  }

  /**
   * 找出两段文本的差异区间：公共前缀 + 公共后缀，剩下的就是变更。
   *
   * O(n) 一次扫完；对打字、回格这类 1 字符编辑就是常数开销。
   */
  private locateChange(prev: string, next: string): { start: number; removed: string; inserted: string } {
    let start = 0;
    const maxPrefix = Math.min(prev.length, next.length);
    while (start < maxPrefix && prev.charCodeAt(start) === next.charCodeAt(start)) start += 1;
    let endPrev = prev.length;
    let endNext = next.length;
    while (endPrev > start && endNext > start && prev.charCodeAt(endPrev - 1) === next.charCodeAt(endNext - 1)) {
      endPrev -= 1;
      endNext -= 1;
    }
    return { start, removed: prev.slice(start, endPrev), inserted: next.slice(start, endNext) };
  }
}

/** 按方向把一步落回文本。 */
function applyStep(text: string, step: Step, direction: 'undo' | 'redo'): string {
  if (direction === 'undo') {
    return text.slice(0, step.start) + step.removed + text.slice(step.start + step.inserted.length);
  }
  return text.slice(0, step.start) + step.inserted + text.slice(step.start + step.removed.length);
}

// ----------------------------------------------------------------------------

import { useCallback, useEffect, useRef } from 'react';

/** useUndo 暴露给组件的接口。 */
export interface UndoApi {
  /**
   * 记录一次编辑。
   *
   * `source` 传编辑框（打字路径，光标从 DOM 拿）或选区对象（Tab 缩进这类
   * 程序化编辑，光标是算出来的）。组字中间态会被跳过。
   */
  record(next: string, source: HTMLTextAreaElement | { start: number; end: number }): void;
  /** 输入法组字开始 / 结束（textarea 的 onCompositionStart/End 里调）。 */
  compositionStart(): void;
  compositionEnd(editor: HTMLTextAreaElement): void;
  /** 立刻把编辑框当前光标喂给历史（keydown 最前面调，保证拿到编辑前光标）。 */
  noteSelection(editor: HTMLTextAreaElement): void;
  /** 撤销 / 重做；返回 null 表示到头了。 */
  undo(): UndoResult | null;
  redo(): UndoResult | null;
  /** 外部整个换掉了文本（载入文件、恢复草稿）：历史作废，以该文本为新基线。 */
  reset(text: string): void;
  /** 组字进行中（外部据此跳过「文本变了 → 重置历史」的检查）。 */
  isComposing(): boolean;
  /** 类内部记录的最新文本；与受控 text 不等说明变化来自外部，应 reset。 */
  readonly text: string;
}

/**
 * 撤销 / 重做的 React 壳。
 *
 * 生命周期：每个 EditorPane 一个实例（组件按 tab.id 有 key，切标签页会重
 * 挂载）—— 所以历史天然按标签页隔离，切回来重新开始记。跨标签页保留历史
 * 需要全局注册表，当前没有这个诉求，先不做。
 */
export function useUndo(): UndoApi {
  const ref = useRef<UndoHistory | null>(null);
  if (ref.current === null) ref.current = new UndoHistory();
  const history = ref.current;

  const record = useCallback(
    (next: string, source: HTMLTextAreaElement | { start: number; end: number }) => {
      const selection =
        source instanceof HTMLTextAreaElement
          ? { start: source.selectionStart, end: source.selectionEnd }
          : source;
      history.record(next, selection);
    },
    [history],
  );

  const compositionStart = useCallback(() => history.compositionStart(), [history]);

  const compositionEnd = useCallback(
    (editor: HTMLTextAreaElement) => history.compositionEnd(editor),
    [history],
  );

  const noteSelection = useCallback(
    (editor: HTMLTextAreaElement) => history.noteSelection(editor.selectionStart, editor.selectionEnd),
    [history],
  );

  const undo = useCallback(() => history.undo(), [history]);
  const redo = useCallback(() => history.redo(), [history]);
  const reset = useCallback((value: string) => history.reset(value), [history]);
  const isComposing = useCallback(() => history.composing, [history]);

  /**
   * 全局监听光标变化：点击、方向键移动光标不经过 onChange，只有这里能
   * 跟上。只在光标属于某个 textarea 时采纳 —— 查找框是 input，不会串。
   */
  useEffect(() => {
    const onSelectionChange = (): void => {
      const el = document.activeElement;
      if (el instanceof HTMLTextAreaElement) {
        history.noteSelection(el.selectionStart, el.selectionEnd);
      }
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [history]);

  return {
    record,
    compositionStart,
    compositionEnd,
    noteSelection,
    undo,
    redo,
    reset,
    isComposing,
    get text() {
      return history.text;
    },
  };
}
