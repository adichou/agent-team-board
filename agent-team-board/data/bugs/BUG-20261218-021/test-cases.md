# 用例 — BUG-20261218-021 已发布版本清单对比按发布锚点还原

## 用例统计

- 总数：8 个登记用例（全部为本单新行为红灯用例），分布：EXPECT-01 → SC-01；EXPECT-02 → SC-02、SC-03；EXPECT-03 → SC-04、SC-05；EXPECT-04 → SC-06、SC-07、SC-08；EXPECT-05 豁免专用用例（护栏口径，见下）。夹具另含「发布后 dev 继续前进，清单不变」与「精确锚点无提示」两条断言，嵌入 SC-01 内不单独登记。
- 测试文件与方法：`scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs`（全部 8 例）——
  SC-01 `testReleasedVersionDiffRestoresShippedChanges`、SC-02 `testReleasedVersionFileDiffUsesSameAnchors`、SC-03 `testReleasedVersionPromptUsesSameAnchors`、SC-06 `testMissingTagShowsCannotRestoreNotice`、SC-07 `testFirstVersionWithoutAnchorsShowsCannotRestoreNotice` 为服务端契约（lite 链驱动生产前后端，直接请求 `/api/build/release-diff` 与 `/api/build/release-diff/prompt`）；SC-05 `testApproximateNoticeVisibleOnPage`、SC-08 `testCannotRestoreNoticeVisibleOnPage` 为真实页面契约（共享浏览器操作清单对比页签，断言页面可见标注）。
- 夹具说明：发布落点按生产口径模拟——发布变更提交到 dev 后切到 main 快进合并（对齐发布第⑦步 `f_mergeStep`）、打版本标签（第⑩步）、播种发布运行账本（`runtime/builds/publish-runs/<BPUB>/run.json`，`frozen.mainSha` 取发布前 main 真实提交）；已发布状态由版本记录 `release.confirmedAt` / `confirmedRunId` 经 `i_isReleased` 推导。
- 执行命令（本单关联范围）：
  - `node --test scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs`
  - 受影响既有用例复验：`node --test scripts/tests/ui/build/release-diff-prompt-ui-req-20261216-017.test.mjs scripts/tests/ui/build/build-published-lock-bug-20261216-020.test.mjs`
  - `npm run lint`
- 当前红绿结果（2026-12-19 分析轮实测）：8 个登记用例全红（红灯点均为有效断言——三组全空、文件差异空串、提示词空清单、页面无标注；无等待超时冒充红灯）；受影响既有用例修订后实测 8 用例全绿（017 四例、020 四例）；`npm run lint` 实测 0 错误 0 警告。实现后 8 个登记用例应全绿。

### 用例影响（含既有用例反查）

按被改入口反查全部消费方：清单对比数据层 `release-inspect.mjs` 的 `i_releaseDiffOfVersion` / `i_releaseDiffFileText`（server.mjs 路由）/ `i_releaseDiffPrompt` 三个入口，检索 `scripts/tests/` 中引用三个入口与「已发布 + 清单对比」组合的全部用例。命中「已发布版本 + 清单对比」的既有用例共两个，均修订夹具（补发布锚点），断言不动；其余用例核查不受影响。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-04 已发布版本按钮随只读锁禁用（REQ-20261216-017） | `scripts/tests/ui/build/release-diff-prompt-ui-req-20261216-017.test.mjs` `testDiffPromptLockedWhenPublished` | EXPECT-01 ～ 04 锚点口径 | 夹具原是「已发布 + dev 领先 main 的实时差异」——锚点口径下已发布版本无锚点时提示无法还原，原场景不再成立 | 修改夹具：补播种发布运行账本（冻结发布前 main 提交）+ 版本标签 v2.0.3 + `confirmedRunId`；断言不变（按钮禁用与悬停说明照旧）。开发轮（2026-12-19）补充：实现合入后页签说明文字按锚点显示，`f_openDiffTab` 的就绪等待由「以 main 为基准」文案改为同随就绪态渲染的「添加文件」按钮（`[data-diff-addopen]`，draft 与已发布通用）；四个用例的规格断言不变 | 见上文第二条命令 |
| SC-03 已发布版本的清单对比行可点开看差异（BUG-20261216-020） | `scripts/tests/ui/build/build-published-lock-bug-20261216-020.test.mjs` `testDiffRowClickableWhenPublished` | EXPECT-01 ～ 04 锚点口径 | 同上——原夹具依赖实时差异展示，锚点口径下需有可解析锚点 | 修改夹具：同上（账本 + 标签 v2.0.2 + `confirmedRunId`）；断言不变（行可点、右栏含发布侧内容） | 见上文第二条命令 |
| SC-01 ～ SC-03（REQ-20261216-017 提示词 / 剪贴板） | `release-diff-prompt-ui-req-20261216-017.test.mjs` 其余用例 | 无变化 | 版本为 draft（未发布），走 live 口径不受锚点解析影响 | 核查不受影响，保留 | 见上文第二条命令 |
| SC-01、SC-04（BUG-20261216-020 其余用例） | `build-published-lock-bug-20261216-020.test.mjs` 其余用例 | 无变化 | SC-04 注入清单对比接口 500 故障，不依赖解析口径；SC-01 / SC-02 不开清单对比页签 | 核查不受影响，保留 | 见上文第二条命令 |
| SC-01 起全部（REQ-20261215-004 清单对比、REQ-20261216-016 布局、REQ-20261216-018 规则与添加文件、BUG-20261216-018 补充、BUG-20261217-024 配置范围） | `scripts/tests/ui/build/release-diff-*.test.mjs` 其余文件 | 无变化（EXPECT-05 护栏） | 版本均为经接口创建的 draft，走 live 口径；夹具不含已发布状态 | 核查不受影响，保留（EXPECT-05 的守护用例） | 随开发全量回归 |
| 发布检视其余用例（变更记录引用等） | `scripts/tests/ui/build/` 其余 build 用例 | 无变化 | CHANGELOG 引用与发布页签用例不经过清单对比解析 | 核查不受影响，保留 | 随开发全量回归 |

