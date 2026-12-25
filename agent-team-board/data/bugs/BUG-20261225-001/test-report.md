# 测试报告 — BUG-20261225-001 合回复验批量筛选调用的结果参数与文件格式均与 atb-lintest 实际契约不符，批量调用总被拒绝并回退逐方法

- 时间：2026-12-25T04:37:13.470Z
- 执行者：worker-w1x7q
- 测试框架：node --test（litenvi-node v2：lint + 本单关联用例）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-001
- 上报时工作区 HEAD：5167a958ea34321a24cfe3ebef06d33952107edd

批量调用实参与结构化结果消费对齐 atb-lintest 真实契约（--result-json + 对象协议），修复批量调用被拒回退逐方法；引入来源 REQ-20261224-005

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-25T04:49:25.490Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-001 · 66e70dbc58f4c218da1d527bd43eea4fbf6f63c3 · `npm run lint` · 通过（退出码 0）
- 2026-12-25T04:51:21.553Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-001 · 66e70dbc58f4c218da1d527bd43eea4fbf6f63c3 · `node --test --test-name-pattern ^(?:SC-01 批量调用带插件真实的 --result-json 实参且无旧参数名|SC-02 真实协议结构化结果逐方法核对后放行且无零匹配补记|SC-03 真实协议 failed 记录阻断合回并分类断言失败|SC-04 not-found 记录只对涉事方法报告并阻断不回退|SC-05 数组形态结果文件判损坏阻断且不回退逐方法|SC-06 旧插件拒绝 --result-json 回退逐方法路径并留痕)$ scripts/tests/bin/tasks/swift-batch-closeout-bug-20261225-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 批量调用带插件真实的 --result-json 实参且无旧参数名
ok 2 - SC-02 真实协议结构化结果逐方法核对后放行且无零匹配补记
ok 3 - SC-03 真实协议 failed 记录阻断合回并分类断言失败
ok 4 - SC-04 not-found 记录只对涉事方法报告并阻断不回退
ok 5 - SC-05 数组形态结果文件判损坏阻断且不回退逐方法
ok 6 - SC-06 旧插件拒绝 --result-json 回退逐方法路径并留痕
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-25T04:51:23.831Z · /Users/adichou/Documents/src/agent-team-board · 4c16099b2e7d81709553cee3277a78ac97461800 · `node --test --test-name-pattern ^(?:SC-01 批量调用带插件真实的 --result-json 实参且无旧参数名|SC-02 真实协议结构化结果逐方法核对后放行且无零匹配补记|SC-03 真实协议 failed 记录阻断合回并分类断言失败|SC-04 not-found 记录只对涉事方法报告并阻断不回退|SC-05 数组形态结果文件判损坏阻断且不回退逐方法|SC-06 旧插件拒绝 --result-json 回退逐方法路径并留痕)$ scripts/tests/bin/tasks/swift-batch-closeout-bug-20261225-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 批量调用带插件真实的 --result-json 实参且无旧参数名
ok 2 - SC-02 真实协议结构化结果逐方法核对后放行且无零匹配补记
ok 3 - SC-03 真实协议 failed 记录阻断合回并分类断言失败
ok 4 - SC-04 not-found 记录只对涉事方法报告并阻断不回退
ok 5 - SC-05 数组形态结果文件判损坏阻断且不回退逐方法
ok 6 - SC-06 旧插件拒绝 --result-json 回退逐方法路径并留痕
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261225-001/1798174038959-c530d69b`。
