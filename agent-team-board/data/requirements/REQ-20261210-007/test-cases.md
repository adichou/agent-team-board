# 测试用例 — REQ-20261210-007 beta 模式的网页标题要加上beta 字样

> 本文记录本单的用例与当前红绿结果。用例从真实启动入口驱动看板：源码启动经宿主终端工具以 node 运行源码入口 `scripts/atb.mjs serve`，命令启动经安装的 `atb` 命令（`bin/atb` 包装器 → node_modules 内安装产物，测试在真实临时目录按 npm 产物布局备好安装形态源码根再经 `npm install -g` 链接安装）；标签页标题经浏览器页面 `document.title` 观测，健康结论经 `/api/health` 公开接口与 lite-server 回包账本独立观测（SC-04 的失败注入用服务端故障替换回包，不影响其余接口）。

## 用例统计

**总用例 4 条规格、3 个测试方法，全部是真实行为用例，都是本单新行为的红灯用例。** SC-01 与 SC-02 共用同一条对照方法（beta 看板与默认看板在同方法内先后对照，登记 2 条规格、只计 1 个方法）；没有占位用例，没有加载护栏。

| 规格维度 | 正常流程 | 异常流程 | 数量 | 测试文件 / 方法 |
| --- | --- | --- | --- | --- |
| SC-01 beta 模式看板页面标题带 beta 字样 | SC-01 | — | 1（与 SC-02 共用） | `scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs` / `testBoardTitleShowsBetaOnlyInBetaMode` |
| SC-02 默认模式看板页面标题保持无 beta 字样 | SC-02 | — | 1（与 SC-01 共用） | 同上 / `testBoardTitleShowsBetaOnlyInBetaMode` |
| SC-03 语言切换不丢失标题中的 beta 字样 | SC-03 | — | 1 | 同上 / `testBetaTitleKeepsBetaAfterLanguageSwitch` |
| SC-04 健康结论读取失败时标题回退、恢复后还原 | — | SC-04 | 1 | 同上 / `testBetaTitleDropsBetaWhenHealthUnavailable` |

**当前红绿结果**（2026-12-11 第 1 轮分析，在条目工作区执行）：3 例全部红灯（`ERR_ASSERTION`，业务未实现，属预期红灯）——SC-01/SC-02 对照方法、SC-03 与 SC-04 都在「标题应为『智能体团队看板 beta』」的基线断言处失败，实际标题仍为静态的「智能体团队看板」。SC-02 的对照断言（默认标题保持无 beta）、SC-03 的英文/回中文断言与 SC-04 的回退、还原断言排在基线之后，当前执行在基线处即失败、尚未走到；实现后随同例生效。ESLint 0 错误 0 警告。没有未捕获异常、没有加载错误与超时。

**当前红绿结果更新**（2026-12-11 第 2 轮，开发交回分析后的用例修订）：开发已完成本单全部行为，SC-01/SC-02 对照方法与 SC-03 实施验证转绿；SC-04 经实施定位为**用例自身缺陷**（非实现缺失，见 run-20261211-917）：①「重开面板」点击 `#btnProjManage` 时面板仍开着——已合入行为里项目切换不收起「管理项目」面板，点击被 `#projModalWrap` 弹窗层拦截直至超时；②500 落账后立即读标题存在竞态——健康结论落账与标题绘制之间有异步间隙（实测约 29ms），立即读仍为 beta。本轮按交回意见修订 SC-04 的等待方式与面板步骤（断言值与断言意图不变，详见下方「本轮用例修订影响表」），修订后在条目工作区实测 3/3 全部通过（SC-04 转绿属交回条目「实现已在、修订用例」的预期情形）、ESLint 0 错误 0 警告。

**等价组合合并依据**：默认模式在英文界面下的标题按 SC-02 同口径不加字样——语言只改基础标题（「智能体团队看板」/「Agent Team Board」），不改 beta 字样的开关条件，与 SC-02 中文口径等价，不单独设用例；beta 模式英文口径由 SC-03 单独覆盖（语言覆写路径是独立风险点）。

**用例影响与既有用例核查**：本单只新增标题行为，不改模式判定、健康接口与徽标渲染契约，核查结论是**不需要修改任何既有用例**。

| 用例编号与名称 | 实际文件/方法 | 核查内容 | 结论 |
| --- | --- | --- | --- |
| SC-06 / SC-07 beta 看板显示徽标 / 默认看板不显示（REQ-20261206-002） | `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` | 徽标渲染契约（`#betaBadge` 数量与文本）随健康结论增删 | 保留，不受影响。本单不触碰模式判定与徽标逻辑，SC-01 用例内另设徽标共存断言（预期 3） |
| i18n 接线用例（W1/W2） | `scripts/tests/ui/i18n/i18n-wiring.test.mjs` | 翻译层随页面发布、语言切换真实生效 | 保留，不受影响。本单不改翻译机制与标题词典，SC-03 验证的是新行为在翻译覆写后仍保留 beta 字样 |
| lite-board 共享夹具 | `scripts/tests/lib/lite-board.mjs` | 页面用例装配（spawn 安装 `atb` serve，恒为默认模式） | 保留，不受影响。本单按 beta/默认双模式对照复用 REQ-20261206-002 同族装配（自备源码启动与安装形态两条入口），不动共享夹具 |

