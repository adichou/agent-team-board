# 测试用例 — REQ-20261220-008 分支浏览界面去掉，代码删掉

> 本单为删除型需求：新行为是「分支浏览不再存在」，红灯用例断言退役后的形态（当前代码仍在，故为红灯，开发删除后跑绿）。

## 用例统计

- 总数：4 个红灯用例（本单新行为）；护栏用例沿用既有发布 / 契约回归，不新增、不登记。
- 规格维度分布：SPEC-01 → SC-01；SPEC-02 → SC-02；SPEC-03 → SC-03；SPEC-05 → SC-04。SPEC-04（保留范围回归）由既有用例守护（见下）。
- 涉及文件与方法：
  - `scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs`（新增）：`test_SC_REMOVAL_01_构建模块导航只剩版本计划`、`test_SC_REMOVAL_02_分支浏览专属端点全部_404`、`test_SC_REMOVAL_03_gitgraph_静态资源不再下发`
  - `scripts/tests/ui/project/project.test.mjs`（修订既有用例）：`test_SC_PROJECT_12_构建页签快照恢复与未知模块回落`
- 入口与装配：页面用例经 `i_openBoard` 装配（atb serve 启动 + lite-browser 真实页面）；服务端契约经 `fixture.environment.http.request` 直调（`build-service-contract.test.mjs` 同口径）；helper 链 `lite-board.mjs`，UI 分区。
- 当前红绿结果（2026-12-21，分析阶段实测）：
  - `node --test scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs` → 0 pass / 3 fail（三例均在目标断言红灯：branches 页签仍存在 / 端点仍 200 / gitgraph 仍 200）。
  - `node --test scripts/tests/ui/project/project.test.mjs` → 21 pass / 1 fail（fail 为修订后的 SC-PROJECT-12：旧快照 branches 页签当前仍恢复为 active）。
  - `npx eslint`（三份改动文件，--max-warnings 0）→ 通过；全仓 `npm run lint` 另行实测记录于条目报告。
- 开发阶段复测（2026-12-21，删除实现后）：
  - `node --test scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs` → 3 pass / 0 fail（SC-01/02/03 全绿）。
  - `node --test scripts/tests/ui/project/project.test.mjs` → 22 pass / 0 fail（SC-04 落版本计划页签，全绿）。
  - `node --test scripts/tests/ui/build/build-service-contract.test.mjs` → 2 pass / 0 fail；`node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs` → 4 pass / 0 fail。
  - 稳定性复核：新增界面用例文件连跑 5 遍全部 3 pass；与 build-service-contract、project.test.mjs 三进程并行同跑全部通过。

