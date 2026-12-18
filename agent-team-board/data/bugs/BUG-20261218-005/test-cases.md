# 测试用例 — BUG-20261218-005 合回后依赖安装会把本地调试模式的库换回 npm 版本，安装后应按设置自动恢复

## 用例统计

- 总数：3 条（本轮分析新登记的红灯用例，2026-12-18 实跑 3 例全部红灯；红灯都落在待实现行为上——装配断言与基线断言全部通过后，失败在「链接未恢复 / 静默通过」的断言，是开发修复的直接输入，不是环境或装配错误）。
- 预期行为与用例对应：
  - EXPECT-01 安装前记录调试库清单，安装完成后自动恢复 —— SC-01（同步执行面）、SC-03（异步执行面），2 条（`scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs` / `testSyncMergebackRestoresDebugLinks`、`testAsyncMergebackRestoresDebugLinks`）。
  - EXPECT-02 恢复完成后再继续合回后复验 —— 由 SC-01 预期 4 与 SC-03 预期 4 关联覆盖（恢复命令先于项目根 node --test 复验调用的账本顺序断言），不重复登记用例。
  - EXPECT-03 自动恢复失败时明确点名，不静默放过 —— SC-02，1 条（同文件 / `testSyncMergebackRestoreFailureNamed`）。
  - EXPECT-04 未改依赖清单和锁文件时不安装，行为保持现状 —— 豁免专用用例：这是现状保护的护栏口径（installRequired 既有判定不变，本单不新增行为）；且 SC-01 / SC-02 的基线断言「依赖安装恰好一条无参数 npm install」从正面固定了「清单有变化才安装」的对照面——清单未变化的世界（如 mergeback-env-atbdir 既有用例）本就不触发安装。护栏用例不登记、不写进条目用例。
- 用例影响及变更说明：
  - 新增：`scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs` 1 个测试文件 3 条用例，覆盖同步（CLI `loop mergeback` → spawnSync）与异步（看板「确认并继续」→ 后台 spawn）两条执行面。被测修改点：scripts/lib/worktree.mjs 两处合回后复验依赖安装调用点（同步第 1229 行 / 异步第 1119 行附近，两体同步维护）——安装前取调试库清单、安装成功后经 i_applyDepDebug 恢复、恢复失败按失败留痕。
  - 既有用例反查（按被改入口反查全部调用痕迹）：全仓触发合回后复验依赖安装路径的用例族为 mergeback-* / deps-consistency-* / dev-loop-fulltest-* / swift-* / ts-closeout（`grep mergeback\|i_mergeBack scripts/tests/bin/tasks/`）与 dep-debug-*（`grep depDebug`）。逐类核对：dep-debug 系用例只走设置页 / `atb deps` 入口，不合回，不经过安装调用点；mergeback 系用例的工作区世界均未配置依赖调试链接（`grep depDebug` 无命中），修复落地后「安装前清单为空 → 不做任何恢复动作」，与现状逐字节同行为。结论：无既有用例受本单修复影响，无需修订；修复合回后按全量测试回归确认。
  - 观测口径：链接态从内存卷独立观测（`fs.lstatSync(...).isSymbolicLink()` 且链接目标内 package.json 经 statSync 穿链接核验在位——不是只看命令退出码；litenvi 内存卷的 existsSync 不解析中间符号链接，观测半边经 statSync 实现，详见「分析轮修订记录」）；恢复命令与执行顺序从 litenvi 工具调用账本独立观测（npm / node 命令钩子按调用形态分流并记账）；不读生产源码、不替换业务函数。npm 在命令边界按真实 npm 行为落效果（每条 install 都按清单重整 node_modules：只有本条 --no-save 参数里的库是链接，其余一律 npm 版本——2026-12-17 临时目录实测口径，同 BUG-20261217-022 用例装配）；mock agent 安装 atb 用的 `npm install -g` 等其余形态回落内置命令集。
