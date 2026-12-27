# BUG-20261224-004 用例 — 设置页「受保护路径」分区按接口结果渲染

## 用例统计

- 总数：4 条真实行为用例（全部为本单新增红灯用例），无占位用例。
- 分组与对应预期行为：
  - EXPECT-01 清单正常返回时显示文件位置与生效模式 → SC-01（1 条）
  - EXPECT-02 清单未配置时显示未配置提示 → SC-02（1 条）
  - EXPECT-03 清单损坏时显示解析错误与修复指引 → SC-03（1 条）
  - EXPECT-04 读取失败时分区内显示失败原因 → SC-04（1 条）
- 测试文件与方法：`scripts/tests/ui/setting/protected-paths-settings-render-bug-20261224-004.test.mjs`，方法 `testProtectedPathsListRendered` / `testProtectedPathsMissingNotice` / `testProtectedPathsBrokenNotice` / `testProtectedPathsFetchErrorShown`。入口分区 `ui/setting/`，经 `i_openSettings`（→ `i_openBoard` 真实页面 + lite 内存卷 + 真实服务端）驱动；本单文件 lint 通过（0 错误 0 警告）。
- 红灯执行（2026-12-24，分析阶段、修复前的真实页面黑盒）：
  - 命令：`node --test scripts/tests/ui/setting/protected-paths-settings-render-bug-20261224-004.test.mjs`（条目工作区内执行）
  - 结果：`# tests 4 / # pass 0 / # fail 4`，退出码非 0；四例失败均为断言失败（`code: 'ERR_ASSERTION'`、`failureType: 'testCodeFailure'`），非加载、取消或等待超时形态——等待回填的 poll 超时由用例捕获后以 assert 失败收口。红灯原因与缺陷一致：读取调用漏传 `components` 同步抛错，分区占位语永不消失（SC-04 缺陷下请求根本不会发出）。
- 用例影响（改动入口反查）：本单改动入口为 `f_loadProtectedPathsView` 对 `fetchProtectedPaths` 的调用参数（`scripts/web/app.js`）。反查全部调用痕迹：`fetchProtectedPaths` 全仓仅 app.js 一处调用点，`scripts/tests` 下无任何测试引用该动作；`protected-paths` 的其余命中仅 `scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs`（测合回拦截的后端逻辑，经 CLI/工作区入口，不经本前端渲染代码）与 `scripts/tests/config/eslint.config.test.mjs`（断言文件清单字符串）。结论：无既有用例受本单影响，全部既有用例保留不动；本单 4 条均为新增。

## 具体用例

### EXPECT-01 清单正常返回时显示文件位置与生效模式

清单正常返回时显示文件位置与生效模式：仓库根存在 arch/protected-paths.json 且 JSON 合法、paths 非空时，打开设置页「任务流程」面板，分区离开占位语「正在读取受保护路径清单…」，显示清单文件位置 arch/protected-paths.json、生效模式条数与每条模式本身，读取请求真实发出且恰好一次。（独立观测：lite-server 请求账本；占位语为分区渲染壳的初始文案。）

##### SC-01 清单正常返回时分区显示文件位置与模式列表

对应预期行为 EXPECT-01。输入：种子 `paths: ["hooks/**", "arch/**"]` 的合法清单；操作：打开设置 → 任务流程面板；预期：分区显示 `arch/protected-paths.json`、「当前生效 2 条模式」、两条模式本身，占位语消失，请求账本恰好 1 条。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/protected-paths-settings-render-bug-20261224-004.test.mjs",
  "method": "testProtectedPathsListRendered"
}
```

### EXPECT-02 清单未配置时显示未配置提示

清单未配置时显示未配置提示：仓库根没有 arch/protected-paths.json 时，分区离开占位语，显示「未配置（仓库根没有 arch/protected-paths.json）」与「所有上报照常自动合回」的行为说明。（独立观测：lite-server 请求账本。）

##### SC-02 清单未配置时分区显示未配置提示

对应预期行为 EXPECT-02。输入：无清单项目；操作：打开设置 → 任务流程面板；预期：分区回填为未配置提示与行为说明，占位语消失。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/protected-paths-settings-render-bug-20261224-004.test.mjs",
  "method": "testProtectedPathsMissingNotice"
}
```

### EXPECT-03 清单损坏时显示解析错误与修复指引

清单损坏时显示解析错误与修复指引：清单文件存在但 JSON 无法解析（接口正常返回 ok=false）时，分区离开占位语，显示「清单无法解析」与修复指引「请修复 arch/protected-paths.json 后再看板重试」，不做任何增删改。

##### SC-03 清单损坏时分区显示解析错误与修复指引

对应预期行为 EXPECT-03。输入：种子半截 JSON 清单；操作：打开设置 → 任务流程面板；预期：分区回填为解析错误与修复指引，占位语消失。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/protected-paths-settings-render-bug-20261224-004.test.mjs",
  "method": "testProtectedPathsBrokenNotice"
}
```

### EXPECT-04 读取失败时分区内显示失败原因

读取失败时分区内显示失败原因：读取接口失败（如 503 带服务端 error 文案）时，分区离开占位语，在分区内显示「读取失败：原因」，请求真实发出恰好一次。（独立观测：lite-server 请求账本——缺陷下请求在发出前就同步抛错，该断言一并拦住「错误发生在请求之前」的回归。）

##### SC-04 读取失败时分区内显示失败原因

对应预期行为 EXPECT-04。输入：注入 `GET /api/protected-paths` 503（error=受保护路径清单暂不可读）；操作：打开设置 → 任务流程面板；预期：分区显示「读取失败：受保护路径清单暂不可读」，请求账本恰好 1 条。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/protected-paths-settings-render-bug-20261224-004.test.mjs",
  "method": "testProtectedPathsFetchErrorShown"
}
```

## 未覆盖范围

- **UC-01 paths 空数组的回填文案（对应 EXPECT-01 渲染分支）**：清单存在且合法但 `paths` 为 `[]` 时，分区显示「当前不保护任何路径」。该分支与 SC-01 的模式列表共用同一渲染语句与同一次读取调用（仅三元文案差异），修复 EXPECT-01 后必然生效；文案本身由 REQ-20261220-004 既有实现承载且本单不改渲染分支代码，故不单独立红灯用例，随 SC-01 的修复一并由人工验收核对。（结论：不处理——与 SC-01 共用同一渲染语句与读取调用，仅文案三元分支差异，单独立例不产生新增拦截力；修复随 SC-01 验证，文案形态由人工验收核对）
