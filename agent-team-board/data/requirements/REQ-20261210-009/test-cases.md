# 测试用例 — REQ-20261210-009 设置模块的上架目标增加 NPM

> TDD 流程：分析阶段登记本单新行为的红灯用例（实现前必红的有效断言失败），实现后跑绿。

## 用例统计

- **总数**：9 条红灯用例，与 README 规格清单 SC-01～SC-09 一一对应（SC-01～SC-05 正常流程、SC-06～SC-09 异常流程），全部为真实行为用例（页面黑盒驱动 + 独立落盘观测），无占位断言。
- **规格维度与数量**：SC-01（已配置默认锁定）、SC-02（历史映射忽略）、SC-03（保存落盘）、SC-04（未配置提示不自动创建）、SC-05（确认代创建落盘）、SC-06（坏清单按未配置）、SC-07（取消代创建）、SC-08（失败反馈重试）、SC-09（在途防重复）各 1 条。
- **护栏边界（不占规格编号，无红灯用例）**：项目根无 `package.json` 的非 js 项目不出现 NPM 选项、面板与现状一致。该边界在现状即为绿（当前实现尚无任何 NPM 选项），不满足「登记用例必须因本单行为未实现而红」的红灯口径，按护栏口径不登记可执行用例；实现完成后由既有上架目标回归用例守护——这些既有用例全部运行在无 `package.json` 的项目上，若实现把 NPM 选项加给所有项目，它们的面板形态与持久化断言会暴露差异。
- **测试文件与方法**：全部在 `scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs`，方法名与规格编号一一对应（`test_SC_01_*` ～ `test_SC_09_*`）。
- **测试入口（atb/no-undeclared-entry-in-test 分区）**：ui 分区——项目 eslint.config.mjs 声明 `uiTest.startup: 'atb serve'`；用例经 helper 链 `i_openSettings`（scripts/tests/lib/setting_util.mjs）→ `i_openBoard`（scripts/tests/lib/lite-board.mjs，spawn `atb serve` 装配内存后端）→ 浏览器导航业务首页 `http://127.0.0.1:{port}/?project=/mock/project`。环境边界：litenvi-node 1.1.0 四门面（lite-fs 内存卷播种 `package.json` 与发布配置、lite-server 请求账本与响应闸门/故障注入、lite-child_process 虚拟子进程、lite-browser 共享页面）；显式 t_mock/t_inject 由骨架统一装配与清理；不 Mock 自研业务函数。
- **用例影响与变更说明**：核查范围为本仓全部涉及上架目标的既有测试——`scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs`（SC-RT-01～11）、`settings.test.mjs`（SC-SETTING 各例）、`settings-target-project-isolation.test.mjs`、`settings-layout-req-20261031-001.test.mjs`、`homepage-repository.test.mjs`。这些用例全部运行在无 `package.json` 的 `/mock/project` 上，选值与回显断言只涉及 `app-store`/`none` 且未断言单选总数；按护栏边界（无 package.json 项目不显示 NPM），本单实现不改变它们的面板形态与持久化口径——**无受影响用例，全部保留不改，无删除或断言放宽**。
- **续分析修订（2026-12-11，run-20261211-191420-3629；开发轮 run-20261211-931 交回分析）**：受影响用例 **SC-05 / SC-08 / SC-09**（`scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs` 的 `test_SC_05_确认后代创建需求条目真实落盘` / `test_SC_08_代创建失败反馈原因可重试` / `test_SC_09_创建在途禁用入口不重复创建`）。**修订依据**：三例把代建条目单号硬断言为 `REQ-20261008-001`（依据「计数器种子日期 20261008、初始 0」），但生产单号由 `scripts/lib/core.mjs` `f_reserveItemDir` 生成——日期戳取真实当天、计数器按日重置，播种的 20261008 计数器首次使用即滚到运行当天，该期望值在任何运行日都不可能成立，属用例期望值写错而非实现缺陷；开发已用动态单号复验三例的全部其余行为（恰次创建请求、载荷、落盘、README、submitted、面板反馈、失败反馈、重试、在途防重复）均符合规格。**修订动作（修改，非新增/删除）**：三例改为在成功回执落定后从面板捕获真实单号（「已创建需求条目 <单号>」），再以捕获的单号断言格式 `REQ-YYYYMMDD-NNN`、条目目录恰一个且与单号一致、README 与状态文件（submitted）真实落盘、面板回显——只改期望单号的获取方式，各例验证的业务行为与断言强度不变；引用块与方法名保持原文不变，无新增用例、无引用块新增、无断言放宽。既有回归用例（SC-01/02/03/04/06/07 及上架目标关联既有测试）不受影响。**修订后复测（2026-12-11）**：`node --test scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs` 9/9 通过（SC-05/08/09 修订后绿灯，SC-01/02/03/04/06/07 回归通过）；`npx eslint scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs` 0 错误 0 警告。

## 具体用例

### SC-01 项目已配置 npm 发布时打开上架目标面板：NPM 单选项出现且默认选中，App Store 与不涉及禁用不可改选，保存入口可用，面板显示锁定原因说明，无读取失败与脚本错误文案

##### SC-01 已配置npm项目默认选中NPM并锁定其他选项