## 具体用例

### EXPECT-01 已发布版本的清单对比按发布锚点还原发布时差异

命中精确锚点的已发布版本：三组清单按「发布前 main 提交 → 版本标签」的真实差异显示，与发布前看到的清单一致；发布之后 dev / main 再多的新提交不进入这份清单（发布后多久查看结果都稳定）。三组分类沿用现行识别规则（技术栈默认规则 + 手动补充）。

验收条件：发布运行账本冻结的发布前 main 提交与版本标签之间改过的 `package.json`、`README.md`、`CHANGELOG.md` 出现在对应分组，未归类文件照旧留在「添加文件」候选；发布后新增提交的文件不出现；响应不携带近似或无法还原提示。

#### 正常流程

##### SC-01 已发布版本清单对比按发布锚点还原差异且不随后续提交变化

- 对应预期行为：EXPECT-01（附「精确锚点无提示」「发布后稳定」两项）。
- 输入：发布运行账本冻结发布前 main 提交、版本标签 v2.0.2 在本地、main 已与 dev 快进重合（发布后状态），发布后 dev 又前进一笔（`scripts/lib/inner.mjs` 改第三版）。
- 操作：请求 `GET /api/build/release-diff?id=`，随后再次请求核对稳定。
- 预期：配置变更 = M package.json，产品文档变更 = M CHANGELOG.md、M README.md，公开接口变更为空；发布后新提交不出现；未归类文件（commands/release.md、内部实现、开发用测试）留在 extra 候选；`stack.notices` 为空。
- 独立观测：生产 HTTP 回包（groups / extra / stack），发布前 main 提交来自夹具真实 git（`rev-parse`），非预置结果。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs",
  "method": "testReleasedVersionDiffRestoresShippedChanges"
}
```

### EXPECT-02 清单对比、单文件差异、分析提示词三个消费口同一锚点解析

已发布版本的三个消费口用同一份锚点解析结果：①清单对比三组（GET `/api/build/release-diff?id=`）；②点开文件行的内容差异（GET `/api/build/release-diff?id=&path=`）——点开能看到该文件相对发布基准的具体改动，不是「无内容差异」；③「复制分析提示词」（POST `/api/build/release-diff/prompt`）——提示词的三类清单与页面一致（非空），对比基准一行写明实际锚点（发布前 main 提交与版本标签 `v<版本号>`）。

验收条件：同一已发布版本下，页面三组、文件差异详情、提示词清单三处内容一致，都以锚点为基准。

#### 正常流程

##### SC-02 已发布版本单文件差异按同一锚点返回内容

- 对应预期行为：EXPECT-02（消费口②）。
- 输入：同 SC-01 精确锚点夹具。
- 操作：以 `path=README.md` 与 `path=CHANGELOG.md` 请求单文件差异。
- 预期：README.md 差异文本含发布侧新内容「新版说明」，CHANGELOG.md 含新版本段「2.0.2」——不是空串。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs",
  "method": "testReleasedVersionFileDiffUsesSameAnchors"
}
```

##### SC-03 已发布版本分析提示词按同一锚点生成非空清单

