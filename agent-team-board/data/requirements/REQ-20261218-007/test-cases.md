# 测试用例 — REQ-20261218-007 技术栈单文件接入：release-info 统一打包命令与上架目标

> 分析轮（litenvi v2，REQ-20261218-011 静态路由口径修订）：只登记本单新行为的红灯用例；护栏用例不登记。本单的可执行新行为是 SPEC-04 的开始前拦阻（1 例红灯）；SPEC-01 契约的直接断言入口随静态路由取消（原 SC-1 作废，处置见下表），SPEC-02 / SPEC-03 为行为等价接线由既有发布回归用例守护，豁免理由见各规格条目。用例全部经发布页真实接口断言，不直接导入栈目录模块（契约导出为 i_ 前缀，测试禁访问生产 i_ 导出）。

## 用例统计

- 本轮新登记红灯用例：**1 条**（SC-2，`scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs` · `testSwiftStackBlockedBeforeSteps`）——实现前真实红（ERR_ASSERTION：现行实现对纯 SwiftPM 项目在第①步失败，报「版本号尚未写入 dev：package.json 缺失（无法核对版本号）」，步骤非全部 pending），REQ-20261218-007 实现后转绿。
- 其余规格：无专用可执行用例（各规格条目内写豁免行），引用块按映射核验通道要求复用 SC-2 登记，见各条目内的引用登记说明。
- 前一轮（动态加载口径）登记用例 **2 条**，本轮处置：修订保留 1 条（SC-2）、作废删除 1 条（SC-1），逐条依据见下方处置表。
- 既有发布用例按被改入口反查逐个核查，全部不受影响（见文末「既有用例影响核查」）；本单无可观察新行为的接线改动由既有回归用例守护，不重复登记。
- 本轮实际执行（工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-007，停放在 REQ-20261218-011 合入前的合并点上；本单用例与断言入口不经栈目录模块，红灯结论不受该停留点影响——工作区与 fix-timer 的 `build-publish.mjs` 及用例装配 `lite-board.mjs` / `publish-remote.mjs` 内容一致，开发复工先同步来源分支）：
  - `node --test scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs`：1 例执行、0 绿 1 红——SC-2 为本单预期红灯（ERR_ASSERTION，现行实现第①步报「版本号尚未写入 dev：package.json 缺失」，非开始前拦阻）。
  - `npx eslint scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs --max-warnings 0`：0 错误 0 警告。
- 开发轮实际执行（run-20261218-1225，复工认领时系统已同步 fix-timer，先复核红灯再实现）：实现前同一命令 0 绿 1 红（红灯形态与分析轮登记一致）；实现后同一命令 1 例全绿；既有发布回归四件套与本单用例合跑 **11 例全绿**（`release-run-steps-req-20261215-004`、`release-publish-auth-req-20261215-004`、`release-remote-links-req-20261214-013`、`swift-release-maintest-req-20261216-012` + 本单用例，对应「既有用例影响核查」清单）；`npm run lint` 0 错误 0 警告。开发未新增用例，用例统计不变（登记红灯 1 条，SC-2 实现后转绿）。

### 前一轮登记用例处置表（2 条）

