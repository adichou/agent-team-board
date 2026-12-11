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
  - 检查当前操作结果：批量操作菜单应可见 locator('#batchMenu') with timeout 5000ms
  - waiting for locator('#batchMenu')
    14 × locator resolved to <div hidden="" role="menu" id="batchMenu" aria-label="批量操作" class="sort-menu batch-menu">…</div>
       - unexpected value "hidden"

- 发布运行：BPUB-dac9ab51-8eae-4812-a501-7d2db21d4ecb

引入来源：未定位（发布前 main 全量测试发现，排查过程见发布运行记录）。

## 复现步骤

1.

## 期望行为
