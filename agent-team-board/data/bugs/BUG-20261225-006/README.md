# BUG-20261225-006 eslint 镜像基线清单仍引用 6 个已删除测试文件，REQ-20261215-007 SC-03 用 ENOENT 崩溃

- 状态：submitted（待人工接受）
- 引入来源：REQ-20261221-004（测试提交 8b662d95e 删除 6 个 release-diff 存量测试文件，未同步清理 scripts/tests/config/eslint.config.test.mjs 的 f_AFFECTED_FILES 镜像基线清单）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25（本轮全量诊断登记）

## 现象

dev 全量测试红灯之一（2026-12-25 13:06 轮）：`scripts/tests/config/eslint.config.test.mjs` 的「REQ-20261215-007 SC-03 受影响文件用例注释全部四段式」以 `testCodeFailure` 崩溃，错误为 `ENOENT: no such file or directory, open '.../scripts/tests/ui/build/release-diff-add-files-req-20261216-018.test.mjs'`——用例不是断言失败，而是清单里第一个已删除文件在 readFileSync 时直接抛错。主仓单跑 2 遍均稳定复现（40 pass / 1 fail，同一例）。

## 复现步骤

```bash
cd /Users/adichou/Documents/src/agent-team-board
node --test scripts/tests/config/eslint.config.test.mjs
# 期望 41 例全过；实际 not ok 39 - REQ-20261215-007 SC-03 受影响文件用例注释全部四段式（ENOENT）
```

## 期望行为

f_AFFECTED_FILES 镜像基线只含真实存在的测试文件，SC-03 对清单逐个完成四要素扫描并给出缺项统计（清单应为空或仅列真实缺项），不再因引用已删除文件而崩溃。

## 根因与证据（详见 design.md）

REQ-20261221-004 的测试提交 8b662d95e（2026-12-25 12:28）把「添加文件 / 清单对比规则」等旧入口的 6 个存量测试文件整体删除，但 `scripts/tests/config/eslint.config.test.mjs` 第 1322 行起的 f_AFFECTED_FILES 数组没有同步清理，仍残留 6 条指向已删除文件的路径（1389 / 1390 / 1392 / 1399 / 1400 / 1463 行）。SC-03 用例对清单逐个 `liteFs.readFileSync`，遇到第一个缺失文件即抛 ENOENT。用例注释说明该清单是「2026-12-22 镜像基线 194 个文件」，属快照式清单，文件被删后必须同步清理。

## 建议修复方向

从 f_AFFECTED_FILES 删除 6 条已不存在文件的条目；如 REQ-20261221-004 的新用例需要纳入四要素镜像基线，按该清单的既有口径（登记受影响文件）一并评估补充；可顺带给 SC-03 加「清单条目文件必须存在」的前置断言，让这类陈旧引用从 ENOENT 崩溃变成可读的点名失败。

## 未验证项

- 清单里是否还有其他指向本提交之前就缺失文件的条目未逐条核对（本轮只核实与 8b662d95e 删除清单对应的 6 条）；清理后 SC-03 对剩余 194−6 个文件的四要素扫描是否零缺项未验证（上一轮全量该用例通过时基线覆盖的是删除前文件集）。
