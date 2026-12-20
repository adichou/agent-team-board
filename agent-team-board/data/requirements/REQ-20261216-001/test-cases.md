# 测试用例 — REQ-20261216-001 允许 Agent 在 AI 开发过程中修改和提交根目录下的产品文档

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本条目为 v2 模式（已引入 litenvi-node）：分析阶段只登记本单新行为的红灯用例，护栏断言（照旧拦截、既有行为保持）并入红灯用例体内作为边界段。

## 用例统计

- **总数**：7 例（SC-01 ~ SC-07），全部为分析轮登记的红灯用例（登记时 0 通过 / 7 红灯；实现并入工作区后 7 例全绿，见下方红绿记录）；护栏断言以边界段并入 SC-01 / SC-04 / SC-05 / SC-07 用例体，不单独立例。
- **规格维度与用例分布**：
  - SPEC-01 产品文档范围：SC-01（1 例，SC-04 为其提交侧印证）。
  - SPEC-02 修改放行：SC-01、SC-02（2 例）。
  - SPEC-03 提交放行：SC-03、SC-04（2 例，SC-05 为其锁条件面）。
  - SPEC-04 收口自动进 dev：SC-06（1 例）。
  - SPEC-05 既有收口机制保持：SC-07（1 例）。
  - SPEC-06 工作区提交拦截形态：SC-05（1 例，SC-04 边界段为形态面）。
  - SPEC-07 清单外与边界形态保持：并入 SC-01 / SC-05 边界段（豁免专用用例，见该规格条目）。
- **测试文件与方法**：
  - `scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs`——`testMainRepoWriteExpansion`（SC-01）、`testWorktreeWriteExpansion`（SC-02）、`testWorktreeCommitAllowed`（SC-03）、`testMainRepoCommitChannelExpansion`（SC-04）、`testWorktreeCommitLockCondition`（SC-05）：真盘临时世界 + 真实 CLI 认领出工作区 + 按 hooks.json 调起守卫副本，放行后的命令由用例真实执行并核对提交结果。
  - `scripts/tests/bin/agent/root-doc-closeout-req-20261216-001.test.mjs`——`testCommittedProductDocRidesCloseout`（SC-06）、`testCommittedAndUncommittedDocsSplit`（SC-07）：内存 Git 世界 + 真实 atb CLI 跑 loop next / claim / report / run receipt，收口合回走生产分组提交代码。
- **执行命令**：`npm run lint`；`node --test scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs scripts/tests/bin/agent/root-doc-closeout-req-20261216-001.test.mjs`。
- **当前红绿（2026-12-16，交回分析轮修订后）**：lint 0 错误 0 警告；用例 7 跑 7 绿。登记时（实现前）7 跑 7 红，红灯均为有效断言失败（现行实现把 DESIGN/LICENSE/语言变体按受保护源码拦截、工作区根文档提交无放行通道、收口把未登记已提交根文档带回主仓），非缺依赖、解析失败或环境穿透；开发轮（dev-29）实现停放在工作区后复跑 6 绿 1 红——SC-02 红为用例自身缺陷（见该用例修订记录），修订用例体后复跑 7 例全绿。
- **用例影响（对既有用例的反查结论，已复测）**：按被改动入口反查全部调用痕迹——
  - 豁免名单入口（`scripts/state-guard.mjs` 的 `f_isExemptRootDocName` / `f_exemptRootDocNames`）：`hooks.test.mjs` S5 / S5c 只断言现行成员（README、GUIDE、GUIDE_en）放行，名单扩容不影响其通过——**不受影响**（复测 20/20 通过，含 worktree-guard 全部场景）；
  - 工作区源码写入入口（`f_worktreeSourceHit`）：`worktree-guard-req-20261125-005.test.mjs` 全部场景以 `scripts/web/app.js` 为写目标（非产品文档），拦截行为不变——**不受影响**；
  - 主仓提交通道②（`f_pathspecIsExemptRootDoc`）：`commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs` 只断言裸提交拦截与提示文案——**不受影响**（复测通过）；
  - 收口归组入口（`scripts/lib/worktree.mjs` 的 `f_groupChangedPaths` / `f_registeredRootDocsOf`）：`root-doc-closeout-req-20261213-003.test.mjs` SC-01 ~ SC-05 的文档改动均为**上报时未提交**形态，本单只给「工作分支上已提交」的产品文档改动新增 doc 组路径，未提交形态的分组结果逐例不变——**不受影响**（复测 5/5 通过）；`worktree-lifecycle-req-20261125-005.test.mjs` 与 `worktree-deps-link-bug-20261212-011.test.mjs`（复测合计 74/74 通过）的排除口径段不触及产品文档已提交形态——**不受影响**；
  - 非工作区收口路径（`scripts/lib/git-flow.mjs` 的 `isRootLevelDoc` 忽略口径）：主仓内 Agent 提交的产品文档改动随提交直接落在来源分支上，收口时已不在脏集合，忽略口径无需变化——**不受影响**。
