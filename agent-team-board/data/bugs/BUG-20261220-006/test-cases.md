# BUG-20261220-006 用例 — publish 步先向仓库核对再判定成功

用例验证 README 预期行为 EXPECT-01 ～ EXPECT-04：npm 上传命令退出 0 不等于发布成功——publish 步判定成功前先向仓库核对版本可见（含 dist-tags 与校验值），版本未可见时呈现「已上传，等待仓库生效」并自动轮询，校验值不一致如实提示失败，npm 生成的占位版本在结果中提示且不自动删除。用例为黑盒服务契约形态：经 lite 链驱动生产前后端，直接请求发布运行接口并读运行记录（run.json）观察，不开页面（写法对齐 `release-publish-auth-req-20261215-004.test.mjs` 与 `release-webauth-autopen-bug-20261221-004.test.mjs`）。

## 用例统计

- **总数：6**：SC-01 ～ SC-05 共 5 例为第一轮分析登记的红灯用例（登记时的现行实现下全红，断言红灯 ERR_ASSERTION，红灯点见各用例）；SC-06 为开发轮按「未覆盖范围」定夺授权新增的等待终态用例（写出时即绿，随开发上报补登记）。
- 分组与编号：
  - EXPECT-01（先核对再成功）：SC-01、SC-05（SC-02 关联覆盖）；
  - EXPECT-02（等待生效、不误判不重复上传）：SC-02、SC-06 等待终态（SC-01、SC-05 关联覆盖）；
  - EXPECT-03（校验值不一致如实提示）：SC-03；
  - EXPECT-04（占位版本提示、不自动删除）：SC-04。
- 文件与方法：`scripts/tests/ui/build/release-staged-publish-bug-20261220-006.test.mjs`，具名回调 `testWebAuthWaitsForRegistryVisibility`、`testDirectPublishWaitsForRegistryVisibility`、`testShasumMismatchFailsHonestly`、`testPlaceholderVersionIsHinted`、`testOtpRetryWaitsForRegistryVisibility`、`testVerifyTimeoutFailsWithQueryEntry`。
- **登记时红灯说明**：登记时的现行实现把「npm 进程退出 0」直接当成功（`scripts/lib/build-publish.mjs` 三处出口：`f_publishNpmStep`、`i_verifyNpmOtp`、`i_startNpmWebAuth`），全程不向仓库查询——SC-01 ～ SC-05 分别断言「退出 0 后版本未可见不得提前成功」「校验值不一致不得成功」「占位版本须有提示」，在登记时的实现下全部红灯；红灯为未实现行为造成的有效断言红灯，可作为开发输入。SC-06 为开发新增绿灯用例，见下「交回分析修订」节的登记口径。

### 交回分析修订（开发轮 run-20261221-1334 交回 → 本轮复核）

开发轮已完成实现（三出口先核对再成功 + 等待轮询 + 占位版本提示 + 前端提示行与 i18n 双语），红灯 5 例中 4 例转绿，并按「未覆盖范围」的定夺授权新增 SC-06 等待超时终态用例（方法 `testVerifyTimeoutFailsWithQueryEntry`，同样转绿）。SC-03 卡在其夹具等待上：探针（runtime/dispatch/runs/run-20261221-1334/sc03-restart-race.md）证明实现已满足 SC-03 全部实质断言，只是即时 script 桩下「failed → running → failed」的状态迁移窗口约 2ms，小于夹具 `f_waitRunRestarted` 的 50ms 轮询间隔，纯「状态非 failed」判读永远观察到 failed，必超时——属夹具等待口径问题，非实现缺陷。本轮修订与复核结果：

