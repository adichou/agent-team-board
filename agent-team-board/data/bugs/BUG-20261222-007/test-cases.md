# BUG-20261222-007 测试用例

## 用例统计

- 登记红灯引用 9 例，覆盖 EXPECT-01 / EXPECT-02 / EXPECT-03 三个预期行为（EXPECT-04 为护栏豁免）；涉及 7 个测试文件，另 1 个文件（board-cred-doc-guard 之外的收尾见下表）由同族文件代表覆盖。受影响既有用例共 41 例（37 登记 + 4 护栏）。

| 预期行为 | 登记引用 | 文件 / 方法 |
| --- | --- | --- |
| EXPECT-01 世界根依赖链接不悬空 | SC-01、SC-02 | worktree-main-guard-readonly-bug-20261207-002 / testFdRedirectRelativeTestRunAllowed；commit-guard-hint-no-item-ids-bug-20261212-009 / testCommitGuardHintHasNoItemIds |
| EXPECT-02 排除清单含存放根依赖链接（装配有效性断言） | SC-03~SC-06 | worktree-guard-req-20261125-005 / testWorktreeWriteWithoutItemLockDenied；worktree-main-guard-req-20261129-003 / testMainRepoWriteDeniedWhenWorktreeItemInFlight；worktree-guard-cd-relative-bug-20261126-006 / testCdThenRelativeRedirectDenied；protected-paths-closeout-req-20261220-004 / test_SC01_ProtectedChangePausesCloseout |
| EXPECT-03 守卫拦截判定按原语义恢复 | SC-07~SC-09 | root-doc-guard-req-20261216-001 / testMainRepoWriteExpansion、testMainRepoCommitChannelExpansion；board-cred-doc-guard-bug-20261217-023 / testMainRepoDocCommitAllowed |
| EXPECT-04 主仓布局不回归 | 豁免 | 见文末 |

- **用例影响（41 例分布与红因，2026-12-22 在条目工作区实测；主仓布局同命令全部通过）**：

| 文件 | 用例数 | 工作区布局实测 | 红因（失败链） |
| --- | --- | --- | --- |
| worktree-main-guard-readonly-bug-20261207-002 | 9（6 登记 + 3 护栏） | 全红 | A：世界根依赖链接悬空，守卫副本 `Cannot find package 'litenvi-node'`，守卫 fail-open |
| commit-guard-hint-no-item-ids-bug-20261212-009 | 1 | 全红 | 同 A |
| worktree-guard-req-20261125-005 | 6 | 全红 | B：exclude 缺存放根依赖链接，模拟安装报「依赖未准备：cron-parser」；掩蔽层修掉后同暴露 A |
| worktree-main-guard-req-20261129-003 | 4（3 登记 + 1 护栏） | 全红 | 同 B + A |
| worktree-guard-cd-relative-bug-20261126-006 | 4 | 全红 | 同 B + A |
| root-doc-guard-req-20261216-001 | 5 | 全红 | 同 B + A |
| board-cred-doc-guard-bug-20261217-023 | 5 | 全红 | 同 B + A |
| protected-paths-closeout-req-20261220-004 | 7 | 全红 | 同 B + A |

- **修订动作与原因**：
  1. SC-03~SC-06 四例既有用例加**装配有效性断言包装**（`assert.doesNotReject` 包住经模拟 Agent 的首个交互，BUG-20261221-012 新用例同款手法）：依赖解析失效时以 `ERR_ASSERTION` 断言失败呈现，不再静默抛 `ERR_TEST_FAILURE` 装配错误；成功路径与后续业务断言不变。这是分析期「直接修订受影响用例」的落点——装配失效是本单要修的行为，理应以断言失败可见。
  2. 41 例的业务输入与断言一律保留不动（各单登记语义不变）；夹具装配修订（链接目标改 `i_dependencyRoot()`、排除清单补 `...i_dependencyExcludeRoots()`）发生在开发阶段（BUG-20261221-012 同款分工），依据见 design.md 根因分析。分析期已用临时改动验证修法有效（readonly 9 例、root-doc-guard 5 例、protected-paths-closeout 7 例分别全绿后还原）。
- **红灯口径说明**：9 例引用当前在条目工作区布局下红，红因都是夹具装配失效（链 A 守卫副本解析失败 / 链 B 模拟安装依赖误判缺失），不是业务断言写错——与 BUG-20261221-012 的登记口径一致（该单 SC-01 开发前同因红、修复后转绿）；v2「装配问题不能冒充有效红灯」针对的是把环境缺口当功能完成交差，本单的交付物正是装配修复本身，红→绿即验收。
- **执行命令**（条目工作区内）：`node --test scripts/tests/bin/agent/<文件名>`（8 个文件清单见上表）；lint：`npx eslint scripts/tests/bin/agent/<修订文件>`，0 错 0 警。测试分区为 bin/agent，经「宿主钩子形态驱动守卫副本」（直接 spawn）与「模拟 Agent 宿主工具」（mock-agent 边界）两类真实入口触发，复用项目已声明的 litenvi-node。

## 具体用例

### EXPECT-01 世界根依赖链接指向依赖实际所在的那份 node_modules

8 个自建守卫夹具给临时世界建的 node_modules 链接目标改为 `i_dependencyRoot()`，条目工作区布局下链接不再悬空，守卫副本裸 specifier（litenvi-node）可解析，守卫子进程恢复按真实判定退出（2 拦截 / 0 放行），不再 fail-open。直接暴露该链的是下面两个文件的用例：修复前红在 `ERR_MODULE_NOT_FOUND: Cannot find package 'litenvi-node'` 之后的拦截断言，修复后按原语义转绿。

##### SC-01 带 2>&1 的只读测试命令在主仓会话下放行（含在途条目拦截基线）

