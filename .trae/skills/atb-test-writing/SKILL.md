---
name: atb-test-writing
description: Write agent-team-board tests in scripts/tests using the litenvi-node VM mock environment and utils layer. Use when adding or updating test cases, doing TDD red-green, or asserting HTTP, git and fs behavior of the board server. Do not use for production code changes without a board entry.
---

# ATB 测试用例编写规范

面向在本仓库编写 `scripts/tests/` 测试用例的 Agent 与人。核心思想：**完整生产代码 + 假环境边界**——不截断源码、不替换业务函数、不 monkey-patch 宿主进程。

## 流程铁律

- 改 `scripts/` 前先登记条目并认领（dev/main 受 state-guard 拦截；非 dev/main 特性分支免锁，REQ-20261008-001）。完成后 `atb report` 收口：不手工 commit、不 push、不置 done。
- TDD：先写用例跑红，再实现跑绿；交付前 `npm test` 全量通过。
- 证据口径（REQ-20261021-011）：过程证据固化为**套件内断言 + 退出码**——覆盖率以套件内自证用例为准（插桩执行变更范围后直接断言分支覆盖 100%，含源码 SHA-256 一致性校验），不满足即 `npm test` 红；执行留痕 txt 与 coverage/execution/case-catalog 等过程 json 不再写入条目目录，过程输出仅留存本地临时目录调试。
- 单跑用例：常规用例 `node scripts/tests/<用例名>.test.mjs`；子目录用例经统一包装器 `node scripts/tests/action.test.mjs`（跑全子目录），带 `--experimental-vm-modules` 时也可直跑单个子用例文件。

## 环境准备（litenvi-node 依赖安装）

- litenvi-node 是独立仓库，经 npm `file:../litenvi-node` 引入（`node_modules/litenvi-node -> ../../litenvi-node` 软链）；克隆本仓库后，同级目录必须存在 litenvi-node 仓库。
- 安装两步，缺一不可：
  1. `npm install`（本仓库）：登记依赖并生成软链；
  2. `cd ../litenvi-node && npm install`：litenvi-node 自装 memfs 与 @sinonjs/fake-timers。
- 原因：ESM 按 realpath 解析——`file:` 目录依赖是软链，`import 'memfs'` 从 `../litenvi-node` 真实路径向上找 `node_modules`，不会落在本仓库的 node_modules；且 npm 对 `file:` 目录依赖**不会**代装其依赖到链接方。litenvi-node 缺自己的 node_modules 时用例报 `ERR_MODULE_NOT_FOUND`。

## 用例文件与运行

- 常规用例放 `scripts/tests/<前缀>-<单号小写>.test.mjs`；聚合入口 run-all 只扫描这一层。
- 需要 VM 隔离世界的 API 用例放子目录（如 `scripts/tests/reqirement/`）；tests 根只放**一个统一包装器**（`scripts/tests/action.test.mjs`）：自动发现子目录内用例文件（`utils.mjs` 除外），逐个 `spawnSync(process.execPath, ['--experimental-vm-modules', 子用例路径], { stdio: 'inherit', env: { ...process.env, TZ: 'Asia/Shanghai' } })` 并汇总退出码。子用例裸跑会因缺 `vm.SourceTextModule` 报错；包装器同时锁定时区，保证按本地日期生成的编号断言跨机稳定。新增用例文件放进子目录即可，**不得**再为单个用例文件新增包装器。

## 三层结构

- `litenvi-node`（独立仓库，本仓库经 npm `file:../litenvi-node` 依赖引入）：跨项目通用层，零业务语义，禁止往里加业务逻辑；仓库路径 `../litenvi-node`（与本项目同级）。
  - `environment.mjs` 导出 `buildMockEnvironment({ projectRoot, srcRoot, env, initialData, failWrite, now })`：独立 VM 加载完整生产源码；替身只落在环境边界——memfs 内存文件系统、FakeTimers 冻结时钟、确定性随机序列、内存 Git 沙盒、假 HTTP 传输层（不绑端口、无 socket）。
  - `fs.mjs` / `git.mjs`：只读视图（无写方法；git 查询返回副本，改动不影响沙盒）。
  - `http.mjs`：假传输层；`createServer` 直存 handler，`request()` 直调内存 Duplex 流。
  - 返回面：`now / dispose / unexpected / logs / fs / git / http{request, requests}`。
