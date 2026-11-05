---
name: atb-test-writing
description: Write agent-team-board tests in scripts/tests using the litenvi-node lite facade mock world (in-memory volume, in-process server, shared real browser). Use when adding or updating test cases, doing TDD red-green, or asserting HTTP, git, fs and page behavior of the board. Do not use for production code changes without a board entry.
---

# ATB 测试用例编写规范

面向在本仓库编写 `scripts/tests/` 测试用例的 Agent 与人。核心思想：**完整生产代码 + 假环境边界**——不截断源码、不替换业务函数、不 monkey-patch 宿主进程；页面用例跑真实页面与生产前后端（真实 loopback socket + 共享真实浏览器），假世界只落在门面边界。

## 流程铁律

- 改 `scripts/` 前先登记条目并认领（dev/main 受 state-guard 拦截；非 dev/main 特性分支免锁，REQ-20261008-001）。完成后 `atb report` 收口：不手工 commit、不 push、不置 done。
- TDD：先写用例跑红，再实现跑绿；交付前 `npm test` 全量通过。
- 证据口径（REQ-20261021-011）：过程证据固化为**套件内断言 + 退出码**——覆盖率以套件内自证用例为准（插桩执行变更范围后直接断言分支覆盖 100%，含源码 SHA-256 一致性校验），不满足即 `npm test` 红；执行留痕 txt 与 coverage/execution/case-catalog 等过程 json 不再写入条目目录，过程输出仅留存本地临时目录调试。
- 单跑用例：`node --test scripts/tests/<area>/<用例名>.test.mjs`。单号日期段按本机时区当日动态计算，不依赖固定时区。

## 环境准备（litenvi-node 依赖安装）

- litenvi-node 是独立仓库，经 npm `file:../litenvi-node` 引入（`node_modules/litenvi-node -> ../../litenvi-node` 软链）；克隆本仓库后，同级目录必须存在 litenvi-node 仓库。
- 安装两步，缺一不可：
  1. `npm install`（本仓库）：登记依赖并生成软链；
  2. `cd ../litenvi-node && npm install`：litenvi-node 自装 memfs 与 @sinonjs/fake-timers 等依赖。
- 原因：ESM 按 realpath 解析——`file:` 目录依赖是软链，`import 'memfs'` 从 `../litenvi-node` 真实路径向上找 `node_modules`，不会落在本仓库的 node_modules；且 npm 对 `file:` 目录依赖**不会**代装其依赖到链接方。litenvi-node 缺自己的 node_modules 时用例报 `ERR_MODULE_NOT_FOUND`。

## 用例文件与运行

- `npm test` = `node --test scripts/tests/**/*.test.mjs`：node:test 递归发现所有 `*.test.mjs`，**没有聚合入口脚本**（run-all / action.test.mjs 均已退役）。
- 用例按被测模块放 `scripts/tests/<area>/`（agent / batch / build / commands / i18n / requirements / setting / site / skill / tasks 等），命名 `<前缀>-<单号小写>.test.mjs`；新增用例文件放进对应 area 子目录即被自动发现。
- tests 根只放共享骨架，不放用例：`lite-board.mjs`（页面用例装配）、`mock-agent.mjs`（Agent 双边界）、`atb-git-proxy.mjs`（git 沙盒）、`browser-signals.mjs`（页面信号门面）、`mock-apple-connect-store.mjs`（上架目标夹具）。

## 测试骨架（litenvi-node lite 门面）

- `litenvi-node`（独立仓库，npm `file:../litenvi-node` 引入）：跨项目通用假世界门面——lite-fs 内存卷、lite-http / lite-server 服务与故障观测面、lite-child_process 虚拟子进程分派、lite-process 虚拟 cwd、lite-cmd-* 命令集、lite-browser 共享真实浏览器。零业务语义，禁止往里加业务逻辑。
- `scripts/tests/lite-board.mjs`（页面用例骨架）：`openBoard(t, options)` 逐例装配——卷复位 + localStorage/sessionStorage 清空 + 视口复位 + 种子（`options.seed`，node:fs 风格写入）+ git 沙盒（`options.gitChanges`）+ 故障注入（`options.faults`；`phase: 'response'` 走 lite-server，传输层走 lite-http）+ 共享页 goto，等 `#reqView` 与首轮轮询落定后返回 fixture（`page` / `context` / `environment.fs` / `environment.http.injectFault` / `environment.git` / `environment.timers` / `requests(method, target)` 请求账本）。`PROJECT_ROOT = /mock/project`，`BOARD_ROOT = /mock/project/agent-team-board`；真实仓库根是黑名单排除——页面壳静态资源（scripts/web）与代码 mtime 探测走真实盘，业务数据全落内存卷。派发等非默认视图：在 openBoard 基础上写 sessionStorage 浏览快照后带 view 参数重进（对齐 `tasks/dispatch.test.mjs` 的 `openDispatch`）。
- `scripts/tests/mock-agent.mjs`（Agent 用例双边界）：① CLI 边界 `agent.json / agent.run / agent.call`——虚拟子进程完整执行 `scripts/atb.mjs`，模拟 Agent 终端调用（零真实 OS 进程，数据操作全在已装配的内存世界）；② 工具调用边界——Agent 发起 write/edit/bash 等工具调用，mock 宿主解析真实 `hooks/hooks.json` 按 matcher 调起 `state-guard.mjs`（真盘临时插件根），退出码 2 = 拦截、0 = 放行（验证源码保护锁）。
- 收口：骨架在根级 `after` 里关共享浏览器与 lite-server socket（双常驻句柄不关，测试进程不退、被按预算强杀判失败）；`liteChildProcess.t_reset()` 逐例清零调用账本，绝对计数断言不受前例污染。用例间隔离 = 卷复位 + 存储清空 + 重新 goto，不得依赖上一例残留。

