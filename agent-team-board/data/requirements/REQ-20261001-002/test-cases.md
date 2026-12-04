# 测试用例 — REQ-20261001-002 发送更新说明到 ASC 前，需要判断更新说明是否 markdown 格式，如果是，则转换为普通文本格式再发送。

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

- **总数**：新增 6 例（SC-WN-01 ~ SC-WN-06）＋ 既有用例 4 处断言修订（见影响表）；全部为真实行为黑盒用例（浏览器页面驱动生产前后端 + 模拟 ASC 服务观测），无占位断言。
- **新增文件与分区**：`scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs`，ui 分区——清单入口 `package.json` bin `atb`（scripts/atb.mjs），UI 启动 `uiTest.startup: scripts/atb.mjs serve`，首页 `http://127.0.0.1:{port}/`（端口动态）。helper 链：`scripts/tests/lib/lite-build-util.mjs` `i_openBuild` → `scripts/tests/lib/lite-board.mjs` `i_openBoard`（spawn `node scripts/atb.mjs serve` + liteBrowser 导航业务首页）；ASC 环境边界：`scripts/tests/lib/mock-apple-connect-store.mjs` `i_createMockAppleConnectStore`（lite-server 虚拟主机 `api.appstoreconnect.apple.com:443`，经 lite-http 接管生产 ASC 请求）。
- **各规格维度用例数**：SPEC-01 发送前判定与转换 → SC-WN-02 / SC-WN-03（2 例）；SPEC-02 判定与转换规则表 → SC-WN-01（1 例，关联 SPEC-01 写入通路）；SPEC-03 长度上限沿用 → SC-WN-04（1 例）；SPEC-04 缺省与失败语义不变 → SC-WN-06 / SC-WN-05（2 例）。
- **本轮实际执行结果**（命令与退出状态如实记录）：
  - `npx eslint scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs scripts/tests/ui/build/build-beta-boundary.test.mjs --max-warnings 0` → 通过（零诊断）。
  - `node --test scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs` → 6 例：**2 绿**（SC-WN-02、SC-WN-05——现状行为已符合，作回归守护）**4 红**（SC-WN-01、SC-WN-03、SC-WN-04、SC-WN-06——转换未实现，ASC 实收仍为 Markdown 源码的真实行为红灯，作为开发输入）。
  - `node --test scripts/tests/ui/build/build-beta-boundary.test.mjs` → 25 例：20 绿 5 红；5 红（#10 创建、#11 更新、#12 恢复、#14 拒绝、#15 暂不可见）全部为本单修订的内容断言（转换未实现），耗尽分支（#13）无成功写入、不涉内容断言，保持绿。
  - 覆盖率：未测量（未运行 test:coverage，不宣称数字）。
  - 复入分析复验（2026-12-01，条目驳回后重新接受）：上述两命令重跑，lint 仍零诊断、本单 6 例仍 2 绿 4 红、boundary 25 例红绿分布不变——代码与登记时点一致，用例登记与红灯结论照旧有效，无需新增修订。
  - 登记口径（复入轮补登记）：4 条红灯用例（SC-WN-01 / 03 / 04 / 06）以 code-ref-js 登记为开发输入；SC-WN-02、SC-WN-05 为护栏用例（现状行为已符合、绿灯），按「护栏用例不登记」口径不作引用登记，仅保留文字用例说明。
- **用例影响（既有用例修订）**——SPEC-02「列表标记去除」口径使既有 whatsNew 内容断言的预期值变化，输入种子不变：

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| 内测完成后创建/更新 ASC 测试说明（existing 矩阵两态） | `scripts/tests/ui/build/build-beta-boundary.test.mjs` `test_build_beta_boundary__内测完成后$_existing_更新_创建_ASC_测试说明` | SPEC-02 规则 2：无序列表标记去除 | 输入种子仍为 `- 新增内测功能`；预期 ASC whatsNew 由 `- 新增内测功能` 改为 `新增内测功能` | 修改断言并注释留痕（REQ-20261001-002）：ASC 实收须为转换后纯文本 | `node --test scripts/tests/ui/build/build-beta-boundary.test.mjs` |
| ASC 测试说明写入恢复时的自动重试（恢复分支） | 同文件 `test_build_beta_boundary__ASC_测试说明写入$_mode_时的自动重试`（mode=恢复） | 同上 | 种子 `- 测试说明`；预期改为 `测试说明` | 修改断言并注释留痕 | 同上 |
| ASC 测试说明写入拒绝时的自动重试（人工重试分支） | 同一测试函数（mode=拒绝，重试成功断言） | 同上 | 种子 `- 测试说明`；预期改为 `测试说明` | 修改断言并注释留痕 | 同上 |
| ASC 构建暂不可见后自动补写测试说明 | 同文件 `test_ASC_构建暂不可见后自动补写测试说明` | 同上 | 种子 `- 等待索引`；预期改为 `等待索引` | 修改断言并注释留痕 | 同上 |