- **未覆盖范围说明（非登记项）**：守卫对「产品文档正文引用的本地图片」随名单扩容的联动（BUG-20260927-001 既有机制按名单自动跟随，无新增行为）；customDocs 清单文档（如 `API-bin.md`）的既有豁免（REQ-20260922-003 既有行为，不属本单变化）；收口异常恢复（主仓同文档冲突、重试合回）为 REQ-20261213-003 既有机制，已由其 SC-05 覆盖且行为不变。

## 具体用例

### SPEC-01 产品文档范围：修改与提交放开范围按上列「产品文档」全集执行——相比现行豁免集合（README/CHANGELOG/FEATURES/AGENTS/GUIDE + 版本记录 customDocs），本单新增放开 `DESIGN.md`、`LICENSE.md` 与七类标准键的语言变体 `README_<lang>.md`、`GUIDE_<lang>.md`（既有）、`FEATURES_<lang>.md`、`CHANGELOG_<lang>.md`、`AGENTS_<lang>.md`、`DESIGN_<lang>.md`、`LICENSE_<lang>.md`。customDocs 清单内的自定义发布文档（如 `API-bin.md`）沿用既有豁免口径，不因本单变化。

范围扩展的可观察结果由 SC-01（修改侧新成员放行）与 SC-04（提交侧新成员放行，见 SPEC-03 条目）共同印证。

#### 正常流程

##### SC-01 主仓无锁修改新增产品文档放行

- 对应规格：SPEC-01（范围新成员）、SPEC-02（修改放行主仓面）；边界段对应 SPEC-07（点号命名变体与清单外根文档照旧拦截）。
- 前置数据：真盘临时世界（插件根 = 项目根），根目录基线含 DESIGN.md / LICENSE.md / README.md / NOTES.md，无任何认领锁。
- 真实入口操作：mock Agent 经宿主 Write / Edit 工具（按 hooks.json 调起守卫副本裁决）依次写 DESIGN.md、LICENSE.md、README_zh.md（新建）。
- 明确预期与独立观测：三份产品文档均无锁放行且写入生效（放行后由用例施加写入并直读文件核对）；边界段——同法写 `README.en.md`（点号命名变体）与 `NOTES.md`（清单外根文档）仍被拦截且 NOTES.md 内容不变。
- 实际文件/方法：`scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs` 的 `testMainRepoWriteExpansion`。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs", "method": "testMainRepoWriteExpansion"}
```

### SPEC-02 修改放行（主仓 + 工作区）：Agent 在主仓与独立开发工作区内修改、新建产品文档不需要认领锁——产品文档整体并入既有「根第一层纯文档无锁可改」豁免集合（写入 Write/Edit 与 Bash 改写同一口径，工作区内与主仓同一份文档名单）；产品文档正文引用的本地图片随文档同口径放行（沿用 BUG-20260927-001 既有机制）。源码目录、看板目录 `agent-team-board/`、`runtime/` 应用数据与清单外路径的既有保护一概不变。

主仓面由 SC-01 印证，工作区面由 SC-02 印证（同一份文档名单两处生效）。

#### 正常流程

##### SC-02 工作区内产品文档无锁修改放行

- 对应规格：SPEC-02（修改放行工作区面）。
- 前置数据：真实 CLI 认领条目（系统创建独立工作区）后清空全部认领锁，模拟「非实施会话」场景。
- 真实入口操作：经守卫裁决写工作区根目录 GUIDE_zh.md（新建）与 DESIGN.md（Edit 既有）。
- 明确预期与独立观测：两份产品文档无锁放行且写入生效（放行后由用例施加写入并直读文件核对）；对照段——同法写工作区内 `scripts/web/app.js`（源码）仍被拦截且内容不变。
- 修订记录（2026-12-16 交回分析轮）：首版用例体漏对 DESIGN.md 施加 Edit 写入效果——守卫是裁决器只判不写，末行「DESIGN.md 写入应生效」断言无可满足路径，属用例装配缺陷（开发轮 dev-29 据此交回分析，非实现问题）；本轮按登记说明修订用例体：移除登记说明里没有的 DESIGN.md 预置写入，放行后对 GUIDE_zh.md 与 DESIGN.md 都施加写入并直读核对。登记说明与引用块逐字未变。
- 实际文件/方法：`scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs` 的 `testWorktreeWriteExpansion`。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs", "method": "testWorktreeWriteExpansion"}
```

