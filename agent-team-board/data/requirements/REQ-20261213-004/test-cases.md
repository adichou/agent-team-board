# 测试用例 — REQ-20261213-004 发布自动检查：确认变更后的依赖版本在 npm 上存在，不存在时点名提示

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。下面登记的 11 个用例是本单新行为的红灯用例（分析轮登记，当时 11 例全部断言红灯）；开发已按确认规格实现并交回分析（SC-05 / SC-08 失败在夹具装配而非业务断言），本轮重分析只修订夹具装配，用例与引用块未改。

## 用例统计

- 总数：11 个，全部为本轮新登记的红灯用例（真实行为用例；没有占位用例），分布在 2 个测试文件：
  - `scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs`（合并侧基线落账，2 个）
  - `scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs`（发布检查新检查项，9 个）
- 规格维度分布：SPEC-01 × 5（SC-01 ~ SC-05，另关联 SC-08）、SPEC-02 × 1（SC-06）、SPEC-03 × 2（SC-07、SC-08，另关联 SC-06）、SPEC-04 × 1（SC-09）、SPEC-05 × 1（SC-10）、SPEC-06 × 1（SC-11）。跨规格复用的用例按主归属计入一次，不重复计数。
- 用例影响（相对既有用例）：本单只新增检查项与合并基线落账，不改变既有行为——受影响用例清单为空。既有「main 本地依赖」检查（REQ-20261116-003）与发布流程的护栏行为继续由既有用例覆盖（如 `build-local-deps-req-20261116-003.test.mjs` 的发布检查用例），护栏用例不登记、不写进本单用例。SC-04 里的既有检查断言只用于铺陈场景，新行为断言以本单检查行为准。
- 夹具修订（2026-12-13 重分析轮，保留 / 修改 / 新增：SC-01 ~ SC-11 全部保留断言不变）：SC-05 与 SC-08 的场景要求「基线与 main 清单完全相同」，原夹具 setup 仍把同一份清单再写入并提交一次作条目提交，内容无差异时内存 Git 返回非 0（「条目提交应实际创建」装配断言失败），两例没能跑到页面断言。修订 `scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs` 的 `f_openPublishFixture`：main 清单与基线内容相同时跳过写入与条目提交（main 头即基线头）；修订只动装配，不改任何用例断言。
- 未覆盖范围：SPEC-02 的「每次查询默认 30 秒超时」没有单独用例——真实等待 30 秒成本高且引入抖动；超时与网络错误走同一个「无法确认」分支，其反馈口径由 SC-10 覆盖，超时时长留待实现时按 SPEC-02 文字执行。基线提交在仓库中不可读（提交被改写）的形态未造例：按「无基线回退全部依赖」口径处理（同 SC-05 分支），不在本单断言。
- 执行命令（Node 项目，lint 加本单关联用例，不必全量）：
  - `npm run lint`
  - `node --test scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs`
  - `node --test scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs`
- 当前红绿结果（2026-12-13 重分析轮）：分析轮登记时 11 例全部断言红灯（ERR_ASSERTION，非装配失败），符合「分析只登记新行为红灯」的登记门槛；开发实现在停放工作区后，SC-05 / SC-08 曾卡在夹具装配，本轮修订夹具后两个文件 11 例全部执行并转绿（`node --test scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs` 2/2、`node --test scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs` 9/9，均无失败），`npm run lint` 0 错误 0 警告。本单 11 个引用块与领取记录逐字一致，按重入分析口径不再要求红灯，断言经实跑核验真实有效。

## 具体用例

### SPEC-01 检查对象与合并前基线

完整规格文字：检查对象：读取 main 引用上的 `package.json`（不读开发工作区），看 `dependencies`、`devDependencies`、`optionalDependencies`、`peerDependencies` 四个分组。只确认「相对合并前的 main 新增的依赖」和「版本声明发生变化的依赖」，没有变化的依赖不查询；只被移除（基线有、main 已没有）的依赖同样不查询。声明以 `file:` / `link:` 开头的交给既有「main 本地依赖」检查项，本项不重复检查。

基线口径（同规格的落账半边）：合并开始前的 main 头记进版本记录 `merge.baselineMainSha`，第一次合并开始时记录、之后的合并不覆盖；读不到基线时按 main 全部依赖确认并说明；只查精确版本号与 `^` / `~` 范围，其余形态列为「未校验」。

