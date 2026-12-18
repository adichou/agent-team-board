# BUG-20261219-004 测试用例

## 用例统计

- **总数：3 例，全部为本单新登记红灯用例**（分析轮 3/3 红灯、断言失败 `ERR_ASSERTION`，2026-12-19 分析轮实测：SC-01 红在查询返回 none、SC-02 红在第⑬步被跳过、SC-03 红在查询返回存量 app-store）；新增 / 修订既有用例：0 例。本单实现后 3 例应全部转绿。
- **各预期与用例对应**：EXPECT-01 → SC-01；EXPECT-02 → SC-02、SC-03；EXPECT-03 → 既有用例承接（豁免专用用例，见该条目说明）；EXPECT-04 → SC-01、SC-02、SC-03（逐场景「查询结果与发布选择一致、全程零保存请求」的一致性口径随三例分别核验）。
- **涉及文件与方法**：`scripts/tests/ui/build/release-npm-effective-target-bug-20261219-004.test.mjs`——SC-01～SC-03（经 i_openBoard 装配 lite 链驱动生产前后端：查询直接请求 GET /api/build-publish/config，发布经 POST /api/build-publish/from-build + start 创建并启动十三步动作清单；结果读配置文件、运行记录 run.json 与命令账本独立观测，不开发布页面；写法沿用 release-remote-links-req-20261214-013.test.mjs 的发布夹具）。
- **执行命令**（限本单范围）：`node --test scripts/tests/ui/build/release-npm-effective-target-bug-20261219-004.test.mjs`
- **lint 命令**：`npx eslint --max-warnings 0 scripts/tests/ui/build/release-npm-effective-target-bug-20261219-004.test.mjs`（当前 0 错误 0 警告）。
- **当前红绿与既有回归**：分析轮 3 例全部红灯（见上）；既有回归防线本轮不改动、不登记——EXPECT-03（未配置 npm 沿用既有行为）由 `release-run-steps-req-20261215-004.test.mjs`（清单无 publishConfig.registry 且无 releaseTargets → 第⑬步按「未配置上架目标」跳过、运行成功）与 `settings-release-target-npm-req-20261210-009.test.mjs`（未配置项目默认不涉及、不锁定；坏 package.json 按未配置处理）承接。

### 用例影响说明

- **不修订任何既有用例**。受影响入口反查（i_releaseTargetOf 的全部调用方，检索 `releaseTargetOf` 全仓引用）：`scripts/lib/build-publish-api.mjs`（GET / POST config 响应的 projectReleaseTarget——本单行为变化点 1）、`scripts/lib/build-publish.mjs`（f_publishStep 第⑬步——本单行为变化点 2）、`scripts/server.mjs`（betaTargetOf 内测闸门与 publish-plan 版本计划页签——只消费存量映射，本单不改，见未覆盖范围 UC-01）。
- **用例文件形态说明**：领取回执的通用快照建议 TS 形态（.test.ts），本单仍按仓库 AGENTS.md 技术栈对照表与全仓现行形态写 `.test.mjs`——本仓 npm test 只发现 `scripts/tests/**/*.test.mjs`，ESLint 配置与红灯核验运行器（i_jsTestRunnerOf，清单 test 脚本未声明 TS 加载器 → 裸 node --test）都按 .mjs 装配；.ts 用例在本仓会被 npm test 漏收、核验属加载失败而非有效红灯。
- 逐文件核查结果：`release-run-steps-req-20261215-004.test.mjs` / `release-remote-links-req-20261214-013.test.mjs` / `release-publish-auth-req-20261215-004.test.mjs` 等发布用例不受影响——它们的装配要么带 publishConfig.registry 且显式保存 `releaseTargets: { project: 'npm' }`（查询与发布口径一致，行为不变），要么无 npm 配置（跳过口径不变）；`settings-release-target-npm-req-20261210-009.test.mjs` 的 SC-01～SC-09 断言的是页面锁定显示与保存落盘，前端显示口径本单不动，行为不变。其余 settings / build 既有用例均不消费本单改动的两处判定。

