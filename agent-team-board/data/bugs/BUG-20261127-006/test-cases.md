# 测试用例 — BUG-20261127-006

## 用例统计

本单登记 1 项红灯。`config/` 分区直接导入 ATB 根 ESLint 配置。原有配置守护用例 `test_根配置同时守护命令_页面和_hook_配置` 的插件、hook 和 UI 入口断言保留，在同文件新增编号检查用例。

- 实际执行 `node --test scripts/tests/config/eslint.config.test.mjs` 得 1 绿 1 红；新用例因规则仅为 `error` 产生断言红灯。`npm run lint` 通过。
- 运行三个受影响的定时任务 UI 测试文件，共 26 项通过。启用编号检查的临时 lint 对照复跑，缺编号为 0。
- 对照诊断仅在一次 ESLint API 调用中添加 `requireItemNumber: true`，得到 3 个文件共 10 条历史用例缺编号诊断。项目配置未写入。

### 已有用例影响

以下 10 项的归属逐例在 REQ-20261030-001 的交付记录核实。改动仅限紧邻注释，使用实际生效的 lint 核对。

| 用例 | 文件及方法（相对于 scripts/） | 修改依据 |
| --- | --- | --- |
| SC-CR-08 首轮失败重跑后通过算通过 | `tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` · `test_SC_CR_08_首轮失败重跑后通过算通过` | 恢复原交付记录中的 REQ-20261030-001 编号，输入和断言保持原样。 |
| SC-CR-09 重跑两次仍失败才算失败 | `tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` · `test_SC_CR_09_重跑两次仍失败才算失败` | 恢复原交付记录中的 REQ-20261030-001 编号，输入和断言保持原样。 |
| SC-CR-10 预期红灯不重跑 | `tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` · `test_SC_CR_10_预期红灯不重跑` | 恢复原交付记录中的 REQ-20261030-001 编号，输入和断言保持原样。 |
| SC-CR-12 失败用例全是预期红灯时算通过 | `tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs` · `test_SC_CR_12_失败用例全是预期红灯时算通过` | 恢复原交付记录中的 REQ-20261030-001 编号，输入和断言保持原样。 |
| SC-CR-11 账本超出保留上限时裁最旧并留痕 | `tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs` · `test_SC_CR_11_账本超出保留上限时裁最旧并留痕` | 恢复原交付记录中的 REQ-20261030-001 编号，输入和断言保持原样。 |
| SC-CT-05 到点被延后时的任务行 | `tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs` · `test_SC_CT_05_到点被延后时的任务行` | 恢复原交付记录中的 REQ-20261030-001 编号，输入和断言保持原样。 |
| SC-TP-01 定时测试运行期间AI面板的提示 | `tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs` · `test_SC_TP_01_定时测试运行期间AI面板的提示` | 恢复原交付记录中的 REQ-20261030-001 编号，输入和断言保持原样。 |
| SC-CT-04 页签任务列表标明所属项目 | `tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs` · `test_SC_CT_04_页签任务列表标明所属项目` | 恢复原交付记录中的 REQ-20261030-001 编号，输入和断言保持原样。 |
| SC-GT-04 复制结果与输出 | `tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs` · `test_SC_GT_04_复制结果与输出` | 恢复原交付记录中的 REQ-20261030-001 编号，输入和断言保持原样。 |
| SC-GT-05 到点被延后时结果区的说明 | `tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs` · `test_SC_GT_05_到点被延后时结果区的说明` | 恢复原交付记录中的 REQ-20261030-001 编号，输入和断言保持原样。 |

## 具体用例

### EXPECT-01 项目测试注释必须含条目编号

#### 正常流程

##### SC-01 根配置启用测试注释编号

导入真实根配置，检查测试注释规则的生效值包含 `requireItemNumber: true`。当前仅返回 `error`，是该用例的预期红灯原因。

```code-ref-js
{"path":"scripts/tests/config/eslint.config.test.mjs","method":"test_根配置启用测试注释编号"}
```
