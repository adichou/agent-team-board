# 用例 — BUG-20261203-003

## 用例统计

本单没有新增用例，只修订 1 条既有用例里的 1 处断言。被修订的断言在 dev 代码上已经通过，所以本单**没有红灯用例**，本文不登记 code-ref-js 引用。

| 项 | 内容 |
| --- | --- |
| 涉及用例 | SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息（归属 REQ-20261031-001） |
| 文件 / 方法 | `scripts/tests/ui/requirements/item-report.test.mjs` / `testItemReportGeneration`（测试回调具名） |
| 本轮运行命令 | `node --test scripts/tests/ui/requirements/item-report.test.mjs`（在本单条目工作区执行） |
| 本轮实际结果 | 修订前：红，失败在提交数量断言（期望 2 实际 1）。修订后：该断言通过，但整条用例仍红，失败点后移到第 196 行的文件行文本断言（见下方遗留问题）。SC-ITEM-REPORT-02 始终通过。 |

### 用例影响与变更说明

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息（REQ-20261031-001） | `scripts/tests/ui/requirements/item-report.test.mjs` / `testItemReportGeneration` | BUG-20261202-005 EXPECT-05（只列有文件的提交）取代 BUG-20261201-005 EXPECT-03-5 中「没有文件的提交仍列出」；本单 EXPECT-01、EXPECT-02 | 配置弹层左栏 `[data-split-commit]` 的预期数量由 2 改为 1；输入数据与操作步骤不变 | 修改。只改这一条断言与它上方的注释、说明文字；期望值变化来自口径变化，不是放宽。其它断言不动（EXPECT-03、EXPECT-04） | `node --test scripts/tests/ui/requirements/item-report.test.mjs` |

### 未覆盖范围与遗留问题（不在本单范围，需另行登记）

用临时探针副本（已删除，未留在工作区）逐段跳过陈旧断言后确认，同一条用例里还有三处会接着红。它们都不是本单授权修改的范围，本单没有动：

| 位置（修订后行号） | 断言内容 | 陈旧原因 | 建议归属 |
| --- | --- | --- | --- |
| 第 196、197 行 | 左栏应包含 `.gitignore （+1 −0）`、`eslint.config.mjs （+1 −1）` | BUG-20261202-005 EXPECT-03 把文件行改为路径与计数分两行显示（中间有「修改」状态标记），单行文本不再连续出现 | 需另行登记，或并入 BUG-20261202-005 的用例影响补登 |
| 第 269 行 | 测试用例变更弹层左栏 `[data-split-commit]` 应为 2 | 与本单同一个原因（BUG-20261201-005 当时的配套修订） | 同上；与本单 EXPECT-01 是同一口径 |

因此在本单修订后，这条用例在 dev 上仍然整体是红的，红灯原因已经不是提交数量，而是上表三处。要让整条用例转绿，需要先把这三处按已确认口径修订。

## 具体用例

### EXPECT-01 配置弹层的提交数量断言改为 1

#### 正常流程

##### SC-ITEM-REPORT-01（修订）一键生成测试报告，配置弹层只列出一笔提交

- 对应预期行为：EXPECT-01、EXPECT-02、EXPECT-03、EXPECT-04。
- 前置数据：用例自带内存项目夹具；本单有 `feat: 开发变更样本` 与 `doc: 分析轮补充` 两笔带单号提交，第二笔在配置分类下没有文件。
- 入口与操作：打开需求条目 → 基本信息里点「代码检视」生成报告 → 点「配置变更」行的「详情」打开弹层。
- 预期与观测：左栏 `[data-split-commit]` 数量为 1（修订前为 2）。只有带配置文件的 feat 那笔出现，只改文档的第二笔不出现。
- 文件/方法：`scripts/tests/ui/requirements/item-report.test.mjs` / `testItemReportGeneration`。
- 本轮结果：这一条断言在 dev 上通过；整条用例仍因第 196 行（及之后的第 197、269 行）陈旧断言而红，见上文遗留问题。

```code-ref-js
{"path":"scripts/tests/ui/requirements/item-report.test.mjs","method":"testItemReportGeneration"}
```

##### SC-ITEM-REPORT-02 生成完成不跨条目跳转（补登记）

- 对应预期行为：EXPECT-04（生成完成后留在基本信息，不切到其他条目/页签）。
- 前置数据与操作：同 SC-ITEM-REPORT-01；生成完成后观察当前打开的条目详情不变。
- 预期与观测：生成完成停留在当前条目基本信息，不发生跨条目跳转。
- 文件/方法：`scripts/tests/ui/requirements/item-report.test.mjs` / `testItemReportNoCrossJump`。
- 本轮结果：绿（`node --test scripts/tests/ui/requirements/item-report.test.mjs` 2/2，2026-12-03 开发轮实测；该用例为上报登记检查要求补登记的既有用例，非本单新增行为）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/item-report.test.mjs","method":"testItemReportNoCrossJump"}
```
