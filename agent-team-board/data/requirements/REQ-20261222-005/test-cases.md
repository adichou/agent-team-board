# 测试用例 — REQ-20261222-005 构建一致性检查的端口探测去硬编码，并优先探测 beta 模式端口

> v2 模式（项目清单声明 litenvi-node）。本单由 `atb new req` 直接登记、无独立分析轮，用例与本文档由开发轮补齐：4 条新增用例先在 dev 版实现上跑红（同一份用例代码、仅实现不同），再随本单实现转绿。红灯实测证据见「用例统计」。

## 用例统计

总数：新增 4 条（SC-01 ～ SC-04），全部为真实行为用例；另有既有回归引用 1 条（SPEC-04 → BUG-20261218-013 SC-04），护栏 G1 / G2 承接放行口径但不登记（护栏用例不登记口径）。文件与方法：

| 文件（分区） | 用例 | 状态 |
| --- | --- | --- |
| `scripts/tests/bin/tasks/build-consistency-port-probe-req-20261222-005.test.mjs`（bin/tasks） | SC-01 ～ SC-04（`testBuildConsistencyPortsComeFromLaunchMode`、`testBetaPortProbedBeforeDefault`、`testEnvPortProbedFirst`、`testInvalidEnvPortIgnored`） | 实现前 4 例全红 → 实现后 4 例全绿 |

红灯实测（2026-12-22，条目工作区；把实现还原为 dev 版后用最终用例代码实跑）：SC-01 红「build-consistency.mjs 不应再保留端口字面量 8888/7777（实际：[8888,7777]）」；SC-02 / SC-03 / SC-04 各红「……应拒绝（实际退出码 0）：merged=1」——旧实现先探 default 端口、忽略 ATB_PORT，8888 / 7777 上的同源服务先命中即放行，合回照常成功。统计：# tests 4 / # pass 0 / # fail 4；换本单实现后同一份用例 # pass 4 / # fail 0。

规格维度与用例编号：SPEC-01 → SC-01；SPEC-02 → SC-02；SPEC-03 → SC-03、SC-04；SPEC-04 → SC-05（引用既有用例）；SPEC-05 → 豁免专用用例（理由见该节）。

分区与入口记录：新文件在 bin 分区，每例都以真实 atb CLI 命令驱动（SC-01 `loop check`、SC-02 ～ SC-04 `loop mergeback`），经 mock agent 宿主终端发起（initAdapter + Bash，helper 链 `f_world` → `i_createMockAgent`）；环境边界走 litenvi-node 门面（lite-fs 内存卷、仓库根在 exclude 清单透传真实盘 + lite-child_process + lite-cmd-git 真 Git + lite-http / lite-server 内存世界），npm 边界装配可配置替身，健康探测全部落内存世界、不触真实 8888 / 7777；执行侧环境变量 ATB_PORT 经 mock agent 宿主环境注入（适配器创建后固定，每个取值一个独立执行者——与 BUG-20261217-026 注入 ATB_DIR 同款）。不涉及 export / ui / config 分区（本单无界面、无新公开导出）。

用例影响（对既有用例的反查清单，全部实测核对）：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| BUG-20261218-013 SC-04 受管项目由异构服务承载时 mergeback 被拒绝 | `scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs` → `testMergebackRefusedWhenBoardServiceIsAnotherBuild` | SPEC-02（探测顺序对调） | 假服务挂在 8888；新顺序先探 7777（无服务回落）再探 8888，拒绝仍发生、文案仍点名 8888——断言不绑定探测次序 | 不修订（实测通过） | `node --test scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs` |
| 同文件 SC-01 ～ SC-03、SC-06 ～ SC-07（本体项目路径与提示词） | 同上 | 无 | 本体项目路径在端口探测前短路，不涉探测顺序 | 不修订（实测通过） | 同上 |
| 同文件护栏 G1（无服务放行）、护栏 G2（同源放行） | 同上 | SPEC-04（其余判定口径不变） | 探测顺序对调后放行路径仍成立 | 不修订（实测通过；护栏用例不登记） | 同上 |
| REQ-20261206-002 各用例（含缺省端口 7777 / 8888 与 ATB_PORT 不继承断言） | `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` | 无（launch-mode 本单只读不改，i_modeDefaultPort 未变） | 无 | 不修订（实测通过） | `node --test scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` |

