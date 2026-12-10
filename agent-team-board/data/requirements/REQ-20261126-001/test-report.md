# 测试报告 — REQ-20261126-001 统一的 atb 插件发布命令，支持版本号

- 时间：2026-11-27T19:38:26.144Z
- 执行者：zcode-batch-137-6
- 测试框架：node:test + ESLint 9
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261126-001
- 上报时工作区 HEAD：1f23858609413d3cc3bc9a6c7b06198a09376cb8

统一 npm 包交付（SPEC-01..05）：package.json 版本对齐三宿主清单 0.3.15，新增 .claude-plugin/plugin.json 与 hooks/claude.json（Claude Code 清单与 PreToolUse 守卫钩子），files 白名单按 SPEC-04 收录/排除，运行依赖 litenvi-node 改 registry 0.1.0（锁保留本地 link，实测 npm install 保留开发机源码链接）；删除 atb pack 与 atb cli 命令分支及 plugin-pack.mjs 实现，USAGE 与中英 README 指引改 npm pack/install/uninstall。SC-NPM-01..05 红转绿（5 例），迁移护栏 6 例与 cli-bin 4 例通过，lint 通过（按规则补 claude.test.mjs 守护）。处置：认领同步 dev 的 3 个 DU 冲突按确认规格保留删除并结束合并；主仓库三份本条目早期分析稿经快照留档（runs/run-20261128-522/pre-closeout-snapshots）后恢复 HEAD 由收口提交终版；新登记 BUG-20261128-001（SC-24 依赖退役 pack，分析遗漏受影响用例，未改用例）与 BUG-20261128-002（dev 现存 case-registration 15 例红灯，与本单无关）。真实发布/安装/宿主加载留后续阶段，覆盖率未测量。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-27T19:38:51.530Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261126-001 · 1f23858609413d3cc3bc9a6c7b06198a09376cb8 · `npm run lint` · 通过（退出码 0）
- 2026-11-27T19:38:57.743Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261126-001 · 1f23858609413d3cc3bc9a6c7b06198a09376cb8 · `node --test --test-name-pattern ^(?:SC-NPM-01 单包收录用户文件并排除开发文件|SC-NPM-02 包入口存在且各清单版本一致|SC-NPM-03 发行包依赖不引用本机路径|SC-NPM-04 旧目录导出从 CLI 删除|SC-NPM-05 旧安装器三个入口从 CLI 删除)$ scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-NPM-01 单包收录用户文件并排除开发文件
ok 2 - SC-NPM-02 包入口存在且各清单版本一致
ok 3 - SC-NPM-03 发行包依赖不引用本机路径
ok 4 - SC-NPM-04 旧目录导出从 CLI 删除
ok 5 - SC-NPM-05 旧安装器三个入口从 CLI 删除
````


## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261126-001/1795808331454-22d8fe4f`。
