# BUG-20261225-006 eslint 镜像基线清单仍引用 6 个已删除测试文件，REQ-20261215-007 SC-03 用 ENOENT 崩溃

- 状态：submitted（待人工接受）
- 引入来源：REQ-20261221-004（测试提交 8b662d95e 删除 7 个存量测试文件，未同步清理 scripts/tests/config/eslint.config.test.mjs 的 f_AFFECTED_FILES 镜像基线清单；经 `atb list` 核验该单存在、状态 merged）
- 归属：独立 Bug（引入来源与证据链见 design.md）
- 创建：2026-12-25（本轮全量诊断登记）
- 分析修订（2026-12-25 refine）：诊断登记「6 个已删除文件」，逐条核实实为 **7 个**（漏计 `scripts/tests/ui/requirements/declare-config-review-req-20261220-009.test.mjs`，清单第 1423 行）；标题保留登记原文，正文按核实事实表述。

## 问题现象

dev 全量测试红灯之一（2026-12-25 13:06 轮）：`scripts/tests/config/eslint.config.test.mjs` 的「REQ-20261215-007 SC-03 受影响文件用例注释全部四段式」以 `testCodeFailure` 崩溃，错误为 `ENOENT: no such file or directory, open '.../scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs'`——用例不是断言失败，而是清单里数组顺序第一个已删除文件在 readFileSync 时直接抛错，后面的文件与缺项统计都没跑到。主仓单跑 2 遍均稳定复现（40 pass / 1 fail，同一例）。

根因（已在工作区逐条核实，证据链见 design.md）：SC-03 遍历的 f_AFFECTED_FILES 数组（本文件第 1322 行起，「2026-12-22 镜像基线」的整改清单）现存 201 条，其中 **7 条**指向 8b662d95e 已删除的文件（第 1389、1390、1392、1399、1400、1423、1463 行），其余 194 条全部真实存在。

## 复现步骤

1. 准备环境：dev 分支（8b662d95e 合回之后）或对应条目工作区；无需特殊数据，清单引用的是仓库内真实文件。
2. 从真实入口单跑该测试文件：

```bash
node --test scripts/tests/config/eslint.config.test.mjs
# 诊断时该文件共 41 例，期望全过；实际 not ok 39 - REQ-20261215-007 SC-03 受影响文件用例注释全部四段式（ENOENT）
# 2026-12-25 分析登记守护用例后该文件为 42 例；失败仍是 SC-03 同一例（守护用例红灯为本单新登记，见 test-cases.md）
```

3. 记录出现问题的位置及结果：失败行（`not ok 39`）的错误消息与堆栈指向 `eslint.config.test.mjs` 中 SC-03 的 readFileSync；全量测试日志同型失败见 `agent-team-board/runtime/dispatch/fulltest-2026-12-25T05-06-00-919Z.log` 行 5491（`not ok 1002`）。

## 预期行为

修复后逐项预期（详细正文与验收说明见各 EXPECT 小节；用例映射见 test-cases.md）：

- EXPECT-01 镜像基线清单条目全部真实存在：f_AFFECTED_FILES 只登记真实存在的测试文件，混入陈旧条目时由守护用例以可读断言失败（ERR_ASSERTION、退出码 1）点名全部缺失路径，SC-03 不再以 ENOENT 崩溃暴露同类问题；清单登记口径不变。
- EXPECT-02 清理后 SC-03 镜像扫描完整执行且零缺项：从清单删除 7 条陈旧条目（201 → 194 条）后 REQ-20261215-007 SC-03 单跑通过（现存 194 个文件四要素齐备，分析已核实），扫描语义与配置接线断言不得弱化；REQ-20261221-004 新增 4 个用例文件零缺项、按清单口径无需并入。

### EXPECT-01 镜像基线清单条目全部真实存在，陈旧条目可读点名

f_AFFECTED_FILES 镜像基线只登记真实存在的测试文件。为此新增守护用例：逐条对清单路径做真实存在性检查，清单混入陈旧条目时以断言失败（退出码 1、`ERR_ASSERTION`、诊断列出全部缺失路径）点名，提示先清理清单；不再让 SC-03 以 ENOENT 崩溃暴露同类问题。数据不得改变：清单的登记口径不变（四要素缺项文件的整改清单，目录序排列），守护只加「条目必须真实存在」这一道检查。

验收说明：清单合规时守护用例绿灯；清单混入任意不存在路径（无论哪一条、哪一批）时守护用例失败且诊断逐条点名全部缺失路径，失败形态必须是断言失败而非崩溃或加载错误。

### EXPECT-02 清理后 SC-03 镜像扫描完整执行且零缺项

从 f_AFFECTED_FILES 删除 7 条陈旧条目（201 → 194 条）后，REQ-20261215-007 SC-03 单跑通过：对剩余全部清单文件完成四要素镜像扫描、零缺项（分析已按扫描规则同语义复刻核实：现存 194 个文件四要素齐备），末尾「根配置以 error 接线测试注释规则」的配置读取证据断言保持不变；清单登记口径与扫描语义均不得弱化。

验收说明：主仓与条目工作区单跑 `scripts/tests/config/eslint.config.test.mjs`，SC-03 均通过、无 ENOENT、无断言失败；本单关联用例（新增守护用例 + SC-03）在修复后全绿。

REQ-20261221-004 新增的 4 个测试文件（project-dirs-release-diff / project-dirs-review / project-dirs-migration / project-dirs-panel）已核实四要素零缺项——按清单「缺项文件整改清单」的登记口径无需并入；如人工另有口径可改，但不属本单必要范围。

### 界面设计（不涉及界面改动）

#### 界面展示

不涉及界面改动：本单只修 `scripts/tests/config/eslint.config.test.mjs` 的清单数据并新增守护用例，看板界面与任何被测页面均无界面变化，不提供 ui-demo.html。
