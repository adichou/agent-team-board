# 设计 — REQ-20261130-003 更新 ATB 测试规范并迁入 agent-team-board 技能目录

> 由 Agent 在 /dev 开发前补充，人可随时批注。本文回答开发前必须落定的三个问题：旧正文以哪一份为底稿、入口规则扩展怎么落实、旧宿主目录怎么处理。规格与用例见 [README.md](./README.md) 与 [test-cases.md](./test-cases.md)。

## 背景

本单把 ATB 专属测试规范从 `.codex/skills/atb-test-writing/SKILL.md` 迁到 `skills/agent-team-board/atb-test-writing.md`，更新过时内容，并在主技能里加读取入口。前两轮开发都因本设计文档为空模板被退回，本文据此补齐方案依据。

开发前置条件已满足：REQ-20261130-002（Agent 用例装配迁移）已于 2026-12-01 经人工确认完成（状态 done）。

## 方案

### 1. 底稿与改写来源（对应 SPEC-01、SPEC-03、SPEC-04、SPEC-05）

- **底稿取 `.codex/skills/atb-test-writing/SKILL.md`**（两份副本中较新的一份）。`.trae/skills/atb-test-writing/SKILL.md` 只作差异参照（它还写着已取消的覆盖率自证和已退役的 `action.test.mjs`），不合并进正文。
- 在底稿基础上按 README 规格改写四处：
  - 验证流程改为引用根 `AGENTS.md` 与项目当前设置（litenvi 开启跑 lint 与本单用例，关闭跑全量），不再自带一套流程规定（SPEC-03）。
  - Agent 用例装配说明按 dev 现行装配重写：`i_createMockAgent`（模拟 Agent，命令和工具调用经宿主工具与钩子）、`i_createHumanTerminal`（模拟人在终端，不经过钩子）、`initAdapter` 创建独立宿主实例、工具内部触发钩子；分 Codex（`exec_command` / `write_stdin` / `apply_patch`）与 ZCode（`Bash` / `Read` / `Write` / `Edit` / `apply_patch`）说明工具契约、钩子拒绝与工具失败的区分、真实副作用和会话生命周期（SPEC-04）。002 已完成，正文按现行能力如实描述，不再加「尚未具备」标注；撰写时以 `node_modules/litenvi-node`（正式版 0.1.0）实际导出的接口为准逐一核对。
  - 静态可查的约束改为引用现行规则名；删除已不存在的 `method-access-comment`（已核实本机 atb-eslint-plugin 仓库无此规则），其余被点名规则核对后按现行名称引用；访问前缀（`f_`／`i_`／`t_`）、共享夹具（`scripts/tests/lib/`）、测试入口分区（bin / export / ui / config）的说明与现行规则一致（SPEC-05）。
  - 仍有效的语义要求保留：真实业务入口驱动、环境隔离、先红后绿、断言带可诊断说明、资源清理。

### 2. 文件改动清单（影响面）

| 动作 | 文件 | 说明 |
| --- | --- | --- |
| 新增 | `skills/agent-team-board/atb-test-writing.md` | 唯一真源，一级标题保持「ATB 测试用例编写规范」 |
| 编辑 | `skills/agent-team-board/SKILL.md` | 在「TDD 开发流程（/dev 触发）」小节加按需读取入口：一句适用范围说明（开发 ATB 本体且编写或修改测试时读取；管理其他项目不需要）加相对链接 `./atb-test-writing.md` |
| 编辑 | `skills/litenvi-refine/references/node.md` | 把「额外遵循项目的 `atb-test-writing`」这句文字引用补上指向真源的相对链接（`../../agent-team-board/atb-test-writing.md`） |
| 删除 | `.codex/skills/atb-test-writing/SKILL.md` | 旧入口整文件删除，不留薄入口 |
| 删除 | `.trae/skills/atb-test-writing/SKILL.md` | 同上 |

不做薄入口的依据：ZCode 与 Codex 的插件清单都声明 `skills: ./skills`，npm 清单 `files` 也含 `skills`，新位置已在全部分发链上；旧路径不在任何分发链上，保留副本只会重新制造「改一处漏一处」。已确认实施条件也写明「再删除 `.codex` 和 `.trae` 下的旧文件」。

仓库内现行引用已核查（2026-12-01 全仓 grep）：指向旧路径的现行指引只有 `node.md` 一处；其余命中均为历史条目文档（已完成单的需求说明与测试报告，按已确认条件保留）和本单自身的文档与测试。

### 3. 入口规则扩展的落实（已确认实施条件）

已确认条件要求：入口规则须识别「经 litenvi 模拟获取 `npm pack` 产物且对包内分发文档断言」的用例，且规则自身有独立回归覆盖。**该能力已在规则仓库落地，本单不再改规则源码**：

