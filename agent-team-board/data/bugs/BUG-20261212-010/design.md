# 设计 — BUG-20261212-010 并发开发合回后由 ATB 启动全量测试并记录真实结果

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
- 引入来源：未定位（排查过程：…）
- （登记时暂空：尚未排查）

- **引入来源：REQ-20261212-001（AI 开发支持三个并发子代理并发开发）SPEC-07「合回后全量测试与红灯处置」**（编号经条目目录核验真实存在）。该规格把「在项目根运行一次全量测试」写成了合回子代理的操作纪律：`i_loopMergeback` 处理完待合回清单后只把 loop 相位置为 fulltest，调度提示词与 check notice 要求子代理自行运行 npm test；`i_loopFulltest` 只接收子代理提交的 result/summary，没有真实测试证据也能归档放行。本单把「发起测试」收归 ATB、把「留痕放行」升级为以真实结果为准，属于对该规格实现口径的修正，不是新需求。

## 根因分析

调用链定位（都指向 scripts/lib/batch.mjs）：

1. `i_loopMergeback`（串行合回入口）处理完待合回清单后，`finally` 里只写 `phase: 'fulltest'`，随后返回 notice「请在项目根运行一次全量测试（npm test）……」——**测试的发起交给了子代理**。
2. `f_generatePrompt` / `i_loopPrompt`（调度提示词）写明「合回完成后 nextAction=fulltest：由同一个合回子代理在项目根运行一次全量测试（npm test）」——提示词层面同样把测试当子代理动作。
3. `i_loopFulltest`（留痕入口）只校验相位、result 取值与 summary 非空，把 result/summary 原样写进 loop 账本并归档合回清单——**不核对是否存在真实测试进程与退出结果**。
4. 下游使用点：`i_loopStart`（任务面板「开始新一轮」）与领取相位门禁只看 `loop.phase` 是否已离开 fulltest，因此「手填留痕 → 回空闲 → 开新一轮」一路畅通。

根因：SPEC-07 实现时把「跑一次全量测试」当作会话纪律而不是系统动作，留痕入口没有真实证据门槛。调用链上其他使用点（提示词生成、check notice、i_loopStart 门禁）都依赖同一相位与账本，修复时须同步调整提示词与 notice 文案，门禁逻辑本身不变。

## 方案

**开源选型（REQ-20260909-015）**：不引入新库。测试执行复用 litenvi-node 门面（lite-child_process）与项目内既有先例——发布隔离工作树跑全量测试（build-main-test.mjs 的 `f_npm`：异步 execFile、启动失败与退出失败分开、输出留尾）与定时测试分段执行（cron-tasks.mjs 记「npm run lint 启动失败」的口径）。无 vendor、无 licenses.md。

1. **发起（EXPECT-01/05）**：`i_loopMergeback` 处理完待合回清单（并发度 > 1 路径）后，由 ATB 在项目根（`i_projectRootOfBoard`，即合回后 dev 工作区）发起一次 `npm test` 并等待结束（命令边界走 lite-child_process；同进程内 await 串行，配合运行记录防止重复发起）。发起前先在 loop 状态写运行记录（被测提交 = 合回后 dev HEAD、startedAt、状态），同一轮已有运行中的记录或已完成结果时不再发起；重复 check 从不发起测试（check 保持只读观测）。
2. **留痕（EXPECT-02/03）**：loop 状态新增本轮全量测试运行记录（被测提交、startedAt、status: start-failed / running / passed / failed、logPath、失败或启动失败原因）。进程无法启动（spawn 错误）记 start-failed 与错误原因，相位保持 fulltest（待处理保留）；正常结束后按真实退出码记 passed / failed，日志原文落 `runtime/dispatch/` 下并在记录里存路径。`i_checkLoop` 响应新增 `fulltest` 字段（保持 ≤2KiB 口径，日志正文不进响应）。
3. **恢复与复测入口（EXPECT-02/06）**：重新执行 `atb loop mergeback`——本轮无已完成真实结果（含启动失败）时重试发起；已有完成结果时原样返回不再发起。新增 `atb loop fulltest --rerun`：显式复测，重新由 ATB 发起一次并留真实结果（新结果取代旧结果）。
4. **放行门槛（EXPECT-04）**：`i_loopFulltest` 在既有校验之上增加真实结果门槛——该轮必须存在已完成的真实测试结果，且申报 `--result` 与最近一次真实结果一致，否则拒绝（不合回清单归档、不回空闲）。门禁入口（领取 / i_loopStart）逻辑不变。
5. **并发度 = 1（边界不变式）**：全部新逻辑挂在并发 > 1 的合回路径与 fulltest 相位上；并发 = 1 的上报即合回路径不挂任何新行为。
6. **文案**：调度提示词（batch.mjs）与 check notice 同步改为「ATB 自动发起全量测试」口径；`atb loop fulltest` 帮助行补 `--rerun`（atb.mjs 用法文本与 cli-registry 描述）。涉及 `scripts/web/i18n.js` 的文案改动须中英同步（本单预计不动 i18n 键）。

