# 测试用例 — REQ-20261218-013 发布模块创建的发布检查需求默认要已接受

## 用例统计

- 总数：5 条，均为本单新行为用例（分析阶段登记时全部实测为红灯，见「执行记录」；实现由开发完成后，当前实测 5/5 通过）。无占位用例。
- SPEC-01 发布检查需求创建即已接受：SC-01，1 条。
- SPEC-02 发布检查需求不计入版本稳定性统计：SC-02，1 条。
- SPEC-03 发布检查需求不阻塞发布前置检查：SC-03，1 条。
- SPEC-04 说明正文同步自动接受口径：SC-04，1 条。
- SPEC-05 页面稳定性说明文案同步：SC-05，1 条（断言中文页面文案；英文 i18n 键同步由既有 i18n 键完整性用例守护，SC-05 不重复断言英文）。
- 涉及测试文件与方法：`scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs`（`testCheckReqCreatedAccepted` / `testCheckReqExcludedFromStability` / `testCheckReqNotBlockingDevClean` / `testCheckReqDescriptionAutoAccept` / `testStabilityHintMentionsCheckReqExemption`）。
- 装配与入口：SC-01 ～ SC-04 经 lite 链驱动生产前后端（`i_openBoard` 共享装配），直接请求生产 HTTP 接口观察，不开页面交互；SC-03 的发布运行夹具照 `release-run-steps-req-20261215-004.test.mjs` 的 `f_openPublish` 形态裁剪（npm test / view 命令边界打桩、git 推送挂测试远端、内存卷 + 内存 Git）；SC-05 走真实页面（`i_openBuild` 打开发布模块基本信息页签）。测试只走公开接口、真实页面与 `t_` 观测面，不访问业务内部 `f_` / `i_`。
- 护栏用例（不登记、不计入）：普通条目被接受仍使版本未稳定、发布检查需求序号递增、发布十三步顺序等既有口径由 REQ-20261215-004 既有用例覆盖，本轮未新增护栏。
- 未覆盖范围：SC-02 只覆盖「已接受」状态的排除；「已计划 / 开发中 / 待接受」状态的排除与 SPEC-02 规格文字里的识别口径（标题形态）无专页断言——识别口径由实现按规格落地，开发联调时随本单用例一并跑绿核验。

### 用例影响与修订（既有用例反查结论）

改动的入口：`f_createCheckRequirement`（创建状态）、`f_unstableReasons`（稳定性统计与 `i_assertDevClean` 共用）。按入口反查全部调用方测试后的结论：

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261215-004 SC-04 创建即稳定同样触发第 1 次 | `scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs` › `testPublishCheckCreatedWhenStableAtCreate` | SPEC-01：发布检查需求创建即已接受（原预期「待接受」） | 断言 status 由 `submitted` 改为 `accepted`；用例注释「预期」行同步 | 修改（本轮已改）：断言与注释按新行为更新，方法名与文件不变，原文档 code-ref 引用仍可解析 | `node --test scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs` |
| REQ-20261215-004 SC-05 / SC-06 / SC-07 / SC-08 | 同上文件 | 无行为变化（标题、序号、说明留痕断言不涉及状态） | 不受影响 | 保留：实测 7/8 通过（仅 SC-04 因新规格为红），证明修订未波及其余用例 | 同上 |
| release-diff-req-20261215-004 / release-diff-add-files / release-diff-bug / release-diff-config-scope / release-diff-rules（5 个文件） | `scripts/tests/ui/build/release-diff-*.test.mjs` | 无 | 自动创建的发布检查需求文档只按路径过滤为无关候选，不断言其状态 | 保留：不受影响 | 随开发阶段全量 |
| release-run-steps-req-20261215-004 | `scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs` | 无 | 只断言步骤顺序 / 失败停步 / 重跑，夹具内无发布检查需求参与 | 保留：不受影响 | 随开发阶段全量 |
| release-info-layout-bug-20261216-017、scheduled-release-* | `scripts/tests/ui/build/` 对应文件 | 无 | 不读发布检查需求状态；定时发布不按稳定性门控 | 保留：不受影响 | 随开发阶段全量 |

### 开发交回的用例修订（2026-12-19，第 1 次交回）