### 本轮用例修订影响表（2026-12-11 第 2 轮，交回分析）

开发交回（run-20261211-917）确认 SC-04 两处用例自身缺陷且实现无缺失，按交回意见修订用例的等待方式与面板步骤，规格文字与断言意图不变：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-04 健康结论读取失败时标题回退、恢复后还原 | `scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs` / `testBetaTitleDropsBetaWhenHealthUnavailable` | 无——README 规格清单 SC-04 文字逐字未动 | 前置数据、故障注入方式与六项断言值全部不变；变化仅在步骤与等待方式两处：②「重开面板」步骤移除——已合入行为是项目切换不收起「管理项目」面板（面板只在初始化/导入成功或显式关闭时收起），第二次点击 `#btnProjManage` 会被仍打开的 `#projModalWrap` 弹窗层拦截直至超时，改为断言面板仍可见后在同一面板内直接点击切回项目的「切换」按钮；③→④、⑤→⑥ 标题断言由「落账后立即读」改为 `expect.poll` 轮询等待目标标题出现——健康结论落账与标题绘制之间有异步间隙（实测约 29ms），立即读属于时序竞态 | 修订（不改断言意图）：原步骤与已合入 UI 行为冲突且存在读取竞态，属开发已确认的用例自身缺陷；回退/还原逻辑已实现并与徽标移除同一回调点对称（工作区 design.md 实施记录） | `node --test scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs`（3/3 通过，SC-04 修订后转绿）；`node node_modules/eslint/bin/eslint.js scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs --max-warnings 0`（0 错误 0 警告） |

修订前后对照：断言值逐字未变（回退仍要求恰好「智能体团队看板」、还原仍要求恰好「智能体团队看板 beta」、500/200 落账观测与增量口径不变）；轮询等待与面板内直接二次切换只是消除时序假设与被拦截的点击，验证的是同一行为契约。引用块（path/method）与第 1 轮登记逐字一致，未新增用例、未删除用例、未放宽任何断言。

执行命令（在条目工作区根目录执行）：

```bash
node --test scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs
node node_modules/eslint/bin/eslint.js scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs --max-warnings 0
```

### 测试入口分区与 helper 链（项目启用 `atb/no-undeclared-entry-in-test`）

- 全部用例放在 `scripts/tests/bin/` 分区，每例的入口证据：SC-01、SC-03、SC-04 的源码启动经宿主实例终端工具发起（`i_createMockAgent` → `initAdapter` → Bash 执行 `node <仓库根>/scripts/atb.mjs serve`，静态核验按宿主实例发起认定）；SC-02 的默认模式 spawn `package.json` 声明的 `atb` 命令（`bin/atb`），安装形态源码根经 `npm install -g <安装形态源码根>` 链接式安装进内存前缀。
- 实际调用的 helper 链：用例 → `i_createMockAgent` / `i_hookPluginRoot`（`scripts/tests/lib/mock-agent.mjs`，宿主实例与钩子夹具）；命令启动安装形态经本文件自备的安装前缀（内存卷内链接安装），不依赖 `i_installedAtbEnv`。
- litenvi 装配：文件与子进程、网络、服务、进程面走 `lite-fs`、`lite-http`、`lite-server`、`lite-child_process`、`lite-process` 门面，浏览器走 `lite-browser`；真实盘白名单只含仓库根、litenvi 库、安装形态源码根与钩子夹具根。SC-04 经 `litenvi-node/lite-server.mjs` 的 `t_inject` 注入服务端故障（`/api/health` 回包替换为 500），用例内 `t.after` 移除；健康请求成败经 `liteServer.t_requests()` 回包账本独立观测。复用项目已有 `litenvi-node` 依赖（package.json `dependencies.litenvi-node=1.1.0`，npm 正式版），本单没有新增依赖，没有发现 litenvi 能力缺口。
- UI 首跳页面：`/`（带 `?project=` 查询参数指向被测项目，符合首页查询参数口径）；每例先导航同源 `/api/health` 清空浏览器存储（语言选择等）再进业务首页——helper 清理共享页面状态的口径，健康检查页不充当首页入口。
- 每例独占空闲端口即独占浏览器 origin：语言选择等 localStorage 互不串用，用例间无残留依赖。

