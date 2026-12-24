# 测试报告 — BUG-20261224-005 dev 全量测试红灯从 2 例涨到 75 例：守卫与钩子拦截类用例大面积失败

- 时间：2026-12-24T07:45:08.216Z
- 执行者：zcode-dev-red-restore
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005
- 上报时工作区 HEAD：f72dd17fe43eb793d7ca52839c197e09f29d21a8

A 族修 scripts/tests/lib/installed-atb.mjs i_dependencyRoot：弃用 import.meta.resolve 向上推两级，改自源码根逐级向上找装有声明依赖的 node_modules（本地链接布局下原推导落到仓外目录致守卫副本 ERR_MODULE_NOT_FOUND、钩子按放行，61 例失真）；B 族补 5 个 refine 核验测试内嵌样例的「输入：」「预期：」注释（13 例）。mock-agent 仅对齐注释。引入来源：A 族 BUG-20261221-012；B 族 REQ-20261215-005 / REQ-20261215-007。验证：npm 与本地链接两种布局 lint 0 错误 0 警告、本单关联用例（A16 文件 86 例 + B5 文件 47 例 + 配置守护 41 例）全绿、SC-01 从红（actual 'src'）转绿；工作区全量 npm test：本地链接布局 2555 例 0 失败退出码 0，npm 布局 2556 例 4 失败均不属本单（serve 慢加载与性能门禁 2 例单跑转绿属负载敏感，REQ-20261215-007 SC-01/02 为 npm 1.3.0 发布版插件缺未发布行为所致、dev 链接布局绿）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-24T07:45:09.177Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `npm run lint` · 通过（退出码 0）
- 2026-12-24T07:49:24.078Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:依赖根推导正确时守卫夹具在本地链接布局下仍拦截状态直写)$ scripts/tests/bin/agent/guard-fixture-dep-root-bug-20261224-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 依赖根推导正确时守卫夹具在本地链接布局下仍拦截状态直写
````

- 2026-12-24T07:49:24.332Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:SC-01 业务项目工作区内持锁合规提交根目录文档放行|SC-02 工作区内子目录文档与 SKILL 文档按位置放行|SC-03 工作区内配置文件放行、疑似密钥文件强制排除|SC-04 业务项目主仓文档合规提交放行|SC-05 拦截提示写明文档与配置的提交通道)$ scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 业务项目工作区内持锁合规提交根目录文档放行
ok 2 - SC-02 工作区内子目录文档与 SKILL 文档按位置放行
ok 3 - SC-03 工作区内配置文件放行、疑似密钥文件强制排除
ok 4 - SC-04 业务项目主仓文档合规提交放行
ok 5 - SC-05 拦截提示写明文档与配置的提交通道
````

- 2026-12-24T07:49:25.218Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:SC-01 Git 提交拦截说明全文没有条目编号且通道指引完整)$ scripts/tests/bin/agent/commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 Git 提交拦截说明全文没有条目编号且通道指引完整
````

- 2026-12-24T07:49:25.432Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:状态文件未播种时新建状态文件被拦截且不落盘)$ scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 状态文件未播种时新建状态文件被拦截且不落盘
````

- 2026-12-24T07:49:25.669Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:守卫夹具按拷贝清单装配后可加载并拦截状态直写)$ scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 守卫夹具按拷贝清单装配后可加载并拦截状态直写
````

- 2026-12-24T07:49:25.899Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:夹具副本库模块真实加载且装配的世界按守卫裁决拦截直写|夹具世界 apply_patch 改写状态文件被拦截且不冒补丁解析错误)$ scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - 夹具副本库模块真实加载且装配的世界按守卫裁决拦截直写
ok 2 - 夹具世界 apply_patch 改写状态文件被拦截且不冒补丁解析错误
````

