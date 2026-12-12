# 测试报告 — REQ-20261211-011 支持用户项目对 ATB 技能的扩展

- 时间：2026-12-12T06:22:31.444Z
- 执行者：zcode-dev-batch1212b
- 测试框架：node --test（模拟 npm pack 分发入口 + 真实仓库交付物核对）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-011
- 上报时工作区 HEAD：38ceff66faaa6f0f833e7a6de9d2194d72084780

见条目 test-report.md（本轮为分析收口轮后的复上报，验证与摘要同 run-20261212-965 首次上报口径）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T08:20:51.439Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-011 · 7c6cdf87ed955101197c06672787db21bc1f3d3d · `npm run lint` · 通过（退出码 0）
- 2026-12-12T08:22:25.402Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-011 · 7c6cdf87ed955101197c06672787db21bc1f3d3d · `node --test --test-name-pattern ^(?:SC-03 扩展技能落地仓库且 ATB 专属锚点齐全|SC-01 发布清单须把扩展技能目录排除在包外|SC-02 分发包不含 ATB 专属测试规范与扩展目录)$ scripts/tests/bin/commands/skill-ext-req-20261211-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 发布清单须把扩展技能目录排除在包外
ok 2 - SC-02 分发包不含 ATB 专属测试规范与扩展目录
ok 3 - SC-03 扩展技能落地仓库且 ATB 专属锚点齐全
````

- 2026-12-12T08:22:25.729Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-011 · 7c6cdf87ed955101197c06672787db21bc1f3d3d · `node --test --test-name-pattern ^(?:SC-04 分发包无迁出断链且扩展文档链接在仓库内有效|SC-01 ATB 测试规范真源唯一且位于扩展技能目录|SC-05 仓库旧路径不再保留测试规范正文|SC-03 通用分析指引不再指向 ATB 专属测试规范|SC-02 开发薄入口技能有指向测试规范的可用入口)$ scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 ATB 测试规范真源唯一且位于扩展技能目录
ok 2 - SC-02 开发薄入口技能有指向测试规范的可用入口
ok 3 - SC-03 通用分析指引不再指向 ATB 专属测试规范
ok 4 - SC-04 分发包无迁出断链且扩展文档链接在仓库内有效
ok 5 - SC-05 仓库旧路径不再保留测试规范正文
````

- 2026-12-12T08:22:26.282Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-011 · 7c6cdf87ed955101197c06672787db21bc1f3d3d · `node --test --test-name-pattern ^(?:SC-06 本体专属测试要求迁至扩展技能且不再随包分发|SC-03 通用规范提供 node:test 与 Swift @Test 双语言示例|SC-04 通用入口链接到同一份通用规范且不再指向 ATB 专属文件)$ scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 通用规范提供 node:test 与 Swift @Test 双语言示例
ok 2 - SC-04 通用入口链接到同一份通用规范且不再指向 ATB 专属文件
ok 3 - SC-06 本体专属测试要求迁至扩展技能且不再随包分发
````


## 合回后复验

- 2026-12-12T08:22:27.099Z · /Users/adichou/Documents/src/agent-team-board · 5e114ad838b14cdef0b4b4048dbddd5e3b48994d · `npm install` · 通过（退出码 0）

- 2026-12-12T08:24:28.027Z · /Users/adichou/Documents/src/agent-team-board · 954f004c06a2c52b9da677ec799fd080891d542c · `npm run lint` · 通过（退出码 0）
- 2026-12-12T08:26:00.948Z · /Users/adichou/Documents/src/agent-team-board · 954f004c06a2c52b9da677ec799fd080891d542c · `node --test --test-name-pattern ^(?:SC-03 扩展技能落地仓库且 ATB 专属锚点齐全|SC-01 发布清单须把扩展技能目录排除在包外|SC-02 分发包不含 ATB 专属测试规范与扩展目录)$ scripts/tests/bin/commands/skill-ext-req-20261211-011.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 发布清单须把扩展技能目录排除在包外
ok 2 - SC-02 分发包不含 ATB 专属测试规范与扩展目录
ok 3 - SC-03 扩展技能落地仓库且 ATB 专属锚点齐全
````

- 2026-12-12T08:26:02.198Z · /Users/adichou/Documents/src/agent-team-board · 954f004c06a2c52b9da677ec799fd080891d542c · `node --test --test-name-pattern ^(?:SC-04 分发包无迁出断链且扩展文档链接在仓库内有效|SC-01 ATB 测试规范真源唯一且位于扩展技能目录|SC-05 仓库旧路径不再保留测试规范正文|SC-03 通用分析指引不再指向 ATB 专属测试规范|SC-02 开发薄入口技能有指向测试规范的可用入口)$ scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 ATB 测试规范真源唯一且位于扩展技能目录
ok 2 - SC-02 开发薄入口技能有指向测试规范的可用入口
ok 3 - SC-03 通用分析指引不再指向 ATB 专属测试规范
ok 4 - SC-04 分发包无迁出断链且扩展文档链接在仓库内有效
ok 5 - SC-05 仓库旧路径不再保留测试规范正文
````

- 2026-12-12T08:26:04.909Z · /Users/adichou/Documents/src/agent-team-board · 954f004c06a2c52b9da677ec799fd080891d542c · `node --test --test-name-pattern ^(?:SC-06 本体专属测试要求迁至扩展技能且不再随包分发|SC-03 通用规范提供 node:test 与 Swift @Test 双语言示例|SC-04 通用入口链接到同一份通用规范且不再指向 ATB 专属文件)$ scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 通用规范提供 node:test 与 Swift @Test 双语言示例
ok 2 - SC-04 通用入口链接到同一份通用规范且不再指向 ATB 专属文件
ok 3 - SC-06 本体专属测试要求迁至扩展技能且不再随包分发
````


已合回，代码检视失败：复验期间 dev 已前进（本次选定 954f004c06a2c52b9da677ec799fd080891d542c，现为 72902d4bfbbc1dfc2242cb15dd604f1eeceb87c6），本次结果作废，请重新选定版本后再复验

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261211-011/1797063651281-b170f4af`。
