# BUG-20261221-009 被识别为 TypeScript 但测试是 .mjs 的项目：分析阶段登记不了红灯用例，无红灯声明又与编号规格映射互斥

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-21T02:08:13.342Z

## 现象

项目 package.json 带 typescript 依赖但没有 atb.language 声明时，atb 把项目识别为 Node.js + TypeScript。此时分析阶段新登记的 .mjs 用例被 refine done 以「项目识别为 TypeScript」拒绝；--no-red-tests 又禁止用例引用块，与「每项编号规格须有引用」的映射核对互斥。两条 done 路线都走不通，分析只能挂起等人工定夺。这正好卡住「把项目语言声明为 JS」这类需求自身。

## 复现步骤

1.

## 期望行为