- 2026-12-24T07:49:26.134Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:S10 Agent apply_patch 触碰状态文件被拦截（patch 目标解析）|S6 Agent Bash 流程外裸 git commit 被拦截|S7 Agent exec_command 流程外裸 git commit 等价拦截|S8 Agent exec_command atb status accepted（人工专属）被拦截)$ scripts/tests/bin/agent/hooks.test.mjs` · 通过（退出码 0）

````text
ok 1 - S6 Agent Bash 流程外裸 git commit 被拦截
ok 2 - S7 Agent exec_command 流程外裸 git commit 等价拦截
ok 3 - S8 Agent exec_command atb status accepted（人工专属）被拦截
ok 4 - S10 Agent apply_patch 触碰状态文件被拦截（patch 目标解析）
````

- 2026-12-24T07:49:26.366Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:Codex 宿主的命令型工具按守卫结论拦截或放行|Codex 宿主按 command 型配置拦截状态补丁)$ scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - Codex 宿主按 command 型配置拦截状态补丁
ok 2 - Codex 宿主的命令型工具按守卫结论拦截或放行
````

- 2026-12-24T07:49:26.878Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:SPEC-17-01 Agent 执行 atb status merged 被守卫拦截|SPEC-17-02 Agent 调状态接口置已合入被守卫拦截)$ scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-17-01 Agent 执行 atb status merged 被守卫拦截
ok 2 - SPEC-17-02 Agent 调状态接口置已合入被守卫拦截
````

- 2026-12-24T07:49:27.175Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行|SC-07 Agent Edit 直写条目状态文件等价拦截|SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截|SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘)$ scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行
ok 2 - SC-07 Agent Edit 直写条目状态文件等价拦截
ok 3 - SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截
ok 4 - SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘
````

- 2026-12-24T07:49:27.837Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:SC-01 主仓无锁修改新增产品文档放行|SC-02 工作区内产品文档无锁修改放行|SC-04 主仓通道②接受产品文档全集合规提交|SC-05 工作区提交产品文档的条目锁条件与清单外文档拦截)$ scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 主仓无锁修改新增产品文档放行
ok 2 - SC-02 工作区内产品文档无锁修改放行
ok 3 - SC-04 主仓通道②接受产品文档全集合规提交
ok 4 - SC-05 工作区提交产品文档的条目锁条件与清单外文档拦截
````

- 2026-12-24T07:49:28.612Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:SC-01 停放后 cd 进工作区再用相对路径重定向写源码应被拦截|SC-02 停放后分号分隔的 cd 加 sed 原地改写相对路径源码应被拦截|SC-03 停放后 cd 进工作区再用 tee 写相对路径源码应被拦截|SC-04 停放后 cd 进工作区再用 cp 覆盖相对路径源码应被拦截)$ scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 停放后 cd 进工作区再用相对路径重定向写源码应被拦截
ok 2 - SC-02 停放后分号分隔的 cd 加 sed 原地改写相对路径源码应被拦截
ok 3 - SC-03 停放后 cd 进工作区再用 tee 写相对路径源码应被拦截
ok 4 - SC-04 停放后 cd 进工作区再用 cp 覆盖相对路径源码应被拦截
````

- 2026-12-24T07:49:29.376Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:SC-25 工作区里没有该条目的认领锁时，写源码被拦截|SC-26 工作区的分支不是 dev/main，也不豁免|SC-27 持有该条目的认领锁时，工作区里的源码写入放行|SC-28 只有别的条目的认领锁时，仍然拦截|SC-29 用 Bash 改写工作区里的源码，同样拦截|SC-50 安装版守卫保护源码仓库的条目工作区)$ scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-27 持有该条目的认领锁时，工作区里的源码写入放行
ok 2 - SC-25 工作区里没有该条目的认领锁时，写源码被拦截
ok 3 - SC-26 工作区的分支不是 dev/main，也不豁免
ok 4 - SC-28 只有别的条目的认领锁时，仍然拦截
ok 5 - SC-29 用 Bash 改写工作区里的源码，同样拦截
ok 6 - SC-50 安装版守卫保护源码仓库的条目工作区
````

- 2026-12-24T07:49:30.273Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:护栏：内联代码含写文件调用仍保守拦截|护栏：重定向到真实文件仍拦截，源码外目标不受影响|SC-01 带 2>&1 的只读测试命令在主仓会话下放行|SC-02 cd 进工作区后带 2>&1 的只读测试命令放行|SC-03 npm --prefix 工作区跑测试带 2>&1 放行|SC-04 绝对路径列运行目录带 2>&1 放行|SC-05 2>&1 与 1>&2 并存的只读测试命令放行|SC-06 只读内联脚本带源码路径放行|护栏：sed -i、tee、rm、cp、perl -pi 写主仓源码仍拦截)$ scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 带 2>&1 的只读测试命令在主仓会话下放行
ok 2 - SC-02 cd 进工作区后带 2>&1 的只读测试命令放行
ok 3 - SC-03 npm --prefix 工作区跑测试带 2>&1 放行
ok 4 - SC-04 绝对路径列运行目录带 2>&1 放行
ok 5 - SC-05 2>&1 与 1>&2 并存的只读测试命令放行
ok 6 - SC-06 只读内联脚本带源码路径放行
ok 7 - 护栏：重定向到真实文件仍拦截，源码外目标不受影响
ok 8 - 护栏：sed -i、tee、rm、cp、perl -pi 写主仓源码仍拦截
ok 9 - 护栏：内联代码含写文件调用仍保守拦截
````

- 2026-12-24T07:49:30.680Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:护栏：非在途工作区不触发主仓拦截，看板数据、根发布文档与工作区写入不受影响|SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径|SC-02 多个带工作区的在途条目并存时，拦截提示列出全部条目与工作区路径|SC-03 有带独立工作区的在途条目时，用 Bash 往主仓写源码同样被拦下)$ scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径
ok 2 - SC-02 多个带工作区的在途条目并存时，拦截提示列出全部条目与工作区路径
ok 3 - SC-03 有带独立工作区的在途条目时，用 Bash 往主仓写源码同样被拦下
ok 4 - 护栏：非在途工作区不触发主仓拦截，看板数据、根发布文档与工作区写入不受影响
````

- 2026-12-24T07:49:31.491Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:SC-07 再次分析时领取前已登记的用例不再要求红灯|SC-17 释放后重领仍执行上一轮尚未核验的登记)$ scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 再次分析时领取前已登记的用例不再要求红灯
ok 2 - SC-17 释放后重领仍执行上一轮尚未核验的登记
````

- 2026-12-24T07:49:32.843Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:SC-01 规格映射退回提示除条目号外全文没有单号且指明修法)$ scripts/tests/bin/tasks/refine-done-reject-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 规格映射退回提示除条目号外全文没有单号且指明修法
````

- 2026-12-24T07:49:34.082Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:SC-01 成功完成之后只留下旧格式失败记录时既有登记不再被要求红灯|SC-02 从未记过清单时旧格式记录不作为续接基准|SC-03 旧格式记录不盖过更早那轮带清单的未完成运行|SC-04 回退之后本轮新登记的绿用例仍被拒绝)$ scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 成功完成之后只留下旧格式失败记录时既有登记不再被要求红灯
ok 2 - SC-02 从未记过清单时旧格式记录不作为续接基准
ok 3 - SC-03 旧格式记录不盖过更早那轮带清单的未完成运行
ok 4 - SC-04 回退之后本轮新登记的绿用例仍被拒绝
````

- 2026-12-24T07:49:35.434Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:SC-02 不一致退回后使用新提交复核)$ scripts/tests/bin/tasks/refine-spec-baseline-req-20261201-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 不一致退回后使用新提交复核
````

- 2026-12-24T07:49:36.621Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261224-005 · f72dd17fe43eb793d7ca52839c197e09f29d21a8 · `node --test --test-name-pattern ^(?:1\.1 条目既有说明块又有引用块时分析回执照常通过|1\.4 只有引用块没有说明块时分析回执被拦并写明被复用用例|2\.1a 无编号规格的 Bug 条目分析回执不受影响|2\.2 分析回执被拦后原 RUN-ID 修正重报成功|4\.1b 四项核对全过时分析回执照常通过)$ scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - 1.1 条目既有说明块又有引用块时分析回执照常通过
ok 2 - 1.4 只有引用块没有说明块时分析回执被拦并写明被复用用例
ok 3 - 2.1a 无编号规格的 Bug 条目分析回执不受影响
ok 4 - 2.2 分析回执被拦后原 RUN-ID 修正重报成功
ok 5 - 4.1b 四项核对全过时分析回执照常通过
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-24T07:49:38.943Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:依赖根推导正确时守卫夹具在本地链接布局下仍拦截状态直写)$ scripts/tests/bin/agent/guard-fixture-dep-root-bug-20261224-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 依赖根推导正确时守卫夹具在本地链接布局下仍拦截状态直写
````