开发上报时发现 SC-03 已确认用例的预期值笔误，按交回裁决修订。事实核对：发布运行步骤的落盘状态只有 `pending / running / done / skipped / failed`（`scripts/lib/build-publish.mjs` 的 `f_stepRunning` / `f_stepDone` / `f_stepSkipped` / `f_stepFailed` 四个写入函数；dev-clean 步骤在该文件 dev-clean 接线处经 `f_stepDone` 落 `done`），`ok` 不在这个枚举里。修订前实测报错 `'done' !== 'ok'`——同一用例的预期 1「运行 succeeded」已经通过，说明「dev 是干净的」检查真实通过、落盘 `done`，错的只是预期值。规格 SPEC-03 的口径「检查就通过」不变，本条属用例预期值笔误，修订为 `done`：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响预期 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261218-013 SC-03 已接受发布检查需求不阻塞一键发布 | `scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs` › `testCheckReqNotBlockingDevClean` | 无（SPEC-03 口径不变） | 预期 2 由「dev-clean 步骤状态 ok」改为「done」，用例注释同步 | 修改：预期值笔误修正，`ok` 不在发布步骤落盘状态枚举内，通过即 `done` | `node --test scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs` |

SC-03 的 code-ref 引用块（path / method 不变）仍可解析到同一具名用例，登记无需改动。

## 具体用例

### SPEC-01 发布检查需求创建即已接受

发布检查需求创建即已接受：版本从不稳定变为稳定（含创建版本计划时就已稳定的首次观察）自动创建发布检查需求时，该需求创建即处于「已接受」（accepted），不再停留「待接受」。状态历史留痕与页面「创建并接受」同口径：一条 from submitted → to accepted 的历史记录，备注「创建并接受」，操作者为发布检查（release-check）；状态文件落盘可独立核对。标题、序号递增、版本计划 checkReqs 留痕、说明正文里的依据清单与发布动作清单都维持现状不变。

#### 正常流程

##### SC-01 发布检查需求创建即已接受

- 对应规格：SPEC-01。
- 前置数据：看板只有一条待接受普通条目（不计入未稳定）。
- 真实入口操作：`POST /api/build/version` 创建版本计划（创建即稳定，触发第 1 次发布检查需求）→ `GET /api/board` 读清单 → 读该条目 `runtime/status/<id>.json` 状态文件。
- 预期：清单出现「2.0.2 发布检查第 1 次」且状态为 accepted；状态文件独立核对状态 accepted，历史含 from submitted → to accepted、备注「创建并接受」、操作者 release-check 的留痕。
- 独立观测：接口清单 + 状态文件两个事实源互证，不只看接口返回。
- 当前状态：红灯（实得 submitted）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs",
  "method": "testCheckReqCreatedAccepted"
}
```

### SPEC-02 发布检查需求不计入版本稳定性统计

发布检查需求不计入版本稳定性统计：发布检查需求不计入稳定性判定——无论它处于已接受、已计划、开发中还是待接受，都不算「进行中条目」，不影响 version.json 落盘的 stability 结果。版本不会因为它被接受（含存量旧单由人工补接受的场景）而重新变为未稳定，也不会因它后续被认领开发而再次未稳定，从而不会陷入「稳定 → 创建检查单 → 接受 → 又未稳定」的循环。识别口径沿用现有标题形态「<版本号> 发布检查第 X 次」（与序号统计 f_lastCheckSeq 同一识别方式；人工新建的同标题需求同样按发布检查需求对待，标题即标记）。其余条目的稳定性口径不变：普通需求 / Bug 被接受仍使版本未稳定。

#### 正常流程

##### SC-02 已接受发布检查需求不使版本未稳定

- 对应规格：SPEC-02。
- 前置数据：一条待接受普通条目；创建版本计划触发第 1 次发布检查需求。
- 真实入口操作：确保发布检查需求处于已接受（存量单经人工接口 `POST /api/item/<id>/status` 补接受，新版创建即已接受时为空操作）→ 接受普通条目 → 驳回普通条目，每步后 `GET /api/build/state`。
- 预期：普通条目被接受后版本未稳定（预期 1，既有口径不变）；驳回后已接受的发布检查需求不计入——版本保持稳定且 version.json 落盘 stable（预期 2，本单新行为）。
- 独立观测：接口 stability + version.json 落盘文件互证。
- 当前状态：红灯（实得 stable=false，未稳定原因恰为发布检查需求「已接受」）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs",
  "method": "testCheckReqExcludedFromStability"
}
```

### SPEC-03 发布检查需求不阻塞发布前置检查

发布检查需求不阻塞发布前置检查：「dev 是干净的」检查（一键发布第 4 步与合并前复核共用）不把发布检查需求当阻塞项：即使存在已接受或开发中的发布检查需求，只要没有其他进行中条目和在途 AI 分析 / AI 开发任务，检查就通过，一键发布可以继续执行后续步骤直至成功。版本不等待发布检查需求处理完成。在途 AI 任务的检查口径不变。

#### 正常流程

##### SC-03 已接受发布检查需求不阻塞一键发布