- 执行命令与当前红/绿状态（分析轮红灯证据，2026-12-18 实跑）：
  - `node --test scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs` → 3 例全部失败（红灯），失败断言见各用例「红灯与当前状态记录」。
  - lint：`npx eslint scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs --max-warnings 0` → 0 错 0 警。
  - 实现修复后逐条跑绿的验收命令同上。

## 场景登记

- SCEN-01 CLI 串行合回（同步执行面）改了依赖清单，两个调试库在安装后应自动恢复为本地链接、恢复先于复验（对应：EXPECT-01 SC-01；EXPECT-02 SC-01）。
- SCEN-02 看板「确认并继续」后台异步合回（异步执行面）同样恢复（对应：EXPECT-01 SC-03；EXPECT-02 SC-03）。
- SCEN-03 开发目录缺失（残链）导致自动恢复失败：清理待处理留痕、原因点名库、复验不继续（对应：EXPECT-03 SC-02）。
- SCEN-04 合回未改依赖清单和锁文件时不安装、不恢复，行为保持现状——护栏口径，由 SC-01 / SC-02 基线断言（「恰好一条安装」）与既有 mergeback 用例（无调试链接世界）共同守护，不单设用例（对应：EXPECT-04，豁免专用用例见用例统计）。

## 具体用例

### EXPECT-01 安装前记录调试库清单，安装完成后自动恢复

#### 正常流程

##### SC-01 合回后依赖安装自动恢复调试链接且恢复先于复验

- 对应预期行为：EXPECT-01（SCEN-01），关联 EXPECT-02。
- 前置数据：内存 Git 世界独立项目（dev 基线 + 1 条已计划条目）；项目根 package.json 声明 demo-lib-a / demo-lib-b 且带 lint 脚本；两库均为本地调试链接（node_modules 符号链接 → 父目录开发目录，任务设置 depDebug.parentDir 已配置）；工作区里登记一条 code-ref-js 样例用例并 bump 清单版本号（触发 f_dependenciesChanged → installRequired）。
- 真实入口操作：mock agent 真实执行 `loop next` → `claim` → 写实现与登记用例 → `report` → `run receipt` → `loop mergeback`（同步执行面：合回后复验经 i_closeoutCommand → spawnSync 在项目根执行依赖安装）。
- 明确预期：
  1. 基线：合回真实完成（merged 1、dev 前进），依赖安装恰好一条无参数 `npm install` 在项目根执行。
  2. **红灯断言**：安装完成后 demo-lib-a / demo-lib-b 自动恢复为本地链接（符号链接且链接目标内 package.json 可读）。
  3. **红灯断言**：恢复走统一应用通道——恰好一条 `npm install --no-save` 同时带两个开发目录（单条命令，不逐库互相冲掉，BUG-20261217-022 口径）。
  4. **红灯断言**：恢复先于复验——恢复命令在工具账本中先于项目根的 `node --test` 复验调用。
  5. 用户可见状态：`atb deps list --json` 显示两库 debug 均为 true。
- 独立观测：内存卷链接态（lstat + 目标可读）；npm / node 工具调用账本（argv / cwd / 顺序）。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs",
  "method": "testSyncMergebackRestoresDebugLinks"
}
```

- 红灯与当前状态记录：2026-12-18 实跑（命令见用例统计）红灯，失败断言原文：「合回后依赖安装应自动恢复 demo-lib-a 的本地调试链接（node_modules/demo-lib-a 应是指向开发目录且可解析的符号链接），实际不是链接」——基线断言（合回完成、恰好一条安装）已通过，红灯落在预期 2，即当前实现安装后无恢复行为。

##### SC-03 确认并继续异步合回后依赖安装自动恢复调试链接

- 对应预期行为：EXPECT-01（SCEN-02），关联 EXPECT-02。
- 前置数据：内存 Git 世界 serve 项目（dev 基线 + 1 条已计划条目，清单声明 demo-lib 且为本地调试链接、任务设置已配置父目录）；首轮 lint 装配失败让上报收口真实挂起「待人工确认提交」；工作区登记样例用例并 bump 清单版本号。
- 真实入口操作：真实 `atb serve` 起服务 + mock agent 真实认领 / 改清单 / 上报；人工经确认接口 `POST /api/confirms/<id>/continue` 放行并重试合回（服务端后台异步执行 i_mergeBackAsync → f_verifyMergedWorktreeAsync）。
- 明确预期：
  1. 基线：确认任务落 done、工作区记录清理、dev 前进，依赖安装在项目根执行。
  2. **红灯断言**：demo-lib 恢复为本地链接。
  3. **红灯断言**：恢复经统一应用通道恰好一条 `npm install --no-save`。
  4. **红灯断言**：恢复先于项目根的 `node --test` 复验调用。
- 独立观测：同 SC-01（内存卷链接态 + 工具调用账本），另经 HTTP 确认任务状态轮询。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs",
  "method": "testAsyncMergebackRestoresDebugLinks"
}
```