- **未覆盖范围**（如实说明）：setext 标题（`===` 下划线式）、表格、脚注等规则表未列构造按规格原样保留，未单列用例；`strip-markdown` 开源库的实际引入与输出核验留开发阶段（见 design.md 开源选型）；App Store 版本描述 releaseNotes 当前代码无写入通路，不属本单。

## 具体用例

### SPEC-01 发送前判定与转换

#### 正常流程

##### SC-WN-02 纯文本小节原样发送逐字节一致

- 对应规格：SPEC-01（未命中任何构造 → 原样发送，逐字节不变）＋ SPEC-02 下划线口径（蛇形命名不误伤）。
- 前置数据：已上传构建（beta failed + uploadId）、ASC 凭据、`/mock/project/CHANGELOG.md` 为纯文本小节（三行中文，含 `SC_CASE_01` 标识符）。
- 入口操作：发布页 → 选中版本 → docs → beta 页签 → 点「重试推送」→ 构建转 VALID 触发自动同步。
- 预期：`infoSync.state` 落 synced；ASC whatsNew 与小节正文逐字节一致（下划线原样保留）。
- 独立观测：模拟 ASC 本地化资源内容（`asc.localizations()[0].attributes.whatsNew`）＋ 版本记录文件（`version.json` 的 `beta.infoSync`）。
- 实际文件/方法：`scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs` `test_SC_WN_02_纯文本小节原样发送逐字节一致`。
- 本轮结果：绿（现状透传即符合）。

##### SC-WN-03 既有本地化 PATCH 通路收到转换后文本

