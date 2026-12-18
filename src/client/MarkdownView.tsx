/**
 * Markdown 视图：在官方 MarkdownText 之上补一层 Mermaid 渲染。
 *
 * 官方 0.3 的 MarkdownText 不自带 Mermaid，但提供了两个正式扩展点：
 *   1. `MarkdownDelegateProvider.renderCode` —— 按语言接管「所有」代码围栏；
 *   2. `FenceCodeBlock` / `FenceMathBlock` —— 官方自己的围栏实现。
 * 所以不需要改官方 DOM、也不需要自己重写整个 Markdown 渲染器：
 * 只把 `mermaid` 围栏换成 MermaidDiagram，其余语言交给官方组件，一像素不差。
 *
 * Mermaid 本体（~2.5MB）不塞进 client bundle：
 *   · Host 的 `GET api/dsh-notes/mermaid.js` 直接服务内置的 vendor 文件（离线可用）；
 *   · 只有文档里真的出现 mermaid 围栏时才用 <script> 懒加载一次，加载后挂在
 *     `globalThis.mermaid` 上；之后所有图表共用这一份实例。
 *
 * 打开长文档时不能把所有图表一起塞给 Mermaid 渲染：一篇 1200 行的设计文档可能有
 * 十几个图，每个图都要同步解析、布局、算坐标，十几份挤在同一帧里会把主线程占住数秒，
 * 连带大纲的提取回调都排不上。因此这里做三件事：
 *   1. 懒渲染：只有图表进入视口附近（IntersectionObserver，上下留 400px 预渲染带）
 *      才开始排队；还没滚到的位置只留轻量占位；
 *   2. 串行 + 空闲调度：全页同一时间只渲染一个图，两个图之间让出主线程，优先保证
 *      大纲、滚动和输入响应；点击大纲跳转时，先立即渲染目标上方的图表，避免它们
 *      随后撑开高度把跳转目标顶走；
 *   3. 按「主题 + 源码」缓存 SVG：切走再切回同一篇笔记不用重新计算；复用时把
 *      Mermaid 生成在 id / marker / 样式选择器里的 render id 换成当前实例自己的，
 *      避免文档里重复出现的相同图表产生重复 id。
 * 渲染失败（语法错误、加载不到脚本）时显示错误提示并把原始源码展示出来，
 * 不让整个预览崩掉或变成空白。
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import {
  hostUi,
  type MarkdownDelegateFenceInfo,
  type MarkdownLabels,
} from './hostUi';

/** Mermaid 版本（与 vendor/mermaid.min.js 保持一致）。改版本时同时改这里与 vendor 文件。 */
const MERMAID_VERSION = '11.4.1';

/** 脚本地址：相对文档（DSH 用 <base href="./"> 支持子路径部署）；带版本号方便长缓存。 */
const MERMAID_SCRIPT_SRC = `api/dsh-notes/mermaid.js?v=${MERMAID_VERSION}`;

/** Mermaid 全局对象里本插件用到的最小面。 */
interface MermaidApi {
  initialize(config: Record<string, unknown>): void;
  render(id: string, text: string): Promise<{ svg?: string } | string>;
}

/** 已渲染并缓存的 SVG，以及生成它时 Mermaid 使用的 render id。 */
interface MermaidCacheEntry {
  svg: string;
  renderId: string;
}

/** 等待 Mermaid 后台渲染的任务。 */
interface MermaidJob {
  /** 缓存键：主题 + 源码。相同图表只渲染一次。 */
  key: string;
  code: string;
  dark: boolean;
  /** 首次请求时分配的 render id，后续复用缓存的实例会替换成自己的 id。 */
  renderId: string;
  /** 大纲跳转要用的图表：插队并连续渲染，不必等下一个空闲时段。 */
  urgent: boolean;
  resolve(entry: MermaidCacheEntry): void;
  reject(cause: unknown): void;
}

/** 单个 MermaidDiagram 暴露给大纲跳转的句柄。 */
interface MermaidDiagramHandle {
  /** 当前组件的根节点，用来判断它是否位于大纲目标上方。 */
  anchor(): HTMLElement | null;
  /** 立即渲染，并在成功或失败的结果提交到 DOM 后兑现。 */
  force(): Promise<void>;
}

