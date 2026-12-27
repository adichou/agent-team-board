# 用例 — BUG-20261220-011 清单对比中的添加文件要改成弹层提示

## 用例统计

- 总用例数：2（均为本单新行为的真实行为用例，红灯登记；无占位）。
- 预期行为与用例对应：
  - EXPECT-01 添加文件界面以居中弹层呈现 → SC-01（1 例）。
  - EXPECT-02 弹层关闭时机正确且添加结果不变 → SC-02（1 例）。
- 涉及测试文件与方法：
  - `scripts/tests/ui/build/release-diff-add-popup-bug-20261220-011.test.mjs`
    - SC-01 → `testAddFilesOpensAsModal`
    - SC-02 → `testAddModalClosePaths`
- 执行命令（限定本单范围）：
  - 用例：`node --test scripts/tests/ui/build/release-diff-add-popup-bug-20261220-011.test.mjs`
  - lint：`npm run lint`
- 当前红绿结果：本单 2 例实现前均红灯（`[role="dialog"][aria-label="添加文件到清单"]` 不存在——当时实现是内嵌 `section` 面板）；实现后复跑 `node --test scripts/tests/ui/build/release-diff-add-popup-bug-20261220-011.test.mjs` 2 例全绿。
- 入口与装配：页面用例放 `scripts/tests/ui/build/` 分区，经 `i_openBuild`（`scripts/tests/lib/lite-build-util.mjs` → `lite-board.mjs`）装配真实页面与生产前后端（lite 链、共享浏览器），helper 沿真实调用链计入入口；测试数据用真实形状（真实 git 沙盒里 dev 相对 main 提交一个默认规则未归类的 `tools/gen-docs.mjs`，候选列表非空）。

### 用例影响（既有用例核对）

按被改动的渲染入口（`renderDiffAddPanel` / `renderDiffPane`）反查全部引用「添加文件 / diff-add」选择器的既有测试文件，逐个核对：

| 用例文件 | 是否受影响 | 核查依据与修订动作 |
| --- | --- | --- |
| `scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs`（SC-14～SC-18） | 形态变化、断言不受影响 | 4 处定位走 `[aria-label="添加文件到清单"]`，弹层沿用同一 aria-label；`toHaveCount(0)` 关闭断言、候选 / 分类 / 手填 / 历史断言均与容器形态解耦；「本次变更的文件都已归类」等文本仍在 `#buildView` 内。修订动作：保留不改。 |
| `scripts/tests/ui/build/release-diff-directory-req-20261218-017.test.mjs` | 受影响，已按实际失败修订 | 目录批量 3 例的容器定位原走 `getByRole('group', { name: '添加文件到清单' })`，弹层化后角色变为 `dialog`，开发后实际失败；修订动作：仅把定位角色改为 `getByRole('dialog', …)`（3 处），断言内容不变，修订后 3 例全绿。 |
| `scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs` | 开发后复核通过 | 开发后复跑全绿，断言不依赖面板位于分栏之后，未修订。 |
| `scripts/tests/ui/build/release-diff-prompt-ui-req-20261216-017.test.mjs` | 不受影响 | 只断言「复制分析提示词」控件，与添加面板无交集。 |
| `scripts/tests/ui/build/release-diff-req-20261215-004.test.mjs` | 开发后复核通过 | 开发后复跑全绿，aria-label 沿用原值，未修订。 |
| `scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs` | 不受影响 | 断言已发布版本的锚点说明文案，与添加面板形态无关。 |
| `scripts/tests/ui/build/release-diff-config-scope-bug-20261217-024.test.mjs` | 开发后复核通过 | 开发后复跑全绿，候选断言随 `[aria-label="添加文件到清单"]` 容器原样成立，未修订。 |

续分析核验留痕（run-20261221-022045-566a）：REQ-20261218-017 既有 3 例容器定位已由 `getByRole('group', …)` 修订为 `getByRole('dialog', { name: '添加文件到清单' })`（仅定位角色，断言未动，随工作区停放提交 42e151990 入库）；复核实跑 REQ-20261218-017 3 例与本单 2 例共 5 例全绿，`npm run lint` 通过。