#### 正常流程

##### SC-01 第一次合并开始时把合并前 main 头记入版本记录

- 对应规格：SPEC-01（基线落账）。
- 前置数据：main 基线清单（eslint@9.39.4）已提交，dev 条目提交新增 litenvi-node@^1.4.0，版本计划关联该提交。
- 真实入口操作：发布流程版本计划页确认合并（真实合并接口执行）。
- 明确预期：合并成功，版本记录 `merge.baselineMainSha` 等于合并开始前的 main 头；main 头前进。
- 独立观测：直接读版本记录文件与 `git rev-parse refs/heads/main`，不经被测业务读取。
- 实际文件/方法：`scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs` 的 `testFirstMergeRecordsBaselineMainSha`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs",
  "method": "testFirstMergeRecordsBaselineMainSha"
}
```

##### SC-02 之后的合并不覆盖已记录的基线

- 对应规格：SPEC-01（基线落账：重试 / 增量合并不覆盖——覆盖会让第一个条目带进 main 的依赖被当成「基线就有」而逃过检查）。
- 前置数据：SC-01 场景完成第一次合并后，dev 追加第二个条目提交（right-pad@2.0.0）。
- 真实入口操作：版本计划「添加条目」面板勾选第二个条目（自动关联提交），重开合并。
- 明确预期：重开合并成功后 `merge.baselineMainSha` 仍是第一次合并前的 main 头；main 头再次前进。
- 独立观测：版本记录文件 + git main 头前后对比。
- 实际文件/方法：`scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs` 的 `testLaterMergeKeepsFirstBaseline`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs",
  "method": "testLaterMergeKeepsFirstBaseline"
}
```

##### SC-03 不可校验声明形态不查询并如实列出未校验

- 对应规格：SPEC-01（只查精确版本号与 `^`/`~` 范围；git 地址、`workspace:`、`npm:` 别名、`latest` 不查并列出「未校验」）。
- 前置数据：main 相对基线只新增四类不可校验声明（git 地址 / workspace:* / npm: 别名 / latest）；npm view 打桩不应被调用。
- 真实入口操作：发布页点击「发布」执行真实检查。
- 明确预期：检查通过；新检查行把四个依赖逐个列为「未校验」；零 npm view。
- 独立观测：弹窗检查行文本 + lite 命令账本（`liteChildProcess.t_calls`）。
- 实际文件/方法：`scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs` 的 `testUncheckableSpecFormsListedWithoutQuery`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs",
  "method": "testUncheckableSpecFormsListedWithoutQuery"
}
```

##### SC-04 file:/link: 声明由既有检查负责且新检查项不重复报告

- 对应规格：SPEC-01（`file:` / `link:` 交给既有「main 本地依赖」检查项，本项不重复检查）。
- 前置数据：main 相对基线新增一个 file: 本地依赖；npm view 打桩不应被调用。
- 真实入口操作：发布页点击「发布」执行真实检查。
- 明确预期：既有「main 本地依赖」行 ✕ 并点名该依赖；新检查行不点名该依赖；零 npm view。
- 独立观测：弹窗两行检查行文本分别断言 + 命令账本。
- 实际文件/方法：`scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs` 的 `testLocalProtocolSpecsLeftToExistingLocalDepsCheck`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs",
  "method": "testLocalProtocolSpecsLeftToExistingLocalDepsCheck"
}
```

##### SC-05 读不到合并前基线时按全部依赖确认并说明

