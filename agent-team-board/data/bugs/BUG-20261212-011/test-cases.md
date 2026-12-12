# 测试用例 — BUG-20261212-011 ATB 给条目工作区建的 node_modules 软链接未被忽略：会被提交进分支并卡住合回

## 用例统计

- 总数：登记红灯用例 2 条（SC-01、SC-05），护栏断言 3 条（SC-02、SC-03、SC-04）已写进测试文件、按「护栏用例不登记」口径不登记。
- 分组（按预期行为，组内先正常后异常）：
  - EXPECT-01 依赖软链接不进入工作区 Git 状态：SC-01（1 条红灯，目标形态断言）。
  - EXPECT-02 依赖解析与修复前一致：豁免专用用例（护栏 SC-02，不登记）。
  - EXPECT-03 上报收口全链路合回成功，不卡待人工确认：豁免专用用例（真实 Git 语义无法在本仓测试环境复现，理由与复现记录见下；合回主链路护栏 SC-03 不登记）。
  - EXPECT-04 项目 .gitignore 不被改写：豁免专用用例（护栏 SC-02/SC-04，不登记）。
  - EXPECT-05 已失败工作区有可照做的恢复路径（涉及界面）：SC-05（1 条红灯）。
- 涉及测试文件：
  - `scripts/tests/bin/agent/worktree-deps-link-bug-20261212-011.test.mjs`（SC-01 登记；SC-02/SC-03/SC-04 护栏同文件）
  - `scripts/tests/ui/tasks/confirm-nonregular-file-bug-20261212-011.test.mjs`（SC-05 登记）
- 装配说明：
  - CLI 用例沿用项目既有 lite 黑盒装配（lite 内存卷 + 内存 Git + 真实 atb CLI 入口，`node --test` 可直接运行）：本单可在 lite 环境表达的红灯是「依赖链接位置」——修复目标形态（design.md 方案 B：链接建在工作区存放根、工作区内不再出现 node_modules）。这条红灯今天为红（链接建在工作区内），实现落地后转绿，且编码的正是 design.md 推荐方案的可观测结果。
  - 「合回失败：不是可安全回带的常规文件」一环需要真实 Git 对软链接的语义（带斜杠忽略规则不匹配软链接、`git add -A` 收编软链接、软链接不是常规文件），lite 内存 Git 的最小忽略模型把 `node_modules/` 当目录前缀整体忽略、不枚举软链接条目，探针实测无法复现（软链接在 lite status/add 里完全不可见）。真实 Git 语义的复现不能以登记用例入库：项目 lint 边界（`atb/no-blacklist-module-imports`）禁止测试文件导入 `node:child_process` / `node:fs` / `node:os`，lite 的虚拟 node 又会在运行期整体替换这些内建模块，测试进程内拿不到可旁路的真实子进程入口。因此该环以「非登记的真实复现记录 + EXPECT-01 目标位置红灯 + 合回主链路护栏」覆盖。
- 执行命令（限定范围）：
  - `node --test scripts/tests/bin/agent/worktree-deps-link-bug-20261212-011.test.mjs`
  - `node --test scripts/tests/ui/tasks/confirm-nonregular-file-bug-20261212-011.test.mjs`
- 红灯证据（2026-12-13，工作区 `agent-team-board-worktrees/BUG-20261212-011` 分支 `atb/BUG-20261212-011`，未修复代码上真实运行）：
  - 第一条命令退出码 1，3 passed / 1 failed（SC-02/SC-03/SC-04 护栏绿，符合预期）：
    - SC-01 断言失败：`依赖链接应建立在工作区上一级：/private/var/folders/.../atb-deps-link-2WB93m-worktrees/node_modules；false !== true`（当前实现把链接建在工作区内，见同文件第二断言「工作区内不应再出现 ATB 依赖链接」）。
  - 第二条命令退出码 1，1 failed：
    - SC-05 断言失败：`归类条应归入 non-regular-file 一类，实际类别：confirm-classify k-unknown；文字：⚠ 原因未知（未匹配已知失败归类）…`（README 现象第 3 步的面板现状）。
- 真实 Git 复现记录（非登记证据；2026-12-13 在本工作区以一次性装配「真实磁盘临时项目 + 真实 Git 仓库 + 直接运行工作区 atb 入口 `node scripts/atb.mjs --dir <项目>`」完成；该装配因上述 lint 边界不能入库，复现后已移除，过程与断言输出留证如下）：
  - 复现条件与 README 复现步骤一致：`.gitignore` 只有 `node_modules/` 一条依赖忽略规则、看板目录有真实 `node_modules`、条目登记一条真实用例（驱动合回前验证）、开发并发度固定为 1。
  - 步骤 3 对应断言失败（真实 `git status --porcelain -uall` 在工作区里输出）：`工作区 Git 状态不应列出 node_modules（依赖软链接应处于被忽略状态），实际状态：?? node_modules`。
  - 步骤 6 对应断言失败（`atb report` 后 `atb show --json`）：`工作区不得停在合回失败（待人工确认提交），实际状态：merge-failed，原因：合回失败：不是可安全回带的常规文件：/private/var/folders/.../atb-deps-link-36Uze4/proj-worktrees/BUG-20261212-011/node_modules`——与线上实例（litenvi-node REQ-20261212-001）同因。
  - 实现落地后的回归口径：EXPECT-01 的 SC-01（位置断言，已登记）+ 本文件的合回主链路护栏 SC-03 + 在真实 Git 环境按 README 复现步骤人工走一遍第 5–6 步。
