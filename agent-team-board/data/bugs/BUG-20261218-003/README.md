# BUG-20261218-003 随包分发的技能文档出现完整条目编号

## 问题现象

历史基线 `d4921f65c` 的发布守护 SC-PACK-01 报告四个技能文档含完整条目编号，包括 `skills/atb-dev/core.md`、`skills/atb-req/SKILL.md`、`skills/atb-req/closeout.md` 和 `skills/references/stack-support.md`。来源是 BUG-20261217-023 及 REQ-20261218-001 更新公共文档时引用了内部编号。

当前基线已有 BUG-20261218-007 的清理提交 `439ae64af`，本次复测守护已通过。

## 复现步骤

1. 在独立目录检出历史基线 `d4921f65c`，执行 `npm ci` 安装锁定的依赖。
2. 执行 `node --test scripts/tests/config/package.test.mjs`。历史报告显示八条通过，SC-PACK-01 失败，并列出含编号的四个文件。
3. 用同一命令复核当前分析基线，十条全部通过。另在临时目录生成 npm 压缩包，从实际产物解包扫描，确认其中 23 个 skills 文件均未命中完整条目编号。

## 预期行为

npm 包内的 skills 文档能独立说明适用的操作规则，其中的条目引用采用通用描述或占位格式。SC-PACK-01 继续按发布清单核对扫描范围，实际包内所有 skills 文件均无完整需求或 Bug 编号。若再次引入完整编号，守护应逐文件指出命中，便于修订。

### 界面展示

不涉及界面改动。验收对象是 npm 包及守护命令输出。