## 设计铁律

- **入口覆盖**：交互入口分浏览器页面、Agent 调用、终端命令三类。页面与 Agent 两类优先覆盖：通过页面操作验证用户行为；通过 mock-agent 完整执行 `atb.mjs` 模拟 Agent 调用，不启动真实 CLI 进程。终端的 `bin/atb` 包装器及 shell、符号链接启动行为不在范围内，不得声称已覆盖。存在页面入口时，不能仅覆盖 Agent 调用，HTTP 调用也不能代替页面操作；跨入口流程按实际参与者驱动，例如用户在页面启动任务，模拟 Agent 领取并交回执，再回到页面核验结果。不得以预置最终结果代替关键业务流程的实际执行；因入口或隔离环境缺口无法覆盖时，明确记录未覆盖范围，不得宣称完整覆盖。
- **确定性**：假根看板计数器日期固定 20261008——单号可硬断言；页面时钟用 Playwright `page.clock` 冻结/步进（对齐 `tasks/dispatch.test.mjs`）；随机与时序经门面可控。
- **写通道仅两个**：装配期 `options.seed` 回调、被测业务自身。观测面（`fixture.requests` / `environment.fs` / `environment.git`）只读。
- **独立事实源**：不只信 HTTP 响应与页面回显；用 `environment.fs` 落盘、`environment.git` 与 `fixture.requests` 互相印证。

## 断言规范

- 用例是 node:test 的 `test()`，用例上方**多行注释**标注四要素——`场景：`（做什么、从哪个入口）、`输入：`、`预期：`、`单号：`（归属条目编号）；用例体内以 `// 输入：` 标记输入、断言前 `// 预期 N：` 逐条注释（对齐 `tasks/dispatch.test.mjs`、`tasks/refine-agent.test.mjs` 现有口径）。
- `输入：`按**【文件】【Git】【界面】写实值**——种子文件路径与内容、Git 仓库及状态、界面操作序列（含具体输入值与故障注入时机）；无 Git 输入则省略该段。**禁写「方法：」调用链**：实现改名即失同步。
- 每条 `assert` 带中文消息，说明该断言守护的意图；断言按关注点用空行分组（如「保存反馈 / 请求观测 / 落盘持久化 / 刷新一致性」），失败时按组定位。
- 用例开头断言**初始基线**（如空看板），使后续「恰好一条」类计数断言有意义。
- 写操作后**读两次**：第一次验证读路径正确，第二次验证读无副作用；再以 `fixture.requests` 计数兜底查询未夹带写请求。
- 恒定不变量用显式断言表达；防回归依据（bug 单号、看似多余的写法原因）以 git 为准（单号 grep、`git log -S` 可达），**不写陷阱标记注释**。
- 文件头注释只写覆盖面与环境边界（跑什么、和哪条链路对齐），不复述本 skill 规范。

## 用例骨架

```js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, BOARD_ROOT, readState } from '../lite-board.mjs';

/**
 * 场景：页面接受需求，状态真实落账且不产生多余写请求。
 * 输入：【文件】一条 submitted 需求；【界面】需求列表点击「接受」。
 * 预期：toast 提示已接受；状态文件落 accepted；状态写请求恰好一条。
 * 单号：REQ-YYYYMMDD-NNN
 */
test('SC-XXX-01 场景一句话', async t => {
  // 输入：种子一条 submitted 需求并打开看板
  const f = await openBoard(t, { seed(fs) {
    fs.writeFileSync(`${BOARD_ROOT}/runtime/status/REQ-20261008-001.json`,
      JSON.stringify({ id: 'REQ-20261008-001', status: 'submitted' }));
  } });
  const writes = f.requests('POST', '/api/status').length; // 初始基线
  // 预期 1：页面接受后 toast 反馈
  await f.page.getByRole('button', { name: '接受 REQ-20261008-001', exact: true }).click();
  await expect(f.page.locator('#toast')).toContainText('已接受');
  // 预期 2：状态真实落盘、写请求恰好一条
  assert.equal(readState(f, 'REQ-20261008-001').status, 'accepted', '状态应真实落为 accepted');
  assert.equal(f.requests('POST', '/api/status').length, writes + 1, '状态写请求恰好一条');
});
```

> 骨架只示意装配与断言形态；页面选择器、种子结构与入口流程以各 area 现有用例为准（如 `tasks/dispatch.test.mjs`、`tasks/refine-agent.test.mjs`、`batch/batch-agent.test.mjs`）。
