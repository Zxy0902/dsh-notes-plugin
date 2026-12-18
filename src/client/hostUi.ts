/**
 * DSH Markdown 渲染能力的可选适配层。
 *
 * 笔记插件自身的小控件与图标全部放在插件内；只有完整的 Markdown 渲染器、TeX 和
 * 代码高亮仍由 DSH 提供。这是「依赖 DSH 功能」的部分，所以不能静态解构它：
 * 宿主升级后只要少一个导出，静态解构会在模块求值时直接抛错，连让插件自动停用的
 * 机会都没有。这里只保留命名空间，所有能力都在调用前用 typeof 检查。
 *
 * 客户端打包脚本会把这一项专用依赖改成 `__optionalRequire`：模块缺失时得到空对象，
 * 不抛异常。入口 apply 再用 `hasMarkdownRenderer()` 做预检，能力不齐就完全不注册
 * 任何界面，DSH 主界面照常工作。
 */
import * as hostUiModule from '@deepseek-ai/dsh-client-ui-primitives';
import type { ComponentType, ReactNode } from 'react';

/** 官方 Markdown 代码块复制按钮所需文案。 */
export interface MarkdownCodeLabels {
  copyLabel: string;
  copiedLabel: string;
  toolbarLabels?: {
    codeLabel?: string;
    wrapLabel?: string;
    unwrapLabel?: string;
  };
}

/** 官方 MarkdownText 所需的完整本地化标签。 */
export interface MarkdownLabels {
  code: MarkdownCodeLabels;
  footnotes: string;
}

/** renderCode 委托收到的单个代码围栏。 */
export interface MarkdownDelegateFenceInfo {
  lang: string;
  code: string;
  streaming: boolean;
  meta?: string | undefined;
}

/** 代码高亮器给出的单个 token。 */
export interface HighlightSpan {
  text: string;
  style?: { color?: string };
}

/** 绑定语言后的高亮函数；语法还没加载好时返回 undefined。 */
export type CodeHighlighter = (code: string) => HighlightSpan[][] | undefined;

interface MarkdownTextProps {
  text: string;
  labels: MarkdownLabels;
  variant?: 'body' | 'compact';
}

interface MarkdownDelegateProviderProps {
  renderCode?: (fence: MarkdownDelegateFenceInfo) => ReactNode;
  children?: ReactNode;
}

interface FenceCodeBlockProps {
  lang?: string | undefined;
  code: string;
  streaming: boolean;
  labels: MarkdownCodeLabels;
}

/** 本插件实际使用的 DSH UI 面，全部按可选导出处理。 */
export interface HostUiSurface {
  MarkdownText?: ComponentType<MarkdownTextProps>;
  MarkdownDelegateProvider?: ComponentType<MarkdownDelegateProviderProps>;
  FenceCodeBlock?: ComponentType<FenceCodeBlockProps>;
  FenceMathBlock?: ComponentType<{ code: string }>;
  useCodeHighlighter?: (language: string | undefined) => CodeHighlighter;
  languageForPath?: (path: string) => string | undefined;
}

/** 运行时拿到的宿主 UI 命名空间；模块缺失时打包层会传给这里一个空对象。 */
export const hostUi: Readonly<HostUiSurface> =
  hostUiModule !== null && typeof hostUiModule === 'object'
    ? (hostUiModule as unknown as HostUiSurface)
    : {};

/** 一个能力是否真的是可调用的函数。 */
function isFunction(value: unknown): value is (...args: never[]) => unknown {
  return typeof value === 'function';
}

/**
 * React 组件既可能是普通函数，也可能是 memo / forwardRef 返回的对象；
 * 不能只用 typeof === 'function' 判断，否则官方 MarkdownText（memo）会被误报缺失。
 */
function isComponent(value: unknown): boolean {
  return value !== null && (typeof value === 'function' || typeof value === 'object');
}

/** Markdown 渲染必需的导出名（按稳定顺序报缺失项）。 */
export function missingMarkdownExports(): string[] {
  const missing: string[] = [];
  if (!isComponent(hostUi.MarkdownText)) missing.push('MarkdownText');
  if (!isComponent(hostUi.MarkdownDelegateProvider)) missing.push('MarkdownDelegateProvider');
  if (!isComponent(hostUi.FenceCodeBlock)) missing.push('FenceCodeBlock');
  if (!isComponent(hostUi.FenceMathBlock)) missing.push('FenceMathBlock');
  return missing;
}

/** DSH 是否仍提供笔记预览所需的 Markdown 渲染面。 */
export function hasMarkdownRenderer(): boolean {
  return missingMarkdownExports().length === 0;
}

/**
 * 调用可选的代码高亮 hook。
 *
 * 这个 hook 的实现只在页面生命周期开始时确定，不会在渲染之间出现/消失，所以可以
 * 在类型检查通过后按能力选择；缺失时返回 undefined，让代码视图走纯文本兜底。
 */
export function useOptionalCodeHighlighter(
  language: string | undefined,
): CodeHighlighter | undefined {
  const hook = hostUi.useCodeHighlighter;
  return isFunction(hook) ? hook(language) : undefined;
}
