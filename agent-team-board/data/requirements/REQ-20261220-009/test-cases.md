# 测试用例 — REQ-20261220-009 清单对比的添加文件功能移到设置模块，并作为代码检视中相关检查项的源设置

> 状态：分析定稿（人工作答 Q1～Q4 后按 SPEC-01～04 登记）。本单为入口移动 + 数据接线，全部用例为真实页面黑盒（lite 装配：内存卷 + 内存 Git + 真实服务端），红灯用例断言的是尚未实现的分区 UI 与检视接线。

## 用例统计

- 总数：8（SC-01 ～ SC-08），全部为本单新行为的红灯用例，分布在 3 个测试文件。
- 规格维度对应：
  - SPEC-01 设置分区（唯一添加入口）：SC-01 ～ SC-05（`scripts/tests/ui/setting/release-diff-declare-settings-req-20261220-009.test.mjs`）。
  - SPEC-02 页签撤掉添加入口：SC-06（`scripts/tests/ui/build/release-diff-entry-move-req-20261220-009.test.mjs`）。
  - SPEC-03 检视配置变更接入：SC-07、SC-08（`scripts/tests/ui/requirements/declare-config-review-req-20261220-009.test.mjs`）。
  - SPEC-04 共享声明存储一致性：SC-02（落盘 + 页签同步）、SC-08（改分类后检视按新分类）——跨组用例各计一次。
- 未覆盖范围（本轮不登记用例的规格点与原因）：
  - SPEC-03「未命中声明的文件按既有规则分类」：守卫性质，既有自动规则已有成组用例（`ui/requirements/config-classify-req-20261213-005` SC-01、`code-changes-config-scope-bug-20261217-024` 等），声明不存在时这些用例即覆盖该口径；豁免专用用例。
  - SPEC-03「声明为 api / docs 的文件不改变检视分类」：现状检视完全不读声明即满足；属「不得引入新行为」的负向规格，红灯核验无法对「不发生的事」断言红灯，由开发收口时跑上述既有检视分类用例回归保障；豁免专用用例。
  - SPEC-03「声明了但未命中条目关联提交的文件不出现在检视报告」：同上属负向口径，现状满足；豁免专用用例。
  - SPEC-04「页签移出后设置历史与检视一致」：页签移出的落盘删除已由 SC-06 断言（存储删除是唯一写事实），其余读方一致性由 SC-02 / SC-08 的同存储读断言覆盖；不再单列。