影响口径：本单只换容器形态（内嵌 `section` → `rel-modal-wrap` + `role="dialog"`），不改 actions 层、事件接线（`data-diff-add-*` / `#bldDiffAdd*`）与后端接口，故既有断言预计整体成立；最终以开发完成后全量 `npm test` 为准，不在分析阶段预改既有用例。

## 具体用例

### EXPECT-01 添加文件界面以居中弹层呈现

#### 正常流程

##### SC-01 点「添加文件」后添加界面以居中弹层呈现

- 对应预期行为：EXPECT-01。
- 前置数据：JS 项目（package.json），dev 相对 main 新增 `tools/gen-docs.mjs`（默认规则未归类，面板有候选可列）。
- 真实入口操作：打开版本计划 → 清单对比页签 → 点右上「添加文件」。
- 明确预期：
  1. 出现 `[role="dialog"][aria-label="添加文件到清单"]` 弹层，内含未归类候选与三个分类单选；
  2. 弹层使用 `rel-modal-wrap` 遮罩容器，且不在 `.bld-diff-pane` 分栏内（不再是内嵌面板）。
- 独立观测：页面 DOM 定位（Playwright locator），不读内部状态字段。
- 实际文件/方法：`scripts/tests/ui/build/release-diff-add-popup-bug-20261220-011.test.mjs` → `testAddFilesOpensAsModal`

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-add-popup-bug-20261220-011.test.mjs",
  "method": "testAddFilesOpensAsModal"
}
```

分组旁「＋」打开的也是同一弹层（仅分类预选不同）：选择器与容器共用，由 SC-01 的弹层形态断言与 REQ-20261216-018 既有用例 SC-15（预选断言）共同覆盖，不另立文件。

### EXPECT-02 弹层关闭时机正确且添加结果不变

#### 正常流程

##### SC-02 取消与添加成功都关闭弹层且清单结果正确

- 对应预期行为：EXPECT-02。
- 前置数据：同 SC-01。
- 真实入口操作：点「添加文件」→「取消」→ 再次点「添加文件」→ 勾选候选 `tools/gen-docs.mjs`、选「产品文档变更」→ 点「添加」。
- 明确预期：
  1. 取消后弹层收起，清单无变化（无「补充」标记、无「移出」按钮）；
  2. 再次打开仍为弹层；添加成功后弹层自动收起，文件进产品文档分组并带「补充」标记与「移出」按钮。
- 独立观测：页面 DOM（弹层计数、`.bld-diff-manual` 标记、`[data-diff-remove]` 按钮），与左栏分组展示互相印证。
- 实际文件/方法：`scripts/tests/ui/build/release-diff-add-popup-bug-20261220-011.test.mjs` → `testAddModalClosePaths`

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-add-popup-bug-20261220-011.test.mjs",
  "method": "testAddModalClosePaths"
}
```

#### 异常流程

目录预览 / 添加失败的忙碌与错误反馈在弹层内展示：断言路径由 REQ-20261218-017 / REQ-20261216-018 既有用例（`role="status"` / `role="alert"` 文本断言，走 `[aria-label="添加文件到清单"]` 容器）承接，弹层化后容器 aria-label 不变，不另立新例；如全量复核发现断言随容器变化，再在本单补例。

## 未覆盖范围

- 遮罩点击不关闭：属设计口径（与删除 / 推送确认一致），当前无既有用例覆盖遮罩点击行为，本单未单独立例——弹层关闭只经「取消」与添加成功两条路径（SC-02 已覆盖）；如人工认为需要硬性验收遮罩点击，请在计划前指出。
- 小屏 / 窄视口下弹层的滚动表现（`.rel-modal` 最大高度内部滚动）：纯样式细节，无既有视口断言口径，未覆盖。
