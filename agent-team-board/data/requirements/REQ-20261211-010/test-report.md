# 测试报告 — REQ-20261211-010 技能重组：atb-req / atb-refine / atb-dev，分析与开发按 1.0 / 2.0 和技术栈分文件，重写描述入口词，自研规则移出插件

- 时间：2026-12-12T05:59:59.509Z
- 执行者：zcode-dev-batch1212b
- 测试框架：node --test（mock agent 驱动真实 atb 入口 + 交付物核对）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-010
- 上报时工作区 HEAD：13b136cde87d3af6c751b3a62487214b3c352d1c

技能重组完成（复核上报轮，实现此前已入库条目分支）：skills/ 重组为 atb-req（SKILL/closeout/batch/atb-test-writing）、atb-refine 与 atb-dev（SKILL/core/v1/v2/tech/node+swift）、references/ 五份共用文档（新增 test-writing.md 与条件化 access-levels.md）；旧三目录与悬空软链接删除。litenvi-policy 提示词只给判定结果+技术栈+v1/v2/tech 路径、删除内联策略；batch.mjs 快照真源改 atb-req/batch.md；skills-check 检测纳入 references/ 且保留散落排除；req/bug/dev/board 四命令对接 atb-req 并清除「确认完成/驳回完成/拖拽换列」等已下线表述；AGENTS 双语瘦身指向 atb-req；三条 description 按 SPEC-15 重写。三个守护测试文件按 lint 规则（守护文件名=技能目录名）随实现改名（atb-req/atb-refine/atb-dev.test.mjs），经分析收口轮逐字核对：正文差异只来自迁移、断言无删改放宽（litenvi-dev 侧按影响表净增入口路由断言）。验证：12 登记用例 + 既有 90 例 + 守护 11 例全绿，npm run lint 0 错。需求类无引入来源。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-12T06:00:02.608Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-010 · 13b136cde87d3af6c751b3a62487214b3c352d1c · `npm run lint` · 通过（退出码 0）
- 2026-12-12T06:01:30.680Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261211-010 · 13b136cde87d3af6c751b3a62487214b3c352d1c · `node --test --test-name-pattern ^(?:SC-01 三技能改名并同步引用|SC-02 目录结构与技术栈文件就位|SC-12 提示词按判定给技能文件路径|SC-03 atb-req 承载流程规则与入口路由|SC-06 通用技能预留扩展指引|SC-04 v1V2Core 按模式分文件|SC-05 references 条件表述与测试规范抽取|SC-07 描述覆盖入口说法|SC-08 过时表述按现状修正|SC-09 批量文档分态且去除旧口径|SC-10 清理悬空软链接与兼容句|SC-13 技能核对检测覆盖 references 目录)$ scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 三技能改名并同步引用
ok 2 - SC-02 目录结构与技术栈文件就位
ok 3 - SC-03 atb-req 承载流程规则与入口路由
ok 4 - SC-04 v1V2Core 按模式分文件
ok 5 - SC-05 references 条件表述与测试规范抽取
ok 6 - SC-06 通用技能预留扩展指引
ok 7 - SC-07 描述覆盖入口说法
ok 8 - SC-08 过时表述按现状修正
ok 9 - SC-09 批量文档分态且去除旧口径
ok 10 - SC-10 清理悬空软链接与兼容句
ok 11 - SC-12 提示词按判定给技能文件路径
ok 12 - SC-13 技能核对检测覆盖 references 目录
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-12T06:01:31.712Z · /Users/adichou/Documents/src/agent-team-board · 7759efc2d36c7360cc6f69d0b3ce579b2d3a0030 · `node --test --test-name-pattern ^(?:SC-01 三技能改名并同步引用|SC-02 目录结构与技术栈文件就位|SC-12 提示词按判定给技能文件路径|SC-03 atb-req 承载流程规则与入口路由|SC-06 通用技能预留扩展指引|SC-04 v1V2Core 按模式分文件|SC-05 references 条件表述与测试规范抽取|SC-07 描述覆盖入口说法|SC-08 过时表述按现状修正|SC-09 批量文档分态且去除旧口径|SC-10 清理悬空软链接与兼容句|SC-13 技能核对检测覆盖 references 目录)$ scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs` · 失败（退出码 1）

````text
ok 1 - SC-01 三技能改名并同步引用
ok 2 - SC-02 目录结构与技术栈文件就位
ok 3 - SC-03 atb-req 承载流程规则与入口路由
ok 4 - SC-04 v1V2Core 按模式分文件
ok 5 - SC-05 references 条件表述与测试规范抽取
ok 6 - SC-06 通用技能预留扩展指引
ok 7 - SC-07 描述覆盖入口说法
not ok 8 - SC-08 过时表述按现状修正
ok 9 - SC-09 批量文档分态且去除旧口径
ok 10 - SC-10 清理悬空软链接与兼容句
ok 11 - SC-12 提示词按判定给技能文件路径
ok 12 - SC-13 技能核对检测覆盖 references 目录
````


已合回，复验失败：关联用例未通过（1 条）：SC-08 过时表述按现状修正；'AGENTS.md 应指向 skills/atb-req/SKILL.md'

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261211-010/1797055202488-d00a0077`。
