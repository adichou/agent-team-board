# BUG-20261226-007 发布流程 npm test 失败时只留堆栈尾部且不存输出，真实报错无法定位

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-26T11:46:55.223Z

## 现象

现象：litenvi-node 项目执行 1.4.0 发布（版本计划 BLD-20261226-001，发布运行 BPUB-f53784bc-4682-4562-bc94-7fb5cc1d53d2），dev 分支全量测试一步失败。运行记录 run.json 的 steps[dev-test].error 只有堆栈最后两行（at async entryFilter (…/eslint-helpers.js:322:5)；at async NodeHfs.<anonymous> (…/@humanfs/core/src/hfs.js:574:24)），logs 字段是空数组。真实原因（atb-eslint-plugin 锁定 1.3.0 缺少 eslint.config.mjs 接入的 atb/no-unregistered-env-values 规则与 envEntries / eslintDisableEntries 选项，ESLint 配置加载即崩）完全不在留存信息里，要靠人工另行复现才能定位。

复现步骤：1) 项目 package.json 的 test 脚本含 pretest lint，且 lint 在 npm ci 后的正式依赖下启动即失败（报错为多行 stderr，关键信息在开头）；2) 在看板发起发布；3) 查看 runtime/builds/publish-runs/<运行ID>/run.json 与任务页该步的错误。

预期行为：dev-test（及 main-test）失败时，错误信息保留 stderr/stdout 的开头部分或完整输出（至少含错误首行与错误码），并把本次 npm 命令的输出落到 logs 或日志文件供回查；不应只截取堆栈尾部、留空 logs。重试两次结果相同（11:40 与 11:43），可稳定复现。环境：macOS 27.0.0 arm64，Node 项目，npm ci + npm test。

## 复现步骤

1.

## 期望行为
