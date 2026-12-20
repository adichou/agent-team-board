# 测试报告 — REQ-20261216-001 允许 Agent 在 AI 开发过程中修改和提交根目录下的产品文档

- 时间：2026-12-15T23:56:43.664Z
- 执行者：dev-u1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-001
- 上报时工作区 HEAD：5e43c1dfac7deab300d8de48b6c74c435242dc0f

复工轮收口（人工撤单重排后重做）：沿用前几轮停放在工作分支的实现（state-guard 产品文档名单扩容、工作区提交新通道③、worktree 已提交产品文档随收口 doc 组），实现未再改动；dev 无新提交，工作分支已同步来源分支。验证：npm run lint 通过（0 错误 0 警告）；本单用例 7/7 绿（SC-01~SC-07）；分析确认受影响的既有用例复跑 7 文件 100/100 通过（hooks、worktree-guard、commit-guard-hint、root-doc-closeout-req-20261213-003、worktree-lifecycle、worktree-deps-link）。无新增用例，规格映射按 test-cases.md 现状。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T00:25:00.341Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-001 · d2e0a02a73596b9c0617bae41b79a50dabb82074 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T00:26:41.871Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-001 · d2e0a02a73596b9c0617bae41b79a50dabb82074 · `node --test --test-name-pattern ^(?:SC-01 主仓无锁修改新增产品文档放行|SC-02 工作区内产品文档无锁修改放行|SC-03 持条目锁时工作区合规提交产品文档放行且提交落盘|SC-04 主仓通道②接受产品文档全集合规提交|SC-05 工作区提交产品文档的条目锁条件与清单外文档拦截)$ scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 主仓无锁修改新增产品文档放行
ok 2 - SC-02 工作区内产品文档无锁修改放行
ok 3 - SC-03 持条目锁时工作区合规提交产品文档放行且提交落盘
ok 4 - SC-04 主仓通道②接受产品文档全集合规提交
ok 5 - SC-05 工作区提交产品文档的条目锁条件与清单外文档拦截
````

- 2026-12-16T00:26:42.212Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-001 · d2e0a02a73596b9c0617bae41b79a50dabb82074 · `node --test --test-name-pattern ^(?:SC-06 已提交的产品文档随收口 doc 组进 dev|SC-07 已提交与未提交的产品文档收口各按其路径处理)$ scripts/tests/bin/agent/root-doc-closeout-req-20261216-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 已提交的产品文档随收口 doc 组进 dev
ok 2 - SC-07 已提交与未提交的产品文档收口各按其路径处理
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T00:26:42.989Z · /Users/adichou/Documents/src/agent-team-board · 8323f7ec9a81ca26e15da93031f007a2e0039836 · `node --test --test-name-pattern ^(?:SC-01 主仓无锁修改新增产品文档放行|SC-02 工作区内产品文档无锁修改放行|SC-03 持条目锁时工作区合规提交产品文档放行且提交落盘|SC-04 主仓通道②接受产品文档全集合规提交|SC-05 工作区提交产品文档的条目锁条件与清单外文档拦截)$ scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 主仓无锁修改新增产品文档放行
ok 2 - SC-02 工作区内产品文档无锁修改放行
ok 3 - SC-03 持条目锁时工作区合规提交产品文档放行且提交落盘
ok 4 - SC-04 主仓通道②接受产品文档全集合规提交
ok 5 - SC-05 工作区提交产品文档的条目锁条件与清单外文档拦截
````

- 2026-12-16T00:26:43.329Z · /Users/adichou/Documents/src/agent-team-board · 8323f7ec9a81ca26e15da93031f007a2e0039836 · `node --test --test-name-pattern ^(?:SC-06 已提交的产品文档随收口 doc 组进 dev|SC-07 已提交与未提交的产品文档收口各按其路径处理)$ scripts/tests/bin/agent/root-doc-closeout-req-20261216-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 已提交的产品文档随收口 doc 组进 dev
ok 2 - SC-07 已提交与未提交的产品文档收口各按其路径处理
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261216-001/1797380700161-0d808ba7`。