### 未覆盖范围

- `atb serve --port N` 启动的服务，端口号只存在于那次启动参数里，其他 CLI 执行探测不到——README SPEC-03 已知限制，本单不覆盖；「显式端口服务不受阻碍」的放行口径由既有护栏 G1（无服务放行）同路径承接。
- ATB_PORT 与模式缺省端口取值相同的重复探测场景未单列：探测命中即返回、无副作用，行为与 SC-02 / SC-03 已覆盖的序列一致。

## 场景登记

- SCEN-1 双模式服务并存且都登记本项目，先比对 beta 端口上的服务（对应：SPEC-02 SC-02）
- SCEN-2 执行侧环境带合法 ATB_PORT，先探它指向的端口，命中异构服务即拒绝并点名该端口（对应：SPEC-03 SC-03）
- SCEN-3 ATB_PORT 未设置或取值不合法（非数字、超范围），忽略不报错，顺序与未设一致（对应：SPEC-03 SC-04）
- SCEN-4 改缺省端口只动 launch-mode，build-consistency 源码无端口字面量且 CLI 照常可用（对应：SPEC-01 SC-01）
- SCEN-5 异构服务承载本项目时拒绝、同源与无服务放行（对应：SPEC-04 SC-05，由 BUG-20261218-013 既有用例与护栏承接）

## 具体用例

### SPEC-01 端口去硬编码

> 规格原文：端口不再写死：探测用的端口只取自 lib/launch-mode.mjs 的模式缺省端口（i_modeDefaultPort），build-consistency.mjs 不再保留自己的端口字面量。缺省端口只有一处定义。

##### SC-01 源码无端口字面量、端口经 launch-mode 取得且 CLI 照常可用

- 对应规格：SPEC-01；实际文件/方法：`scripts/tests/bin/tasks/build-consistency-port-probe-req-20261222-005.test.mjs` → `testBuildConsistencyPortsComeFromLaunchMode`。
- 输入：真实 atb CLI 的 `loop check`（经 mock agent 宿主终端发起，加载本单改动后的模块图）；本仓工作区 `scripts/lib/build-consistency.mjs` 原文（lite-fs 门面读仓库工作区，仓库根在 exclude 清单透传真实盘），espree 静态解析，不 import 生产 i_ 导出。
- 预期 1：`loop check` 退出码 0（本模块是不导入 core / batch 的叶子模块，新增 launch-mode 导入有依赖环风险，真实命令冒烟守护命令面不破）；预期 2：全文件数字字面量不含 8888 与 7777（行为用例无法区分「再次硬编码」与「经 launch-mode 取得」，故以 AST 字面量扫描守护，修订依据即本条规格对象是源码文本本身）；预期 3：恰好一条来自 `./launch-mode.mjs` 的导入声明且具名导入包含 `i_modeDefaultPort`。
- 实现前红灯：字面量扫描得 [8888, 7777]。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/build-consistency-port-probe-req-20261222-005.test.mjs",
  "method": "testBuildConsistencyPortsComeFromLaunchMode"
}
```

### SPEC-02 探测顺序：先 beta 模式缺省端口，再 default 模式缺省端口

> 规格原文：探测顺序：先探 beta 模式的缺省端口，再探 default 模式的缺省端口。

##### SC-02 双模式服务并存时先比对 beta 端口上的服务

- 对应规格：SPEC-02；实际文件/方法：同文件 → `testBetaPortProbedBeforeDefault`。
- 输入：普通受管项目 1 条待合回条目（并发缺省，上报只登记待合回）；beta 缺省端口 7777 挂承载本项目且构建根不同的假看板服务，default 缺省端口 8888 挂承载本项目且构建根同源的假看板服务（lite-server 内存世界虚拟服务）；`loop mergeback`。
- 预期 1：mergeback 非 0 退出，拒绝文案点名 beta 端口 7777 与该端口服务的构建根（若先探 default，8888 同源服务会先命中放行）、点名执行构建根；预期 2：不产生合回（dev HEAD 不变）。
- 实现前红灯：退出码 0、merged=1（8888 同源服务先命中放行）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/build-consistency-port-probe-req-20261222-005.test.mjs",
  "method": "testBetaPortProbedBeforeDefault"
}
```

### SPEC-03 同时探测 ATB_PORT：合法时最优先，不合法或未设置时忽略