- 2026-12-24T07:49:39.201Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:SC-01 业务项目工作区内持锁合规提交根目录文档放行|SC-02 工作区内子目录文档与 SKILL 文档按位置放行|SC-03 工作区内配置文件放行、疑似密钥文件强制排除|SC-04 业务项目主仓文档合规提交放行|SC-05 拦截提示写明文档与配置的提交通道)$ scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 业务项目工作区内持锁合规提交根目录文档放行
ok 2 - SC-02 工作区内子目录文档与 SKILL 文档按位置放行
ok 3 - SC-03 工作区内配置文件放行、疑似密钥文件强制排除
ok 4 - SC-04 业务项目主仓文档合规提交放行
ok 5 - SC-05 拦截提示写明文档与配置的提交通道
````

- 2026-12-24T07:49:40.083Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:SC-01 Git 提交拦截说明全文没有条目编号且通道指引完整)$ scripts/tests/bin/agent/commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 Git 提交拦截说明全文没有条目编号且通道指引完整
````

- 2026-12-24T07:49:40.294Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:状态文件未播种时新建状态文件被拦截且不落盘)$ scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 状态文件未播种时新建状态文件被拦截且不落盘
````

- 2026-12-24T07:49:40.518Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:守卫夹具按拷贝清单装配后可加载并拦截状态直写)$ scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - 守卫夹具按拷贝清单装配后可加载并拦截状态直写
````