/** 是否已拿到全局 mermaid。 */
function existingMermaid(): MermaidApi | null {
  const candidate = (globalThis as unknown as { mermaid?: MermaidApi }).mermaid;
  return candidate !== undefined && typeof candidate.render === 'function' ? candidate : null;
}

/** 全页共用一次的加载 Promise：多个图表同时出现也不会注入多份脚本。 */
let mermaidLoading: Promise<MermaidApi> | null = null;

/**
 * 懒加载 Mermaid（只插入一次 script）。
 * @returns 可用的 Mermaid API；加载失败或超时则 reject。
 */
function loadMermaid(): Promise<MermaidApi> {
  const ready = existingMermaid();
  if (ready !== null) return Promise.resolve(ready);
  if (mermaidLoading !== null) return mermaidLoading;

  mermaidLoading = new Promise<MermaidApi>((resolve, reject) => {
    const script = document.createElement('script');
    // 用 document.baseURI 解析相对路径，兼容子路径部署（DSH 注入 <base href="./">）。
    script.src = new URL(MERMAID_SCRIPT_SRC, document.baseURI).href;
    script.async = true;
    script.dataset.dshNotes = 'mermaid';
    let settled = false;
    const finish = (api: MermaidApi | null, error?: Error): void => {
      if (settled) return;
      settled = true;
      if (api !== null) resolve(api);
      else {
        // 失败后移除脚本，下一次再遇到图表时可以重试（例如 Host 临时不可达）。
        script.remove();
        mermaidLoading = null;
        reject(error ?? new Error('Mermaid 加载失败'));
      }
    };
    script.addEventListener('load', () => {
      const api = existingMermaid();
      if (api !== null) finish(api);
      else finish(null, new Error('Mermaid 脚本已加载但没有暴露全局对象'));
    });
    script.addEventListener('error', () => finish(null, new Error('无法加载 Mermaid 脚本')));
    document.head.appendChild(script);
  });
  return mermaidLoading;
}

/** SVG 缓存上限：够覆盖常见文档，又不会让整份文档的图表无限占内存。 */
const MERMAID_CACHE_LIMIT = 64;

/** 已完成的渲染：Map 的插入顺序同时用作简单的 LRU。 */
const mermaidCache = new Map<string, MermaidCacheEntry>();

/** 正在排队或渲染中的请求：相同 key 的调用方共用同一个 Promise。 */
const mermaidPending = new Map<string, Promise<MermaidCacheEntry>>();

/** 后台渲染队列（同一时间只执行队首一个）。 */
const mermaidQueue: MermaidJob[] = [];

/** 当前是否有 Mermaid 正在计算。 */
let mermaidBusy = false;

/** 已排队的空闲调度取消函数；null 表示没有待触发的空闲调度。 */
let mermaidCancelKick: (() => void) | null = null;

/** 页面上挂载的全部图表，仅用于大纲跳转前按位置提前渲染。 */
const mermaidDiagramHandles = new Set<MermaidDiagramHandle>();

/**
 * 等浏览器空闲时执行（最多等 300ms，避免页面持续忙碌时永远轮不到）。
 * @returns 取消调度的函数。
 */
function scheduleMermaidIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(() => run(), { timeout: 300 });
    return () => window.cancelIdleCallback(id);
  }
  // 极老的 WebView 没有 requestIdleCallback，退化为下一宏任务。
  const id = window.setTimeout(run, 16);
  return () => window.clearTimeout(id);
}

/**
 * 把一条 Mermaid 渲染结果放进缓存，超出上限时淘汰最久未用的条目。
 */
function rememberMermaidSvg(key: string, entry: MermaidCacheEntry): void {
  mermaidCache.delete(key);
  mermaidCache.set(key, entry);
  while (mermaidCache.size > MERMAID_CACHE_LIMIT) {
    const oldest = mermaidCache.keys().next().value;
    if (oldest === undefined) break;
    mermaidCache.delete(oldest);
  }
}

/**
 * 把缓存 SVG 里属于原实例的 render id 换成当前实例的 id。
 *
 * Mermaid 会把这个 id 同时写进 `<svg id>`、marker/pattern 的 id 和内部 `<style>`
 * 的选择器；整串替换即可让每个实例拥有独立的命名空间，外观不变。
 */
function specializeMermaidSvg(entry: MermaidCacheEntry, renderId: string): string {
  if (entry.renderId === renderId) return entry.svg;
  return entry.svg.split(entry.renderId).join(renderId);
}

