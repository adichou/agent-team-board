# BUG-20261223-004 REQ-20261215-007 关联用例 SC-01/SC-02 在 dev 全量失败：夹具被 no-undeclared-entry-in-test 与 no-invalid-test-assertions 拦截，四要素诊断不可达

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-23T11:37:54.372Z

## 现象

dev 全量测试有 2 例稳定失败（2026-12-23 实测 2537 例中败 2 例，重跑 2 轮结果相同）：REQ-20261215-007 的 SC-01 与 SC-02，位于 `scripts/tests/config/eslint.config.test.mjs`（登记时第 1532 行与第 1560 行）。

这两个用例的检查方式是：把一段「测试文件样例」文字交给真实 lint，然后断言「四要素规则应当报错」。失败时的实际情况是：拿回的诊断里**没有** `atb/no-missing-test-comment`（四要素规则）的任何报错，只有另外两条规则的报错：

- `atb/no-undeclared-entry-in-test`：「config 分区只能测试已登记的……文件名须采用对应的约定守护名」；
- `atb/no-invalid-test-assertions`：「明显恒真断言不能验证业务结果」（样例里写的是 `assert.ok(true, …)`）。

证据：agent-team-board/runtime/dispatch/fulltest-2026-12-23T11-33-58-104Z.log。

## 已知线索（2026-12-24 补充，尚未查清的部分如实标注）

- **规则来源**：这两条报错的规则来自 atb-eslint-plugin，是 REQ-20261215-007 分析之后插件新增或加强的。本仓经本地依赖链接使用插件的 dev 源码，新规则即时生效。
- **第一条报错的来源已定位**：用例的辅助函数 `f_lintFourElementFixture` 把样例交给 lint 时，写死的路径是 `scripts/tests/config/four-element-comment-fixture.test.mjs`——落在 config 分区、又是旧的 `.test.mjs` 命名，所以被入口规则判为「文件名不是约定的守护名」。这个路径是写死的，BUG-20261222-008 改真实测试文件的名字不会让它消失，要由本单处理。
- **未查清**：四要素规则为什么对「缺输入、缺预期」的样例完全没有报错。已确认的事实只是「实际诊断里没有它」；是样例路径让该规则没有生效，还是别的原因，需要实施者用真实 lint 逐项验证，不要预设结论。
- **与 BUG-20261222-008 的先后**：本单排在它之后，详见下一节「修改顺序」。

## 修改顺序（2026-12-24 约定）

相关的是三条单：BUG-20261222-008、本单（BUG-20261223-004）、REQ-20261215-007（已合入，合回后复验未过、清理停在半途）。顺序固定为三步，不并行：

1. **第一步：BUG-20261222-008 先做、先合回**（不由本单做）。它把 config 分区测试文件改成统一命名（本单所在的 `eslint.config.test.mjs` 会改名为 `eslint.config-core-test.mjs`），并把 dev 上 22 个 lint 错误清零。dev 的 lint 是红的时，本单既过不了分析阶段的 lint 核验，也过不了合回前验证。
2. **第二步：008 合回后，人工接受本单并移入计划，再由 Agent 分析和修复。** 本单在改名后的文件 `eslint.config-core-test.mjs` 上改；分析前先确认 008 已合回（`atb commit log BUG-20261222-008` 能查到合回提交，且 dev 上 `npm run lint` 退出码为 0）。008 的实施者不会代修本单的问题——它不改 REQ-20261215-007 的 SC-01、SC-02，也不改 `f_lintFourElementFixture` 里样例的写死路径。
3. **第三步：本单合回后，处理 REQ-20261215-007 的挂起。** 在任务页「待人工确认」对 REQ-20261215-007 点「重新核验」，通过后点「确认并继续」，它停在半途的工作区清理才会完成。这一步是人工操作，Agent 不代点。

对分析与实施者的提醒：008 合回会改变本单的复现位置和诊断结果（文件改名、第一条入口规则报错对真实文件不再出现），「已知线索」写的是 008 合回之前的现象；动手前先在当时的 dev 上重新复跑一次，以实际诊断为准。

## 复现步骤

1. 在 dev 主仓执行 `node --test scripts/tests/config/eslint.config.test.mjs`（BUG-20261222-008 合回后文件名改为 `eslint.config-core-test.mjs`）。
2. 观察 `REQ-20261215-007 SC-01` 与 `SC-02` 两例：断言失败的诊断文本里列出了实际拿到的全部诊断。

## 期望行为

- EXPECT-01 两个用例重新真实验证四要素规则：缺「输入」「预期」的样例得到 error 级的 `atb/no-missing-test-comment` 诊断并点名缺项；四要素齐备的样例零诊断；只把标注写在用例体里的样例照报缺项。
- EXPECT-02 用例的输入样例自身符合现行 lint 规则：不再被 `atb/no-undeclared-entry-in-test` 与 `atb/no-invalid-test-assertions` 报错。调整样例时不得删改两个用例的断言意图，也不得靠关闭规则或添加忽略项换取通过。
- EXPECT-03 dev 全量测试中这两个用例通过；REQ-20261215-007 合回后遗留的复验重新核验能够通过。
