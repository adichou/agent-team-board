# BUG-20261222-016 测试用例 — 依赖库调试未覆盖条目工作区

本单是 Bug：用例按 README「预期行为」的 EXPECT 编号分组；复现回归、边界与错误恢复用例归入它验证的预期行为。红灯用例已写入工作区测试文件并在本分析轮真实执行确认红灯（断言失败，非环境错误）；护栏用例（未配置父目录/根上无调试库时静默零命令、认领不受对齐失败阻断等）不登记。

## 用例统计

- 总数：5 例（全部为本单新行为的红灯用例；当前 5 红 0 绿，待开发转绿）。
- 分组：EXPECT-01 → SC-01、SC-02、SC-05（3 例）；EXPECT-02 → 与 EXPECT-01 共用 SC-02（主分组 EXPECT-01，不计第二例）；EXPECT-03 → SC-03（1 例）；EXPECT-04 → SC-04（1 例）。
- 文件与方法：
  - `scripts/tests/bin/tasks/worktree-depdebug-align-bug-20261222-016.test.mjs`：`testClaimRealignsWorktreeDebugLinks`（SC-01）、`testDepsSyncAlignsWorktreeInOneCommand`（SC-02）、`testDepsSyncFailureNamesLib`（SC-03）、`testDepsSyncSkipsWorktreeWithoutOwnNodeModules`（SC-04）。bin 分区，经 mock agent 在内存 Git 世界驱动真实 atb 认领/续认与 `atb deps sync`；npm 在命令边界按真实 npm 行为落效果（替身），链接态从内存卷独立观测，对齐命令与顺序从工具调用账本独立观测。
  - `scripts/tests/config/atb-dev.test.mjs`：`testDevSkillRequiresWorktreeDepSyncAfterInstall`（SC-05）。config 分区，读真实交付技能原文并断言文字要求（同文件既有 SC-11/SC-12 口径）。
- 本轮执行命令（工作区根执行；红灯核验同口径）：
  - `node --test scripts/tests/bin/tasks/worktree-depdebug-align-bug-20261222-016.test.mjs`
  - `node --test --test-name-pattern "^开发技能要求工作区装完依赖后对齐依赖库调试$" scripts/tests/config/atb-dev.test.mjs`
  - lint：`npm run lint`（2026-12-22 实测 0 错 0 警）
- 用例影响（既有用例核查，全部不受影响）：
  - `scripts/tests/bin/tasks/dep-debug-*.test.mjs`、`scripts/tests/ui/setting/dep-debug-*.test.mjs`（项目根通道）：断言对象是项目根 cwd 的命令与磁盘形态；本单只在认领/续认与 `atb deps sync` 新增工作区目标的调用，项目根通道行为与签名不变。核查依据：这些用例的世界无 Git 项目或不断言工作区 cwd 调用。
  - `scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs`：其世界有调试配置且会认领，但断言只统计 cwd 为项目根的调用；新认领的工作区没有自己的 node_modules，本单对齐零命令跳过，账本里不会新增工作区调用。核查依据：EXPECT-04 跳过口径 + 其 `f_restoreCalls` 按 cwd 过滤。
  - `scripts/tests/config/atb-dev.test.mjs` 既有 SC-11/SC-12：本单只新增一条用例，不改它们的断言对象。
  - 其余工作区认领类用例（如 `status-accepted-return-worktree-req-20261204-005.test.mjs`）：世界无 depDebug 设置，走静默跳过，认领行为不变。
- 未实现占位：无。开发实现后上述红灯应转绿；转绿前不得改动断言预期。

## 场景登记

- SCEN-01 复工认领复用「已装依赖」的工作区，链接被工作区实体 node_modules 遮蔽（对应：EXPECT-01 SC-01）
- SCEN-02 Agent 在工作区装完/重装依赖后从主仓根手动对齐（对应：EXPECT-01 SC-02）
- SCEN-03 开发技能没写对齐指引时 Agent 各自为政、无法发现补救入口（对应：EXPECT-01 SC-05）
- SCEN-04 npm 机制命令报成功但工作区链接未落（工具异常形态）（对应：EXPECT-03 SC-03）
- SCEN-05 新认领工作区未装依赖，解析沿存放根共享链接命中项目根调试链接（对应：EXPECT-04 SC-04）
- SCEN-06 Agent 在工作区内再次 npm install / npm ci 把对齐好的链接换回实体目录（处置：UC-01）

## 具体用例

### EXPECT-01 工作区内的调试链接对齐：复工认领自动补，装完依赖可手动补

对齐对象 =「项目根处于调试中（node_modules 磁盘链接为准）∩ 工作区清单声明」的库；触发点一为认领/续认/复工复用已有工作区时自动对齐（失败不阻断认领但 ⚠ 点名），触发点二为新命令 `atb deps sync <条目ID>`（主仓根执行）；开发技能写明装完依赖后跑对齐命令的指引。

#### 正常流程

##### SC-01 复工认领自动把项目根调试链接装进已装依赖的工作区

