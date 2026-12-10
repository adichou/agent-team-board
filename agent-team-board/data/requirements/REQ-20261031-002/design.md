# 设计 — REQ-20261031-002 blackbox收编：已覆盖顶层用例退役并回填单号注释

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

覆盖差距分析（条目 README 范围清单 + 会话分析报告）判定 73 个顶层 `scripts/tests/<name>.test.mjs`
用例的页面断言已由 blackbox 对应 SC 场景承接。本单把它们退役删除，并把文件名/头部中的
REQ-/BUG- 单号回填到对应 blackbox SC 用例「场景」注释（格式：`单号 REQ-…/BUG-…（来源 <文件名>）`），
避免溯源链断裂。退役后 `npm test` 全量（含 blackbox 聚合与目录扫描类自检）必须通过。

## 方案

**开源选型（REQ-20260909-015）**：无新依赖——本单只做测试资产退役、注释回填与守卫适配，
全部使用仓库既有设施（node:test、istanbul-lib-instrument 自证基建），无合适开源库可复用，
引入成本高于自研（自研仅为声明式 JSON 台账 + 少量断言）。

1. **退役台账（唯一事实源）** `scripts/tests/lib/retired-top-tests.json`：73 条
   `{ name, module, item, gist, scenarios[] }`。`scenarios` 为该文件页面断言的承接 SC 用例
   （逐条核验结论，台账全文见 test-cases.md）；`legacy-recovery-20260914-022` 为纯数据层
   防呆回归（无页面断言、无对应 SC 用例），`scenarios` 留空并在 note 说明。
2. **新增守卫** `scripts/tests/blackbox-retire-req-20261031-002.test.mjs` +
   `scripts/tests/lib/retire-guard-req-20261031-002.mjs`：
   - G1 台账完整性（73 条、name 唯一、item 格式、module 合法）；
   - G2 退役核验：73 个文件在 `scripts/tests/` 全部不存在（禁止回潮）；
   - G3 承接核验：台账每个 SC 目标在 blackbox 真实存在；
   - G4 回填核验：每个 (item, 来源文件) 注释出现在对应 SC 用例「场景」注释中；
   - G5 一致性核验：blackbox 全部 test() 用例的紧邻注释含「场景」与「单号」；
   - U 组：辅助模块纯函数以合成夹具做双路（命中/未命中）单元矩阵；
   - EV 组：子进程 + selfverify-hook 对辅助模块插桩，断言全部函数执行、分支覆盖 100%、
     执行源码与磁盘 SHA-256 一致（REQ-20261021-011 套件内自证口径）。
3. **受影响守卫适配**：
   - `action-migration-req-20261007-001.test.mjs`：来源存在性断言改为退役感知——来源文件在
     退役台账内时断言「必须已不存在」（防回潮），否则维持「必须存在」；fullMoves 的
     `t('<title>')` 移出断言对已退役来源跳过读文件并同样断言已退役。台账数据
     （action-migration-ledger.json）不改：来源串是历史溯源，继续保留。
   - `edit-side-panel-20260911-001.test.mjs` E12：既有沙箱交叉断言中读
     `shortcuts-20260910-007.test.mjs` 的读取随退役移除（另一读取目标
     new-shot-preview-20260910-017 不在退役清单，保留）。
4. **回填实施**：脚本化按台账把 `单号 <item>（来源 <name>.test.mjs）。` 追加进对应 SC 用例
   紧邻注释（单行注释尾插、块注释插行），幂等（已含则跳过）。
5. **退役实施**：核验与回填落地后一次性删除 73 个文件（禁止先删后验）。

## 影响面

- 删除：73 个顶层测试（全在 npm test 聚合内，其中 72 个当前实际执行、homepage-controller 本就
  属 vm/process 排除类）。
- blackbox 注释：约 25 个文件的 SC 场景注释追加单号来源（不改任何断言语句）。
- 守卫适配：上述 2 个既有测试文件的最小修改；blackbox 用例总数不变。
- 风险：其他测试对退役文件的功能性引用（已全仓扫描：import/readFileSync 仅 E12 一处）；
  npm test 全量回归兜底。

## 风险与边界

- 本单只退役「已覆盖」清单内的文件；「部分覆盖」「真缺口」文件的补齐与退役属
  REQ-20261031-004 / 005，不在本单处理。
- 退役文件中的服务端 / CLI / 数据层断言（无页面对应物）按分析口径随文件退役；
  其中 `legacy-recovery-20260914-022` 的读路径仍由 `confirm-block-20260914-001.test.mjs`
  承接，写路径防呆为本单明示的退役取舍（台账 note 留痕，如需重建另行立项）。
- 根第一层文档不随本单收口提交（REQ-20260923-002）。