/**
 * 启动队首任务（调用前必须确保当前没有任务在计算）。
 *
 * Mermaid 的 initialize 与 render 共用内部全局状态，并发调用既互相抢主线程，
 * 也有主题配置踩踏的风险，所以这里严格串行。
 */
function pumpMermaidQueue(): void {
  if (mermaidBusy) return;
  const job = mermaidQueue.shift();
  if (job === undefined) return;
  mermaidBusy = true;
  void (async () => {
    try {
      const api = await loadMermaid();
      api.initialize({
        startOnLoad: false,
        // strict：禁用图表里的点击回调/脚本，只当作静态 SVG 展示。
        securityLevel: 'strict',
        suppressErrorRendering: true,
        theme: job.dark ? 'dark' : 'default',
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
      });
      const rendered = await api.render(job.renderId, job.code);
      const svg = typeof rendered === 'string' ? rendered : (rendered.svg ?? '');
      if (svg === '') throw new Error('Mermaid 返回了空图表');
      const entry: MermaidCacheEntry = { svg, renderId: job.renderId };
      rememberMermaidSvg(job.key, entry);
      mermaidPending.delete(job.key);
      job.resolve(entry);
    } catch (cause) {
      // 失败不进缓存，下次遇到同一张图（或重新挂载）可以重试。
      mermaidPending.delete(job.key);
      job.reject(cause);
    } finally {
      mermaidBusy = false;
      kickMermaidQueue();
    }
  })();
}

/**
 * 决定何时启动下一个任务：
 * - 队列里有大纲跳转急用的图 → 立刻开始，连续处理；
 * - 只有滚动触发的普通图 → 等浏览器空闲再开始，别跟首屏绘制、大纲提取和输入抢时间。
 */
function kickMermaidQueue(): void {
  if (mermaidBusy || mermaidQueue.length === 0) return;
  if (mermaidQueue.some((job) => job.urgent)) {
    if (mermaidCancelKick !== null) {
      mermaidCancelKick();
      mermaidCancelKick = null;
    }
    pumpMermaidQueue();
    return;
  }
  if (mermaidCancelKick !== null) return;
  mermaidCancelKick = scheduleMermaidIdle(() => {
    mermaidCancelKick = null;
    pumpMermaidQueue();
  });
}

/**
 * 把某个排队中的请求标成急用并提到普通任务前面。
 * 已经渲染完或正在渲染的请求不受影响（后者本来就马上结束）。
 */
function prioritizeMermaidJob(key: string): void {
  const index = mermaidQueue.findIndex((job) => job.key === key);
  if (index !== -1) {
    const [job] = mermaidQueue.splice(index, 1);
    job.urgent = true;
    const firstNormal = mermaidQueue.findIndex((candidate) => !candidate.urgent);
    mermaidQueue.splice(firstNormal === -1 ? mermaidQueue.length : firstNormal, 0, job);
  }
  kickMermaidQueue();
}

/**
 * 请求一份 Mermaid SVG（命中缓存则同步复用，结果仍是 Promise 便于调用方统一处理）。
 *
 * @param code - Mermaid 源码。
 * @param dark - 是否深色主题（颜色被烘焙进 SVG，必须分开缓存）。
 * @param renderId - 当前组件实例专属的 render id。
 * @param urgent - 是否绕开空闲等待、立即优先渲染（大纲跳转）。
 */
function requestMermaidSvg(
  code: string,
  dark: boolean,
  renderId: string,
  urgent: boolean,
): Promise<string> {
  const key = `${dark ? 'dark' : 'light'}\n${code}`;
  const hit = mermaidCache.get(key);
  if (hit !== undefined) {
    // 重新插入一次，把它标记为最近使用。
    rememberMermaidSvg(key, hit);
    return Promise.resolve(specializeMermaidSvg(hit, renderId));
  }

  let pending = mermaidPending.get(key);
  if (pending === undefined) {
    pending = new Promise<MermaidCacheEntry>((resolve, reject) => {
      mermaidQueue.push({ key, code, dark, renderId, urgent, resolve, reject });
    });
    mermaidPending.set(key, pending);
  }
  if (urgent) prioritizeMermaidJob(key);
  else kickMermaidQueue();
  return pending.then((entry) => specializeMermaidSvg(entry, renderId));
}

