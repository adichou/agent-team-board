# 测试用例 — BUG-20261218-011 JS 用例逐用例运行不带项目 test 脚本的 TypeScript 加载器

## 用例统计

- 总数：2 条登记红灯用例（SC-01、SC-02），对应 EXPECT-01 / EXPECT-02 各 1 条；EXPECT-03 为兼容边界（现状已满足、无新增行为），豁免专用用例（理由见其条目内说明）。
- 涉及测试文件与方法：
  - scripts/tests/ui/requirements/js-loader-case-run-bug-20261218-011.test.mjs · testJsCaseRunCarriesProjectLoader（SC-01，看板单用例运行入口 POST /api/testing/case-run，覆盖 scripts/lib/case-run.mjs i_runCase 非 .ts 分支）
  - scripts/tests/bin/tasks/js-loader-closeout-bug-20261218-011.test.mjs · testCloseoutRunsJsCaseWithProjectLoader（SC-02，loop mergeback 合回前验证链路，覆盖 scripts/lib/worktree-verification.mjs i_runCloseoutChecks / i_runCloseoutChecksAsync 的 files 组）
- 观测方式：两条用例都在 lite 假世界驱动真实生产链路（页面 + 前后端 / Agent 宿主终端完整执行 atb.mjs），node 在外部命令边界承接（mgr.command('node').t_onRun），命令账本（argv、cwd）作运行器装配的独立观测面；替身回包按真实 node v22 行为模拟——命令带 TS 加载器（--import）回用例级 TAP ok 行 + 退出码 0，缺加载器回 ERR_UNKNOWN_FILE_EXTENSION（退出码 1、只有文件级 not ok 行），与本单 README「最小复现实测」一致。替身不模拟 ATB 任何业务逻辑，命令形态本身是被测行为。
- 当前红绿结果（2026-12-18，本工作区实测）：
  - SC-01：红灯（`node --test scripts/tests/ui/requirements/js-loader-case-run-bug-20261218-011.test.mjs` 退出码 1）——失败于「应与 npm test 口径一致判通过」断言，实际命令 `node --test --test-name-pattern ^间接加载TS支持文件的用例$ /mock/project/tests/unit/api.test.mjs` 缺加载器、回包 ERR_UNKNOWN_FILE_EXTENSION、passed=false。红灯来自真实缺陷（命令缺加载器），非环境装配问题。
  - SC-02：红灯（`node --test scripts/tests/bin/tasks/js-loader-closeout-bug-20261218-011.test.mjs` 退出码 1）——失败于「不应有合回失败条目」断言，实际结果 merged=0 / failed=1、原因「合回前验证失败：关联用例未通过（1 条）：tests/unit/sample.test.mjs」，与本单实测事故（BUG-20261217-002 合回被误拦）同型。红灯来自真实缺陷，非环境装配问题。
- 用例影响：全部为新增用例，无既有用例修订。既有用例反查结论：现行 scripts/tests 下没有任何夹具播种了带加载器的 test 脚本，ATB 本体自身 test 脚本为裸 `node --test` 形态，修复的兼容边界（EXPECT-03）保证既有用例不受影响；受同一缺陷影响的其余使用点（confirm-store.mjs 确认复验、test-rerun.mjs / cron-tasks.mjs 重跑、refine-verification.mjs 红灯核验、stack-support/js/lintest-info.mjs 栈模板）以影响面清单（README「影响面」节）交开发统一收敛，验收口径见 README「验收说明」，本单不逐一新增登记用例。

## 具体用例

### EXPECT-01 单用例运行与项目 test 脚本口径一致

#### 正常流程

##### SC-01 项目 test 脚本统一声明 TS 加载器时，看板单用例运行前置同一加载器并判通过

- 对应预期行为：EXPECT-01（修复后应发生什么）。
- 前置数据：受管项目 package.json 的 test 脚本为 `node --import tsx --test "tests/**/*.test.ts" "tests/**/*.test.mjs"`（npm test 口径统一带加载器）、devDependencies 声明 tsx；tests/unit/api.test.mjs 顶部 import '../support/config.ts'（.ts 支持文件带 interface 与类型标注，裸 node 不能加载）；用例登记在条目用例文档（code-ref-js）。
- 真实入口操作：POST /api/testing/case-run（页面测试卡「运行」同一接口）单跑登记的具名用例。
- 明确预期：运行真实完成且判定通过（与 npm test 结论一致）；node 账本恰一次调用，argv 为 `node --import tsx --test --test-name-pattern ^<用例名>$ <文件绝对路径>`（加载器来源以实现设计为准，本用例只约束最终命令形态与判定结论），保留精确匹配过滤、项目根执行；退出码按真实执行回传。
- 独立观测：命令账本（argv、cwd）与返回 JSON（passed、exitCode）互相印证；替身仅在命令带加载器时回 ok，判定通过必须来自命令形态正确。
- 实际文件/方法：scripts/tests/ui/requirements/js-loader-case-run-bug-20261218-011.test.mjs · testJsCaseRunCarriesProjectLoader。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/js-loader-case-run-bug-20261218-011.test.mjs",
  "method": "testJsCaseRunCarriesProjectLoader"
}
```

### EXPECT-02 合回前验证 / 合回后复验同口径

#### 正常流程

##### SC-02 合回前验证对登记 .mjs 关联用例按项目口径带加载器执行，合回不被误拦

- 对应预期行为：EXPECT-02。
- 前置数据：项目 package.json 同 SC-01 形态（test 脚本统一带 TS 加载器、声明 tsx）并基线入库；tests/unit/sample.test.mjs 间接 import .ts 支持文件；条目用例文档登记该 .mjs 引用。
- 真实入口操作：模拟 Agent 经宿主终端工具完整执行 atb.mjs（loop next → claim → 写登记 → report → run receipt，并发模式回执登记待合回），loop mergeback 串行合回时合回前验证真实发起（npm test 能通过的同一提交）。
- 明确预期：串行合回完成、无失败条目（merged=1、failed=0）；登记的 .mjs 关联用例按 `node --import tsx --test --test-name-pattern …` 形态执行，保留过滤参数、在条目工作区根执行（合回前验证按收口既有设计在工作区运行登记用例）。
- 独立观测：node 命令账本（argv、cwd）与 mergeback 返回（merged / failed / 原因）互相印证；替身仅在命令带加载器时回 ok，合回完成必须来自命令形态正确。
- 实际文件/方法：scripts/tests/bin/tasks/js-loader-closeout-bug-20261218-011.test.mjs · testCloseoutRunsJsCaseWithProjectLoader。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/js-loader-closeout-bug-20261218-011.test.mjs",
  "method": "testCloseoutRunsJsCaseWithProjectLoader"
}
```

### EXPECT-03 兼容边界：推导不出来时维持既有裸形态

豁免专用用例：本条是兼容边界而非新增行为——清单没有 test 脚本、脚本非可安全映射的 node --test 形态或未声明加载器时，JS 用例维持既有裸 `node --test` 口径（现状已满足）；反查确认现行全部测试夹具与 ATB 本体自身 test 脚本都落在该边界内、不受修复影响（依据见统计节反查结论与 README 影响面），无新断言可写，不为凑数登记用例。
