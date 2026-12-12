# 测试用例 — BUG-20261211-003 已移出项目深链统一拒绝与恢复

## 用例统计

- **总数**：6 条（全部为本单新登记的红灯用例，修复完成前全部红灯；预期 `refine done` 后交开发实现转绿）。
- **分组与编号**：
  - EXPECT-01 已移出项目整体拒绝：SC-01（宽口径看板数据接口）、SC-02（严口径检视/用例/演示嵌入接口），共 2 条；
  - EXPECT-02 页面提示与恢复：SC-03（提示卡与入口）、SC-04（重新导入后刷新恢复），共 2 条；
  - EXPECT-03 两种口径收敛一致：SC-05，共 1 条；
  - EXPECT-04 默认项目解析不受影响：SC-06，共 1 条。
- **测试文件与方法**：`scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs`
  （方法名见各用例条目；SC-01/02/05/06 走 `fixture.environment.http.request` 直打真实 server.mjs 挂载点，
  SC-03/04 经 lite-board 页面入口 `i_openBoard` 驱动真实前后端）。
- **入口分区（atb/no-undeclared-entry-in-test）**：`ui/` 分区。文件经 helper 链
  `i_openBoard`（scripts/tests/lib/lite-board.mjs）→ `liteChildProcess.spawn('atb', ['serve'])`
  满足 `uiTest.startup: 'atb serve'`；页面入口 `http://127.0.0.1:{port}/?project=…`（index 缺省 `/`）。
  HTTP 面用例同文件复用该装配（先例：req-ui-demo-embed-routes.test.mjs），注册表走 lite 口径
  `i_REGISTRY_FILE`（lite-os 假主目录下 projects.json，与生产 `REGISTRY_PATH` 同源；不改
  `ATB_REGISTRY`，保证 server.mjs 与三个 lib 模块逐请求读同一份注册表）。
- **环境边界**：文件系统 / HTTP / 子进程全部经 litenvi-node（lite-fs / lite-http / lite-server /
  lite-child_process / lite-process）内存卷；条目与注册表数据 seed 进卷内，不触真实磁盘；
  每例由卷复位隔离。无时钟/取消类分支（拒绝是同步判定），不引入虚拟时钟。
- **用例影响与变更说明**：
  - **新增 6 条**（SC-01 ~ SC-06）：本单新行为「已移出项目一律拒绝 + 页面提示恢复 + 口径收敛」的直接验收，
    修复前全部红灯（宽口径接口现放行返回数据；严口径现报「项目未注册」；页面现无提示卡）。
  - **修订 0 条、删除 0 条**：已全量核查 scripts/tests 下既有用例——没有任何用例断言「过期深链数据仍可读」
    （宽口径放行行为无既有锁定；grep「过期深链 / 深链可读 / removed 深链」无断言命中）。
    project.test.mjs 的 SC-PROJECT-03/07/21（移出确认、导入恢复、空态不回播）锁定的是管理流行为，
    与本单拒绝口径不冲突，保留不变。REQ-20260910-005 的行为变更（过期深链改为明确拒绝）在
    design.md「风险与边界」与本影响表留痕。
  - **未覆盖范围**：提示卡期间的「不弹错误 toast 轰炸」与连接圆点离线态细节未单独立例
    （随 SC-03 场景存在，非本单核心验收）；`/api/development-testing/settings`、`/api/testing/report`、
    case-coverage/case-report 等其余严口径端点与 SC-02 抽样的三个端点同走同一收敛 helper，
    抽样覆盖（口径一致性由 SC-05 兜底）。

## 具体用例

### EXPECT-01 看板对已移出项目整体拒绝

#### 正常流程（拒绝即预期——对已移出项目，接口拒绝是修复后的正确行为）

##### SC-01 宽口径看板数据接口对已移出项目拒绝

- **对应预期行为**：EXPECT-01。
- **前置数据**：注册表 `projects: []`、`removed: [真实根, /mock/project]`（项目被移出、目录与看板数据保留）；/mock/project 内播种 1 条需求。
- **真实入口操作**：`fixture.environment.http.request` 依次发 `GET /api/board?project=/mock/project` 与 `GET /api/search?q=需求&project=/mock/project`。
- **预期**：两请求均 400；`error` 同时含「移出」与「重新导入」；/api/board 回包不携带 items 条目载荷（且带 `projectRemoved: true` 标记）；注册表文件前后逐字节一致（projects 仍空、removed 不变——读取被拒不写回）。
- **红灯依据**：当前宽口径放行——/api/board 200 返回条目数据、/api/search 200 返回命中。
- **文件/方法**：`scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs#test_SC_01_宽口径数据接口对已移出项目拒绝`

```code-ref-js
{"path":"scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs","method":"test_SC_01_宽口径数据接口对已移出项目拒绝"}
```

##### SC-02 严口径检视/用例/演示嵌入接口拒绝且文案统一

