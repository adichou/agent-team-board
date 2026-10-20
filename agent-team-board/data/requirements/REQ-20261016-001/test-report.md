# 首稿验证记录

本记录对应 `codex/tdd-mock` 工作区的可审阅首稿，不是 `atb report` 状态回执。条目仍为 submitted；未代替人工接受、移入计划或确认完成，未提交开发源码、未 push。按 AGENTS.md 的特性分支免锁例外实施，正式认领与收口仍受原流程约束。

## 实现范围

- 新增 `scripts/web/actions/homepageRepo.mjs`，直接调用现有后端 GET/POST `/api/build-publish/config`。
- 默认值、保存资格、防重复提交、加载/保存状态和反馈由 Controller 决定。未加载时直接调用保存也不发请求。
- View 不在输入时通知 Controller；点击保存采集原始输入，请求前后读取显示状态。失败保留输入，成功使用后端返回值。
- 同项目、同显示版本时复用表单 DOM，避免其他设置分区重绘清空输入；旧项目请求不得污染新项目。
- 设置域只委托新 Controller，未增加接口层、ProjectContext、草稿存储或 Controller 到 View 的依赖。现有 `app.js` 显示壳和后端字段协议保持兼容。

## TDD 与业务验证

1. 新增用例后实跑红灯：Controller 模块尚不存在，初始 4/4 失败。
2. 实现后扩展至 7 个完整场景，7/7 通过；另补充未加载直接保存用例，先实跑 1 例失败，再修正为复用 Controller 的禁用资格判断，7/7 恢复通过。
3. Controller 通过现有 litenvi-node 内存 HTTP 进入真实后端路由与存储。正常回包由生产逻辑产生，失败、延迟和超时由传输故障注入；没有替换被测业务逻辑。
4. DOM 测试执行四个完整的生产显示/绑定函数，验证输入过程无监听、失败保留输入、重复绑定防护、读取失败后的显示恢复、返回发布与项目切换。

针对测试命令：`node scripts/tests/homepage-controller-req-20261016-001.test.mjs`。

## 实测覆盖率

工具：`istanbul-lib-instrument`。范围按完整函数计算，含嵌套函数，不以全仓平均值替代。

| 生产代码范围 | 已覆盖分支 / 总分支 | 已覆盖函数 / 总函数 |
| --- | --- | --- |
| 新增 homepageRepo.mjs 全文件 | 29 / 29 | 6 / 6 |
| settings.mjs 的 createSettingsInteractionActions 完整函数 | 107 / 107 | 26 / 26 |
| app.js 的四个完整 View 函数及事件处理 | 25 / 25 | 8 / 8 |
| 合计 | **161 / 161（100%）** | **40 / 40** |

未覆盖分支与函数均为 0。明细见 [coverage.json](./coverage.json)。最终测量在临时源码副本中插桩，恢复后逐字节比对三个生产文件与工作区一致，报告保存各源码 SHA-256。

复测命令：`node --experimental-vm-modules scripts/tests/lib/homepage-coverage-req-20261016-001.mjs`。此脚本会临时插桩并在退出时恢复源文件，须与其他工作区测试串行执行。

## 全量与兼容回归

最终使用本机已有 Node.js **24.21.0** 执行：

```sh
PATH="/Applications/ChatGPT.app/Contents/Resources/cua_node/bin:$PATH" npm test
```

结果：**427 个测试文件，失败 0，退出码 0**。完整输出见 [npm-test.log](./npm-test.log)。`git diff --check`、i18n 覆盖检查、设置域与业务边界回归通过。

首轮默认 Node 17.8.0 的全量运行曾失败 9 个文件。其中四个界面回归需要为旧 DOM 测试桩补齐 `replaceWith`，并将标题移除断言限定为显示文本，避免把新增的项目标识 DOM 属性当成可见标题；原业务断言保留。其余四个既有开发测试依赖 Node 24 的 node:test / registerHooks，一个进程残留检测在首轮失败；这些用例在 Node 24 复测及最终全量中均通过。未为通过全量而修改这些既有测试的业务逻辑。

## 边界

项目 ID 不订阅前端项目名变化；已加载的明确值不自动重算。本稿沿用既有后端按项目目录名索引产品 ID 的协议，未扩展为目录重命名后的配置迁移。

工作区已有其他任务改动；本稿只对共享文件做局部修改，未恢复、提交或覆盖其他任务内容。
