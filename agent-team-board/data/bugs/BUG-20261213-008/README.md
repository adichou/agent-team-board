# BUG-20261213-008 全量测试回归：发布预检「依赖版本是否存在」在既有用例未 mock 时真实查询 npm，致 REQ-20261116-003「干净 main 放行」断言失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-13T13:53:13.234Z

## 现象

dev d608cd92（合回 BUG-20261212-004 与 REQ-202613-004 后）全量测试及单独复跑均稳定失败：scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs 的「发布检查对干净 main 放行且不受 dev 联调影响」（15 例 1 败），报「依赖版本是否存在：1 个变更依赖在 npm 仓库找不到：devDependencies/eslint（9.39.4）」；上一轮 5f727854 全量该用例通过。事实：eslint@9.39.4 在 npm 真实存在（本机 shell 与 npm exec 上下文 npm view 均返回 9.39.4，registry 为 http://registry.npm.taobao.org/），但测试进程内该查询返回 E404 形态错误被 REQ-202613-004 实现按「版本不存在」拦截（build-publish.mjs f_npmView 在 lite 测试世界项目根执行、既有用例只 mock git 未 mock npm 查询）。定性：REQ-202613-004 新增的网络查询检查项改变了发布预检行为，与既有用例「干净 main 放行、环境无网络查询」假设冲突；具体 E404 来源（npm_config_* 注入、镜像同步状态、lite 环境下 execFile 行为）待分析定位。候选引入来源：REQ-20261213-004。日志：agent-team-board/runtime/dispatch/fulltest-2026-12-13T13-50-04-582Z.log

## 复现步骤

1.

## 期望行为
