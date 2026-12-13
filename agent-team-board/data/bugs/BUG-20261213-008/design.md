# 设计 — BUG-20261213-008 全量测试回归：发布预检「依赖版本是否存在」在既有用例未 mock 时真实查询 npm，致 REQ-20261116-003「干净 main 放行」断言失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-202613-004（条目已在看板登记：`agent-team-board/data/requirements/REQ-202613-004/`；代码引入提交 `2fa55e1b`「feat: 发布自动检查：确认变更后的依赖版本在 npm 上存在，不存在时点名提示 REQ-202613-004」）。

REQ-202613-004 给发布自动检查新增「依赖版本是否存在」检查项（`scripts/lib/build-dep-versions.mjs` 判定核心 + `scripts/lib/build-publish.mjs` f_checkDepVersions / f_npmView），2026-12-13 随提交合回 dev（回归起点的全量失败出现在 d608cd92 之后的完整测试里，上一轮 5f727854 全量该用例通过）。检查项对 main 清单里新增或改过版本声明的依赖逐个执行 `npm view <包名>@<版本声明> version` 确认存在性。既有用例 `build-local-deps-req-20261116-003.test.mjs` 写作时发布预检还没有这项检查，夹具没有装配 npm 查询边界，新检查在该用例的 lite 测试世界里执行后按「版本不存在」拦下发布——回归由此引入。同轮合回的 BUG-20261212-004 只新增了别的测试文件（其 lint 问题已单独修复），与本回归无关，已排除。

## 根因分析

**失败现场**（单独复跑核实，与登记现象一致）：该文件 15 例 1 败，失败例「发布检查对干净 main 放行且不受 dev 联调影响」断言「干净 main 应检查通过进入二次确认」实际得到「检查未通过」，检查行 `✕ 依赖版本是否存在：1 个变更依赖在 npm 仓库找不到：devDependencies/eslint（9.39.4）…`；同弹窗「main 本地依赖」行为 ✓——旧用例自己要验证的守护没有被破坏。

**E404 的确切来源**（写临时探针 `/tmp/probe-e404-bug008.mjs` 实验验证，探针不进仓库；使用与本仓测试相同的 litenvi-node 1.1.0）：

1. 测试世界里的 `npm` 不是本机 npm。`scripts/tests/lib/lite-board.mjs` 给每个用例世界装配命令集时执行 `t_installNodeCommands()`（lite-board.mjs:136），把 litenvi-node 的 lite-cmd-node 命令集（内含一个 npm 命令）注册进内存命令管理器；lite-child_process 在测试世界内把 spawn/execFile 分派给内存命令，不触网。
2. lite-cmd-node 的 `npm view <包名>@<精确版本> version` 查询的是「随当前内存卷隔离的模拟 npm 仓库」——一个内存 Map，只有在本用例世界里真实执行过 `npm publish` 才会有版本记录（litenvi-node scripts/lite-cmd-node.mjs f_npmRegistryCommand）。该仓库为空，任何查询都回非零：stderr 为 `npm error code E404` + `npm error 找不到版本 <包名>@<版本>`。
3. 探针证据：同一查询在缺省环境、显式注入 `npm_config_registry=http://registry.npm.taobao.org/`、`npm_config_registry=https://registry.npmjs.org/` 三种环境下回包逐字节相同（均 E404，均命中 f_checkDepVersions 的判定正则 `/E404|NOT_FOUND/i`）；调用账本显示命令走内存命令集。登记时的三条待查假设（npm_config_* 注入、镜像同步状态、lite 环境下 execFile 行为）中前两条被排除，第三条坐实——查询从未离开测试进程；宿主 shell 能 `npm view` 到 eslint@9.39.4 与本失败无关（此前「镜像是否同步」的核实对本案不构成影响）。

**为什么 eslint 会被查询**：该用例夹具 f_openPublishFixture 写在 REQ-202613-004 之前，版本记录没有 `merge.baselineMainSha` 字段。f_checkDepVersions 读不到合并前基线时按「main 全部依赖确认」口径回退（REQ-202613-004 已确认规格，安全侧只多不少），main 清单里唯一的依赖 devDependencies/eslint@9.39.4（精确版本声明 → 可查询形态）被列入查询。

**为什么按「版本不存在」拦截**：npm view 非零回包的 stderr 命中 `/E404|NOT_FOUND/i`，f_checkDepVersions 按其已确认规格（SPEC-04）判「版本不存在」，点名 devDependencies/eslint（9.39.4）并拦住发布。这是规格内正确行为，不是实现缺陷——空仓 E404 只是测试世界对「npm 上查不到」的仿真形态。

