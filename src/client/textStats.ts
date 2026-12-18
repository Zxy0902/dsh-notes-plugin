/**
 * 底栏文档统计的纯函数。
 *
 * 三项口径固定，切换按钮只换展示，不改统计含义：
 * - 字数：去掉所有空白后的字符数（emoji 等辅助平面字符按一个字算）；
 * - 行数：逻辑行数，只由换行符决定，不受自动换行或窗口宽度影响；
 * - 字节数：当前正文按 UTF-8 编码后的原始字节数，包含空白与换行。
 *
 * 字节数按编辑框里的当前文本计算（含未保存改动），不是磁盘上尚未落盘的旧文件大小。
 */

/** 底栏可切换的统计指标。 */
export type StatusMetric = 'chars' | 'lines' | 'bytes';

/** 三项指标的循环顺序。 */
export const STATUS_METRICS: readonly StatusMetric[] = ['chars', 'lines', 'bytes'];

/**
 * 返回点击后的下一项统计指标。
 *
 * @param current - 当前显示的指标。
 * @returns 下一项；顺序为字数 → 行数 → 字节数 → 字数。
 */
export function nextStatusMetric(current: StatusMetric): StatusMetric {
  const index = STATUS_METRICS.indexOf(current);
  return STATUS_METRICS[(index + 1) % STATUS_METRICS.length] ?? 'chars';
}

/**
 * 字数：不计空白的字符数，辅助平面字符按一个字符算。
 *
 * @param text - 当前正文。
 * @returns 去除所有 Unicode 空白后的字符数。
 */
export function countTextChars(text: string): number {
  const cleaned = text.replace(/\s/g, '');
  return /[\uD800-\uDBFF][\uDC00-\uDFFF]/.test(cleaned) ? [...cleaned].length : cleaned.length;
}

/**
 * 行数：按换行符计算的逻辑行数。
 *
 * 空文档算 1 行；末尾换行会多出一个空行（"a\n" 是 2 行），
 * 这与文本编辑器的逻辑行口径一致。支持 CRLF、LF 与单独的 CR。
 *
 * @param text - 当前正文。
 * @returns 逻辑行数。
 */
export function countTextLines(text: string): number {
  if (text === '') return 1;
  let lines = 1;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code === 10) {
      lines += 1;
    } else if (code === 13) {
      lines += 1;
      // CRLF 是一个换行，不能算成两行。
      if (text.charCodeAt(index + 1) === 10) index += 1;
    }
  }
  return lines;
}

/** 复用同一个编码器，避免每次重算都重新创建。 */
const utf8Encoder = new TextEncoder();

/**
 * 字节数：当前正文按 UTF-8 编码的原始字节数。
 *
 * 不自动换算为 KB/MB；包含空格、制表符与换行，口径与保存到磁盘的编码一致。
 *
 * @param text - 当前正文。
 * @returns 原始字节数。
 */
export function countUtf8Bytes(text: string): number {
  return utf8Encoder.encode(text).length;
}
