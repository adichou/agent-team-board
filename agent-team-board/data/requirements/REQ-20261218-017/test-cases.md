# 测试用例

## 用例统计

新增 3 条浏览器端黑盒用例，经共享的 lite 看板夹具启动生产服务和页面。运行 `node --test scripts/tests/ui/build/release-diff-directory-req-20261218-017.test.mjs scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs`。

既有 REQ-20261216-018 的 SC-18「面板空态与手填路径的未入库标注」位于 `scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs`，方法 `testEmptyStateAndManualInput`。原装配逐一声明自动生成的看板文档来取得空态；这些路径会被新规则拒绝，因此删除这一步。空态文案、手填路径登记和历史反馈的断言继续保留。

### SPEC-01 进入「添加文件到清单」时，排除仓库根 agent-team-board/data 及其所有子路径。手填该路径或通过目录展开间接命中时同样排除。保留仓库其他路径的候选和既有分类。

##### SC-01 过滤看板候选并拒绝手填看板路径

输入混合候选，检查普通文件保留、看板路径不可见，手填拦截并给出提示。

```code-ref-js
{"path": "scripts/tests/ui/build/release-diff-directory-req-20261218-017.test.mjs", "method": "testBoardEntriesExcluded"}
```

##### SC-18 过滤后显示空态，保留逐文件添加

发布清单只有自动归类的 package.json 和看板文档变更时，候选列表应为空。仍可手填普通文件并在历史查看。

```code-ref-js
{"path": "scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs", "method": "testEmptyStateAndManualInput"}
```

### SPEC-02 在现有面板选择分类后，可输入仓库相对目录（如 docs/guide），一次预览并添加该目录及子目录中符合条件的变更文件。预览显示路径与数量，确认后按所选分类登记；与逐文件添加共用去重和跨版本保存规则。新增、修改、删除使用发布对比中的路径与状态。

##### SC-02 预览目录与子目录并确认登记

输入 docs/guide，检查递归路径和数量，确认后从跨版本历史核实登记。

```code-ref-js
{"path": "scripts/tests/ui/build/release-diff-directory-req-20261218-017.test.mjs", "method": "testDirectoryPreviewAndAdd"}
```

### SPEC-03 无符合条件的变更时显示空态，不写入清单。不存在的目录、越界路径及被排除目录给出可操作提示。保留原有逐文件添加功能。

##### SC-03 目录无变更或路径无效时不能确认

输入无变更目录、越界路径和看板目录，检查反馈与确认禁用。

```code-ref-js
{"path": "scripts/tests/ui/build/release-diff-directory-req-20261218-017.test.mjs", "method": "testDirectoryValidation"}
```

## 实跑结果

实现后复核（2026-12-19）：`npm run lint` 通过；关联用例 8 条全部通过（`node --test scripts/tests/ui/build/release-diff-directory-req-20261218-017.test.mjs scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs`，即 SC-01 ～ SC-03 与 SC-14 ～ SC-18）。实现前的红灯记录：SC-01 因看板文件仍在候选中失败，SC-02 / SC-03 因目录输入尚未提供失败，修订的 SC-18 因出现三条看板候选失败，其他四条既有用例通过。

界面用例稳定性复核（REQ-20261218-017 新增的 SC-01 ～ SC-03）：新测试文件单跑循环 10 遍全部通过（每遍 3 条 0 失败）；与相邻同族的 7 个清单对比测试文件并行跑一次全部通过，同批另跑 3 个 i18n 测试文件（覆盖本单新增界面文案的两语言词典），合计 52 条 0 失败。预览状态切换由交互演示覆盖。
