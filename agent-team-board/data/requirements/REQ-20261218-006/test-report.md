# 测试报告 — REQ-20261218-006 技术栈单文件接入：覆盖率运行与覆盖率表提取走栈目录

- 时间：2026-12-18T08:05:04.869Z
- 执行者：zcode-stack-coverage
- 测试框架：Node.js（litenvi v2：ESLint 0 错 0 警 + node:test 关联用例）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-006
- 上报时工作区 HEAD：9e5630fb8c614ecad7b72d3dc20cf44cd39b322d

复工收口轮。主干同步：认领时系统把 fix-timer 合入工作分支，3 个文件冲突（case-coverage.mjs、cron-tasks.mjs、lang-router.mjs）按「两侧都保留、以已合回静态路由设计为准」取并集解决——lang-router 同时保留本单覆盖率方法（extractCoverageTable / coverageRun）与 REQ-20261218-004 的 code-parser 导入；cron-tasks 保留 SPEC-04 经栈对象取用并吸收 i_stackLanguagePattern（本单实现中 i_swiftCoverageArgsOf 已被栈覆盖率运行方法 coverageRun 取代，不保留对已不存在导出的直接 import）；case-coverage 运行范围统一走 i_codeRefJsBlocks 全语言提取（SPEC-02 全部语言引用参与、按引用文件所属栈分组定向运行），删除被其取代的本地逐语言提取 helper。冲突解决经复工会话 git merge --continue 完成主干合并提交 c6fe72a9a（来源与授权口径在条目回复中如实说明），其余提交均由系统收口完成。验证（工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-006，合并提交后内容）：npm run lint 0 错 0 警；本单 4 条登记用例 SC-01～SC-04 全部通过（stack-coverage-req-20261218-006.test.mjs 4/4 ok）；既有用例回归 16/16 全绿（cron-real-two-step 1、cron-rerun-paths 4、cron-rerun-timeout 1、cron-duration-qa-branches 10）。同工作区 3 个 UI 定时测试文件（cron-duration-qa-branches / cron-rerun-paths / cron-rerun-timeout，BUG-20261204-006 / 007 回归面）为上一分析轮按本单 SPEC-03 落地的必要适配（npm 命令对替身改栈命令两段接线、lint 失败 / 截断 / 启动失败注入点改独立段），逐条依据见 test-cases.md「剩余修订面处置结果」与 design.md「分析轮裁定与修订记录」，随本单收口。SC-2S-09 按用户裁定删除（2026-12-18），验证面缺口以 test-cases.md「未覆盖范围」UC-03 如实登记，不虚构覆盖。本轮无新增开发用例，登记面不变。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T08:05:05.339Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-006 · 9e5630fb8c614ecad7b72d3dc20cf44cd39b322d · `npm run lint` · 通过（退出码 0）
- 2026-12-18T08:06:42.898Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-006 · 9e5630fb8c614ecad7b72d3dc20cf44cd39b322d · `node --test --test-name-pattern ^(?:SC-01 只有 TS 引用的条目按 TS 栈定向运行|SC-02 混合语言引用逐栈运行并合并报告|SC-04 无 npm 脚本项目定时覆盖率走栈命令不提 Bug|SC-03 无法识别栈时条目覆盖率明示不支持)$ scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 只有 TS 引用的条目按 TS 栈定向运行
ok 2 - SC-02 混合语言引用逐栈运行并合并报告
ok 3 - SC-03 无法识别栈时条目覆盖率明示不支持
ok 4 - SC-04 无 npm 脚本项目定时覆盖率走栈命令不提 Bug
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T08:06:45.438Z · /Users/adichou/Documents/src/agent-team-board · bfb5fc0b8d6da02b12c6e1dd778919423dec8e7c · `node --test --test-name-pattern ^(?:SC-01 只有 TS 引用的条目按 TS 栈定向运行|SC-02 混合语言引用逐栈运行并合并报告|SC-04 无 npm 脚本项目定时覆盖率走栈命令不提 Bug|SC-03 无法识别栈时条目覆盖率明示不支持)$ scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 只有 TS 引用的条目按 TS 栈定向运行
ok 2 - SC-02 混合语言引用逐栈运行并合并报告
ok 3 - SC-03 无法识别栈时条目覆盖率明示不支持
ok 4 - SC-04 无 npm 脚本项目定时覆盖率走栈命令不提 Bug
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261218-006/1797581105215-286190f8`。