- 规则实现：atb-eslint-plugin（本仓 devDependencies 以 `file:../atb-eslint-plugin` 链接）`scripts/rules/no-undeclared-entry-in-test.mjs` 已在 bin 分区认可经子进程执行的 `npm pack` / `npm install` 入口（`drive.mode === 'pack'` 分支，commit f113fc6）。
- 回归覆盖：同仓 `scripts/tests/export/no-undeclared-entry-in-test.test.mjs` 含「bin 分区执行 npm pack / npm install 计入入口」用例，同时保留拒绝未声明入口的既有用例。
- 本仓五例的定向 lint 已实测通过（0 错误 0 警告），证明当前链接版本已支持该入口。
- 兜底：若开发或后续合并在别的机器复现时 lint 报入口错误，说明所用插件版本落后于 f113fc6——先在插件仓同步版本再继续，不得在本仓改 lint 配置绕过。发布态切换（`file:` → 精确版本）按 package.json「//」登记的流程执行，依赖包先于使用方发布。

### 4. 发布与分发

- 新增文件在 `skills/` 下，`package.json` 的 `files` 已含 `skills`，无需改清单；插件分发链（`.zcode-plugin` / `.codex-plugin` 的 `./skills` 声明）同样自动覆盖。
- 本单不产生包排除需求：删除 `.codex` / `.trae` 副本后，REQ-20261126-001 的排除目标自然满足，不与该单冲突（核对结论见 README「依赖顺序与关联需求核对」）。

**开源选型（REQ-20260909-015）**：本单不新增第三方库——只迁移动文档、编辑两处链接，规则能力复用项目既有依赖 atb-eslint-plugin（开发态本地链接，规则已在仓内落地）与 litenvi-node（正式版 0.1.0）。属「引用了哪些库」情形：无新增引入，沿用既有依赖，不创建 licenses.md。

## 风险与边界

- **Trae 宿主发现方式待确认**：删除 `.trae` 副本后，若 Trae 依赖宿主私有目录发现技能，将无法就地发现规范。缓解：正文随 `skills/` 进插件与 npm 包，Trae 侧 Agent 仍可经仓库与包内文件读取；已确认条件明确「具体兼容方式按实际宿主发现机制确定，不预设所有宿主都支持软链接」，此项保留待确认，若后续确认 Trae 需要独立入口，另立条目处理，不在本单保留悬空副本。
- **链接检查的静态局限**：SC-04 的链接解析只覆盖 markdown 行内链接的常见形态（不含参考式链接与 HTML 标签）。真源写作时统一使用行内相对链接，即可被完整核对。
- **SC-05 只读约束**：该例用 `lite-fs` 只读真实工作区比对分发正文，用例本身不写任何文件；开发实施时注意保持只读。
- **顺序约束**：先核对插件清单分发链（已核实：两份 manifest 声明 `skills: ./skills`），再删旧文件；本单不改业务源码、不改条目 status.json、不删减既有用例。
- **既有五例当前红灯**：`scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs`（2026-12-01 复核，5 例全部 `ERR_ASSERTION` 红灯，定向 lint 0 错误 0 警告）。开发按先红后绿实施：迁移文件 → 五例转绿 → 全仓 grep 确认无旧路径残留引用。

## 实施记录（本轮开发落地，2026-12-01）

- 按方案落实五处文件改动：新增 `skills/agent-team-board/atb-test-writing.md`（底稿 .codex 版，去 skill frontmatter 改为参考文档；改写四处：验证范围改为引用仓库根 AGENTS.md 与项目设置、装配说明按 i_createMockAgent / i_createHumanTerminal 与 initAdapter 现行能力重写、规则名以 atb-eslint-plugin 现行规则为准（删 method-access-comment，访问边界/注释职责归 no-wrong-access-level，测试结构规则名补 no-missing-test-comment / no-invalid-test-assertions）、环境准备改为按 package.json「//」登记的 npm 依赖写法；两处相对链接改为新位置站内路径；分发产物入口一节补 npm pack 认可口径）；主 SKILL.md TDD 节加按需读取入口；node.md 文字引用补真源链接；删除 .codex / .trae 两处旧入口 SKILL.md。
- 根 AGENTS.md 按包内链接断链风险以纯文字引用（包 files 清单不含根文档），其余站内链接全部随包可解析。
- 验证（lint + 本单关联用例）：`npx eslint scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs --max-warnings 0` 通过；`node --test` 同文件 5/5 绿（分析阶段 5 红全部转绿）；全仓 grep 确认 skills/commands/scripts/web/hooks 无旧路径残留引用（历史条目文档按已确认条件保留）。
