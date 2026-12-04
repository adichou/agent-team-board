# BUG-20261204-010 设置页上架目标分区读取与保存全部不可用（release 域被删后残留调用）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-04T14:25:36.343Z

## 现象

设置页「上架目标」分区打开后永远停在禁用态：读取报「上架目标读取失败：Cannot read properties of undefined」、保存按钮不可用。原因：REQ-20261201-005（提交 3d417870）删除了 scripts/web/actions/release.mjs（发布域 action）并从 bridge.mjs 摘除挂载，但 actions/settings.mjs 第 142、281 行仍调用 window.ATBActions.release.fetchPublishConfig / savePublishConfig——window.ATBActions.release 已不存在，读取与保存请求根本发不出去。影响：上架目标设置功能完全不可用（SC-SETTING-04/05/17/18、SC-SETTING-TARGET-01、SC-SETTINGS-LAYOUT-02 等已登记用例失败）。修复建议：恢复 release.mjs 里的两个薄壳（fetchPublishConfig/savePublishConfig，均是对 /api/build-publish/config 的 GET/POST）并把 release 域重新挂回 bridge.mjs，或把这两个调用改为直接走项目内既有 fetch 通道。

## 复现步骤

1.

## 期望行为
