# 测试报告 — REQ-20261218-010 技术栈单文件接入：更新接入指南、技能文档与随包分发清单

- 时间：2026-12-18T08:25:03.184Z
- 执行者：zcode-stack-support-dist
- 测试框架：Node.js（litenvi v2：ESLint 0 错 0 警 + node:test 关联用例）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-010
- 上报时工作区 HEAD：91bbd6195bdb5b27a6f555aa9133cd94769c249e

静态路由口径复工收口轮。停放遗留：工作区仅本单守护用例文件一处未提交改动，逐项核对与第 2 轮分析处置表一致（期望清单改实际栈目录推导、SC-02/03 静态路由断言面、SC-04 语言目录推导与映射登记），保留沿用；主干同步：认领时工作分支已含最新 fix-timer（0 落后），无冲突。实现：重写接入指南 skills/references/stack-support.md——第一节先讲栈目录新增四步（语言目录栈契约文件 + lang-router.mjs 一行静态导入并在 i_stackOf 的 switch 加一个 case + scripts/atb.mjs 的 f_STACK_ROUTE_LANGUAGES 追加 + 新文件类型在 f_REQUIRED_STACK_METHODS 登记必选方法表）、契约文件三要素（模块导出统一 i_ 前缀、文件私有 f_、接口版本号常量 version）与五条必读规则（接口版本号 / 启动门禁静态核对坏目录不可注入 / 契约测试经路由栈对象断言不直接引用生产 i_ 导出 / 可选与必选方法区别 / 不支持要明示未识别处理），现存四类栈文件类型与必选方法成表；旧「按模块逐处修改」清单整段保留、降级为第九节历史参考；另清除上游合回带入指南的 3 处完整单号（覆盖率节，与打包门禁同口径），顺带修复 fix-timer 上 stack-support-doc-packaging-bug-20261217-006 SC-01 的既有红灯。根 AGENTS.md 与 refine / dev 两边 SKILL.md 路由行复核一致，未改。验证：npm run lint 0 错 0 警（退出码 0）；本单登记用例 4/4 通过（SC-01 / SC-04 护栏绿、SC-02 / SC-03 由登记红灯转绿）；既有守护回归全绿：002 指南守护 12/12、打包守护 2/2、lang-router（002 系）6/6、code-parser（004 系）3/3、plugin-publish 12/12、swift-tech-refs 3/3、package 打包门禁 10/10、eslint.config 32/32、覆盖率 UI（006 系）4/4。工作区补 npm install 后 lang-router / code-parser 用例才可运行（此前因缺 node_modules 环境性失败 9 例，非业务回归）。本轮无新增开发用例，登记面不变。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T08:25:03.658Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-010 · 91bbd6195bdb5b27a6f555aa9133cd94769c249e · `npm run lint` · 通过（退出码 0）
- 2026-12-18T08:26:41.161Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-010 · 91bbd6195bdb5b27a6f555aa9133cd94769c249e · `node --test --test-name-pattern ^(?:SC-02 指南按新结构先讲栈目录要新增哪些文件|SC-04 栈语言清单与两份技术栈技能文档互相核对|SC-01 分发包包含栈目录全部文件与技术栈文档|SC-03 指南写明栈文件契约必读规则)$ scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分发包包含栈目录全部文件与技术栈文档
ok 2 - SC-02 指南按新结构先讲栈目录要新增哪些文件
ok 3 - SC-03 指南写明栈文件契约必读规则
ok 4 - SC-04 栈语言清单与两份技术栈技能文档互相核对
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T08:26:42.118Z · /Users/adichou/Documents/src/agent-team-board · 0d3cd3c60140c98d6e0e72fc4d9e64b88116a23a · `node --test --test-name-pattern ^(?:SC-02 指南按新结构先讲栈目录要新增哪些文件|SC-04 栈语言清单与两份技术栈技能文档互相核对|SC-01 分发包包含栈目录全部文件与技术栈文档|SC-03 指南写明栈文件契约必读规则)$ scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分发包包含栈目录全部文件与技术栈文档
ok 2 - SC-02 指南按新结构先讲栈目录要新增哪些文件
ok 3 - SC-03 指南写明栈文件契约必读规则
ok 4 - SC-04 栈语言清单与两份技术栈技能文档互相核对
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261218-010/1797582303543-dda7aae2`。
