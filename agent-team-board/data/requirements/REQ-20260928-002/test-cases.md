# 测试用例 — REQ-20260928-002 UI demo 要提供类似 UI 拖拽修改能力，方便用户直接进行修改保存。

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。
> 测试文件（2026-11-03 页面收编退役）：`scripts/tests/blackbox/requirements/req-ui-demo.test.mjs`——顶层旧测试 `req-20260928-002.test.mjs` 退役，逐条映射见 scripts/tests/lib/retired-top-tests-page-batch.json。
> README；行为断言用 node:vm 提取演示页内 `<script>` 在假 DOM + 假 localStorage 沙箱执行，
> 参照 req-20260921-016.test.mjs 分层口径）。演示页随完善轮先行产出，实现轮按验收契约
> 回验并驱动修正（S1 场景往返丢未保存标记的修正如实记录）。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| S1 | 单文件约束：演示无外链资源（无 `script src=` / `<link` / `src="http…" / href="http…"` 外网引用），内联 style/script，含 REQ 编号锚点，浏览器直接打开 | P0 | 通过 |
| S2 | 结构契约：编辑模式开关（#editMode）、四场景切换（正常/空/加载/失败）、模拟保存失败开关、保存布局（primary）与恢复初始布局按钮、浏览/编辑模式徽标、「有未保存调整」徽标、画布（editing 态样式）、反馈区 role=status 齐备 | P0 | 通过 |
| S3 | README 接线：README 界面展示章节含 `./ui-demo.html` 相对链接，演示文件存在于条目目录 | P0 | 通过 |
| B1 | 浏览模式只读：默认浏览态徽标、画布无 editing 样式；pointerdown 元素不启动拖拽；开启编辑 + 正常场景才有 editing 态与拖拽 | P0 | 通过 |
| B2 | 拖拽移动与钳制：编辑态 pointerdown 后 pointermove 元素跟随指针，越界坐标被钳制在画布边界内不丢出；松手（pointerup/cancel）记「有未保存调整」并提示保存 | P0 | 通过 |
| B3 | 保存成功：保存布局写入 localStorage（各元素 x/y + savedAt），dirty 清除、徽标隐藏，反馈区提示成功与写入时间，不报错 | P0 | 通过 |
| B4 | 保存失败不谎报：勾选模拟失败 → 失败提示、localStorage 不写入、保存按钮恢复可重试；localStorage 真实抛异常（QuotaExceeded 等）同口径报错不显示成功 | P0 | 通过 |
| B5 | 刷新恢复：启动时从 localStorage 恢复已保存位置并提示保存时间；数据损坏时忽略按初始布局演示（不崩） | P0 | 通过 |
| B6 | 恢复初始布局：清空 localStorage、元素回到初始位置、dirty 清除并提示；未保存调整一并丢弃 | P0 | 通过 |
| B7 | 场景状态切换：空态无元素且保存/拖拽禁用；加载场景显示加载提示并可模拟完成；失败场景提供重试回到正常；场景往返后「有未保存调整」标记不丢失（实现轮修正：切场景不再误清 dirty） | P0 | 通过 |
| B8 | 存储不可用降级：localStorage 抛异常时启动/重置按初始布局演示，不抛错中断 | P1 | 通过 |
