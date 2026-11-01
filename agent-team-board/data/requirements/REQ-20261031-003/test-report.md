# 测试报告 — REQ-20261031-003 blackbox收编：隐藏模块顶层用例退役

- 时间：2026-11-01T01:02:03.042Z
- 执行者：zcode-batch-124-1
- 测试框架：node:test
- 覆盖率：100%

## 总结

隐藏模块顶层用例退役38个（35模块顶层+3官网lib建议项，取舍说明见test-report）：新增retired-hidden-top-tests-req-20261031-003.json台账与blackbox-retire-req-20261031-003守卫（G1台账/G2防回潮/G3隐藏态承接SC-PROJECT-05·08/G4存量解耦/EV辅助模块分支100%套件内自证），先红后绿；修复action-completion对file-board.test.mjs读取断言、action-migration退役感知台账并集（42处case.sources改断言已不存在）；未改模块源码与隐藏开关，npm test全量323文件失败0通过

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）

## 结论

- 38 个顶层测试文件全部退役（35 个隐藏模块顶层 + 3 个营销官网 lib 纯函数建议项），`npm test` 全量通过（共 323 个测试文件、另排除 vm/process 执行类 23 个、失败 0、退出码 0）。
- 退役台账与模块分组固化在 `scripts/tests/lib/retired-hidden-top-tests-req-20261031-003.json`（唯一事实源），守卫测试 `scripts/tests/blackbox-retire-req-20261031-003.test.mjs` 防回潮；模块恢复开放时按台账重建对应 blackbox 场景组（本期不建设）。
- 隐藏态本身由既有 blackbox SC-PROJECT-05（隐藏模块旧深链回落）/ SC-PROJECT-08（拒绝导入未初始化目录）承接，本单未改模块源码与隐藏开关。

## 官网 lib 3 个建议项的取舍执行说明

README 建议「site-lang、site-materials、webapp-profile 随组退役（仅服务隐藏模块，可移出）」，验收标准为「按人工接受时的取舍执行」。本次按条目文档现行建议随组退役（kind=site-lib 单独标注，lib 模块源码 `scripts/lib/site-lang.mjs`、`site-materials.mjs`、`webapp-profile.mjs` 保留未动）。如人工确认需保留，从 git 历史恢复 3 个测试文件并从台账 JSON 移除对应条目即可。

## 退役清单与模块分组（38）

### marketing 营销（16 = 13 顶层 + 3 官网 lib）

| 文件 | 来源单号 | 要点 |
| ---- | ---- | ---- |
| marketing-board-store.test.mjs | REQ-20260910-020 | 渠道/实验/内容行动看板数据层（B1~B14） |
| marketing-board-serve.test.mjs | REQ-20260910-020 | 同上看板服务接口（V1~V7） |
| marketing-board-ui.test.mjs | REQ-20260910-020 | 同上看板前端契约 + vm 行为（W1~W8） |
| marketing-growth-store.test.mjs | REQ-20260910-022 | project-growth 工作流数据层（G1~G16） |
| marketing-growth-serve.test.mjs | REQ-20260910-022 | 同上服务接口 + CLI 回执（S1~S5） |
| marketing-growth-ui.test.mjs | REQ-20260910-022 | 同上前端契约 + vm 行为（U1~U5） |
| marketing-metrics-store.test.mjs | REQ-20260910-021 | 效果与复盘数据层（M1~M14） |
| marketing-metrics-serve.test.mjs | REQ-20260910-021 | 同上服务接口（E1~E5） |
| marketing-metrics-ui.test.mjs | REQ-20260910-021 | 同上前端契约 + vm 行为（U1~U7） |
| marketing-store.test.mjs | REQ-20260910-019 | 营销档案/定位与定价版本数据层（S1~S10） |
| marketing-serve.test.mjs | REQ-20260910-019 | 同上服务接口（H1~H7） |
| marketing-ui.test.mjs | REQ-20260910-019 | 同上前端契约 + vm 行为（U1~U8） |
| marketing-overview-tab-20260911-004.test.mjs | BUG-20260911-004 | 营销概览页签切换空白修复回归（U1~U3） |
| site-lang.test.mjs（site-lib） | REQ-20260915-002 | 官网语言选择 lib 纯函数（D1~D3） |
| site-materials.test.mjs（site-lib） | REQ-20260915-002 | 官网双语材料 lib 纯函数（E1~E4） |
| webapp-profile.test.mjs（site-lib） | REQ-20260915-002 | Web App 自动识别 lib 纯函数（C1~C4） |

### discussion / oncall 讨论（13，其中 oncall CLI 层 2）

