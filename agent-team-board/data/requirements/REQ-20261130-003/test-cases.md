# 测试用例 — REQ-20261130-003 更新 ATB 测试规范并迁入 agent-team-board 技能目录

> 本文记录本单的用例、核查过的既有用例和当前红绿结果。用例只验证「测试规范文档在不在、只有一份、找不找得到、链不链得上」，依据是 npm 分发包这一真实产物；不匹配规范正文的字句（用户验收条件明确不添加仅匹配文档字句的业务测试）。规范内容说得对不对，由人工对照根 `AGENTS.md`、现行 lint 规则和装配代码核对。

## 用例统计

**总用例 5 例，全部是真实行为用例，都是本单新行为的红灯用例。** 没有占位用例，没有加载护栏。

| 规格维度 | 正常流程 | 异常流程 | 数量 | 测试文件 |
| --- | --- | --- | --- | --- |
| SPEC-01 唯一真源落在主技能目录并随包发布 | SC-01、SC-05 | 2 | `scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs` |
| SPEC-02 主技能提供按需读取入口 | SC-02 | — | 1 | 同上 |
| SPEC-03 验证流程与现行规定一致 | — | — | 0 | 人工语义核对 |
| SPEC-04 Agent 用例装配说明衔接 REQ-20261130-002 | — | — | 0 | 人工语义核对 |
| SPEC-05 语义要求与静态约束各归其位 | — | — | 0 | 人工语义核对 |
| SPEC-06 引用、链接与入口全部接通 | SC-03 | SC-04 | 2 | 同上 |

SC-05 的主分组是 SPEC-01（只有一份真源），同时关联 SPEC-06（旧路径处理），统计只计一次。

**当前红绿结果**（2026-11-30 第 1 轮分析，在条目工作区执行）：

```bash
node --test scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs
```

5 例全部红灯，失败原因都是 `ERR_ASSERTION`（文档尚未迁移）：SC-01 缺 `skills/agent-team-board/atb-test-writing.md`；SC-02 主技能没有指向真源的链接；SC-03 `node.md` 没有指向真源的链接；SC-04 真源尚不存在；SC-05 真源尚不存在。这是预期红灯，不是环境问题。

**lint 当前等待入口规则支持**：`npx eslint scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs --max-warnings 0` 报 1 个错误（`atb/no-undeclared-entry-in-test`：bin 分区测试必须实际调用 `atb` 命令或钩子脚本）。本单没有相关的 `atb` 命令可调，入口识别范围见 README「已确认的实施条件」。除入口错误外没有其他 lint 诊断。入口问题解决后，本文件需重新 lint 到 0 错误 0 警告。

### 测试入口分区与 helper 链（项目启用 `atb/no-undeclared-entry-in-test`）

- 本单测试文件放在 `scripts/tests/bin/commands/`，与同样核对分发产物的既有文件 `plugin-publish-req-20261126-001.test.mjs` 同目录。
- 实际调用的 helper 链：用例 → `i_packAtbSnapshot`（`scripts/tests/lib/npm-atb-snapshot.mjs`）→ litenvi 模拟的 `npm pack --json`，产物只写内存卷 `/mock/atb-npm-output`；SC-01 至 SC-04 另经 `i_resetHookWorld`、`i_MOCK_PROJECT_ROOT`（`scripts/tests/lib/mock-agent.mjs`）复位测试世界。SC-05 直接用 `lite-fs` 只读真实仓库文件。
- 没有调用 `package.json` 声明的 `atb` 命令——这就是上面 lint 报错的原因。
- 不涉及页面，没有 UI 首跳页面。

**litenvi 装配**：文件与子进程走 `lite-fs`、`lite-child_process`、`lite-process` 门面，用例结束统一 `t_unmock` 复位；`litenvi-node` 复用项目已有依赖（npm 正式版 0.1.0），本单没有新增依赖，也没有发现 litenvi 能力缺口。

### 用例影响与既有用例核查

本轮核查了下列可能与本单重叠的既有用例，逐个读了输入和断言，结论是**本单不需要修改任何既有用例**：