| 原用例（前轮 · 编号） | 原文件 · 方法 | 原断言入口 | 处置 | 依据 |
| ---- | ---- | ---- | ---- | ---- |
| 前轮 · SC-1 js 与 ts 栈 release-info 契约 | `scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs` · `testStackReleaseInfoContract`（本轮已删除） | 打开看板后动态导入 `scripts/lib/stack-support/{js,ts}/release-info.mjs`，逐项断言裸名导出 `version` / `pack()` / `target()` | **作废删除** | 直接导入栈目录模块断言契约导出与静态路由口径结构性冲突：REQ-20261218-011 合入后契约导出统一 i_ 前缀，属生产 i_ 导出，测试禁访问（`atb/no-out-of-level-access`，同类处置见 REQ-20261218-011 SPEC-08）；契约的对外可观测结果由发布链路承载（未覆盖范围 UC-03），是断言入口被上游决策取消，非弱化或放弃验证 |
| 前轮 · SC-2 纯 SwiftPM 项目发布在流程开始前被拦 | `scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs` · `testSwiftStackBlockedBeforeSteps` | 经 `/api/build-publish/from-build` 与 `/start` 真实接口创建并启动发布，断言拦阻文案、十三步全部 pending、`items.json` 不写入、版本计划保持 draft | **修订保留**（方法名、文件名与断言入口不变） | 删除同文件内对栈模块的动态导入装配（`f_loadReleaseInfo` 与 SC-1 用例）；SPEC-04 的栈能力获取描述改静态路由口径（`i_getLanguages` + `i_stackOf` 查表），用例黑盒经发布接口断言、不经栈模块，不受路由实现形态影响；修订后实测仍为有效断言红灯（见上方执行记录） |

### 执行命令

```bash
node --test scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs
npx eslint scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs --max-warnings 0
```

开发侧关联回归（实现后必须全绿，见「既有用例影响核查」）：`scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs`、`release-publish-auth-req-20261215-004.test.mjs`、`release-remote-links-req-20261214-013.test.mjs`、`swift-release-maintest-req-20261216-012.test.mjs` 及本单用例文件。

## 场景登记

- SCEN-01 纯 SwiftPM 项目点「发布」被拦在流程开始前：运行失败并点名「当前技术栈未配置发布」，十三步不执行、`items.json` 不写入、版本计划保持 draft（对应：SPEC-04 SC-2）
- SCEN-02 `target()` 返回未支持目标时流程开始前被拦、第⑫步不落账；内置 js / ts 栈 `target()` 恒为 `npm`，该场景对内置栈不可达（处置：UC-01）
- SCEN-03 版本写回失败即停与第①步核对失败即停为既有行为口径（处置：UC-02）
- SCEN-04 release-info 契约（`version` / `pack` / `target`）与 SPEC-02 / SPEC-03 行为等价接线无独立可观测新行为，由既有发布回归用例守护（处置：UC-03）

## 具体用例

### SPEC-01 文件与方法（静态路由口径）

文件与方法（静态路由口径）：`scripts/lib/stack-support/js/release-info.mjs` 与 `scripts/lib/stack-support/ts/release-info.mjs`（Swift 目录本单不提供，见 SPEC-04）的契约导出统一 i_ 前缀（`i_version` / `i_pack` / `i_target`，REQ-20261218-011 SPEC-02 口径），由 `lang-router.mjs` 静态导入并装配进对应语言栈对象的 `release-info` 组，方法名保持裸名。接入方式与栈目录既有口径一致：栈目录加文件 + 路由为该语言加一行静态导入 + `i_stackOf` 对应语言 case 内加一组；不得出现运行时目录扫描、动态 `require` / `import()` 或语言登记表。本单同时在命令入口启动门禁登记 `release-info` 的必选方法表（`scripts/atb.mjs` `f_REQUIRED_STACK_METHODS` 加 `release-info` → `pack` / `target`，`version` 为 `1` 由门禁统一核对，REQ-20261218-002 SPEC-05 / REQ-20261218-011 SPEC-04 机制）——发布链路成为路由栈对象的生产消费方后，该栈文件类型纳入逐语言静态核对：

栈对象方法契约：`version` 为 `1`；`pack()` 返回打包命令模板 `{ command: 'npm', args: ['pack'] }`；`target()` 返回 `'npm'`（⑬ 步通道选择与 SPEC-05 拦阻共用）。

豁免专用用例：模块级契约断言入口已随静态路由取消——契约导出为 i_ 前缀后测试不得直接导入栈目录模块（`atb/no-out-of-level-access`，处置依据见前轮 SC-1 处置表行）；契约的对外可观测结果经发布链路承接：`pack` 模板与 npm 通道行为不变由既有发布回归用例守护（见文末影响核查），「全部命中栈都没有 release-info」的反向事实由 SC-2 在真实接口断言（路由消费成立才有该拦阻），不硬凑可测入口（见 UC-03）。