- **对应预期行为**：EXPECT-01。
- **前置数据**：同 SC-01 注册表；/mock/project 播种条目 REQ-20261107-003（含 ui-demo.html）。
- **真实入口操作**：依次发 `GET /api/testing/evidence?item=REQ-20261107-003&project=/mock/project`（testing-routes 模块）、`POST /api/testing/case-run?project=/mock/project`（case-routes 模块，body 带 path/method）、`GET /api/item/REQ-20261107-003/demo-embed/ui-demo.html?project=/mock/project`（demo-embed 模块，fetch 预检 Accept 形态）。
- **预期**：三请求均 400，`error` 同时含「移出」与「重新导入」（不再出现「项目未注册」文案）。
- **红灯依据**：当前三处严口径实现均报「项目未注册：/mock/project」，不含「移出 / 重新导入」。
- **文件/方法**：`scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs#test_SC_02_严口径接口拒绝且文案统一`

```code-ref-js
{"path":"scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs","method":"test_SC_02_严口径接口拒绝且文案统一"}
```

### EXPECT-02 页面给出明确提示并引导恢复

#### 正常流程

##### SC-03 已移出项目深链打开显示提示卡而非半可用看板

- **对应预期行为**：EXPECT-02。
- **前置数据**：同 SC-01 注册表与条目播种。
- **真实入口操作**：`i_openBoard` 以 `?project=/mock/project` 深链打开真实页面（lite-board 装配，浏览器导航）。
- **预期**：提示卡 `#projectRemovedCard` 可见，卡内文案含「移出」与「重新导入」；入口按钮 `#btnProjReimport`（文本「管理项目」）可见；条目列表 `#reqList .req-row` 为 0 行——不再渲染半可用看板内容。
- **红灯依据**：当前页面照常渲染条目列表，不存在 `#projectRemovedCard`。
- **文件/方法**：`scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs#test_SC_03_深链提示卡替代半可用看板`

```code-ref-js
{"path":"scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs","method":"test_SC_03_深链提示卡替代半可用看板"}
```

##### SC-04 提示卡入口重新导入后刷新恢复正常

- **对应预期行为**：EXPECT-02。
- **前置数据**：同 SC-03。
- **真实入口操作**：点提示卡入口 `#btnProjReimport` → 管理面板打开且为导入模式（`#projMode` 值 `import`）、路径框 `#projPath` 预填 `/mock/project` → 点 `#projSubmit` 提交导入 → 刷新页面。
- **预期**：导入成功后面板关闭；注册表 `projects` 恢复包含 `/mock/project` 且 `removed` 不再记录；刷新后条目行恢复为播种的 1 行、`#projectRemovedCard` 不存在——数据与移出前一致。
- **红灯依据**：当前无提示卡与入口，第一步等待 `#btnProjReimport` 即超时。
- **文件/方法**：`scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs#test_SC_04_重新导入后刷新恢复`

```code-ref-js
{"path":"scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs","method":"test_SC_04_重新导入后刷新恢复"}
```

### EXPECT-03 两种口径收敛为一份实现

#### 正常流程

##### SC-05 宽严口径对同一已移出项目拒绝行为一致

- **对应预期行为**：EXPECT-03。
- **前置数据**：同 SC-02 注册表与条目播种。
- **真实入口操作**：对同一 `?project=/mock/project` 依次发宽口径 `GET /api/board`、严口径 `GET /api/testing/evidence?item=REQ-20261107-003`、`GET /api/item/REQ-20261107-003/demo-embed/ui-demo.html` 三请求。
- **预期**：三者 HTTP 状态码相同（均 400）且 `error` 文案完全相同，文案同时含「移出」与「重新导入」——黑盒口径证明判定收敛为一份实现，不再一处放行一处拒绝。
- **红灯依据**：当前宽口径 200 无 error、严口径 400「项目未注册」，状态码与文案均不一致。
- **文件/方法**：`scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs#test_SC_05_宽严口径拒绝行为一致`

```code-ref-js
{"path":"scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs","method":"test_SC_05_宽严口径拒绝行为一致"}
```

### EXPECT-04 不带 ?project= 的默认项目解析不受影响

#### 正常流程

##### SC-06 默认项目正常返回且深链拒绝不回播注册表

- **对应预期行为**：EXPECT-04。
- **前置数据**：注册表 `projects: [/mock/project, /mock/second]`、`removed: [真实根, /mock/gone]`（/mock/gone 目录存在、无看板数据、被移出）；/mock/project 播种 1 条需求。
- **真实入口操作**：发 `GET /api/board`（不带 project）→ 记录注册表文件原文；再发 `GET /api/board?project=/mock/gone` → 重新读注册表文件。
- **预期**：第一请求 200 且 items 含播种条目（默认项目取第一项，现有行为不变）；第二请求 400 且 `error` 含「移出」与「重新导入」；两次读取的注册表文件内容逐字节一致（对已移出项目的读取被拒不把它写回注册表，不自动回播）。
- **红灯依据**：当前第二请求 200 放行返回 /mock/gone 的空板载荷。
- **文件/方法**：`scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs#test_SC_06_默认项目正常且深链拒绝不回播`

```code-ref-js
{"path":"scripts/tests/ui/project/deep-link-removed-bug-20261211-003.test.mjs","method":"test_SC_06_默认项目正常且深链拒绝不回播"}
```
