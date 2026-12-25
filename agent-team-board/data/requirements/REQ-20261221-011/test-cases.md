# 测试用例 — REQ-20261221-011 arch 目录纳入受保护路径，代码检视与发布清单对比标出受保护文件

> v2（已引入 litenvi）：分析阶段只登记本单新行为的红灯用例；护栏用例不登记。登记引用当前红灯是预期，随本单实现转绿。

## 用例统计

- 总数：7 例红灯用例（SC-01 ～ SC-07），分布于 4 个测试文件；全部为真实行为用例（无占位）。
- 规格维度与用例：
  - SPEC-01 清单文件定名与登记方式 → SC-01（1 例）
  - SPEC-02 本仓库登记 `arch/**` → SC-02（1 例）
  - SPEC-03 代码检视报告标出受保护文件 → SC-03（1 例）
  - SPEC-04 发布清单对比标出与筛选 → SC-04（1 例）
  - SPEC-05 判定按项目自己的清单，通用不限 `arch/` → SC-05、SC-06（2 例；SC-04 的夹具清单登记 hooks/**，在发布清单对比面同证通用性）
  - SPEC-06 新增界面文案中英文同步 → SC-07（1 例）
- 涉及测试文件与方法：
  - `scripts/tests/bin/commands/protected-paths-arch-req-20261221-011.test.mjs`：`testProtectedListFileExistsAndValid`、`testProtectedListRegistersArchGlob`（bin/commands 分区，沿 arch-api-manifest-req-20261221-005 先例：模拟 npm pack 取 bin 入口证据，lite-fs exclude 仓库根透传读真实文件）
  - `scripts/tests/ui/requirements/dev-changes-protected-req-20261221-011.test.mjs`：`testReviewMarksProtectedConfigFiles`、`testReviewUsesProjectOwnListHooks`、`testReviewWithoutListStaysAsIs`（真实页面 + 真实检视生成管线）
  - `scripts/tests/ui/build/release-diff-protected-req-20261221-011.test.mjs`：`testReleaseDiffMarksAndFiltersProtected`（真实页面 + 真实清单对比接口）
  - `scripts/tests/ui/site/i18n-protected-req-20261221-011.test.mjs`：`testProtectedUiCopyI18nSync`（页面 i18n 层真实词典，Node 契约加载）
- 验证命令（v2 口径，只跑 lint 与本单关联用例）：
  - `npm run lint`（0 错误 0 警告）
  - `node --test scripts/tests/bin/commands/protected-paths-arch-req-20261221-011.test.mjs`
  - `node --test scripts/tests/ui/requirements/dev-changes-protected-req-20261221-011.test.mjs`
  - `node --test scripts/tests/ui/build/release-diff-protected-req-20261221-011.test.mjs`
  - `node --test scripts/tests/ui/site/i18n-protected-req-20261221-011.test.mjs`
- 红绿基线（分析轮，2026-12-24）：7 例全部红灯（清单文件缺失 / protected 字段不存在 / 徽标与开关未实现 / 词典未登记），断言失败均为 ERR_ASSERTION；实现合回后转绿。2026-12-25 复核轮（run-20261225-022801-55f2）未改动 4 个测试文件（内容哈希与领取快照逐一一致），7 个引用块与领取记录逐字一致、按「领取时已有登记」免红灯重验（不执行、不 lint）；本轮抽查红灯前提仍成立：清单文件仍缺失、词典无「受保护」「只看受保护」词条、case-dev-changes.mjs 与 release-inspect.mjs 无受保护逻辑。
- 开发轮验证（2026-12-25，run-20261225-1409）：实现落盘后 7 例全绿——4 个测试文件各自 `node --test` 单跑通过；全项目 `npm run lint`（`eslint . --max-warnings 0`）0 错误 0 警告；`atb report --dry-run` 通过（无未登记开发新增用例，README 6 项规格均有对应用例）。界面用例稳定性复核（v2）：3 个 UI 文件单跑循环 5 轮全部通过；同族并行各一次通过——与 ui/requirements 既有 3 文件并行 11/11、与 ui/build release-diff 族既有 3 文件并行 10/10、与 ui/site i18n 族既有 2 文件并行 7/7。
- 相邻条目口径（2026-12-25 复核，run-20261225-022801-55f2）：REQ-20261221-004（清单对比改四组、检视分类来源改读「项目目录」；已重新接受、分析未完成）与 REQ-20261224-003（设置「项目目录」面板骨架、受保护路径分区迁入；分析完成、转入计划）均未实施；本单 7 例按现行结构验证，夹具对组数、组名与设置页分区位置不作依赖（SC-03 ～ SC-06 夹具文件在 004 的「配置文件」分类下仍全部落入配置组），协调口径见 README SPEC-01 / SPEC-03 / SPEC-04 注记与 design.md「与相邻条目的协调」。
- 用例影响（既有用例反查，详见 design.md「受影响既有用例与反查结论」）：无需要修订断言的既有用例。数据面改动是「行内加 `protected` 布尔 + 摘要行受保护段（仅 N>0 时）+ 受保护徽标/开关（仅存在受保护行时）」，既有用例的夹具均无受保护路径清单，断言按 path 映射、`includes` 或空数组深比较，全部不受影响；反查覆盖 dev-changes 消费用例（config-classify、code-changes-config-scope、item-report、product-docs、swift-review-changes 等）、release-diff 用例（release-diff-rules、release-diff-layout、release-diff-config-scope 等）、004 拦截用例与设置页渲染用例。
- 护栏（不登记红灯）：收口拦截 / 人工确认流程由 REQ-20261220-004 既有用例保证（`scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs`）；设置页只读展示由 BUG-20261224-004 用例保证；无清单项目清单对比「与现在一致」由 release-diff 系列既有用例连带保证（实现若无条件加徽标/开关会破坏它们）。

## 具体用例

### SPEC-01 清单文件定名与登记方式

清单文件定名与登记方式：受保护路径清单是仓库根 `arch/protected-paths.json`（JSON、随 git 管理），格式 `{"version": 1, "paths": ["模式", …]}`。文件名以本单分析结论定为 `protected-paths.json`——与 REQ-20261220-004 实现里的既定常量一致，不改代码。每个项目用自己仓库里的清单；清单读取维持现状：上报收口与各展示面在各自执行时点按项目根现读，不缓存，清单改动即时生效。设置页「受保护路径」一节维持只读展示（显示清单文件位置与生效模式），不提供编辑——清单进 git 后由人工改文件、走受保护合回。该分区的所在面板随 REQ-20261224-003 迁入「项目目录」面板（迁移不改只读形态与数据源），本单只约束「只读展示、数据源为仓库根清单」，不约束分区所在面板，两单互不阻塞。

#### 正常流程

##### SC-01 本仓库受保护路径清单文件存在且形状合法

前置：仓库工作区（新克隆等价）。入口：真实文件读取（lite-fs 透传真实盘，bin 入口经模拟 npm pack 装配）。操作：读 `arch/protected-paths.json` 原文并解析。预期：文件存在且为合法 JSON 对象（红灯：当前缺失）；`paths` 为字符串数组；`version` 为 1。独立观测：文件原文解析结果，不是实现返回值。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/protected-paths-arch-req-20261221-011.test.mjs",
  "method": "testProtectedListFileExistsAndValid"
}
```

#### 异常流程

豁免专用用例：清单损坏（JSON 坏、paths 非字符串数组）的兜底是 REQ-20261220-004 SPEC-08 的既有行为（宁可误拦全转人工），由 004 用例护栏保证；本单交付的清单内容受控（随本单合回），异常形状不属于本单新行为。

### SPEC-02 本仓库登记 `arch/**`

本仓库登记 `arch/**`：在本仓库创建 `arch/protected-paths.json`，登记 `{"version": 1, "paths": ["arch/**"]}`，即 `arch/` 下全部文件（公共接口清单、受保护路径清单自己、后续新增的架构文件）都被保护。AI 改动 `arch/` 下任何文件后上报，不自动合回、停等待人工确认，流程完全按 REQ-20261220-004（拦截、挂起详情、确认合回、退回修改都是 004 的既有行为，本单只登记）。登记即生效于新克隆的仓库：不依赖任何本机看板配置。注：本单自身收口时清单文件还没进主仓，主仓读取不到清单，本单改动不受拦截；清单随本单合回 dev 后，后续触及 `arch/**` 的条目才开始被拦截。

#### 正常流程

##### SC-02 清单登记 arch/** 保护全部架构文件

前置：同 SC-01。入口：真实文件读取。操作：解析清单 `paths`。预期：`paths` 含 `arch/**`（红灯：当前缺失）；`arch/` 下只登记通配模式、不逐文件枚举（防漏新文件）。拦截与确认流程行为按 004 规格由其用例护栏保证，不在本例重复驱动。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/protected-paths-arch-req-20261221-011.test.mjs",
  "method": "testProtectedListRegistersArchGlob"
}
```

### SPEC-03 代码检视报告标出受保护文件

代码检视报告标出受保护文件：报告「配置变更」一节按项目自己的受保护路径清单判定每个配置文件是否受保护（命中任一模式、或该文件是清单文件自身，与收口拦截同一判定语义），并把判定结果带全三处——①落盘 dev-changes.md：「配置变更」小节里受保护文件排在同笔提交其余配置文件之前，文件行行尾带「（受保护）」标记，行数统计照旧（`+N −M`）；②界面数据载荷：聚合配置清单与逐笔配置清单每行带 `protected` 布尔字段（无清单项目一律 false）；③界面：配置变更摘要行计数在最前带「受保护 N」段（N 为逐笔触达中受保护的文件次数，N=0 时不出现该段），详情弹层每笔提交内受保护文件列在其余配置文件之前、文件行带「受保护」徽标。本次没有受保护文件改动时，三处都与现在完全一致（无标记、无计数段、排序不变）。注：REQ-20261221-004 合入后，「配置变更」检查项的归类来源将改为「项目目录」配置（004 SPEC-07：配置文件条目 → 配置变更，未命中条目的文件仍按现有规则归类）；本单的受保护判定与三处落点叠加在归类结果上——无论一份配置文件因内置规则还是项目目录条目进入该节，判定语义、排序与标记口径都不变，本单不改 004 的分类来源。

#### 正常流程

##### SC-03 检视报告配置变更标出受保护文件（数据/落盘/摘要/弹层）

前置：项目清单 `arch/**`；一笔关联提交同时改 `arch/stack-interface.json`（+1 −1，受保护）与 `eslint.config.mjs`（+1 −1，普通）。入口：真实页面点「代码检视」走真实生成管线；读载荷围栏、落盘小节、摘要行、详情弹层。预期：arch 行 protected===true、eslint 行 false（聚合与逐笔同 flag）；md arch 行带（受保护）且位于 eslint 行前；摘要行 `受保护 1 · 新增 0 · 修改 2 · 删除 0`；弹层 arch 行带「受保护」徽标且排前、eslint 行不带。独立观测：落盘 md 与页面 DOM，非实现返回值。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/dev-changes-protected-req-20261221-011.test.mjs",
  "method": "testReviewMarksProtectedConfigFiles"
}
```

#### 异常流程

豁免专用用例：清单无法解析时的检视展示——收口按 004 SPEC-08 拦截在先（改动集整体转人工，不会自动合回），检视报告在收口前生成、读不到有效清单时按无标记展示即可，与「无受保护改动时与现在一致」同形，不单独设例。

### SPEC-04 发布清单对比标出与筛选

发布清单对比标出与筛选：构建页清单对比（dev 相对 main）各组的文件行按项目自己的受保护路径清单判定并带 `protected` 布尔；存在受保护文件时，受保护行带「受保护」徽标（与既有「补充」徽标同形态），且清单对比提供「只看受保护」筛选开关——开启后各组列表只剩受保护行，关闭恢复全部；没有受保护文件时不出现徽标与开关，界面与现在一致。分组结构以实现时点的清单对比为准：当前 dev 为三组（配置变更 / 公开接口变更 / 产品文档变更），本单红灯用例按此结构验证；REQ-20261221-004 已人工确认将改为四组（SKILLS 文件 / 配置文件 / 产品使用文档 / 对外接口文件），本单的标记与筛选按「全部组」生效，不钉死组数与组名，004 先合或后合都不改变本单行为，两单互不等待、互不改写对方规格。

#### 正常流程

##### SC-04 清单对比标出受保护文件并可只看受保护

前置：项目清单 `arch/**` + `hooks/**`；dev 相对 main 新增 `arch/protected-paths.json`（清单文件自身，受保护）、`hooks/hooks.json`（命中 hooks/**）并修改 `tsconfig.json`（不受保护）。入口：真实页面打开构建页清单对比页签；同源接口 `GET /api/build/release-diff`。预期：三行 protected 为 true/true/false（红灯：undefined）；受保护行带「受保护」徽标、普通行不带；开关出现，点后只剩两行受保护文件（tsconfig.json 消失）、再点恢复三行。独立观测：接口行字段 + 页面文件行数量与文本。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-protected-req-20261221-011.test.mjs",
  "method": "testReleaseDiffMarksAndFiltersProtected"
}
```

#### 异常流程

豁免专用用例：「无受保护文件时不出现徽标与开关」由 SC-06（检视面）与既有 release-diff 用例（夹具无清单，若实现无条件渲染会破坏其行文本断言）连带保证，不另设例；清单对比读取失败态沿用既有「重试」闭环，本单不改。

### SPEC-05 判定按项目自己的清单，通用不限 `arch/`

判定按项目自己的清单，通用不限 `arch/`：SPEC-03、SPEC-04 的判定只读该项目仓库根的清单文件，登记任何模式（如 `hooks/**`）在两处展示同样生效；没有清单文件的项目两处都不标（与现在一致）；清单文件自身被改动时，两处都把它视为受保护（与收口拦截口径一致）。

#### 正常流程

##### SC-05 项目自己的清单（hooks/**）在检视报告同样生效

前置：项目清单只登记 `hooks/**`；一笔关联提交新增 `hooks/hooks.json`（+3 −0，受保护）并修改 `eslint.config.mjs`（+1 −1，普通）。入口：真实页面生成检视报告。预期：hooks 行 protected===true、eslint 行 false；摘要行 `受保护 1 · 新增 1 · 修改 1 · 删除 0`。发布清单对比面的 hooks/** 通用性由 SC-04 夹具同证（其清单登记 hooks/**，hooks 行标受保护）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/dev-changes-protected-req-20261221-011.test.mjs",
  "method": "testReviewUsesProjectOwnListHooks"
}
```

##### SC-06 无清单项目检视报告与现在完全一致

前置：项目无清单文件；一笔关联提交新增 `arch/demo.json` 并修改 `eslint.config.mjs`。入口：真实页面生成检视报告。预期：聚合与逐笔每行 protected===false；落盘小节无（受保护）标记且配置照常列出；摘要行保持现有格式且无「受保护」段。清单文件自身被改时两处视为受保护：SC-03 / SC-04 的受保护行都含清单文件自身（arch/protected-paths.json 由自保护 + arch/** 双重命中）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/dev-changes-protected-req-20261221-011.test.mjs",
  "method": "testReviewWithoutListStaysAsIs"
}
```

### SPEC-06 新增界面文案中英文同步

新增界面文案中英文同步：本单新增的界面固定文案（徽标与弹层组名「受保护」、筛选开关「只看受保护」）按仓库约定登记进 `scripts/web/i18n.js` 词典，中文原文为键、静态精确英文译文，两语言同步；数字计数段（如「受保护 1」）沿现有摘要计数口径。

#### 正常流程

##### SC-07 新增受保护文案中英文同步

前置：页面 i18n 层真实词典（i_pageI18n Node 契约加载，与 i18n-dict-node 同形态）。入口：真实词典 + 真实 translateTree 引擎。预期：切英文「受保护」→ Protected、「只看受保护」→ Protected only（红灯：词典未登记，原文原样返回）；切回中文逐条还原。独立观测：文本节点在两次翻译后的实际值。

```code-ref-js
{
  "path": "scripts/tests/ui/site/i18n-protected-req-20261221-011.test.mjs",
  "method": "testProtectedUiCopyI18nSync"
}
```

#### 异常流程

豁免专用用例：词典完整性（有键无译文、往返还原）由既有 i18n 词典用例护栏保证（i18n-dict-node、i18n-toast），本单词条登记后自动被其覆盖，不另设例。