- 红灯与当前状态记录：2026-12-18 实跑红灯，失败断言原文：「异步执行面同样应在依赖安装后自动恢复 demo-lib 的本地调试链接，实际不是链接」——基线断言（任务 done、工作区清理、dev 前进、安装执行）已通过，红灯落在预期 2。异步孪生（f_verifyMergedWorktreeAsync）与同步体需同步维护，本例防止只修同步面。

#### 异常流程

豁免专用用例：EXPECT-01 的正常恢复失败路径在 EXPECT-03（SC-02）单独登记，此处不重复。

### EXPECT-03 自动恢复失败时明确点名，不静默放过

#### 异常流程

##### SC-02 恢复失败时清理待处理点名库且复验不继续

- 对应预期行为：EXPECT-03（SCEN-03）。
- 前置数据：同 SC-01 世界但只声明 demo-lib-a，且其开发目录已删除——node_modules 链接为残链（lstat 仍识别为链接，安装前清单仍取得到；统一通道识别不到开发目录，恢复必然失败并点名）。
- 真实入口操作：mock agent 真实执行 `loop next` → `claim` → 写登记用例并 bump 清单 → `report` → `run receipt` → `loop mergeback`。
- 明确预期：
  1. 基线：依赖安装已执行（恰好一条无参数 npm install；残链被安装换回 npm 版本目录）。
  2. **红灯断言**：恢复失败不静默——工作区清理记录保留（状态 cleanup-pending），不静默清理成功。
  3. **红灯断言**：失败原因点名 demo-lib-a。
  4. **红灯断言**：复验不继续——项目根没有 node --test 复验调用（不跑在 npm 版本的 node_modules 上）。
