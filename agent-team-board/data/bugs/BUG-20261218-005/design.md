# 设计 — BUG-20261218-005 合回后依赖安装会把本地调试模式的库换回 npm 版本，安装后应按设置自动恢复

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261216-004（设置模块支持配置依赖库本地调试模式，把「node_modules/<库名> 为指向开发目录的链接」变成受支持、依赖一致性预检豁免的常规开发状态，豁免口径见 BUG-20261215-004）。
- 组合说明：合回后复验的依赖安装步骤本身由 REQ-20261127-002 更早引入（提交 622e9c841，installRequired + 无参数 npm install），引入时项目还没有「本地调试链接」这种 node_modules 形态；REQ-20261216-004 让链接态成为日常状态后，两者组合在「合回改动依赖清单」场景暴露本 Bug。（REQ-20261127-002 / REQ-20261216-004 / BUG-20261215-004 编号均经 `atb list` 核验真实存在。）

## 根因分析

调用链（同步与异步两条执行面同构）：

1. `i_mergeBack` / `i_mergeBackAsync`（scripts/lib/worktree.mjs）在快进合回后，用 `f_dependenciesChanged`（第 1027 行）对比合回前后的 package.json / package-lock.json / npm-shrinkwrap.json，有任一变化就置 `verification.installRequired = true`（同步第 2065 行、异步第 1818 行）。
2. 合回随即进入清理续做：`f_retryWorktreeCleanup`（Sync）/ `f_retryWorktreeCleanupAsync` → `f_verifyMergedWorktree`（第 1183 行，同步）/ `f_verifyMergedWorktreeAsync`（第 1073 行，异步孪生）。
3. 复验第一步执行依赖安装：`i_closeoutCommand(logDir, '依赖安装', checkout, …, 'npm', ['install'])`——同步第 1229 行、异步第 1119 行，**无参数裸 install**，cwd 是目标分支检出目录（开发者的项目根，node_modules 与调试链接都在这里）。
4. 安装成功后接着跑合回后复验的登记用例（与「在当前 dev 上重新复验」时的 lint）。

根因（三条事实叠加）：

1. **裸安装按清单重整 node_modules**：npm 每执行一条 install 都按清单与锁文件重排 node_modules，不在本条命令参数里的库一律换回 npm 版本（机制结论与 BUG-20261217-022 一致）。开发者的本地调试链接（`npm install --no-save <开发目录>` 装入）不在参数里，全部被抹掉。
2. **安装前后没有任何地方读取依赖本地调试状态**：worktree.mjs 全文件不引用 dep-debug.mjs，安装前不记录、安装后不恢复；期望中的恢复通道（`i_applyDepDebug`，统一应用 + 回读校验）在合回链路上从未被调用。
3. **安装后磁盘真相已不可还原**：`i_depDebugView` 的 Node 栈 debug 按磁盘链接形态现算（BUG-20261217-027），安装后链接已不存在，此时再读只能得到「全部关闭」，安装前的调试清单无处可取——所以修复必须在安装**之前**取清单。

为什么全程静默：合回前 `i_depsConsistencyOf` 对链接包豁免（BUG-20261215-004），不把链接当漂移；安装后实装版本与锁文件一致，一致性也不报错；依赖安装步骤本身退出码 0——没有任何环节点名发生了什么。

上下文使用点反查（四道检查之步骤四，全仓裸 npm install / npm ci 共三处）：

- scripts/lib/worktree.mjs 第 1229 / 1119 行：合回后复验依赖安装（同步 + 异步孪生）——本单范围。
- scripts/lib/build-publish.mjs 第 469 行（`f_devTestStep`，发布流程 dev 全量测试前在项目根跑 `npm ci` / `npm install`，有锁文件时 `npm ci` 会整目录删除 node_modules）——同一根因的相邻使用点，但流程、触发条件与修复口径不同，本单不扩围，见「风险与边界」，待人工决定是否单独登记。
- scripts/lib/build-main-test.mjs 第 152 行：发布 main 全量测试在隔离目录安装，不碰开发者的 node_modules，无此问题。

## 方案

