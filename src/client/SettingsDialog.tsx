/**
 * 阅读器内的统一设置弹窗。
 *
 * 所有设置都从标签栏右侧的齿轮进入，不再要求用户去 DSH 插件页找配置入口：
 * - 阅读与标签栏：标签最多显示行数、自动换行、Markdown 默认显示方式、大纲默认展开、
 *   底栏默认统计项。这些属于本机界面偏好，保存到 NotesStore，点「保存」后立即生效。
 * - 技能与文件：原插件页里的技能阅读开关、额外技能根目录、单文件读写上限。
 *   这些属于宿主配置，保存时走 `api.saveConfig` 写回 DSH profile；只读部署照旧只展示。
 *
 * 界面沿用官方 Modal 的结构、焦点圈定、Esc 关闭与返回焦点行为（useModalLayer），
 * 只把卡片加宽到 min(560px, 100%) 以容纳说明文字和输入框。
 */
import { useCallback, useEffect, useState } from 'react';
import { SegmentedChoice } from './SegmentedChoice';
import type { PluginConfigValues, NotesApi } from './api';
import type {
  MdViewMode,
  NotesStore,
  ReadingPreferences,
  SplitViewScope,
  StatusMetric,
  TabMaxRows,
  TabOverflowMenuMode,
} from './store';
import { ModalShell } from './Dialogs';
import { messageOf } from './paths';
import type { JSX } from 'react';

/** 设置弹窗属性。 */
export interface NotesSettingsDialogProps {
  api: NotesApi;
  store: NotesStore;
  /** 关闭弹窗（取消、保存成功或右上角关闭）。 */
  onClose: () => void;
}

type TabRowsText = '1' | '2' | '3' | '4' | '5';

const TAB_ROW_OPTIONS: readonly { value: TabRowsText; label: string }[] = [
  { value: '1', label: '1' },
  { value: '2', label: '2' },
  { value: '3', label: '3' },
  { value: '4', label: '4' },
  { value: '5', label: '5' },
];

const MD_MODE_OPTIONS: readonly { value: MdViewMode; label: string }[] = [
  { value: 'edit', label: '编辑' },
  { value: 'split', label: '分栏' },
  { value: 'preview', label: '预览' },
];

const STATUS_METRIC_OPTIONS: readonly { value: StatusMetric; label: string }[] = [
  { value: 'chars', label: '字数' },
  { value: 'lines', label: '行数' },
  { value: 'bytes', label: '字节数' },
];

const TAB_OVERFLOW_MENU_OPTIONS: readonly { value: TabOverflowMenuMode; label: string }[] = [
  { value: 'hidden', label: '仅隐藏标签' },
  { value: 'all', label: '全部标签' },
];

const SPLIT_VIEW_SCOPE_OPTIONS: readonly { value: SplitViewScope; label: string }[] = [
  { value: 'focused', label: '仅聚焦栏' },
  { value: 'both', label: '两栏同步' },
];

const BYTES_PER_MB = 1024 * 1024;

/** 字节 → 界面上的 MB 数字（能整除就显示整数，否则保留两位）。 */
function bytesToMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  return String(Number((bytes / BYTES_PER_MB).toFixed(2)));
}

/** 界面上的 MB → 字节。 */
function mbToBytes(mb: number): number {
  return Math.round(mb * BYTES_PER_MB);
}

/**
 * 一个带说明的开关行。
 *
 * @param props - 标签、说明、当前值、禁用状态与切换回调。
 */
function SwitchRow(props: {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}): JSX.Element {
  return (
    <div className="dsh-notes__configfield">
      <div className="dsh-notes__configfield-head">
        <div className="dsh-notes__configfield-labels">
          <span className="dsh-notes__configfield-label">{props.label}</span>
          <span className="dsh-notes__configfield-hint">{props.hint}</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={props.checked}
          aria-label={props.label}
          disabled={props.disabled === true}
          className={`dsh-notes__configswitch${props.checked ? ' dsh-notes__configswitch--on' : ''}`}
          onClick={() => props.onChange(!props.checked)}
        >
          <span className="dsh-notes__configswitch-thumb" />
        </button>
      </div>
    </div>
  );
}

