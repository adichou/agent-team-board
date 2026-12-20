# 设计 — BUG-20261218-021 已发布版本在「清单对比」里显示无变更，看不到当时随版本发布的差异

> 2026-12-19 分析阶段定稿（含挂起问题人工作答的裁决），人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261215-004（引入「清单对比」发布检视，SPEC-17 / SPEC-18）。准确说是该需求留下一处缺口：只定义了发布前的比较口径，没有定义版本发布后怎么看。编号经 `atb list` 核验存在，`scripts/lib/release-inspect.mjs` 文件头注释标明归属。
- 修复阶段请复核这个归因是否合适；如果按「功能缺口」应改登记为需求，以人工判断为准。

## 根因分析（登记时排查，分析阶段核实）

`i_releaseDiffOfVersion` 不区分版本是否已发布，一律调用：

```js
f_releaseDiff(root, { mainRef: refs/heads/<targetBranch>, devRef: 'refs/heads/dev', ... })
```

比较的是两个分支当前指向的提交树。一键发布的合并步骤把 dev 快进合并到 main，发布成功后两边指向同一提交，`git diff main dev` 为空，三组自然都是 0。

发布运行留了可用的固定锚点（实现位置均已核实）：

- **发布前 main 提交**：`scripts/lib/build-publish.mjs` 创建运行时经 `f_inputs` 冻结 `run.frozen = { mainBranch, mainSha, devSha, version, items }`，`mainSha` 就是创建运行那一刻的 main 提交（发布前 main）；账本落盘在 `<dataDir>/runtime/builds/publish-runs/<BPUB-uuid>/run.json`（`scripts/lib/build-publish-store.mjs`）。
- **版本标签**：发布第⑩步 `f_tagStep` 给发布后的 main 打 `v<版本号>` 标签。
- **版本 → 运行的关联**：版本计划记录 `v.release.confirmedAt` 与 `v.release.confirmedRunId`（`scripts/lib/build-store.mjs`）；已发布判定用现成的 `i_isReleased(v, dataDir)`（含失败 / 取消运行兜底）。
- atb-eslint-plugin 1.3.0 的例子里，`frozen.mainSha` 是 `fd466e7`（即 1.2.0 发布后的 main），版本标签 `v1.3.0` 指向 `13c2c03`，两者之间就是该版本的全部差异。

## 方案（分析阶段定稿）

### 锚点解析：新增一个内部解析函数，三个消费口同源

在 `release-inspect.mjs` 新增内部解析（命名示意 `i_releaseAnchorsOf(dataDir, root, id)`），按序返回比较基准与目标：

1. **未发布**（`i_isReleased` 为假）→ `{ mode: 'live', 基准: refs/heads/<targetBranch>, 目标: refs/heads/dev, 提示: [] }`——现状口径，一个字不改。
2. **已发布 · 精确锚点**：经 `v.release.confirmedRunId` 读发布运行账本（路径与 BPUB 编号校验沿用 `build-store.f_publishRunOf` 同一口径），取 `run.frozen.mainSha`；`git rev-parse --verify --quiet` 校验该提交与标签 `v<版本号>` 都在本地可达 → 基准 = `frozen.mainSha`，目标 = 标签 `v<版本号>`，无附加提示。快进与真合并两种形态下口径一致（基准已含 main 独有提交）。
3. **已发布 · 近似锚点**（人工作答 q1，2026-12-18 确认）：缺发布前 main 锚点（账本缺失、`confirmedRunId` 缺失、账本未记录 `frozen.mainSha` 或提交不可达），但标签 `v<版本号>` 本地可达，且本地存在版本号小于它的最大 `vX.Y.Z` 标签 → 基准 = 上一版本标签，目标 = 版本标签；提示 = 「缺发布前 main 锚点，以上一版本标签为基线的近似对比，可能含 main 独有提交」。上一版本标签从本地 git 标签里取（`git tag --list 'v*'` 过滤 `vX.Y.Z` 形态、按逐段数字比较取最大且小于当前版本者，再 `rev-parse` 校验可达）——近似路径往往正是看板记录缺失时触发，标签是发布第⑩步留在 git 里的独立事实，不依赖旧版本计划记录。
4. **已发布 · 无法还原**：以上都取不到（标签 `v<版本号>` 本地不可达；或缺发布前 main 锚点且无上一版本标签——首个版本）→ 不做对比，提示 = 按缺什么给出「无法还原发布对比：本地没有该版本的版本标签 v<版本号>。」或「无法还原发布对比：缺发布前 main 锚点，本地也没有上一版本的版本标签（首个版本无法近似）。」三组为空但提示是响应的必要组成，不得静默。

