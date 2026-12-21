# 测试报告 — BUG-20261221-003 发布第⑬步不再由看板自动上传 npm，只在页面上显示上传命令供人工在终端执行；保留「查询版本」

- 时间：2026-12-21T18:43:49.875Z
- 执行者：sess_subagent_agent_2762b201-ac47-4d74-950a-1c355b797ef8
- 测试框架：未填写

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-003
- 上报时工作区 HEAD：1cfb70b4b6516b80a4eb59253bc126aabf36dffe

同步 dev 冲突解决后复验（第 3 轮）：逐文件融合 dev 四单新合入内容——保留补做完成出口与面板、发布页签退役，暂存发布核对与网页验证反馈因被测行为随本单 EXPECT-06 下线不保留（对应 webauth-feedback 4 例、staged-publish 6 例两文件整删，autodone-redo SC-04 夹具按本地版本包口径修订，004 与 skipped-npm 两文件的下线场景死夹具增量不随合入、按认领基线内容保留，均已登记 test-cases.md）；本单等待人工上传与查询收口修复原样保留。复验：本单 6 例 + 修订 9 例全绿（并行 21/21），npm run lint 0 错误 0 警告。未做端到端真实上传（UC-01，合入后人工按发布流程真实发布一次确认）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-21T18:45:11.844Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-003 · 1cfb70b4b6516b80a4eb59253bc126aabf36dffe · `npm run lint` · 通过（退出码 0）
- 2026-12-21T18:47:10.258Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-003 · 1cfb70b4b6516b80a4eb59253bc126aabf36dffe · `node --test --test-name-pattern ^(?:SC-01 第⑬步不自动上传停在等待人工上传并展示可复制命令|SC-02 人工上传后查询版本命中即收口成功|SC-03 查询未命中或失败保持等待可再次查询|SC-04 自动上传相关入口与接口出口一并下线|SC-05 历史两步验证失败运行只保留查询版本|SC-06 等待人工上传文案中英文同步)$ scripts/tests/ui/build/release-manual-upload-bug-20261221-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 第⑬步不自动上传停在等待人工上传并展示可复制命令
ok 2 - SC-02 人工上传后查询版本命中即收口成功
ok 3 - SC-03 查询未命中或失败保持等待可再次查询
ok 4 - SC-04 自动上传相关入口与接口出口一并下线
ok 5 - SC-05 历史两步验证失败运行只保留查询版本
ok 6 - SC-06 等待人工上传文案中英文同步
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-21T18:47:14.408Z · /Users/adichou/Documents/src/agent-team-board · 7efe2861e00cac9f15be705d48f79a9ee5278471 · `node --test --test-name-pattern ^(?:SC-01 第⑬步不自动上传停在等待人工上传并展示可复制命令|SC-02 人工上传后查询版本命中即收口成功|SC-03 查询未命中或失败保持等待可再次查询|SC-04 自动上传相关入口与接口出口一并下线|SC-05 历史两步验证失败运行只保留查询版本|SC-06 等待人工上传文案中英文同步)$ scripts/tests/ui/build/release-manual-upload-bug-20261221-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 第⑬步不自动上传停在等待人工上传并展示可复制命令
ok 2 - SC-02 人工上传后查询版本命中即收口成功
ok 3 - SC-03 查询未命中或失败保持等待可再次查询
ok 4 - SC-04 自动上传相关入口与接口出口一并下线
ok 5 - SC-05 历史两步验证失败运行只保留查询版本
ok 6 - SC-06 等待人工上传文案中英文同步
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261221-003/1797878711725-0f620114`。
