# 用例 — BUG-20261217-024 配置文件范围统一

## 用例统计

- 总数：5 个登记用例（全部为本单新行为红灯用例），分布：EXPECT-01 → SC-01；EXPECT-02 → SC-02；EXPECT-03 → SC-03；EXPECT-04 → SC-05；EXPECT-05 → SC-04。另含一条「分组不变」绿灯基线断言（嵌入 SC-01 / SC-03 内，不单独登记）。
- 测试文件与方法：
  - `scripts/tests/ui/requirements/code-changes-config-scope-bug-20261217-024.test.mjs`（SC-01 `testSharedConfigExtensionsClassifiedAsConfig`、SC-02 `testExcludedPatternsStayOutOfConfig`）：真实页面黑盒，内存 Git 关联提交 + 真实「代码检视」生成管线，断言读 dev-changes-json 载荷与落盘报告。
  - `scripts/tests/ui/build/release-diff-config-scope-bug-20261217-024.test.mjs`（SC-03 `testReleaseDiffSharedConfigExtensions`、SC-04 `testNoStackStillClassifiesSharedConfig`、SC-05 `testExcludedPathsOverrideManualDeclare`）：lite 链驱动生产前后端，直接请求 `/api/build/release-diff` 观察分组、extra 候选与 stack 提示。
- 执行命令（本单关联范围）：
  - `node --test scripts/tests/ui/requirements/code-changes-config-scope-bug-20261217-024.test.mjs`
  - `node --test scripts/tests/ui/build/release-diff-config-scope-bug-20261217-024.test.mjs`
  - 受影响既有用例修订后随本单验证：`node --test --test-name-pattern "SC-09|SC-17" scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs`
  - `npm run lint`（2026-12-18 实测：0 错误 0 警告）
- 当前红绿结果（2026-12-18 交回分析修订后实测）：开发实施完成后 5 个登记用例中 4 个转绿；SC-03 原排序断言与任何可达行为不符被开发交回分析（见下方影响说明），修订为实际可达排序后实测 `node --test scripts/tests/ui/build/release-diff-config-scope-bug-20261217-024.test.mjs` 3 用例全绿；两条修订的既有用例（REQ-20261216-018 SC-09 / SC-17）随实现同步转绿。`npm run lint` 实测 0 错误 0 警告。

### 用例影响（含既有用例反查）

按被改入口反查全部调用方：代码检视分类入口为 `case-dev-changes.mjs` 的分组分支（聚合与逐笔两处），清单对比入口为 `release-inspect.mjs` 的 `f_stackRules` / `f_classifyPath`。反查方式：检索 `scripts/tests/` 中引用两模块公共面（检视报告管线、`release-diff` 接口）与旧提示文案的全部用例。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-09 未识别技术栈时如实提示并只列手动添加（REQ-20261216-018） | `scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs` `testUnknownStackShowsHint` | EXPECT-05 提示文案口径 | 断言的 hint 文案由「未识别到项目配置文件，三类只列出你手动添加的文件。」改为新文案；夹具只改 README，无配置文件，其余断言不变 | 修改（文案断言随 EXPECT-05 同步） | 见上文第三条命令 |
| SC-17 未识别技术栈时页签顶部提示（REQ-20261216-018） | `scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs` `testUnknownStackHintShown` | EXPECT-05 提示文案口径 | 页面断言的提示文字同上修订；候选面板断言不变 | 修改（同上） | 见上文第三条命令 |
| SC-01 ～ SC-08、SC-10 ～ SC-16 等（REQ-20261216-018 清单对比规则 / 添加文件） | 同目录两个用例文件其余用例 | 无变化（既有精确规则在前、Markdown 分组不变） | 夹具只涉 package.json / Package.swift / README 等既有精确名单与 docs 路径，不含本单新增扩展名与排除模式 | 核查不受影响，保留 | 随开发全量回归 |
| SC-01 起（REQ-20261213-005 配置分类） | `scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs` | 无变化（`.json/.yaml/.yml/.toml` 既有分支保留） | 夹具路径全部命中保留分支 | 核查不受影响，保留 | 随开发全量回归 |
| REQ-20261215-020 / REQ-20261216-019 等检视分类相关用例 | `scripts/tests/ui/requirements/` 各文件 | 无变化 | 夹具不含新扩展名、排除模式与 hint 文案 | 核查不受影响，保留 | 随开发全量回归 |

## 具体用例

### EXPECT-01 代码检视按共享扩展名清单补充配置分类

#### 正常流程

##### SC-01 共享清单新扩展名归配置变更且 Markdown 分组不变

