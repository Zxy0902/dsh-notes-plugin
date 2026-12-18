# 验证记录

各项功能在**真实环境**中的实测结果（非静态推演）。用户文档见 [README](./README.md)，
开发踩坑记录见 [DEVELOPMENT](./DEVELOPMENT.md)。

验证手段分三类：Host 路由集成测试、真实 DSH 运行时、真实浏览器（CDP 驱动真实 GUI）。
凡标注「真实」的，都不是用桩替换后的结果。

**构建与类型**
- TypeScript 全量类型检查通过（`strict` + `noUnusedLocals`）
- 两个产物 `node --check` 语法合法

**Host 路由集成测试：20/20 通过**
覆盖 list / read / write / create 的正常路径，以及：
越权读取（root 之外）、`../` 路径穿越、相对路径拒绝、同名冲突 409、
扩展名白名单、写入越权、临时文件残留、HTTP 方法校验；
health 返回 `ok`、`canDelete` 为布尔、`platform` 等于宿主 `process.platform`。

**真实 DSH 运行时（非模拟）**
- 插件的 client bundle 出现在 `__DSH_BOOT__` 引导图中，`inject` 依赖正确
- bundle 经 DSH 的 `/plugins` 路由取回 **HTTP 200**（约 57 KB）
- `/api/dsh-notes/health` 返回 `{"ok":true,"plugin":"notes"}`

**真实浏览器中的真实 GUI（CDP 驱动）**
- 左侧栏出现「笔记」按钮，位置在全局面板按钮区、`插件` 之下
- 点击后主面板挂载 `.dsh-notes`，渲染 1160×757
- 首屏空状态文案「还没有选择文件夹」正确显示
- 插件样式表已注入
- 面板内直调 Host 路由，能列出真实目录（`日报` / `config.txt` / `周会纪要.md` / `待办清单.md`）
  并读回真实文件内容

**重命名（宿主路由直调 + 纯逻辑断言）**

宿主路由 `/api/dsh-notes/rename`（15 条断言全过）：
- 正常重命名 → 200，返回新路径；磁盘上旧名消失、新名存在，**文件内容保留**
- 目标已存在同名项 → 409，**不覆盖**已有文件，源文件保留
- 名字含路径分隔符（`../evil.md`）→ 400
- 名字为 `..` → 400；名字为空（全是空白）→ 400
- 源在根目录之外（`/etc/hosts`）→ 403（信任围栏生效）
- **目录也能改名**：目录改名后，里面的文件跟着走（`dir/inner.md` → `dir2/inner.md`）
- 名字没变 → 200 且文件不动（幂等）

客户端纯逻辑（13 条断言全过）：
- `splitName`：`周会纪要.md` → `{stem:'周会纪要', ext:'.md'}`；无扩展名 / 隐藏文件
  （`.gitignore`）/ 多点名（`a.b.md`）都对
- `remapPath`：单文件改名 → tab 的 id / path / name / activeTabId 全部跟着改
- `remapPath`：**目录改名要连带子树** —— 目录里已打开的文件、置顶项、展开状态
  全部按前缀改到新路径
- `remapPath`：路径前缀不误伤（改 `/root/d` 不影响 `/root/dd/x.md`）

**染色排版一致性（真实渲染对比）**

用同一段含制表符的 SQL，分别按「未设 tab-size」（默认 8）与「tab-size: 2」渲染对比：
- 默认 8 时 `SET is_init\t\t= 1,` 的空隙明显过宽，与用户截图的现象一致
- 设为 2 后空隙正常，与编辑框观感相符
- 排版属性逐项比对（`.dsh-notes__editor` vs `.dsh-notes__codecolor`）：
  `font-family` / `font-size` / `line-height` / `tab-size` **四项全部一致**；
  仅 `white-space: pre` 为染色视图特有（编辑框天然不折行）

**代码染色（真实渲染 + 产物断言）**

用 headless Chrome 加载**从产物提取的真实 CSS**（含盒模型 reset，提取时注意
别漏掉样式字符串开头的反引号，否则整条 reset 规则会被当成非法选择器丢掉），
用应用包里真实的 `sql` 语法 + shiki 产出 token，按真实面板尺寸渲染，确认：
- 关键字/字符串/函数/注释四类分色正确，缩进与列对齐保持
- 长行不折行，横超宽由外层滚动
- **行号对齐**：渲染 100 行实测，`codetext` 左边界只有 **1 种**坐标、
  行号列宽只有 **1 种** —— 行数从 1 位变到 3 位都不会错位

**染色颜色兜底（残缺主题下必须仍然全彩）**

复刻出问题的环境：主题表里**只留一个** `--shiki-token-string`，其余颜色变量
全部缺失。渲染后逐像素统计颜色，确认：
- 修复前：只有 `#2f9e44` 一种彩色出现，关键字/数字/注释全是正文黑
  （`var()` 解析失败会静默回落到继承色，不报错、不崩溃）
- 修复后：关键字、字符串、数字、注释**四种颜色都真实出现**
- 主题变量齐全时行为不变（优先用主题色）
- 插件只在 `.dsh-notes__codecolor` 上定义自己的 `--dsh-notes-color-*`，
  **不定义也不覆盖任何全局 `--shiki-*`**

**染色叠加编辑（光标与彩色文字必须逐像素重合）**

染色不是只读预览，而是「下面着色层 + 上面透明文字 textarea」。实测：
- 正文起点偏差：`deltaLeft = 0`、`deltaTop = 0`（着色层文字与编辑框文字同起点）
- 行高一致：着色行高 21.88px = 编辑框 line-height 21.875px
- 行号列宽 30px 且 `gutterLeft = 0` —— 行号住在左边距里，正文不被挤动
- 编辑框文字 `color` 为透明、`caret-color` 仍为正文色（光标可见）
- **行号列的 `line-height` 必须是 1**：若继承正文的 1.75，行号自己的行盒与
  正文不同，实测每行会被撑成 43.75px（正好两倍）
- 输入法组字期间着色层隐藏、文字恢复可见（否则中文候选字看不见）
- 滚动同步用 `translate3d` 位移而非 `scrollTop`：两层内容高度不可能相等，
  用 scrollTop 时滚到底着色层会提前停住、颜色落后于光标

产物与边界断言：
- 染色模块已打进 bundle（`CodeColorView`），只 require 三个平台基线模块
- 3000 行封顶存在，且**纯文本兜底分支同样封顶**（语法加载期间也可能是巨长文件）
- 主题变量 17/17 真实存在

**真实渲染验证（headless Chrome + 从产物提取的真实 CSS）**

上一版出过两个「只在真实渲染里才看得出」的问题，因此这两项改成**看像素**而非读代码：
- 「刚添加」标签：用真实 CSS + 浅色主题变量渲染，确认**文字可读**、不是黑底黑字
- 路径方向：`~/.agents/AGENTS.md` 与 `/Users/x/.agents/AGENTS.md` 均**正序**显示
- 交叉验证 `direction: rtl` 的实际效果：`/Users/x/notes/p` 会显示成
  `Users/x/notes/p/`（开头的 `/` 被挪到末尾）——这是去掉它的依据
- 产物里 `direction: rtl` 出现次数为 0

**图标外观一致（构建产物 + 源码断言）**

侧栏「笔记」图标：
- 产物引用的是官方 `IconListPenOutlineRegular`，不再是手写 SVG
- 手写路径 `M4 2.2h6.2L13 5v8.8` 已从产物移除
- 不再按 `active` 加粗（官方图标也不这么做）

内部图标基准：
- `icons.tsx` 的基准 `strokeWidth` 为 1（对齐官方 `*Regular`），不再是 1.5
- 小尺寸按比例补偿：`IconClose` 1.6（10px）、`IconCaret` 1.78（9px）、
  `IconCheck` 1.45（11px），换算后实际渲染均约 1px

依赖边界：
- 仍然只 require 平台基线模块（`react` / `react-dom` / `@deepseek-ai/*`），
  没有引入任何新的第三方依赖

**agent 指令文件（宿主路由直调 + 纯逻辑断言）**

宿主路由（18 条断言全过）：
- `global-instructions` 返回的默认路径以 `/.dsh/AGENTS.md` 结尾（跟随 `$DSH_HOME`）
- 读一个不存在的文件 → 200、`exists: false`、内容为空（**不报 404**，
  客户端据此显示「尚未创建」）
- 写一个不存在的文件 → 连父目录一起建好，内容逐字节一致
- 围栏（都必须被拒，且**不落盘**）：
  - 非文本扩展名（`evil.exe`）→ 400
  - 相对路径 → 400
  - 指向目录 → 400
  - 路径含 NUL → 400
  - 超过写入上限 → 400/413（在哪一关拦下都对，关键是拒绝）
- 无扩展名的常见文本名（`AGENTS`）→ 允许
- `isDefault` 只对预置那条为 true，自定义路径为 false

客户端纯逻辑（补充断言全过）：
- `agentFiles` 增删：重复添加去重、移除只删记录、添加顺序保持、空白路径被忽略、
  前后空格被裁掉、移除不存在的路径无副作用
- `global` 类型的 tab 能正常建立并持久化

刚添加的高亮（构建产物核对）：
- `agentrow--new`（整行淡品牌色底 + 左侧竖条）、`agenttag-new`（「刚添加」实心标签）
- `data-agent-path` 用于按路径精确找行，`scrollIntoView` 滚进视野
- 用到的 18 个 `--dsw-*` 主题变量全部在 app.asar 里真实存在（写错会被浏览器静默忽略）

**删除与拖拽（真实 React + 真实事件实测）**