| 用例编号与名称 | 实际文件/方法 | 核查内容 | 结论 |
| --- | --- | --- | --- |
| SC-NPM-01 单包收录用户文件并排除开发文件（REQ-20261126-001） | `scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` / `testNpmPackageFiles` | 断言包内含 `skills/agent-team-board/SKILL.md` 等文件，且不含 `agent-team-board/`、`scripts/tests/`、`.git`、`.vscode/`、`.claude|.codex|.agents/`、`AGENTS*.md` | 保留，不受影响。本单只往 `skills/` 下新增一个文件、删除 `.codex` 与 `.trae` 下的文件，都在它的允许范围内；它的排除正则本来就不含 `.trae`，本单不替它扩大 |
| S1–S4 技能描述与正文结构（REQ-20260902-001） | 同上 / `test_S1_强信号完整保留` 等 4 例 | 断言主 `SKILL.md` 的 description 含强信号、不含泛化词、正文含三个章节名，`commands/dev.md` 含 `skills: agent-team-board` | 保留，不受影响。本单只在主 `SKILL.md` 正文加一个链接，不改 description 和章节名 |
| SC-SKILL-04-01、SC-SKILL-04-02 技能里的 ESLint 指引（REQ-20261116-002） | 同上 / `testRefineSkillUsesOfficialEslintApi`、`testDevSkillUsesOfficialEslintApi` | 断言 `skills/litenvi-refine/references/node.md` 与 `skills/litenvi-dev/SKILL.md` 的分发产物含 RuleTester、Linter.verify 等说明，不含已退役的异步命令要求 | 保留，不受影响。本单只在 `node.md` 增加一个指向真源的链接，不动它核对的那几句话 |
| H4 Skill 回执速查与 CLI 帮助按结果说明必填参数（BUG-20260907-012、REQ-20261031-004） | `scripts/tests/bin/agent/receipt-usage-hint.test.mjs` / `test_H4_Skill_回执速查与_CLI_帮助按结果说明必填参数` | 断言主 `SKILL.md` 的回执速查写法与 `atb help` 一致 | 保留，不受影响。本单不改回执速查 |
| 全仓 `scripts/tests/` 检索 | 检索词 `atb-test-writing`、`.codex/skills`、`.trae` | 是否有用例依赖旧路径存在 | 没有任何测试文件提到旧路径，删除旧路径不会让既有用例失去夹具 |

另：`scripts/tests/` 里没有用例枚举 `skills/` 目录的完整文件清单，所以新增 `atb-test-writing.md` 不会触发「多出一个文件」类的断言。

### 未覆盖范围

- SPEC-03、SPEC-04、SPEC-05 的文档内容正确性：只能人工核对，本单不写字句匹配测试。
- SPEC-02 里「适用范围说明」的文字是否清楚：链接是否有效由 SC-02 验证，文字是否恰当由人工核对。
- 各宿主（ZCode、Codex、Trae）是否真的能在自己的界面里发现并打开这份规范：自动化测试只能证明文件在包里、链接能解析，宿主侧的实际发现需要人工在目标宿主抽查。
- 根 `AGENTS.md` 与主 `SKILL.md` 的职责划分是否仍然清楚：人工核对。

SC-05 修订（`testOldPathsKeepNoSpecBody`）：根据续跑答复，两处旧路径均须删除。输入仍为真实工作区，预期改为对应父目录不含旧入口文件名，覆盖空文件和断开的软链接。

## 具体用例

### SPEC-01 唯一真源落在主技能目录并随包发布

#### 正常流程

##### SC-01 分发包内的 ATB 测试规范只有一份且位于主技能目录

对应规格：SPEC-01、SPEC-06。验证 npm 分发包里有且只有一份测试规范，位置是 `skills/agent-team-board/atb-test-writing.md`，且不再带宿主私有目录里的旧副本。

- 前置数据：真实项目根；测试世界已复位；输出目录 `/mock/atb-npm-output` 在打包前不存在。
- 入口操作：经 litenvi 模拟的 `npm pack --json` 生成安装包，读取包的文件清单和包内文件内容。
- 预期：
  1. 打包退出码为 0。
  2. 清单含 `skills/agent-team-board/atb-test-writing.md`，其内容含一级标题「ATB 测试用例编写规范」。
  3. 清单里文件名含 `atb-test-writing` 的路径只有这一个。
  4. 清单里没有 `.codex/` 或 `.trae/` 开头的路径。