- 对应规格：SPEC-01（无基线回退：版本记录没有 `merge.baselineMainSha` 时按 main 全部依赖确认，明细说明「未找到合并前基线，已检查全部依赖」）。
- 前置数据：main 两个分组各一个依赖，基线与 main 清单相同（若按差集将无可查项——只有走「全部依赖」分支才能通过）；版本记录无基线字段；npm view 打桩两个依赖均存在。
- 真实入口操作：发布页点击「发布」执行真实检查。
- 明确预期：检查通过且明细带无基线说明；两个依赖（跨分组）都被查询。
- 独立观测：检查行文本 + 命令账本中的查询对象清单。
- 实际文件/方法：`scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs` 的 `testMissingBaselineChecksAllMainDepsWithNote`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs",
  "method": "testMissingBaselineChecksAllMainDepsWithNote"
}
```

#### 异常流程

豁免专用用例：SPEC-01 的异常面集中在「无基线」「不可校验形态」「file:/link: 不重复」三处，分别由 SC-05、SC-03、SC-04 覆盖；无变化的差集异常（无可查项）由 SC-08 覆盖（见 SPEC-03 节），本节不另造用例。

### SPEC-02 确认方式

完整规格文字：确认方式：对每个待确认的依赖，在项目根目录执行 `npm view <包名>@<版本声明> version`。查询沿用项目自身的 npm 仓库配置，和安装依赖时同源，命令里不另外指定仓库。命令成功即视为该版本存在。每次查询有超时（默认 30 秒），超时按「无法确认」处理。

#### 正常流程

##### SC-06 只对新增与版本变化的依赖在项目根发起查询

- 对应规格：SPEC-02（查询命令与作用域；同时验证 SPEC-01 的差集口径——未变化的 eslint 不查询）。
- 前置数据：main 相对基线一个依赖升版（left-pad → ^1.4.0）、一个新增（right-pad@2.0.0）、一个未变（eslint@9.39.4）；npm view 打桩两个变更依赖均存在。
- 真实入口操作：发布页点击「发布」执行真实检查。
- 明确预期：查询恰好两条、对象为两个变更依赖；每条命令形如 `npm view <包名>@<版本声明> version`、cwd 为项目根、参数不含 `--registry`（沿用项目自身 npm 配置）。
- 独立观测：lite 命令账本逐条核对参数与 cwd（不经返回值自证）。
- 实际文件/方法：`scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs` 的 `testQueriesChangedDepsInProjectRootWithProjectConfig`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs",
  "method": "testQueriesChangedDepsInProjectRootWithProjectConfig"
}
```

#### 异常流程

豁免专用用例：「查询超时按无法确认处理」与网络错误走同一「无法确认」分支，反馈口径由 SC-10 覆盖；真实等待 30 秒不可接受（见用例统计的未覆盖范围），本节不另造用例。

### SPEC-03 检查通过

完整规格文字：检查通过：待确认的依赖全部存在时，检查项通过，明细写明确认了几个依赖（句式固定为「N 个变更依赖均已在 npm 仓库确认」，N 为本次确认的依赖个数）。没有需要确认的依赖时同样通过，明细写明「依赖声明无变化，未查询仓库」，整个过程不访问网络。

#### 正常流程

##### SC-07 变更依赖全部存在时通过并写明确认个数

- 对应规格：SPEC-03（全部存在 → 通过 + 固定句式计数）。
- 前置数据：main 相对基线一个依赖升版且版本存在；npm view 打桩成功。
- 真实入口操作：发布页点击「发布」执行真实检查。
- 明确预期：检查通过并出现「确认发布」二次确认入口（不自动发布）；新检查行 ✓，明细为「1 个变更依赖均已在 npm 仓库确认」。
- 独立观测：弹窗文本与检查行文本；发布请求账本为零。
- 实际文件/方法：`scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs` 的 `testAllExistPassesWithConfirmedCount`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs",
  "method": "testAllExistPassesWithConfirmedCount"
}
```

##### SC-08 依赖无变化时通过且不查询仓库

- 对应规格：SPEC-03（无变化 → 通过 +「依赖声明无变化，未查询仓库」+ 全程不访问网络）。
- 前置数据：基线与 main 清单完全相同；npm view 打桩不应被调用。
- 真实入口操作：发布页点击「发布」执行真实检查。
- 明确预期：检查通过，明细为「依赖声明无变化，未查询仓库」；零 npm view。
- 独立观测：检查行文本 + 命令账本。
- 实际文件/方法：`scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs` 的 `testUnchangedDepsPassWithoutQuerying`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs",
  "method": "testUnchangedDepsPassWithoutQuerying"
}
```

#### 异常流程

豁免专用用例：SPEC-03 的通过分支不存在独立异常面——查询失败 / 版本不存在都会转为不通过，分别由 SC-09、SC-10 按 SPEC-04 / SPEC-05 覆盖，本节不另造用例。

### SPEC-04 版本不存在