- 对应规格：SPEC-01（既有 zh-Hans 本地化 PATCH 通路发送转换后文本）＋ SPEC-02 规则表。
- 前置数据：同上，另在模拟 ASC 预置 build-1 的 zh-Hans 本地化（旧内容）。
- 入口操作：同 SC-WN-02（重试推送触发自动同步）。
- 预期：恰好一次写入、方法 PATCH、路径 `/v1/betaBuildLocalizations/loc-1`；whatsNew 为转换后纯文本（`f_MD_EXPECTED`）。
- 独立观测：模拟 ASC 调用账本（方法/路径/次数）＋ 本地化资源终值。
- 实际文件/方法：同文件 `test_SC_WN_03_既有本地化_PATCH_通路收到转换后文本`。
- 本轮结果：红（转换未实现，实收 Markdown 源码）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs","method":"test_SC_WN_03_既有本地化_PATCH_通路收到转换后文本"}
```

### SPEC-02 Markdown 判定与转换规则表

#### 正常流程

##### SC-WN-08 规则表变体构造按同一规则转换

- 对应规格：SPEC-02 规则表的标记变体——围栏 `~~~`、无序列表 `+` / `*`、多位有序列表 `10.`、无空格引用 `>`、强调变体 `~~x~~` / `*x*` / `__x__`、分割线 `***` / `___`（SC-WN-01 只覆盖主形态）。
- 前置数据：CHANGELOG 1.2.3 小节含上述变体构造；无既有本地化。
- 入口操作：同 SC-WN-02（重试推送触发自动同步）。
- 预期：synced；ASC whatsNew 为变体逐一转换后的纯文本；围栏行与分割线行删除、无空行堆积。
- 独立观测：模拟 ASC 本地化终值逐字节对照。
- 实际文件/方法：`scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs` `test_SC_WN_08_规则表变体构造按同一规则转换`。
- 本轮结果：绿。

```code-ref-js
{"path":"scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs","method":"test_SC_WN_08_规则表变体构造按同一规则转换"}
```

##### SC-WN-09 转换段内蛇形标识符下划线不误伤

- 对应规格：SPEC-02 下划线词边界口径——整段命中转换后，`SC_CASE_01` 类词内下划线保留、真实 `_x_` 强调去除（SC-WN-02 只覆盖纯文本透传场景的词内下划线）。
- 前置数据：CHANGELOG 1.2.3 小节为含 `SC_CASE_01` 与 `_重点_` 的无序列表行（命中列表构造触发整段转换）。
- 入口操作：同 SC-WN-02。
- 预期：ASC whatsNew 为 `修复 SC_CASE_01 场景并强调 重点 提示`（标识符下划线原样保留）。
- 独立观测：模拟 ASC 本地化终值。
- 实际文件/方法：同文件 `test_SC_WN_09_转换段内蛇形标识符下划线不误伤`。
- 本轮结果：绿。

```code-ref-js
{"path":"scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs","method":"test_SC_WN_09_转换段内蛇形标识符下划线不误伤"}
```

##### SC-WN-10 纯文本连续空行逐字节透传不被压缩

- 对应规格：SPEC-02 补充口径——「连续空行压缩为一个」只作用于转换后文本，纯文本透传不受影响（SC-WN-02 的纯文本正文无空行，该分支未走到）。
- 前置数据：纯文本小节正文含连续两个空行（`段落一结束。\n\n\n段落二开始。`）。
- 入口操作：同 SC-WN-02。
- 预期：ASC whatsNew 与小节正文逐字节一致，空行数量不变、不被压缩。
- 独立观测：模拟 ASC 本地化终值逐字节对照。
- 实际文件/方法：同文件 `test_SC_WN_10_纯文本连续空行逐字节透传不被压缩`。
- 本轮结果：绿。

```code-ref-js
{"path":"scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs","method":"test_SC_WN_10_纯文本连续空行逐字节透传不被压缩"}
```

##### SC-WN-01 Markdown 小节转换为纯文本写入 ASC

- 对应规格：SPEC-02 全部十类构造（标题 / 无序与有序列表 / 引用 / 围栏代码块 / 水平分割线 / 加粗 / 行内代码 / 链接 / 图片）＋ 空行压缩口径 ＋ SPEC-01（POST 新建通路、源文件无副作用）。
- 前置数据：CHANGELOG 1.2.3 小节含十类构造代表样例（`### 新增功能`、`- **看板**：…`、`` - 修复 `列表闪烁` 问题 ``、`[发布说明](https://example.com/docs)`、`> 升级后自动迁移数据。`、`### 其他`、`1. 首次启动引导更新`、`![架构图](…)`、`---` 分割线、``` 围栏代码块 ```）；无既有本地化。
- 入口操作：同 SC-WN-02。
- 预期：synced；恰好一次 POST（zh-Hans）；whatsNew 逐字节等于转换预期（`新增功能`、`看板：新增筛选`、`修复 列表闪烁 问题`、`详情见 发布说明 (https://example.com/docs)`、`升级后自动迁移数据。`、`其他`、`首次启动引导更新`、`架构图`、围栏内命令行保留且围栏行与分割线删除后不残留空行堆积）；CHANGELOG 源文件内容不变。
- 独立观测：模拟 ASC 调用账本＋本地化终值＋`f.environment.fs.readTextFile('/mock/project/CHANGELOG.md')` 前后对照。
- 实际文件/方法：同文件 `test_SC_WN_01_Markdown_小节转换为纯文本写入_ASC`。
- 本轮结果：红（转换未实现，实收 Markdown 源码）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs","method":"test_SC_WN_01_Markdown_小节转换为纯文本写入_ASC"}
```

### SPEC-03 长度上限沿用

#### 正常流程（边界）

##### SC-WN-11 转换后恰 4000 字符不截断无省略号

- 对应规格：SPEC-03 截断下边界——转换后文本恰为 4000 字符时不截断、不追加省略号（SC-WN-04 只覆盖超限侧，「恰好等于上限」分支未走到）。
- 前置数据：CHANGELOG 小节为 `**稳定性**修复：` + 3994 个 A（转换后恰 4000 字符）。
- 入口操作：同 SC-WN-02。
- 预期：ASC whatsNew 长度恰 4000、以 A 结尾、不含省略号、无 `**` 残留。
- 独立观测：模拟 ASC 本地化终值的长度与内容。
- 实际文件/方法：同文件 `test_SC_WN_11_转换后恰_4000_字符不截断无省略号`。
- 本轮结果：绿。

```code-ref-js
{"path":"scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs","method":"test_SC_WN_11_转换后恰_4000_字符不截断无省略号"}
```

##### SC-WN-04 转换后超长文本按 4000 上限截断

- 对应规格：SPEC-03（截断在转换之后、口径 3999 字符 + `…`）。
- 前置数据：CHANGELOG 小节为 `**稳定性**修复：` + 4500 个 A（原始 4510、转换后 4506，均超限）。
- 入口操作：同 SC-WN-02。
- 预期：ASC whatsNew 长度恰 4000、以 `…` 结尾、以 `稳定性修复：` 开头、不含 `**`。
- 独立观测：模拟 ASC 本地化终值的长度与内容。
- 实际文件/方法：同文件 `test_SC_WN_04_转换后超长文本按_4000_上限截断`。
- 本轮结果：红（现状按原始 Markdown 截断，开头残留 `**` 且截断位置不同）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs","method":"test_SC_WN_04_转换后超长文本按_4000_上限截断"}
```