### 用例影响（既有用例清单）

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-BUILD-LOG-01～05（分页失败重试 / 搜索 / 切分支 / 提交树 / 同步推送） | scripts/tests/ui/build/build-log.test.mjs（整文件） | SPEC-01/02/03：分支浏览页签、日志端点、同步推送全部退役 | 全部用例的被测行为被取消 | 删除整文件——5 例全部只验证分支浏览功能，无存活断言 | 已删除（文件不存在，无可执行命令） |
| SC-BUILD-BRH-01 分支浏览注册 master 行 | scripts/tests/ui/build/build-branch-hint.test.mjs（整文件） | SPEC-01：分支列表随页签退役 | 被测行为被取消 | 删除整文件——唯一用例验证分支列表展示 | 已删除（同上） |
| SC-BUILD-API-01 分支日志 ref 注入与参数归一 | scripts/tests/ui/build/build-service-contract.test.mjs#test_SC_BUILD_API_01_分支日志_ref_注入与参数归一 | SPEC-02：branch-log 端点退役 | ref 注入拒绝、分页归一矩阵的被测端点被取消 | 删除该用例；文件头注明淘汰来源。SC-BUILD-API-02（静态 build.js）、SC-BUILD-STORE-06（版本删除）不受影响，保留 | `node --test scripts/tests/ui/build/build-service-contract.test.mjs`（2 pass / 0 fail） |
| SC-PROJECT-12 构建页签快照恢复与未知模块回落 | scripts/tests/ui/project/project.test.mjs#test_SC_PROJECT_12_构建页签快照恢复与未知模块回落 | SPEC-05：旧快照 branches 页签回落版本计划 | 预期从「branches active」改为「versions active（回落）」 | 修改预期与注释（本轮新登记红灯 SC-04） | `node --test scripts/tests/ui/project/project.test.mjs`（红灯待开发跑绿） |
| 发布流程 / 版本计划 / 设置 Git 工作流既有用例 | scripts/tests/ui/build/release-*、scripts/tests/ui/settings/* 等 | SPEC-04 保留范围 | 无变化（删除不触及这些入口） | 保留不动——护栏回归，SPEC-04 由它们守护 | 随开发收口 `npm run lint` + 全量或关联用例 |

## 具体用例

### SPEC-01 构建模块导航只剩「版本计划」

#### 正常流程

##### SC-01 进入构建模块不再有分支浏览页签

对应规格 SPEC-01。前置：已初始化看板。入口：浏览器点击「构建」视图。预期：导航无 `data-bld-tab="branches"` 按钮（计数 0）；`data-bld-tab="versions"` 存在且 active；停留版本计划期间无 `/api/build/branches`、`/api/build/branch-log` 请求。

```code-ref-js
{
  "path": "scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs",
  "method": "test_SC_REMOVAL_01_构建模块导航只剩版本计划"
}
```

### SPEC-02 分支浏览专属服务端点退役

#### 异常流程

##### SC-02 四个专属端点全部 404

对应规格 SPEC-02。前置：看板服务已启动。入口：HTTP 直调服务端面（页面已无法触达这些端点，页面只发合法输入）。预期：`GET /api/build/branches`、`GET /api/build/branch-log`（普通分页与 q+mode 搜索两种形态）、`POST /api/build/sync`、`POST /api/build/push` 全部 404。

```code-ref-js
{
  "path": "scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs",
  "method": "test_SC_REMOVAL_02_分支浏览专属端点全部_404"
}
```

### SPEC-03 gitgraph 静态资源退役

#### 异常流程

##### SC-03 gitgraph.umd.min.js 不再下发

对应规格 SPEC-03。前置：看板服务已启动。入口：HTTP `GET /gitgraph.umd.min.js`。预期：404，响应体不含 gitgraph 内容。

```code-ref-js
{
  "path": "scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs",
  "method": "test_SC_REMOVAL_03_gitgraph_静态资源不再下发"
}
```

### SPEC-05 旧浏览快照回落版本计划页签

#### 异常流程

##### SC-04 旧快照 branches 页签恢复后回落版本计划

对应规格 SPEC-05（修订既有用例 SC-PROJECT-12）。前置：sessionStorage 写入 `build.tab: "branches"` 旧快照。入口：带 `view=build` 深链重进真实页面。预期：构建视图可见，「版本计划」页签 active（不再恢复到已退役页签，不报错不落空）；未知模块深链仍被忽略。

```code-ref-js
{
  "path": "scripts/tests/ui/project/project.test.mjs",
  "method": "test_SC_PROJECT_12_构建页签快照恢复与未知模块回落"
}
```

### SPEC-04 保留范围回归

豁免专用用例：SPEC-04 断言的是「删除不破坏既有功能」，其验证主体是既有发布 / 版本计划 / Git 工作流回归用例（见统计表末行护栏说明）——删除型需求的保留范围由存量护栏守护，不为本单新写重复用例。

## 未覆盖范围

- `style.css` 提交树专属样式、`i18n.js` 分支浏览文案键的删除属于代码清理，行为面由 SC-01（页签与内容不再渲染）覆盖；不做源码形态检查（本仓库口径：不把需求变更固化为源码禁令）。
- 仓库内 `gitgraph.umd.min.js` 文件本体删除：以 SC-03 的 404 行为断言覆盖用户可见结果，不另做文件系统断言（静态资源已不在服务面即用户可见事实）。
