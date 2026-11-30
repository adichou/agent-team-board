## 概览

- 关联提交：3 条（其中分析/文档轮 1 条不计入本报告）
- 开发变更文件：6 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：文件状态、用例增删改与代码差异均相对本轮 AI 开发开始时的工作区（认领时留存基线）；开发前已有且内容未改的测试文件不计开发变更
- 用例总数：2（test-cases.md 登记引用解析到的现存用例）· AI 开发后变更：新增 0 · 修改 0 · 删除 0 · 另有 1 个文件无法按用例区分，未计入
- `scripts/tests/lib/lite-board.mjs`（修改文件）：无法按用例区分（文件解析失败，未计入用例计数）；行 +4 −14

## 公开接口变更

- 本轮无

## 本次合回的文件

- `scripts/web/actions/app.mjs`
- `scripts/web/actions/application.mjs`
- `scripts/web/app.js`
- `scripts/web/i18n.js`
- `scripts/web/style.css`
- `scripts/tests/lib/lite-board.mjs`
- `scripts/tests/ui/project/project-init.test.mjs`
- `scripts/tests/ui/requirements/detail-commit-req-20261130-005.test.mjs`
- `scripts/tests/ui/requirements/requirements-associations.test.mjs`

## 界面数据

```dev-changes-json
{"itemId":"REQ-20261130-005","commits":2,"excluded":1,"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/lib/lite-board.mjs","status":"M","added":[],"removed":[],"lines":{"added":["// 共享装配的四个进程级单例（lite-http / lite-child_process / lite-process / lite-fs，见 f_ensureServer）随同一文件级","// after 交还原生实现：排在浏览器关闭与 lite-server 复位之后——此时已无在途连接与虚拟命令，内存卷","// 也不再被读取；不交还则会整卷、虚拟命令与虚拟网络泄漏给同进程后续文件。卸载幂等，用例自行复位过也无妨。","    liteFs.t_unmock();"],"removed":["<<<<<<< HEAD","    liteFs.t_unmock();","=======","// 共享装配的四个进程级单例（lite-http / lite-child_process / lite-process / lite-fs，见 f_ensureServer）随同一文件级","// after 交还原生实现：排在浏览器关闭与 lite-server 复位之后——此时已无在途连接与虚拟命令，内存卷","// 也不再被读取；不交还则会整卷、虚拟命令与虚拟网络泄漏给同进程后续文件。卸载幂等，用例自行复位过也无妨。","after(async () => {","  await f_liteBrowser.close();","  liteServer.t_unmock();","  liteHttp.t_unmock();","  liteChildProcess.t_unmock();","  liteProcess.t_unmock();","  liteFs.t_unmock();",">>>>>>> dev"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":58,"rows":[{"k":"ctx","t":"// 进程级收尾：共享浏览器与 lite-server 真实 socket 是事件循环的两个常驻句柄，双关才退——"},{"k":"ctx","t":"// 不关则用例跑完进程不退、被聚合入口按文件预算强杀判失败——随骨架注册根级 after，导入即收口"},{"k":"ctx","t":"//（unmock 即真实关停 socket，浏览器先关避免半开连接拖住 close）"},{"k":"del","t":"<<<<<<< HEAD"},{"k":"add","t":"// 共享装配的四个进程级单例（lite-http / lite-child_process / lite-process / lite-fs，见 f_ensureServer）随同一文件级"},{"k":"add","t":"// after 交还原生实现：排在浏览器关闭与 lite-server 复位之后——此时已无在途连接与虚拟命令，内存卷"},{"k":"add","t":"// 也不再被读取；不交还则会整卷、虚拟命令与虚拟网络泄漏给同进程后续文件。卸载幂等，用例自行复位过也无妨。"},{"k":"ctx","t":"after(async () => {"},{"k":"ctx","t":"  try {"},{"k":"ctx","t":"    await f_liteBrowser.close();"}]},{"start":66,"rows":[{"k":"ctx","t":"    liteServer.t_unmock();"},{"k":"ctx","t":"    liteHttp.t_unmock();"},{"k":"ctx","t":"    liteChildProcess.t_unmock();"},{"k":"del","t":"    liteFs.t_unmock();"},{"k":"ctx","t":"    liteProcess.t_unmock();"},{"k":"add","t":"    liteFs.t_unmock();"},{"k":"ctx","t":"  }"},{"k":"del","t":"======="},{"k":"del","t":"// 共享装配的四个进程级单例（lite-http / lite-child_process / lite-process / lite-fs，见 f_ensureServer）随同一文件级"},{"k":"del","t":"// after 交还原生实现：排在浏览器关闭与 lite-server 复位之后——此时已无在途连接与虚拟命令，内存卷"},{"k":"del","t":"// 也不再被读取；不交还则会整卷、虚拟命令与虚拟网络泄漏给同进程后续文件。卸载幂等，用例自行复位过也无妨。"},{"k":"del","t":"after(async () => {"},{"k":"del","t":"  await f_liteBrowser.close();"},{"k":"del","t":"  liteServer.t_unmock();"},{"k":"del","t":"  liteHttp.t_unmock();"},{"k":"del","t":"  liteChildProcess.t_unmock();"},{"k":"del","t":"  liteProcess.t_unmock();"},{"k":"del","t":"  liteFs.t_unmock();"},{"k":"del","t":">>>>>>> dev"},{"k":"ctx","t":"});"},{"k":"ctx","t":"const f_excludeRoots = () => [f_REAL_ROOT, path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-browser-timer.mjs')))]; // 系统源码与浏览器依赖走真实盘，业务数据留在内存卷。"},{"k":"ctx","t":""}]}]},"modified":[],"unchanged":[],"harness":false,"unknown":true}],"api":[],"entryFields":[],"testBaseline":{"state":"ok"},"testCases":{"total":2,"invalidRefs":[],"added":0,"modified":0,"removed":0,"unknownFiles":1}}
```
