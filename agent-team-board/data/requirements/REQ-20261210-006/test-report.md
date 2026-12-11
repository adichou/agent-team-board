# 测试报告 — REQ-20261210-006 官网配置页面下线

- 时间：2026-12-11T01:33:55.110Z
- 执行者：dev-loop
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-006
- 上报时工作区 HEAD：77310771fbe3f82795c0ceec88b2023333e90a7b

设置页官网配置分区下线（减法）：左栏收敛为任务流程/上架目标/Git工作流/数据布局四入口，官网面板、字段、文案与前端接线（homepageRepo.mjs、官网读写/保存通道、atb:publish-settings 残留监听）移除；/api/build-publish/config 打开设置页仅剩上架目标一次读取，历史 build-publish.json 官网字段原样保留，上架目标分区行为不变。验证：npm run lint 0 错 0 警（退出码 0）；本单关联 5 个用例文件 34/34 绿（新增 3 + 修订 9 + 未修订回归）。SC-SETTINGS-LAYOUT-01 按再分析修订口径（草稿断言先于单选操作、单选草稿模型承载重绘回显）复跑通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-11T01:34:00.393Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-006 · 77310771fbe3f82795c0ceec88b2023333e90a7b · `npm run lint` · 通过（退出码 0）
- 2026-12-11T01:35:34.293Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-006 · 77310771fbe3f82795c0ceec88b2023333e90a7b · `node --test --test-name-pattern ^(?:HP-OFFLINE-01 设置页四类分区且无官网入口|HP-OFFLINE-02 设置页不再读写官网配置且历史数据保留|HP-OFFLINE-03 读取失败只落上架目标分区且恢复零写入)$ scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - HP-OFFLINE-01 设置页四类分区且无官网入口
ok 2 - HP-OFFLINE-02 设置页不再读写官网配置且历史数据保留
ok 3 - HP-OFFLINE-03 读取失败只落上架目标分区且恢复零写入
````

- 2026-12-11T01:35:36.330Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-006 · 77310771fbe3f82795c0ceec88b2023333e90a7b · `node --test --test-name-pattern ^(?:SC-SETTINGS-LAYOUT-01 面板切换保留未保存输入|SC-SETTINGS-LAYOUT-04 任务设置加载失败仍可重试与切换)$ scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SETTINGS-LAYOUT-01 面板切换保留未保存输入
ok 2 - SC-SETTINGS-LAYOUT-04 任务设置加载失败仍可重试与切换
````

- 2026-12-11T01:35:37.783Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-006 · 77310771fbe3f82795c0ceec88b2023333e90a7b · `node --test --test-name-pattern ^(?:SC-RT-01 上架目标面板真实读取并回显当前项目配置|SC-RT-04 无配置文件时读取回默认不涉及且不报错|SC-RT-05 读取故障持续时反复重新读取保持失败态且解除后恢复|SC-RT-10 同项目重入设置后迟到的读取失败不覆盖新结果)$ scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-RT-01 上架目标面板真实读取并回显当前项目配置
ok 2 - SC-RT-04 无配置文件时读取回默认不涉及且不报错
ok 3 - SC-RT-05 读取故障持续时反复重新读取保持失败态且解除后恢复
ok 4 - SC-RT-10 同项目重入设置后迟到的读取失败不覆盖新结果
````

- 2026-12-11T01:35:40.078Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-006 · 77310771fbe3f82795c0ceec88b2023333e90a7b · `node --test --test-name-pattern ^(?:SC-SETTING-17 配置加载资格与目标单飞|SC-SETTING-18 配置读取保存迟到成功与错误矩阵)$ scripts/tests/ui/setting/settings.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SETTING-17 配置加载资格与目标单飞
ok 2 - SC-SETTING-18 配置读取保存迟到成功与错误矩阵
````

- 2026-12-11T01:35:43.295Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-006 · 77310771fbe3f82795c0ceec88b2023333e90a7b · `node --test --test-name-pattern ^(?:SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑)$ scripts/tests/ui/setting/settings-target-project-isolation.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-11T01:35:45.093Z · /Users/adichou/Documents/src/agent-team-board · 1bed913364ae2539cecda8ef7a69d75df4476e5f · `node --test --test-name-pattern ^(?:HP-OFFLINE-01 设置页四类分区且无官网入口|HP-OFFLINE-02 设置页不再读写官网配置且历史数据保留|HP-OFFLINE-03 读取失败只落上架目标分区且恢复零写入)$ scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - HP-OFFLINE-01 设置页四类分区且无官网入口
ok 2 - HP-OFFLINE-02 设置页不再读写官网配置且历史数据保留
ok 3 - HP-OFFLINE-03 读取失败只落上架目标分区且恢复零写入
````

- 2026-12-11T01:35:46.869Z · /Users/adichou/Documents/src/agent-team-board · 1bed913364ae2539cecda8ef7a69d75df4476e5f · `node --test --test-name-pattern ^(?:SC-SETTINGS-LAYOUT-01 面板切换保留未保存输入|SC-SETTINGS-LAYOUT-04 任务设置加载失败仍可重试与切换)$ scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SETTINGS-LAYOUT-01 面板切换保留未保存输入
ok 2 - SC-SETTINGS-LAYOUT-04 任务设置加载失败仍可重试与切换
````

- 2026-12-11T01:35:48.352Z · /Users/adichou/Documents/src/agent-team-board · 1bed913364ae2539cecda8ef7a69d75df4476e5f · `node --test --test-name-pattern ^(?:SC-RT-01 上架目标面板真实读取并回显当前项目配置|SC-RT-04 无配置文件时读取回默认不涉及且不报错|SC-RT-05 读取故障持续时反复重新读取保持失败态且解除后恢复|SC-RT-10 同项目重入设置后迟到的读取失败不覆盖新结果)$ scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-RT-01 上架目标面板真实读取并回显当前项目配置
ok 2 - SC-RT-04 无配置文件时读取回默认不涉及且不报错
ok 3 - SC-RT-05 读取故障持续时反复重新读取保持失败态且解除后恢复
ok 4 - SC-RT-10 同项目重入设置后迟到的读取失败不覆盖新结果
````

- 2026-12-11T01:35:50.556Z · /Users/adichou/Documents/src/agent-team-board · 1bed913364ae2539cecda8ef7a69d75df4476e5f · `node --test --test-name-pattern ^(?:SC-SETTING-17 配置加载资格与目标单飞|SC-SETTING-18 配置读取保存迟到成功与错误矩阵)$ scripts/tests/ui/setting/settings.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SETTING-17 配置加载资格与目标单飞
ok 2 - SC-SETTING-18 配置读取保存迟到成功与错误矩阵
````

- 2026-12-11T01:35:53.737Z · /Users/adichou/Documents/src/agent-team-board · 1bed913364ae2539cecda8ef7a69d75df4476e5f · `node --test --test-name-pattern ^(?:SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑)$ scripts/tests/ui/setting/settings-target-project-isolation.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SETTING-TARGET-01 保存中切项目后目标可独立编辑
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261210-006/1796952840275-fbf557ed`。
