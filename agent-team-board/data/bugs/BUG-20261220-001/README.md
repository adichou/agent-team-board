# BUG-20261220-001 017 技术栈一致性门槛按 package.json typescript 依赖把本仓识别为 TS 项目，合回后全量测试 50 例既有 .mjs 用例红灯

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-19T17:23:28.682Z

## 现象

BUG-20261217-017 合回 dev（提交 699de86e）后合回全量测试真实失败：scripts/lib/refine-verification.mjs f_references 的 TS 项目门槛（i_getLanguages(root) 含 ts 即拒 .js/.mjs/.cjs 引用）因本仓 package.json 自 REQ-20261216-009 起声明 typescript 依赖而把本仓误判为 TS 项目，50 个既有用例红灯（44 例直接被门槛拒绝、6 例 refine done/分析入库流在引用解析阶段被拒走不到被测步骤）；实现符合已确认规格，属规格与本仓现实（数千 .mjs 用例的纯 Node 仓）冲突，为生产回归——本仓今后任何 .mjs 用例登记都会在收口被拒。候选方案（需人工决策）：① 移除本仓 package.json 的 typescript 依赖；② 修订 017 判定口径：引用文件语言命中 i_getLanguages 集合即放行；③ 改 TS 识别依据为 tsconfig.json 存在性。证据：agent-team-board/runtime/dispatch/fulltest-2026-12-19T17-21-40-315Z.log 与 fulltest-disposition-run-20261220-0200.md

## 复现步骤

1.

## 期望行为
