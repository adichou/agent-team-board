# 测试用例 — BUG-20261208-002

## 用例统计

共 2 个可执行用例，全部是本单新行为的红灯用例（真实行为用例，功能未实现，当前全部以业务断言失败跑红；无占位用例、无护栏用例登记）。

| 预期行为 | 用例 | 数量 | 文件 / 方法 | 当前结果 |
| --- | --- | --- | --- | --- |
| EXPECT-01 中文说明删除「不构建产品源码、不构建官网仓库」且其余保留 | SC-01 | 1 | `scripts/tests/ui/build/release-desc-bug-20261208-002.test.mjs` / `testReleaseDescriptionDropsNoBuildPhrase` | 红灯（说明仍含「不构建产品源码」） |
| EXPECT-02 英文说明同步更新且两语言一致 | SC-02 | 1 | 同上 / `testEnglishDescriptionSyncedWithRemoval` | 红灯（英文界面整段残留中文） |

**用例影响**：纯新增，无既有用例受影响。已核查依据：全测试目录 grep「不构建产品源码 / 不构建官网仓库 / 尚未发布。点击「发布」/ product sources are not built」均无命中；发布流程相关既有用例（`publish-version-req-20261201-004`、`publish-push-req-20261201-010`、`publish-npm-req-20261127-003`、`publish-failure-names-bug-20261203-010`、`main-full-test-req-20261201-009`）断言的是发布行为与结果面板，不引用这段空闲态说明原文；i18n 守护用例（`ui/i18n/i18n-wiring`、`ui/site/site-i18n`）验证接线与通用切换，不含本段文案断言。发布行为零变化，无需护栏用例。

**入口与装配（`scripts/tests/ui/build/` 分区）**：启动命令为 `uiTest.startup` 约定的 `atb serve`（package.json bin 声明入口），浏览器经 helper 导航到业务首页 `http://127.0.0.1:{端口}/?project=…`。helper 链：`i_openBuild`（`scripts/tests/lib/lite-build-util.mjs`）→ `i_openBoard`（`scripts/tests/lib/lite-board.mjs`，litenvi-node lite 四门面内存世界 + 共享真实浏览器 + spawn `atb serve`）；发布夹具另用 `scripts/tests/lib/publish-remote.mjs`（`i_createPublishRemote` / `i_installPublishRemote`，git 命令边界上的极简远端，仅作环境夹具，用例不点「发布」）。UI 首跳页面：需求页 `/#project=…` → 顶栏「发布」进入发布模块 → 版本卡片 → 「发布」步骤页签。

**实际运行命令与结果（2026-12-08，分析阶段实测）**

```bash
node --test scripts/tests/ui/build/release-desc-bug-20261208-002.test.mjs
npx eslint scripts/tests/ui/build/release-desc-bug-20261208-002.test.mjs --max-warnings 0
```

- 测试：2 例全部红灯，失败点均为业务断言——SC-01「发布说明不应再出现『不构建产品源码』」（当前页面文本实值里仍含该短语）、SC-02「英文发布说明不应残留中文原句」（切换英文后该段整段保持中文，词典精确匹配从未命中）——不是装配错误、超时或加载失败。这正是预期红灯：删除短语的文案与词典同步尚未实现。
- lint：0 错误 0 警告。

**未覆盖范围**（如实说明）：「当前版本未合并」提示、发布执行中 / 成功 / 失败 / npm 待核对等状态的面板文字，本单明确不改，未写用例；发布动作清单步骤文本里的「不构建官网仓库」字样为待确认线索（README 问题现象节），若人工决定一并删除，需另补对应用例。

## 具体用例

### EXPECT-01 中文说明删除「不构建产品源码、不构建官网仓库」且其余保留

#### 正常流程

##### SC-01 中文发布说明删除不构建字样且其余保留

- 对应预期行为：EXPECT-01。
- 前置数据：已合并未发布版本计划（v1.2.3，九份发布文档已审核登记）+ 九份文档落盘并提交进 main、dev 指向同一提交、当前在 dev（内存 Git / 内存卷，经 lite 门面装配）。
- 真实入口操作：顶栏「发布」进入发布模块 → 点选版本 → 点「发布」步骤页签 → 等待说明段渲染出「前一步成功才做下一步」（就绪信号）→ 读取说明段文本。
- 预期：说明段不含「不构建产品源码」「不构建官网仓库」；「先按检查规则检查」「依次执行 main 全量测试」「推送 main 与 dev 到 origin」「前一步成功才做下一步」「发布时间取置为已发布那一步的时点」各片段保留。
- 观测位置：发布页签说明段 DOM 文本（`[data-rel-ver] p.muted.small`），纯页面可观察事实。
- 当前结果：红灯（仍含「不构建产品源码」）。

```code-ref-js
{"path":"scripts/tests/ui/build/release-desc-bug-20261208-002.test.mjs","method":"testReleaseDescriptionDropsNoBuildPhrase"}
```

### EXPECT-02 英文说明同步更新且两语言一致

#### 正常流程

##### SC-02 英文发布说明同步删除不构建句且其余保留

- 对应预期行为：EXPECT-02。
- 前置数据：同 SC-01。
- 真实入口操作：同 SC-01 打开发布页签后，点顶栏语言按钮切换到英文（`html lang=en` 为切换完成信号）→ 等说明段文本稳定（连续多帧一致，吸收轮询重绘与翻译层异步间隙）→ 读取说明段文本。
- 预期：说明段以英文显示、不残留中文原句（当前缺陷：整段中文）；不含 "product sources are not built" / "the website is not built"；"checks run first"、"the actions run in order"、"Each step starts only after the previous one succeeds"、"The release time is taken when the plan is marked" 等英文片段保留。
- 观测位置：同一段说明段 DOM 文本（英文态）。
- 当前结果：红灯（英文界面整段残留中文原句）。

```code-ref-js
{"path":"scripts/tests/ui/build/release-desc-bug-20261208-002.test.mjs","method":"testEnglishDescriptionSyncedWithRemoval"}
```
