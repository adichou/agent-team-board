# BUG-20261214-002 dev 已提交的 project-scope-ui-bug-20261212-004 测试文件缺 document 全局声明，干净检出 npm run lint 报 no-undef

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-13T18:24:27.116Z

一句话结论：BUG-20261212-004 的测试提交向 dev 带入了一个在浏览器回调里使用 `document` 的测试文件，但没带它的全局声明，导致任何干净检出上 `npm run lint` 都失败。修复就是把这个名字的声明补上（改动一处），让 lint 恢复全绿且检查能力不变弱。

## 问题现象

干净检出 dev 分支后执行全量静态检查（`npm run lint`，即 `eslint . --max-warnings 0`）失败，退出码 1，唯一一条诊断是：

```text
scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs
  115:16  error  'document' is not defined  no-undef
```

已确认的事实（2026-12-14 在 BUG-20261214-002 条目工作区、dev 同版本文件+同配置下实测复现）：

- 该文件由 BUG-20261212-004 的测试提交 ee88776d（2026-12-13）带入 dev。第 115 行位于 `page.waitForFunction(...)` 的回调里，这段回调在浏览器页面内执行、实际使用浏览器全局 `document`。报错的原因是该文件既没有文件级 `/* global */` 声明，也没有在 eslint.config.mjs 登记逐文件 globals，于是被 no-undef（error 级）拦下。同文件 `page.evaluate` 回调里用到的 `localStorage` 不报错，是因为它已在测试目录的默认全局集里（实测该文件生效配置声明了 143 个全局，含 `localStorage`、不含 `document`）——缺口只有 `document` 这一个名字。
- 同构姊妹文件 project-scope-ui-bug-20261211-002.test.mjs（BUG-20261211-002）当时已在 eslint.config.mjs 登记 `document: 'readonly'`，20261212-004 的新文件漏了这一步（详见 design.md 根因分析）。
- 影响面：任何干净检出（CI、其他条目的工作区、发布前 main 全量检查）执行 `npm run lint` 都会失败——REQ-20261214-002 在条目工作区开发收尾验证时即因此受阻，这是本单的发现场景。运行 `npm test` 不受影响：`document` 只在浏览器回调内使用，Node 侧执行测试不需要该全局。
- 全仓范围核查：当前 `npm run lint` 全仓仅此一条诊断，其他文件没有同类「用了浏览器全局未声明」的缺口。
- 主仓工作树当前有一份未提交的同文件本地修复（文件级 `/* global document */` 声明，注释里写明沿用 BUG-20261212-009 登记口径），加上该改动后 lint 通过；该修复属他人进行中工作，本单未触碰，两种修复方案的取舍见 design.md。

## 复现步骤

1. 准备环境：干净检出本仓库 dev 分支（含 BUG-20261212-004 提交 ee88776d 带入的文件版本），工作树无本地未提交改动；依赖已安装（node_modules 与 package-lock.json 一致）。
2. 在仓库根执行 `npm run lint`（即 `eslint . --max-warnings 0`）。
3. 记录出现问题的位置及结果：命令报 `scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs  115:16  error  'document' is not defined  no-undef`，共 1 error 0 warning，退出码 1。（已复现：2026-12-14 在本单条目工作区按上述步骤实测，结果与此一致。）

## 预期行为

### EXPECT-01 干净检出 lint 通过，浏览器回调的 document 用法放行

修复后，在同样的干净检出上重新执行 `npm run lint`：0 错误 0 警告，退出码 0。涉事文件第 115 行 `waitForFunction` 回调里的浏览器全局 `document` 不再被报 no-undef。声明方式不限（在 eslint.config.mjs 登记逐文件 globals，或在文件内加 `/* global document */`），由开发按 design.md 的方案取舍实现；除此之外的文件内容不改。

### EXPECT-02 修复不弱化 no-undef 检查

修复只补「实际使用的全局名字」的声明，不得换走检查能力：

- 涉事文件的生效配置里 no-undef 仍为 error 级——不得关闭规则、不得缩小扫描范围。
- 涉事文件不得出现针对 no-undef 的 eslint-disable 豁免注释（全仓已有守护用例 scripts/tests/config/eslint.config.test.mjs SC-4.3 逐文件核对，本条是该守护对本单修复的适用约束）。
- 声明只放行 `document` 这一个名字：修复后该文件里其他未声明的名字（例如拼错的 `documment`）仍会被 no-undef 以 error 报出。

### 界面展示

不涉及界面改动：本单只补测试文件的 ESLint 全局声明（改声明登记或文件内注释，二选一见 design.md），不改任何界面布局、控件、样式与文案。涉事文件虽是浏览器看板测试用例，但本单改动只影响静态检查结果，不改变看板的页面呈现与交互行为，无需可交互演示文件。

### 验收标准

- EXPECT-01：干净检出执行 `npm run lint`，退出码 0，零错误零警告；对涉事文件的真实引擎检查零诊断（验收用例见 test-cases.md SC-01，当前红灯、修复后转绿）。
- EXPECT-02：涉事文件生效配置 no-undef 仍为 error（SC-01 伴随断言核验）；文件内无 no-undef 豁免注释（既有 SC-4.3 守护核验）。
- dev 分支合入后，REQ-20261214-002 等条目工作区的收尾 lint 验证不再因本文件受阻。