引用登记说明：规格映射核验要求每项规格条目至少一个用例引用；本单唯一新登记红灯用例是 SC-2（SPEC-04），以下引用块为核验通道要求的复用登记，不作为本规格的行为验证。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs",
  "method": "testSwiftStackBlockedBeforeSteps"
}
```

### SPEC-02 发布流程改用栈目录

发布流程改用栈目录：十三步里与栈相关的环节改从栈目录取能力——生产代码经 `lang-router.mjs` 静态路由返回的栈对象（`i_stackOf`，方法为裸名）消费，不再按「`package.json` + npm」写死：

逐环节去向（README 规格表的用例侧对照）：版本写回（发布检查环节完成，动作清单第①步只核对）改 `package-info.setVersion`；② 依赖是否已发布改 `package-info.getDependencies` 的依赖清单；③ 版本查重改 `package-info.getVersion`、`getName`；⑤⑧ dev 与 main 全量测试改 `lintest-info.lintestAll`（REQ-20261218-005 已合入）；⑥⑨ 本地打包改 `release-info.pack`；⑬ 上传先按 `release-info.target` 选择上传通道、是否上传仍按 `publishConfig.registry` 判定（未配置时照旧跳过并显示「按本地版本包完成，不上传」，文案不变）。上游实际状态：`package-info`（REQ-20261218-003）开发中、已实现待合回，相关接线以其合回 dev 为前提；`lintest-info`（REQ-20261218-005）已合入。其余步骤与栈无关，不变；接线后 JS / TS 项目对外行为与现状一致（SPEC-03），版本计划置为已发布、条目自动完成等落账逻辑不改。

豁免专用用例：接线是对外行为等价的结构性改动，本单无可观察的新行为；⑬ 步通道选择的 `target()` = `'npm'` 依据由 SPEC-01 契约与既有发布回归承载，其余环节由既有发布回归用例守护（`release-run-steps-req-20261215-004` 全流程用例等，见文末「既有用例影响核查」），不重复登记绿灯用例。

引用登记说明：同 SPEC-01，复用 SC-2 登记核验通道，不作为本规格的行为验证。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs",
  "method": "testSwiftStackBlockedBeforeSteps"
}
```

### SPEC-03 JS / TS 行为不变

JS / TS 行为不变：十三步的顺序、成功与失败的判定与现状一致。

豁免专用用例：本规格是回归口径，护栏性质，不属本单新行为，不新增红灯用例；由既有发布回归用例守护——`release-run-steps-req-20261215-004.test.mjs` 的十三步全流程用例（SC-01）已按现状断言，本单实现后这些既有用例必须全部继续通过（开发侧关联回归，清单见「执行命令」）。

