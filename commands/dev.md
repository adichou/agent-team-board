---
description: 认领需求或 Bug 并按 TDD 开发
argument-hint: <ID | next | loop>
skills: atb-req
---

按 atb-req 技能（`agent-team-board/runtime/skills/atb-req/SKILL.md`，项目根相对路径；文件不存在时先执行
`node <插件根>/scripts/atb.mjs init` 刷新生成）的开发流程处理，目标参数（`<ID>` / `next` / `loop`）
取自用户本条输入，缺省按 `next`。状态机、铁律、会话名约定等细则见 skill 正文，此处只列流程骨架。

执行 `/dev` 时，**必须先读取 atb-dev 技能（`agent-team-board/runtime/skills/atb-dev/SKILL.md`，项目根
相对路径）并按其路由开发**：项目清单未声明
litenvi-node / litenvi-swift 时读 `agent-team-board/runtime/skills/atb-dev/v1.md`（开发阶段补用例：先写用例跑红再实现，
验证按项目原有要求）；已声明时读 `agent-team-board/runtime/skills/atb-dev/v2.md`（按 AI 分析确认的用例实现，验证只跑
lint 静态扫描和本单关联用例，无需全量）与对应技术栈文件。开发方法与约束（UI 样式一致性、不删改用例、
不调整 lint 规则换取通过、文档通俗）见 `agent-team-board/runtime/skills/atb-dev/core.md`。看板生成的提示词
会直接给出判定结果与文件路径；自己发起时按 atb-dev 路由的同一标准判断。

1. **确定目标**：编号直接用；`next`/留空则 `node <插件根>/scripts/atb.mjs list --json` 选创建最早的
   planned（已计划）条目。没有 planned：请用户到 Status Board 接受并「移入计划」，停止。
2. **读文档**：条目 `README.md`、`design.md`、`test-cases.md`（Bug 读 README 与 design 的引入来源节）。信息不足先澄清或补文档
   （直接编辑 markdown，允许）；实施要点写入 design.md 作为实施记录。
3. **认领**：`node <插件根>/scripts/atb.mjs claim <ID> --by <会话语义名>`（如 `dev-login-view`；accepted/planned → in-progress）。
   被他人认领或状态不符时如实说明并停止；用户明确授权该条目例外开发时，按下述收尾规则的例外分支执行。
4. **实施（按 atb-dev 分态）**：未引入 litenvi：test-cases.md 补可执行用例**写测试跑红** → 实现**跑绿** → 重构；
   已引入 litenvi：按 AI 分析确认的用例修改业务实现并跑绿，验证跑 lint 与本单关联用例。
   **开源选型（REQ-20260909-015）**：方案优先复用成熟开源库，以依赖方式引入（npm / SPM / CocoaPods），禁止复制
   开源库源码进项目仓库（仅 vendor 例外且须标注复制范围与原因）；仅用开源友好许可（MIT / Apache-2.0 /
   BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense），GPL / LGPL / AGPL / SSPL 及 License 不明禁止引入；
   引入开源库须在条目目录维护 `licenses.md`（库名 / 版本 / 引入方式 / License / 仓库地址），未使用不创建；
   自研须写三选一理由：引用了哪些库 / 无合适库的原因 / 引入成本高于自研的原因。
   **修复 Bug 必须归因**：根因分析与 test-report 写明引入来源（REQ-/BUG-编号，`atb list`/`show` 核验存在），
   写入 Bug design.md「引入来源（源单）」节，并在 Bug README 开头头部元信息区补写 `- 引入来源：…` 行
   （「创建」行之前、有「归属需求」行则其后，打开第一屏即见，样式见 BUG-20260907-017；末尾「关联」节仅作可选补充关联）；
   定位不到写「未定位（排查过程：…）」，禁止编造。
5. **提交与已合入核验**：执行收尾规则（`agent-team-board/runtime/skills/atb-req/closeout.md`）：测试通过 → report → 系统自动收口提交本单改动（BUG-20260915-007，Agent 不手工提交）→ 核验 hash 与本轮已合入状态（合回落账成功即自动置为已合入，REQ-20261215-003）。规则也覆盖例外授权与失败收尾，不得只留工作区修改或手写报告就宣称完成。
6. **交付**：汇报提交 hash、测试结果和条目状态（已合入 / 开发中），请用户测试。已合入条目由版本发布流程在发布成功那一刻自动完成（REQ-20261210-003），没有供人工或 Agent 操作的完成入口；不自动置 done，不自动 push。

## 循环模式（`/dev loop`）

`/dev loop` 逐条处理：认领 → 按 atb-dev 分态实施 → report（系统收口提交）与已合入核验 → 取下一个 planned（已计划），直到没有已计划条目为止。
**失败处理**：认领冲突、开发错误等如实记录后跳过；收口提交挂起、上报失败或归属不明改动遗留时停止取单，按收尾规则报告阻塞。
循环铁律不变：不置 accepted/planned/done，submitted 不入选；结束时输出总结（完成/跳过清单与剩余状态分布）。
完整细则见 skill「会话调度规则」。
