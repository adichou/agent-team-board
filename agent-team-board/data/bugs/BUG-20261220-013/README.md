# BUG-20261220-013 清单对比默认规则识别不到真正的命令入口 scripts/atb.mjs：bin/atb 只是 Shell 包装器，默认规则不会顺着它往下追

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-20T10:58:05.658Z

## 现象

版本计划「清单对比」里，package.json 的 bin 指向 bin/atb（Shell 包装器），默认规则只把 bin/main/exports 直接指向的文件算公开接口，所以真正入口 scripts/atb.mjs 不会默认出现在「公开接口变更」，只能在页面上手动补充（带「补充」标记）。曾考虑把 bin 直接改指向 scripts/atb.mjs，但这正是 BUG-20261127-001 修复前的形态，会重新引入该问题；本单先记录问题与影响面，方案待人工决策。

## 复现步骤

1.

## 期望行为
