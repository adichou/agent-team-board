# 测试用例 — REQ-20261226-001 2.0.3 发布检查第 1 次

> 本条目是发布检查记录单（看板自动创建、标题形如「2.0.3 发布检查第 1 次」）。它以**人工检查**为验收方式，
> 本轮分析按发布检查类条目口径声明无红灯用例，不登记任何 code-ref 引用块。

## 用例统计

- 总数：0（本轮无新增登记用例，文档中没有 code-ref 引用块）。
- 原因：本单没有可产出有效红灯用例的「本单新行为」。它是版本从不稳定变为稳定时看板自动创建的检查记录单，正文是发布动作清单（把版本号 2.0.3 写进 dev 并提交、逐项检查发布变更清单、逐份核对发布文档、处理结论留痕进 test-report.md），不改变产品行为；处理结果由人工对照 README「验收标准」核对 test-report.md 验收，不为它伪造红灯用例。发布检查类条目的规格与用例映射要求随无红灯声明一并豁免。
- 既有护栏（不属于本单登记，仅供开发与人工核对时参考，归属各自原条目）：版本号写入后的一致性由 `scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` 的包清单版本一致用例守护；`scripts/tests/config/package.test.mjs` 核对依赖登记。开发处理本单时按项目 v2 口径执行 `npm run lint` 与上述关联用例即可，无需新写。

## 具体用例

本单无新增自动化用例，各检查项的验收方式如下（均以人工核对 test-report.md 留痕为准）：

| README 验收项 | 验收方式 | 证据位置 |
| --- | --- | --- |
| 版本号写入并提交（四处版本字段均为 2.0.3） | 人工核对各文件版本字段与 dev 提交；既有包清单版本一致用例作护栏 | test-report.md |
| 发布变更清单逐项检查（16 项，四组） | 人工对照清单对比页逐项核对留痕 | test-report.md |
| 路径可达性（配置文件 5 项 + 对外接口文件 8 项） | 人工核对文件存在与 package.json 声明入口可达 | test-report.md |
| 描述准确性（SKILLS 文件 1 项 + 产品使用文档 2 项） | 人工对照已合入条目及实际代码核对 | test-report.md |
| 发布文档逐份核对与 CHANGELOG 2.0.3 段落 | 人工逐份核对，含 `_en.md` 翻译 | test-report.md、各根文档 |
| 许可证正文唯一（根目录仅 LICENSE） | 人工核对根目录文件清单 | test-report.md |
| 处理结论留痕四项 | 人工核对 test-report.md 内容完整 | test-report.md |
| 动作边界（不推送、不上传、不代点发布） | 人工核对提交记录与发布状态未被改动 | Git 提交记录 |

## 复核命令（开发处理前后、人工核对时均可直接执行）

以下命令都在仓库根目录执行，只读、不改文件；输出供 test-report.md 留痕。

```bash
# 1. 版本号：三份清单与锁文件顶部、根包应全部显示 2.0.3
grep -n '"version"' package.json .claude-plugin/plugin.json .zcode-plugin/plugin.json
node -e 'const l=require("./package-lock.json");console.log(l.version,l.packages[""].version)'

# 2. 路径可达性：16 个变更项文件逐个确认存在（任一输出 MISSING 即不通过）
for f in skills/atb-dev/tech/node.md arch/protected-paths.json arch/stack-public-api.json \
  eslint.config.mjs package-lock.json package.json AGENTS_en.md AGENTS.md \
  scripts/atb.mjs skills/atb-dev/SKILL.md skills/atb-refine/SKILL.md skills/atb-refine/v2.md \
  skills/atb-req/batch.md skills/atb-req/closeout.md skills/atb-req/SKILL.md \
  skills/references/stack-support.md; do [ -e "$f" ] && echo "ok $f" || echo "MISSING $f"; done
# 入口：bin.atb 指向的包装器存在，且包装器最终执行的 scripts/atb.mjs 存在
node -e 'const p=require("./package.json");console.log(p.bin)'
grep -n 'scripts/atb.mjs' bin/atb

# 3. 许可证正文唯一：只应列出 LICENSE 一行
ls LICENSE*

# 4. 变更记录：应出现 2.0.3 段落标题
grep -n '^## 2.0.3' CHANGELOG.md CHANGELOG_en.md

# 4b. 命令行文档（人工确认纳入核对范围）：中英文两份都在，且命令数一致
ls API-bin.md API-bin_en.md
grep -c '^## ' API-bin.md API-bin_en.md

# 5. 静态检查与既有护栏
npm run lint
node --test scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs scripts/tests/config/package.test.mjs
```

## 未覆盖范围

- 发布动作本身（合并 dev 到 main、打标签、推送、npm 上传）由人工在看板点「发布」发起，十三步清单的机制由发布模块来源条目的既有用例覆盖，不在本单范围。
- `API-bin.md` / `API-bin_en.md` 不在未覆盖范围内：人工已确认（2026-12-26）纳入「产品使用文档」核对范围，按 README 验收标准逐项核对，复核命令见上方第 4 节。

## 影响与核查说明（四道固定检查结论）

- 影响通道：本单的对象是「发布检查记录」本身，不经列表下发、导入导出、深链、定时任务等通道到达用户；受影响路径只有发布动作清单的四项（版本号写回、变更清单检查、发布文档核对、test-report.md 留痕），已逐项列入 README 验收标准，由人工核对。
- 控件清单：本单不新增、不改动任何可点击控件，不涉及界面改动，无需界面展示节与 ui-demo.html。
- 测试数据形状：本轮不新增用例、无测试数据；版本号写回的目标位置以仓库实际文件为准（package.json、package-lock.json、`.claude-plugin/plugin.json`、`.zcode-plugin/plugin.json`），不虚构清单文件。
- 调用链：本单为需求条目，无 Bug 根因定位；清单依据的 94 个已合入条目各自在自身条目内分析与修复，不在本单重复定位。