### 未覆盖范围

- 徽标样式、悬停提示文案等页面内细节：REQ-20261206-002 既有设计与用例覆盖，本单不重复；SC-01 只断言徽标共存（数量为 1）。
- 默认模式英文界面的标题（「Agent Team Board」不加字样）：按上文等价组合依据并入 SC-02 口径，不单独设用例。
- 浏览器窗口标题栏、历史记录、任务栏等外壳其他呈现：跟随标签页标题文本，不单独验证。
- 健康读取失败后不刷新页面、仅等待下一轮自动恢复的路径：页面无健康定时轮询（仅首屏与项目切换触发），SC-04 的恢复经真实界面入口（再次切换项目）验证，无其他触发点。
- 标题写法形态（「基础标题 + 一个空格 + beta」）如评审调整为其他写法：只需同步修改 README 规格文字与本文件对应用例预期值，不涉及行为结构变化。

## 具体用例

### SC-01 beta 模式看板页面标题带 beta 字样

完整规格文字（与 README 规格清单逐字一致）：beta 模式看板页面标题带 beta 字样：前置为源码启动的 beta 模式看板已启动、浏览器可打开首页且界面为默认中文；操作为打开看板首页（?project= 指向 agent-team-board 项目）并等待看板内容渲染完成，读取浏览器标签页标题；预期为标签页标题在基础标题「智能体团队看板」后附加 beta 字样、呈「智能体团队看板 beta」形态，顶栏品牌区既有 beta 徽标不受影响。

#### 正常流程

##### SC-01 beta 看板标题带 beta 字样（对照用例前半段）

对应规格：SC-01。验证 beta 看板页面加载完成后，标签页标题在基础标题后附加 beta 字样，顶栏徽标照常渲染；同一方法随后以默认模式看板作对照（SC-02 的断言在同方法后半段，见下一条）。

- 前置数据：内存卷中的 agent-team-board 项目 `/mock/beta-board`（项目根 package.json name 为 agent-team-board）与独立注册表。
- 入口操作：宿主终端执行 `node <仓库根>/scripts/atb.mjs serve`（显式空闲端口），浏览器打开看板首页 `/?project=/mock/beta-board`，等待 `#reqView` 渲染完成。
- 预期：
  1. serve 退出码为 0，启动输出含所传端口的服务地址。
  2. 标签页标题为「智能体团队看板 beta」。
  3. 顶栏品牌区存在恰好 1 个 `#betaBadge` 元素（既有行为共存）。
- 观测位置：serve 进程退出码与 stdout；浏览器 `page.title()`；页面 DOM。
- 不应发生的变化：页面内部布局与徽标行为不变；不写真实磁盘（业务数据全落内存卷）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs",
  "method": "testBoardTitleShowsBetaOnlyInBetaMode"
}
```

### SC-02 默认模式看板页面标题保持无 beta 字样

完整规格文字（与 README 规格清单逐字一致）：默认模式看板页面标题保持无 beta 字样：前置为经安装 atb 命令启动的默认模式看板已启动、浏览器可打开首页；操作为打开看板首页并等待看板内容渲染完成，读取浏览器标签页标题并请求健康接口 /api/health；预期为标签页标题保持「智能体团队看板」、不含 beta 字样，与现状一致，健康接口 mode 字段为 default。

#### 正常流程

##### SC-02 默认模式标题保持无 beta 字样（对照用例后半段）

对应规格：SC-02。验证默认模式看板标题与现状一致、健康接口标明 default 模式，beta 字样不漏进默认形态。本规格与 SC-01 共用同一条对照方法：SC-01 段断言失败即整例红灯；本条断言在同方法后半段（默认模式启动、健康接口 mode=default、标题保持「智能体团队看板」），实现后随同例生效。

- 前置数据：内存卷中的普通项目 `/mock/plain-project`（package.json name 为 plain-app）与独立注册表；真实临时目录按 npm 产物布局备好的安装形态源码根（物理路径含 node_modules 段），经 `npm install -g --prefix` 链接安装进内存前缀。
- 入口操作：spawn 安装的 `atb serve`（显式空闲端口），请求该端口 `/api/health`，浏览器打开看板首页 `/?project=/mock/plain-project` 并等待渲染完成。
- 预期：
  1. serve 退出码为 0。
  2. 健康接口 JSON 的 `mode` 字段为 `default`。
  3. 标签页标题为「智能体团队看板」，不含 beta 字样。
- 观测位置：serve 进程退出码；健康接口回包 JSON；浏览器 `page.title()`。
- 不应发生的变化：默认模式页面形态与现状完全一致（无徽标、标题无后缀）；安装与运行产物不落真实磁盘。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs",
  "method": "testBoardTitleShowsBetaOnlyInBetaMode"
}
```