完整规格文字：版本不存在：npm 明确答复找不到该版本时，检查项不通过。明细逐项点名「分组 / 包名 / 版本声明」，多项全列，并给出处理指引，三个要点缺一不可：① 在开发分支把版本改成 npm 上已发布的版本并提交，提交主题末尾带条目编号；② 到版本计划「选择条目与提交」重新添加相关条目（已在版本里的先移出再加）；③ 重新合并后回到发布页重新检查。明细末尾再提示一句：如果这个版本刚刚发布，可能是仓库镜像还没同步，可以稍后重新检查。本次检查整体不通过：不读取发布计划、不进入发布。

#### 正常流程

豁免专用用例：SPEC-04 的「正常」分支不存在——只要 npm 答复找不到即属不通过场景，不另造用例。

#### 异常流程

##### SC-09 版本不存在时点名依赖并拦住发布

- 对应规格：SPEC-04（点名 + 指引三要点 + 镜像提示 + 拦住发布）。
- 前置数据：main 相对基线新增两个依赖，其一（left-pad@9.9.9）打桩回 E404，另一（right-pad@1.0.0）存在；npm view 打桩按声明键回包。
- 真实入口操作：发布页点击「发布」执行真实检查。
- 明确预期：检查未通过；新检查行 ✕（行位在「main 本地依赖」之后），只点名不存在的 `dependencies/left-pad（9.9.9）`；指引三要点（条目编号 / 重新添加 / 重新合并）与镜像提示齐全；不读取发布计划、不发布（无确认发布入口，版本记录无确认落账）。
- 独立观测：弹窗与检查行文本、HTTP 请求账本（/plan、/start 为零）、版本记录文件。
- 实际文件/方法：`scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs` 的 `testMissingVersionFailsWithNamedRowsAndGuidance`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs",
  "method": "testMissingVersionFailsWithNamedRowsAndGuidance"
}
```

### SPEC-05 无法确认

完整规格文字：无法确认：网络不通、仓库报错或查询超时时，检查项不通过。明细写明「无法确认」并列出 npm 报错摘要，不把它说成「版本不存在」；稍后可以重新检查。

#### 正常流程

豁免专用用例：SPEC-05 只描述失败分支的反馈口径，没有独立的成功形态，不另造用例。

#### 异常流程

##### SC-10 查询失败按无法确认拦住发布

- 对应规格：SPEC-05（「无法确认」+ 报错摘要 + 不说成版本不存在 + 拦住发布）。
- 前置数据：main 相对基线新增一个依赖，npm view 打桩回连接错误（ECONNREFUSED，非 E404）。
- 真实入口操作：发布页点击「发布」执行真实检查。
- 明确预期：检查未通过；明细含「无法确认」与 npm 报错摘要（ECONNREFUSED），不含「找不到」；不读取发布计划、不发布。
- 独立观测：弹窗与检查行文本、HTTP 请求账本。
- 实际文件/方法：`scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs` 的 `testUnverifiableQueryFailsAsCannotConfirm`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs",
  "method": "testUnverifiableQueryFailsAsCannotConfirm"
}
```

### SPEC-06 没有 package.json

完整规格文字：没有 package.json：项目没有 `package.json` 时检查项通过，明细如实标注「无 package.json（非 Node 项目），未检测依赖」，不静默跳过。

#### 正常流程

##### SC-11 无 package.json 项目通过并如实标注未检测

- 对应规格：SPEC-06（无清单 → 通过 + 如实标注，不静默跳过）。
- 前置数据：项目只有发布文档、任何提交都没有 package.json；npm view 打桩不应被调用。
- 真实入口操作：发布页点击「发布」执行真实检查。
- 明确预期：检查通过；新检查行 ✓ 且明细为「无 package.json（非 Node 项目），未检测依赖」；零 npm view。
- 独立观测：弹窗与检查行文本 + 命令账本。
- 实际文件/方法：`scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs` 的 `testNoPackageJsonPassesWithNote`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs",
  "method": "testNoPackageJsonPassesWithNote"
}
```

#### 异常流程

豁免专用用例：无清单项目的异常面只有「清单损坏」（解析失败），既有「main 本地依赖」检查已按损坏即不通过处理并有用例覆盖（`build-local-deps-req-20261116-003.test.mjs`），本检查项共用同一读取入口，不再重复造例。
