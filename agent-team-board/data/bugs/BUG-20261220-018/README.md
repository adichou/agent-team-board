# BUG-20261220-018 BUG-20261220-016 新文案含「未检测到 ASC 凭据」字样，使已配置凭据场景的既有用例 SC-SETTING-18 转红

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-20T13:04:34.041Z

## 现象

合回 BUG-20261220-016 后 dev 全量测试转红：scripts/web/app.js 上架目标「各目标的具体影响」里 App Store 一行新文案末尾写了「未检测到 ASC 凭据时需先完成配置」，这句是通用说明、始终显示；而既有用例 scripts/tests/ui/setting/settings.test.mjs 的 SC-SETTING-SETTING-18 断言在「ASC 凭据已配置」场景下 .release-target 区域不包含「未检测到 ASC 凭据」（凭据缺失警告只在缺凭据时出现）。全量日志：agent-team-board/runtime/dispatch/fulltest-2026-12-20T13-02-54-728Z.log（首轮失败、重跑 2 轮仍失败）。修复方向：改写该句避免出现该字样（不改既有用例断言），并补一条「已配置凭据时区域不含该字样」的本单用例。

## 复现步骤

1.

## 期望行为