`f_releaseDiff` 本身只做「两树比较 + 分类」，不用改：解析出的基准 / 目标仍从它的 `mainRef` / `devRef` 参数传入；live 模式下引用缺失按三组空返回的既有兜底保留。

### 三个消费口接线

- **清单对比**（`i_releaseDiffOfVersion`）：改用解析结果调 `f_releaseDiff`；近似 / 无法还原提示放进响应 `stack.notices`（前端已有可见渲染通道，`role="status"` / `role="note"`，不是仅 title）；`out.manual` 不变。
- **单文件差异**（`server.mjs` 的 `GET /api/build/release-diff?path=` 路由）：现在写死 `refs/heads/<targetBranch>` + dev，改为同一解析——已发布版本的文件差异按锚点基准 / 目标取；无法还原时返回空串（无可比内容，页面由提示行说明）。
- **分析提示词**（`i_releaseDiffPrompt`）：同一解析；「对比基准」一行按模式写明——精确写「发布前 main 提交 <短哈希> .. 版本标签 v<版本号>」，近似写「上一版本标签 vX.Y.Z .. 本版本标签 v<版本号>（近似对比，可能含 main 独有提交）」，无法还原时抛 `i_AtbError`（HTTP 400，文案同无法还原提示），不生成「三类均无变更」的误导提示词。页面「复制分析提示词」按钮可用条件不变（三类非空才可用）。

### 界面调整（含 EN 词条同步）

- 页签说明行按解析结果渲染：未发布版本保持现文案「以 main 为基准……」；已发布版本按模式显示锚点说明（精确 / 近似 / 无法还原三态，如「已发布版本：以发布前 main 提交为基准、版本标签 v2.0.2 为目标……」）。建议响应 `stack` 携带锚点说明字段（如 `stack.anchorNote`，未发布为空）供说明行使用；近似与无法还原的警示标注继续走 `stack.hint` / `stack.notices` 现有通道。
- 文案改动同步 `scripts/web/i18n.js` 的 EN 静态词条并跑 i18n 相关测试（BUG-20260912-001）。
- 无法还原时三组文件列表可以保留空态，但「无法还原发布对比」提示必须可见，不得让「无变更」成为唯一呈现。

**开源选型（REQ-20260909-015）**：本单不引入新开源库（锚点解析用项目已有的 git 命令集与既有模块），不创建 licenses.md。

### 备选与被否

- 目标用 `run.frozen.devSha` 替代版本标签：非快进合并或发布后 dev 推进时 `devSha` 不等于发布内容，且验收口径以标签为准——不采用。
- 上一版本标签从版本计划记录推导：近似路径常因运行账本 / 记录缺失触发，git 标签是独立于看板记录的发布事实——不采用。
- 无法还原时回退实时比较：正是本 Bug 的错误表现（静默「无变更」）——禁止。

## 风险与边界

- 存量计划没有版本号（`v.version` 为空）：取不到标签名，按无法还原处理，不抛异常。
- `frozen.mainSha` 提交对象本地不可达（如换机浅克隆）：`rev-parse` 校验失败按「缺发布前 main 锚点」处理，走近似或无法还原。
- 标签被人为删除：与「本地拿不到版本标签」同口径处理。
- 未覆盖范围：①锚点提交对象不可达的实测红灯（沙箱内难以构造悬空对象，按校验失败处理，由实现自查）；②近似锚点下提示词的标注文案未单独断言（近似标注通道与精确路径提示词已覆盖同源解析与标注接线）。
