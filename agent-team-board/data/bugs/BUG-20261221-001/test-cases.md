# BUG-20261221-001 用例清单

## 用例统计

- 总数：2（均为本单新行为的可执行红灯用例；实现前全部红灯，见 design.md「交接」的执行命令与结果）。
- 预期行为覆盖：EXPECT-01 → SC-01；EXPECT-02 → SC-02；EXPECT-03 → SC-01（基线段：无声明时的提示词断言）；EXPECT-04 → SC-01（无变更路径声明段）。
- 涉及测试文件与方法：`scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs` 的 `testPromptIncludesManuallyDeclaredFiles`、`testReleasedPromptIncludesManuallyDeclaredFiles`。
- 用例类型：2 例均为真实行为用例（黑盒经 lite 链驱动生产服务，请求生产 HTTP 接口观察），无占位、无跳过。
- 环境与断言口径：声明经真实接口 POST /api/build/release-diff/declare 登记（不直写声明文件）；提示词经 POST /api/build/release-diff/prompt 生成；页签同源核对经 GET /api/build/release-diff。红灯均为「提示词清单缺手动归类文件 / 分组计数不为 1」的有效断言红灯，非环境失败。

### 用例影响（既有用例核查）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 提示词按版本计划生成且包含六要素 | scripts/tests/ui/build/release-diff-prompt-req-20261216-017.test.mjs / testReleaseDiffPromptContainsAnalysisBrief | EXPECT-03：无声明时提示词不变 | 夹具不写声明，修复后 f_releaseDiff 收到空 declares，输出与现在逐字相同 | 保留不动（核查依据：夹具未调用声明接口，runtime 声明文件不存在，`f_readDeclares` 返回空对象，行为与默认一致） | 修复后随 `npm run lint` 与本单关联用例回归验证 |
| SC-02 版本计划编号不存在返回 400 | scripts/tests/ui/build/release-diff-prompt-req-20261216-017.test.mjs / testReleaseDiffPromptRejectsUnknownVersion | 不涉及（异常入口） | 版本计划不存在时在 `i_readVersion` 即报错，不走到分类调用 | 保留不动（核查依据：报错路径先于 f_releaseDiff） | 同上 |
| SC-03 已发布版本分析提示词按同一锚点生成非空清单 | scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs / testReleasedVersionPromptUsesSameAnchors | EXPECT-02 / EXPECT-03：锚点口径不变、无声明时不变 | 夹具不写声明，锚点解析与提示词结构不受本单影响 | 保留不动（核查依据：修复只加 declares 参数，锚点逻辑 `i_releaseAnchorsOf` 不动） | 同上 |
| 清单对比 / 规则 / 目录预览各用例 | release-diff-req-20261215-004、release-diff-rules-req-20261216-018、release-diff-config-scope-bug-20261217-024、release-diff-bug-20261216-018 各文件 | 不涉及 | 页签、声明接口与目录预览不经过 `i_releaseDiffPrompt`，无行为变化 | 保留不动（核查依据：`f_releaseDiff` 三处调用中另两处本就带 declares） | 修复后全量回归覆盖 |

## 具体用例

### EXPECT-01 未发布版本的提示词带手动补充归类（正常流程）

#### 正常流程

##### SC-01 提示词清单带手动补充归类且与页签一致

- 对应预期行为：EXPECT-01（主）、EXPECT-03（基线段）、EXPECT-04（无变更路径声明段）。
- 前置数据：JS 项目（package.json 无 bin / files）；dev 相对 main：改 package.json（默认归配置）、改 README.md（文档）、新增 tools/gen-docs.mjs（默认规则不识别）、改内部实现 scripts/lib/inner.mjs；未发布版本计划 BLD（2.0.2）。
- 操作：先无声明请求提示词（基线）；再经 POST /api/build/release-diff/declare 把 tools/gen-docs.mjs 归 api、package.json 改归 docs、docs/note.md（本次无变更、仓库中不存在的路径）归 api；随后请求提示词并请求页签数据核对。
- 预期：基线提示词不含 tools/gen-docs.mjs（默认识别结果不变）；带声明后提示词含「公开接口变更（1）」与 `A tools/gen-docs.mjs`，package.json 出现在产品文档变更（用户分类优先），与页签三组逐项一致；docs/note.md 不出现；内部实现照旧不列。
- 独立观测：页签数据（GET release-diff）与提示词文本分别读取、交叉核对，不用同一响应自证。
- 实际文件/方法：scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs / testPromptIncludesManuallyDeclaredFiles

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs",
  "method": "testPromptIncludesManuallyDeclaredFiles"
}
```

### EXPECT-02 已发布版本的提示词同样带手动补充归类（正常流程）

#### 正常流程

##### SC-02 已发布版本提示词同样带手动补充归类

- 对应预期行为：EXPECT-02（主）、EXPECT-04（发布锚点下清单仍冻结）。
- 前置数据：发布运行账本冻结发布前 main 提交、版本标签 v2.0.2 在本地、main 已快进重合 dev（发布后状态）、发布后 dev 又前进一笔；dev 发布变更含新增 commands/release.md（SPEC-09 后默认规则不识别）。修订记录（交回分析续分析，refine-19）：原夹具复用 SC-01 的发布变更播种，从未创建 commands/release.md，发布锚点差异里无此路径，按 EXPECT-04「声明不凭空增加文件」该断言任何实现下都不可能通过；已修订夹具，在冻结锚点前向 dev 追加提交 commands/release.md，使发布锚点差异真实包含该文件，断言意图不变。
- 操作：把 commands/release.md 声明为「公开接口变更」，请求已发布版本的提示词。
- 预期：提示词按发布锚点生成，含「公开接口变更（1）」与 `A commands/release.md`；发布后 dev 新提交的内部实现不出现在清单。
- 独立观测：提示词文本独立断言计数与路径标记，发布后提交不进入清单作为冻结性事实。
- 实际文件/方法：scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs / testReleasedPromptIncludesManuallyDeclaredFiles

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs",
  "method": "testReleasedPromptIncludesManuallyDeclaredFiles"
}
```

### EXPECT-03 / EXPECT-04 的用例归属说明

两项边界预期不单独设红灯用例：EXPECT-03（无声明不变）与 EXPECT-04（声明不凭空增加文件）在修复前的行为与修复后一致（修复前提示词完全无视声明），单独成例无法构成红灯；其断言并入 SC-01 的基线段与声明段（见上），护栏面另由既有用例覆盖（见「用例影响」表）。EXPECT-03 / EXPECT-04 的专用用例豁免即此理由。