- 观测位置：`report.files` 的路径集合；`read('skills/agent-team-board/atb-test-writing.md')`。
- 不应发生的变化：不写真实磁盘，产物只在内存卷。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs",
  "method": "testSpecShippedOnceInMainSkill"
}
```

#### 异常流程

##### SC-05 仓库旧路径不再保留测试规范正文

对应规格：SPEC-01（主）、SPEC-06。验证仓库里带一级标题「ATB 测试用例编写规范」的文件只有真源这一份；`.codex` 与 `.trae` 下的旧路径均已删除，连软链接也不能保留。

- 前置数据：真实仓库的 `skills/`、`.codex/`、`.trae/` 目录，只读。
- 入口操作：测试世界复位后，用 `lite-fs` 读取真实仓库文件；递归列出 `skills/` 下的 `.md` 文件并逐个读取。
- 预期：
  1. `skills/agent-team-board/atb-test-writing.md` 存在且含该一级标题。
  2. `skills/` 下含该一级标题的 `.md` 文件恰好是 `['skills/agent-team-board/atb-test-writing.md']`。
  3. `.codex/skills/atb-test-writing/SKILL.md`、`.trae/skills/atb-test-writing/SKILL.md` 各自：不存在，或存在但不含该一级标题。
- 观测位置：真实仓库文件内容。
- 不应发生的变化：只读，不修改仓库。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs",
  "method": "testOldPathsKeepNoSpecBody"
}
```

### SPEC-02 主技能提供按需读取入口

#### 正常流程

##### SC-02 主技能 SKILL.md 有指向测试规范的可用入口

对应规格：SPEC-02。验证主技能文档里有站内链接落到测试规范，并且沿链接读得到正文。

- 前置数据：真实项目根；测试世界已复位。
- 入口操作：模拟 `npm pack`，读取包内 `skills/agent-team-board/SKILL.md`，提取其中的站内相对链接（去掉锚点和外网地址），按该文件所在目录解析。
- 预期：
  1. 打包退出码为 0。
  2. 解析后的链接目标包含 `skills/agent-team-board/atb-test-writing.md`。
  3. 读取该目标，内容含一级标题「ATB 测试用例编写规范」。
- 观测位置：从 `SKILL.md` 提取的链接目标列表；包内文件内容。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs",
  "method": "testMainSkillLinksToSpec"
}
```

### SPEC-03 验证流程与现行规定一致

没有自动化用例。验证方式是人工核对：规范里的验证流程是否与根 `AGENTS.md` 和项目当前设置一致，是否保留了真实入口、环境隔离、先红后绿、可诊断断言和资源清理等要求。

### SPEC-04 Agent 用例装配说明衔接 REQ-20261130-002

没有自动化用例。验证方式是人工核对：规范是否按 dev 上现有装配（`initAdapter`、`i_createMockAgent`、`i_createHumanTerminal`）说明两种宿主的工具契约、钩子拒绝与工具失败的区分、真实副作用和会话生命周期，并且没有把尚未确认完成或尚未发布的迁移写成已具备的能力。

### SPEC-05 语义要求与静态约束各归其位

没有自动化用例。验证方式是人工核对：规范是否只保留需要语义判断的要求，静态约束是否引用现行规则名，过时规则名是否已清除，访问前缀与方法注释说明是否与现行规则一致。

### SPEC-06 引用、链接与入口全部接通

#### 正常流程

##### SC-03 通用 Node 分析指引链接到测试规范的新位置

对应规格：SPEC-06。验证 `skills/litenvi-refine/references/node.md` 里有站内链接落到测试规范真源。

- 前置数据：真实项目根；测试世界已复位。
- 入口操作：模拟 `npm pack`，读取包内 `skills/litenvi-refine/references/node.md`，提取站内相对链接，按 `skills/litenvi-refine/references/` 解析。
- 预期：
  1. 打包退出码为 0。
  2. 解析后的链接目标包含 `skills/agent-team-board/atb-test-writing.md`。
- 观测位置：从 `node.md` 提取的链接目标列表。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs",
  "method": "testNodeReferenceLinksToSpec"
}
```

#### 异常流程

##### SC-04 测试规范与主技能的站内相对链接在包内全部有效

对应规格：SPEC-06。验证迁移后真源内部和主技能内部的每条站内链接都指向包里真实存在的文件，防止文档搬家后按旧位置写的相对路径失效。

- 前置数据：真实项目根；测试世界已复位。
- 入口操作：模拟 `npm pack`，分别读取 `skills/agent-team-board/SKILL.md` 和 `skills/agent-team-board/atb-test-writing.md`，对每条站内相对链接按所在目录解析，再在包的文件清单里查找。
- 预期：
  1. 打包退出码为 0，且清单里已有真源（没有真源时直接失败，不继续检查链接）。
  2. 两份文档各自的站内链接数量都大于 0（否则无法判断链接是否有效）。
  3. 每条链接的解析目标都在包的文件清单里。
- 观测位置：包的文件清单 `report.files`；失败信息指出是哪份文档的哪条链接、解析到了哪个不存在的路径。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs",
  "method": "testSpecLinksResolveInPackage"
}
```