/**
 * 带 MB 后缀的大小输入框。
 *
 * 只在用户真正编辑时才上报字节；原始字节若不是整 MB，仅看显示值反解会改掉
 * 用户没碰过的字段，所以未编辑就保持原值。非法输入只标红并通知弹窗禁用保存，
 * 不改草稿，也不吞掉用户正在敲的内容。
 */
function SizeField(props: {
  id: string;
  label: string;
  hint: string;
  bytes: number;
  disabled: boolean;
  onChange: (bytes: number) => void;
  onValidityChange: (invalid: boolean) => void;
}): JSX.Element {
  const [text, setText] = useState(() => bytesToMb(props.bytes));
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    setText(bytesToMb(props.bytes));
    setInvalid(false);
    props.onValidityChange(false);
    // bytes 只在重新读取宿主配置后变化；onValidityChange 身份稳定与否不影响显示。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.bytes]);

  return (
    <div className="dsh-notes__configfield">
      <div className="dsh-notes__configfield-labels">
        <label className="dsh-notes__configfield-label" htmlFor={props.id}>
          {props.label}
        </label>
        <span className="dsh-notes__configfield-hint">{props.hint}</span>
      </div>
      <div className="dsh-notes__configunit">
        <input
          id={props.id}
          type="text"
          inputMode="decimal"
          className="dsh-notes__configinput dsh-notes__configinput--unit"
          value={text}
          disabled={props.disabled}
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            const next = event.target.value;
            setText(next);
            const parsed = Number(next.trim());
            const usable = next.trim() !== '' && Number.isFinite(parsed) && parsed > 0;
            setInvalid(!usable);
            props.onValidityChange(!usable);
            if (usable) props.onChange(mbToBytes(parsed));
          }}
          onBlur={() => {
            if (text.trim() === '') {
              setText(bytesToMb(props.bytes));
              setInvalid(false);
              props.onValidityChange(false);
            }
          }}
        />
        <span className="dsh-notes__configunit-suffix">MB</span>
      </div>
      {invalid ? (
        <p className="dsh-notes__configerror" role="alert">
          请填一个大于 0 的数（单位 MB）。
        </p>
      ) : null}
    </div>
  );
}

/**
 * 统一的「笔记设置」弹窗。
 *
 * @param props - 插件 API、状态仓库与关闭回调。
 */