- 用例影响（既有用例反查与修订，均已随本单直接修订；反查范围 = 页签添加入口与面板的全部测试调用方 + 检视分类用例清单）：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| 018 SC-14 添加文件面板勾选候选并添加到指定分组 | `scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs`（已删除） | SPEC-02 撤掉页签添加入口，反转 018 SPEC-05 | 面板添加路径不复存在 | 删除（能力迁设置分区，由本单 SC-02 接替） | `node --test scripts/tests/ui/setting/release-diff-declare-settings-req-20261220-009.test.mjs` |
| 018 SC-15 分组旁加号预选该组分类 | 同上（已删除） | SPEC-02 | 「＋」入口撤除 | 删除（预选交互随面板迁设置分区，分类单选默认值由本单 SC-01 断言） | 同上 |
| 018 SC-18 面板空态与手填路径的未入库标注 | 同上（已删除） | SPEC-02 | 面板空态 / 历史标注迁设置分区 | 删除（由本单 SC-03 / SC-05 接替） | 同上 |
| 018 SC-16 补充标记悬停说明与行上移出 | 同上 `testManualMarkAndRemove` | SPEC-02 保留移出与标记 | 行为不变；打开页签的等待锚点原为 `[data-diff-addopen]` | 保留用例，`f_openDiffTab` 就绪锚点改为分组容器 `.bld-diff-grp`（按钮随 SPEC-02 消失） | `node --test scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs` |
| 018 SC-17 未识别技术栈时页签顶部提示 | 同上 `testUnknownStackHintShown` | SPEC-02 说明文字改指向设置 | 预期 2（面板候选）失效；提示后半句措辞随本单变化 | 保留用例，改前缀断言并删除面板候选断言 | 同上 |
| 017 SC-01～SC-03 目录用例整文件 | `scripts/tests/ui/build/release-diff-directory-req-20261218-017.test.mjs`（已删除） | SPEC-01 目录预览迁设置分区（项目级口径）；SPEC-02 撤入口 | 三个用例全部驱动页签面板 | 整文件删除；看板候选过滤由本单 SC-03 接替，目录预览批量添加与非法目录反馈由本单 SC-04 接替 | `node --test scripts/tests/ui/setting/release-diff-declare-settings-req-20261220-009.test.mjs` |
| 017 prompt-ui 各场景就绪等待 | `scripts/tests/ui/build/release-diff-prompt-ui-req-20261216-017.test.mjs` `f_openDiffTab`（局部） | SPEC-02 | `[data-diff-addopen]` 不再渲染，等待锚点失效 | 就绪等待改 `.bld-diff-grp`（结构性就绪信号），规格断言不动 | `node --test scripts/tests/ui/build/release-diff-prompt-ui-req-20261216-017.test.mjs` |
| 检视分类既有用例（config-classify SC-01 等） | `scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs` 等 | SPEC-03 只在声明命中时改变归类 | 不种子声明 → 走既有规则，预期不变 | 不修订（核查依据：这些用例的种子不含 `release-diff-declares.json`，`i_runDevChanges` 读不到声明时行为不变） | `node --test scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs` |
| BUG-20261220-010 SC-01 提示词按钮在添加文件按钮左边 | `scripts/tests/ui/build/release-diff-prompt-order-bug-20261220-010.test.mjs`（已删除；dev 后合入条目，分析时不在仓库） | SPEC-02 撤掉页签添加入口 | 「添加文件」按钮不复存在，按钮排序对象消失 | 删除（提示词按钮位置、功能与禁用态仍由 prompt-ui 既有用例守护；排序断言无对象） | `node --test scripts/tests/ui/build/release-diff-prompt-ui-req-20261216-017.test.mjs` |
| BUG-20261220-012 SC-01/SC-02 添加面板候选列表不跳顶 | `scripts/tests/ui/build/release-diff-add-scroll-bug-20261220-012.test.mjs`（已删除；dev 后合入条目） | SPEC-02 撤面板；SPEC-01 分区迁设置 | 面板候选列表（独立滚动容器）不复存在 | 删除（设置分区候选勾选与分类切换只改 state 不重绘、候选列表也非独立滚动容器，跳顶问题无新对应面；防回归口径随本单 SC-01 分区渲染用例） | `node --test scripts/tests/ui/setting/release-diff-declare-settings-req-20261220-009.test.mjs` |
| BUG-20261220-014 SC-01 添加文件成功后左栏不跳顶 | `scripts/tests/ui/build/release-diff-scroll-bug-20261220-014.test.mjs`（SC-01 删除） | SPEC-02 撤掉页签添加入口 | 页签内「添加后刷新清单」场景不复存在 | 删除 SC-01（添加迁设置分区，跨视图切换后页签重新挂载，无「添加后保持滚动」场景；移出侧保持由 SC-02 断言） | `node --test scripts/tests/ui/build/release-diff-scroll-bug-20261220-014.test.mjs` |
| BUG-20261220-014 SC-02 移出补充文件成功后左栏不跳顶 | 同上 `testKeepsScrollAfterRemove` | SPEC-02 保留页签行上移出 | 预置补充文件的原手段（面板手填）失效 | 保留用例，补充文件改经设置分区手填路径添加（`#rdDeclareManual` + `#rdDeclareAdd`）后回页签核验，滚动保持断言不动 | 同上 |
| BUG-20261220-011 SC-01/SC-02 添加文件界面以弹层呈现与关闭 | `scripts/tests/ui/build/release-diff-add-popup-bug-20261220-011.test.mjs`（已删除；二次同步 dev 时合入，首次分析时不在仓库） | SPEC-02 撤掉页签添加入口与面板 | 弹层（rel-modal-wrap + role=dialog）改造的对象（页签添加面板）被本单整体撤除 | 删除（呈现形态与关闭行为随面板迁设置分区不复存在于页签；设置分区添加能力由本单 SC-02～SC-05 接替） | `node --test scripts/tests/ui/setting/release-diff-declare-settings-req-20261220-009.test.mjs` |
| declare / undeclare / preview-dir 接口级用例（018 SC-01～08、config-scope 等） | `scripts/tests/ui/build/release-diff-bug-20261216-018.test.mjs` 等 | 无（接口与数据层不变） | 无 | 不修订（核查依据：SPEC-01 明确复用既有接口与校验） | 随全量 |

## 具体用例

### SPEC-01 设置「清单对比补充文件」分区（唯一添加入口）

#### 正常流程

##### SC-01 设置分区渲染且控件齐备