**开源选型（REQ-20260909-015）**：不引入新的开源库——本仓 scripts/lib/dep-debug.mjs 已有现成的统一应用通道（`i_applyDepDebug`：识别、单条机制命令、回读校验、点名报错齐全），修复只做接线，无自研算法、无 vendor 需要，不创建 licenses.md。

修复要点（两处安装调用点同一口径，两体同步维护）：

1. 安装**之前**：`i_depDebugView(checkout, dataDir)` 取 Node 栈 `debug === true` 的库清单（磁盘形态为准，只取这一刻，不缓存）。清单为空时行为与现状完全一致。
2. `npm install` 成功且清单非空时：`i_applyDepDebug(checkout, dataDir, { 每个库: true })`——内部对 Node 栈走单条 `npm install --no-save <开发目录…>`（全部开发目录同一条命令，避免互相冲掉），执行后回读校验，失败抛点名的 i_AtbError。dataDir 用合回复验已持有的看板数据目录，父目录配置从任务设置读，与设置页同一存储。
3. 恢复成功后才继续合回后复验（登记用例与适用的 lint）；恢复失败时与「依赖安装失败」同口径：`failure = '已合回，调试模式恢复失败：<点名原因>'`，跳过复验与代码检视，清理待处理留痕可重试。
4. 安装本身失败时保持现状失败路径，不做恢复；未改依赖清单与锁文件时不安装、不恢复（installRequired 判定不动）。

数据形状注意：capture 必须在安装前（安装后磁盘已变）；checkout 为空（目标分支未检出）时复验本来就不执行，无需处理。

## 风险与边界

- 恢复动作经 `i_applyDepDebug` 会落盘任务设置（记录最近动作意图，仅供查证、不驱动显示与应用——BUG-20261217-027 口径），属预期副作用，不算状态直写。
- 恢复失败点名的文案与状态承载沿用合回失败既有通道（工作区记录 reason + 看板/CLI 展示），不改界面。
- 重试口径：恢复成功后重试复验时安装步骤因 install.exitCode === 0 跳过，恢复不重复执行；恢复失败后重试（含「在当前 dev 上重新复验」）以当下磁盘态为准——开发者若未按提示手动恢复，安装前清单为空、不再触发恢复，复验会跑在 npm 版本上；提示文案已给手动命令，人工恢复后重试即回到调试口径。此边界接受现状语义，不为本单新增跨重试记忆。
- **相邻使用点待人工决定（不扩围）**：build-publish.mjs `f_devTestStep` 在项目根跑 `npm ci` / `npm install`（发布流程 dev 全量测试步），同样会把本地调试链接换回 npm 版本且无提示。三选一：单独登记一条 Bug 修复 / 本单顺带修 / 写明不修原因——因超出现象登记的影响面（合回后复验两处调用点），分析轮不擅自扩围，交人工决定。（开发轮备注：已另立 BUG-20261218-016，不在本单范围。）
- 并发与竞态：恢复命令与复验都在收口互斥锁内顺序执行，与现有安装步骤同一并发边界；恢复期间 dev 前进的作废判定沿用 `f_unchanged` 现有口径，不新增窗口。

## 实施记录（开发轮，2026-12-18）

按分析方案落地，改动只动 scripts/lib/worktree.mjs（同步与异步孪生两处同一补丁，逐字一致）：

1. 新增私有 `f_debugDepNamesBeforeInstall(checkout, dataDir)`：经 `i_depDebugView` 取 Node 栈 `debug === true` 的库名清单，**只在依赖安装之前调用**（安装后磁盘不可还原）；只取 Node 栈——npm install 不影响 SwiftPM 的 `swift package edit` 调试。
2. 两处安装调用点：安装前取清单 → 无参数 `npm install` 照旧 → 安装成功且清单非空时 `i_applyDepDebug(checkout, dataDir, { 每库: true })`（统一通道单条 `npm install --no-save` 带全部开发目录 + 回读校验 + 落盘任务设置）；清单为空或安装失败时行为与现状完全一致。
3. 恢复失败捕获 `i_AtbError`，按依赖安装失败同口径置 `failure = '已合回，调试模式恢复失败：<点名原因>'`——跳过复验与检视，`f_retryWorktreeCleanup`（Async）把记录留成 cleanup-pending、reason 点名库（文案由统一通道自带，含手动恢复指引）。恢复成功后重试因 `install.exitCode === 0` 整块跳过，不重复恢复（与分析「重试口径」一致）。

