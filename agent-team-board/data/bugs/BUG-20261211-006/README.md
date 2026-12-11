# BUG-20261211-006 发布前 main 全量测试失败（v2.0.1，1 个用例）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-11T07:13:52.886Z

## 现象

- 来源：发布前 main 全量测试自动登记（REQ-20261201-009）
- 版本：v2.0.1
发布版本 v2.0.1 前在本地 main 的隔离工作树里跑全量测试未通过，由看板自动登记；发布已停止，版本保持未发布。

- 失败用例：SC-REQ-BATCH-09 文件写入部分失败与精确重试
- 所在测试文件：/Users/adichou/Documents/src/.atb-main-test/agent-team-board/BPUB-dac9ab51-8eae-4812-a501-7d2db21d4ecb/scripts/tests/ui/requirements/requirements-batch.test.mjs
- 错误信息：检查当前操作结果：批量操作菜单应可见

expect(locator).toBeVisible() failed

Locator:  locator('#batchMenu')
Expected: visible
Received: hidden
Timeout:  5000ms

Call log:
  - 检查当前操作结果：批量操作菜单应可见 locator('#batchMenu') with timeout: 5000ms
  - waiting for locator('#batchMenu')
    14 × locator resolved to <div hidden="" role="menu" id="batchMenu" aria-label="批量操作" class="sort-menu batch-menu">…</div>
       - unexpected value "hidden"

- 发布运行：BPUB-dac9ab51-8eae-4812-a501-7d2db21d4ecb

- 引入来源：BUG-20261206-001（把批量操作改成二级菜单时新增的测试辅助函数「展开批量菜单」没有等上一轮流转收尾，详见 design.md）

这是**测试代码的时序问题，不是产品缺陷**：用例要验证的业务规则（部分失败不回滚、重试只补失败项）在页面上都是正确的，出错的是用例重新展开菜单的时机。

## 复现步骤

这条失败是偶发的，与机器负载有关：同一份代码在 dev 上单独跑这条用例 3 次都通过，发布前全量测试时才出现。要稳定复现需要让看板刷新变慢（例如给看板刷新接口人为加延迟）：

1. 准备两条待接受需求 A、B，让 B 的状态文件写入失败。
2. 勾选全部，从「批量操作」菜单点「接受所选」。
3. 在结果提示「成功 1 条，失败 1 条」出现后、看板刷新完成前，立刻再次调用「展开批量菜单」。
4. 辅助函数读到触发按钮是「已展开」就不点击；随后刷新完成、菜单收起，断言「菜单应可见」失败。

## 期望行为

1. 「展开批量菜单」辅助函数在菜单被收起的情况下能自己恢复：发现菜单隐藏且触发按钮是「未展开」，就再点一次触发按钮重新展开，最多重试 3 次。
2. 用例点菜单项（如「接受所选」）时，如果等待期间菜单被收起导致点击没发出去，自动重新展开菜单再点一次；只重试一次，且只在菜单确实被收起时才重试。按钮因为没有勾选而禁用这类真问题不重试，照常报错。
3. SC-REQ-BATCH-09 在第一次流转后等触发按钮回到「未展开」再继续，保证上一轮流转已经彻底结束。这一步只增加等待，不改变用例的输入和任何预期。
4. 以上都不依赖菜单里的文案（如「接受中…」），不改动产品页面，不新增页面状态。