- 对应预期行为：EXPECT-01（附分组不变项）。
- 输入：内存仓库种子 package.json 与根 GUIDE.md；一笔含单号提交新增 `config/settings.ini`、`conf/db.cfg`、`conf/app.conf`、`resources/Info.plist`、`config/app.properties`、`.editorconfig` 并修改 GUIDE.md。
- 操作：页面点基本信息「代码检视」生成报告。
- 预期：六条路径进汇总配置清单（settings.ini 状态 A 且带行级差异）、逐笔 timeline[].config 与落盘「配置变更」小节；摘要行「新增 6 · 修改 0 · 删除 0」；GUIDE.md 仍在产品文档分组、不混入配置清单。
- 独立观测：dev-changes-json 围栏载荷 + 落盘 dev-changes.md + git i_isCommitted 输入事实核验。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/code-changes-config-scope-bug-20261217-024.test.mjs",
  "method": "testSharedConfigExtensionsClassifiedAsConfig"
}
```

### EXPECT-02 代码检视中排除规则强制生效

#### 正常流程

##### SC-02 排除模式文件不归配置变更

- 对应预期行为：EXPECT-02。
- 输入：一笔含单号提交新增 `deploy.env`、`certs/server.pem`、`keys/id_rsa.key`、`secret-credentials.json`（扩展名命中 .json 但文件名含 credential）。
- 操作：生成检视报告读载荷与落盘报告。
- 预期：汇总与逐笔配置清单及落盘「配置变更」小节都不含四条排除路径（secret-credentials.json 现被既有 .json 分支归配置，排除生效后退出；其它代码变更不出现在报告，属现状口径）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/code-changes-config-scope-bug-20261217-024.test.mjs",
  "method": "testExcludedPatternsStayOutOfConfig"
}
```

### EXPECT-03 清单对比按共享扩展名清单补充配置分组

#### 正常流程

##### SC-03 清单对比共享扩展名归配置分组且 Markdown 分组不变

- 对应预期行为：EXPECT-03（附分组不变项）。
- 输入：JS 项目基线；dev 相对 main 新增六个共享扩展名配置文件并修改 README.md；不预先手动声明。
- 操作：创建版本计划后请求 `/api/build/release-diff`。
- 预期：六条路径按实现排序（path.localeCompare，conf/* 恒在 config/* 之前）出现在配置变更分组（A 状态）、不在 extra 候选；README.md 仍在 docs 分组。
- 修订留档（2026-12-18，第 1 次交回分析）：原断言把 `config/*` 排在 `conf/*` 之前，依据是「`'i' < '/'`」的错误推断——实际默认排序、localeCompare（en/zh）、Intl.Collator、分段排序实测均为 `'/'`(0x2F) < `'i'`(0x69)，`conf/*` 在前；实现（release-inspect.mjs 分组落账处）按 `path.localeCompare` 排序，任何可达行为都不会产生 config/* 在前的结果。断言属用例错误、非实现缺陷，已把期望数组修订为实际可达顺序（.editorconfig → conf/app.conf → conf/db.cfg → config/app.properties → config/settings.ini → resources/Info.plist），不动实现语义。修订后本用例实测通过。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-config-scope-bug-20261217-024.test.mjs",
  "method": "testReleaseDiffSharedConfigExtensions"
}
```

### EXPECT-04 清单对比中排除规则强制生效且优先于手动声明

#### 异常流程（手动声明不得绕过排除）

##### SC-05 排除文件优先于手动声明不列入对比

- 对应预期行为：EXPECT-04。
- 输入：JS 项目基线；dev 相对 main 新增 `deploy.env`、`certs/server.pem`、`secret-credentials.json`。
- 操作：先请求清单对比；再把三条路径手动声明为「配置变更」；重新请求。
- 预期：声明前三条路径不进任何分组、也不在 extra；声明为配置后仍不出现在配置分组或 extra——排除优先于手动声明，完全不列入对比。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-config-scope-bug-20261217-024.test.mjs",
  "method": "testExcludedPathsOverrideManualDeclare"
}
```

### EXPECT-05 清单对比无可识别技术栈时自动识别仍生效，提示口径同步调整

#### 正常流程

##### SC-04 无清单文件项目自动识别共享扩展名配置

- 对应预期行为：EXPECT-05。
- 输入：项目只有 README.md、无任何清单文件；dev 相对 main 新增 `config/settings.ini`。
- 操作：创建版本计划后请求 `/api/build/release-diff`。
- 预期：settings.ini 自动进配置变更分组、不在 extra；stack 提示为新文案「未识别到项目清单文件；配置文件按共享扩展名清单自动归类，其余文件只列出你手动添加的。」

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-config-scope-bug-20261217-024.test.mjs",
  "method": "testNoStackStillClassifiesSharedConfig"
}
```

## 未覆盖范围

- 守卫一侧（state-guard / worktree）的配置与排除判定由 BUG-20261217-023 实现并验证，本单只要求清单来源一致，不重复登记守卫用例。
- 清单对比页面（浏览器）对提示新文案的展示未单独登记页面用例：文案断言已在 REQ-20261216-018 SC-17 页面用例随本单修订覆盖（该用例随本单关联范围执行）。
- SwiftPM 项目与子目录清单（带包目录前缀）下的共享扩展名归类未单独登记：共享清单按相对路径扩展名判定，与清单文件无关，JS 项目用例已覆盖同一判定路径；多栈并存行为随开发全量回归。