- **修订（仅夹具判读，断言未动）**：`f_waitRunRestarted` 等待口径从「状态非 failed」改为「状态非 failed，或 failed 但错误说明已不是首轮 EOTP 文案」——首轮失败的错误说明固定为「npm 发布需要两步验证：…」，新一轮失败的说明（校验值不一致等）必然不同，按说明换代判定新一轮结果已落盘；发起验证后运行不重启的实现缺陷仍会等待超时报错，判别力不变。SC-03 的全部实质断言（失败收尾、失败说明点名校验值不一致、publish 步失败、上传恰好一次）原样保留。
- **SC-06 的登记口径**：SC-06 是开发轮新增的用例，按「开发新增用例必须登记」的核验口径，其 code-ref-js 引用块已随开发上报补登记（见下 EXPECT-02 的 SC-06 用例说明块），用例统计已更新为 6 例。
- **本轮实测**（工作区分支 atb/BUG-20261220-006，实现已在场）：`node --test scripts/tests/ui/build/release-staged-publish-bug-20261220-006.test.mjs` → 6 例全绿（# pass 6 # fail 0）；`npx eslint` 本文件与 `npm-view-replies.mjs` → 0 错误 0 警告。
- **分区与入口**：分区 `ui/build`（真实页面壳 + 发布运行接口）；入口为看板页面装配（`i_openBoard` → `#reqView` 轮询落定）+ 发布接口 `POST /api/build-publish/from-build`、`POST /api/build-publish/run/<id>/start`、`POST /api/build-publish/run/<id>/web-auth`、`POST /api/build-publish/run/<id>/verify-otp`；观测面为运行记录落盘（`environment` 内存卷 `runtime/builds/publish-runs/<id>/run.json`）与命令账本（npm / script 命令边界）。
- **helper 链**：`scripts/tests/lib/lite-board.mjs`（`i_openBoard` 页面与数据卷装配）→ `scripts/tests/lib/publish-remote.mjs`（git 测试远端）→ `scripts/tests/lib/npm-view-replies.mjs`（本单新增共用应答助手：npm view 的发布核对应答——发布前冲突检查回 E404、发布后核对回版本可见与运行产物一致的真实摘要、门控延迟可见、占位版本元数据）。npm 的 pack / install / test 在命令边界打桩或交环境内建实现；git 推送挂测试远端。
- **执行命令**：`node --test scripts/tests/ui/build/release-staged-publish-bug-20261220-006.test.mjs`；lint：`npx eslint <本文件与 helper> --max-warnings 0`（登记轮实测：新文件与 helper 0 错误 0 警告；5 例 0 通过 5 失败，红灯原因均为「提前判定成功」断言。交回分析修订后实测见「交回分析修订」节：6 例全绿、lint 0 错 0 警）。

### 用例影响（既有用例修订，先说明后修订）

本单改动 publish 步成功判定入口：修复落地后，npm publish 退出 0 会先发出仓库核对查询（带 `--registry` 的精确版本查询、裸包名元数据查询、校验值查询）。按被改动入口反查全部调用痕迹（检索 npm 命令桩里 `action === 'publish'` 回退出 0 的测试文件），受影响清单与修订如下；修订统一走共用助手 `npm-view-replies.mjs`——发布前冲突检查（不带 `--registry`，发布第③步）仍回 E404，发布后核对回版本可见与运行产物一致的真实摘要。修订后本轮实测 6 个文件 19 例全绿（修复落地前后都应保持绿：落地前不发核对查询、分支不触发）。

| 文件 | 受影响用例 | 影响与修订动作 |
| --- | --- | --- |
| `scripts/tests/ui/build/release-npm-effective-target-bug-20261219-004.test.mjs` | SC-02、SC-03（`testPublishUploadsNpmWithoutSavedTarget`、`testStoredDivergentTargetYieldsToNpm`；SC-01 只查询不上传，不受影响） | 发布成功前会新增核对查询——桩补共用助手应答分支 |
| `scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs` | SC-01、SC-02、SC-03（发布成功断言；SC-04 为种子运行页面渲染，无发布流程，不受影响） | 同上 |
| `scripts/tests/ui/build/release-step-target-label-bug-20261219-006.test.mjs` | SC-01、SC-04（npm 目标上传成功；SC-02 / SC-03 的 publish 步为跳过，不受影响） | 同上 |
| `scripts/tests/ui/build/release-webauth-autopen-bug-20261221-004.test.mjs` | SC-1、SC-2（script 退出 0 成功收尾断言；网页验证出口同样受核对查询影响） | 同上 |
| `scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs` | SC-03（`testMissingVersionOffersUpload`，补传成功后新增核对查询——按「是否发生过 publish」区分补传前查询接口与补传后核对，分别应答）；SC-01 / SC-02 / SC-04 只查询不上传，不受影响 | 同上（该文件桩带阶段区分） |
| `scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014.test.mjs` | SC-16（`testReleaseStackResolvesForDeclaredProject`，发布成功断言；SC-15 不涉及发布，不受影响） | 同上 |

### 未覆盖范围

- 等待到上限仍未生效的终态口径——已由开发定夺为「失败收尾、npmPending 置位保持查询入口、确认前不重复提交」（开发轮 run-20261221-1334），用例已写成并登记（SC-06，见 EXPECT-02 分组）。
- 「版本已存在但 dist-tags.latest 不指向本版本」的并发发布分支——只登记不覆盖（并发发布场景桩难以真实模拟），方案要求如实提示而非拦截。
- 等待期间的取消发布（canceled 收口）——沿用既有取消口径，未单独覆盖。
- npm 暂存发布的真实触发条件——外部仓库行为，命令边界无法完整仿真；桩按 README 实测形态（占位版本 0.0.0-stage 先于真实版本）仿真。