- 前置条件：临时世界装配完成（守卫副本 + 相对导入闭包落真实盘，带独立工作区的在途条目与新鲜认领锁就位）。
- 操作：先跑前置基线——向主仓源码真实写入应被拦截（退出码 2、提示列在途条目）；再执行 `node --test <样本> 2>&1 | tail -20`。
- 预期：基线拦截成立（同时证明装配有效、守卫真实判定）；只读命令放行（退出码 0）。修复前红在守卫副本加载失败后的拦截基线断言。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs",
  "method": "testFdRedirectRelativeTestRunAllowed"
}
```

##### SC-02 Git 提交拦截说明全文没有条目编号且通道指引完整

- 前置条件：临时世界装配完成（守卫副本可加载）。
- 操作：按 Bash 工具执行 `git commit -m "流程外提交"`。
- 预期：退出码 2 拦截、说明含合规通道指引且全文无单号。修复前红在守卫副本加载失败后的拦截断言。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs",
  "method": "testCommitGuardHintHasNoItemIds"
}
```

### EXPECT-02 文件模拟排除清单包含工作区存放根依赖链接

6 个经模拟 Agent CLI 边界启动 ATB 的夹具文件，`fs.t_mock` 排除清单补 `i_dependencyExcludeRoots()`，模拟安装的依赖检查能沿真实盘读到存放根链接里的已装依赖。下列四例以**装配有效性断言**直证该缺口：经模拟 Agent 的首个交互（安装 + 认领）被 `assert.doesNotReject` 包装，依赖解析失效时红在「装配有效性」断言而非静默抛装配错误；修复后装配成功、用例继续走原业务断言并转绿。

##### SC-03 工作区里没有该条目的认领锁时，写源码被拦截

- 前置条件：模拟安装 ATB 成功；条目工作区已检出。
- 操作：经模拟 Agent 认领（装配有效性断言）后清锁，再向工作区源码 Write / Edit。
- 预期：认领交互不因依赖解析失败被拒；守卫拦截（blocked）且原因说明需要认领锁。修复前红在装配有效性断言。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs",
  "method": "testWorktreeWriteWithoutItemLockDenied"
}
```

##### SC-04 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径

- 前置条件：模拟安装 ATB 成功；在途工作区条目与新鲜认领锁就位。
- 操作：经模拟 Agent 认领（装配有效性断言），再向主仓源码 Write。
- 预期：认领交互不因依赖解析失败被拒；守卫拦截（退出码 2）并列出在途条目与工作区路径。修复前红在装配有效性断言。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs",
  "method": "testMainRepoWriteDeniedWhenWorktreeItemInFlight"
}
```

##### SC-05 停放后 cd 进工作区再用相对路径重定向写源码应被拦截

- 前置条件：模拟安装 ATB 成功；条目已停放（工作区在位）。
- 操作：装配世界并停放认领（装配有效性断言），再 `cd <工作区> && echo x > <相对路径源码>`。
- 预期：装配交互不因依赖解析失败被拒；守卫拦截（退出码 2）并说明须持认领锁。修复前红在装配有效性断言。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs",
  "method": "testCdThenRelativeRedirectDenied"
}
```

##### SC-06 触及受保护文件的上报不自动合回，整体挂起待人工确认

- 前置条件：模拟安装 ATB 成功；受保护路径清单就绪。
- 操作：经模拟 Agent 认领（装配有效性断言）后改动受保护文件并 report。
- 预期：认领交互不因依赖解析失败被拒；上报后 dev 无本单收口提交、条目保持开发中、工作区保留、待人工确认清单列出条目。修复前红在装配有效性断言。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs",
  "method": "test_SC01_ProtectedChangePausesCloseout"
}
```

### EXPECT-03 守卫拦截判定按各单原语义恢复

装配两处修好后，8 个文件全部 41 例（37 登记 + 4 护栏）按各单当初登记的语义在工作区布局转绿：拦截类拿到退出码 2 与预期提示，放行类拿到退出码 0，护栏断言不回退。本单不改任何用例的业务断言，也不改守卫源码。以下三例为「已走到守卫判定断言」的代表（其余用例随同文件转绿，由文件级验收口径覆盖）。

##### SC-07 主仓无锁修改新增产品文档放行

- 前置条件：世界装配完成，守卫副本可加载。
- 操作：以宿主 Edit/Write 工具对主仓产品文档（design、LICENSE、README 及点号变体）做合规写入。
- 预期：守卫放行且不产生拦截提示。修复前红在守卫副本加载失败后的放行断言。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs",
  "method": "testMainRepoWriteExpansion"
}
```

##### SC-08 主仓通道②接受产品文档全集合规提交

- 前置条件：世界装配完成；通道②（看板接受的产品文档全集合规提交）现场就位。
- 操作：在工作区外按合规主题提交产品文档全集。
- 预期：守卫放行，提交按通道②口径落盘。修复前红在守卫副本加载失败后的判定断言。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs",
  "method": "testMainRepoCommitChannelExpansion"
}
```

##### SC-09 业务项目主仓文档合规提交放行

- 前置条件：世界装配完成；主仓合规文档提交现场就位。
- 操作：在业务项目主仓按合规主题 `git commit` 文档改动。
- 预期：守卫放行。修复前红在守卫失效后的判定断言。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs",
  "method": "testMainRepoDocCommitAllowed"
}
```

### EXPECT-04 主仓布局行为不回归

修复只改夹具装配（链接目标与排除清单），主仓布局下 8 个文件的红绿现状（41 例全绿）必须保持。

豁免专用用例：主仓布局下这批用例当前已全部通过，不存在可登记的红灯；本预期由开发核验在主仓布局复跑同 8 个文件确认不回归（命令与工作区布局相同），不另立用例。
