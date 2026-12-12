# 设计 — REQ-20261211-004 定时任务的用例耗时告警支持登记例外：分析清楚的用例在登记的上限内不告警

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

定时任务全量测试后统计每条用例耗时，单条严格大于 2000 毫秒就进 `slowCases` 告警
（`scripts/lib/cron-tasks.mjs` 的 `f_parseCaseDurations` + `f_slowCasesSummaryText`，
REQ-20261203-003 SPEC-06）。现状只解析用例名与 `duration_ms`，没有用例所在文件；
同名用例多（2026-12-10 全量里有 73 个用例名重复出现），只按名字登记例外会命中多条。
本单给耗时告警加「例外登记」：人工按「文件 + 用例名」登记合理上限，未超上限不告警。

## 方案

### 1. 文件名怎么来：测试命令附加一路 sidecar reporter（已定问题 1 的定案）

`node --test` 的 TAP / spec 输出都不带用例所在文件（node v22.12.0 实测确认：glob
多文件模式下两种 reporter 的顶层都没有文件级条目；内置 json reporter 在 v22 已移除）。
而 `node --test` 支持自定义 reporter：事件流里 `test:pass` / `test:fail` 事件自带
`file`（用例所在文件的绝对路径）与 `details.duration_ms`。因此定时任务第二段测试命令改为：

```
npm run test:coverage -- --test-reporter=tap --test-reporter-destination=stdout \
  --test-reporter=<sidecar.mjs 绝对路径> --test-reporter-destination=<事件文件绝对路径>
```

- **不影响现有解析**：显式指定的第一路 `tap → stdout` 与现在的输出完全一致，通过数 /
  失败数、失败归属、（回退口径下的）耗时解析全部照旧。
- **sidecar reporter**（一个约 20 行的 ESM 模块）：运行前由定时任务写到
  `<dataDir>/runtime/cron/slow-case-reporter.mjs`（运行数据目录，每次运行前重写，不进
  Git）；内容是默认导出的 async generator，把 `test:pass` / `test:fail` 事件逐行输出
  JSON：`{ file, name, nesting, durationMs }`。运行结束时删除事件文件
  `<dataDir>/runtime/cron/tmp-case-events-<runId>.jsonl`（成功、失败、终止都清）。
- **耗时统计换源**：`slowCases`（以及例外判定）改从事件文件读取 `file + name +
  durationMs`；文件路径归一为相对项目根、正斜杠后进账本。
- **回退口径（本单失败不劣化现状）**：事件文件缺失或为空（项目脚本不接受附加参数、
  reporter 写文件失败等）时，回退到现有 TAP 解析——告警照常，但元素不带 `file`，
  界面这类行不显示「登记为例外」按钮。运行成败不受 sidecar 影响。
- **npm `--` 透传**：`npm run x -- args` 把附加参数拼到脚本尾部（npm 7+ 行为），
  项目契约不变（仍是 `npm run test:coverage`，REQ-20261209-001 两段编排不动）。

### 2. 例外清单放哪、怎么留痕（已定问题 2 的定案）

- 位置：`<项目>/agent-team-board/data/cron/slow-case-exceptions.json`（用户数据，随
  项目进 Git；`runtime/` 被 .gitignore 忽略，所以不放 runtime）。
- 结构：

  ```json
  {
    "version": 1,
    "exceptions": [
      {
        "id": "sle-<时间戳>-<随机>",
        "file": "scripts/tests/ui/build/build-skills-doc.test.mjs",
        "name": "SC-SKILL-02 技能核对提示词与启动门禁",
        "limitMs": 7600,
        "reason": "流程需要 49 次点击，单独运行 3.8 秒",
        "createdBy": "web",
        "createdAt": "2026-12-11T00:00:00.000Z",
        "updatedAt": "2026-12-11T00:00:00.000Z"
      }
    ]
  }
  ```

- **登记人口径**：看板网页端没有账号体系，「登记人」由系统自动记录为入口标识
  `web`（将来有账号体系再扩展），登记 / 更新时间由系统记 ISO 时间。
- **Git 留痕**：登记、修改、撤销成功保存清单后，走 `git-flow.mjs` 既有
  `i_commitPaths` 通道（pathspec 只圈清单文件、`commit --only`、只 commit 不 push、
  不切分支），主题 `chore: 用例耗时例外登记/修改/撤销 <file> #<用例名>`。仿
  `i_commitItemDeletion` 的「永不抛错」包装：非 git 仓库、清单被 .gitignore、提交
  失败都不回滚清单保存，操作响应里带「Git 留痕未完成」的可读原因，界面提示。
