# 测试报告 — REQ-20261218-017 发布清单排除看板条目文档并支持按目录添加

- 时间：2026-12-18T18:58:59.388Z
- 执行者：dev-loop-10
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-017
- 上报时工作区 HEAD：aacbc4cd2e2a62c44b2d98c7530491667c97019d

发布清单排除看板条目文档并支持按目录添加：对比层剔除 agent-team-board/data（候选/手填/目录预览统一排除，declare 拒绝并提示）；面板新增目录路径输入 + 预览目录/确认添加，预览列路径、状态与总数，确认走既有 declare 共用去重与跨版本保存；无匹配空态、空值/越界/看板目录/目录不存在给可操作提示并禁用确认。npm run lint 通过；关联用例 8 条全过（新文件单跑 10 遍全过，与同族 7 文件并行 + 3 个 i18n 文件共 52 条全过）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T19:58:27.483Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-017 · 76b222bacc8b93e0c2c3f84d9721caabc1599344 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T19:59:54.809Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-017 · 76b222bacc8b93e0c2c3f84d9721caabc1599344 · `node --test --test-name-pattern ^(?:SC-01 过滤看板候选并拒绝手填看板路径|SC-02 预览目录与子目录并确认登记|SC-03 目录无变更或路径无效时不能确认)$ scripts/tests/ui/build/release-diff-directory-req-20261218-017.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 过滤看板候选并拒绝手填看板路径
ok 2 - SC-02 预览目录与子目录并确认登记
ok 3 - SC-03 目录无变更或路径无效时不能确认
````

- 2026-12-18T19:59:57.425Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-017 · 76b222bacc8b93e0c2c3f84d9721caabc1599344 · `node --test --test-name-pattern ^(?:SC-18 面板空态与手填路径的未入库标注)$ scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-18 面板空态与手填路径的未入库标注
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T19:59:59.164Z · /Users/adichou/Documents/src/agent-team-board · 047e1d7bfc828a102cfa0f037cefc46d791e5e6f · `node --test --test-name-pattern ^(?:SC-01 过滤看板候选并拒绝手填看板路径|SC-02 预览目录与子目录并确认登记|SC-03 目录无变更或路径无效时不能确认)$ scripts/tests/ui/build/release-diff-directory-req-20261218-017.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 过滤看板候选并拒绝手填看板路径
ok 2 - SC-02 预览目录与子目录并确认登记
ok 3 - SC-03 目录无变更或路径无效时不能确认
````

- 2026-12-18T20:00:02.079Z · /Users/adichou/Documents/src/agent-team-board · 047e1d7bfc828a102cfa0f037cefc46d791e5e6f · `node --test --test-name-pattern ^(?:SC-18 面板空态与手填路径的未入库标注)$ scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-18 面板空态与手填路径的未入库标注
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261218-017/1797623907362-5518c7c2`。
