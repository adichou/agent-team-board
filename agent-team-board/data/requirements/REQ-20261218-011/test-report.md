# 测试报告 — REQ-20261218-011 技术栈单文件接入：栈目录改为静态路由，取消动态加载

- 时间：2026-12-18T03:26:00.994Z
- 执行者：zcode-static-stack-router
- 测试框架：Node.js 原生 node:test + ESLint（litenvi v2：lint 静态扫描 + 本单关联用例）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-011
- 上报时工作区 HEAD：0afafef9a86da9b8fc1102dc359282c2c8b17297

栈目录改为静态路由，取消动态加载：lang-router.mjs 静态导入 js/ts/swift 三份 lintest-info 并按语言 switch 分发（i_stackOf 返回裸名方法栈对象），识别函数改 i_getLanguages/i_getLanguage；三个契约文件导出统一 i_ 前缀；删除 load-stack-support.mjs（含 2 行人工特批行内豁免）与 registry.mjs；package.json 移除 exports 段；启动门禁改在命令入口经 i_stackOf 按静态路由表逐语言核对 version 与必选方法（lintest-info 六必选、lint 可选）；litenvi-policy 引用同步（未识别判定按 002 SPEC-08 走 i_getLanguage），识别规则与提示文字不变。受影响 18 例已确认用例按分析轮处置表执行（修订 6、作废删 6、转移删 6），开发未新增用例。验证：npm run lint 0 错 0 警；lang-router 用例 6/6 绿（经真实 atb loop prompt CLI 断言）；package.test.mjs 9 绿 1 红——SC-06-01 转绿，唯一红灯 SC-PACK-01 为基线既有失败（BUG-20261218-003，打包 skills 文档出现完整单号，与本单无关）。与方案偏差：门禁核对循环放命令入口而非 lang-router（atb/no-unused-exports 要求 i_stackOf 有跨文件生产消费方），已记入 design.md 实施记录。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T03:26:01.406Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-011 · 0afafef9a86da9b8fc1102dc359282c2c8b17297 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T03:28:54.531Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-011 · 0afafef9a86da9b8fc1102dc359282c2c8b17297 · `node --test --test-name-pattern ^(?:SC-06-01 清单不声明 exports 入口面)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06-01 清单不声明 exports 入口面
````


## 合回后复验

- 2026-12-18T03:28:55.184Z · /Users/adichou/Documents/src/agent-team-board · 09faf21506c30e809de0ab68deeb759d22c9280d · `npm install` · 通过（退出码 0）

- 2026-12-18T03:28:55.799Z · /Users/adichou/Documents/src/agent-team-board · 09faf21506c30e809de0ab68deeb759d22c9280d · `node --test --test-name-pattern ^(?:SC-06-01 清单不声明 exports 入口面)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06-01 清单不声明 exports 入口面
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261218-011/1797564361317-8607cb38`。