正常流程。种子：发布配置当前项目「不涉及」+ 项目根 `package.json` 配置 `name` 与 `publishConfig.registry`；操作：打开设置「上架目标」面板并等读取落定。预期：NPM 选项存在且默认选中、其他两项禁用、保存可用、面板有锁定原因说明、无错误文案。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs",
  "method": "test_SC_01_已配置npm项目默认选中NPM并锁定其他选项"
}
```

### SC-02 项目已配置 npm 发布且全局配置存有该项目历史映射（如 App Store）时打开面板：仍默认选中 NPM 并锁定，历史存储值不回显为当前选择

##### SC-02 已配置npm项目忽略历史存储映射锁定NPM

正常流程。种子：`releaseTargets` 当前项目已存 `app-store` + `package.json` 已配置 npm 发布；操作：打开面板。预期：默认选中 NPM 且锁定，历史值不回显为当前选择。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs",
  "method": "test_SC_02_已配置npm项目忽略历史存储映射锁定NPM"
}
```

### SC-03 锁定项目点保存：恰一次保存请求且载荷目标为 npm，配置文件仅当前项目键更新为 npm、其他项目键不变，状态区显示已保存，刷新后回显 NPM 且仍锁定

##### SC-03 锁定项目保存NPM目标落盘并刷新回显

正常流程。种子同 SC-02；操作：点保存后刷新页面。预期：恰一次 POST（载荷 `releaseTarget:'npm'`）、配置文件仅当前项目键变 `npm`、刷新回显 NPM 且仍锁定。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs",
  "method": "test_SC_03_锁定项目保存NPM目标落盘并刷新回显"
}
```

### SC-04 项目有 package.json 但未配置 npm 发布（缺 name 或 publishConfig.registry）时：三个选项均可选且无存储映射时默认仍为不涉及，点选 NPM 后面板出现代创建需求条目提示与创建入口，不自动创建也不发创建请求，NPM 草稿保留并提示有未保存的更改

##### SC-04 未配置项目选择NPM出现代创建提示不自动创建

正常流程。种子：`package.json` 仅 `name` 无 `publishConfig.registry`；操作：打开面板、点选 NPM。预期：默认仍「不涉及」；NPM 可选；出现代创建提示与「创建需求条目」「暂不」入口；零创建请求；草稿保留并提示未保存。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs",
  "method": "test_SC_04_未配置项目选择NPM出现代创建提示不自动创建"
}
```

### SC-05 在代创建提示中用户确认创建：恰一次创建请求新建需求条目（类型为需求、标题或描述说明补齐 npm 发布配置），条目目录、README 与状态文件真实落盘且状态为待接受，面板提示创建成功并显示单号

##### SC-05 确认后代创建需求条目真实落盘

正常流程。种子同 SC-04；操作：点选 NPM 后点「创建需求条目」。预期：恰一次 `POST /api/new`（`type:'req'`，标题/描述说明补齐 npm 发布配置）；条目目录、README 与状态文件（`submitted`）真实落盘；面板提示成功并显示单号（生产单号日期戳取真实当天、计数器按日重置——单号运行时从面板成功回执动态捕获，再以捕获单号断言格式与落盘事实，不硬断言具体日期）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs",
  "method": "test_SC_05_确认后代创建需求条目真实落盘"
}
```

### SC-06 项目 package.json 内容非法或读取失败时：按未配置处理——默认仍为不涉及、不锁定、NPM 选项仍可选，面板无脚本错误文案

##### SC-06 坏packagejson按未配置处理不锁定

异常流程。种子：`package.json` 内容为非法 JSON；操作：打开面板。预期：回退默认「不涉及」、NPM 选项仍出现且可选（不锁定）、无脚本错误文案。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs",
  "method": "test_SC_06_坏packagejson按未配置处理不锁定"
}
```

### SC-07 代创建提示中用户取消：不发创建请求也不创建条目，NPM 草稿保留，随后保存恰一次保存请求且目标为 npm 并落盘

##### SC-07 取消代创建不发请求草稿保留可保存npm

异常流程。种子同 SC-04；操作：点选 NPM →「暂不」→ 保存。预期：全程零创建请求；NPM 草稿保留；保存恰一次 POST（载荷 npm）并落盘。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs",
  "method": "test_SC_07_取消代创建不发请求草稿保留可保存npm"
}
```

### SC-08 代创建请求失败：面板提示创建失败与服务端原因，需求条目目录不新增任何条目，创建入口恢复可用，重试后创建成功且共恰两次创建请求、恰一个新条目

##### SC-08 代创建失败反馈原因可重试

异常流程。种子同 SC-04；输入：`POST /api/new` 注入一次 400。预期：失败反馈带服务端原因、需求目录不新增条目；重试后恰一个新条目、共两次创建请求。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs",
  "method": "test_SC_08_代创建失败反馈原因可重试"
}
```

### SC-09 创建请求在途时：创建入口禁用并显示创建中、不可重复触发，放行回包后创建完成，全程恰一次创建请求、恰一个新条目

##### SC-09 创建在途禁用入口不重复创建

异常流程。种子同 SC-04；输入：闸门挂起 `POST /api/new` 回包。预期：在途期间入口显示「创建中…」并禁用、无重复请求；放行后恰一次请求、恰一个条目。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs",
  "method": "test_SC_09_创建在途禁用入口不重复创建"
}
```

## 执行命令

- 单文件（分析阶段红灯确认）：`node --test scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs`
- 全量（实现后跑绿）：`npm test`
- lint：`npm run lint`（eslint.config.mjs，0 错误 0 警告）

实现前的预期结果：上述 9 条用例各自在首个判别断言（NPM 选项存在性）处失败（ERR_ASSERTION，实际 0 个 NPM 单选项）——这是本单行为未实现的有效红灯；装配（面板打开、读取、既有选项）正常工作。