删除：
- 右键文件 → 菜单显示「打开 / 置顶 / 重命名 / 删除」等项
- 点删除 → 二次确认框，文案明确说明会移到系统废纸篓
- 确认后文件从树里消失，且 `~/.Trash/<时间戳>-<原名>` **真实存在**（`fallback: false`）
- 拒绝删除目录、拒绝删除根目录之外的文件

拖拽移动：
- 拖 `x.md` 到 `目标夹` → 文件系统确认已移动（`目标夹/x.md` 存在，根目录不再有）
- 拖拽悬停时目标文件夹高亮
- 悬停 600ms 自动展开目标文件夹（子目录 `深层` 露出），所以能拖进多层
- 同名冲突返回 409 且**不覆盖**已有文件，源文件保留
- 拒绝把目录移进自身、拒绝移动到根目录之外

**新建后树实时刷新（真实 React + 走完整 UI 流程实测）**
- 通过界面点 `+` → 填名 → 创建，新文件**立刻**出现在树里，无需切换
- txt 与 md 都验证过；连续新建也正常
- 已展开的子目录状态在刷新后保留（不会因为刷新把树收起来）
- 截图确认：新建的 3 个文件同屏可见

**树分组（真实 React + CDP 点击实测）**
- 根目录分两组：`文件夹`（Work / 日报 / 项目）在前，`根目录文件`（config.txt / image.png / *.md）在后
- 子目录内部不重复加标题，展开「日报」后其子项直接列在下面
- 分组标题只有 2 个，展开任意目录后数量不变

**隐藏项过滤（Host 路由实测）**
- 根目录：`.env` / `.gitignore` / `.hidden.md` / `.obsidian` / `.opencode` / `.git` / `node_modules` 全部不返回
- 正常项（目录、`.md`、`.txt`、`.png`）完整保留，目录仍排在前
- 子目录内同样过滤
- 隐藏文件仍**可读**（直接给路径时）：置顶项不会因为所在目录隐藏而打不开
- 真实 DSH 上列 `~/Documents`：32 个条目，0 个隐藏项

**显示方式切换（真实 React + CDP 点击实测）**

| 模式 | 编辑框 | 预览 |
|---|---|---|
| 编辑 | 渲染 | 不渲染 |
| 分栏 | 渲染 | 渲染 |
| 预览 | **不渲染** | 渲染 |

- 切换器只在 Markdown 上出现；txt 没有渲染概念，恒为单栏编辑
- 仅预览时隐藏「同步滚动」开关（单栏没有同步对象）
- 仅预览时若仍有未保存改动，保留一个保存入口，避免改动无处可存
- 用的是官方基线的 `SegmentedControl`，仍是零三方依赖

**自适应宽度（真实 React 渲染 + 实测宽度）**

| 面板宽 | 文件夹栏 | 编辑/预览 |
|---|---|---|
| 1163px | 233px 显示 | 左右分栏 |
| 643px | 233px 显示 | 左右分栏 |
| 503px | 已收起 | 上下堆叠 |
| 443px | 已收起 | 上下堆叠 |

断点：< 560px 收起文件夹栏（切换入口挪到 tab 栏最左），< 720px 起用窄布局样式。

**同步滚动（真实浏览器 + 真实滚轮）**
- 在编辑栏滚动 → 编辑 17.8% / 预览 17.8%（比例一致）
- 在预览栏滚动 → 编辑 1.8% / 预览 1.8%（反向同样一致）
- 关闭开关后在编辑栏滚动 → 预览纹丝不动（独立滚动）

> 注意：验证同步滚动**必须用真实滚轮**（CDP `Input.dispatchMouseEvent`）。
> `dispatchEvent` 造的合成事件不经过 React 18 的根事件委托，`onScroll` 收不到，
> 会得到「同步没生效」的**假象**。这一点我踩过，测试脚本留在
> `scripts/test-scroll-sync.py`。

**UI 布局（真实 React 渲染 + 截图核对）**
- 置顶 1 个：单列占满整行
- 置顶 2 个：两列并排，文字溢出省略
- 置顶 6 个：2×3 网格，数量增加时自行往下延伸，chip 样式统一
- Markdown：左编辑 / 右预览双栏
- txt：单栏编辑，无预览栏

**状态逻辑（真实浏览器 DOM + localStorage）**
- tab 去重、关闭后落到左边 tab
- 未保存草稿标记（圆点）与清除
- 置顶上限恰好 6，超限返回 `limit`；取消后可再置顶
- 结构性变更立即落盘，重载后 root / tabs / 置顶 / 展开目录全部还原

**文件右键菜单：在系统文件管理器中定位（真实 React + 真实事件实测）**
- 右键文件 → 菜单为「打开 / 置顶 / 重命名 / 在访达中打开 / 删除」（分隔线只把「对文件本身的操作」隔开）
- 文案跟随宿主平台：`darwin` → 在访达中打开、`win32` → 打开文件所在位置、其他 → 在文件管理器中显示（4/4 用例，取自源码真实实现）
- 走官方 `openWorkspacePath({ action: 'reveal' })`，与「不可预览文件」页的「显示文件位置」同一入口
- 能力探测失败（如 Web GUI）时该入口**不出现**，不会留下点了只会报错的菜单项

**置顶排序（真实浏览器 + 真实 React 复现台实测）**
- 4 个置顶 × 往前拖 / 往后拖 / 拖到指定格 × 单栏与双栏，全部按落点生效
- 拖动中其他项用 CSS `order` 实时让位（DOM 顺序不变），落点显示指示线
- 单击不触发排序（4px 阈值），拖完紧随的那次 click 被丢弃，不会误开文件
- 机制说明：原生 HTML5 拖拽在 DSH 桌面端只有最后一项能拖起来，已改为指针事件实现

**跨平台取名（从源码提取真实实现实测）**
- `basenameOf` / `dirnameOf` 跑 Windows、UNC（`\\server\share\x.txt`）、macOS、无分隔符、盘根共 10/10 通过
- 源码与构建产物中 `split("/")` 均为 0 处；文件树文件夹名、置顶名、置顶打开时的标签名均走 `basenameOf`

