# BUG-20261218-005 合回后依赖安装会把本地调试模式的库换回 npm 版本，安装后应按设置自动恢复

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T01:00:50.492Z

## 问题现象

项目打开了部分三方库的本地调试模式（node_modules/<库名> 为指向开发目录的链接）后，只要某次合回改了 package.json 或 package-lock.json，合回后复验的依赖安装步骤就会把这些链接全部换回 npm 版本，且没有任何提示。随后的合回后复验与全量测试实际跑在 npm 版本的库上，与开发者正在联调的本地版本不一致；调试模式被静默关闭。

实测（idiom-defense，2026-12-18，BUG-20261218-001 合回，fix 提交 04267d4 去掉了 mrmime 依赖）：合回前 litenvi-node、atb-eslint-plugin 两个库均为本地调试链接；合回后复验执行 npm install（test-report「合回后复验」一节有记录），之后 atb deps list 显示两个库 debug 均为 false。接着的全量测试 70 例中 24 例失败，原因是 npm 版 litenvi-node 1.2.0 拒绝项目 bin 的 TypeScript shebang，而本地开发树版本不存在该问题。

已核实的代码事实：合回后复验的依赖安装在 scripts/lib/worktree.mjs 有两处调用点（同步版 f_verifyMergedWorktree 与异步孪生 f_verifyMergedWorktreeAsync，两体需同步维护），都执行无参数裸 npm install；该文件没有任何读取依赖本地调试状态或恢复链接的逻辑（不引用 scripts/lib/dep-debug.mjs）。合回前的一致性预检对链接包豁免（BUG-20261215-004），安装后实装版本又与锁文件一致，所以全程没有任何告警——这就是「静默」的来源。

## 复现步骤

1. 准备环境与数据：项目根 package.json 声明至少一个三方库；在任务设置「依赖库本地调试」里配置三方库父目录，并让 node_modules/<库名> 成为指向开发目录的本地链接（经看板设置页、`atb deps debug <库名> --on` 或直接 `npm install --no-save <开发目录>` 均可）。执行 `atb deps list` 确认该库调试为「开」。
2. 从真实入口执行合回：让一条已计划条目的改动包含 package.json 或 package-lock.json 的变更，按正常流程上报、回执、合回（CLI `atb loop mergeback`，或看板「确认并继续」）。依赖清单或锁文件有变化时，合回后复验会先执行依赖安装（无参数 npm install，test-report「合回后复验」一节有记录）。
3. 记录出现问题的位置及结果：合回完成后执行 `atb deps list`——该库调试变为「关」，node_modules/<库名> 不再是链接（已被换成 npm 版本的普通目录），全程没有任何提示。此后的合回后复验与全量测试都跑在 npm 版本的库上，可能与本地联调版本行为不一致（见现象一节的实测：全量 70 例失败 24 例）。

## 预期行为

- **EXPECT-01 安装前记录调试库清单，安装完成后自动恢复**：依赖安装前先读取依赖本地调试状态，记下当时处于调试模式的库清单（Node 栈以 node_modules 磁盘链接形态为准，BUG-20261217-027；必须在安装之前取——安装后磁盘已被换回，事后读取拿不到安装前的清单）。安装成功且清单非空时，自动把这些库恢复回调试模式：走 scripts/lib/dep-debug.mjs 现有的统一应用通道（i_applyDepDebug：Node 栈单条 `npm install --no-save <开发目录…>`，执行后回读校验，失败抛点名的 i_AtbError）。
- **EXPECT-02 恢复完成后再继续合回后复验**：恢复成功后才执行合回后复验的登记用例（与适用的 lint），使复验与随后的全量测试跑在开发者实际的调试口径上；恢复命令先于复验命令执行。
- **EXPECT-03 自动恢复失败时明确点名，不静默放过**：恢复失败（如开发目录缺失、机制命令失败、回读校验不过）时，合回后复验按失败处理留痕——与「依赖安装失败」同口径：清理待处理、原因点名库与原因并给手动恢复指引；失败后不在 npm 版本的 node_modules 上继续复验。
- **EXPECT-04 未改依赖清单和锁文件时不安装，行为保持现状**：合回未涉及 package.json / package-lock.json / npm-shrinkwrap.json 变化时，不执行依赖安装，也不做任何恢复动作（现有 installRequired 判定保持不变）。

### EXPECT-01 安装前记录调试库清单，安装完成后自动恢复

两处安装调用点（同步与异步孪生）同一修复口径：安装前经 i_depDebugView（checkout, dataDir）取 Node 栈 debug 为 true 的库清单；安装成功且清单非空时调 i_applyDepDebug 恢复——单条 `npm install --no-save` 同时带上全部开发目录（逐库多条会互相冲掉，BUG-20261217-022），执行后的回读校验由统一通道内置。恢复经统一通道会落盘任务设置（记录最近一次动作的意图，只供查证、不驱动显示与应用，BUG-20261217-027），属预期副作用。恢复以安装前的清单为准，与任务设置里保存过的开关无关。

### EXPECT-02 恢复完成后再继续合回后复验

恢复命令先于复验命令执行，复验读到的 node_modules 与开发者联调状态一致。若不恢复就复验，验证结论会落在与开发口径不同的依赖版本上（实测因此出现 24 例失败），复验结果不可信。

### EXPECT-03 自动恢复失败时明确点名，不静默放过

恢复失败不静默跳过、也不带病复验：清理记录保留（状态清理待处理），原因点名库与原因（沿用 i_AtbError 的点名文案），并保留手动恢复指引（统一通道的报错文案自带手动命令）。人工按提示恢复后重试复验即可回到调试口径。

### EXPECT-04 未改依赖清单和锁文件时不安装，行为保持现状

installRequired 现有判定（f_dependenciesChanged 对比 package.json / package-lock.json / npm-shrinkwrap.json）不变；无变化时既不安装也不恢复，不产生多余的 npm 调用。

### 界面展示

不涉及界面改动：恢复动作与失败提示都复用既有通道——清理待处理的原因随工作区记录在看板与 CLI 输出中展示，本单不新增、不修改任何界面控件与布局。

## 影响面与范围

- 本单修复范围：scripts/lib/worktree.mjs 中合回后复验的两处依赖安装调用点（同步 f_verifyMergedWorktree 与异步孪生 f_verifyMergedWorktreeAsync，两体需同步维护）。
- 发布 main 全量测试在隔离目录里安装依赖，不涉及开发者的 node_modules，不在本单范围内。
- 开发者手动执行 npm install / npm ci 换回链接属人为操作，依赖调试显示按磁盘如实反映（BUG-20261217-027），不在本单范围内。
- 发布流程 dev 全量测试步骤（scripts/lib/build-publish.mjs f_devTestStep）在项目根安装依赖，属同一根因的相邻使用点但流程不同，本单不扩围；是否单独登记见 design.md「风险与边界」，待人工决定。