### SPEC-04 既有缺省与失败语义不因转换改变

#### 正常流程（重试恢复）

##### SC-WN-07 CHANGELOG 文件缺失落 missing 零写入

- 对应规格：SPEC-04——`CHANGELOG.md` 文件整体缺失同样落 missing、不写空文本、ASC 零写入、不引入旁路（SC-WN-05 只覆盖「有文件无小节」分支，缺文件分支未走到）。
- 前置数据：已上传构建 + ASC 凭据，项目根不写 CHANGELOG.md（专用夹具，既有夹具总会写入该文件）。
- 入口操作：同 SC-WN-02。
- 预期：`infoSync.state` 落 missing、错误提示含「未找到项目根 CHANGELOG.md」；模拟 ASC 零 POST/PATCH、本地化清单为空。
- 独立观测：版本记录 `beta.infoSync`＋模拟 ASC 调用账本与资源清单。
- 实际文件/方法：同文件 `test_SC_WN_07_CHANGELOG_文件缺失落_missing_零写入`。
- 本轮结果：绿。

```code-ref-js
{"path":"scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs","method":"test_SC_WN_07_CHANGELOG_文件缺失落_missing_零写入"}
```

##### SC-WN-06 手动重试同步发送转换后文本

- 对应规格：SPEC-04（手动重试与自动同步同链路、同转换口径）。
- 前置数据：beta testing + `infoSync.failed`（403 拟真错误，界面重试入口可见）；CHANGELOG 为 SC-WN-01 同款 Markdown 小节。
- 入口操作：beta 页签 → 点「重试同步」（`[data-beta-wn-retry]`）。
- 预期：`infoSync.state` 落 synced；`POST /api/build/version/beta/info` 恰一次；ASC whatsNew 为转换后纯文本。
- 独立观测：页面请求账本（`f.requests`）＋ 模拟 ASC 本地化终值＋版本记录。
- 实际文件/方法：同文件 `test_SC_WN_06_手动重试同步发送转换后文本`。
- 本轮结果：红（转换未实现）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-beta-req-20261001-002.test.mjs","method":"test_SC_WN_06_手动重试同步发送转换后文本"}
```

#### 异常流程（缺省）

##### SC-WN-05 无对应小节 missing 语义不变零写入

- 对应规格：SPEC-04（missing 不写空文本、ASC 零写入、不引入旁路）。
- 前置数据：CHANGELOG 只含 1.0.0 小节（当前版本 1.2.3 无小节）。
- 入口操作：同 SC-WN-02。
- 预期：`infoSync.state` 落 missing，错误提示含「未找到 CHANGELOG 对应版本小节」；模拟 ASC 零 POST/PATCH、本地化清单为空。
- 独立观测：版本记录 `beta.infoSync`＋模拟 ASC 调用账本与资源清单。
- 实际文件/方法：同文件 `test_SC_WN_05_无对应小节_missing_语义不变零写入`。
- 本轮结果：绿（现状缺省语义即符合，守护转换不引入旁路）。