前置：内存 Git 世界，项目根 package.json 声明 demo-lib-a/demo-lib-b 且两库均为本地调试链接（任务设置配置父目录）。操作：真实认领 → 模拟 Agent 在工作区装依赖（工作区出现实体 node_modules）→ 同 owner 续认。预期：恰好一条 `npm install --no-save` 同时带两库开发目录、cwd 为工作区；两库在工作区是可解析的本地链接；项目根链接不变；工作区 package.json 与 package-lock.json 逐字节不变。现状红灯点：续认后没有任何工作区内的对齐命令（账本为空）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/worktree-depdebug-align-bug-20261222-016.test.mjs",
  "method": "testClaimRealignsWorktreeDebugLinks"
}
```

##### SC-02 atb deps sync 把项目根调试库对齐进工作区（单条命令、清单不变）

前置：同 SC-01 世界；认领后模拟装依赖。操作：`atb deps sync <条目ID>`。预期：命令成功退出；恰好一条 `npm install --no-save` 带两库开发目录、cwd 为工作区；两库工作区链接可解析；清单与锁文件逐字节不变；项目根不变。现状红灯点：`deps sync` 是未知子命令，退出码 1。本例同时覆盖 EXPECT-02（单条命令、清单不变、目录取自任务设置）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/worktree-depdebug-align-bug-20261222-016.test.mjs",
  "method": "testDepsSyncAlignsWorktreeInOneCommand"
}
```

##### SC-05 开发技能写明工作区依赖对齐指引

前置：无（读真实交付技能原文）。预期：skills/atb-dev/SKILL.md 路由到技术栈文件；skills/atb-dev/tech/node.md 写明「在条目工作区内安装或重装依赖后执行 `atb deps sync <条目ID>`」且点名对齐对象是依赖库调试的本地链接。现状红灯点：技术栈文件没有任何 atb deps sync 指引。

```code-ref-js
{
  "path": "scripts/tests/config/atb-dev.test.mjs",
  "method": "testDevSkillRequiresWorktreeDepSyncAfterInstall"
}
```

#### 异常流程

（EXPECT-01 的失败口径并入 EXPECT-03 的 SC-03：认领时刻对齐失败按 ⚠ 点名与 SC-03 同源，独立用例不重复登记。）

### EXPECT-02 与项目根同一机制

单条 `npm install --no-save <开发目录…>`（cwd 为工作区）；package.json 与 package-lock.json 逐字节不变；开发目录从任务设置 `depDebug.parentDir` 识别；工作区清单未声明的库不装。共用用例：SC-02（见 EXPECT-01，主分组 EXPECT-01）已断言单条命令、两库目录齐全、清单与锁文件字节不变；「未声明库不装」由统一通道语义承接，不另设红灯用例。

### EXPECT-03 回读校验失败点名报出，不静默继续

机制命令执行后逐库回读：工作区 node_modules/<库名> 不是可解析链接即失败——命令非 0 退出、原因点名库并附手动指引、不把「打开」落盘。

#### 正常流程

（回读通过形态由 SC-01/SC-02 覆盖。）

#### 异常流程

##### SC-03 npm 报成功但链接未落时对齐失败并点名库

前置：同 SC-01 世界但只有 demo-lib-a；npm 替身配置为「报成功但不落链接」（模拟工具异常）。操作：`atb deps sync <条目ID>`。预期：机制命令已真实尝试（恰好一条 `npm install --no-save`、cwd 为工作区）后失败退出；原因点名 demo-lib-a 并含手动指引；工作区仍是实体目录、任务设置不记「打开」。现状红灯点：命令不存在，机制命令没有任何调用。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/worktree-depdebug-align-bug-20261222-016.test.mjs",
  "method": "testDepsSyncFailureNamesLib"
}
```

### EXPECT-04 适用边界：只对 Node 栈生效，无需对齐时零命令静默跳过

工作区没有自己的 node_modules 时零命令跳过（共享链接已覆盖解析，安装反而会造出遮蔽实体目录）；根上无调试库/父目录未配置/交集为空时零命令成功；跳过一律静默；SwiftPM 不在本单（UC-02，行为保持现状，护栏不登记）。

#### 正常流程

##### SC-04 无自有 node_modules 的新工作区对齐零命令跳过

前置：同 SC-01 世界但只有 demo-lib-a；认领后不装依赖。操作：`atb deps sync <条目ID>`。预期：零命令成功退出；没有执行任何 npm 命令；工作区没有长出 node_modules 实体目录；项目根链接不变。现状红灯点：命令不存在，退出码 1。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/worktree-depdebug-align-bug-20261222-016.test.mjs",
  "method": "testDepsSyncSkipsWorktreeWithoutOwnNodeModules"
}
```

## 未覆盖范围

- UC-01 工作区内重装依赖后不自动恢复链接：系统没有拦截 Agent 手工 npm 的可靠钩子，包装级自动恢复成本高收益低；以 EXPECT-03 点名 + EXPECT-01 手动命令 + SC-05 指引覆盖（装完依赖重跑 `atb deps sync` 即恢复）。若要自动恢复另行登记需求。（结论：不处理——恢复靠回读点名与手动命令兜底，包装级自动恢复要代理外部命令、收益低风险高，另行登记需求评估）
- UC-02 SwiftPM 栈的工作区对齐：人工定案第 4 条明确不在本单；行为保持现状。（结论：不处理——人工定案 2026-12-22 第 4 条明确 SwiftPM 不在本单，需另行分析）
- UC-03 `package.json` 把依赖声明为 `link:` / `file:` 的写法：会改变清单与发版流程，不在本单。（结论：不处理——改变清单与发版流程，超出本单缺陷范围）
- UC-04 litenvi-node REQ-20261213-001 本身如何合入：归下游条目处理。（结论：不处理——归属下游条目，与本单修复无关）