- 对应预期行为：EXPECT-02（消费口③）。
- 输入：同 SC-01 精确锚点夹具。
- 操作：请求 `POST /api/build/release-diff/prompt`。
- 预期：提示词含 package.json 与 README.md（三类清单与页面一致），不含「（三类均无变更）」；对比基准写明「发布前 main」与版本标签 v2.0.2。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs",
  "method": "testReleasedVersionPromptUsesSameAnchors"
}
```

### EXPECT-03 缺发布前 main 锚点时按相邻版本标签近似对比并页面标注（人工已确认）

命中近似锚点的已发布版本：三组清单按「上一版本标签 → 本版本标签」的近似差异显示；接口响应携带近似标注文案（缺发布前 main 锚点，以上一版本标签为基线的近似对比，可能含 main 独有提交），页面把这条标注渲染成可见提示。

验收条件：接口响应与页面渲染两处都出现近似标注；三组内容按近似锚点显示，不是「无变更」。

#### 正常流程

##### SC-04 缺发布前 main 锚点时按相邻版本标签近似对比并携带标注

- 对应预期行为：EXPECT-03（接口侧）。
- 输入：已发布版本无发布运行账本（缺发布前 main 锚点）；本地有上一版本标签 v1.0.0（基线）与本版本标签 v2.0.2（发布点），main 已与 dev 快进重合。
- 操作：请求 `GET /api/build/release-diff?id=`。
- 预期：三组按「v1.0.0 → v2.0.2」近似差异显示（与精确锚点同内容）；`stack.notices` 含「缺发布前 main 锚点」「以上一版本标签为基线的近似对比」「可能含 main 独有提交」三段标注。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs",
  "method": "testApproximateDiffViaAdjacentTagsWithNotice"
}
```

#### 页面契约

##### SC-05 近似标注在清单对比页面可见且分组正常显示

- 对应预期行为：EXPECT-03（页面侧；人工确认「标注要页面可见，不能只放 title」）。
- 输入：同 SC-04 近似锚点夹具。
- 操作：真实页面打开已发布版本的清单对比页签。
- 预期：页面可见文本（innerText，title 属性不进 innerText）出现「缺发布前 main 锚点」「以上一版本标签为基线的近似对比」；分组按近似差异列出文件行（package.json / README.md 等），不是「无变更」。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs",
  "method": "testApproximateNoticeVisibleOnPage"
}
```

### EXPECT-04 锚点缺失且无法近似时明确提示无法还原，不静默显示「无变更」

两种典型情形都不得静默显示三组全 0：①本地拿不到版本标签 `v<版本号>`（如新克隆未拉标签）；②缺发布前 main 锚点且本地没有上一版本标签——首个版本没有上一版本可近似，直接如实提示无法还原对比（人工已确认）。此时页面显示「无法还原发布对比」及缺什么；分析提示词接口同样返回明确错误（HTTP 400，错误信息说明无法还原），不生成「三类均无变更」的误导提示词。

验收条件：两种情形的清单对比响应与页面都出现「无法还原发布对比」提示；提示词接口返回 400 而不是空清单提示词。

#### 异常流程

##### SC-06 版本标签缺失时明确提示无法还原且提示词接口报错

- 对应预期行为：EXPECT-04 情形①（接口侧 + 提示词同口径）。
- 输入：已发布版本有发布运行账本（发布前 main 提交在账），但本地没有版本标签 v2.0.2，main 已与 dev 快进重合。
- 操作：请求清单对比接口与提示词接口。
- 预期：清单对比响应含「无法还原发布对比」并点名 v2.0.2；提示词接口返回 400 且错误信息说明无法还原。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs",
  "method": "testMissingTagShowsCannotRestoreNotice"
}
```

##### SC-07 首个版本无相邻标签时明确提示无法还原

- 对应预期行为：EXPECT-04 情形②（接口侧；人工已确认首个版本直接如实提示）。
- 输入：已发布版本无发布运行账本，本地只有本版本标签 v2.0.2、没有任何上一版本标签，main 已与 dev 快进重合。
- 操作：请求 `GET /api/build/release-diff?id=`。
- 预期：响应含「无法还原发布对比」并说明首个版本无法近似；不静默显示三组全 0。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs",
  "method": "testFirstVersionWithoutAnchorsShowsCannotRestoreNotice"
}
```

#### 页面契约

##### SC-08 无法还原提示在清单对比页面可见

- 对应预期行为：EXPECT-04（页面侧）。
- 输入：同 SC-07 首个版本夹具。
- 操作：真实页面打开已发布版本的清单对比页签。
- 预期：页面可见文本出现「无法还原发布对比」，不让「无变更」成为唯一呈现。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs",
  "method": "testCannotRestoreNoticeVisibleOnPage"
}
```

### EXPECT-05 未发布版本行为不变（护栏）

未发布版本（发布确认前的 draft 等）保持现状：仍实时比较目标分支与 dev，页签说明与现有用例（REQ-20261215-004 清单对比组、REQ-20261216-018 识别规则组）不变。

豁免专用用例：护栏口径——未发布版本的实时比较行为由既有用例守护（REQ-20261215-004 的 SC-01 / SC-02、REQ-20261216-018 与 BUG-20261217-024 的清单对比组），本单不改变该行为，锚点解析只对 `i_isReleased` 为真的版本生效，无新行为可产出红灯；影响核查见上文用例影响表。
