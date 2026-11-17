## 用例统计与影响

本轮沿用前次全量中的 17 个确定失败记录（其中用例详情为整文件加载失败），构建页签的另 1 个失败由 BUG-20261110-001 承接。执行后按实际用例数在报告中记录，不把模块加载失败算成已执行的业务用例。

| 预期 | 实际文件/方法 | 修订依据与动作 | 执行 |
| --- | --- | --- | --- |
| EXPECT-01 | scripts/tests/ui/tasks/dispatch-running.test.mjs、dispatch-scheduling.test.mjs、dispatch-timeout.test.mjs、dispatch.test.mjs | 保留派发、续跑、取消、超时、历史隔离的全部输入与断言；只修生产模型解析。 | node --test 上述文件 |
| EXPECT-02 | scripts/tests/ui/tasks/dispatch-timeout.test.mjs / SC-DISPATCH-20 | 模块迁到 tests/ui/tasks 后，时间边界目标需退三层到 scripts/lib；原目标落到 tests/lib 导致假时钟未接入。只修目标路径，保留 60 分钟超时与后续派发断言。 | node --test scripts/tests/ui/tasks/dispatch-timeout.test.mjs |
| EXPECT-02 | scripts/tests/bin/tasks/service-lifecycle.test.mjs / f_exercise 与两条关停用例 | 保留正常及挂起退出规格；装配 /tmp，区分启动 CLI 与服务 PID，将断言显式放回用例。 | node --test scripts/tests/bin/tasks/service-lifecycle.test.mjs |
| EXPECT-02 | scripts/tests/ui/build/build-docs.test.mjs / 实际中英文发布文档在审查页展示正确图片和链接 | 文件位于 tests/ui/build，回仓库根必须退四层；文档与图片都修正，展示预期不变。 | node --test scripts/tests/ui/build/build-docs.test.mjs |
| EXPECT-02 | scripts/tests/ui/requirements/req-detail-testcase.test.mjs / 模块准备 | 源夹具已移至 tests/lib/fixtures；只修复制来源，临时项目路径不变。 | node --test scripts/tests/ui/requirements/req-detail-testcase.test.mjs |
| EXPECT-05 | scripts/tests/ui/site/board-isolation-bug-20261117-001.test.mjs / testOldPageSnapshotDoesNotLeak；scripts/tests/lib/lite-board.mjs / t_openBoard | 新增环境隔离回归：旧页面离开时写回 runs 快照，重新装配必须默认需求视图且不产生业务写请求。只调整销毁、清理和重建顺序，保留所有业务断言。 | node --test scripts/tests/ui/site/board-isolation-bug-20261117-001.test.mjs scripts/tests/ui/batch/batch-agent.test.mjs |
| EXPECT-04 | scripts/tests/ui/build/build-beta-boundary.test.mjs / SC-BUILD-BETA-06、07、08、11、12 及共用 f_pushWithGate | 导出文件已捕获不代表上传完成；查询闸门拒绝前等待处理阶段，收尾等待失败落账。07 每个矩阵项分别收尾，保留全部业务断言；08、09 继续验证后续导航与前置条件。 | node --test scripts/tests/ui/build/build-beta-boundary.test.mjs |
| EXPECT-02 | scripts/tests/ui/build/build-rich.test.mjs / SC-BUILD-RICH-02 | 原输入和英文断言均为 ../../../outside.svg；中文两处少一级。统一为输入的完整路径，继续验证越界拒绝及不改原文。 | node --test scripts/tests/ui/build/build-rich.test.mjs |

## 具体用例

### 测试质量与架构预检（2026-11-18 用户确认）

全量复核发现 SC-DISPATCH-15 的动作契约与预期冲突：测试要求尝试开启后被服务端拒绝、复选框恢复关闭，但 Playwright.check 同时要求动作结束时保持选中。快速拒绝时 check 会先于业务断言报“状态未改变”。改用真实用户 click 表达“尝试开启”，保留运行环境拒绝提示、最终未选中、配置 enabled=false、敏感字段和无 Git 写入的全部断言；不加重试或 force，不修改业务回退行为。