- 对应规格：SPEC-03。
- 前置数据：发布夹具（dev / main 版本文件 2.0.2、唯一条目已合入、六份发布文档、npm test 全过、git 推送挂测试远端）。
- 真实入口操作：`GET /api/build/state` 触发稳定性兜底判定（自动创建发布检查需求）→ 确保其已接受 → `POST /api/build-publish/from-build` + `POST /api/build-publish/run/<id>/start`，轮询 run.json 到终态。
- 预期：运行收尾 succeeded，十三步全部执行；「dev 是干净的」（dev-clean）步骤落盘状态为 done（步骤状态枚举只有 pending / running / done / skipped / failed，通过即 done）。
- 独立观测：run.json 落盘的步骤状态与最终状态，不只看启动接口返回。
- 当前状态：通过（实现完成后实测；预期值曾笔误写 ok，已按落盘口径修订为 done，见「开发交回的用例修订」）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs",
  "method": "testCheckReqNotBlockingDevClean"
}
```

### SPEC-04 说明正文同步自动接受口径

说明正文同步自动接受口径：发布检查需求的说明正文不再写「人工接受后交 AI 开发按说明执行」——需求创建即已接受，正文应写明它是看板自动创建并直接置为已接受的留痕记录，不阻塞版本稳定性与发布；三段发布动作清单（写版本号进 dev、核对发布文档、处理结论留痕进 test-report.md）原样保留。建议首段：「本需求由看板在版本从不稳定变为稳定时自动创建，创建即置为已接受，仅作本次发布检查的留痕记录，不阻塞版本稳定性与发布；发布动作清单如下，如需执行可交 AI 开发按说明处理，处理结论写进本需求的 test-report.md。」

#### 正常流程

##### SC-04 说明正文写自动接受留痕口径

- 对应规格：SPEC-04。
- 前置数据：看板只有一条待接受普通条目。
- 真实入口操作：`POST /api/build/version` 触发第 1 次发布检查需求 → `GET /api/item/<id>/doc/README.md` 读说明正文。
- 预期：正文不含「人工接受后」（预期 1）；含「留痕」的自动接受口径表述（预期 2）；发布动作清单保留——含 CHANGELOG 与 MIT（预期 3）。
- 独立观测：条目文档接口返回的完整正文内容。
- 当前状态：红灯（实得正文仍含「人工接受后」）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs",
  "method": "testCheckReqDescriptionAutoAccept"
}
```

### SPEC-05 页面稳定性说明文案同步

页面稳定性说明文案同步：版本计划「信息」页签的稳定性说明文案（现文案：「已接受 / 已计划 / 开发中的条目会使版本未稳定」）在本单上线后会误导——发布检查需求本身是已接受条目却不再计入。文案需补一句发布检查需求不计入的说明，中英文（i18n.js 键）同步更新；i18n 键完整性由既有 i18n 用例守护。

#### 正常流程

##### SC-05 稳定性说明写明发布检查需求不计入

- 对应规格：SPEC-05。
- 前置数据：一条版本号 2.0.2 的版本计划草稿。
- 真实入口操作：`i_openBuild` 打开发布模块 → 进入基本信息页签 → 读页签正文。
- 预期：稳定性说明含「不计入」的发布检查需求排除表述（预期 1）；保留「未稳定」基本口径表述（预期 2，既有语义不丢）。
- 独立观测：真实页面渲染后的页签正文文本。
- 当前状态：红灯（实得说明未写「不计入」）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs",
  "method": "testStabilityHintMentionsCheckReqExemption"
}
```

## 执行记录（2026-12-19，分析阶段实测）

- lint：`npm run lint`（工作区根）→ 通过，0 错误 0 警告。
- 本单红灯用例：`node --test scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs` → SC-01 ～ SC-04 实测 4/4 红，失败点均在对应规格断言（SC-01 实得 submitted；SC-02 实得 stable=false 且原因点名发布检查需求；SC-03 实得 run failed；SC-04 实得正文含「人工接受后」）；SC-05 为页面文案红灯（实得说明未写「不计入」）。
- 受影响既有用例：`node --test scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs` → 7 通过 / 1 红（SC-04 按新规格修订后为红，属预期；其余不受影响）。
- 红灯性质：以上均为「未实现行为造成的断言红灯」，无缺依赖、解析失败或环境穿透。

### 开发交回复核（2026-12-19，第 1 次交回，修订 SC-03 预期值后实测）

- lint：`npm run lint`（工作区根）→ 通过，0 错误 0 警告。
- 本单用例：`node --test scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs` → 修订前 4 绿 1 红（SC-03 报 `'done' !== 'ok'`，预期 1「运行 succeeded」已通过）；预期值 ok → done 修订后 5/5 全部通过。
- 受影响既有用例：`node --test scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs` → 8/8 全部通过（SC-04 按新规格修订后随实现转绿，其余不受影响）。
- 本轮无新登记红灯用例：SC-03 仅修订既有登记用例的预期值笔误（code-ref 原文不变），实现已在工作区完成，修订后为绿，属对已登记用例的复核转绿。
