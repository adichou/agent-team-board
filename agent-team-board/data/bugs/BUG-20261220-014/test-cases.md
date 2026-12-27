# 测试用例 — BUG-20261220-014

## 用例统计

新增两条黑盒页面用例，复用项目既有 litenvi-node 1.3.0 看板装配（spawn `atb serve` + 共享浏览器）。经 git 在内存卷构造 55 个变更文件 + 1 个补充文档文件的真实长列表，用 Playwright 读取左栏真实滚动位置；断言红灯来自「添加 / 移出刷新清单后左栏 scrollTop 从 887 变 0」。

- 文件：`scripts/tests/ui/build/release-diff-scroll-bug-20261220-014.test.mjs`
- 关联命令：`node --test scripts/tests/ui/build/release-diff-scroll-bug-20261220-014.test.mjs`
- lint 命令：`npx eslint scripts/tests/ui/build/release-diff-scroll-bug-20261220-014.test.mjs`（0 错误 0 警告）
- 当前红绿：分析首轮两条均为断言红灯（实现未合入前实测左栏跳顶，红灯有效）；停放工作区已含开发实现，本轮夹具修订后实测 2 绿（SC-01 / SC-02 均精确保持操作前位置），BUG-20261219-005 的两条守护用例实测继续通过，无回退。
- 夹具修订（交回分析结论，2026-12-21 续分析）：SC-02 初版用 `locator.click` 点视口外的「移出」按钮，Playwright 派发前会把按钮自动滚入视野（887→约1299），点击时刻真实滚动位置已变，正确的保持原位实现必然回填点击时的位置而非用例记录的 887——红灯失真属夹具缺陷，非实现问题。已改为 `evaluate((el) => el.click())` 原地派发点击、不触发自动滚动，断言口径不变。
- 影响说明：本单不改变既有入口与断言，无既有用例受规格影响；BUG-20261219-005 的两条用例（点选文件、失败重试保持位置）经实测继续通过，是修复不得回退的守护。

### EXPECT-01 添加文件后左栏保持滚动位置

**EXPECT-01 添加文件后左栏保持滚动位置**：滚到中段后经「添加文件」面板成功补充一个路径，清单刷新后新文件行出现在对应分组，左栏保持操作前的滚动位置，不跳回顶部。

##### SC-01 添加文件成功后左栏不跳顶

55 个文件的长列表滚到中段（scrollTop 887），手填路径添加补充文件并提交。添加成功、新行出现后左栏仍应在 887；实测跳回 0（红灯，根因见 design.md）。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-scroll-bug-20261220-014.test.mjs","method":"testKeepsScrollAfterAdd"}
```

### EXPECT-02 移出补充文件后左栏保持滚动位置

**EXPECT-02 移出补充文件后左栏保持滚动位置**：先补充一个文件，滚到中段后点该「补充」行的「移出」，清单刷新后该行消失，左栏保持操作前的滚动位置，不跳回顶部。

##### SC-02 移出补充文件成功后左栏不跳顶

补充文件出现在清单后滚到中段（scrollTop 887），用 `el.click` 原地点该行「移出」（不用 `locator.click`，避免派发前自动滚动改变真实位置）。行消失后左栏仍应在 887；分析首轮实测红灯，实现后在停放工作区实测精确保持 887。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-scroll-bug-20261220-014.test.mjs","method":"testKeepsScrollAfterRemove"}
```
