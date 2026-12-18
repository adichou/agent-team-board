# BUG-20261218-011 JS 用例（.mjs/.js）逐用例运行不带项目 test 脚本的 TypeScript 加载器，与 npm test 口径不一致导致合回前验证误报

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T01:29:41.426Z

## 现象

## 现象

合回前验证逐条运行关联用例时，.test.mjs / .test.js 文件里的用例固定用裸 `node --test --test-name-pattern` 执行；.test.ts 才按 TS 运行器装配（任务设置 tsTestCommand 或清单声明 tsx 时的 `node --import tsx --test`）。项目自己的 test 脚本若对所有测试文件统一带加载器（如 `node --import tsx --test tests/**/*.test.ts tests/**/*.test.mjs`），两者口径就不一致：JS 用例只要在执行中间接触发加载 .ts 文件，单独运行就失败，而同一用例经 npm test 或开发子代理带 --import tsx 运行是绿的。结果是上报通过的条目在合回前验证被稳定拦截，重试无效。

## 实测（idiom-defense，2026-12-18，BUG-20261217-002 合回）

- 失败用例：tests/ui/diagnostics-prod.test.mjs 的「正式构建不暴露诊断入口（serve /diagnostics.html 404）」。
- 系统验证命令（verification/BUG-20261217-002/1797557014855-fe7dca49/0004.json）：`node --test --test-name-pattern ^(?:…)$ tests/ui/diagnostics-prod.test.mjs`，没有 --import tsx。
- 报错：`TypeError [ERR_UNKNOWN_FILE_EXTENSION]: Unknown file extension ".ts\“ for …/scripts/serve-preview.ts`。原因是 litenvi-node 的虚拟 node 在宿主进程内 import 执行项目 bin，bin 是带 strip-types shebang 的 .ts，宿主 node v22.12.0 默认不能加载。
- 开发子代理用 `node --import tsx --test tests/ui/diagnostics-prod.test.mjs` 跑同一提交的同一用例：ok 1。两次系统验证（revision e3d4ab5、0a7779b）与子代理运行之间只有 test-report.md 的 doc 提交差异，被测代码相同。
- 该条目其余 27 例关联用例不经宿主加载 .ts，均通过。

## 复现步骤

1. 项目 test 脚本对 .mjs 与 .ts 测试统一使用 TypeScript 加载器。
2. 写一个 .test.mjs 用例，执行过程中会在当前进程里 import 一个 .ts 文件（或经会这样做的依赖）。
3. npm test 通过；把该用例登记到条目，上报后合回。
4. 合回前验证对该用例报 ERR_UNKNOWN_FILE_EXTENSION，合回失败；atb run autocommit 重试同样失败。

## 期望行为

- 逐用例运行的加载器口径与项目实际 test 脚本一致，而不是只看测试文件自身的扩展名。可选方向（以实现时的设计为准）：
  - .mjs / .js 用例在项目 test 脚本声明了加载器（如 --import tsx）时，同样前置该加载器；
  - 或提供任务设置让项目显式声明 JS 用例的运行器；
  - 或至少在因加载器缺失失败时，明确提示「逐用例运行未带项目 test 脚本的加载器」，而不是把它当作用例失败。
- 不改变 TAP 判定口径与 --test-name-pattern 精确匹配。

## 影响面

- scripts/lib/case-run.mjs 的 i_runCase：非 .ts 分支固定 `['--test', '--test-name-pattern', pattern]`。
- 同一口径的合回前/合回后关联用例复测入口（scripts/lib/worktree-verification.mjs 及其调用方）。

## 关联

- 同仓库 BUG-20261218-005：合回后依赖安装冲掉本地调试链接。本单与它无依赖关系。

## 复现步骤

1.

## 期望行为
