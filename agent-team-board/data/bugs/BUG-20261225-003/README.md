# BUG-20261225-003 Swift 编译失败的合回拒绝原因不再包含编译错误输出，SC-06 断言 ATB-SAMPLE-COMPILE-ERROR 失败

- 状态：submitted（待人工接受）
- 引入来源：BUG-20261224-007（修复提交 5e349a04c 把逐方法 swift 失败的合回原因改为聚合分类摘要，不再附带原始输出尾巴，编译错误标记从原因中消失）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25T03:36:01.482Z

## 问题现象

dev 全量测试红灯之一（另 3 个见 BUG-20261225-002）：`scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs` 的 SC-06「Swift 用例编译与断言失败的原因可定位」断言失败——用例把 mock swift 装配为退出码 1、stderr `ATB-SAMPLE-COMPILE-ERROR: cannot build DemoSwift`，期望合回拒绝原因包含该编译错误标记；实际原因只有聚合分类摘要「合回前验证失败：筛选零匹配 1 条：AlphaTests.AlphaTests/testExample」，既没有「编译失败」分类，也没有任何原始输出。

**已复现事实**（本单核实，非仅用户报告）：

1. 引入点是 5e349a04c（BUG-20261224-007 的修复提交）。该提交为修复「首条编译失败遮住后续零匹配」，把 `scripts/lib/worktree-verification.mjs` 里逐方法 swift 失败的结论从「逐条结论 + 原始输出尾巴」（`f_swiftFailureVerdict` 末尾附 `：${原始输出}`）改为聚合分类渲染（`f_renderSwiftCloseout(f_swiftCloseoutGroups(...))`，「分类 N 条 + 标识清单」形态）。筛选零匹配组的 detail 刻意留空、不带输出。从此逐方法 swift 失败的拒绝原因不再包含任何原始输出——REQ-20261215-002 SPEC-02-3「失败原因包含可定位信息（……编译 / 断言错误输出）」的能力在聚合形态下丢失。
2. 在 `5e349a04c^`（6c27c75bc）上用 git worktree 只读比对单跑同一测试文件，9 例全部通过；dev 顶部单跑恰 SC-06 一例 `not ok`，失败稳定、非时序问题（失败日志 `agent-team-board/runtime/dispatch/fulltest-2026-12-25T03-09-38-348Z.log` 行 4614）。
3. **连带发现（此前被遮住）**：SC-06 第二阶段（断言失败后经 `atb run autocommit` 重试合回）的契约也已被同一提交破坏。直接以 SC-06 重试条目的输入调用 `i_closeoutFailure` 验证，返回原因只有「断言失败 1 条（用例 testExample 已执行且断言/测试失败）：AlphaTests.AlphaTests/testExample」，登记契约要求的断言错误详情 `ATB-SAMPLE-ASSERT-FAIL` 同样不在原因里。现有运行中该断言从未执行到——测试在第一阶段断言就中止，修复第一阶段后它会接着红。
4. **分类层缺口（既有问题，被渲染层放大）**：SC-06 的样例词形 `ATB-SAMPLE-COMPILE-ERROR:` 不满足 `i_swiftRangeVerdict`（scripts/lib/stack-support/swift/lintest-info.mjs）编译失败判定的行首 `error:` / `fatal error:` / `warning:` 词形，被归入零匹配。真实 swift 工具链最常见的诊断词形是「文件路径:行:列: error: 描述」（swiftc / xcodebuild 输出格式），`error:` 在行中不在行首，按现行词形同样会落进零匹配——分类错了，即使聚合渲染也只会给出「筛选零匹配」这个误导性分类。

**受影响面（同一原因文本到达用户的四条通道，全部共用 `i_closeoutFailure`，一处修复四处受益）**：

1. CLI `atb loop mergeback` 回执的失败原因（受限摘要与完整原因）；
2. CLI `atb run autocommit` 重试合回的失败原因；
3. 看板「待人工确认」详情原因区（完整原因随合回失败记录 errorFull 落盘）；
4. 条目 test-report.md 开发自测验证记录里的失败原因。