- 护栏（不登记、不计红灯）：SC-02 从工作区沿父目录逐级向上可达看板目录依赖目录、realpath 指向看板目录那一份、认领后 `.gitignore` 逐字不变（EXPECT-02/EXPECT-04）；SC-03 认领→改码→上报（登记用例驱动合回验证）全链路合回成功、dev 提交与提交树无 node_modules、工作区不停在 merge-failed（EXPECT-03 主链路）；SC-04 全流程后 `.gitignore` 逐字不变（EXPECT-04）。三者修复前已满足（真实跑过为绿），登记会因「非红灯」被拒；实现落地后作为不回退的回归防线保留。
- 返工与定稿时间线：上方红灯为分析轮在未修复代码上的初始红灯。开发轮（run-20261213-989）实现落地后实测：SC-05 预期 1–3 全过、预期 4 恒失败——失败出在用例自身缺一步操作（完整原因块是默认折叠的 `<details>`，未点 summary 展开时 Chromium 的 innerText 读到空串），不是实现缺行为，开发轮按流程交回分析（证据：`agent-team-board/runtime/dispatch/runs/run-20261213-989/return-analysis.md`）。定稿轮（run-20261213-041753-3e3c）按同源已合入用例 BUG-20261128-005 SC-04 的口径给 SC-05 预期 4 补「先点 summary 展开再读取」一步（修订前后差异见下方影响表），修订后实测 SC-05 1/1 绿、本单 CLI 用例 4/4 绿、`npm run lint` 0 错 0 警告。
- 用例影响说明（核查既有用例，含受影响项与修订计划）：

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261125-005 SC-01 认领即创建独立工作区（预期 4：工作区 node_modules 应是链接并指向看板目录那一份） | `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` `testClaimCreatesSeparateWorktree` | 本单推荐方案 B 把链接移到工作区上一级（design.md「方案」），源单 SPEC-01 的「工作区的 node_modules 指向看板目录那一份」位置约定随之变化 | 断言 `fs.lstatSync(<工作区>/node_modules).isSymbolicLink()===true` 与 realpath 指向；输入不变、预期位置变化 | 实现落地时随源单 SPEC-01 文字一并修订为「上一级链接 + 解析可达」口径，与本单 SC-01 对齐（全仓 grep 核查过，断言工作区内链接位置的仅此一处；该用例跑在 lite 内存卷、不覆盖真实软链接语义，在实现落地前不会红灯，故本轮不改，避免替设计阶段预先拍板） | `node --test scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` |
| BUG-20261212-011 SC-05 依赖软链接合回失败时面板归类给出恢复步骤（预期 4） | `scripts/tests/ui/tasks/confirm-nonregular-file-bug-20261212-011.test.mjs` `testPanelClassifiesNonRegularFileFailure` | EXPECT-05 验收条件「错误块保留完整原因原文（含路径）供复制」不变 | 完整原因块是默认折叠的 details，修订前的用例在读取前缺展开操作，折叠时 innerText 为空串，预期 4 在任何实现下都会失败（开发轮 run-20261213-989 交回分析的原因） | 定稿轮（run-20261213-041753-3e3c）修改：读取前先点 `.confirm-err-full` 的 summary 展开并等 `pre` 可见再断言，与已合入用例 BUG-20261128-005 SC-04 同口径；补的是读取完整原文所需的操作，预期与断言文字不变，不放宽断言 | `node --test scripts/tests/ui/tasks/confirm-nonregular-file-bug-20261212-011.test.mjs` |

  其余既有用例核查结论：全仓检索「工作区 node_modules 软链接」断言仅上表一处；`delete-worktree-req-20261126-005` 的 `<link>` 残留标记与其余 worktree 用例均不涉及链接位置或 Git 对软链接的语义，不受本单预期行为影响，不修改。

## 具体用例

### EXPECT-01 依赖软链接不进入工作区 Git 状态

预期行为原文：认领创建工作区后，ATB 提供的依赖链接不得改变工作区的 Git 状态。目标形态（design.md 方案 B）：依赖链接建立在工作区存放根（`<看板目录名>-worktrees/node_modules`）并指向看板目录的 `node_modules`，工作区目录内不再出现 `node_modules`；项目 `.gitignore` 不因此被改写（护栏覆盖）。

#### 正常流程

