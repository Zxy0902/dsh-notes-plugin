/**
 * 笔记插件 Host 路由的浏览器端客户端。
 *
 * 路由路径刻意写成「文档相对」（不带前导斜杠）：DSH 用 `<base href="./">` 提供
 * GUI，子路径部署（如 /dsh/dsh/）下根绝对路径 /api/... 会逃出前缀而 404，
 * 官方客户端同样用 `api/session.list` 这种写法。
 *
 * 宿主侧有信任围栏（仅 loopback），这里不做额外鉴权。
 */

/** 路由路径（与 Host 的 ROUTES 字面量一一对应）。 */
export const API = {
  list: 'api/dsh-notes/list',
  searchFiles: 'api/dsh-notes/search-files',
  config: 'api/dsh-notes/config',
  read: 'api/dsh-notes/read',
  write: 'api/dsh-notes/write',
  create: 'api/dsh-notes/create',
  remove: 'api/dsh-notes/remove',
  move: 'api/dsh-notes/move',
  rename: 'api/dsh-notes/rename',
  health: 'api/dsh-notes/health',
  skills: 'api/dsh-notes/skills',
  skillContent: 'api/dsh-notes/skill-content',
  readSkillFile: 'api/dsh-notes/read-skill-file',
  skillTree: 'api/dsh-notes/skill-tree',
  globalInstructions: 'api/dsh-notes/global-instructions',
  readGlobalInstruction: 'api/dsh-notes/read-global-instruction',
  writeGlobalInstruction: 'api/dsh-notes/write-global-instruction',
} as const;

/** 宿主能力探测结果。 */
export interface HostHealth {
  ok: boolean;
  plugin: string;
  home: string;
  /** 本平台是否支持删除到系统回收站；false 时客户端不显示删除入口。 */
  canDelete: boolean;
  /**
   * 宿主平台（`process.platform`，如 `darwin`/`win32`/`linux`）。
   *
   * 用来挑跟随平台的文案：系统对「定位到文件」的叫法各不相同
   * （访达 / 资源管理器 / 文件管理器）。旧宿主没有该字段，按通用说法兜底。
   */
  platform?: string;
  /**
   * 是否启用「技能」阅读（插件配置 `skillsReading`，默认开）。
   *
   * 旧宿主没有这个字段，按「开」处理 —— 那时技能功能本来就存在。
   */
  skillsReading?: boolean;
}

/** 目录项。 */
export interface DirEntry {
  name: string;
  path: string;
  kind: 'directory' | 'file' | 'other';
  editable: boolean;
  size?: number;
  mtimeMs?: number;
}

/** 目录列举结果。 */
export interface DirListing {
  path: string;
  root: string;
  entries: DirEntry[];
}

/** 文件读取结果。 */
export interface FileContent {
  path: string;
  content: string;
  size: number;
  mtimeMs: number;
}

/** 文件名搜索的一条命中。 */
export interface FileSearchHit {
  /** 完整路径。 */
  path: string;
  /** 文件名（不含目录）。 */
  name: string;
  /** 相对搜索根的目录部分，用于在下拉里显示位置；根目录下的文件为空串。 */
  dir: string;
}

/** 文件名搜索的一页结果（与宿主 `FileSearchPage` 对齐）。 */
export interface FileSearchPage {
  files: FileSearchHit[];
  /** 全量命中总数，不受当前页大小限制。 */
  total: number;
  /** 本次索引实际读到的文件名总数。 */
  indexed: number;
  /** 读取失败而跳过的目录数。 */
  skippedDirs: number;
  /** 是否完整扫描了所有应扫描的目录。 */
  complete: boolean;
}

/** 宿主侧插件配置（技能阅读与文件大小上限）。 */
export interface PluginConfigValues {
  skillsReading: boolean;
  skillRoots: string[];
  maxReadBytes: number;
  maxWriteBytes: number;
}

/** 读写插件配置的返回。 */
export interface PluginConfigReply {
  ok?: boolean;
  values?: PluginConfigValues;
  /** 当前部署是否支持写入；只读部署没有该字段或为 false。 */
  writable?: boolean;
  error?: string;
}

/** 技能目录里的一条：子目录或文件（字段与宿主 `SkillTreeNode` 对齐）。 */
export interface SkillTreeNode {
  name: string;
  /** 绝对路径，可直接交给 `readSkillFile`。 */
  path: string;
  /** 相对技能目录的路径（`/` 分隔），用来算层级。 */
  rel: string;
  /** 层级：1 是技能目录的直接子项。 */
  depth: number;
  kind: 'directory' | 'file';
  size?: number;
  /** 目录是否还有更深的内容；文件恒为 false。 */
  hasChildren?: boolean;
}