- **幂等**：同一条用例（file + name 相同）已在清单时再点登记，返回「已登记」并引导
  走修改，不创建重复条目。

### 3. 判定规则与账本

- 匹配键 = 清单 `file`（相对项目根、正斜杠）+ `name`，精确相等；同一文件内同名用例
  视为同一用例共用同一条例外（无法区分，等价合并，写明依据）。
- 每轮运行结束时判定并随该轮账本落快照（查看历史不受之后清单变化影响）：
  - `slowCases`（告警的）：元素从 `{ name, durationMs }` 扩展为
    `{ file?, name, durationMs, exceptionLimitMs? }`——`exceptionLimitMs` 存在表示
    「已登记例外且超上限」（file 存在表示拿到了文件信息）；
  - 新增 `slowExceptionsOk`：`[{ file, name, durationMs, limitMs }]`，已登记例外且
    未超上限的条目（供界面「另有 M 条…」展示，不进告警）；
  - 摘要首行改「用例耗时告警：N 条用例超过上限」（N 只计告警条数），超限例外行尾带
    「（已登记例外，上限 X 秒）」；判定按同一份清单一次算完，登记 / 撤销只影响
    之后的新轮。
- 判定逻辑做成纯函数（输入：带 file 的耗时清单 + 例外清单；输出：告警集 + 合理
  例外集），便于黑盒测试与回归。

### 4. API 与界面

- API（挂 `f_handleCronApi`，`?project=` 同域）：
  - `GET /api/cron-tasks/slow-case-exceptions`：清单视图；
  - `POST /api/cron-tasks/slow-case-exceptions`：登记（file、name、limitMs、reason）；
  - `PUT /api/cron-tasks/slow-case-exceptions/:id`：修改上限 / 理由；
  - `DELETE /api/cron-tasks/slow-case-exceptions/:id`：撤销。
  - 校验在服务端再做一遍：limitMs 必须是大于 2000 的整数、reason 非空，违规返回
    400 与可读原因；清单不变。
- 界面（沿用现有卡片与 `.modal-wrap / .modal` 弹窗样式，细节见 README 界面设计与
  `ui-demo.html`）：耗时告警块每行加「登记为例外」按钮（有 file 才显示）；超限例外
  行尾加例外标注；块下加「另有 M 条已登记例外在合理耗时内 [展开]」非告警行（展开列
  条目与耗时）；「查看全部例外（K 条）」打开清单管理弹窗（列表 + 修改 + 撤销，撤销
  走确认框）；登记 / 修改共用一个弹窗（上限预填「该轮耗时 + 3000 毫秒」换算成秒、
  保留一位小数，理由必填，校验失败行内红字提示且现场保留）。
- i18n：新文案全部中英文同步登记（`scripts/web/i18n.js`，中文为键）；首行词条
  「用例耗时告警：◇ 条用例超过 2 秒」更新为「◇ 条用例超过上限」；定时任务页脚
  功能说明第三条同步改写（含 EN）。

### 5. 开源选型（REQ-20260909-015）

不引入新的开源库：文件名采集用的是 Node 内置 `node:test` 自定义 reporter 能力
（零依赖），清单读写与 Git 留痕复用项目既有门面与 `git-flow.mjs` 通道。无合适库
可引入的原因：需求核心是解析本项目测试运行器的事件流并落自有账本，社区无维护中的
专用小库，自研量级约几十行。本单不创建 licenses.md（未使用开源库）。

## 风险与边界

- **sidecar 失败不劣化**：任何 sidecar 异常都回退现状口径（告警照常、无 file、无
  登记按钮），不能让登记机制影响运行成败或告警本身。
- **npm 版本**：`--` 透传依赖 npm 7+；更老 npm（项目环境已少见）附加参数不生效，
  事件文件缺失走回退口径，不报错。
- **历史运行**：判定快照随轮落账，登记 / 撤销只影响之后的新轮；历史明细渲染读账本
  自身字段（`exceptionLimitMs`、`slowExceptionsOk`），不重算。
- **并发**：登记 / 修改 / 撤销是低频人工操作，清单写入用读-改-写整文件覆盖；运行
  期间判定读当时清单即可，不做文件锁。
- **测试装配**：黑盒用例经 lite 链真实页面 + npm 用户命令替身驱动（命令替身同时
  产出 TAP stdout 与事件文件两个边界产物），Git 用内存真实 git 验证留痕提交；
  时钟沿用 lite-timer 注入（与 cron-coverage-duration 同型装配）。