### SPEC-03 提交放行（独立工作区新通道 + 主仓通道扩展）：Agent 在条目独立开发工作区内经 Bash `git commit` 提交工作区根目录产品文档改动放行，须同时满足四个条件：①pathspec 全为该工作区第一层的产品文档或其正文引用的本地图片（不带 glob 元字符、magic 前缀等不可静态核验形态）；②提交主题行符合「类型: 描述 单号」规范（复用既有 validateCommitSubject 校验）；③该工作区所属条目持有未过期认领锁（AI 开发过程中认领即在）；④命令带 pathspec（git --only 语义，无裸提交 / -a / --amend）。主仓内既有通道②（插件根第一层豁免发布文档提交，pathspec 全为豁免文档 + 主题合规，无需认领锁）同口径扩展到产品文档全集，行为规则不变。

工作区新通道由 SC-03 印证；主仓通道扩展与形态边界由 SC-04 印证；锁条件面由 SPEC-06 条目的 SC-05 印证。

#### 正常流程

##### SC-03 持条目锁时工作区合规提交产品文档放行且提交落盘

- 对应规格：SPEC-03（工作区新通道四条件全满足的放行面）。
- 前置数据：真实 CLI 认领条目（认领锁在效），工作区内 DESIGN.md 有未提交改动。
- 真实入口操作：mock Agent 侧发起 `git commit -m "doc: 更新设计说明 <单号>" -- DESIGN.md`（cwd = 工作区），守卫放行后命令真实执行。
- 明确预期与独立观测：守卫不拦截；命令执行退出码 0；工作分支最新提交主题含单号且触及 DESIGN.md（git log 核对）；`git status --porcelain` 显示 DESIGN.md 无未提交遗留。
- 实际文件/方法：`scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs` 的 `testWorktreeCommitAllowed`。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs", "method": "testWorktreeCommitAllowed"}
```

##### SC-04 主仓通道②接受产品文档全集合规提交

- 对应规格：SPEC-03（主仓通道扩展）、SPEC-01（新成员可提交）；边界段对应 SPEC-06（pathspec / 主题形态拦截）。
- 前置数据：主仓内 DESIGN.md 有未提交改动，无认领锁（主仓通道②无需锁，现行口径）。
- 真实入口操作：mock Agent 侧发起合规 pathspec 提交（cwd = 主仓），守卫放行后命令真实执行；随后对四种不可放行形态逐个取守卫裁决。
- 明确预期与独立观测：合规提交放行且真实落盘（dev 最新提交主题含单号、触及 DESIGN.md）；边界段——pathspec 混入源码、glob 元字符、magic 排除前缀、主题缺单号四种形态均被拦截。
- 实际文件/方法：`scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs` 的 `testMainRepoCommitChannelExpansion`。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs", "method": "testMainRepoCommitChannelExpansion"}
```

### SPEC-04 收口自动进 dev（q2 选 A）：收口合回时，工作分支上已提交的产品文档改动（含 Agent 按 SPEC-03 合规提交的部分）随本单 doc 组自动提交进 dev——提交即视同已登记，不需要条目 README 里预先手写登记标记；dev 上文档提交主题照旧为「doc: 标题 单号」，与其他 doc 组内容合并为同一组提交。

#### 正常流程

##### SC-06 已提交的产品文档随收口 doc 组进 dev

