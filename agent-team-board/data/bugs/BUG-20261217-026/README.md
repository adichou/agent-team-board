# BUG-20261217-026 看板验证子进程继承了 ATB_DIR 环境变量，带 ATB_DIR 上报时合回前验证误报关联用例失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-17T15:12:47.612Z

## 现象

合回前验证（scripts/lib/worktree-verification.mjs 的 i_closeoutCommand / f_closeoutCommandAsync）启动测试子进程时原样继承当前环境。如果上报命令本身带着 ATB_DIR（在独立工作区里执行 atb report 时必须带，因为工作区没有本地看板数据目录），被测的 CLI 和看板服务在内存夹具世界里会把板根解析到 ATB_DIR 指向的真实看板目录，夹具条目和运行账本不可见，于是关联用例失败（2026-12-17 REQ-20261212-004 收口实测：SC-CR-01、SC-07 两条，去掉 ATB_DIR 即全绿）。同一处已经有删除 NODE_TEST_CONTEXT 的同类清理，ATB_DIR 应一并清理。经看板面板发起的重试不带该变量，不受影响。已核实真实看板数据未被污染。引入来源：未定位（独立工作区收口验证功能的引入单待查）。

## 复现步骤

1.

## 期望行为
