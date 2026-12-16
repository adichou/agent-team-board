# 测试用例 — BUG-20261215-013

## 用例统计

总数：登记红灯用例 1 个（SC-01，引用既有用例 SC-NPM-02 的具名回调 testNpmPackageVersions，当前为真实断言红灯）；护栏用例不登记（SC-NPM-01 / SC-NPM-03 / SC-NPM-04 / SC-NPM-05 与清单版本数据无关，dev 全量口径核实保持通过）；本轮新登记引用块 1 个，领取时条目无既有引用块。

| 预期行为（规格编号） | 用例 | 文件 / 方法 |
| --- | --- | --- |
| EXPECT-01 | SC-01 | scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs / testNpmPackageVersions |

测试文件与入口：scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs（bin/commands 分区，REQ-20261126-001 登记的既有用例文件）。本单不新写用例：修复是三份插件清单的版本号数据对齐，验收标准就是该文件 SC-NPM-02 已断言的「三份清单 version = package.json version」，再写一个等价断言没有增量价值，所以直接引用既有红灯作为本单登记的红灯用例。

用例影响（无既有用例修订，反查留档）：

- 影响通道核对（受影响对象：插件清单版本）：① dev 全量测试 SC-NPM-02（本单现象，即登记用例）；② 发行包内容——三份清单随包分发，SC-NPM-01 断言收录但不读版本，不受影响；③ 生产代码不读清单版本（全仓检索 scripts/ 无读取点），无内部消费方。外部宿主按清单版本识别插件的用户可见后果归 BUG-20261215-012。
- 既有用例反查（按被改数据反查引用它的测试文件）：全仓检索 plugin.json 的测试引用仅 plugin-publish-req-20261126-001.test.mjs 一个文件——SC-NPM-02 受影响（当前红灯，清单对齐 2.0.1 后转绿，即本单验收）；SC-NPM-01 / SC-NPM-03 / SC-NPM-04 / SC-NPM-05 不读版本，不受影响。scripts/tests/ui/build 各文件出现的「2.0.0」是发布表单夹具字面量，与真实清单无关。
- 工作区装配差异说明：本单登记用例 SC-NPM-02 走 f_setupPack（不建模拟 Agent），在分析工作区可真实执行，红灯为有效断言红灯（实测两次：退出码 1、stderr 为空、ERR_ASSERTION）；同文件 SC-NPM-04 / SC-NPM-05 走模拟 Agent 安装环境，在本工作区因依赖未准备（报「npm 依赖未准备：cron-parser」，工作区无 node_modules、依赖沿共享存放根解析）跑不绿，属装配差异而非行为失败——看板 dev 全量口径（当次运行 cr-mxnzfvub-l5ty 及 012 记录的连续三次全量）均只挂 SC-NPM-02 一例。

执行与结果（分析口径，在条目工作区实测）：

- lint：`npm run lint`——0 错误 0 警告。
- 本单关联用例：`node --test --test-name-pattern '^SC-NPM-02 包入口存在且各清单版本一致$' scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs`——当前红灯：ERR_ASSERTION `'2.0.0' !== '2.0.1'`（.codex-plugin/plugin.json 断言处），退出码 1；红灯为开发输入，三份清单改为 2.0.1 后应转绿。

## 未覆盖范围

- UC-01 修复提交范围约束（只改三份清单版本号、不夹带其他文件）：属收口提交范围的人工核对项（结论：不做——数据变更的验收已由 SC-01 引用的 SC-NPM-02 覆盖，提交范围用 git diff 人工核对更直接；约束同时记录于 README「不可改变的边界」与 design.md「风险与边界」）。
- UC-02 「写回版本号并提交」今后自动更新插件清单、发布前检查提醒清单版本不一致：机制修复归 BUG-20261215-012，已排入计划（结论：不做——该行为属于 BUG-20261215-012 的规格范围，本单不重复登记其用例）。
- UC-03 npm 已发布的 2.0.1 包内清单仍旧号：是否补发由人工决定，不在本单自动化范围（结论：不做——重发与否由人工决定；仓库与下次打包从修复起即正确，见 design.md 风险与边界）。

## 具体用例

### EXPECT-01 三份插件清单版本与 npm 包版本一致（存量对齐）

三份插件清单版本与 npm 包版本一致（存量对齐）： 前置为仓库 package.json 已是发行版本 2.0.1（package-lock.json 同为 2.0.1）；操作为把 .zcode-plugin/plugin.json、.claude-plugin/plugin.json、.codex-plugin/plugin.json 三份清单的 version 从 2.0.0 改成 2.0.1，每份只替换 version 字段的值，其余字段、顺序与文件格式不变；预期为三份清单版本与 package.json 一致，SC-NPM-02 转绿，dev 全量测试不再因本单挂红，下次打包时包内三份清单即为正确版本；验收为复现步骤 2 的命令通过。

#### 正常流程

##### SC-01 包入口存在且三份插件清单版本与 npm 包一致

- 对应预期：EXPECT-01。说明：引用 REQ-20261126-001 登记的既有用例 SC-NPM-02（具名回调 testNpmPackageVersions）作为本单登记的红灯用例——该用例把真实仓库模拟 npm pack 后逐份断言包内三份清单 version 等于 package.json version，当前实际 2.0.0 ≠ 2.0.1，断言失败即本单红灯；开发把三份清单改为 2.0.1 后转绿，即修复验收。
- 前置数据：仓库工作区检出本单分支（package.json 2.0.1，三份插件清单 2.0.0，当前存量状态）。
- 真实入口操作：node --test 按下方命令精确执行该具名用例（用例内部经 i_packAtbSnapshot 模拟 npm pack 并读取包内清单）。
- 预期（当前，红灯）：`.codex-plugin` 清单版本断言处失败，ERR_ASSERTION `'2.0.0' !== '2.0.1'`，退出码 1；预期（修复后，转绿）：三份清单断言全部通过，退出码 0。
- 独立观测：断言读取的是真实仓库文件模拟打包的产物清单，不是预置结果；逐份比较清单 version 与 package.json version。
- 实际文件/方法：scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs / testNpmPackageVersions
- 本轮执行命令（条目工作区）：

```bash
node --test --test-name-pattern '^SC-NPM-02 包入口存在且各清单版本一致$' scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs
```

```code-ref-js
{
  "path": "scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs",
  "method": "testNpmPackageVersions"
}
```