## 具体用例

### EXPECT-01 上传命令退出 0 后先向仓库核对版本可见，再判定成功

#### 正常流程

##### SC-01 网页验证退出 0 后版本未可见先等待生效，版本出现后再成功

对应预期行为：EXPECT-01（主）、EXPECT-02（关联）。网页验证出口（实测出错路径）：npm 进程退出 0 时仓库只有占位版本——publish 步必须先呈现等待生效状态并向仓库查询，版本可见且核对通过后才置完成与成功；现行实现退出 0 即置成功且从不查询仓库（红灯点）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-staged-publish-bug-20261220-006.test.mjs",
  "method": "testWebAuthWaitsForRegistryVisibility"
}
```

##### SC-05 验证码重试退出 0 后版本未可见先等待生效

对应预期行为：EXPECT-01（主）、EXPECT-02（关联）。验证码重试出口（`npm publish --otp` 退出 0）：与 SC-01 同口径的核对与等待断言，钉住三出口中的第三个出口（红灯点：现行实现退出 0 即置成功）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-staged-publish-bug-20261220-006.test.mjs",
  "method": "testOtpRetryWaitsForRegistryVisibility"
}
```

### EXPECT-02 版本尚未可见时呈现「已上传，等待仓库生效」中间状态并自动轮询

#### 正常流程

##### SC-02 直接发布退出 0 后版本未可见先等待生效，不误判补传

对应预期行为：EXPECT-02（主）、EXPECT-01（关联）。直接发布出口：版本未可见期间运行不提前成功、publish 步呈「已上传，等待仓库生效」、不置 uploadReady 补传标记（不把已上传未生效误报为「尚未发布」）、上传恰好一次；版本放行可见后自动转为成功（红灯点：现行实现退出 0 即置成功、不查询仓库）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-staged-publish-bug-20261220-006.test.mjs",
  "method": "testDirectPublishWaitsForRegistryVisibility"
}
```

##### SC-06 等待到上限仍未生效失败收尾并保持查询入口

对应预期行为：EXPECT-02（等待终态口径，开发轮按「未覆盖范围」定夺授权新增：失败收尾、npmPending 置位保持查询入口、确认前不重复提交）。发布配置等待上限缩至 2 秒、仓库核对查询恒回 E404：npm publish 退出 0 后等待到上限，运行失败收尾且失败说明指出「已上传但版本尚未在仓库生效」、publish 步失败、无 uploadReady 补传标记、上传恰好一次；npmPending 置位（查询入口保持），查询接口可用并如实重申「包已上传，可能仍在仓库生效中」，仍不开补传入口、不重复上传。开发新增用例，写出时即绿（开发轮 run-20261221-1334）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-staged-publish-bug-20261220-006.test.mjs",
  "method": "testVerifyTimeoutFailsWithQueryEntry"
}
```

### EXPECT-03 校验值与打包产物不一致时如实提示，不判定成功

#### 异常流程

##### SC-03 校验值与打包产物不一致时失败并如实提示

对应预期行为：EXPECT-03。仓库版本可见但 dist-shasum 与运行目录打包产物不一致：运行失败收尾、publish 步失败、失败说明指出校验值不一致、不重复上传（登记时红灯点：登记时实现退出 0 即置成功，无校验值核对）。

夹具等待口径（交回分析轮修订）：新一轮失败在即时桩下毫秒级收尾，「failed → running → failed」窗口小于轮询间隔，等待按错误说明换代判读（首轮 EOTP 文案 → 新失败说明）而非纯状态比对；实质断言未动，判别力不变——若实现退化（退出 0 即成功或验证后不重启），本例照旧在实质断言或等待超时上报红。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-staged-publish-bug-20261220-006.test.mjs",
  "method": "testShasumMismatchFailsHonestly"
}
```

### EXPECT-04 npm 生成的占位版本在结果中提示，atb 不自动删除

#### 正常流程

##### SC-04 占位版本在结果中提示且不自动删除

对应预期行为：EXPECT-04。仓库元数据 versions 含占位版本 `0.0.0-stage` 且版本可见、校验一致：运行成功、结果里提示占位版本的存在；全程无 unpublish 命令（红灯点：现行实现不查询仓库，结果里不会有占位版本信息）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-staged-publish-bug-20261220-006.test.mjs",
  "method": "testPlaceholderVersionIsHinted"
}
```