## 具体用例

### EXPECT-01 设置页查询接口按当前项目返回有效上架目标：npm 发布配置有效时查询直接返回 NPM，无需用户点击保存，也无需为了查询创建持久化映射

预期文字（与 README 逐字一致）：**EXPECT-01 设置页查询接口按当前项目返回有效上架目标：npm 发布配置有效时查询直接返回 NPM，无需用户点击保存，也无需为了查询创建持久化映射**。

#### 正常流程

##### SC-01 已配置npm未保存目标时查询返回有效NPM目标

- 对应预期：EXPECT-01（正常流程）。
- 前置数据：全局发布配置（lite 内存卷 `~/.agent-team-board/build-publish.json`）releaseTargets 只有 `{ other: 'none' }`（当前项目键缺失 = 从未保存）；项目根 package.json 配置 name 与 publishConfig.registry。
- 真实入口操作：i_openBoard 装配生产前后端后，直接请求 GET /api/build-publish/config（设置页查询接口）。
- 明确预期：响应 projectReleaseTarget 为 npm（实现前为 none，红灯断言）；npmPublishConfigured 照旧 true（既有基线）。
- 独立观测：配置文件原文仍无当前项目键（查询不落盘）；请求账本中 POST /api/build-publish/config 为零（不调用保存接口）。
- 当前结果：红灯——实现前查询返回缺省 none（`'none' !== 'npm'`，ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-npm-effective-target-bug-20261219-004.test.mjs",
  "method": "testQueryReturnsEffectiveNpmWithoutSavedTarget"
}
```

### EXPECT-02 发布执行复用查询所用的有效目标判定：查询返回 NPM 且其余发布条件满足时进入 npm 上传流程，不能因为没有手动保存目标而跳过

预期文字（与 README 逐字一致）：**EXPECT-02 发布执行复用查询所用的有效目标判定：查询返回 NPM 且其余发布条件满足时进入 npm 上传流程，不能因为没有手动保存目标而跳过**。

#### 正常流程

##### SC-02 已配置npm未保存目标时发布进入npm上传

- 对应预期：EXPECT-02（正常流程，README 预期行为场景①「已配置 npm 且未保存目标」）。
- 前置数据：同 SC-01 的未保存映射 + package.json（含 publishConfig.registry）与锁文件真实提交进 main / dev；发布文档、版本计划（2.0.2）与已合入条目种子齐备；npm publish 在命令边界打桩为成功。
- 真实入口操作：POST /api/build-publish/from-build 创建运行、POST start 直接启动十三步动作清单，等运行收尾（succeeded / failed / canceled 任一终态）。
- 明确预期：运行成功；第⑬步「发布到上架目标」已完成且说明为 `release-demo@2.0.2`（实现前被跳过、说明「未配置上架目标（npm / App Store），跳过发布」，红灯断言）。
- 独立观测：命令账本中 npm publish 恰一笔，实参携带 main 打包产物 release-demo-2.0.2.tgz 与 `--registry https://registry.npmjs.org/`；请求账本零保存请求；配置文件仍无当前项目键。
- 当前结果：红灯——实现前第⑬步 skipped（`'skipped' !== 'done'`，ERR_ASSERTION；其余十二步真实走通、运行成功，红灯纯因目标判定）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-npm-effective-target-bug-20261219-004.test.mjs",
  "method": "testPublishUploadsNpmWithoutSavedTarget"
}
```

#### 异常流程

##### SC-03 存量目标与npm配置不同时查询与发布都以npm为准

- 对应预期：EXPECT-02（存量目标与之不同的对齐形态，README 预期行为场景②「已配置 npm 但存量目标与之不同」；同时承载 EXPECT-04 的场景②一致性核验）。
- 前置数据：全局配置当前项目存量保存 app-store（历史映射）+ package.json 已配置 npm 发布并提交进 main / dev；npm publish 打桩为成功。
- 真实入口操作：先查询 GET /api/build-publish/config，再创建并直接启动发布运行，等收尾。
- 明确预期：查询返回 npm（实现前返回存量 app-store，红灯断言）；发布成功且第⑬步已完成、说明 `release-demo@2.0.2`（实现前按存量目标跳过，红灯断言）。
- 独立观测：命令账本 npm publish 恰一笔；存量映射原样保留（releaseTargets.project 仍为 app-store，不被改写）；零保存请求。
- 当前结果：红灯——实现前查询返回 `'app-store' !== 'npm'`（ERR_ASSERTION）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-npm-effective-target-bug-20261219-004.test.mjs",
  "method": "testStoredDivergentTargetYieldsToNpm"
}
```

