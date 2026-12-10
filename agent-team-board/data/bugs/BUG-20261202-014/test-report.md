# 测试报告 — BUG-20261202-014 定时任务变异测试跑绿：hook 配置声明真实的 process 守卫入口

- 时间：2026-12-02T22:49:17.046Z
- 执行者：zcode-batch-168-w2
- 测试框架：node:test + litenvi-node（lite-timer / lite-cmd-mgr / 内存 Git，经 POST /api/cron-tasks 完整 cron 链路）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-014
- 上报时工作区 HEAD：d39f69d80b16c3805aac858ade40ca46354c5bff

识别纯搬迁并排除出跑绿核验：①窗口内被删测试文件与新增候选文件按内容逐字节相等配对（不经 diff-tree 重命名检测——测试装配的内存 Git 只实现 --name-only 口径），配对成功的目标文件核验范围记空，走既有 migrated-green 留痕口径：仍实际复验三轮，但不判 stable-green、不提 Bug、运行不判失败；②范围收窄不了的文件（窗口内容解析不出用例块）判定时用基线全量用例索引按 TAP 用例名兜底过滤，基线已有同名用例不作为新增核验对象，索引建不出来时保持整文件口径（宁误报不漏报）。TDD：本单 2 例（SC-MUT-R1 纯搬迁不判跑绿不提单 / SC-MUT-R2 提单归属带来用例的条目）先红后绿；关联回归 REQ-20261127-001 SC-MUT-01~06、BUG-20261202-008/009/010/011/012 共 20 例全绿；eslint 0 错 0 警。litenvi 开启按例执行关联用例，未跑全量。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T22:49:19.221Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-014 · d39f69d80b16c3805aac858ade40ca46354c5bff · `npm run lint` · 通过（退出码 0）
- 2026-12-02T22:50:17.947Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-014 · d39f69d80b16c3805aac858ade40ca46354c5bff · `node --test --test-name-pattern ^(?:SC-MUT-R1 纯搬迁的存量用例不判稳定跑绿也不提单|SC-MUT-R2 稳定跑绿提单归属到带来用例的条目)$ scripts/tests/ui/tasks/cron-mutation-relocation-bug-20261202-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-MUT-R1 纯搬迁的存量用例不判稳定跑绿也不提单
ok 2 - SC-MUT-R2 稳定跑绿提单归属到带来用例的条目
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T22:50:19.491Z · /Users/adichou/Documents/src/agent-team-board · baeea11b0b4777073e9bd191ae3ba75a84924ceb · `node --test --test-name-pattern ^(?:SC-MUT-R1 纯搬迁的存量用例不判稳定跑绿也不提单|SC-MUT-R2 稳定跑绿提单归属到带来用例的条目)$ scripts/tests/ui/tasks/cron-mutation-relocation-bug-20261202-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-MUT-R1 纯搬迁的存量用例不判稳定跑绿也不提单
ok 2 - SC-MUT-R2 稳定跑绿提单归属到带来用例的条目
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-014/1796251759164-b4740271`。