| 文件 | 来源单号 | 要点 |
| ---- | ---- | ---- |
| oncall-ui.test.mjs | REQ-20260907-001 | 讨论看板前端（经 REQ-20260909-004 重构）：入口/创建/提示词回退/列表两态 |
| oncall-view-lean.test.mjs | REQ-20260907-008 | 讨论视图精简契约（行为细节由 discussion-ui 保证） |
| oncall-question-optional.test.mjs | REQ-20260908-013 | 讨论正文可空契约（U1~U3） |
| oncall-req-bind.test.mjs | REQ-20260908-022 | 需求绑定讨论：reqId 关联/过滤/文档上下文注入（R1~R7） |
| discussion-rounds-20260910-018.test.mjs | REQ-20260910-018 | 逐轮持久化、文档资产、跨会话续聊（R/H/C/U 组） |
| discussion-shot-20260910-028.test.mjs | REQ-20260910-028 | 新建讨论上传截图（S/H/U 组） |
| discussion-tabs-20260909-012.test.mjs | REQ-20260909-012 | 详情多页签布局（后收敛三页签） |
| discussion-ui.test.mjs | REQ-20260909-004 | 开放式讨论重构前端契约 + vm 行为（U1~U8） |
| doc-ctx-discuss-20260909-014.test.mjs | REQ-20260909-014 | 需求详情文档页签右键「讨论」（T1~T10） |
| doc-ctx-discuss-bug-20260913-003.test.mjs | BUG-20260913-003 | Bug 单详情文档页签右键「讨论」 |
| req-disc-ui.test.mjs | REQ-20260909-003 | 文档引用讨论、纪要归档与说明同步（U1） |
| oncall-cli.test.mjs（CLI 层） | REQ-20260907-001 | atb oncall 全链路与提示词契约（C1~C2） |
| oncall-dispatch.test.mjs（CLI 层） | REQ-20260907-001 | codex 后台派发端到端（D1~D3） |

### release / 产品发布（8）

| 文件 | 来源单号 | 要点 |
| ---- | ---- | ---- |
| release-ui.test.mjs | REQ-20260910-029 | 发布模块前端契约 + vm 行为（U1~U5、D1） |
| release-electron.test.mjs | REQ-20260910-030 | Electron 桌面构建目标（E1~E12 + U1~U3 + S1） |
| release-empty-new-btn-20260911-003.test.mjs | BUG-20260911-003 | 空态「＋ 新建发布」点击无反应修复回归（T1~T5） |
| product-release-ui.test.mjs | REQ-20260915-002 | 产品发布前端（H1~H4） |
| req-20260922-002.test.mjs | REQ-20260922-002 | 文档编写页支持 LICENSE.md 分层测试 |
| req-20260922-005.test.mjs | REQ-20260922-005 | AI 总结弹框选择开源协议分层测试 |
| req-20260930-003.test.mjs | REQ-20260930-003 | 内测任务流程收敛（G1~G5） |
| req-20260930-004.test.mjs | REQ-20260930-004 | 内测任务重新上传（G1~G4） |

### file-board 文件（1）

| 文件 | 来源单号 | 要点 |
| ---- | ---- | ---- |
| file-board.test.mjs | REQ-20260830-002 | File Board 集成测试（F1~F6/F12；横幅契约 B1~B7） |

## TDD 过程

1. 用例先行：test-cases.md 登记 G1~G4/EV/R1；新增守卫 `blackbox-retire-req-20261031-003.test.mjs` + 台账 JSON + 辅助模块 `lib/retire-guard-req-20261031-003.mjs`，先跑红——G2（38 文件仍在场）与 G4（action-completion 仍读取 file-board.test.mjs）失败，G1/G3/EV 通过。
2. 实现：`rm` 退役 38 个测试文件；修复两处存量交叉引用（见下）；复跑守卫 5/5 全绿。
3. 全量回归：`npm test`（run-all 顺序执行）通过，见「总结」。

## 存量交叉引用修复（不改模块源码与隐藏开关）

- `scripts/tests/action-completion-req-20261007-001.test.mjs`：删除对 `./file-board.test.mjs` 的读取断言（该文件已退役，原 9 条业务断言仍完整保留于 `web-actions/files-cache-legacy.mjs` 并继续核验）。
- `scripts/tests/action-migration-req-20261007-001.test.mjs`：退役感知的台账并集扩展为 `lib/retired-top-tests.json`（REQ-20261031-002，73 条）+ `lib/retired-hidden-top-tests-req-20261031-003.json`（本单 38 条）——迁移台账内 42 处 `case.sources` 指向本单退役文件（product-release-ui / discussion-ui / marketing-ui 等），退役后按既有口径改断言「必须已不存在」（防回潮）。
- `web-actions/*-migration.mjs` 与迁移台账中的 `xxx.test.mjs#用例` 标签为来源溯源标识，保留不动。

## 覆盖率（REQ-20261021-011 套件内自证）

- 新增辅助模块 `lib/retire-guard-req-20261031-003.mjs`：EV1 子进程经 selfverify-hook 插桩，断言全部函数执行、分支覆盖 100%（唯一条件点 `countByModule` 的 `??` 两侧均经台账数据命中）、插桩执行源码与磁盘 SHA-256 一致；父进程断言插桩不泄漏。
- 本单无业务源码函数新增/修改；退役为纯删除，不涉及分支覆盖率核验对象变化。
- 守卫测试内嵌于套件，`npm test` 每轮自动复验台账与防回潮。

## 遗留观察（不在本单范围）

- `scripts/tests/web-actions/marketing-profile-migration.mjs` 为无引用的孤儿助手（迁移台账外），本单只删清单内测试文件，未处理。
- `scripts/tests/bug-20260921-013.test.mjs:88` 注释提及 `req-20260922-002.test.mjs` 覆盖来源，属溯源注释，保留。