/**
 * 重渲染目标标题上方的全部 Mermaid 图，并等它们的结果提交到 DOM。
 *
 * 大纲跳转与阅读位置恢复都按目标当前的文档位置滚动；未渲染的图只是矮占位，
 * 若不等它们完成，图表撑开高度会把目标顶到别处。目标下方的图不影响其位置，
 * 因此不强制；目标自己就是未渲染的图表时也一并等它完成。
 *
 * @param target - 大纲项对应的标题元素。
 */
export async function ensureMermaidBefore(target: HTMLElement): Promise<void> {
  const force: Array<Promise<void>> = [];
  mermaidDiagramHandles.forEach((handle) => {
    const anchor = handle.anchor();
    if (anchor === null) return;
    const position = anchor.compareDocumentPosition(target);
    // DOCUMENT_POSITION_FOLLOWING：目标排在图表之后（即图表在目标上方）；
    // 锚点自己就是图表占位时（position 为 0）也要先渲染，否则恢复的高度会失真。
    if (anchor === target || (position & Node.DOCUMENT_POSITION_FOLLOWING) !== 0) {
      force.push(handle.force());
    }
  });
  if (force.length === 0) return;
  await Promise.all(force);
  // 等两帧：让 React 提交 SVG 后的布局稳定，调用方再量标题坐标。
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

/** 当前是否深色主题（DSH 用 body 上的这个属性表示，明暗切换时会变）。 */
function isDarkTheme(): boolean {
  return document.body.hasAttribute('data-ds-dark-theme');
}

/**
 * 订阅主题变化：主题切换时重新渲染图表（Mermaid 的颜色在渲染时烘焙进 SVG）。
 * @returns 当前是否深色。
 */
function useDarkTheme(): boolean {
  const [dark, setDark] = useState<boolean>(() => isDarkTheme());
  useEffect(() => {
    const observer = new MutationObserver(() => setDark(isDarkTheme()));
    observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

/** Mermaid 图表组件。 */
function MermaidDiagram({ code }: { code: string }): JSX.Element {
  const dark = useDarkTheme();
  const reactId = useId();
  // Mermaid 要求元素 id 是合法的 CSS 选择器片段（useId 带冒号，需要过滤）。
  const safeId = reactId.replace(/[^a-zA-Z0-9_-]/g, '');
  const seq = useRef(0);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  /** 是否已进入视口附近（或大纲跳转要求渲染）：一旦触发就不再撤销。 */
  const [armed, setArmed] = useState(false);
  /** 大纲跳转急用：插队并立即渲染。 */
  const [urgent, setUrgent] = useState(false);
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');
  const [svg, setSvg] = useState('');
  const [message, setMessage] = useState('');
  /** force() 的等待者：结果状态提交到 DOM 后在 effect 里兑现。 */
  const waitersRef = useRef<Array<() => void>>([]);
  const stateRef = useRef(state);
  stateRef.current = state;

  // 懒渲染触发器：图表占位进入视口上下 400px 的预渲染带才开始排队。
  useEffect(() => {
    if (armed) return undefined;
    const node = anchorRef.current;
    if (node === null) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setArmed(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        setArmed(true);
      },
      { rootMargin: '400px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [armed]);

  // 注册给大纲跳转：仅当目标上方还有没开始渲染的图时才会被调用。
  useLayoutEffect(() => {
    const handle: MermaidDiagramHandle = {
      anchor: () => anchorRef.current,
      force: () => {
        if (stateRef.current !== 'loading') return Promise.resolve();
        return new Promise<void>((resolve) => {
          waitersRef.current.push(resolve);
          setArmed(true);
          setUrgent(true);
        });
      },
    };
    mermaidDiagramHandles.add(handle);
    return () => {
      mermaidDiagramHandles.delete(handle);
      // 组件已卸载，等待者不可能再收到状态更新；立即兑现，避免大纲跳转永远等待。
      const waiters = waitersRef.current;
      waitersRef.current = [];
      for (const resolve of waiters) resolve();
    };
  }, []);

  // 结果提交到 DOM 后再兑现 force() 的等待者（成功展示 SVG 或展示错误回退）。
  useEffect(() => {
    if (state === 'loading') return;
    const waiters = waitersRef.current;
    waitersRef.current = [];
    for (const resolve of waiters) resolve();
  }, [state]);

  useEffect(() => {
    if (!armed) return undefined;
    let alive = true;
    setState('loading');
    setMessage('');
    // 同一组件重渲染（代码变化/主题切换）必须换 render id，否则 Mermaid 会复用旧图。
    seq.current += 1;
    const renderId = `dsh-notes-mermaid-${safeId}-${String(seq.current)}`;
    void (async () => {
      try {
        const text = await requestMermaidSvg(code, dark, renderId, urgent);
        if (!alive) return;
        setSvg(text);
        setState('ok');
      } catch (cause) {
        if (!alive) return;
        setMessage(cause instanceof Error ? cause.message : String(cause));
        setState('error');
      }
    })();
    return () => {
      alive = false;
    };
  }, [code, dark, safeId, armed, urgent]);

  if (state === 'ok') {
    return (
      <div
        ref={anchorRef}
        className="dsh-notes__mermaid"
        data-mermaid-state="ok"
        // 图表由本地文档里的 Mermaid 代码生成；strict 模式下不含脚本/事件。
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    );
  }
  if (state === 'error') {
    return (
      <div ref={anchorRef} className="dsh-notes__mermaid dsh-notes__mermaid--error" data-mermaid-state="error">
        <div className="dsh-notes__mermaid-msg" role="note">
          图表渲染失败{message === '' ? '' : `：${message}`}
        </div>
        <pre className="dsh-notes__mermaid-source">
          <code>{code}</code>
        </pre>
      </div>
    );
  }
  return (
    <div
      ref={anchorRef}
      className="dsh-notes__mermaid dsh-notes__mermaid--loading"
      data-mermaid-state="loading"
      role="status"
    >
      {armed ? '正在渲染图表…' : '图表将在滚动到此处时渲染'}
    </div>
  );
}

/** MarkdownView 的属性（与官方 MarkdownText 的常用面保持一致）。 */
export interface MarkdownViewProps {
  text: string;
  labels: MarkdownLabels;
  variant?: 'body' | 'compact';
}

/**
 * 带 Mermaid 支持的 Markdown 渲染。
 *
 * 通过官方 renderCode 委托按语言分流：mermaid → MermaidDiagram；
 * math → FenceMathBlock（官方 KaTeX）；其余 → FenceCodeBlock（官方代码块）。
 * 未传 provider 时官方自身也会给 math 走 FenceMathBlock、其余走 FenceCodeBlock，
 * 所以这里只是把默认分派显式写出来，行为与官方完全一致。
 */
export function MarkdownView({ text, labels, variant = 'body' }: MarkdownViewProps): JSX.Element {
  const MarkdownText = hostUi.MarkdownText;
  const MarkdownDelegateProvider = hostUi.MarkdownDelegateProvider;
  const FenceCodeBlock = hostUi.FenceCodeBlock;
  const FenceMathBlock = hostUi.FenceMathBlock;

  const renderCode = useCallback(
    (fence: MarkdownDelegateFenceInfo): ReactNode => {
      if (fence.lang === 'mermaid') return <MermaidDiagram code={fence.code} />;
      if (fence.lang === 'math' && FenceMathBlock !== undefined) {
        return <FenceMathBlock code={fence.code} />;
      }
      if (FenceCodeBlock !== undefined) {
        return (
        <FenceCodeBlock
          lang={fence.lang}
          code={fence.code}
          streaming={fence.streaming}
          labels={labels.code}
        />
        );
      }
      return (
        <pre className="dsh-notes__markdown-fallback">
          <code>{fence.code}</code>
        </pre>
      );
    },
    [FenceCodeBlock, FenceMathBlock, labels],
  );

  /*
   * 入口 apply 已预检过宿主 Markdown 能力；这里再兜一层，避免测试或热重载时
   * 能力在组件挂载后才消失而直接抛异常。渲染为原始文本比白屏更容易排查。
   */
  if (MarkdownText === undefined || MarkdownDelegateProvider === undefined) {
    return (
      <pre className="dsh-notes__markdown-fallback">
        <code>{text}</code>
      </pre>
    );
  }

  return (
    <MarkdownDelegateProvider renderCode={renderCode}>
      <MarkdownText text={text} labels={labels} variant={variant} />
    </MarkdownDelegateProvider>
  );
}