> 规格原文：同时探测环境变量 ATB_PORT 指向的端口（2026-12-22 人工定案）：执行侧环境里设有 ATB_PORT 且是合法端口号（1–65535 的整数）时，把它排在最前面先探，其次才是 beta、default 的缺省端口；与 serve 命令解析端口的优先级一致（ATB_PORT 高于模式缺省值）。取值不合法或未设置时忽略，不影响后两个端口的探测。已知限制：`atb serve --port N` 启动的服务，端口号只存在于那次启动的参数里，其他 CLI 执行看不到，本单不覆盖。

##### SC-03 合法 ATB_PORT 最优先探测，命中异构服务时拒绝并点名该端口

- 对应规格：SPEC-03；实际文件/方法：同文件 → `testEnvPortProbedFirst`。
- 输入：执行侧环境（mock agent 宿主环境）带 ATB_PORT=51966；51966 挂承载本项目且构建根不同的假服务，beta 缺省端口 7777 挂承载本项目且构建根同源的假服务；`loop mergeback`。
- 预期 1：mergeback 非 0 退出，拒绝文案点名 ATB_PORT 端口 51966 与该端口服务的构建根（证明 ATB_PORT 先于模式缺省端口被探测）、点名执行构建根；预期 2：不产生合回。
- 实现前红灯：退出码 0、merged=1（ATB_PORT 被忽略，7777 同源服务命中放行）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/build-consistency-port-probe-req-20261222-005.test.mjs",
  "method": "testEnvPortProbedFirst"
}
```

##### SC-04 不合法 ATB_PORT 被忽略且探测顺序与未设一致

- 对应规格：SPEC-03；实际文件/方法：同文件 → `testInvalidEnvPortIgnored`。
- 输入：同一个待合回现场下，逐个以独立执行侧环境携带不合法取值（`'abc'` 非数字、`'70000'` 超出端口上界——适配器创建后 env 固定，每个取值一个独立执行者）执行 `loop mergeback`；beta 缺省端口 7777 挂承载本项目且构建根不同的假服务，default 缺省端口 8888 挂承载本项目且构建根同源的假服务。
- 预期 1：每个不合法取值下 mergeback 都非 0 退出，拒绝文案点名 beta 端口 7777 与该端口服务的构建根（ATB_PORT 被忽略、顺序与未设一致），不因取值不合法报错；预期 2：不产生合回。
- 实现前红灯：退出码 0、merged=1（8888 同源服务先命中放行）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/build-consistency-port-probe-req-20261222-005.test.mjs",
  "method": "testInvalidEnvPortIgnored"
}
```

### SPEC-04 其余判定口径不变

> 规格原文：其余判定口径不变：命中承载了本项目（health.projects 含项目根）的服务后，服务构建根与执行构建根同源才放行；探测不到服务或项目不在任何服务列表里时照旧放行。

##### SC-05 既有判定口径回归（异构拒绝 / 同源放行 / 无服务放行）

- 对应规格：SPEC-04；实际文件/方法：`scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs` → `testMergebackRefusedWhenBoardServiceIsAnotherBuild`（既有用例，本单实测保持通过）。
- 输入：受管项目 1 条待合回条目；8888 端口假看板承载本项目且构建根不同；`loop mergeback`。
- 预期：拒绝并点名服务端口 8888、服务构建根与执行构建根——探测顺序对调后该用例语义不变（先探 7777 无服务回落 8888），实测通过。同源放行（护栏 G2）与无服务放行（护栏 G1）由同文件两条护栏用例实测保持通过，护栏按口径不登记；「项目不在任何服务列表里时放行」由护栏 G1 的假服务缺席路径与护栏 G2 的同源命中路径共同承接。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs",
  "method": "testMergebackRefusedWhenBoardServiceIsAnotherBuild"
}
```

### SPEC-05 头注释与相关文档同步

> 规格原文：头注释与相关文档同步：build-consistency.mjs 头注释里「探测本机两个模式的缺省端口（default 8888 / beta 7777）」的表述改为如实描述。

豁免专用用例：头注释是文档同步、无独立可观察行为，表述由人工评审与收口自查核对；其结构面（无端口字面量、端口经 launch-mode 取得）已由 SC-01 静态守卫覆盖。已同步的内容见 design.md「开发轮记录」。