- 2026-12-24T07:49:40.745Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:夹具副本库模块真实加载且装配的世界按守卫裁决拦截直写|夹具世界 apply_patch 改写状态文件被拦截且不冒补丁解析错误)$ scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - 夹具副本库模块真实加载且装配的世界按守卫裁决拦截直写
ok 2 - 夹具世界 apply_patch 改写状态文件被拦截且不冒补丁解析错误
````

- 2026-12-24T07:49:40.994Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:S10 Agent apply_patch 触碰状态文件被拦截（patch 目标解析）|S6 Agent Bash 流程外裸 git commit 被拦截|S7 Agent exec_command 流程外裸 git commit 等价拦截|S8 Agent exec_command atb status accepted（人工专属）被拦截)$ scripts/tests/bin/agent/hooks.test.mjs` · 通过（退出码 0）

````text
ok 1 - S6 Agent Bash 流程外裸 git commit 被拦截
ok 2 - S7 Agent exec_command 流程外裸 git commit 等价拦截
ok 3 - S8 Agent exec_command atb status accepted（人工专属）被拦截
ok 4 - S10 Agent apply_patch 触碰状态文件被拦截（patch 目标解析）
````

- 2026-12-24T07:49:41.244Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:Codex 宿主的命令型工具按守卫结论拦截或放行|Codex 宿主按 command 型配置拦截状态补丁)$ scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - Codex 宿主按 command 型配置拦截状态补丁
ok 2 - Codex 宿主的命令型工具按守卫结论拦截或放行
````

- 2026-12-24T07:49:41.776Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:SPEC-17-01 Agent 执行 atb status merged 被守卫拦截|SPEC-17-02 Agent 调状态接口置已合入被守卫拦截)$ scripts/tests/bin/agent/merged-state-guard-req-20261215-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SPEC-17-01 Agent 执行 atb status merged 被守卫拦截
ok 2 - SPEC-17-02 Agent 调状态接口置已合入被守卫拦截
````

- 2026-12-24T07:49:41.999Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行|SC-07 Agent Edit 直写条目状态文件等价拦截|SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截|SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘)$ scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行
ok 2 - SC-07 Agent Edit 直写条目状态文件等价拦截
ok 3 - SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截
ok 4 - SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘
````

- 2026-12-24T07:49:42.598Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:SC-01 主仓无锁修改新增产品文档放行|SC-02 工作区内产品文档无锁修改放行|SC-04 主仓通道②接受产品文档全集合规提交|SC-05 工作区提交产品文档的条目锁条件与清单外文档拦截)$ scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 主仓无锁修改新增产品文档放行
ok 2 - SC-02 工作区内产品文档无锁修改放行
ok 3 - SC-04 主仓通道②接受产品文档全集合规提交
ok 4 - SC-05 工作区提交产品文档的条目锁条件与清单外文档拦截
````

- 2026-12-24T07:49:43.394Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:SC-01 停放后 cd 进工作区再用相对路径重定向写源码应被拦截|SC-02 停放后分号分隔的 cd 加 sed 原地改写相对路径源码应被拦截|SC-03 停放后 cd 进工作区再用 tee 写相对路径源码应被拦截|SC-04 停放后 cd 进工作区再用 cp 覆盖相对路径源码应被拦截)$ scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 停放后 cd 进工作区再用相对路径重定向写源码应被拦截
ok 2 - SC-02 停放后分号分隔的 cd 加 sed 原地改写相对路径源码应被拦截
ok 3 - SC-03 停放后 cd 进工作区再用 tee 写相对路径源码应被拦截
ok 4 - SC-04 停放后 cd 进工作区再用 cp 覆盖相对路径源码应被拦截
````

- 2026-12-24T07:49:44.195Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:SC-25 工作区里没有该条目的认领锁时，写源码被拦截|SC-26 工作区的分支不是 dev/main，也不豁免|SC-27 持有该条目的认领锁时，工作区里的源码写入放行|SC-28 只有别的条目的认领锁时，仍然拦截|SC-29 用 Bash 改写工作区里的源码，同样拦截|SC-50 安装版守卫保护源码仓库的条目工作区)$ scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-27 持有该条目的认领锁时，工作区里的源码写入放行
ok 2 - SC-25 工作区里没有该条目的认领锁时，写源码被拦截
ok 3 - SC-26 工作区的分支不是 dev/main，也不豁免
ok 4 - SC-28 只有别的条目的认领锁时，仍然拦截
ok 5 - SC-29 用 Bash 改写工作区里的源码，同样拦截
ok 6 - SC-50 安装版守卫保护源码仓库的条目工作区
````

- 2026-12-24T07:49:45.158Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:护栏：内联代码含写文件调用仍保守拦截|护栏：重定向到真实文件仍拦截，源码外目标不受影响|SC-01 带 2>&1 的只读测试命令在主仓会话下放行|SC-02 cd 进工作区后带 2>&1 的只读测试命令放行|SC-03 npm --prefix 工作区跑测试带 2>&1 放行|SC-04 绝对路径列运行目录带 2>&1 放行|SC-05 2>&1 与 1>&2 并存的只读测试命令放行|SC-06 只读内联脚本带源码路径放行|护栏：sed -i、tee、rm、cp、perl -pi 写主仓源码仍拦截)$ scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 带 2>&1 的只读测试命令在主仓会话下放行
ok 2 - SC-02 cd 进工作区后带 2>&1 的只读测试命令放行
ok 3 - SC-03 npm --prefix 工作区跑测试带 2>&1 放行
ok 4 - SC-04 绝对路径列运行目录带 2>&1 放行
ok 5 - SC-05 2>&1 与 1>&2 并存的只读测试命令放行
ok 6 - SC-06 只读内联脚本带源码路径放行
ok 7 - 护栏：重定向到真实文件仍拦截，源码外目标不受影响
ok 8 - 护栏：sed -i、tee、rm、cp、perl -pi 写主仓源码仍拦截
ok 9 - 护栏：内联代码含写文件调用仍保守拦截
````

- 2026-12-24T07:49:45.540Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:护栏：非在途工作区不触发主仓拦截，看板数据、根发布文档与工作区写入不受影响|SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径|SC-02 多个带工作区的在途条目并存时，拦截提示列出全部条目与工作区路径|SC-03 有带独立工作区的在途条目时，用 Bash 往主仓写源码同样被拦下)$ scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径
ok 2 - SC-02 多个带工作区的在途条目并存时，拦截提示列出全部条目与工作区路径
ok 3 - SC-03 有带独立工作区的在途条目时，用 Bash 往主仓写源码同样被拦下
ok 4 - 护栏：非在途工作区不触发主仓拦截，看板数据、根发布文档与工作区写入不受影响
````

- 2026-12-24T07:49:46.306Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:SC-07 再次分析时领取前已登记的用例不再要求红灯|SC-17 释放后重领仍执行上一轮尚未核验的登记)$ scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 再次分析时领取前已登记的用例不再要求红灯
ok 2 - SC-17 释放后重领仍执行上一轮尚未核验的登记
````

- 2026-12-24T07:49:47.630Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:SC-01 规格映射退回提示除条目号外全文没有单号且指明修法)$ scripts/tests/bin/tasks/refine-done-reject-no-item-ids-bug-20261212-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 规格映射退回提示除条目号外全文没有单号且指明修法
````

- 2026-12-24T07:49:48.844Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:SC-01 成功完成之后只留下旧格式失败记录时既有登记不再被要求红灯|SC-02 从未记过清单时旧格式记录不作为续接基准|SC-03 旧格式记录不盖过更早那轮带清单的未完成运行|SC-04 回退之后本轮新登记的绿用例仍被拒绝)$ scripts/tests/bin/tasks/refine-existing-refs-bug-20261128-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 成功完成之后只留下旧格式失败记录时既有登记不再被要求红灯
ok 2 - SC-02 从未记过清单时旧格式记录不作为续接基准
ok 3 - SC-03 旧格式记录不盖过更早那轮带清单的未完成运行
ok 4 - SC-04 回退之后本轮新登记的绿用例仍被拒绝
````

- 2026-12-24T07:49:50.259Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:SC-02 不一致退回后使用新提交复核)$ scripts/tests/bin/tasks/refine-spec-baseline-req-20261201-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 不一致退回后使用新提交复核
````

- 2026-12-24T07:49:51.516Z · /Users/adichou/Documents/src/agent-team-board · 2cb0c94ba3faf7b225e978cc74819891be5cefb4 · `node --test --test-name-pattern ^(?:1\.1 条目既有说明块又有引用块时分析回执照常通过|1\.4 只有引用块没有说明块时分析回执被拦并写明被复用用例|2\.1a 无编号规格的 Bug 条目分析回执不受影响|2\.2 分析回执被拦后原 RUN-ID 修正重报成功|4\.1b 四项核对全过时分析回执照常通过)$ scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - 1.1 条目既有说明块又有引用块时分析回执照常通过
ok 2 - 1.4 只有引用块没有说明块时分析回执被拦并写明被复用用例
ok 3 - 2.1a 无编号规格的 Bug 条目分析回执不受影响
ok 4 - 2.2 分析回执被拦后原 RUN-ID 修正重报成功
ok 5 - 4.1b 四项核对全过时分析回执照常通过
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261224-005/1798098308836-aab9ee86`。