export function NotesSettingsDialog({ api, store, onClose }: NotesSettingsDialogProps): JSX.Element {
  const snapshot = store.getSnapshot();
  const [prefs, setPrefs] = useState<ReadingPreferences>({
    wordWrap: snapshot.wordWrap,
    mdViewMode: snapshot.mdViewMode,
    outlineOpen: snapshot.outlineOpen,
    tabMaxRows: snapshot.tabMaxRows,
    tabOverflowMenu: snapshot.tabOverflowMenu,
    splitViewScope: snapshot.splitViewScope,
    statusMetric: snapshot.statusMetric,
  });

  const [hostSaved, setHostSaved] = useState<PluginConfigValues | null>(null);
  const [hostDraft, setHostDraft] = useState<PluginConfigValues | null>(null);
  const [rootsText, setRootsText] = useState('');
  const [writable, setWritable] = useState(false);
  const [hostLoading, setHostLoading] = useState(true);
  const [hostError, setHostError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [invalidRead, setInvalidRead] = useState(false);
  const [invalidWrite, setInvalidWrite] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // 打开弹窗就读取宿主配置；失败只影响「技能与文件」区，不影响本地阅读偏好保存。
  useEffect(() => {
    let alive = true;
    setHostLoading(true);
    setHostError(null);
    api
      .getConfig()
      .then((reply) => {
        if (!alive) return;
        if (reply.values === undefined) throw new Error('宿主没有返回配置值');
        const values = reply.values;
        setHostSaved(values);
        setHostDraft(values);
        setRootsText(values.skillRoots.join('\n'));
        setWritable(reply.writable === true);
      })
      .catch((cause: unknown) => {
        if (alive) setHostError(messageOf(cause));
      })
      .finally(() => {
        if (alive) setHostLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [api, reloadNonce]);

  const normalizedRoots = rootsText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');

  const hostControlsDisabled = !writable || saving || hostDraft === null || hostLoading;
  const hostDirty =
    hostDraft !== null &&
    hostSaved !== null &&
    (hostDraft.skillsReading !== hostSaved.skillsReading ||
      hostDraft.maxReadBytes !== hostSaved.maxReadBytes ||
      hostDraft.maxWriteBytes !== hostSaved.maxWriteBytes ||
      normalizedRoots.length !== hostSaved.skillRoots.length ||
      normalizedRoots.some((root, index) => root !== hostSaved.skillRoots[index]));
  const prefsDirty =
    prefs.wordWrap !== snapshot.wordWrap ||
    prefs.mdViewMode !== snapshot.mdViewMode ||
    prefs.outlineOpen !== snapshot.outlineOpen ||
    prefs.tabMaxRows !== snapshot.tabMaxRows ||
    prefs.tabOverflowMenu !== snapshot.tabOverflowMenu ||
    prefs.splitViewScope !== snapshot.splitViewScope ||
    prefs.statusMetric !== snapshot.statusMetric;
  const dirty = prefsDirty || hostDirty;

  const requestClose = useCallback(() => {
    if (!saving) onClose();
  }, [onClose, saving]);

  const save = useCallback(async (): Promise<void> => {
    if (saving || invalidRead || invalidWrite || !dirty) return;
    setSaving(true);
    setSaveError(null);
    try {
      if (hostDirty && hostDraft !== null && hostSaved !== null) {
        if (!writable) throw new Error('当前部署不支持修改宿主配置');
        const patch: Partial<PluginConfigValues> = {};
        if (hostDraft.skillsReading !== hostSaved.skillsReading) {
          patch.skillsReading = hostDraft.skillsReading;
        }
        if (hostDraft.maxReadBytes !== hostSaved.maxReadBytes) {
          patch.maxReadBytes = hostDraft.maxReadBytes;
        }
        if (hostDraft.maxWriteBytes !== hostSaved.maxWriteBytes) {
          patch.maxWriteBytes = hostDraft.maxWriteBytes;
        }
        const rootsChanged =
          normalizedRoots.length !== hostSaved.skillRoots.length ||
          normalizedRoots.some((root, index) => root !== hostSaved.skillRoots[index]);
        if (rootsChanged) patch.skillRoots = normalizedRoots;
        await api.saveConfig(patch);
      }
      store.setReadingPreferences(prefs);
      onClose();
    } catch (cause: unknown) {
      setSaveError(messageOf(cause));
    } finally {
      setSaving(false);
    }
  }, [
    api,
    dirty,
    hostDirty,
    hostDraft,
    hostSaved,
    invalidRead,
    invalidWrite,
    normalizedRoots,
    onClose,
    prefs,
    saving,
    store,
    writable,
  ]);

  return (
    <ModalShell
      title="笔记设置"
      className="dsh-notes__dialog--settings"
      onClose={requestClose}
      footer={
        <>
          {saveError === null ? null : (
            <span className="dsh-notes__settings-error" role="alert">
              保存失败：{saveError}
            </span>
          )}
          <button
            type="button"
            className="dsh-notes__btn dsh-notes__btn--md"
            disabled={saving}
            onClick={requestClose}
          >
            取消
          </button>
          <button
            type="button"
            className="dsh-notes__btn dsh-notes__btn--md dsh-notes__btn--primary"
            disabled={saving || !dirty || invalidRead || invalidWrite}
            onClick={() => void save()}
          >
            {saving ? '保存中…' : '保存'}
          </button>
        </>
      }
    >
      <div className="dsh-notes__settings">
        <p className="dsh-notes__configintro">
          阅读与界面偏好在保存后立即生效，只保存在当前浏览器；技能与文件设置写入 DSH 的本插件配置。
        </p>

        <h3 className="dsh-notes__settings-title">阅读与标签栏</h3>
        <div className="dsh-notes__settings-card">
        <div className="dsh-notes__configfield">
          <div className="dsh-notes__configfield-head">
            <div className="dsh-notes__configfield-labels">
              <span className="dsh-notes__configfield-label">标签栏最多显示行数</span>
              <span className="dsh-notes__configfield-hint">
                1 行为单行；最多 5 行。达到上限后放不下的标签收进右侧溢出下拉。
              </span>
            </div>
            <SegmentedChoice
              id="notes-setting-tab-rows"
              value={String(prefs.tabMaxRows) as TabRowsText}
              options={TAB_ROW_OPTIONS}
              onChange={(next) => setPrefs({ ...prefs, tabMaxRows: Number(next) as TabMaxRows })}
              label="标签栏最多显示行数"
              className="dsh-notes__settings-segments dsh-notes__settings-segments--rows"
            />
          </div>
        </div>

        <div className="dsh-notes__configfield">
          <div className="dsh-notes__configfield-head">
            <div className="dsh-notes__configfield-labels">
              <span className="dsh-notes__configfield-label">多行折叠菜单</span>
              <span className="dsh-notes__configfield-hint">
                多行放不下的标签会收进右侧溢出箭头。默认只列被隐藏的标签，避免重复；也可改为列出全部标签。单行横向滚动时始终列出全部。
              </span>
            </div>
            <SegmentedChoice
              id="notes-setting-tab-overflow"
              value={prefs.tabOverflowMenu}
              options={TAB_OVERFLOW_MENU_OPTIONS}
              onChange={(next) => setPrefs({ ...prefs, tabOverflowMenu: next })}
              label="多行标签折叠菜单的内容"
              className="dsh-notes__settings-segments"
            />
          </div>
        </div>

        <div className="dsh-notes__configfield">
          <div className="dsh-notes__configfield-head">
            <div className="dsh-notes__configfield-labels">
              <span className="dsh-notes__configfield-label">双栏时编辑 / 预览作用范围</span>
              <span className="dsh-notes__configfield-hint">
                左右双栏下公共的「编辑 / 预览」按钮只切换当前聚焦栏，或同时切换左右两栏的 Markdown（txt / 代码保持各自规则）。
              </span>
            </div>
            <SegmentedChoice
              id="notes-setting-split-scope"
              value={prefs.splitViewScope}
              options={SPLIT_VIEW_SCOPE_OPTIONS}
              onChange={(next) => setPrefs({ ...prefs, splitViewScope: next })}
              label="双栏时编辑与预览的作用范围"
              className="dsh-notes__settings-segments"
            />
          </div>
        </div>

        <SwitchRow
          label="自动换行"
          hint="只影响显示，不会往文件里写入换行符；代码染色时暂不折行。与底栏的「换行」按钮同步。"
          checked={prefs.wordWrap}
          onChange={(next) => setPrefs({ ...prefs, wordWrap: next })}
        />

        <div className="dsh-notes__configfield">
          <div className="dsh-notes__configfield-head">
            <div className="dsh-notes__configfield-labels">
              <span className="dsh-notes__configfield-label">Markdown 默认显示方式</span>
              <span className="dsh-notes__configfield-hint">下次打开 Markdown 时使用；当前标签的临时切换不受影响。</span>
            </div>
            <SegmentedChoice
              id="notes-setting-md-mode"
              value={prefs.mdViewMode}
              options={MD_MODE_OPTIONS}
              onChange={(next) => setPrefs({ ...prefs, mdViewMode: next })}
              label="Markdown 默认显示方式"
              className="dsh-notes__settings-segments"
            />
          </div>
        </div>

        <SwitchRow
          label="默认展开大纲"
          hint="有标题的 Markdown 文档在阅读时显示右侧大纲；也可以随时从文档头切换。"
          checked={prefs.outlineOpen}
          onChange={(next) => setPrefs({ ...prefs, outlineOpen: next })}
        />

        <div className="dsh-notes__configfield">
          <div className="dsh-notes__configfield-head">
            <div className="dsh-notes__configfield-labels">
              <span className="dsh-notes__configfield-label">底栏统计项</span>
              <span className="dsh-notes__configfield-hint">
                点击底栏的数字可在字数、逻辑行数、UTF-8 原始字节数之间循环切换；字节数含空白与未保存改动。
              </span>
            </div>
            <SegmentedChoice
              id="notes-setting-stat-metric"
              value={prefs.statusMetric}
              options={STATUS_METRIC_OPTIONS}
              onChange={(next) => setPrefs({ ...prefs, statusMetric: next })}
              label="底栏统计项"
              className="dsh-notes__settings-segments"
            />
          </div>
        </div>
        </div>

        <h3 className="dsh-notes__settings-title">技能与文件</h3>
        {hostLoading ? (
          <p className="dsh-notes__confignote">正在读取宿主配置…</p>
        ) : hostDraft === null ? (
          <p className="dsh-notes__confignote">
            读取插件配置失败：{hostError ?? '未知错误'}
            <button type="button" className="dsh-notes__configbtn" onClick={() => setReloadNonce((n) => n + 1)}>
              重试
            </button>
          </p>
        ) : (
          <>
            {writable ? null : (
              <p className="dsh-notes__confignote">
                当前部署不支持从界面修改插件配置，下列技能与文件设置只读；阅读与标签栏偏好仍可保存。
              </p>
            )}
            <div className="dsh-notes__settings-card">
            <SwitchRow
              label="启用技能阅读"
              hint="关掉后文件夹下拉里不再出现「浏览技能…」，技能页也会收起。"
              checked={hostDraft.skillsReading}
              disabled={hostControlsDisabled}
              onChange={(next) => setHostDraft({ ...hostDraft, skillsReading: next })}
            />

            <SizeField
              key={`read-${hostSaved?.maxReadBytes ?? 0}`}
              id="notes-setting-max-read"
              label="单个文件读取上限"
              hint="超过这个大小的文件在阅读器里打不开。"
              bytes={hostDraft.maxReadBytes}
              disabled={hostControlsDisabled}
              onChange={(bytes) => setHostDraft({ ...hostDraft, maxReadBytes: bytes })}
              onValidityChange={setInvalidRead}
            />
            <SizeField
              key={`write-${hostSaved?.maxWriteBytes ?? 0}`}
              id="notes-setting-max-write"
              label="单个文件写入上限"
              hint="保存时超过这个大小会被拒绝。"
              bytes={hostDraft.maxWriteBytes}
              disabled={hostControlsDisabled}
              onChange={(bytes) => setHostDraft({ ...hostDraft, maxWriteBytes: bytes })}
              onValidityChange={setInvalidWrite}
            />

            <div className="dsh-notes__configfield">
              <div className="dsh-notes__configfield-labels">
                <label className="dsh-notes__configfield-label" htmlFor="notes-setting-skill-roots">
                  额外的技能目录
                </label>
                <span className="dsh-notes__configfield-hint">
                  每行一个绝对路径。留空表示只用 DSH 约定的位置（项目 .dsh/skills、~/.dsh/skills 等）。
                </span>
              </div>
              <textarea
                id="notes-setting-skill-roots"
                className="dsh-notes__configtextarea"
                rows={3}
                value={rootsText}
                disabled={hostControlsDisabled}
                onChange={(event) => setRootsText(event.target.value)}
              />
            </div>
            </div>
          </>
        )}
      </div>
    </ModalShell>
  );
}
