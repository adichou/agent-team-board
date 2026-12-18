# 测试报告 — BUG-20261218-025 收尾规则遗漏根目录产品文档的合规提交与登记例外

- 时间：2026-12-18T18:56:45.350Z
- 执行者：dev-loop-13
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-025
- 上报时工作区 HEAD：e617cf7a79b4a51e04442ade0cf7b9b26a1c3d20

引入来源 REQ-20261216-001：收尾规则第4条漏写两条入库路径。已校准 closeout.md 正常收尾第4条（产品文档合规提交例外：本条目认领锁+显式pathspec+合规主题，提交即视同已登记；根文档收口三分流：atb:root-docs 登记随 doc 组、已提交随 doc 组、只有未提交且未登记才保留带回主仓）并同步 SKILL.md 入口注释同口径；纯文档校准，无行为改动。本单关联用例 2 条连跑两次全绿，npm run lint 通过。

## 明细

验证口径：项目已引入 litenvi-node，按 v2 只跑 lint 静态扫描与本单关联用例，不跑全量；覆盖率不自报（本单为纯文档校准，无代码路径变化）。

- 红灯基线（修复前，2026-12-19，工作区分支 atb/BUG-20261218-025）：`node --test scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs` 退出码 1，SC-01、SC-02 均 fail——SC-01 首个失败断言为「正常收尾」缺少认领锁 / pathspec / 主题 / 图片 / 视同已登记的提交通道说明，SC-02 为缺少 atb:root-docs 登记标记说明。
- 跑绿（修复后，同日同工作区）：同一命令连跑两次均通过，退出码 0，# tests 2 / # pass 2 / # fail 0，无 skip / todo / only 遗留。
- lint：`npm run lint`（eslint . --max-warnings 0）退出码 0，无诊断。
- 验证范围说明：本单为纯技能文档校准，两条用例经 npm 打包快照读取真实分发内容断言（litenvi 快照生成退出码 0）；未改动任何实现、已确认用例与 lint 规则。
- 已验证：SC-01 / SC-02 转绿、lint 通过、改动仅限本单技能文档（skills/atb-req/closeout.md、skills/atb-req/SKILL.md）与条目文档。未验证 / 不涉及：界面（本单无界面改动，免界面稳定性复核）；全量测试（v2 口径不跑，合回前系统复测本单关联用例）。
- 遗留观察（不在本单范围，未登记新 Bug）：主仓根 AGENTS.md「测试与拦截速查」的 Bash 提交放行口径仍写「pathspec 全为根第一层豁免发布文档」、收口去向未含登记例外，与本单校准后的技能口径存在同类旧表述，留待后续条目处理。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:03:18.031Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-025 · 624cbc8c40135c4b811bce13b6c7eb6338f5b16b · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:04:49.871Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-025 · 624cbc8c40135c4b811bce13b6c7eb6338f5b16b · `node --test --test-name-pattern ^(?:SC-01 合规产品文档提交可按条件放行并随 doc 组收口|SC-02 区分已登记收口与未登记保留)$ scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 合规产品文档提交可按条件放行并随 doc 组收口
ok 2 - SC-02 区分已登记收口与未登记保留
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:04:50.640Z · /Users/adichou/Documents/src/agent-team-board · 4bd45821e639c49b281ad7d2893d0e397e94d4ca · `node --test --test-name-pattern ^(?:SC-01 合规产品文档提交可按条件放行并随 doc 组收口|SC-02 区分已登记收口与未登记保留)$ scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 合规产品文档提交可按条件放行并随 doc 组收口
ok 2 - SC-02 区分已登记收口与未登记保留
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261218-025/1797624197909-7dc88390`。