## 风险与边界

- **mergeback 调用时长**：ATB 等待全量测试结束会让 `atb loop mergeback` 从秒级变为分钟级（真实全量测试耗时）——与现行「子代理自己跑 npm test 再留痕」总时长相当，不引入后台进程与恢复编排；崩溃中断时无真实结果，恢复路径（重新 mergeback 重试发起）兜底。
- **运行中窗口的跨进程防护**：单进程内 await 天然不重复；另一会话同时操作靠 loop 状态运行记录守卫（运行中不再次发起）。测试对运行中窗口不做双进程模拟，见 test-cases.md「未覆盖范围」。
- **无 test 脚本项目**：不设跳过特例，npm test 的真实退出结果（失败）照常留痕，由红灯处置兜底——宁可红灯不可静默放行。
- **日志体积**：全量输出可能很大，日志全文落盘文件，账本只留路径与（如需要）尾部摘要，check 响应不计入正文。

## 返工记录（开发轮交回分析后的夹具定稿，run-20261213-035133-f14b）

开发轮（run-20261213-986，worker zcode-dev-1213-09）实现按方案全部落地，但 SC-02 实测红灯，判定为**已确认用例的夹具前提失效**而非实现缺口，按铁律交回分析修订准备数据。证据：`runtime/dispatch/runs/run-20261213-986/sc02-evidence.md`。

- **修订前（失效前提）**：SC-02 准备数据是「不注册 npm 命令 → npm test 进程无法启动」。但测试世界 mock-agent 装载即注册 litenvi 内置系统命令集，npm 恒可解析（`/mock-cmd/usr/local/bin/npm`）——首次 mergeback 内置 npm 真实执行 demo 项目 package.json 的 test 脚本（`node --test`，目录内无测试文件退出 1），按规格只能留痕 failed 而非 start-failed，「启动失败」断言在该世界不可达。
- **修订后（定稿）**：SC-02 准备数据改为「上报周期完成后卸载内置 npm 的卷内文件」——删掉 `/mock-cmd` 系统卷内的 npm 文件后命令解析不再命中，lite-child_process 对未安装入口按真实 spawn ENOENT 失败，ATB 收到带字符串 code 的启动错误，走 `f_npmTest` 的 startFailed 分支记 start-failed。**断言与预期一字未改**：start-failed 留痕带原因、notice 含「启动失败」、mergeQueue 保留、手填通过被拒、重新合回重试转 passed，全部维持原口径；修订是让启动失败真实可达，不是放宽预期。
- **两处必要安排**（写进测试内注释）：① 卸载时点在上报周期之后——测试世界的 atb 装配（`i_installedAtbEnv`）本身要经内置 npm 安装，夹具期卸载会破坏装配；上报结束时 atb 已在卷内，本用例后续不再需要 npm。② 卸载与回填成对——`/mock-cmd` 是持久卷根，删除会延续到同进程后续用例的世界，SC-02 在重试合回前回填卷内空文件恢复（重试解析命中 PATH 序在前的用户级 npm，不受回填影响）。
- **定稿实测（工作区实际执行）**：`node --test scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs` 退出码 0，7 pass / 0 fail（SC-02 转绿，连跑 3 次结果一致）；`dev-loop-concurrency-req-20261212-001.test.mjs` 6 pass / 0 fail；两文件 `eslint --max-warnings 0` 通过。其余 6 例口径复核一致，实现与文档无需再改。