验证（内存 Git 世界实测，工具调用账本与链接态独立观测）：

- SC-01 同步面：恰好 1 条无参数安装 → 恰好 1 条 `npm install --no-save <a 的开发目录> <b 的开发目录>`（cwd 项目根）→ 恢复先于 node --test 复验 → 合回后链接在位、deps list 调试为开。
- SC-02 残链面：统一通道点名 demo-lib-a（开发目录缺失）→ 复验跳过（项目根无 node --test）→ 记录停留 cleanup-pending、reason 含库名。
- SC-03 异步面：与同步面同一行为（看板「确认并继续」后台复验路径）。
- SC-02 全绿；SC-01 / SC-03 仅剩观测函数 `f_isDebugLinked` 的 `existsSync(链接内 package.json)` 半边红灯——litenvi-node 内存卷不解析中间符号链接（实测 existsSync 恒 false、readFileSync/statSync 正常），该半边与修复无关、卷内不可满足，已按流程 `return-analysis` 交回分析修订观测口径（详见 test-cases.md「开发轮补充记录」）。把该半边换成同义 `statSync(链接).isDirectory()` 的临时副本实测 3 例全绿，可证修复行为本身完整正确。

## 分析轮记录（2026-12-18，return-analysis 交回后的观测口径修订）

- **交回原因核实结论（属实）**：在停放工作区按用例同口径装配探针实测——内存卷 `existsSync(<链接>)` 为 true、`existsSync(<链接>/package.json)`（穿中间符号链接）恒为 false；同卷 `lstatSync(<链接>).isSymbolicLink()`、`statSync(<链接>/package.json).isFile()`、`readFileSync(<链接>/package.json)` 均正常，残链（目标已删）statSync 抛 ENOENT。登记用例红灯确实只剩这个环境不可满足的观测半边，修复行为本身经工具账本与临时副本验证完整正确。
- **产品代码不受影响（无需另立单）**：全仓对「是否调试链接」的判定只有一处——dep-debug.mjs `f_isLinkedPackage` 用 `lstatSync(...).isSymbolicLink()`（磁盘形态为准，BUG-20261217-027 口径），不依赖 existsSync 穿链接；统一通道恢复后的回读校验同样走 lstat 形态判定。dep-debug.mjs 其余 existsSync（开发目录识别 f_findDevDir、栈探测）与 worktree.mjs 全部 existsSync 都作用在真实路径上，不经 node_modules 链接，内存卷与生产语义一致。existsSync 的卷内限制只影响测试观测辅助函数。
- **用例修订（只动观测辅助函数，不动修复实现）**：`f_isDebugLinked` 的解析半边 `existsSync(<链接>/package.json)` → `statSync(<链接>/package.json).isFile()`——判定谓词逐字同义（是符号链接、链接可解析到含 package.json 的目录），残链正确判 false，未放宽；未采用单 lstat 口径（残链会误判 true，本单语境下是弱判定）与 `statSync(<链接>).isDirectory()`（少一层「package.json 在位」，同样正确但更松）。逐项差异与证据见 test-cases.md「分析轮修订记录」。
- **修订后状态**：停放工作区实跑关联用例 3/3 全绿，lint 0 错 0 警。
- **开发复工要点（修复实现无需再动）**：停放现场（书签 `atb/parked/BUG-20261218-005`，工作分支 `atb/BUG-20261218-005` 顶端 c15ec557a）中的修复实现保持原样，不要重做、不要调整 scripts/lib/worktree.mjs 的补丁；复工只需：① 重新认领本单；② 把工作分支同步到当时的 dev 主干（如与其他停放单冲突按合回冲突流程处理）；③ 跑 lint 与本单关联用例——`npx eslint scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs --max-warnings 0` 与 `node --test scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs`（应为 3/3 绿）；④ 按正常流程上报（report → receipt），由系统自动收口提交。若同步主干后用例因其他条目的改动转红，属新问题，按流程另行登记处理，不在本单擅改。
