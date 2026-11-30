# BUG-20261201-002 UI 契约用例 W1c 失败：发布版 app.js 含 i18n 标识注释，违反翻译层与应用脚本解耦约束

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-30T19:38:52.497Z

## 现象

现象：scripts/tests/ui/i18n/i18n-wiring.test.mjs 的 W1c「app.js 不引用 i18n 机制」在当前 dev 上失败（node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs，1 fail）。复现：该用例从真实页面服务读取 /app.js 源码并断言不含 /i18n/i 标识；scripts/web/app.js 中「// 每个计数独立成行（与 i18n 动态词条一一对应）」注释命中该标识（app.js 4514 行附近），断言 doesNotMatch(/i18n/i) 失败。预期：app.js 保持零 i18n 引用（含注释措辞），运行时翻译层完全外置于 i18n.js；界面注释需指涉翻译词条时应改用不含该标识的措辞。影响：i18n 相关回归用例在 dev 持续红灯，掩盖真实的双语同步回归。备注：批量实施 REQ-20261130-005 期间按「新问题按 /bug 登记」登记，未填引入来源；失败与本单改动无关（改动前 HEAD 已含该注释且用例已红）。

## 复现步骤

1.

## 期望行为