对应 SPEC-01。前置：JS 项目（package.json），dev 相对 main 有未归类候选 tools/gen-docs.mjs、assets/logo.svg（候选刻意避开 .ini 等共享配置扩展名——BUG-20261217-024 会把这类文件自动归「配置变更」，不再是未归类候选）。操作：打开设置 → 任务流程面板。预期：分区与「测试运行器」并列渲染；三个分类单选（默认配置变更）、候选复选、手填输入、目录输入与预览按钮、添加按钮、历史清单齐备。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/release-diff-declare-settings-req-20261220-009.test.mjs",
  "method": "testDeclareSectionRendered"
}
```

##### SC-02 设置添加候选落盘且页签同步

对应 SPEC-01 + SPEC-04。前置：同 SC-01（夹具另播种一个草稿版本计划——清单对比页签挂在版本计划下，无版本计划时页签入口不存在），添加前声明存储不存在（基线）。操作：勾选 tools/gen-docs.mjs → 点「添加」。预期：状态行提示已添加；声明存储独立落盘（分类 config）；切到发布视图打开清单对比页签，该文件带「补充」标记（共享存储被页签读到）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/release-diff-declare-settings-req-20261220-009.test.mjs",
  "method": "testSettingsAddPersistsAndSyncs"
}
```

##### SC-04 目录预览批量添加与非法目录反馈

对应 SPEC-01（承接 REQ-20261218-017 能力，项目级口径）。操作：目录填 docs/guide → 预览（含直接与嵌套文件）→ 确认添加；再逐次预览 docs/unchanged（无变更）与 ../outside（越界）。预期：确认后两条路径按当前分类落盘且历史可见；无变更 / 越界目录给可操作反馈、确认按钮禁用、不改写存储。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/release-diff-declare-settings-req-20261220-009.test.mjs",
  "method": "testDirectoryPreviewAndBatchAdd"
}
```

##### SC-05 候选空态与历史未入库标注

对应 SPEC-01（承接 REQ-20261216-018 SC-18）。预期：无 dev 变更项目里候选区显示「本次没有待归类的变更文件」；预置 docs/future.md 声明（装配期初始条件）后历史清单显示该路径并标注「仓库中暂无此路径」。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/release-diff-declare-settings-req-20261220-009.test.mjs",
  "method": "testEmptyStateAndMissingNote"
}
```

#### 异常流程

##### SC-03 手填非法路径被拒不落盘

对应 SPEC-01 异常流程（承接 REQ-20261218-017 看板目录排除）。操作：手填 /etc/passwd、../outside、agent-team-board/data/notes/release.md 逐次添加。预期：每次给出可操作错误（只能填仓库根相对路径 / 看板目录不收），声明存储始终未落盘。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/release-diff-declare-settings-req-20261220-009.test.mjs",
  "method": "testManualInvalidPathsRejected"
}
```

### SPEC-02 清单对比页签撤掉添加入口

#### 正常流程

##### SC-06 页签撤掉添加入口且移出保留

对应 SPEC-02。前置：dev 新增 tools/gen.mjs 并预置 api 声明（装配期初始条件）。操作：打开清单对比页签，清点添加入口并点行上「移出」。预期：页签无「添加文件」按钮、无分组旁「＋」、无添加面板；「补充」标记与「移出」保留；移出后补充标记消失且声明存储删除该路径（独立事实）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-entry-move-req-20261220-009.test.mjs",
  "method": "testDiffTabEntriesRemoved"
}
```

### SPEC-03 补充声明接入检视「配置变更」检查项

#### 正常流程

##### SC-07 声明配置文件进检视配置变更

对应 SPEC-03。前置：预置 tools/gen.mjs 声明为 config，一笔含单号提交新增该文件。操作：基本信息「代码检视」生成报告。预期：汇总配置清单、逐笔清单该笔提交、落盘报告「## 配置变更」小节均包含 tools/gen.mjs。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/declare-config-review-req-20261220-009.test.mjs",
  "method": "testDeclaredConfigFileInReview"
}
```

##### SC-08 设置改分类后检视按新分类

对应 SPEC-03 + SPEC-04。前置：预置 tools/gen.mjs 声明为 docs，一笔含单号提交新增该文件。操作：设置分区手填同一路径改分类为配置变更并添加 → 回需求视图生成检视报告。预期：声明存储分类更新为 config（独立事实）；检视报告汇总配置清单包含该文件。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/declare-config-review-req-20261220-009.test.mjs",
  "method": "testRecategorizeReflectedInReview"
}
```

#### 异常流程

豁免专用用例：SPEC-03 的三个负向口径（未命中声明按既有规则、api/docs 声明不改检视分类、未命中条目提交的声明文件不进报告）与 SPEC-02 移出行为沿用（018 SC-16 保留）见「用例统计 · 未覆盖范围」的理由，不另登记红灯。