/** 技能目录树的读取结果（字段与宿主 `SkillTree` 对齐）。 */
export interface SkillTree {
  path: string;
  /** 该目录下是否有 SKILL.md。 */
  hasSkillMd: boolean;
  /** 文件清单（宿主已做浅层优先展开与排序）。 */
  entries: SkillTreeNode[];
  /** 存在但没读进去的目录（深度或条数到顶）。 */
  collapsed: string[];
  /** 是否因上限被截断。 */
  truncated: boolean;
}

/** 一条技能的摘要（字段与宿主 `SkillSummary` 对齐）。 */
export interface SkillSummary {
  name: string;
  description: string;
  whenToUse?: string;
  /** SKILL.md 的绝对路径；插件内置的技能可能没有文件。 */
  path?: string;
  /** 技能目录（内置技能靠它找图标）。 */
  resourceDir?: string;
  /**
   * 内置技能正文的不透明 token（宿主发，用来换正文）。
   *
   * 宿主只对「没有文件」的技能发它；有文件的技能直接读文件即可。
   */
  token?: string;
  /** 是否同时暴露给模型。 */
  modelInvocable: boolean;
  /** 来源分组：`bundled` 是系统/插件自带，其余是用户自己的。 */
  source?: 'bundled' | 'project' | 'user' | 'custom';
}

/** 技能盘点结果。 */
export interface SkillListing {
  /** 宿主是否挂载了官方 skill 注册表；false 时界面给出可读提示。 */
  available: boolean;
  /** 询问注册表时用的工作目录（调试与提示用）。 */
  cwd: string;
  /** 发现是否完整；false 表示有提供方出错，列表可能不全。 */
  complete: boolean;
  skills: SkillSummary[];
  /**
   * 图标映射：键是「技能目录 + NUL + 图标相对路径」，值是该图标的 data URL。
   *
   * 键里带技能目录，是因为不同来源的技能可能有同名图标文件；
   * 渲染时按「SKILL.md 所在目录 + 图标相对路径」查。
   */
  icons: Record<string, string>;
  /**
   * 不透明 token → 技能名（宿主用来核对）。
   *
   * 客户端把某个技能的 `token` 带上去换正文；这里保留原始映射便于调试。
   */
  inline: Record<string, string>;
  /** 本次技能来自哪些提供方（诊断用，界面上以小字显示）。 */
  providers?: string[];
  /** 询问注册表时用的工作目录（项目级技能靠它发现）。 */
  askedCwd?: string;
  /** 注册表里登记在册的提供方（不只是这次供出技能的）。诊断用。 */
  registeredProviders?: string[];
}

/** 一条 agent 指令文件（DSH 会在会话开头注入给模型的那种）。 */
export interface AgentInstructionFile {
  /** 文件名（`AGENTS.md` 等）。 */
  name: string;
  /** 绝对路径。 */
  path: string;
  /** 文件当前是否存在（不存在时客户端给「尚未创建」）。 */
  exists: boolean;
  /** 是不是 DSH 预置的那一条（`~/.dsh/AGENTS.md`）。 */
  isDefault: boolean;
}

/** 读一个 agent 指令文件的结果。 */
export interface AgentInstructionContent extends AgentInstructionFile {
  content: string;
  size: number;
  mtimeMs: number;
}

/** 带宿主错误信息的 API 异常。 */
export class NotesApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'NotesApiError';
  }
}

/** 笔记插件 API 客户端。 */
export class NotesApi {
  /** 列出目录的直接子项。 */
  list(root: string, path: string): Promise<DirListing> {
    return this.request(`${API.list}?root=${encodeURIComponent(root)}&path=${encodeURIComponent(path)}`);
  }

  /**
   * 按文件名搜索根目录下的文件（宿主全量索引，分页返回）。
   *
   * @param root - 笔记根目录绝对路径。
   * @param query - 文件名关键词（不区分大小写，包含匹配）。
   * @param offset - 从第几条命中开始，用于滚动加载更多。
   * @param limit - 本页条数（1..100）。
   * @returns 当前页命中、总命中数与索引完整性信息。
   */
  searchFiles(root: string, query: string, offset: number, limit: number): Promise<FileSearchPage> {
    return this.request(
      `${API.searchFiles}?root=${encodeURIComponent(root)}&q=${encodeURIComponent(query)}&offset=${String(offset)}&limit=${String(limit)}`,
    );
  }