按真实 API 来源修复 no-bad-test-patterns 的误报与漏报，删除 scanPath、所有 exceptionFiles 及按函数名认可断言的白名单。检查范围由 ESLint files 决定。保留执行完整性、有效断言、非空诊断、异常断言与等待、吞错和固定睡眠检查；注释仅检查紧邻非空说明，不再用预期编号或中文模板替代语义评审。具名/别名导入、套件与 hook、Promise 聚合、未调用函数与影子绑定必须有正反回归。

配置工厂默认以 error 启用该规则。三仓存量用例只修正装配、等待、释放和诊断说明，保留原输入与业务断言；规则自测按新契约更新预期，受检字符串仍是输入数据。先完成规则测试，再跑三仓 lint 和完整测试，不加忽略项或例外。

后续架构预检优先验证测试替换业务函数、测试文件互相导入、观察接口写入、资源与全局状态清理、依赖方向和模块身份一致性。仅对能够根据来源和明确契约静态确认的情况报错；不凭方法名、文件名片段或业务术语猜测语义。新增规则先有独立黑盒回归，再接入三仓验证。

### 配置工厂入参精简（2026-11-17 用户确认）

删除 `nativeProcessTests`、`plugins`、`ignores` 三个工厂入参，同步三仓调用、规则测试和说明。原生例外统一为 `exceptionFilesAllowModules: [{ file, modules, reason }]`，文件必须精确且位于测试目录内，模块列表与理由均不能为空；不再支持整文件或 glob 豁免。导入黑名单只放行列出的模块及其子路径，入口规则仅在同一测试文件明确授权 `node:child_process` 时允许原生对照进程，仍禁止借此调用本包命令或绕过公开入口。回归增加 fs 授权不放行进程、其他模块与其他文件不扩散、原生模块别名归一和旧参数明确拒绝。

插件注册固定保留 `atb`，全局忽略只保留原有内置层。没有生效的 Playwright 注释块随旧 plugins 入参清除，不改变当前启用规则；额外插件需求应由调用方按 ESLint 原生 flat config 组合。测试通过真实工厂、Linter 与 ESLint 验证，不放宽 lint 规则。

### 命令输出模拟与页面验证边界（2026-11-17 用户确认）

用户确认：用例详情页验证 ATB 如何处理命令结果，不承担 Node 测试运行器本体的正确性验证。先补齐 litenvi-node 异步命令的 `t_onRun`，再迁移页面用例。

- TAB-01～05：引用源码放入内存卷；命令钩子按参数提供 TAP、标准错误和退出码。通过、失败、再次运行、逐卡归属和全部运行的页面断言保留。运行中状态用显式 Promise 闸门控制。
- TAB-06：提供含基线行和本单新增行的覆盖率原始输出，ATB 真实执行变更行求交、报告生成、内存文件保存与 Git 留痕；保留按钮、滚动恢复、重复生成和提交范围断言。移除已失去对象的真实夹具磁盘隔离断言，改为验证项目数据路径均属于内存域。
- TAB-07：改为验证 ATB 保存并展示命令输出中的规则模块路径和指标，不再声称真实执行了 ESLint 或测得规则覆盖率。Node 原生执行及覆盖率能力继续由 litenvi-node 原有命令测试验证。
- litenvi-node 新增回归覆盖异步钩子替换、等待、内置回落与包装、故障优先、取消与世界卸载后丢弃迟到结果、异常及同步入口拒绝 Promise。
- 删除该页面文件的原生 fs 依赖、真实临时目录及 node_modules 软链接，然后移除对应 ESLint 原生模块例外；不降低其他检查规则。

### 三仓 lint 修订范围

用户要求检查 ATB、litenvi-node、atb-eslint-plugin 的 lint 并修复全部错误。保留已有业务规格与断言，按真正入口修订装配与分区，不添加无关入口凑合规。