引用登记说明：同 SPEC-01，复用 SC-2 登记核验通道，不作为本规格的行为验证。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs",
  "method": "testSwiftStackBlockedBeforeSteps"
}
```

### SPEC-04 栈未提供 release-info

栈未提供 release-info：点「发布」启动动作清单时，发布链路先经语言路由取命中栈（`i_getLanguages`，主栈优先序 `swift` → `ts` → `js` 与 REQ-20261218-002 一致），逐个命中栈经 `i_stackOf` 静态路由取栈对象的 `release-info` 组（无运行时动态加载；主栈没有 `release-info` 时回退下一个命中栈，混合项目如 SwiftPM + npm 照旧按 npm 通道发布，既有行为不变）。全部命中栈都没有 `release-info` 时（如纯 SwiftPM 项目），动作清单**一步都不执行**、运行直接失败并明确报“当前技术栈未配置发布，无法发布”——在流程开始前停下（动作清单重置后、第①步执行前），不在中途某一步失败；第⑫步不落账、版本计划不置为已发布、条目不自动完成（分析轮人工作答 q1）。

##### SC-2 纯 SwiftPM 项目发布在流程开始前被拦

- 对应规格：SPEC-04（全部命中栈都没有 `release-info` 时开始前拦阻、不落账）。
- 前置数据：项目只有 `Package.swift`（无 `package.json`），发布文档、已合入条目与草稿版本计划 2.0.2 齐备（main 与 dev 指向同一真实提交）。
- 入口操作：经 `/api/build-publish/from-build` 与 `/api/build-publish/run/<id>/start` 真实接口创建并启动发布，等运行收尾。
- 独立观测：运行记录 `run.json` 落盘事实（状态、错误信息、十三步状态清单）+ 版本清单接口（版本计划保持 draft）+ `items.json` 未写入（文件系统独立核对），不只断言接口返回。
- 实现前红灯：现行实现在第①步失败（ERR_ASSERTION：报「版本号尚未写入 dev：package.json 缺失」，错误信息不含「当前技术栈未配置发布」，步骤非全部 pending）；REQ-20261218-007 实现后转绿。
- 混合项目回退（swift 无 `release-info` 回退 js）为既有行为，由 `swift-release-maintest-req-20261216-012` 守护（见影响核查），不在本例重复。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs",
  "method": "testSwiftStackBlockedBeforeSteps"
}
```

### SPEC-05 上架目标没有对应上传通道

上架目标没有对应上传通道：`target()`（经路由栈对象取得）返回 ATB 尚未实现上传通道的目标时，与 SPEC-04 同一时机（流程开始前、动作清单执行前）拦下，明确提示“该上架目标暂不支持上传”；第⑫步不落账、版本计划不置为已发布（分析轮人工作答 q1——避免「版本已发布、条目已完成，而上传永远不会成功」的假完成）。原第⑬步文案保留，出现时机提前到流程开始前。内置 js / ts 栈的 `target()` 恒为 `npm`（已实现通道），本规格面向未来新增栈的契约。

豁免专用用例：内置 js / ts 栈的 `target()` 恒为 `npm`（已实现通道），未支持目标只可能来自未来新增栈的 `release-info`；ATB 不支持项目自带栈目录（REQ-20261218-002 边界），无法在不虚构栈文件的前提下黑盒构造该场景。拦截路径与第⑫步不落账口径由 SC-2（同一拦截插入点）验证，通道集合判断的验收随首个声明非 npm 目标的栈引入时补用例（见 UC-01）。

引用登记说明：同 SPEC-01，复用 SC-2 登记核验通道，不作为本规格的行为验证。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs",
  "method": "testSwiftStackBlockedBeforeSteps"
}
```

### SPEC-06 版本写回失败

版本写回失败：发布检查的版本写回（`package-info.setVersion`）失败即停，不得继续后续发布动作；动作清单第①步核对失败也即停、后续步骤不执行（现状口径，REQ-20261215-004 SPEC-23 不变）。

豁免专用用例：版本写回按现行口径（REQ-20261215-004 SPEC-23）在发布检查环节完成、动作清单第①步只核对，「核对失败即停」是既有行为，由既有发布用例守护（见文末影响核查）；`package-info.setVersion` 本身的读写行为用例属 REQ-20261218-003（开发中、已实现待合回），本单不重复登记（见 UC-02）。

引用登记说明：同 SPEC-01，复用 SC-2 登记核验通道，不作为本规格的行为验证。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs",
  "method": "testSwiftStackBlockedBeforeSteps"
}
```

## 未覆盖范围