- 独立观测：工作区记录文件（runtime/workspaces/<ID>.json）的 state / reason；工具调用账本。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs",
  "method": "testSyncMergebackRestoreFailureNamed"
}
```

- 红灯与当前状态记录：2026-12-18 实跑红灯，失败断言原文：「自动恢复失败时应按失败留痕（清理记录保留），实际记录已被删除、合回静默通过」——基线断言（恰好一条安装、链接已换回）已通过；当前实现无任何恢复动作与失败留痕，合回复验静默跑在 npm 版本上并正常清理，正是本单要修的静默形态。

### EXPECT-02 恢复完成后再继续合回后复验

#### 正常流程

豁免专用用例：EXPECT-02 由 SC-01 预期 4 与 SC-03 预期 4 关联覆盖（「恢复命令先于项目根 node --test 复验调用」的账本顺序断言），主分组登记在 EXPECT-01，统计只计一次，不重复登记。

#### 异常流程

豁免专用用例：恢复失败时不继续复验的行为归 EXPECT-03（SC-02 预期 4「项目根没有 node --test 复验调用」）覆盖。

## 开发轮补充记录（2026-12-18，交回分析前的实测现场）

- 修复实现后实跑 3 条登记用例：SC-02 全绿；SC-01 / SC-03 仍红灯，但红灯只剩「预期 2 链接断言」的 existsSync 半边——`f_isDebugLinked` 要求 `fs.existsSync(node_modules/<库名>/package.json)`，而 litenvi-node 内存卷的目录解析不跟随中间符号链接（实测探针：链接 lstat 为符号链接、`statSync(链接).isDirectory()` 为 true、`readFileSync(链接/package.json)` 可读到内容，唯独 `existsSync(链接/…)` 恒为 false），该断言半边在卷内不可满足，与修复无关。
- 其余断言全部实测通过（临时副本把 existsSync 半边换成同义的 `statSync(链接).isDirectory()`「链接可解析到目录」后，3 例全绿）：恰好一条无参数安装、恰好一条 `npm install --no-save` 同时带两个开发目录、恢复先于 node --test 复验、SC-02 的清理留痕与点名、deps list 调试为开。
- 既有参照：BUG-20261217-027 的 dep-debug-disk-truth 用例观测链接态只用 `lstatSync(...).isSymbolicLink()`（卷内 existsSync 不解析中间链接，故该族用例都不用 existsSync 穿链接）。建议分析轮修订 SC-01 / SC-03 的 `f_isDebugLinked`：`existsSync(链接/package.json)` 改为 `statSync(链接).isDirectory()`（或与 027 同口径仅 lstat），断言意图（链接指向可读的开发目录）不变。

## 分析轮修订记录（2026-12-18，return-analysis 交回后的观测口径修订）

- 修订范围：仅观测辅助函数 `f_isDebugLinked`（测试文件内私有 helper；SC-01 / SC-03 预期 2 与 SC-02 基线断言共用）。三条用例的场景、输入、预期条目与断言结构不变，code-ref-js 引用块（path / method）逐字不变。
- 修订原因（环境观测限制，不是业务取舍）：litenvi-node 内存卷的目录解析不跟随中间符号链接。2026-12-18 在停放工作区实测探针（与用例同口径装配：真实盘临时根 + 内存卷 + 符号链接夹具）——`existsSync(<链接>)` 为 true、`existsSync(<链接>/package.json)` 恒为 false，而 `lstatSync(<链接>).isSymbolicLink()`、`statSync(<链接>).isDirectory()`、`statSync(<链接>/package.json).isFile()`、`readFileSync(<链接>/package.json)` 均正常。原断言半边在卷内不可满足，与修复行为无关（开发轮临时副本已证 3 例全绿，见上节）。
- 修订前后差异：解析半边 `fs.existsSync(<链接>/package.json)` → `fs.statSync(<链接>/package.json).isFile()`，仍套在同一 try 与 `lstatSync(...).isSymbolicLink()` 半边之内，抛错路径同由 catch 兜为 false。判定谓词逐字同义：都要求「是符号链接，且链接可解析到含 package.json 的目录」。
- 强度不降依据：
  1. 与原半边同谓词（穿链接解析 + package.json 在位），且比开发轮临时副本采用的 `statSync(<链接>).isDirectory()` 多保留「package.json 在位」一层，未放宽；
  2. 残链对照实测：删除链接目标后 `statSync` 抛 ENOENT → 判 false，不会把残链误判为已恢复。单用 lstat 的 027 口径在本单语境反而是弱判定（残链 lstat 也是符号链接，会误判 true），故不采用——027 的用例目的只是「磁盘当前是否为链接形态」，不需要解析层，两边口径各自成立、互不冲突；
  3. 「链接指向本地开发目录且恢复先于复验」仍由断言链整体保证：SC-01 / SC-03 预期 3 断言恢复命令 argv 同时带上开发目录、预期 4 断言恢复先于项目根 node --test 复验、SC-01 预期 5 断言 `atb deps list` 调试为开（产品磁盘真相，lstat 现算）。
- 修订后当前状态（停放工作区实测，2026-12-18，修复在停放现场在场）：`node --test scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs` → 3/3 全绿；`npx eslint scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs --max-warnings 0` → 0 错 0 警。上文各用例的「红灯与当前状态记录」保留的是分析轮登记时的红灯原文（登记红灯证据），本节为修订后状态，两者分属前后两轮、不互相覆盖。