  /** 读取插件配置（技能阅读、额外技能根目录、文件读写上限）。 */
  getConfig(): Promise<PluginConfigReply> {
    return this.request(API.config);
  }

  /**
   * 写入插件配置；只提交发生变化的字段，宿主按字段校验。
   *
   * @param values - 要修改的配置项。
   * @returns 宿主回写的当前完整配置。
   */
  saveConfig(values: Partial<PluginConfigValues>): Promise<PluginConfigReply> {
    return this.request(API.config, { method: 'POST', body: { values } });
  }

  /** 读取一个文件。 */
  /**
   * 读一个文件。
   *
   * @param root - 这个文件所属的根（**不是**当前浏览的根：切过文件夹之后两者可能不同）。
   * @param path - 文件绝对路径。
   * @param extraRoots - 其他已打开文件所属的根。宿主把它们当作额外允许范围，
   *   这样切根之后旧 tab 仍然能读。
   * @returns 文件内容。
   */
  read(root: string, path: string, extraRoots: readonly string[] = []): Promise<FileContent> {
    const extra = extraRoots
      .filter((item) => item !== '' && item !== root)
      .map((item) => `&roots=${encodeURIComponent(item)}`)
      .join('');
    return this.request(
      `${API.read}?root=${encodeURIComponent(root)}&path=${encodeURIComponent(path)}${extra}`,
    );
  }

  /**
   * 覆盖保存一个文件。
   *
   * @param root - 这个文件所属的根。
   * @param path - 文件绝对路径。
   * @param content - 新内容。
   * @param extraRoots - 其他已打开文件所属的根（与 `read` 同一套规则）。
   * @returns 写入结果。
   */
  write(
    root: string,
    path: string,
    content: string,
    extraRoots: readonly string[] = [],
  ): Promise<{ ok: true; mtimeMs: number }> {
    const roots = extraRoots.filter((item) => item !== '' && item !== root);
    return this.request(API.write, {
      method: 'POST',
      body: roots.length === 0 ? { root, path, content } : { root, path, content, roots },
    });
  }

  /** 在根目录下新建一个文件。 */
  create(root: string, name: string, content: string): Promise<{ ok: true; path: string }> {
    return this.request(API.create, { method: 'POST', body: { root, name, content } });
  }

  /**
   * 删除一个文件。
   *
   * 宿主优先移入系统回收站（可从系统回收站还原）；
   * 跨分区或权限失败时回退到根目录下的 `dsh-notes-trash`，
   * 所以 `fallback` 为 true 时提示语要告诉用户去哪找。
   *
   * 仅在 `health().canDelete` 为 true 的平台可用；Windows 上调它会得到 403。
   */
  remove(root: string, path: string): Promise<{ ok: true; moved: string; fallback: boolean }> {
    return this.request(API.remove, { method: 'POST', body: { root, path } });
  }

  /** 把文件或目录移动到另一个目录里（拖拽）。 */
  move(root: string, path: string, to: string): Promise<{ ok: true; from: string; to: string }> {
    return this.request(API.move, { method: 'POST', body: { root, path, to } });
  }

  /**
   * 重命名一个文件或目录（只改名字，不换目录）。
   *
   * 新名字是**单层文件名**：不能带路径分隔符，宿主会拒绝 —— 这是防止用名字
   * 越出根目录。目标已存在同名项时宿主返回 409，客户端负责把它翻译成人话。
   *
   * @param root - 文件所属的根目录。
   * @param path - 要重命名的路径（绝对）。
   * @param name - 新文件名。
   * @returns 重命名后的路径与新名字。
   */
  rename(
    root: string,
    path: string,
    name: string,
  ): Promise<{ ok: true; from: string; to: string; name: string }> {
    return this.request(API.rename, { method: 'POST', body: { root, path, name } });
  }

  /**
   * 列出当前可见的技能。
   *
   * 只读：数据来自 DSH 官方 skill 注册表，本插件不做启用/禁用，也不改任何文件。
   * 宿主没有注册表时返回 `available: false`，而不是抛错 —— 精简环境下这是正常情况。
   */
  skills(): Promise<SkillListing> {
    return this.request(API.skills);
  }

