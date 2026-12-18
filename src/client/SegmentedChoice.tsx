/**
 * 本地分段选择器。
 *
 * 视觉与 DSH 官方 SegmentedControl 保持一致（官方值取自 ui-primitives：
 * 36px 轨道、28px 选项、同款指示块与焦点环），但不直接导入官方 Client 包；
 * 并且语义改用 radiogroup / radio：这里的选项只改变设置值或显示方式，没有
 * 一一对应的 tabpanel，不能像官方 tablist 那样留下悬空的 aria-controls。
 */
import { useEffect, useRef } from 'react';
import type { CSSProperties, JSX, KeyboardEvent } from 'react';

/** 单个分段选项。 */
export interface SegmentedChoiceOption<Value extends string> {
  value: Value;
  label: string;
  disabled?: boolean;
  title?: string;
}

/** 分段选择器属性。 */
export interface SegmentedChoiceProps<Value extends string> {
  /** 根节点 id；保留与官方组件相同的调用约定，便于 debug 和测试。 */
  id: string;
  value: Value;
  options: readonly SegmentedChoiceOption<Value>[];
  onChange: (next: Value) => void;
  /** 整组的无障碍名称。 */
  label: string;
  disabled?: boolean;
  className?: string;
}

type WalkKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End';

/** 方向键与 Home/End 只在可用选项之间移动。 */
function isWalkKey(key: string): key is WalkKey {
  return (
    key === 'ArrowLeft' ||
    key === 'ArrowRight' ||
    key === 'ArrowUp' ||
    key === 'ArrowDown' ||
    key === 'Home' ||
    key === 'End'
  );
}

/** 计算一个方向键落地到哪个可用选项；没有其他选项时为 undefined。 */
function walk<Value extends string>(
  options: readonly SegmentedChoiceOption<Value>[],
  from: number,
  key: WalkKey,
): SegmentedChoiceOption<Value> | undefined {
  const enabled = options.filter((option) => option.disabled !== true);
  if (key === 'Home') return enabled[0];
  if (key === 'End') return enabled[enabled.length - 1];
  const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
  const count = options.length;
  for (let offset = 1; offset < count; offset += 1) {
    const candidate = options[((from + step * offset) % count + count) % count];
    if (candidate !== undefined && candidate.disabled !== true) return candidate;
  }
  return undefined;
}

/**
 * 渲染一组互斥选项。
 *
 * 使用 roving tabindex：Tab 只进入当前选中项，方向键移动并立即选中。
 * 与原生按钮一致，Enter / Space 由浏览器触发 click。
 */
export function SegmentedChoice<Value extends string>({
  id,
  value,
  options,
  onChange,
  label,
  disabled = false,
  className,
}: SegmentedChoiceProps<Value>): JSX.Element {
  const listRef = useRef<HTMLDivElement | null>(null);
  const selected = options.findIndex((option) => option.value === value);

  useEffect(() => {
    const root = listRef.current;
    if (root === null || !root.contains(document.activeElement)) return;
    root.querySelector<HTMLButtonElement>('[role="radio"][aria-checked="true"]')?.focus();
  }, [value]);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (!isWalkKey(event.key)) return;
    event.preventDefault();
    const target = walk(options, selected, event.key);
    if (target !== undefined && target.value !== value) onChange(target.value);
  };

  const indicator = {
    '--dsh-notes-segment-count': String(options.length),
    '--dsh-notes-segment-index': String(Math.max(0, selected)),
  } as CSSProperties;

  return (
    <div
      ref={listRef}
      id={id}
      role="radiogroup"
      aria-label={label}
      className={`dsh-notes__segmentcontrol${className === undefined ? '' : ` ${className}`}`}
      style={indicator}
    >
      <span aria-hidden="true" className="dsh-notes__segmentcontrol-indicator" />
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            id={`${id}-${option.value}`}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            disabled={disabled || option.disabled === true}
            title={option.title}
            className="dsh-notes__segmentcontrol-tab"
            onClick={() => {
              if (!active) onChange(option.value);
            }}
            onKeyDown={onKeyDown}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
