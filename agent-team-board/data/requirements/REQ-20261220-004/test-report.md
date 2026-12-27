# 测试报告 — REQ-20261220-004 受保护路径：指定文件改动后不自动合回，转人工确认差异

- 时间：2026-12-21T15:38:02.894Z
- 执行者：dev-21
- 测试框架：node:test + ESLint（litenvi v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-004
- 上报时工作区 HEAD：8fa720fc003aaddd8c83a9252a2fb7d125b9959a

受保护路径拦截实现复验通过：分析修订后的 SC-01 观测面（只看本次上报新增提交）下本单 7 例全绿（SC-01~07，pass 7 / fail 0），npm run lint 0 错误 0 警告。实现代码本轮无改动，第 1 轮落地（清单装载与通配符匹配、手动/批量两体拦截、挂起确认与人工退回闭环、收口守卫按 dev 版配置执行、CLI 与看板呈现、i18n 双语）经修订用例复验全部成立。引入来源：REQ（本单为新增能力，无既有缺陷来源）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-21T18:18:11.494Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-004 · 8fa720fc003aaddd8c83a9252a2fb7d125b9959a · `npm run lint` · 通过（退出码 0）
- 2026-12-21T18:19:59.684Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261220-004 · 8fa720fc003aaddd8c83a9252a2fb7d125b9959a · `node --test --test-name-pattern ^(?:SC-03 通配符模式命中受保护文件同样拦截|SC-04 受保护清单文件自身被改同样拦截|SC-01 触及受保护文件的上报不自动合回，整体挂起待人工确认|SC-02 挂起详情列出受保护文件与差异摘要|SC-05 收口静态检查按 dev 版守卫配置执行|SC-06 批量上报路径同样拦截转人工确认|SC-07 清单无法解析时整体转人工确认)$ scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 触及受保护文件的上报不自动合回，整体挂起待人工确认
ok 2 - SC-02 挂起详情列出受保护文件与差异摘要
ok 3 - SC-03 通配符模式命中受保护文件同样拦截
ok 4 - SC-04 受保护清单文件自身被改同样拦截
ok 5 - SC-05 收口静态检查按 dev 版守卫配置执行
ok 6 - SC-06 批量上报路径同样拦截转人工确认
ok 7 - SC-07 清单无法解析时整体转人工确认
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-21T18:20:01.315Z · /Users/adichou/Documents/src/agent-team-board · fd4411bffc3b2b913674af1caaf5150f5b96513c · `node --test --test-name-pattern ^(?:SC-03 通配符模式命中受保护文件同样拦截|SC-04 受保护清单文件自身被改同样拦截|SC-01 触及受保护文件的上报不自动合回，整体挂起待人工确认|SC-02 挂起详情列出受保护文件与差异摘要|SC-05 收口静态检查按 dev 版守卫配置执行|SC-06 批量上报路径同样拦截转人工确认|SC-07 清单无法解析时整体转人工确认)$ scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 触及受保护文件的上报不自动合回，整体挂起待人工确认
ok 2 - SC-02 挂起详情列出受保护文件与差异摘要
ok 3 - SC-03 通配符模式命中受保护文件同样拦截
ok 4 - SC-04 受保护清单文件自身被改同样拦截
ok 5 - SC-05 收口静态检查按 dev 版守卫配置执行
ok 6 - SC-06 批量上报路径同样拦截转人工确认
ok 7 - SC-07 清单无法解析时整体转人工确认
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261220-004/1797877091375-a3c62ed3`。