- **UC-01 SPEC-05 未支持上架目标拦阻用例**：`target()` 返回非 npm 目标时的开始前拦阻（提示「该上架目标暂不支持上传」、第⑫步不落账）无法对内置栈构造——内置 js / ts 的 `target()` 恒为 `npm`，ATB 也不支持项目自带栈目录（REQ-20261218-002 边界），黑盒造不出该场景；拦截插入点与不落账口径已由 SC-2（SPEC-04 同一路径）验证。（结论：不做——该规格是未来新增栈的契约，验收随首个声明非 npm 目标的栈接入条目补用例；本单不虚构栈文件硬凑红灯）
- **UC-02 SPEC-06 写回失败即停用例**：版本写回失败即停与第①步核对失败即停是 REQ-20261215-004 SPEC-23 的既有口径，属护栏性质；`setVersion` 自身的读写与失败行为用例属上游 REQ-20261218-003（开发中、已实现待合回），本单不重复登记。（结论：不做——既有口径由既有发布用例守护（见既有用例影响核查），行为不在本单变化，登记绿灯属重复；上游能力用例归上游条目）
- **UC-03 release-info 模块级契约断言**：`version` = 1、`pack()` 模板、`target()` 返回值的模块级直接断言入口随静态路由取消（契约导出 i_ 前缀，测试禁访问生产 i_ 导出，REQ-20261218-011 SPEC-08）；契约的对外可观测结果已由发布链路承接——SC-2 证明路由消费成立（无 `release-info` 组即开始前拦阻），`pack` 模板与 npm 通道行为不变由既有发布回归用例守护，门禁对 `release-info` 组 `version` / 必选方法的核对失败路径不可注入（同 REQ-20261218-011 未覆盖范围 UC-02 的结构事实）。（结论：不做——断言入口的取消是 REQ-20261218-011 人工决策（2026-12-18 静态路由、导出统一 i_ 前缀）的直接结果，承接位置已落在发布链路用例与既有回归，本单不硬凑可测入口、不虚设红灯）

## 既有用例影响核查（按被改入口 i_start / f_publishStep 反查全部调用方）

改动入口为发布启动（`i_start`）与发布步骤实现（`f_publishStep`、打包、依赖检查、版本查重）。检索 `scripts/tests` 中全部调用 `/api/build-publish/*` 的测试文件，逐个核查：

| 测试文件 | 是否受影响 | 核查依据 |
| --- | --- | --- |
| `scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs` | 否（回归基线） | JS 项目（package.json）全流程：命中栈 js 有 `release-info`，不触发拦阻；十三步行为按 SPEC-03 保持不变 |
| `scripts/tests/ui/build/release-publish-auth-req-20261215-004.test.mjs` | 否 | JS 项目且配置 `publishConfig.registry`，走 npm 通道，不触发拦阻；凭证失效分支不涉及栈判断 |
| `scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs` | 否 | from-build 响应被闸门注入 500，未走到 start，新增的开始前拦阻不可达 |
| `scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs` | 否 | JS 项目推送链接用例，命中栈 js 有 `release-info`，不触发拦阻 |
| `scripts/tests/ui/build/swift-release-maintest-req-20261216-012.test.mjs` | 否（依赖回退规则） | 混合项目（package.json + Package.swift）：命中栈顺序下 swift 栈对象无 `release-info` 组，按 SPEC-04 回退规则命中 js，照旧走 npm 通道发布，main-test 步 Swift V2 判定不受本单影响 |
| `scripts/tests/ui/build/release-diff-req-20261215-004.test.mjs`、`release-stability-req-20261215-004.test.mjs` 等其余 build 用例 | 否 | 只读发布检查 / 差异 / 稳定性接口，不启动发布运行；开始前拦阻在 `i_start`，不可达 |
| `scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs`、`settings-release-target-bug-20261204-010.test.mjs`、`settings.test.mjs`、`settings-layout-req-20261031-001.test.mjs`、`settings-homepage-offline-req-20261210-006.test.mjs`、`settings-target-project-isolation.test.mjs` | 否 | 只调 `/api/build-publish/config`（设置页上架目标配置与 npm 锁定展示），不触及发布运行；App Store「按本地版本包完成」分支本单不改 |
