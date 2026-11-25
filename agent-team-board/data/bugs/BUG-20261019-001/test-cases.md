# 测试用例 — BUG-20261019-001 插件安装缓存混入源仓库开发看板 data 与 runtime 数据

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本单为 Bug 分析轮产物：用例按预期行为（EXPECT）分组，黑盒驱动真实 `atb` CLI（`scripts/atb.mjs`，package.json bin 声明入口），环境边界（文件卷、子进程）经 litenvi 门面控制。

## 用例统计

> **2026-11-24 讨论后的定性（修复方向未定，先记录供人工核对）**：这 3 个用例断言的都是仓库里已经正确的行为（`atb pack` 的排除、`atb init` 的落点），属于回归护栏，不是缺陷的复现，所以全绿。缺陷出在仓库外的安装链路，现有命令下写不出能「先红后绿」的用例。按 2026-11-24 确认的口径（护栏用例不放进看板、登记的用例必须全部为红灯，见 REQ-20261124-002），这 3 个用例不登记进看板，**本单目前没有红灯用例**。只有把「pack 能刷新自己的产物」纳入本单，才会出现红灯用例，形态见 design.md「如果纳入 pack 刷新，红灯用例长什么样」。方向定下来之前，下文用例说明与测试文件都保持原样。

- 总数：3（SC-PK-01 ~ SC-PK-03），全部为真实行为用例（CLI 黑盒：模拟 Agent 执行完整 `atb` 命令 + lite 内存文件卷 + 虚拟 node 子进程），无占位用例。
- 分组与文件：

| 分组（预期行为） | 用例 | 结果预期（当前 / 修复后） |
| --- | --- | --- |
| EXPECT-01 干净安装的插件缓存不携带开发看板数据 | SC-PK-01 | 当前绿（`atb pack` 排除已生效；本单真实缺口在环境装配——市场源指向开发仓库，属修复落地时的人工操作/工具化，不在仓库代码面）/ 保持绿 |
| EXPECT-02 排除规则与实际分发方式匹配，不依赖 .gitignore | SC-PK-02 | 当前绿（回归护栏：排除若退化为「只写忽略文件」将变红）/ 保持绿 |
| EXPECT-03 开发仓库与被管理项目的数据不受影响 | SC-PK-03 | 当前绿（隔离护栏）/ 保持绿 |

- 说明：本 Bug 的仓库侧可执行面（分发排除、数据落点隔离）现状已满足预期，三例作为验收行为的回归护栏；真正的缺口（个人市场把源仓库符号链接当目录型安装源、宿主整目录复制带入 data 与 runtime）是环境与分发链路问题，由修复落地时按 design.md 候选方向收口，无法在本仓库测试内制造宿主真实安装。仓库侧若后续引入新载体（如分发目录刷新、缓存清理工具），须为其「排除 / 不误删 / 独有数据核验」行为补充用例。
- EXPECT-04（既有缓存清理先核验独有数据）：本轮无可执行载体（是否工具化待人工拍板，见 README 预期行为与 design.md），未覆盖，不计入用例数。
- 测试文件：`scripts/tests/bin/commands/plugin-pack-bug-20261019-001.test.mjs`（新增，全部 3 例）。
- 入口分区：`bin/`（经 `tests/lib/mock-agent.mjs` 的 `run()` 以 `node scripts/atb.mjs … --dir` 调起 package.json `bin` 声明的 `atb` 入口；`scripts/atb.mjs` 即声明文件）。
- helper 链：本文件 → `tests/lib/mock-agent.mjs`（`i_createMockAgent` → `liteChildProcess.spawn('node', [scripts/atb.mjs, …])`，模块加载时 `t_installNodeCommands()` 登记虚拟 node 命令集）+ `litenvi-node` 的 `lite-fs` / `lite-child_process` / `lite-process` / `lite-cmd-node`。
- 环境边界控制：`liteFs.t_mock({ exclude: ['/atb-test-system-exclusion'] })` 建内存卷（插件根整树在卷内播种，真实磁盘零写入）；`liteChildProcess.t_mock()` 虚拟子进程；「宿主整目录安装」用测试内 `f_copyTreeLikeHostInstaller`（readdir + copyFile 递归，含点文件、不读忽略文件）模拟宿主对目录型市场源的复制语义——该 helper 是宿主行为的环境建模，不做断言、不替身业务。
- 执行命令（litenvi 开启，仅本单涉及用例 + lint 静态扫描）：
  - `node --test scripts/tests/bin/commands/plugin-pack-bug-20261019-001.test.mjs`
  - `npm run lint`
- 实际执行结果（2026-11-24，分析轮，修复未实施）：
  - SC-PK-01 / SC-PK-02 / SC-PK-03 **绿**（3 pass / 0 fail，见上表说明——作为验收行为回归护栏，非装配问题）；
  - `npm run lint`（全仓 `eslint . --max-warnings 0`）→ 本单触碰文件零诊断。
- 既有用例影响（已逐项核查，均无需修订）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| （无受影响用例） | 核查范围：`scripts/tests/bin/commands/plugin-pack.test.mjs`、`plugin-pack-req-20261104-001.test.mjs`、`plugin-pack-req-20261116-001` 相关 `cli-bin-req-20261116-001.test.mjs` | 本单未改变 `atb pack` 既有排除口径与 `atb init` 数据落点行为，规格无既有用例受影响 | 无 | 保留原样，不修订 | `node --test scripts/tests/bin/commands/plugin-pack-bug-20261019-001.test.mjs`（本单新增用例；既有文件未触碰） |