  /**
   * 读一条「没有文件」的内置技能的正文。
   *
   * 必须带列表接口发的不透明 token：宿主据此认定「这条技能确实来自上一次列表」，
   * 不接受按名字随便取。
   *
   * @param token - 该技能的 `token`。
   * @returns 技能名与正文。
   */
  skillContent(token: string): Promise<{ ok: true; name: string; content: string }> {
    return this.request(`${API.skillContent}?token=${encodeURIComponent(token)}`);
  }

  /**
   * 读一个技能文件（`SKILL.md`）。
   *
   * 与 `read()` 的区别：**不需要根目录参数**，也不需要用户先选文件夹。
   * 宿主那边用「必须在技能根之内」的围栏替代用户根 —— 这样看技能就不会
   * 改动、也不会污染用户的文件夹历史。
   *
   * @param path - 技能文件绝对路径。
   * @returns 文件内容。
   */
  readSkillFile(path: string): Promise<FileContent> {
    return this.request(`${API.readSkillFile}?path=${encodeURIComponent(path)}`);
  }

  /**
   * 列出一个技能目录下的文件。
   *
   * 技能的正文经常不在 SKILL.md 里，而是拆进 `rules/`、`references/` 等子目录、
   * 由 SKILL.md 按需引用。只给 SKILL.md 一个文件时，读者根本不知道还有哪些
   * 配套文件 —— 这条路由就是为了把技能目录整个摊开。
   *
   * 围栏与 `readSkillFile` 一致：只允许技能根目录之内的路径。
   *
   * @param path - 技能目录绝对路径（`SKILL.md` 所在目录）。
   * @returns 该目录下的文件清单（宿主已按浅层优先展开，带截断标记）。
   */
  skillTree(path: string): Promise<SkillTree> {
    return this.request(`${API.skillTree}?path=${encodeURIComponent(path)}`);
  }

  /**
   * 取 DSH 预置的 agent 指令文件（`~/.dsh/AGENTS.md`，跟随 `$DSH_HOME`）。
   *
   * 只回这一条：本插件是通用的，不替用户假设他还有哪些指令文件。
   * 别的文件由用户自己添加（路径存在本地状态里）。
   */
  defaultAgentFile(): Promise<{ ok: true; defaultFile: AgentInstructionFile }> {
    return this.request(API.globalInstructions);
  }

  /**
   * 读一个 agent 指令文件。
   *
   * 文件不存在时不报错，而是返回空内容 + `exists: false` —— 这样客户端能显示
   * 「尚未创建」并允许直接新建，而不是甩一个 404。
   *
   * 宿主端的围栏是「绝对路径 + 文本扩展名」：授权来源是用户亲手把这个路径
   * 加进来，不靠预置清单。
   */
  readAgentFile(path: string): Promise<AgentInstructionContent> {
    return this.request(`${API.readGlobalInstruction}?path=${encodeURIComponent(path)}`);
  }

  /**
   * 写一个 agent 指令文件。
   *
   * 文件不存在会连父目录一起建好。
   */
  writeAgentFile(
    path: string,
    content: string,
  ): Promise<{ ok: true; path: string; name: string; size: number; mtimeMs: number; isDefault: boolean }> {
    return this.request(API.writeGlobalInstruction, { method: 'POST', body: { path, content } });
  }

  /** 读取宿主能力（目前用于判断本平台是否支持删除）。 */
  health(): Promise<HostHealth> {
    return this.request(API.health);
  }

  /** 发一次请求并把非 2xx 转成 NotesApiError。 */
  private async request<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
    const headers = new Headers();
    if (options.body !== undefined) headers.set('content-type', 'application/json');

    const response = await fetch(path, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });

    // 宿主错误体是 { error: string }；解析失败时退回状态码文案。
    if (!response.ok) {
      let message = `请求失败（HTTP ${response.status}）`;
      try {
        const parsed: unknown = await response.json();
        if (typeof parsed === 'object' && parsed !== null && 'error' in parsed) {
          const raw = (parsed as { error: unknown }).error;
          if (typeof raw === 'string') message = raw;
        }
      } catch {
        // 保留默认文案。
      }
      // 404 的常见原因不是「地址写错了」，而是**宿主半边还跑着旧代码**：
      // 客户端半边有热更（刷新页面即可生效），宿主半边必须重启进程。
      // 两者不同步时，新加的路由必然 404 —— 直说「重启 DSH」比丢个状态码有用。
      if (response.status === 404) {
        message = '宿主还没加载这个新功能（客户端已更新、宿主未重启），请完全退出并重开 DSH';
      }
      throw new NotesApiError(message, response.status);
    }

    return (await response.json()) as T;
  }
}