### EXPECT-03 项目缺少 package.json、或 package.json 未配置有效 npm 发布信息时，查询与发布沿用已有的项目上架目标配置和默认行为

预期文字（与 README 逐字一致）：**EXPECT-03 项目缺少 package.json、或 package.json 未配置有效 npm 发布信息时，查询与发布沿用已有的项目上架目标配置和默认行为**。

豁免专用用例：本单不改未配置 npm 项目的查询与发布行为（两处判定对齐只作用于 npm 配置有效的项目），该预期是既有行为回归保护——由既有用例承接：`release-run-steps-req-20261215-004.test.mjs`（无 npm 配置且无保存目标 → 第⑬步跳过、运行成功）与 `settings-release-target-npm-req-20261210-009.test.mjs` SC-04 / SC-06（未配置项目默认不涉及、不锁定；坏清单按未配置处理）；不新增与既有防线重复的护栏用例。

### EXPECT-04 三类场景下设置页查询结果与发布实际选择一致，且全程不调用保存接口

预期文字（与 README 逐字一致）：**EXPECT-04 三类场景下设置页查询结果与发布实际选择一致，且全程不调用保存接口**。

豁免专用用例：该预期是跨场景的一致性与保存无关性口径，不引入新行为分支——场景①由 SC-01（查询）与 SC-02（发布）覆盖、场景②由 SC-03 覆盖（每例同时断言查询返回与发布第⑬步实际选择一致，并断言全程零保存请求、配置文件不被改写）、场景③由既有用例承接（见 EXPECT-03 豁免说明）；不再为口径复述另设重复用例。

## 场景登记

- SCEN-01 已配置 npm 且从未保存上架目标：查询直接返回 npm、发布进入 npm 上传（对应：EXPECT-01 SC-01）
- SCEN-02 已配置 npm 且未保存目标时发起一键发布：第⑬步执行 npm 上传恰一次、运行成功、无保存请求（对应：EXPECT-02 SC-02）
- SCEN-03 已配置 npm 但存量保存目标与之不同（历史 App Store）：查询与发布都以 npm 为准、存量映射原样保留（对应：EXPECT-02 SC-03）
- SCEN-04 未配置 npm 或没有 package.json：查询返回存量目标与缺省、发布不上传——既有行为不回归（对应：EXPECT-03）
- SCEN-05 版本计划页签六步展示与内测推送闸门仍按存量映射判定：本单不触碰该通道（处置：UC-01）

## 未覆盖范围

- UC-01 server.mjs 的 betaTargetOf（内测推送闸门）与 publish-plan（版本计划页签五步/六步展示）仍读存量 releaseTargets 映射，本轮不改：这两处只服务 App Store 存量目标的流程形态，npm 与 none 在其中行为本就一致；本单范围是设置页查询与发布执行两处判定对齐（README EXPECT-01～04），若一并对齐版本计划页签属于行为扩大。npm 配置有效但存量映射为 app-store 的项目，版本计划页签仍可能展示 App Store 六步流程——该形态依赖存量错误数据且属另一入口，留待人工评估是否另立单核对。（结论：不处理——范围只对齐设置页查询与发布执行两处，版本计划页签与内测闸门的对齐涉及另一入口与存量数据形态，建议人工评估后另行登记）
