# BUG-20261220-010 用例清单

## 用例统计

- 总用例数：1（均为真实行为用例，无占位）。
- 按预期行为分组：EXPECT-01（就绪态按钮顺序）1 例：SC-01。
- 涉及测试文件与方法：`scripts/tests/ui/build/release-diff-prompt-order-bug-20261220-010.test.mjs` › `testDiffPromptButtonSitsLeftOfAddFiles`。
- EXPECT-02（换位只动顺序、既有功能与状态不变）不登记专用红灯用例：它是回归边界，由既有用例守护——按钮功能 / 禁用态 / 成功失败反馈 / 只读锁由 `release-diff-prompt-ui-req-20261216-017.test.mjs`（SC-01 ～ SC-04）守护，「添加文件」面板由 `release-diff-add-files-req-20261216-018.test.mjs` 与 `release-diff-directory-req-20261218-017.test.mjs` 守护；以上用例均按按钮角色（`[data-diff-prompt]` / `[data-diff-addopen]`）定位，无水平顺序断言，经逐文件核对不受本次换位影响，不需要修订。
- 分区与入口：用例放 `scripts/tests/ui/build/`（真实页面入口），经 `i_openBuild` helper 链装配（spawn `atb serve` + 共享浏览器），页面为真实生产前后端。
- 当前红绿结果（开发阶段）：绿灯。分析阶段登记的红灯用例 SC-01 在实现合入后转绿——`node --test scripts/tests/ui/build/release-diff-prompt-order-bug-20261220-010.test.mjs` 通过（1/1，无失败）；既有回归边界用例（release-diff-prompt-ui / release-diff-add-files / release-diff-directory 三文件）12/12 通过；`npm run lint` 通过（0 错误 0 警告）。执行命令见下方用例内说明。

## 具体用例

### EXPECT-01 就绪态按钮顺序：复制分析提示词在添加文件左边

#### 正常流程

##### SC-01 复制分析提示词按钮在添加文件按钮左边

- 对应预期行为：EXPECT-01。
- 前置数据：dev 相对 main 有配置 / 接口 / 文档三类变更（夹具改 package.json、bin/cli、dist/index.js 并提交），清单对比三类不全空。
- 真实入口操作：打开构建视图 → 清单对比页签，等对比数据就绪（「添加文件」按钮出现）。
- 预期：「复制分析提示词」按钮的可点击区域右边缘不超过「添加文件」按钮左边缘（含间隙不重叠，即整体在其左侧）。
- 独立观测：Playwright `boundingBox()` 读取两按钮实际渲染几何位置，不依赖实现内部状态。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-diff-prompt-order-bug-20261220-010.test.mjs",
  "method": "testDiffPromptButtonSitsLeftOfAddFiles"
}
```

执行命令（工作区根目录）：

```bash
node --test scripts/tests/ui/build/release-diff-prompt-order-bug-20261220-010.test.mjs
```

lint 命令（全量，`--max-warnings 0`）：

```bash
npm run lint
```

#### 异常流程

无新增异常分支：本次只调顺序，不改变加载中 / 读取失败 / 三类全空 / 已发布只读锁等异常态（这些状态由上述既有用例守护，见用例统计）。