**文件树三个操作按钮（真实浏览器 + 真实 bundle + 真实 React 实测，21/21）**
- 按钮存在且顺序为「文件 → 定位 → 打开所有文件夹 → 收起所有文件夹 → 可见范围胶囊」（截图核对）
- 样式表确实由真实 `apply()` 注入；树容器 `overflow-y: auto` 可滚动；面板未误入窄布局
- 初始只展开根（无展开箭头），深层文件因懒加载不在树里
- 点「定位到当前文件」：两个祖先目录被自动加入展开集合、目标文件出现并被高亮
- 点「打开所有文件夹」：三个目录全部展开，连深层目录也被列过，展开集合正好是全部目录
- 点「收起所有文件夹」：展开箭头归零、深层文件重新隐藏，按钮自身转为禁用
- 把树容器压到 60px 高后点定位：目标被滚进视野（`scrollTop > 0`）且仍高亮
- 没有打开文件时定位按钮为禁用态
- 纯逻辑（真实产物）：`ancestorsOf` 跨平台 7 例（含 Windows 盘根 `C:\`、UNC 风格、越界不展开）、`listAllDirectories` 5 例（含上限截断、坏目录跳过）、`collapseAll`/`setExpanded` 4 例，全部通过

**插件页「检查更新 / 更新」控件（真实浏览器 + 真实组件，26/26）**
用真实 Chrome 加载编译产物、真实 React 挂载控件，以假 `pluginManager` 回放官方信封 `{ok, value}` / `{ok:false,error}`：
- 门禁：别人的 bundle 页不渲染、也不发起任何调用；`manager` 缺失或缺少 `inspect` 方法时都不渲染（不留点了没反应的按钮）；全程无未捕获异常
- 发现新版本：进页面自动检查、`inspect` 参数为 `dsh-client-ui-notes@latest`、显示「发现新版本 0.1.4（当前 0.1.3）」+「更新」
- 确认步骤：先进入确认态说明「从 npm 更新到 x（当前 y）」，确认后调用 `installBundle`，且 spec 为 `@latest`、`enabled: true`、**不传 approvedBuilds**（不代批准安装脚本）、requestId 存在
- 本地链接安装：确认时明确警示「更新后本插件将改为从 npm 安装，本地改动不再自动生效」，按钮转为警示样式
- 结果分支：已是最新（不再给更新按钮 + 重新检查）、检查被拒（网络不可用 + 重试）、`restart-required` → 重启后生效、`pendingBuilds` → 需在插件页批准、`build-blocked` → 需先批准、`{ok:false}` 信封错误 → 显示原因

控件实现所依赖的两个外部约定已从 DSH 自身源码核对：
1. `inspect`/`installBundle` 的返回值确为 `{ok,value}`/`{ok,error}` 信封 —— 官方插件页客户端写的就是 `if (!inspected.ok) {...} if (inspected.value.status === 'refused')`；
2. Remote 命名空间服务由 gateway 以 `ownerCtx.plugin({ name: remoteServiceKey(ns) })` 注册在**网关根**下（全局可见），gateway 自身也用 `ownerCtx.get(serviceKey)` 查重 —— 因此 `ctx.get('remote.pluginManager')` 能取到；而本版本 cordis 的 `_refresh()` 要求 `inject` 中**每个**服务都存在才加载，所以声明进 inject 反而会在缺该服务时阻塞整个插件，故按可选获取实现。

**插件页更新控件的严格参数契约（真实网关行为复刻后实测）**
- 现象：在真实 DSH 里打开插件详情页，更新控件直接显示失败。
- 根因（已用 DSH 源码定位，不是猜测）：gateway 的 `prepareInvocation` 会**按 descriptor 严格校验业务参数个数** ——
  `expected = descriptor.parameters.length`（`pluginManager/inspect` 为 2：`spec` + `options`；第三个参数才是可选的 `AbortSignal`），
  个数不符即抛 `client api: pluginManager/inspect expected 2 business argument(s) plus an optional AbortSignal, got 1`。
  原实现只传了 `spec` 一个参数，因此每次自动检查都抛错。
- 修复：`inspect(spec, {})` 传满 2 个业务参数；并让所有失败分支**显示 gateway 的原始报错**（此前只显示通用「检查更新失败」，把真实原因吞掉了，导致只能靠猜）。
- 验证：复现台的假服务改为**复刻 gateway 的严格参数校验**（个数不符抛一字不差的错误），28/28 通过 —— 其中包括：
  - `inspect` 实际收到 2 个业务参数（个数被断言）；
  - 服务抛异常时界面原文照显 `expected 2 ... got 1` 并保留重试入口。

**更新入口的第二次修正：`inspect` 不能当「检查更新」用（已在真实环境暴露）**
- 现象：修好参数个数后，真实 DSH 里打开插件详情页，控件显示「插件已经安装了」（原文 `dsh-client-ui-notes is already installed`）。
- 根因（DSH 源码）：`inspect` 是**安装前校验**，其 registry 分支第一步就是 `if (known.has(parsed.name)) return refused("already-installed", ...)`
  —— 只要这个包已装进 profile 就必然拒绝，拿它做「检查更新」永远失败。而 `installBundle(spec, options)` 没有这道按包名判重的门槛，
  它的实现是「改 profile → 跑包管理器 → 应用重载生命周期」，**对已安装的包就是升级**。
- 修法（分工重划）：
  - **检查**改走本插件宿主半边新增的 `GET /api/dsh-notes/latest-version`：读自身 `package.json` 得包名（改名/复刻也查自己），
    再查 npm 的 `latest` dist-tag；带 5 分钟缓存、8 秒超时，`?fresh=1` 供手动重查绕过缓存。
  - **更新**仍走官方 `installBundle`，但规格改为**精确版本** `包名@<界面上确认的那个版本>`（确认什么就装什么），并传满 2 个业务参数。
  - 失败分支显示 gateway / 宿主的**原始报错**（此前只给一句「失败」，真实原因不可见）。
- 验证：新路由真实打 npm 实测 5/5（含缓存命中更快、fresh 绕过、非 GET 405）；控件界面 26/26（含「不再调用 inspect」、
  「安装规格为精确版本」「传满 2 个参数」「门禁要求能查+能装」「检查失败原文照显」）；纯逻辑断言 30/30。

**第三个现象：404（客户/宿主不同步，非代码问题）**
- 现象：宿主加了新路由（`GET /api/dsh-notes/latest-version`）后，插件页仍提示 404。
- 排查结论：
  - 构建产物里**确实有**这条路由（`lib/index.js` 含 `latest-version`），客户端请求路径也一致；
  - DSH 的路由匹配是 `new URL(req.url ?? '/', 'http://x').pathname`（**查询串被剥掉**，所以 `?fresh=1` 不影响匹配），
    无匹配且无 fallback 时由 webserver 自己 `writeHead(404)`；
  - 客户端插件有 HMR 会热更，**宿主半边必须重启进程才会加载新代码** —— 只刷新页面就会出现「客户端新版 + 宿主旧版」，
    于是新路由 404。面板其余功能（list/read/health 等旧路由）照常，所以只有更新控件报 404。
- 改善：把这句 404 翻译成可执行提示 —— 「宿主半边还没提供查版本的接口（客户端已更新、宿主未重启），请完全退出并重开 DSH」，
  并对其它错误保持原文不改写。客户端 API 单测 5/5（成功路径、默认不带 fresh、fresh=true 带查询串、404 翻译、502 保留原文）。

## 0.1.6：选择文件夹崩溃（cordis inject 门控）

**现象**：点「选择文件夹」弹出
`选择文件夹失败：cannot get property "remote.directoryPicker" without inject`。
提示原文来自面板 `chooseFolder` 的 catch（`flash(\`选择文件夹失败：${messageOf(error)}\`)`），
错误本身来自 `pickDirectory` 的兜底分支。

**排查（两层根因）**
- 第一层：兜底分支把 `typeof remote?.directoryPicker?.pick === 'function'` 当作**能力探测**。
  `remote` 是 cordis 的 Service 门面，对未写进 inject 的命名空间做**属性门控**，读取即抛 ——
  探测这个动作本身就是错误来源。证据：`dsh-api-remotes` 的命名空间是
  `ownerCtx.plugin({ name: remoteServiceKey(ns) })` 注册的**服务**，而
  `remoteServiceKey(namespace)` 的实现是 `` `remote.${namespace}` ``（`dsh-api-gateway/lib/client.browser.js`），
  gateway 自身检查冲突用的就是 `this.ownerCtx.get(serviceKey)` —— `ctx.get` 才是访问正路。
- 第二层：`uiWorkspace` 的 `pickDirectory()` 才是首选路径，但它的快照只在 `apply` 期取一次。
  官方 `dsh-client-ui-workspace` 注册该服务的时机可以晚于本插件的 apply，快照为 `null`，
  于是落到那条会炸的兜底上。旁证：官方包的 inject 里含 `remote.directoryPicker`，
  所以它能直接属性访问；本插件没声明，就必须走 `ctx.get`。

**修复**
- 能力探测改用 `ctx.get('remote.directoryPicker')`，不再属性访问。
- 每个能力「apply 期快照 → 调用时再 `get` 一次」两级，两处都 `try/catch`（查找本身抛错也当没有）。
- `uiWorkspace.pickDirectory()` 失败时降级到 Remote 直连，原错误只进 `console.warn`，不外抛。
- 两者都不可用时给可读的「当前环境不支持选择文件夹」。

**验证**
- 桩按真实门控语义构造：先证明桩能复现同一句 cordis 错误，再验证修复。
  9/9 通过：两者皆无→可读提示、无 workspace 有 remote→Remote 兜底（旧代码在此崩溃）、
  workspace 抛错→降级、workspace 正常→用之、`{ok,value}` 信封、取消→null、
  **apply 时无 workspace 调用时才有**、**apply 时无 remote 调用时才有**。
- 回归：Host 21/21、文件树 16/16、更新逻辑 30/30、客户端 API 错误 5/5、查版本 5/5、加载 6 个副作用可释放。
- 已发布包 `0.1.6` 下载核验：`pickDirectory` 实现里已无任何 `remote.directoryPicker` 属性访问，
  走 `readService('remote.directoryPicker')`；`lib/index.js` 与 0.1.5 **逐字节相同**（本次只改客户端，
  升级后刷新页面即可，无需重启 DSH）。

**真实环境确认**：2026-10-17 用户刷新页面后点击「选择文件夹」，**正常弹出系统选择窗口**。
这也补上了桩验证无法证明的一环：`ctx.get('remote.directoryPicker')` 确实能看到 gateway 用
`ownerCtx.plugin({ name: remoteServiceKey(ns) })` 单独注册的命名空间服务。
源码依据：cordis 的门控只挂在 Context Proxy 的 `get` trap 上，而 `ReflectService.get()` →
`_getImpl()` 查不到时返回 `undefined` 而非抛错（`cordis/src/reflect.ts`）。

-----

## 技能浏览（未发布）

**目标**：不自己扫盘、不自己解析 `SKILL.md`，把 DSH 官方 skill 注册表的目录复用到笔记面板里，
点开即可在现有阅读器中看正文。只读。

**做法**
- 宿主新增 `GET /api/dsh-notes/skills`，数据来自 `ctx.skills`（官方 `@deepseek-ai/dsh-skill` 注册表），
  优先用 `snapshot()`（带 `complete` 标记），退到 `list()`。
- 注册表与会话表**不写进 `inject`**，一律 `ctx.get()` 可选获取：某环境没有 skill 插件时，
  入口显示一句提示，笔记本身完全不受影响（写进 inject 会连坐整个插件不加载）。
- 正文复用现成的 `/api/dsh-notes/read`：打开技能时把「根」切到 `dirname(SKILL.md)`，
  围栏照常生效。

**验证**（全部跑编译后的 `lib/`，注册表与提供方用的是**真实的** `dsh-skill` + `dsh-skill-filesystem`）

| 套件 | 结果 | 覆盖 |
|---|---|---|
| `skilltest` | 26 / 26 | 真实注册表读到本机 3 个用户技能、按名排序、`path` 指向 `SKILL.md`、`invocation.modelInvocable` 取法（`quick-look` 判定为仅手动）；缺注册表 / `list` 返回 undefined / 注册表抛错三种降级；路由 200、字段齐全、非 loopback 403、非 GET 405、非 loopback Host 403、无注册表时 200 + `available:false` |
| `skille2e` | 7 / 7 | 三个真实技能的 `SKILL.md` 都能用「技能目录当根」通过 `read` 路由读到正文（4383 / 7357 / 1442 字符）；同时 `/etc/hosts` 仍被 403 拒绝 —— 围栏没有因为换了根而失效 |
| `icontest` | 6 / 6 | 临时技能根里 `assets/icon.png` 与根目录 `other.svg` 都被发现、MIME 正确、非图片文件不被当图标 |
| `skillwire` | 18 / 18 | 客户端打包含新路由、全部新类名与文案；未引入任何 Node/宿主模块；宿主 bundle 无 `@deepseek-ai/dsh-skill` 静态依赖、且确实通过 `ctx.get` 取服务 |

**回归**：13 个既有套件全绿（host 21、tree 16、pick 9、apierr 5、latest 7、update 32、meta 10、
save 11、refresh 17、search 12、searchwire 23、token 4、flash 11），共 **190** 条断言。

**未做真实 GUI 截图验证**：本机沙箱内 Chrome headless 无法启动
（`sandbox initialization failed: Operation not permitted`），因此界面层只有静态断言与
类型检查，交互效果以用户实际使用为准。

**第二轮修正（用户实测反馈：只看到内置技能、点了打不开）**

实测截图显示列表里全是 `office-*` 且都标「无文件」、点了只弹一句提示（且这是**任何已发布版本都没有的**新提示，说明新代码已生效）。

原因：技能有两类形状。文件提供方（`dsh-skill-filesystem`）给的候选带 `path`（`SKILL.md` 绝对路径）；
**插件内置的**（`dsh-skill-office` 等）只带 `resourceBase: { kind: 'directory', path }`，候选里根本没有文件路径。
所以「有 path 才能打开」这个判断对内置技能必然失败。

修法：新增 `GET /api/dsh-notes/skill-content?token=<opaque>`。列表时对每个无文件技能发一个
`randomBytes(12)` 的不透明 token（整表替换、30 分钟过期），客户端拿 token 换正文，
宿主再用注册表的 `get(name, {cwd})` 取内容。客户端**不接受按技能名直接取**，也把内置技能
渲染成**只读视图**（没有编辑框与保存按钮，不进 tab 列表）。

| 套件 | 结果 | 覆盖 |
|---|---|---|
| `builtintest` | 21 / 21 | 真实 `dsh-skill-office` 下 3 个内置技能都被识别；3 条正文分别 6058 / 6800 / 9171 字符；拿技能名当 token → 410、无 token → 400、伪造 token → 410、非 loopback → 403；**重新列一次列表后旧 token 立即作废** |
| `skillwire` | 21 / 21 | 更新为断言新路由、只读视图类名与「内置」标签 |

**全量回归：18 个套件 / 259 条断言，全绿。**

**第三轮修复（用户实测：只看到系统内置的 7 个，自己的看不到）**

诊断字段把根因一次定住（详见 DEVELOPMENT.md 同名条目）：

1. `登记 dsh-office` 说明宿主平面拿到的注册表里**没有** `filesystem` 提供方。
2. DSH 的 `dsh-web-app` 补丁里 `skill-filesystem` 写着 `disabled: true`，注释明说
   "presets own local discovery" —— 本地技能发现被挪到了**每个 agent preset 的层**。
3. 要读那一层需要 `presets.serviceFor(live, 'skills')`，其中 `live` 是**活的 agent 对象**，
   宿主插件拿不到（`agents` 服务不在宿主平面）。

第三方技能中心插件 `@linxin666/dsh-client-ui-skill-explorer` 的源码注释写的是同一件事：

> "The web profile mounts the skill-filesystem provider only at the agent preset scope layer,
> so the host plane cannot read project/user skills from `ctx.skills` — the list route scans
> the official root conventions itself and merges registry entries"

**因此改为与它一致的思路**：宿主自己按 DSH 官方约定扫盘，再与注册表结果按名字合并。

| 项 | 内容 |
|---|---|
| 扫描根 | `<项目根>/.dsh/skills`(100)、`<项目根>/.agents/skills`(200)、自定义(300)、`~/.dsh/skills`(400，跳过 `.system`)、`~/.agents/skills`(500) |
| 形态 | `<name>/SKILL.md` 目录包 与 `<name>.md` 平铺文件；**不递归**；跳过 `.` 开头 |
| frontmatter | 自解析 `name`/`description`/`whenToUse`/`disable-model-invocation`，支持 `\|` 多行块与引号 |
| 合并 | 扫描优先（带真实 path，可直接打开）；注册表独有的一律保留（内置技能，正文走 token） |

**同时新增插件设置项**（用户要求「这是 plus 功能，默认开，不想要可以关」）：

- `apply.Config` 挂上 schemastery schema —— DSH 的设置框架按
  `entry.fiber.runtime.Config.toJSON()` 生成插件详情页表单，可选参数的 TS 类型声明**不产生**这个字段。
- **每个字段都必须 `.volatile()`**：`dsh-settings` 的 `volatileForm()` 对没有任何 volatile
  字段的 schema 直接 `return undefined`，该行不进配置目录，插件页那一行就没有「配置」入口。
- `skillsReading`（默认 `true`）：关掉后客户端不显示任何技能入口，两条技能路由返回 404。
- `skillRoots`：额外的技能目录。
- **读配置必须拆 volatile 包装**：解析出来是 `{ get(), [volatile.write]() }`，
  直接比较会恒真。统一走 `readConfig()`（`isVolatile()` → `get()`）。
- **volatile 改动不重启插件**，所以上限与开关一律调用时现读。

**配置页走 `plugins.bundle.config`**（照官方 `dsh-workbuddy-connect`）：

| 项 | 内容 |
|---|---|
| 席位 | `plugins.bundle.config`，key = **包名**（包级入口，直接渲染在包详情页）；另挂 `plugins.row.config`（key `<包名>#<行id>`）兼容老宿主 |
| 页面 | 自绘，不依赖 `configForms` / `SettingsFormModel` / `SettingsValueField` |
| 读 | `GET api/dsh-notes/config` → `{ values, writable }` |
| 写 | `POST api/dsh-notes/config` → `ctx.configEditor.edit(entry, change)` 落进 profile 的 `cordis.patch.yml` |
| 降级 | 没有 `configEditor` 时 `writable: false`，POST 返回 501，界面显示只读提示 |

**大小上限按 MB 显示**：界面填 `8`（右侧标 `MB`），存储仍按字节。
换算限定在显示/解析层（`bytesToMb` / `mbToBytes`），宿主 schema 与路由判断不动。
**不编辑不回写**：只有用户真的改了输入框才上报；非整 MB 的旧值显示时会舍入，
自动回写会把 `1000000` 悄悄改成 `996147`。

**验证**：`unittest` 44 条（默认显示 8、1~1024 MB 往返一致、小数换算、
非整 MB 旧值只显示不回写、SizeField 只有一处 onChange、清空恢复、存储仍是字节）、
`configwire` 23 条（两个席位都注册、key 拼法、客户端零 `configForms` 依赖、
路由存在、类型校验、写回通道、真正的 switch 控件）、
`configroute` 21 条（真跑路由：GET 读值含 volatile 拆包、无 editor 时 501、
POST 写进 profile 且保留既有字段、7 类坏输入全部 400 且一次都没写）、
`volatiletest` 11 条（volatileForm 接受、访问器陷阱、关掉后真 404）、
`configentry` 11 条（`configure.has(row)` 命中、旧写法反例）。
另更新 `grouptest`/`skillwire`/`sw2`/`menutest` 中因这次改动而失效的旧断言。

**验证**：新增 `scantest` 20 条（目录包 / 平铺 / 多行描述 / 无 frontmatter / 隐藏目录 /
`disable-model-invocation` / 真实用户技能 / 开关 404 / health 上报 / schema 含字段且默认 true），
另有测试证明 `~/.dsh/skills` 下真实技能被扫到且 path 正确。

**全量回归：20 个套件 / 287 条断言，全绿。**
（`skilltest`/`icontest`/`diagtest` 的 3 条旧断言因「有了扫描后降级语义变了」而更新：
没注册表时不再返回空列表，而是仍给出扫描结果。）

**已知边界**
- 技能页不进 tab 列表、不支持置顶：它不是文件，混进「最近打开的文件」会让状态恢复难解释。
- 内置技能只是**只读展示**：它的正文里可能追加了运行期说明（如 Office 技能的运行时路径），
  与实际加载给模型的内容一致，但不提供编辑。
- 点开技能后 tab 名用真实的 `SKILL.md`，**不用** `/技能名`：`FileTypeIcon` 与文档头都按名字
  推图标与路径，改了名字两者都会错（无扩展名会被当成 unknown 类型）。
- 打开技能会**切换当前笔记文件夹**到技能自己的目录（围栏所限）。这是刻意的取舍，
  已写进代码注释与开发文档；若日后觉得打扰，可改为记住「上次的笔记根」并在离开技能时还原。

**发布包完整性（真实打包 + 解包核对）**

本地是 `link:` 安装，包缺文件在开发机上看不出来，所以这项必须真打包验证：
- `node scripts/check-package.mjs`：用 `npm pack --dry-run --json` 取真实文件清单，
  核对 `lib/index.js`、`lib/client.js` 里的每个相对导入都在清单内
- 反向验证过它有效：把 `files` 退回旧的手写白名单，脚本以退出码 1 失败并明确指出
  `lib/index.js → ./globalInstructions.js`（与线上报错一致），因此 `prepublishOnly`
  会拦住这种包
- 打包后解包再核对：`lib/globalInstructions.js` 存在，入口相对导入全部命中
- 外部导入只允许已声明的依赖与 node 内置：实测为 `@deepseek-ai/cosmokit`、
  `@deepseek-ai/schemastery` + `node:crypto/fs/fs-promises/os/path/url`
- 文件数 45、其中 3 个 js（index / globalInstructions / client），未把
  `lib/client/*.js`（tsc 中间产物，440KB）打进包

**缺文件降级（真实构造坏安装环境）**

把 `lib/index.js`、`lib/agentInstructions.js`、`lib/client.js` 单独拷到一个目录、
**故意不放** `globalInstructions.js`，再 `import()` 宿主入口：
- ✅ 入口加载成功，导出了 `apply` / `inject` / `makeRoutes` 等 —— 插件可以激活
- ✅ 调 `loadAgentInstructions()` 抛出可读原因（含「请重新安装或更新本插件」），
  是普通异常而非未处理错误；二次调用稳定，不重复解析
- ✅ 正常环境下同一函数返回三个纯函数，`defaultAgentFilePath()` 为 `~/.dsh/AGENTS.md`
- ✅ 该路由失败时 `fail()` 回 500 + 文案；前端 `AgentFilesPane` 本就有 `.catch`
  兜底（不显示默认项），面板不会崩

**移除自带「检查更新 / 更新」按钮（0.1.24，官方能力已覆盖）**

决策依据不是猜的 —— 读官方 `@deepseek-ai/dsh-client-ui-plugin-manager` 的实现核对过：

- 官方插件页文案里已有完整流程：`版本`区块、`可更新到 {version}`、`已是最新版本`、
  `新版本需要更新 DSH`（**版本兼容性拦截**）、`updateRestored`（装失败**自动回滚**原版本）、
  `updateKept` / `updateBroken` / 安装输出。
- 其宿主服务 `pluginManager` 提供 `listVersions(name)`（查已发布的更新版本）与
  `updateBundle(name, version)`（装前校验「存在 / 声明 bundle / 兼容当前 DSH」，失败自动重装原版本）。
- 本插件原先自建的那套是「查 npm latest-tag + `installBundle` 覆盖安装」：**没有兼容性校验**，
  失败也没有回滚，两者都弱于官方。

清理范围（约 700 行，全部只服务这一个功能）：

- 客户端：`UpdateAction.tsx` 整文件 473 行；入口里 `plugins.detail.actions` 的 slot 注册与
  `pluginManager` 快照；`api.latestVersion()`；`HostHealth.localInstall`；`.dsh-notes-update*` 8 处样式。
- 宿主：`latestPublishedVersion()`、`latestCache` / `LATEST_TIMEOUT_MS`、`LatestVersion` 类型、
  `ROUTES.latestVersion` 及其路由处理、`selfPackageName()`、`LOCAL_INSTALL`、health 响应里的 `localInstall`。
- **保留** `pluginManager` 快照：它另有用途（本插件被卸载时清浏览器存储），
  卸载清理逻辑（`notes: cleanup on uninstall`）经核对仍在，未随控件一起被删。

验证方式与结果：

- ✅ 产物零残留：`lib/client.js`、`lib/index.js` 中 grep `UpdateAction` / `检查更新` /
  `latest-version` / `latestPublishedVersion` / `LOCAL_INSTALL` 全部 0 命中
- ✅ 模块登记与产物**完全配对**：MODULES 唯一模块 25 个、产物定义 25 个；
  无悬空 `__mod_X` 引用、无「登记了却没打包」、无「打包了却没登记」（这项直接对应历史上
  `__mod_X is not defined` 那个坑）
- ✅ bundle 体积 396.7 KB → **373.7 KB**
- ✅ `tsc` 无报错；`node --check lib/client.js` 通过
- ✅ 打包自检：48 个文件 / 其中 4 个 js，入口相对导入全部在包内

踩到的坑（已记入 DEVELOPMENT.md）：删掉源文件后 `tsc` **不会**删除旧产物，
`lib/client/UpdateAction.js` 仍在，而构建脚本读的正是 `lib/client/*.js`，
于是死代码照旧被打进 bundle（第一次重建后体积没变、还能 grep 到旧模块名）。
删模块必须同时：删源文件、摘掉 `MODULES` 登记、手动删 `lib/client/<模块>.*`。

**关闭未保存标签页的确认（0.1.25）**

起因是用户报告「没保存关闭后会丢」。先定性是哪条路径丢的 —— 用真实的
`lib/client/store.js` 模拟「打字 → 关窗口 → 重开」：

- ✅ 打字后处于未保存（`drafts` 有值）
- ✅ `beforeunload` 把 state（含草稿）补写进 localStorage
- ✅ 重开后 tab 恢复、草稿内容原样恢复、仍标记「未保存」
- ❌ **关标签页**：草稿被 `closeTab` 直接删除，没有任何提示

结论：关 DSH 有兜底、不会丢；**关标签页才是纯丢失**。所以修复只做这条，
不注册 window 级 `beforeunload`（全局事件属侵入，且内容本来就不会丢）。

改动三处：

- `store.ts`：新增 `CloseKind` / `idsForClose` / `tabsToClose`，三个批量关闭方法
  改为共用同一套规则 —— 预检集合与实际关闭集合不会漂移
- `Dialogs.tsx`：`ConfirmDialog` 增加可选次按钮以支持三选；不传时仍是两个按钮
- `NotesPanel.tsx`：四个关闭入口统一走 `requestClose`，有草稿才弹，没有就直接关

验证：

- ✅ 预检与实关一致 **8/8**：one / others / right / all 的集合、不存在的 id 返回空、
  「预检集合 == 实际被关掉的集合」、草稿随 tab 一并清除
- ✅ 新文案全部在产物中（注意：`tsc` 把中文转义成 `\uXXXX`，直接 grep 中文会
  误判成「没编译进去」，必须解码后再比对）
- ✅ 模块登记 25 / 产物定义 25，无悬空 `__mod_X` 引用、无「登记了却没打包」
- ✅ 打包自检：48 个文件 / 4 个 js，入口相对导入全在包内
- ⚠️ 未覆盖：弹层的真实点击链路（保存并关闭 → 写盘 → 关 tab）。产物只对外导出
  5 个符号，`ConfirmDialog` 无法脱离面板单独渲染，这条需要在重启 DSH 后于真实
  界面点一次

**issue #1：右键「打开」把二进制当纯文本（0.1.26）**

报告者说「.csv/.xlsx/.pdf 总是当纯文本打开，打开方式按钮从不出现」。实测下来
一半对一半不对：

- 左键点击 `.xlsx`/`.docx` → ✅ **正常**显示「此格式无法在阅读器中打开」+
  「用 WPS Office 打开」（用户截图确认）
- 右键 → 点「打开」 → ❌ 二进制内容被塞进纯文本编辑器
- `.csv` 本来就在宿主的文本白名单里，按纯文本打开**是设计如此**，不算 bug

根因是同一个判定散在三处，只有一处是对的：

| 位置 | 行为 |
|---|---|
| `Sidebar` 左键点击 | 按 `entry.editable` 分流到 `onOpenExternal` ✅ |
| `NotesPanel.openFile` | 二分「`.md` / 其余 → `txt`」，右键菜单直接调它 ❌ |
| `NotesPanel.openPinned` | 同样二分，置顶区打开也中招 ❌ |

修复分两层：

1. **右键菜单不再给这类文件「打开」**。它点开只能进一个提示页、再点一次
   「用 XX 打开」，等于多绕一步；左键点击本来就能到那个提示页，右键不重复入口。
   菜单项条件收紧为 `kind === 'file' && editable`（符号链接同样不给）。
2. 新增 `paths.openKindFor(name, readable?)` 作为唯一判定 —— 有宿主 `editable`
   时以宿主为准（白名单在宿主那边，客户端不复制一份），只有路径时（置顶区）
   按明确的二进制扩展名兜底。置顶区没有右键菜单，所以那里仍需要能正确落到
   `external` 提示页。

验证：

- ✅ 判定表 **16/16**：`README.MD` → md；`a.csv`（editable）→ txt；
  `a.xlsx`/`a.pdf`/`一体机接口文档.docx`/`a.png`（不可编辑）→ external；
  无 `editable` 时 xlsx/pdf/docx 仍 → external、csv → txt；`README`、`.gitignore` → txt
- ✅ 产物：`openKindFor` 出现 8 次，无新增悬空引用，打包自检 48 文件 / 4 个 js
- ⚠️ 未覆盖：右键菜单的真实点击，需重启 DSH 后在界面上点一次

**字数显示（0.1.26）**

- ✅ 计数口径 **8/8**：`你好 世界\n第二行` → 7、纯空白 → 0、
  `😀` → 1（不按 UTF-16 代理对算 2）、`hello world` → 10
- 口径说明：**包含 Markdown 标记符号**，`**粗体**` 计 6 字。若需要「纯文字
  口径」，得先解析 Markdown，属于另一个决定

**文档内查找（0.1.26）**

入口是**文档头左侧的放大镜**：点下去在**同一位置**展开成查找栏（覆盖文档头那一行），
鼠标不用上下移动，正文也不被遮挡。**不注册任何全局快捷键** —— DSH 允许各插件绑定
按键，本插件再去抢 ⌘F 就会与快捷键类插件打架，用户还看不出是被谁截走的。

编辑栏的匹配用**叠加色块**表示（textarea 内部不是 DOM，无法给文字上色）：
位置由「行号 × 行高 + canvas 量出的文字宽度」算出，滚动时整层平移、不逐块重算。
预览区用 CSS Custom Highlight API，**全部浅色、当前深色**，与编辑栏同一套配色。

这一版在验证过程中抓到三个真问题，都是静态读代码看不出来的：

- **两处 textarea 的折行行为不一致**：染色模式写了 `wrap="off"`，普通编辑栏没写，
  于是 md/txt 默认折行。一条超长行被折成多个视觉行后，「行号 × 行高」就不再等于
  视觉位置 —— 表现为**从那条长行之后，所有命中块整体上移一行**。
  定位办法：直接读用户那个文件的换行符与行内容（纯 LF、59 行、无特殊字符），
  排除内容问题后对照两个 textarea 的属性差异才锁定。修法是统一 `wrap="off"`。
- **色块压根没渲染**：坐标算法验证过了，但组件里只写了计算、没把元素放进 JSX。
  教训：用「手绘 DOM」验证算法，验不到「组件是否真的渲染」。
- **预览区少了一处匹配**：代码块正文与语法高亮是**异步**填进 DOM 的，算匹配时
  它还没出现，算完就不回看。修法是给预览区挂 `MutationObserver`，内容变化后
  节流 150ms 重算。

验证结果：

- ✅ 命中块位置：按用户的真实内容 + 窄宽度（模拟分栏）实测，5 处全部精确压中
- ✅ 跨节点匹配：预览里被 `<strong>` 切开的词也能正确高亮
- ✅ 异步内容补算：模拟「先 2 处、400ms 后插入 1 处」得到 `initial=2 final=3`
- ✅ 滚动定位：300 行文本跳到第 200 行，`scrollTop=4262.0`，目标落在视口上 1/3
- ✅ 不抢焦点：跳转后 `document.activeElement` 仍是查找输入框
- ✅ 打包自检 49 文件 / 4 个 js；模块登记 26 / 产物 26、无悬空引用
- ⚠️ 未解决：滚动时色块比文字**晚一帧**（textarea 滚动由浏览器合成线程处理，
  JS 收到 scroll 事件时已晚）。位置始终正确，只是跟手差一帧；要彻底同步得自建
  滚动容器，属于重写编辑器，本次不做

**文件名搜索（0.2.1）**

真实根目录 `/Users/zhuxinyu/IdeaProjects`：排除隐藏项与 `node_modules` 后共 **41856 个文件、
14255 个目录**。旧实现（逐目录列举、到 5000 个文件停止）缺失情况对照：

| 关键词 | 实际文件名匹配 | 旧索引能查到 | 旧索引漏掉 |
|---|---:|---:|---:|
| `spring` | 645 | 252 | 393 |
| `config` | 2136 | 111 | 2025 |
| `照护` | 2 | 2 | 0 |
| `照料` | 2 | 2 | 0 |

「照护 / 照料」这次恰好都在前 5000 个里，所以能搜到；但搜索确实只覆盖前 5000 个文件，
其余文件会漏，不是「只显示前 5000 条命中」。

宿主索引（直接调用构建产物 `lib/searchFiles.js`）：

- ✅ 索引覆盖 **41856** 个文件，`complete: true`；首次扫描约 0.3–0.7 秒，缓存页查询 1–2ms
- ✅ `照护` → 2 条；`照料` → 2 条；`README` → 38 条，每页 5 / 30 条翻完合计与 `total` 一致；
  `服务` → 14 条；无匹配词返回 `total: 0` 且 `complete: true`
- ✅ 临时目录断言：忽略 `.hidden-*`、`.git`、`node_modules` 与目录/文件符号链接（不越界）；
  只匹配文件名不匹配目录名；完全同名→前缀→包含排序正确；`offset/limit` 分页不重不漏；
  空查询返回 0 条；新增文件后 `invalidateFilenameIndex()` 立即可搜到新文件
- ✅ 路由 `makeRoutes` 直调：真实根 `q=README&limit=5` 返回 200、`total=38`、首页 5 条、
  第二页 5 条且与首页无重复；非法 `limit=0`/`limit=101`、负 `offset`、缺 `root` 返回 400；
  POST 返回 405；非 loopback 与 `sec-fetch-site: cross-site` 返回 403

真实 DSH 界面（当前运行中的桌面 GUI，宿主已加载新路由）：

- ✅ 当前 `Documents` 根搜 `README` → 两条 `README.md`，分别带 `Notes/knowledge`、`Notes` 目录标识
- ✅ 切到 `IdeaProjects` 根搜 `README` → 首屏显示 30 条与「已显示 30 / 38 个匹配，向下滚动加载
  更多」；在下拉内向下滚动后追加到全部 38 条，底部提示变为「已显示全部 38 个匹配」
- ✅ 搜「照护」→ 下拉显示 2 条（设计文档与国标术语基座），无「只索引了前 5000 个」提示；
  点击第一条后搜索框清空、右侧打开 `/Users/zhuxinyu/IdeaProjects/照护服务子系统-照料护理服务设计文档.md`
- ✅ `tsc` / `build-client`（494.1KB）/ `check-package`（58 个文件、6 个 js）通过；
  `git diff --check` 无空白错误
- ⚠️ 未实测：读取失败目录时的提示、请求失败后的点击重试（逻辑已核对，真实根没有不可读目录，
  也没有故意断开宿主制造失败）

**阅读体验第一批（0.3.0，未提交时的验证记录）**

验证环境：当前 macOS 桌面 DSH 窗口（1920×1050）已加载本次构建，知识库根
`/Users/zhuxinyu/IdeaProjects`；长文档为 1272 个换行、约 75KB 的《照护服务子系统-照料护理服务
设计文档.md》，含 Mermaid 图。测试后已关闭为验证而打开的 README 标签，并恢复临时改动的
偏好（标签最大行数 1、底栏统计字数、技能阅读开启）。

### 阅读位置

- ✅ **预览恢复**：在长文档预览把「6.2 状态机」上方区域滚到 6.1，切到别的标签再回来，
  仍在 6.1 同一段；再滚到 6.3/6.4（含上方多张已渲染 Mermaid 图的高度），切到另一个长
  标签约 1.5 秒后再切回，截图仍是 6.4「任务生成的幂等」同一屏，没有跳顶部或偏一段。
- ✅ **编辑恢复**：同一文档切到「编辑」，文本域向下滚到「2.5 本文定义的项目术语」表格；
  切到另一标签再切回，编辑器仍停在同一段落（状态仍是编辑模式）。再切回「预览」时，
  预览单独回到先前记住的 6.4 区域，证明编辑/预览各自的位置互不覆盖。
- ✅ **老数据迁移**：将旧格式 `scroll:{tabId:321}` 放进 mock localStorage 后构造真实
  `NotesStore`，读到 `readingPositions[tabId].editorTop === 321`；随后写入 `preview` 锚点
  仍保留 `editorTop`。`tabMaxRows` 默认 1、`statusMetric` 默认 chars。
- ✅ **锚点换算纯函数**：预览 4 个块、视口顶在末块顶端时捕获 `{block:3, ratio:1}`；模拟
  上方图表撑高 40px（块整体下移）后恢复目标从 500→540px；中间块恰好半露时
  `{block:2,ratio:0.5}` 反算仍为同一位置；无内容块时回退安全值。
- ⚠️ 未实测：编辑框在折行开关中途切换/窗口宽度变化后的像素级对齐（本次验证的是同一
  宽度、同一显示方式下的标签切换）；预览无标题/无内容块空文档的实机表现（纯函数兜底
  已覆盖）。这些属于位置方案后续可再打磨的边界。

### 多行标签

- ✅ **固定容量实拍（最终实现，真实 26 个标签、最大 2 行）**：界面只渲染 24 个标签，
  排成恰好 2 行、每行 12 个，列宽一致（辅助功能实测每个 105px×32px）、行距 2px；
  第三个行完全不存在，标签区样式 `overflow: visible`，没有内部纵向滚动或滚动条。
  右上角固定工具保持第一行：溢出箭头（名称随内容模式变化）、`＋ 新建`、`⚙ 设置`。
- ✅ **溢出与折叠**：可见窗口外确实还有 2 个标签被折叠（具体是哪两个随激活项与窗口
  前移变化）；菜单内容在调研后改为默认只列隐藏项，完整语义、设置与回归见下节。
- ✅ **选中折叠项**：从下拉点选被折叠的 `照料护理-原型效果-v2.html` 后，它成为激活项并
  出现在可见网格第一个位置，可见总数仍为 24（12×2），原先末尾的 2 个标签转为折叠；
  再打开下拉滚到底部点选 `package-info.java`，它恢复为激活项并出现在可见区末尾，
  窗口回到最初的 24 个可见标签。全程页面正文切换正常、没有滚动条或第三行。
- ✅ **纯函数边界**：`computeTabGrid`（宽1255/2行/23项）→11列、容量22、溢出 true；激活
  下标22→start=1、可见22；21项→21可见、不溢出；6项→6列单行、宽190；宽808/3行/100项→
  7列、容量21、激活下标50→start30且可见；0项/极窄宽度均有安全结果，全部断言通过。
- ✅ **单行/多行切换**：真实界面临时把最大行数改为 1 保存，网格卸载后正常回到单行横向
  滚动并自动把原激活的 `package-info.java` 滚入视野；再改回 2 保存，固定 24 项（12×2）
  网格恢复。测试结束偏好保持原值 2，没有关闭标签。
- ✅ 早先临时打开 README 标签测过的内部滚动行为**已被本次固定容量版本取代**；本次复用
  当前窗口已有的 26 个标签验证，没有关闭或新增用户的标签，前后均恢复为原激活的
  `package-info.java`。此前「21 个测试标签已清理」记录仍然属实。
- ⚠️ 未实测：多行拖动排序（单行旧算法保留，新的固定矩形行优先算法仅做代码核对；
  本次在真实界面未人为拖动可见标签）、键盘在溢出列表中的完整键盘遍历（旧菜单
  键盘行为未改）。

### 溢出下拉语义（调研 + 设置项）

调研来源（均为官方文档/官方支持页）：

- JetBrains IDEA 的 Editor Tabs 设置说明：一行放不下时可用右侧的 **Show Hidden Tabs**
  下拉打开视口外的标签；IDEA 另有 Multiple rows 多行选项。
  <https://www.jetbrains.com.cn/en-us/help/idea/2026.3/settings-editor-tabs.html.md/>
- Firefox：**List all tabs** 按钮打开全部已打开标签的总览菜单并支持搜索。
  <https://support.mozilla.org/en-US/kb/search-open-tabs-firefox>
- VS Code 1.53 的 Wrap tabs 说明（多行标签是另一种做法，而非把所有标签塞进溢出箭头）。
  <https://code.visualstudio.com/updates/v1_53>

结论与实现：溢出箭头的首要语义是补齐被折叠/视口外的标签（JetBrains 的 hidden-only）；
列出全部标签属于总览/切换器语义（Firefox 的 all-tabs）。因此默认改为 hidden-only，
同时提供 `tabOverflowMenu` 设置切到 all；菜单加标题和数量，按钮名称随模式变化；
单行横向滚动仍列全部。没有模仿 Chrome 的标签搜索（不属于本次范围）。

真实窗口验证（1920×969，最大 2 行，26 个标签，可见 24=12×2，隐藏 2；测试前后保持原
激活的「照料护理-原型效果-v2.html」以及用户其它偏好不动）：

- ✅ **默认仅隐藏**：刷新加载新构建后，按钮无障碍名称/提示为「显示被隐藏的标签（2 个）」。
  打开菜单：顶部文字「隐藏的标签（2）」，菜单项恰好 2 项：
  `FlowDemoService.java`、`package-info.java`，与可见窗口外的两个标签一致；不再列出
  其余 24 个已显示标签。
- ✅ **切到全部标签**：打开设置弹窗，新增「多行折叠菜单」分段控件；默认选中「仅隐藏标签」，
  选「全部标签」并保存。弹窗关闭后按钮改成「显示全部标签（26 个）」；打开菜单顶部
  「全部标签（26）」，菜单项实测 **26 项**（从 `照料护理-原型效果-v2.html` 到
  `package-info.java`，每项带关闭按钮）。标签栏仍固定显示 24 个（两行）。
- ✅ **持久化**：保持全部标签模式刷新页面并重新打开笔记，按钮仍为「显示全部标签（26 个）」；
  再从设置切回「仅隐藏标签」保存，按钮恢复「显示被隐藏的标签（2 个）」。纯函数/存储
  断言另验证：旧数据缺省为 hidden、`all` 持久化、未知值回落 hidden。
- ✅ **其它偏好未覆盖**：验证只改 `tabOverflowMenu`；设置中已有的标签行数、自动换行、
  默认显示方式、大纲、统计、技能阅读等均保持打开弹窗前的用户选择。最终状态为默认
  hidden 模式、原 26 个标签与原激活文档。

### 底栏统计与样式

- ✅ **三种口径**在同一长文档的固定文本（未修改文件）上切换得到：
  字数 **34,646**（不计空白）、行数 **1,273**（逻辑行；文件最后一个换行形成末尾空行，
  与 `wc -l` 的 1272 个换行符差异来自此固定口径）、字节数 **75,834**（UTF-8 原始字节）。
  点击底栏统计按钮实测经历 `字数 → 行数 → 字节数 → 字数`，按钮可访问名称与 hover
  `help` 文本同步变化。再次刷新/切换后保留上次选择（测试后恢复为字数）。
- ✅ **纯函数断言**：`你好 世界\n第二行 😀` 字数 8；`**粗体**` 6（含 Markdown 标记）；
  `a\r\nb\rc\n` 行数 4、`a\r\nb\nc` 3、空文本 1、`a\n\nb` 3；`你好` UTF-8 6、`😀` 4、
  `abc\n` 4、`a b\t\n` 5；`nextStatusMetric` 三值循环正确。
- ✅ **样式/位置**：底栏 36px 高，换行和统计都是 28px 可点控件；截图确认换行按钮使用
  官方小按钮描边与中性选中态，统计按钮数字完整可见；为 DSH 右下角悬浮圆形指示器保留
  70px 右侧空间后，统计文字不再被压住，底栏也在窗底留出了上下边距。
- ⚠️ 未实测：超长（8MB 级）文本每次输入的字节/行统计耗时；当前逐按键重算 O(n) 纯函数，
  大文件输入时可能有可感知开销。

### 统一设置弹窗

- ✅ 标签栏右侧齿轮（官方 `IconSettingsOutlineRegular`）打开「笔记设置」Modal；截图确认
  卡片居中、宽约 560px、圆角 28、遮罩模糊，标题 16/24、正文 13、开关与官方 36×20
  规格一致、开关靠右对齐；分段控件（标签行数 1–5、Markdown 默认显示、底栏统计）与说明
  文字排布正常。Esc 关闭，输入焦点/Tab 圈定沿用 `useModalLayer`（静态与实拍）。
- ✅ **本地偏好保存**：通过弹窗把标签最多行数从 1 选为 2，Save 按钮从禁用变为可用，点击后
  弹窗关闭且标签栏立即切换为多行布局；再打开确认选中的是 2 且行数为 1 保持原值。测试后
  用同弹窗选回 1 并保存，标签栏立即恢复单行。
- ✅ **宿主配置保存并读回**：真实弹窗打开时读到「启用技能阅读」=1、读写上限各 8MB，说明
  GET `/api/dsh-notes/config` 正常；关闭开关后保存按钮可用，点保存弹窗无报错关闭；再次
  打开读回该开关=0（写入 profile 生效）。随后在同一弹窗开回并保存，再打开读回=1；
  过程中没有修改文件大小或技能目录。保存前的值、读取状态均与宿主返回一致。
- ✅ **入口唯一与模块清理**：源码/构建产物中已无 `plugins.bundle.config`、`plugins.row.config`
  注册，也无 `NotesConfigCard` / 旧 `ConfigCard`；客户端入口只注册主面板与侧边栏按钮。
  宿主 `/config` 路由、volatile schema 与服务端校验保留。`SettingsDialog.js` 已登记在
  `Dialogs.js` 之后、`NotesPanel.js` 之前；`textStats.js` 与 `readingPosition.js` 均登记并
  位于 `EditorPane.js` 之前。
- ⚠️ 未实测：只读部署（writable=false）的真实报错/禁用态、保存失败（断网/宿主 501）时的
  错误条与不关闭弹窗（源码已实现错误捕获和只读禁用，真实环境宿主可写）。大弹窗在
  极窄窗口下的滚动布局只做了 CSS `flex-wrap` / `max-height` 推演，未实拍。

### 构建

- ✅ `npx tsc -p tsconfig.json`、`node scripts/build-client.mjs`、
  `node scripts/check-package.mjs` 最终通过：`lib/client.js` 约 547KB，打包 62 个文件、6 个
  JS；入口相对导入全部在包内；`git diff --check`（除上游压缩的 Mermaid vendor）无问题。

### 左右双栏并行阅读（0.3.0）

环境：macOS 桌面 DSH 窗口约 1920×969（期间曾被系统锁屏；解锁后用最终构建重测），当前
笔记根 `/Users/zhuxinyu/Documents`。上一轮遗留的双栏持久状态因聚焦错误页提前 return
导致公共栏消失；修复错误/载入态嵌入正文后重新加载即可正常显示。最终用户其它偏好和
正文未改，见文末清理。

#### 状态模型/迁移（Node 直接跑构建产物）

- ✅ 旧单栏数据没有 pane 字段→迁移为 `paneCount=1, paneIds=[active,null], focusedPane=0`。
- ✅ 新开 A/B/C：单栏 active C；`splitPane()` 后 `paneCount=2, paneIds=[C,null], focusedPane=0`。
- ✅ 点隐藏 A → `paneIds=[C,A], focusedPane=1, activeTabId=A`；点已显示 C 只切回焦点；
  两栏占用时点隐藏 B 替换聚焦栏（若聚焦左则 `[B,A]`，C 仍保留在 tabs 中成为隐藏）。
- ✅ 两栏都有文档时 `swapPanes` 交换两栏且焦点跟随原文档；`moveTabToPane(hidden,0)` 替换
  目标栏；`remapPath('A','A2')` 同步两个 pane id（测试了 A/B2 交换）；路径改名后的
  `paneIds`、`focusedPane`、`activeTabId` 经 localStorage round-trip 读回一致。
- ✅ 关闭显示文档 B：`paneCount=1`，另一文档 C 保留并成为 active；关闭隐藏标签不破坏双栏；
  `closeAll` 收拢为单栏空；`skills` tab 激活自动退出双栏走单栏专用页。
- ✅ 跨根修复迁移测试：显式保存的 `tab.root=/r1` 保留；旧数据遗漏 root 时，/r1 路径由
  历史根补回、/r2 路径由当前根补回、拒绝越界推断；重新保存再读一致。

#### 真实界面已验证

- ✅ **单栏→双栏（当前文档留左）**：单栏 demo.md 预览点击标签栏右侧分栏图标（按钮可访问
  名“左右分栏阅读”），界面变成左右两半：左半 preview 正常、右半显示「右栏还没有文档」
  引导，顶部只有一份文档栏（路径 demo.md、保存、大纲、编辑/预览），底部只有一条「换行」+
  统计（60 行）。`退出双栏阅读` 按钮状态=1。没有出现第二份工具条。
- ✅ **右栏填入/聚焦**：点上方未显示的 `发版日志.md` 标签后，它自动出现在右栏并聚焦，
  左栏 demo.md 不变；蓝色聚焦细线移到右栏，公共栏路径切到发版日志，统计改为 497 字 /
  28 行 / 944 字节；顶部两篇文档标签同时可见（当前强高亮、另一篇次级标识）。
- ✅ **点击左栏切换焦点**：点左预览正文后蓝线回左栏，公共文档栏路径切回 demo.md、统计
  回 1,358 字 / 60 行；右栏发版日志保持预览。共享底栏/工具条确随聚焦文档更新。
- ✅ **默认“仅聚焦栏”模式**：焦点右栏发版日志时，公共 SegmentedControl 仅“编辑/预览”
  （无“分栏”）；点编辑后只右栏变 Markdown 源码 textarea，左栏 demo 仍渲染预览。点左栏
  焦点后公共控件变回显示左文档预览选中；右侧仍保持编辑源码。大纲后来打开也只在聚焦栏：
  左聚焦时页面上只有一个 `AXLandmarkNavigation "文档大纲"` 插在左正文与右栏之间，
  右聚焦/互换后大纲移到右栏，非聚焦栏没有。
- ✅ **交换左右**：左 demo（预览、聚焦）+右发版日志（编辑）时点 `⇄ 交换左右两栏文档`，
  左变发版日志并保持编辑源码，右变 demo 预览并保持大纲/聚焦/底栏 60 行；焦点与模式随
  文档走。
- ✅ **交换按钮位置（0.3.0 后补）**：真实窗口 1920px 下，双栏开启时标签栏工具从左到右
  的可访问项和 bounds 为「新建笔记 1794–1822」「交换左右两栏文档 1824–1852」「退出双栏
  阅读 1854–1882」「笔记设置 1884–1912」；交换按钮已位于分栏按钮左侧。退出后交换按钮
  卸载，单栏新建按钮回到 1824–1852，已恢复原单栏视图。
- ✅ **两栏同步设置**：弹窗选“两栏同步”保存后，聚焦右 demo 预览点编辑：页面出现两个
  textarea（两篇 Markdown 都源码），点预览后 AXTextArea=0、左右都变预览。随后把右栏换成
  隐藏的 `token.txt`（双击文件名搜索/点击顶部标签，自动替换聚焦右栏）：公共栏为 txt 只
  显示原 txt 规则（无编辑/预览控件），左预览右 textarea；再点左聚焦时点编辑→textarea 从
  1 变 2（左 md 切换，右 txt 本来就是编辑）；点预览→textarea 从 2 变 1（左回预览，右 txt
  仍是编辑）。确认 both 只作用于两个 Markdown 栏，txt/代码不被强制改显示方式。
- ✅ **右键栏位菜单**：在分栏中的临时 A 标签右键，菜单出现“关闭 / 关闭其他 / 移到右栏 /
  关闭全部”，证明按 paneIds 生成“移到另一栏”；隐藏标签的“在左/右栏打开”走同一
  `moveTabToPane`（真实窗口里已通过顶部标签点击自动填栏；右键隐藏项未逐项点击）。
- ✅ **关闭显示文档回单栏**：在 `/Users/zhuxinyu/Documents` 创建两个临时 md（仅用于
  验证），刷新文件树后通过搜索打开临时 A 替换左栏（右栏 token.txt 保留），右键 A → 关闭。
  界面立即变为单栏，分栏按钮回到“左右分栏阅读”=0，token.txt 占满整宽、底栏统计 1,024
  字节 / 1 行。临时 A/B 文件与打开过的 A 标签已清理；B 未打开，只作为搜索存在项。
- ✅ **错误态不再吞公共栏**：上一轮持久双栏里一栏是“打不开这个文件 / path is outside”的
  旧根标签，修复前没有 dochead；修复后重载仍能看见两栏网格、聚焦线与公共工具条。随后
  退出该历史异常状态，用有效文档重新验证以上项目。
- ✅ **单侧文档、空栏切换焦点不跳位（0.3.0 后补）**：`备忘录.txt` 在左、右栏为空时，
  刷新载入新构建后点左正文，`AXTextArea` bounds 为 `[539,127,691,836]`；点空右栏使高亮
  蓝线移到右侧，左侧正文仍为 `[539,127,691,836]`，仅在文档栏位置保留空白占位，底栏与
  查找/保存等隐藏控件不再出现在无障碍树；再点左正文恢复公共栏，bounds 仍为
  `[539,127,691,836]`。两个方向切换前后位置、高度完全一致，未改动偏好或正文。
- ✅ **偏好清理**：试验改动的 `splitViewScope` 从两栏同步恢复“仅聚焦栏”，大纲默认从开
  恢复为关（原状态），标签行数/溢出菜单/自动换行/默认分栏/底栏行数等保持原值。恢复原
  激活的“照料护理-原型效果-v2.html”并刷新验证：旧根标签经 root 恢复后正常显示 HTML 源码
  （不再是403），保留其原有草稿不写盘。当前界面最终单栏。
- ⚠️ **未实现/未实测**：拖动标签到栏位（本轮用点未显示标签/文件树自动填 + 右键指定 +
  `⇄` 按钮替代）；在空右栏状态下从文件树点击的独立实拍（同一 `openTab→placementFor`
  已被单测和标签点击覆盖）；快捷键、双栏窄窗自动降级、退出双栏后保留临时编辑/预览
  mode（已知简化：单栏 remount 按默认偏好）。右栏关闭由 store 单测覆盖，实机只关闭了
  左栏的临时文档。没有进行 git 提交或 npm 发布。

### UI 规范与宿主升级韧性（0.3.0 后补）

环境：DSH 桌面 `0.3.0-rc.3`，重启后的真实窗口 `1280×820`（浅色主题），
笔记根 `/Users/zhuxinyu/Documents`，数据未改动。此次另用 Node 对打包产物做无浏览器的
依赖故障注入。

#### 代码与构建核对

- ✅ 源码中运行时导入 `@deepseek-ai/dsh-client-ui-primitives` 的位置只剩
  `src/client/hostUi.ts` 一处命名空间导入；`TabStrip` / `EditorPane` / `SettingsDialog` /
  `Sidebar` / `Panes` / `SkillTreePane` / `index` 等已改为插件内控件或图标。
- ✅ `package.json` 与 `package-lock.json` 根的 peerDependencies 已移除 primitives；
  它只保留在 devDependencies 供 TypeScript 类型检查。
- ✅ `npx tsc -p tsconfig.json && node scripts/build-client.mjs` 通过；生成的
  `lib/client.js` 约 572 KB，平台模块行列出 primitives 与 React 三项；`node scripts/check-package.mjs`
  通过（65 个文件，其中 6 个 js）。`git diff --check`（排除 Mermaid 压缩 vendor 的既有尾空格）通过。
- ✅ **打包产物故障注入（Node，加载真实 `lib/client.js`）**：
  1. 可选 primitives 模块 require 直接抛错 → `factory` 不抛错，`apply` 正常返回，未调用
     `ctx.effect` / 槽位注册（`effect=0, inject=0, register=0`）；
  2. primitives 返回对象但缺 `MarkdownText` → 同样不注册任何界面；
  3. primitives 提供 `MarkdownText` 为 memo 形态对象且其余必需导出齐全 → `apply` 继续执行到
     6 个 effect 注册点，不再误判为缺失。

#### 真实界面已验证

- ✅ **重启后入口恢复**：宿主重新加载最终构建后，侧栏重新出现「笔记」入口；点开显示
  `demo.md`，左编辑/预览正常渲染（Markdown、代码块、Mermaid 依赖面均可用）。此前宿主侧
  rebuild 快照存在旧版本时，普通刷新不会换脚本；重建后需要页面重新获取新图表。本轮通过
  一次重启 + 页面刷新完成验证，未留下测试诊断代码。
- ✅ **预检失败时不影响 DSH**：调试过程中（`isComponent` 修正尚未进入编译产物时）真实窗口
  显示「当前 DSH 版本的 Markdown 渲染能力不兼容，笔记插件已自动停用」的 console 警告，
  `笔记`入口不出现；同一窗口的对话、侧栏、插件页仍可正常显示和操作。最终修正构建后入口
  正常出现，证明缺能力时走的是停用路径而不是崩宿主路径。
- ✅ **本地分段选择器**：文档头的显示方式 AX 为 `AXRadioGroup "显示方式"`，下含
  `AXRadioButton "编辑"/"预览"`，不存在旧 `AXTabGroup` / 悬空 `aria-controls`；设置弹窗中
  标签行数、折叠菜单、双栏作用范围、Markdown 默认显示方式、底栏统计项也全部为
  `AXRadioGroup`。点选标签行数当前项「2」后按右方向键，选中项变为「3」且焦点环移到「3」，
  其余项保持未选；设置弹窗随后用 Esc 取消，未保存该临时选择。
- ✅ **设置弹窗样式**：真实窗口打开后可见分组卡片（圆角、细边框、卡片底色）、组标题和
  卡片内的 0.5px 行分隔线；字段组、开关控件顺序正常，`取消` / `保存` 按钮位置
  正常，弹窗内 `AXApplicationDialog "笔记设置"` 的焦点与 Esc 关闭行为保持。
- ✅ **工具栏图标与顺序**：单栏时按钮 bounds 与可访问名为「新建笔记 1504–1532 / 左右分栏
  阅读 1534–1562 / 笔记设置 1564–1592」；进入双栏后为「新建笔记 1474–1502 / 交换左右两栏
  文档 1504–1532 / 退出双栏阅读 1534–1562 / 笔记设置 1564–1592」，交换按钮位于分栏按钮
  左侧，尺寸均为 28×28。点击交换按钮后左栏出现「左栏还没有文档」、文档移到右栏；再次点击
  交换后恢复 `[demo.md, null]`，退出双栏后恢复单栏 `demo.md`。
- ✅ **图标提示**：键盘聚焦「左右分栏阅读」按钮时出现自绘提示（不是只有原生 title）；
  点击进入双栏再退出后，焦点仍在分栏按钮上但旧「退出双栏阅读」气泡已经收起，没有残留
  切换前的提示文案。图标为 16px 画布、路径固定 1px 描边。
- ✅ **文件类型图标**：左侧文件树、置顶和标签均使用本地 `FileGlyph`，排版/尺寸未破坏；
  只保留简化的分类色与纸张折角轮廓（不再有官方按扩展名的多色 Logo）。
- ⚠️ **未覆盖/已知限制**：这次没有在真实窗口里再次执行保存写回（设置弹窗的保存/取消
  逻辑与之前验证相同，只改了结构/样式与分段语义）；未在深色主题下重新截图；运行期错误
  边界未在真实窗口人为注入渲染崩溃，只有 Node 层加载失败/能力缺失测试；`isCodeFile` 在
  高亮 hook 缺失时隐藏染色按钮的降级路径只做代码核对。没有进行 git 提交或 npm 发布。
