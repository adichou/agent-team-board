# 测试报告 — REQ-20261106-003 版本发布时，针对jis 项目，在 main 分支将 package.json 中的依赖引用从本地改为 npm 版本

- 时间：2026-12-09T18:03:17.073Z
- 执行者：REQ-20261208-001
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261106-003
- 上报时工作区 HEAD：d86c733ca9415a7387593e84c8a100bcc26689fe

按第二轮规格落地唯一依赖写法：清单两生态依赖改 1.0.0，--save-exact 逐包重装（镜像缺版按 SPEC-04 单次用官方源）锁文件换 registry 条目，登记键重写五部分；零代码改动、未新增用例，本单 5 例与整文件 7 例全绿、npm run lint 退出 0。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-10T05:07:08.122Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261106-003 · 836e3d86e3f2918cde57aab3f7a03a8a6de1b6ca · `npm run lint` · 通过（退出码 0）
- 2026-12-10T05:08:47.626Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261106-003 · 836e3d86e3f2918cde57aab3f7a03a8a6de1b6ca · `node --test --test-name-pattern ^(?:清单生态依赖只写 npm 精确正式版本|锁文件没有本地链接残留且与清单一致|清单登记键含五部分约定内容|清单登记与真实依赖字段保持一致|清单登记键写明本地开发链接方法与注意事项)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - 清单生态依赖只写 npm 精确正式版本
ok 2 - 锁文件没有本地链接残留且与清单一致
ok 3 - 清单登记键含五部分约定内容
ok 4 - 清单登记与真实依赖字段保持一致
ok 5 - 清单登记键写明本地开发链接方法与注意事项
````


## 合回后复验

- 2026-12-10T05:08:48.053Z · /Users/adichou/Documents/src/agent-team-board · 409b9b80d2d6b205c318da6d04215747ce6a0542 · `npm install` · 通过（退出码 0）

- 2026-12-10T05:08:48.626Z · /Users/adichou/Documents/src/agent-team-board · 409b9b80d2d6b205c318da6d04215747ce6a0542 · `node --test --test-name-pattern ^(?:清单生态依赖只写 npm 精确正式版本|锁文件没有本地链接残留且与清单一致|清单登记键含五部分约定内容|清单登记与真实依赖字段保持一致|清单登记键写明本地开发链接方法与注意事项)$ scripts/tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - 清单生态依赖只写 npm 精确正式版本
ok 2 - 锁文件没有本地链接残留且与清单一致
ok 3 - 清单登记键含五部分约定内容
ok 4 - 清单登记与真实依赖字段保持一致
ok 5 - 清单登记键写明本地开发链接方法与注意事项
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261106-003/1796879228013-e30f17f3`。
