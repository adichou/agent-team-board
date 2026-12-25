# BUG-20261225-005 守卫夹具拷贝清单缺 project-dirs-store 与 config-scope，全量测试 29 例守卫拦截用例红灯

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25T05:13:31.201Z

## 现象

REQ-20261221-004（4a31c4a9b）给 commit-store.mjs 新增 project-dirs-store 导入后未同步 scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES，守卫副本在夹具世界启动即失败、宿主按钩子失败放行，拦截类用例整体失真；全量测试红灯 4→34 的主簇

## 复现步骤

1.

## 期望行为
