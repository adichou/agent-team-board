# 用例 — BUG-20261216-001 插件清单版本与 package.json 不同步

## 用例统计

- 本单新登记红灯用例：**0 条**。原因：本单与 BUG-20261215-013 是同一缺陷的重复登记，修复（三份插件清单对齐 2.0.1，提交 36357b973）已合入 dev，本单没有任何待实现的新行为，预期行为由既有守护用例覆盖且当前为绿——不存在可登记的有效断言红灯（refine done 以 `--no-red-tests` 声明，按规则本轮不保留任何 code-ref-js 引用块）。
- 各预期行为覆盖：EXPECT-01（三份清单版本一致、守护用例全绿）由既有用例覆盖，见下节核查说明。
- 用例影响：本单不改任何源码与测试，**无既有用例受影响**。核查范围：同文件的 SC-NPM-01/02/03/04/05 与 S1–S4、SC-SKILL-04-01/02、SC-CLAUDE-01 全部在本单工作区实测，结果见下；其余测试文件不读取清单版本，与本单无关。
- 静态检查：`npm run lint` 0 错误 0 警告。

### 工作区实测记录（分支 atb/BUG-20261216-001，与 dev 同步至 e12f60aa8）

| 命令 | 结果 |
| --- | --- |
| `npm install` | 安装 130 个包，无错误 |
| `node --test scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` | 12/12 通过（装依赖前 SC-NPM-04/05 因工作区无 node_modules 报「npm 依赖未准备：cron-parser」，属装配差异，与本单无关；安装后全绿） |
| `npm run lint` | 0 错误 0 警告 |

## 具体用例

### EXPECT-01 三份插件清单版本与 npm 包版本保持一致，守护用例全绿

- 既有覆盖：SC-NPM-02「包入口存在且各清单版本一致」（`scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs`，方法 `testNpmPackageVersions`，登记于 REQ-20261126-001）。它模拟 `npm pack` 打包后逐份断言 `.codex-plugin/plugin.json`、`.zcode-plugin/plugin.json`、`.claude-plugin/plugin.json` 的 version 等于 package.json 的 version，同时覆盖仓库清单与包内清单两处，正是拦截本单现象的守护用例；当前在工作区实测通过（见统计节），即 EXPECT-01 已满足，无需也不应新增重复用例。
- 登记时点验证：SC-NPM-02 当时稳定失败（`.codex-plugin` 2.0.0 ≠ package.json 2.0.1），该红灯已由 BUG-20261215-013 承接并消红，其复现记录与红灯证据见 013 条目文档，本单不复述登记。

## 未覆盖范围

- REQ-20261215-004 SPEC-19 第①步版本检查漏查 `.codex-plugin/plugin.json` 的行为缺口（详见 design.md「范围外发现」）不在本单登记红灯：属已合入需求的实现缺口，超出本单「清单版本漂移重复登记」的范围，建议人工单独登记后由对应条目产出红灯用例。
- 守护用例只在测试执行时（定时测试、发布前全量）拦截清单漂移，本单不为「漂移的即时发现」新增护栏（护栏用例不登记）；发布链路内的检查补齐由上述范围外条目承接。