- 备注（非本单产物，不处理）：`plugin-pack.test.mjs` 第 2 例「Agent 打包插件并验证分发内容」当前红（断言「分发包不能包含 scripts/tests」失败）——属 REQ-20261104-001（状态 submitted，开发未实施）的有效红灯，与本单无关，本单未改动该文件。

## 具体用例

### EXPECT-01 干净安装的插件缓存不携带开发看板数据

#### 正常流程

##### SC-PK-01 含开发看板数据的源目录打包后模拟宿主整目录安装，缓存无 data/runtime

- 对应预期行为：EXPECT-01（对应原验收「修复后，在包含开发看板数据的源目录场景下进行干净安装，插件缓存不携带这份开发 data/ 与 runtime/」）。
- 前置数据：内存插件树 = 运行所需内容（`.zcode-plugin/plugin.json`、`.codex-plugin/plugin.json`、`scripts/atb.mjs`、`scripts/lib/core.mjs`、`skills/agent-team-board/SKILL.md`、`commands/board.md`、`hooks/hooks.json`、`package.json`、`README.md`、`.git/index`）+ 开发看板数据（`agent-team-board/data/bugs/BUG-1/README.md`、`data/requirements/REQ-1/README.md`、`runtime/status/BUG-1.json`、`runtime/.locks/BUG-1.lock`、`runtime/config.json`、`runtime/commits/ledger.json`）。
- 真实入口操作：模拟 Agent 执行 `atb pack /mock/dist-bug-20261019-001`；随后测试以「整目录原样复制（含点文件、不读忽略文件）」把产物复制为宿主式安装缓存 `/mock/host-cache-bug-20261019-001/0.3.15`。
- 明确预期：打包成功（退出码 0）且输出「排除：」清单含 `agent-team-board`；安装缓存中 `agent-team-board` 不存在（两类目录的每个种子文件都不出现，任意文件首段不为 `agent-team-board`）；运行所需内容在缓存可用且 `scripts/atb.mjs` 内容逐字节保真；**源插件根的开发看板数据原样保留**（分发是只读复制，不删源——防「排除」变「删除」）。
- 独立观测：操作前先断言源目录种子存在（基线）；操作后分别枚举缓存目录树与读取源目录文件内容核对。
- 实际文件/方法：`scripts/tests/bin/commands/plugin-pack-bug-20261019-001.test.mjs` / `test_Agent_打包后模拟宿主整目录安装缓存不含开发看板数据`。

### EXPECT-02 排除规则与实际分发方式匹配，不依赖 .gitignore

#### 正常流程

##### SC-PK-02 忽略文件不覆盖 agent-team-board 时打包仍排除

- 对应预期行为：EXPECT-02（对应原验收「排除规则与实际分发方式匹配，不能仅依赖 .gitignore 处理安装内容」）。
- 前置数据：内存插件树同 SC-PK-01 核心内容，另播种 `.gitignore` 与 `.zcodeignore` 内容均为 `node_modules/`（**均不列 `agent-team-board/`**）+ 开发看板数据种子。
- 真实入口操作：模拟 Agent 执行 `atb pack /mock/dist-bug-20261019-001`。
- 明确预期：产物仍不含 `agent-team-board/`（含每个开发数据种子文件）；产物内 `.gitignore` / `.zcodeignore` 内容与源逐字节一致（原样随包、未被读取改写）；源目录 `.gitignore` 保持播种值。
- 判定意义：若「修复」退化为只补忽略文件条目（对宿主整目录复制无效的做法），本例与真实安装场景一起把它证伪——排除必须发生在安装源形成之前。
- 实际文件/方法：同文件 / `test_Agent_打包排除不依赖gitignore忽略文件`。

### EXPECT-03 开发仓库与被管理项目的数据不受影响

#### 正常流程

##### SC-PK-03 安装副本初始化被管理项目，看板数据落在目标项目根

- 对应预期行为：EXPECT-03（对应原验收「正常使用插件管理其他项目时，数据仍写入目标项目，已有项目数据不受影响」）。
- 前置数据：同 SC-PK-01 的插件树 → `atb pack` → 整目录复制为安装缓存；空被管理项目根 `/mock/managed-project-bug-20261019-001`（此前无任何看板数据）。
- 真实入口操作：模拟 Agent（cwd = 被管理项目根）执行 `atb init`。
- 明确预期：被管理项目根出现标准看板结构（`agent-team-board/data/requirements`、`data/bugs`、`runtime/status`、`runtime/.locks`、`runtime/config.json`），`config.json` 计数器从 0 开始；安装缓存与分发目录不因初始化新增 `agent-team-board`（数据不回写安装位置）；源插件根（开发仓库）的开发数据内容不变（`runtime/config.json` 仍为播种值）。
- 独立观测：初始化前断言被管理项目根无看板目录（基线）；初始化后分别枚举目标项目根、安装缓存、分发目录并读取源配置内容核对。
- 实际文件/方法：同文件 / `test_Agent_安装副本初始化被管理项目数据落目标根`。
