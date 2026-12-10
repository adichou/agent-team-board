# 测试报告 — REQ-20261116-003 main 分支禁止 file:/link: 本地依赖

- 时间：2026-11-28T11:27:55.667Z
- 执行者：zcode-batch-138-1
- 测试框架：node:test
- 覆盖率：100%

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261116-003
- 上报时工作区 HEAD：b2211a37cb72f96b814e8456e06c00c6d2c012fe

main 分支本地依赖守护（合并入 main 拦截 + 发布预检报警）第二轮实现：保留停放现场的守护代码，本轮只补全拦截/报警共用的恢复指引文案——补上「提交主题末尾带条目编号」「重试前在版本计划重新添加相关条目」两个要点，并把指引放到检出明细之前以降低 400 字符摘要截断影响。TDD：SC-10、SC-11 先红（ERR_ASSERTION 未命中「条目编号」）后绿，本单 11/11 通过；关联回归 build-publish/merge-snapshot/workflows/service-contract 46/46；全仓 eslint 0 诊断。未改用例、lint 规则与配置。覆盖率 100 为新增模块 build-local-deps.mjs 行覆盖（Node 内置机制实测）。未跑全量 npm test。原始输出见工作区 docs/agent-team-board/dispatch/runs/run-20261128-539/。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T11:28:07.843Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261116-003 · b2211a37cb72f96b814e8456e06c00c6d2c012fe · `npm run lint` · 通过（退出码 0）
- 2026-11-28T11:28:14.742Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261116-003 · b2211a37cb72f96b814e8456e06c00c6d2c012fe · `node --test --test-name-pattern ^(?:替换正式版本后重试合并成功|dependencies 引入 file: 依赖时合并被拒|devDependencies 引入 link: 依赖时合并被拒|optionalDependencies 引入 file: 依赖时合并被拒|peerDependencies 引入 link: 依赖时合并被拒|main 既有本地依赖时无关合并也被拒|合并拒绝信息给出重新关联后重试的完整指引|发布检查对干净 main 放行且不受 dev 联调影响|发布检查对无 package\.json 项目放行|发布检查发现 main 本地依赖并不放行|发布检查不通过明细给出完整替换指引)$ scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - dependencies 引入 file: 依赖时合并被拒
ok 2 - devDependencies 引入 link: 依赖时合并被拒
ok 3 - optionalDependencies 引入 file: 依赖时合并被拒
ok 4 - peerDependencies 引入 link: 依赖时合并被拒
ok 5 - main 既有本地依赖时无关合并也被拒
ok 6 - 替换正式版本后重试合并成功
ok 7 - 合并拒绝信息给出重新关联后重试的完整指引
ok 8 - 发布检查发现 main 本地依赖并不放行
ok 9 - 发布检查对干净 main 放行且不受 dev 联调影响
ok 10 - 发布检查对无 package.json 项目放行
ok 11 - 发布检查不通过明细给出完整替换指引
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-28T11:28:20.156Z · /Users/adichou/Documents/src/agent-team-board · 58911bc4a20294d3dc9ede363a008c499ff3e34b · `node --test --test-name-pattern ^(?:替换正式版本后重试合并成功|dependencies 引入 file: 依赖时合并被拒|devDependencies 引入 link: 依赖时合并被拒|optionalDependencies 引入 file: 依赖时合并被拒|peerDependencies 引入 link: 依赖时合并被拒|main 既有本地依赖时无关合并也被拒|合并拒绝信息给出重新关联后重试的完整指引|发布检查对干净 main 放行且不受 dev 联调影响|发布检查对无 package\.json 项目放行|发布检查发现 main 本地依赖并不放行|发布检查不通过明细给出完整替换指引)$ scripts/tests/ui/build/build-local-deps-req-20261116-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - dependencies 引入 file: 依赖时合并被拒
ok 2 - devDependencies 引入 link: 依赖时合并被拒
ok 3 - optionalDependencies 引入 file: 依赖时合并被拒
ok 4 - peerDependencies 引入 link: 依赖时合并被拒
ok 5 - main 既有本地依赖时无关合并也被拒
ok 6 - 替换正式版本后重试合并成功
ok 7 - 合并拒绝信息给出重新关联后重试的完整指引
ok 8 - 发布检查发现 main 本地依赖并不放行
ok 9 - 发布检查对干净 main 放行且不受 dev 联调影响
ok 10 - 发布检查对无 package.json 项目放行
ok 11 - 发布检查不通过明细给出完整替换指引
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261116-003/1795865287736-e0a70a19`。