- 对应规格：SPEC-04（提交即视同已登记）。
- 前置数据：内存 Git 世界（dev 基线含 DESIGN.md），真实 atb CLI 领取并认领出独立工作区；条目 README 无登记标记。
- 真实入口操作：在工作区给 DESIGN.md 追加本单小节并以合规主题提交（过程提交），随后 `atb report --run` + reported 回执触发收口合回。
- 明确预期与独立观测：回执自动收口 committed；dev 出现触及 DESIGN.md 的 doc 组提交（git log 按路径核对）；dev 提交树 DESIGN.md 含本单小节（git show）；主仓 porcelain 无 DESIGN.md 未提交行（不再按未登记带回）；dev 前进且工作区目录删除。
- 实际文件/方法：`scripts/tests/bin/agent/root-doc-closeout-req-20261216-001.test.mjs` 的 `testCommittedProductDocRidesCloseout`。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-closeout-req-20261216-001.test.mjs", "method": "testCommittedProductDocRidesCloseout"}
```

### SPEC-05 既有收口机制保持：上报时仍未提交的产品文档改动照旧按 REQ-20261213-003 登记标记（`<!-- atb:root-docs … -->`）决定去留——登记的随 doc 组提交，未登记未提交的照旧按 REQ-20260923-002 带回主仓保留为未提交差异；非产品文档的根第一层文档照旧不随收口提交。登记标记机制本身保持有效，本单只是让「已提交」成为另一条进入 doc 组的路径。

#### 正常流程

##### SC-07 已提交与未提交的产品文档收口各按其路径处理

- 对应规格：SPEC-05（未提交未登记照旧带回）、SPEC-04（已提交进 doc 组，两形态并存对照）。
- 前置数据：同 SC-06 世界（另含 GUIDE.md 基线），条目 README 无登记标记。
- 真实入口操作：工作区内 DESIGN.md 改动以合规主题提交（已提交形态），GUIDE.md 追加本单小节但保持未提交、无登记标记，随后 report + reported 回执收口。
- 明确预期与独立观测：收口 committed；DESIGN.md 进 dev 的 doc 组提交且 dev 树含本单小节；GUIDE.md 不进任何本单提交、带回主工作区保留为未提交差异（porcelain 有该文件行）、dev 内容保持基线（git show 核对）；工作区删除。
- 实际文件/方法：`scripts/tests/bin/agent/root-doc-closeout-req-20261216-001.test.mjs` 的 `testCommittedAndUncommittedDocsSplit`。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-closeout-req-20261216-001.test.mjs", "method": "testCommittedAndUncommittedDocsSplit"}
```

### SPEC-06 工作区提交拦截形态：SPEC-03 四个条件任一不满足即拦截，不产生提交——pathspec 混入非产品文档路径（源码、看板数据 `agent-team-board/`、`runtime/` 应用数据、非第一层路径）、pathspec 含 glob 元字符或 magic 前缀、无 pathspec 裸提交、`-a` / `--amend` / `-F` 等不可静态核验形态、主题行缺条目单号或不符合「类型: 描述」规范、工作区所属条目无未过期认领锁（无锁 / 锁已过期 / 只有别的条目的锁 / 工作区目录名无法归属条目或 .git 指针损坏）。拦截原因说明合规通道。

锁条件面由 SC-05 印证（无锁 / 过期锁 / 别条目锁均拦截且原因说明需该条目认领锁）；pathspec / 主题形态面由 SC-04 边界段印证（该条目引用块的四种拦截裁决）。另有 SC-04 的守卫裁决对照覆盖主仓侧同形态拦截。

#### 异常流程

##### SC-05 工作区提交产品文档的条目锁条件与清单外文档拦截

- 对应规格：SPEC-06（锁条件三态）、SPEC-03（持锁放行面）；边界段对应 SPEC-07（清单外根文档持锁提交照旧拦截）。
- 前置数据：真实 CLI 认领条目，工作区 DESIGN.md、GUIDE.md、NOTES.md 各有未提交改动。
- 真实入口操作与预期（按序）：①持本条目锁提交 GUIDE.md（合规主题 + pathspec）→ 放行（本单新行为，红灯断言）；②清空锁后提交 DESIGN.md → 拦截且原因说明需该条目认领锁、改动保持未提交；③放回 48 小时前的过期锁 → 拦截；④只有别的条目的新鲜锁 → 拦截；⑤恢复本条目锁后提交 NOTES.md（清单外根文档）→ 拦截且改动保持未提交。
- 实际文件/方法：`scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs` 的 `testWorktreeCommitLockCondition`。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs", "method": "testWorktreeCommitLockCondition"}
```

### SPEC-07 清单外与边界形态保持：点号命名变体（`README.en.md`）与不在产品文档清单、又不在 customDocs 清单内的根第一层文档（如自建的 `NOTES.md`）照旧按受保护源码处理——修改须认领锁（主仓）/ 本条目认领锁（工作区），提交无放行通道；工作区内产品文档以外的根文档提交照旧拦截。GUIDE 及其语言变体的既有放行口径不变。

豁免专用用例：本规格全部为「照旧拦截」护栏断言，已并入 SC-01 边界段（主仓写点号命名变体与清单外根文档拦截、内容不变）与 SC-05 边界段（工作区持锁提交清单外根文档拦截、改动保持未提交），不设独立可执行用例；下方引用块即承载这些边界段的两个用例。

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs", "method": "testMainRepoWriteExpansion"}
```

```code-ref-js
{"path": "scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs", "method": "testWorktreeCommitLockCondition"}
```