**影响面核查**（四道固定检查之步骤四，调用链核对）：f_checkDepVersions 仅被发布预检一处调用，无其他使用点。全量测试中断言「检查已全部通过」的只有两处：本单修订对象与 REQ-202613-004 自有用例（dep-versions-req-20261116-003 之外的 dep-versions-req-20261213-004.test.mjs，已打桩 npm view）。其余发布类测试（publish-* / scheduled-release-* / main-full-test-* 等）既不断言整体通过，夹具也没有可查询依赖（file:/link: 形态由既有「main 本地依赖」检查项负责、不进 npm 查询），13:50 全量通过佐证。受影响面就是这一例。

## 方案

**裁决：修订 REQ-20261116-003 既有用例（补 npm view 打桩），不调整 REQ-202613-004 实现。** 理由：

1. REQ-202613-004 的行为符合其已确认规格：查不到按「版本不存在」拦截（SPEC-04）、查询失败按「无法确认」拦截（SPEC-05）。为救旧用例把实现改成「查询失败放行」会削弱一条已确认的发布护栏（E404 也可能是真写错了版本），方向倒置、影响面大。
2. 旧用例的本意——「main 本地依赖」检查对干净 main 放行、不受 dev 联调影响——没有被改变（复跑显示该检查行仍 ✓），被破坏的只是「发布预检不做 npm 查询」这条旧环境假设。按测试写作规则环境边界必须受控：新边界出现后给受影响用例补装配即可，原语义与原断言一字不动。
3. 改动最小且只在测试侧：打桩用的是项目已声明依赖 litenvi-node 的公开测试接口（lite-cmd-mgr `command('npm').t_onRun`），与 REQ-202613-004 自有用例的装配同款；生产源码零改动。

**修订内容**（`scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs`；修订既有条目的用例属跨条目改动，说明由本单承载，不修改 REQ-20261116-003 的条目文档目录）：

- 新增 import：`mgr from 'litenvi-node/lite-cmd-mgr.mjs'`。
- 新增打桩助手 f_stubNpmView(t, responses)：按「包名@版本声明」键回给定结果，未命中键一律回 E404；`t.after(() => npm.t_onRun(null))` 还原，不把桩泄漏给后续用例。默认回 E404 是有意防护：将来若预检在「干净 main」场景多查了任何未打桩依赖，该用例会红，不会静默通过。
- 受影响用例 testPrecheckPassesCleanMainWhileDevKeepsLocalDepForIntegration 补一行打桩：`f_stubNpmView(t, { 'eslint@9.39.4': { status: 0, stdout: '9.39.4\n', stderr: '' } })`，并在其场景注释「输入」里写明打桩依据。
- 文件头注释登记装配约定：测试世界 `npm view` 查内存模拟仓库、空仓回 E404，涉及正式版本依赖的发布预检用例须打桩。

**验证**：修订前该文件 15 例 1 败（失败例与登记现象一致）；修订后 15 例全绿；`npx eslint` 该文件 0 错误 0 警告。

## 复工核验（run-20261213-1016，2026-12-13）

复工进入原工作区（分支 `atb/BUG-20261213-008`，已同步 dev），核对分析轮修订完整在位：文件头装配约定注释、`mgr` import、`f_stubNpmView` 助手（`t.after` 还原、未命中键回 E404）、受影响用例补桩一行及场景注释「输入」说明均在；`git diff dev HEAD -- scripts/lib/` 为空，业务源码零改动。重新执行验证，结果与分析轮一致：

- `npm run lint`：0 错误 0 警告。
- `node --test scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs`：15 例全绿（pass 15 / fail 0）。
- `node --test scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs`：9 例全绿，REQ-202613-004 护栏不弱化（EXPECT-02）。

**开源选型（REQ-20260909-015）**：无新增依赖——打桩复用项目已声明依赖 litenvi-node（dependencies.litenvi-node=1.1.0）的公开测试接口，不引入、不内嵌任何库，不创建 licenses.md。

## 风险与边界

- 本单只改条目文档与一个既有测试文件；业务源码 `scripts/lib/build-publish.mjs`、`scripts/lib/build-dep-versions.mjs` 不动，REQ-202613-004 的规格与实现维持原样。
- 打桩只覆盖本例场景；若后续给本文件新增带正式版本依赖的发布检查用例，须照文件头注释补桩，否则空仓 E404 会让「检查已全部通过」类断言红——这是装配约定，不是缺陷。
- REQ-20261116-003 是已完成条目，其条目文档目录不做修改；修订说明由本单 design.md 与 test-cases.md 承载，人工复核时以本单为准。