- `scripts/tests/reqirement/utils.mjs`（项目层）：`PROJECT_ROOT` 常量、`bootAtbEnvironment`（注入 srcRoot、`ATB_*` 环境变量、看板初始数据）、`request` 包装（补 `project` 查询参数）、业务读取（`readRequirements` / `readDescription` / `readDocuments` / `creationRequests`）与 `runCases` 统一运行器。
- 用例文件：只做「动作 + 断言」，不直接 import 生产内部函数。

## 设计铁律

- **确定性**：时钟冻结使单号与 `createdAt` 可硬断言；随机序列可控使提交 hash 可复现。
- **写通道仅两个**：装配期 `initialData(filesystem)` 回调、被测业务自身。观测面（fs / git / http.requests）只读。
- **deny 记账**：未声明调用（未注入模块、外部 fetch、序列外 git 命令）立即抛错并记入 `unexpected`，防止业务捕获异常后静默放行。
- **收口自动化**：`dispose()` 自动断言 `unexpected` 为空、无残留定时器、服务已关闭——用例无须显式调用。
- **独立事实源**：不只信 HTTP 响应回显；用 `environment.git.log()`、`environment.fs.*` 互相印证。

## 断言规范

- 用例集文件支持多用例：每个用例是一个 async 函数，函数定义前使用**多行注释**标注四要素——`场景：`（做什么、从哪个入口）、`输入：`、`预期：`（应观察到什么；多条预期用「- 」序列逐条列出）、`单号：`（归属条目编号）；用例文件以 `await runCases([...])` 收尾（运行器在项目 utils 层），顺序执行、单例失败不中断其余用例，最后汇总并以非零退出。
- `输入：`按**【文件】【Git】【界面】三段写实值**——种子文件路径与内容、Git 仓库及状态、界面操作序列（含具体输入值与故障注入时机）；无 Git 输入则省略该段。**禁写「方法：」调用链**：实现改名即失同步，调用链随取随验。
- **用例体内零注释**：意图由断言消息与头注释承载；防回归依据（bug 单号、看似多余的写法原因）以 git 为准（单号 grep、`git log -S` 可达），**不写陷阱标记注释**——改代码还要同步改注释是纯负担。
- 断言按关注点用空行分组（如「保存反馈 / 请求观测 / 落盘持久化 / 刷新一致性」），失败时按组定位。
- 用例集文件头**不写**文件级说明注释（复述注释规范、路由背景等）：注释规范以本 skill 为唯一出处，文件内只保留每个用例的四要素注释与必要的过程性注释。
- 每条 `assert` 带中文消息，说明该断言守护的意图。
- 用例开头断言**初始基线**（如空看板），使后续「恰好一条」类计数断言有意义。
- 写操作后**读两次**：第一次验证读路径正确，第二次验证读无副作用；再以 `http.requests` 计数兜底查询未夹带写请求。
- 恒真不变量（如 unexpected 为空）可进 dispose 自动化；用例局部预期（如「恰好一次创建」）必须显式断言，不得固化成全局规则。

## 用例骨架

```js
import assert from 'node:assert/strict';
import { bootAtbEnvironment, request, runCases } from './reqirement/utils.mjs';

/**
 * 场景：通过 POST /api/new 创建需求，随后重新查询。
 * 输入：POST /api/new { type: 'req', title, description, attachments: [] }；随后 GET /api/board ×2。
 * 预期：
 *   - 返回 201 与确定性单号，状态 submitted
 *   - 状态与三份文档落盘，git 留痕恰好一条
 *   - 两次重查结果一致，创建请求流水账恰好一条
 * 单号：REQ-20261008-001
 */
async function createRequirementEndToEnd() {
  const environment = await bootAtbEnvironment();
  try {
    const result = await request(environment, 'POST', '/api/new', { type: 'req', title, description, attachments: [] });
    assert.equal(result.status, 201, '创建应返回 201');
    const afterCreate = readRequirements(environment);
    assert.equal(afterCreate.length, 1, '新条目应落盘');
    assert.deepEqual(readRequirements(environment), afterCreate, '重读一致（读无副作用）');
    assert.equal(environment.git.log().length, 1, '创建留痕恰好一条');
    assert.equal(creationRequests(environment).length, 1, '未夹带额外创建请求');
    console.log('✓ <一句话概括验证结果>');
  } finally {
    await environment.dispose();
  }
}

const cases = [createRequirementEndToEnd];
await runCases(cases);
```