##### SC-01 认领创建的依赖链接位于工作区上一级，工作区内不再出现 node_modules

- 对应预期行为：EXPECT-01（README 复现步骤 3 的目标形态）。
- 前置数据：lite 内存卷项目，`.gitignore` 只有 `agent-team-board/runtime/` 与 `node_modules/` 两条规则，看板目录有真实 `node_modules/.keep`，dev 上一笔基线提交。
- 真实入口操作：`atb claim BUG-20261212-011 --by w1`（经 package.json bin 声明的 atb 入口），随后 `atb show --json` 读工作区路径，检查两个目录。
- 预期：`<工作区上一级>/node_modules` 存在、是软链接、realpath 等于看板目录 `node_modules`；工作区目录内不存在 `node_modules`（独立观测：直接检查文件系统，不读 ATB 内部字段）。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-deps-link-bug-20261212-011.test.mjs","method":"testClaimPutsDepsLinkOutsideWorktree"}
```

### EXPECT-02 依赖解析与修复前一致

豁免专用用例：护栏性质——修复前现状已满足（依赖解析正常），本条约束的是「修复不得回退」，没有可红灯的新行为，按「护栏用例不登记」口径不登记；护栏断言已写入 `scripts/tests/bin/agent/worktree-deps-link-bug-20261212-011.test.mjs` 的 SC-02（从工作区沿父目录逐级向上可达看板目录依赖目录、realpath 指向看板目录那一份、认领后 `.gitignore` 逐字不变），实现落地后作为回归防线。

### EXPECT-03 上报收口全链路合回成功，不卡待人工确认

豁免专用用例：本条的核心失败（「上报前保存现场」把软链接提交进分支 → 合回前验证抛「不是可安全回带的常规文件」）需要真实 Git 对软链接的语义，本仓 lite 测试环境不枚举软链接条目、无法复现；项目 lint 边界禁止测试文件导入真实子进程内建模块，lite 虚拟 node 运行期还会整体替换这些内建模块，真实 Git 装配不能以登记用例入库。真实 Git 下的复现已完成并留证（命令、退出码与失败断言原文见「用例统计」的「真实 Git 复现记录」，与线上实例同因）；本条由「SC-01 目标位置红灯（已登记）+ 合回主链路护栏 SC-03（lite，不登记）+ 实现后在真实 Git 环境人工走一遍复现步骤 5–6」共同覆盖。

### EXPECT-04 项目 .gitignore 不被改写

豁免专用用例：护栏性质——修复前现状已满足（ATB 不改写项目忽略规则），本条约束的是「不得靠改写 .gitignore 修复」，没有可红灯的新行为，按「护栏用例不登记」口径不登记；护栏断言已写入同测试文件的 SC-02（认领后）与 SC-04（认领→改码→上报全流程后逐字比对），实现落地后作为回归防线。

### EXPECT-05 已失败工作区有可照做的恢复路径（涉及界面）

预期行为原文：已停在「待人工确认提交」的工作区，面板把「不是可安全回带的常规文件」归类为已知类（面板类名 `k-non-regular-file`），不再显示「原因未知」；结论点明是误提交的依赖软链接挡住合回；指引含 `git rm`、`node_modules` 与重试入口（重新核验 / 确认并继续）；错误块保留完整原因原文（含路径）供复制。界面设计见 README（演示 [./ui-demo.html](./ui-demo.html)）。

#### 异常流程（失败后的反馈与恢复）

##### SC-05 依赖软链接合回失败时面板归类给出恢复步骤

- 对应预期行为：EXPECT-05。
- 前置数据：浏览器黑盒装配（lite 内存后端 + 真实 atb serve）打开「开发确认记录」面板；把确认账本里该记录的 `reason` / `error.summary` / `error.full` 写成收口真实会写出的文字——`自动提交失败：合回失败：不是可安全回带的常规文件：<工作区>/node_modules`（前缀「自动提交失败：」由挂起登记加上，`scripts/lib/confirm-store.mjs`、`scripts/lib/manual-closeout.mjs` 为证）。
- 真实入口操作：重开确认面板，读取归类条（`.confirm-classify`）；读取完整原因折叠块前，先点 `.confirm-err-full` 的 summary 展开、等 `pre` 可见再读——该块是默认折叠的 `<details>`，不展开时 innerText 读到空串（与已合入的同源用例 BUG-20261128-005 SC-04 同口径；开发轮交回原因即此步缺失，见下方「用例影响说明」表）。
- 预期：归类条类名含 `k-non-regular-file`；文字含「非常规文件/软链接」、`git rm`、`node_modules`、「重新核验/确认并继续」；整页不出现「原因未知」；展开后的完整原因块保留「不是可安全回带的常规文件」与路径原文；打开面板是纯读取（无 continue 请求、挂起状态不变）。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-nonregular-file-bug-20261212-011.test.mjs","method":"testPanelClassifiesNonRegularFileFailure"}
```