- 国际化接线用例由读取内部源码改为打开真实页面，检查页面 HTML、脚本资源与浏览器中的翻译对象；原有引入顺序、按钮顺序、app.js 解耦和持久化接线要求保留。
- 此前保留测试用例页签的真实 ESM 夹具与磁盘观测例外；用户本轮重新确认外部命令输出边界后，已按上一节迁移为内存源码与命令钩子，移除该例外。新的检查验证项目数据路径属于内存域，不宣称它等价于原生磁盘观测。
- 用户确认新增 `config/` 分区，根清单与 ESLint 守护在该分区真实读取并验证关键字段；不要求无关的业务入口。
- 回执用法检查迁到 bin，用真实 CLI 帮助与技能说明交叉核对；技能触发描述检查迁到 bin，验证真实 `atb pack` 产物中的全部既有要求。原有断言保留，补充命令结果验证。

### Hook 入口分区修订

用户确认 Agent hook 是独立声明的命令入口，不加入 npm 的 bin 命令。ESLint 配置增加 `hooksDir: 'hooks'`，从两份 JSON 提取守卫入口，并要求配置读取与关键字段断言。

- 将 `scripts/tests/export/agent/hooks-agent-intercept.test.mjs` 移至 `scripts/tests/bin/agent/hooks.test.mjs`，保留所有宿主工具拦截场景和原有断言，追加对真实 `hooks/hooks.json` 的读取与 handler 字段验证。
- 新增 `scripts/tests/bin/agent/codex.test.mjs`，读取真实 `hooks/codex.json`，检查 command 型 handler 的关键字段，并按声明命令在已装配的 hook 假世界中执行真实守卫，验证状态文件直写被拦截且数据未变。
- 入口分析必须追踪实际被调用的 helper；临时脚本副本只有来源明确指向声明脚本时才算入口，不能按同名文件放行。插件内补充正反回归。

验证命令：`node --test scripts/tests/bin/agent/hooks.test.mjs scripts/tests/bin/agent/codex.test.mjs`；插件运行全量 `npm test`，ATB 单独列出 lint 的存量诊断。

### EXPECT-01 正常派发与异常恢复

沿用上述四份派发文件的所有现有用例，通过页面操作、运行账本、条目状态与命令记录交叉验证；不替换业务步骤。

### EXPECT-02 环境、文件与关停

沿用文档、图片、详情用例文件中的完整行为验证。关停分别验证正常回调和挂起回调：CLI 启动成功、页面可读、服务 PID 存活，发送 SIGTERM 后服务退出、页面连接失败且原端口可重新绑定。挂起场景仍验证兜底时限。

### EXPECT-04 内测测试结束前收拢后台任务

保留 SC-BUILD-BETA-07 的四组 Xcode 版本与签名风格输入、08 的显式文件优先、09 的缺字段错误、06/11/12 的清理与配置优先级断言。调整属于测试环境生命周期：通过可观察的上传后 processing 阶段等待闸门实际被查询消费，随后注入既有查询中断并等待 failed 落账，才允许进入下一矩阵项或用例。失败收尾仍执行，不以吞异常或放宽断言掩盖问题。复测整文件，并针对用户失败链连续执行。

### EXPECT-05 页面与数据世界隔离

#### SC-BOARD-ISOLATION-01 旧页面离开时补写的快照不污染下一次装配

通过真实页面进入任务模块，再在浏览器环境注入一次 pagehide 时的会话快照写入，固定制造旧文档退出与清理的先后关系。该注入用于验证 helper 的隔离承诺，并不宣称 ATB 当前业务存在 pagehide 写者或它就是用户原失败的唯一来源。再次调用 t_openBoard 后应显示需求视图，读取到的快照为 status，且没有业务写请求。页面、环境卷和业务路由仍真实执行，没有替换被测业务函数。

```code-ref-js
{"path":"scripts/tests/ui/site/board-isolation-bug-20261117-001.test.mjs","method":"testOldPageSnapshotDoesNotLeak"}
```
