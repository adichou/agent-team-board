# 测试报告 — REQ-20261213-005 检视报告将 JSON、YAML 和 TOML 文件纳入配置变更

- 时间：2026-12-13T18:04:23.177Z
- 执行者：req-20261213-005
- 测试框架：Node.js（litenvi-node v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261213-005
- 上报时工作区 HEAD：dcbcc9ba88de41b76367961f86d375d48287dc28

检视报告将 JSON/YAML/YML/TOML（小写后缀、任意目录）归入配置变更：聚合与逐笔两条分类路径各加同一后缀判定（scripts/lib/case-dev-changes.mjs），优先级保持在依赖明细、既有配置识别、测试、条目文档与看板数据排除之后；弹层文件行改为显示完整路径（scripts/web/app.js）满足逐笔清单可见路径。验证：npm run lint 通过；本单关联用例 4/4 通过（config-classify-req-20261213-005），共用弹层与检视报告的既有用例 7 文件 36/36 通过。未引入新开源库。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-13T18:27:30.542Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261213-005 · dcbcc9ba88de41b76367961f86d375d48287dc28 · `npm run lint` · 通过（退出码 0）
- 2026-12-13T18:29:09.260Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261213-005 · dcbcc9ba88de41b76367961f86d375d48287dc28 · `node --test --test-name-pattern ^(?:SC-01 四种扩展名新增进配置变更（汇总与逐笔）|SC-02 JSON 修改与 TOML 删除同进配置变更|SC-03 现有配置识别与 package\.json 检查保留|SC-04 看板数据目录与未提交文件不进配置变更)$ scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 四种扩展名新增进配置变更（汇总与逐笔）
ok 2 - SC-02 JSON 修改与 TOML 删除同进配置变更
ok 3 - SC-03 现有配置识别与 package.json 检查保留
ok 4 - SC-04 看板数据目录与未提交文件不进配置变更
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-13T18:29:11.922Z · /Users/adichou/Documents/src/agent-team-board · a03d12f1b079dc03d331f9559e305399a9e42b6c · `node --test --test-name-pattern ^(?:SC-01 四种扩展名新增进配置变更（汇总与逐笔）|SC-02 JSON 修改与 TOML 删除同进配置变更|SC-03 现有配置识别与 package\.json 检查保留|SC-04 看板数据目录与未提交文件不进配置变更)$ scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 四种扩展名新增进配置变更（汇总与逐笔）
ok 2 - SC-02 JSON 修改与 TOML 删除同进配置变更
ok 3 - SC-03 现有配置识别与 package.json 检查保留
ok 4 - SC-04 看板数据目录与未提交文件不进配置变更
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261213-005/1797186450478-ca2dfce7`。