### SC-03 语言切换不丢失标题中的 beta 字样

完整规格文字（与 README 规格清单逐字一致）：语言切换不丢失标题中的 beta 字样：前置为 beta 模式看板已在浏览器打开且标签页标题已带 beta 字样；操作为点击顶栏语言按钮把界面切换到英文、等待切换完成后再切回中文，分别读取切换完成后的标签页标题；预期为英文界面标题呈「Agent Team Board beta」形态、切回中文恢复「智能体团队看板 beta」，前后标题都保留 beta 字样。

#### 正常流程

##### SC-03 beta 看板语言切换后标题保留 beta 字样

对应规格：SC-03。验证语言切换这条既有标题覆写路径不再把 beta 字样洗掉：切英文后标题为英文基础标题 + beta 字样，切回中文恢复。

- 前置数据：内存卷中的 agent-team-board 项目 `/mock/beta-board` 与独立注册表；显式空闲端口启动的 beta 看板。
- 入口操作：浏览器打开看板首页等待渲染完成，点击顶栏语言按钮 `#btnLang`（等按钮文本变为「中」确认英文态），再点击切回中文（等按钮文本变回「EN」）。
- 预期：
  1. 切换前中文标题为「智能体团队看板 beta」（基线）。
  2. 英文界面标题为「Agent Team Board beta」。
  3. 切回中文后标题恢复「智能体团队看板 beta」。
- 观测位置：浏览器 `page.title()`；语言按钮文本（切换完成信号）。
- 不应发生的变化：界面翻译、按钮态等既有语言切换行为不变。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs",
  "method": "testBetaTitleKeepsBetaAfterLanguageSwitch"
}
```

### SC-04 健康结论读取失败时标题回退、恢复后还原

完整规格文字（与 README 规格清单逐字一致）：健康结论读取失败时标题回退、恢复后还原：前置为 beta 模式看板已在浏览器打开且标签页标题已带 beta 字样，项目注册表播种两个 agent-team-board 项目使「管理项目」面板可执行项目切换；操作为打开「管理项目」面板，把健康接口 /api/health 回包替换为 500 后点击另一项目的「切换」按钮触发健康重拉，再移除故障切回原项目再次触发健康重拉；预期为健康读取失败后标签页标题回退为「智能体团队看板」、不含 beta 字样（与徽标移除同口径），故障移除、健康读取恢复后标题还原为「智能体团队看板 beta」。

#### 异常流程

##### SC-04 健康读取失败标题回退、恢复后还原

对应规格：SC-04。验证模式未知不误标：健康读取失败后标题回退为无 beta 形态（与徽标移除同口径），故障恢复后随真实界面入口（再次项目切换）触发健康重拉并还原。第 1 轮分析登记时红灯由前置基线断言（预期 1，SC-01 行为未实现）产生；开发实现后本例按交回意见修订了等待方式与面板步骤（不改断言值与断言意图，修订依据见统计部分「本轮用例修订影响表」），修订后实测转绿——属交回条目「实现已在、修订用例」的预期情形。

- 前置数据：内存卷中两个 agent-team-board 项目 `/mock/beta-board`、`/mock/beta-board-2` 与含两者的独立注册表（beta 看板仅收 agent-team-board 项目，两个同类项目使面板可切换）；显式空闲端口启动的 beta 看板。
- 入口操作：浏览器打开首页等待渲染完成 → 打开「管理项目」面板（`#btnProjManage`）→ 经 `liteServer.t_inject` 把 `/api/health` 回包替换为 500 → 点击 `/mock/beta-board-2` 的「切换」按钮触发健康重拉 → 移除故障 → 面板在切换后保持打开（既有行为：项目切换不收起面板），在同一面板内直接点击 `/mock/beta-board` 的「切换」按钮再次触发健康重拉。
- 预期：
  1. 失败前标题为「智能体团队看板 beta」（基线）。
  2. 切换触发的健康读取以 500 失败落账（lite-server 回包账本观测到 `/api/health` 的 500 回包）。
  3. 失败后标题回退为「智能体团队看板」，不含 beta 字样（以轮询等待回退完成——健康结论落账与标题绘制之间有异步间隙，实测约 29ms，不做落账后立即读的时序假设）。
  4. 故障移除后的健康读取成功落账（200 回包数较基线增加）。
  5. 恢复后标题还原为「智能体团队看板 beta」（同为轮询等待还原完成）。
- 观测位置：浏览器 `page.title()`；`liteServer.t_requests()` 回包账本（`/api/health` 的状态码）。
- 不应发生的变化：故障注入只影响 `/api/health`，其余接口与页面功能正常；注入随用例收尾移除，不泄漏到其他用例。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs",
  "method": "testBetaTitleDropsBetaWhenHealthUnavailable"
}
```