**待确认**：真实 swift 编译失败输出的完整词形未实测（本单全部证据来自 mock 样例输出与 swiftc 官方诊断格式；修复效果以 SC-06 与本单新用例的 mock 词形为准验收）。

## 复现步骤

1. 准备环境：dev 分支含 5e349a04c 及之后的 agent-team-board 仓库，Node 依赖已安装（node_modules 可解析）。
2. 从仓库根执行：

   ```bash
   node --test scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs
   ```

3. 观察输出：恰 `not ok 6 - SC-06 Swift 用例编译与断言失败的原因可定位` 一例失败（ERR_ASSERTION，operator match），诊断「失败原因应包含编译错误输出：合回前验证失败：筛选零匹配 1 条：AlphaTests.AlphaTests/testExample」；同文件其余 8 例通过。
4. 对照证据（可选）：在 `5e349a04c^`（6c27c75bc）上用 `git worktree` 临时检出后单跑同一文件，9 例全部通过（含 SC-06），证明红灯由 5e349a04c 引入。

## 预期行为

修复目标是把 REQ-20261215-002 SPEC-02-3 的「原因可定位」能力在聚合分类形态下找回来，同时不回退 BUG-20261224-007 已登记的聚合摘要契约。正常流程在前，不回退约束在后。

- **EXPECT-01 编译失败被拒：原因显式分类「编译失败」并保留编译错误输出。** swift 逐方法编译失败导致合回被拒时（合回前验证或重试合回任一入口），拒绝原因应：① 显式给出「编译失败」分类——真实 swift 诊断的常见词形（如「文件路径:行:列: error: 描述」前缀，`error:` 不在行首）不得误归为「筛选零匹配」；② 在分类摘要之外保留原始错误输出的受限尾巴（长度沿既有输出尾巴口径裁剪），使 `ATB-SAMPLE-COMPILE-ERROR` 这类编译错误标记可直接从原因定位。合回被拒、条目工作区保留、可修复后经系统登记的重试入口（`atb run autocommit`）重新合回，这些既有行为不变。验收：SC-06 场景（退出码 1 + 编译错误输出、无用例执行记录）下 `loop mergeback` 回执失败原因同时含「编译失败」与编译错误输出标记；既有用例 SC-06 整体转绿。
- **EXPECT-02 断言失败被拒：原因保留失败用例名与断言错误详情。** swift 逐方法断言失败导致合回被拒时，拒绝原因除分类与标识清单外应保留原始输出的受限尾巴，使失败用例名与断言错误详情（如 `ATB-SAMPLE-ASSERT-FAIL`）可直接定位（REQ-20261215-002 SPEC-02-3 与 SC-06 重试阶段的既有契约）。验收：断言失败条目（✘ 执行记录 + 断言错误输出）的合回失败原因同时含登记方法名与断言错误输出标记。
- **EXPECT-03 聚合摘要与筛选零匹配形态不得回退。** 修复不得为找回输出尾巴而破坏 BUG-20261224-007 已登记的行为：① 编译失败与筛选零匹配同轮发生时，拒绝原因仍并列列出两个分类并完整列出零匹配标识清单，首条编译失败不遮住后续零匹配；② 筛选零匹配组保持「分类计数 + 完整标识清单」形态，完整标识在待人工确认详情的原因区只列一次，构建进度或零用例汇总不得被误报为「编译失败」（旧插件输出的明确零匹配文本仍优先按零匹配归类）。本项由既有护栏用例守护，不新增登记（见用例文档未覆盖范围 UC-01）。

### 界面展示

不涉及界面改动。本单只改变合回失败原因文本的内容（找回分类与输出尾巴），原因文本的展示渠道（CLI 回执、待人工确认详情原因区、test-report 验证记录）与界面结构均不变；详情沿用现有加载、空、失败状态。
