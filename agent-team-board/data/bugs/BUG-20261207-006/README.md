# BUG-20261207-006 命令行接口文档初稿把 bin 命令文件内容当 JS 执行，shell 包装脚本（bin/atb）取不到 --help

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261201-006（引入了命令行接口文档初稿的自动生成，取 `--help` 的方式把命令文件内容当 JS 执行）
- 创建：2026-12-07T12:41:19.761Z

## 现象

发布文档的 API 接口文档检测在生成命令行初稿 API-bin.md 时，把 package.json bin 指向的文件内容读出来交给 node -e 执行。bin/atb 是 POSIX sh 包装脚本而不是 JS，执行必然语法错误，初稿里 atb 一节只剩「未获取到 help（退出码 1：[eval]:2）」，整份命令行用法为空。

补充说明（2026-12-07 登记时实测）：

- 这个问题跟安装方式、版本无关。全局的 `atb` 命令只是一个链接，最终指向的就是 `bin/atb` 这一个 sh 脚本；任何版本里它都不是 JS 文件。
- 初稿是为版本计划 BLD-20261207-001 生成的，文件在 `agent-team-board/runtime/builds/versions/BLD-20261207-001/api-docs/API-bin.md`，「atb」一节下只有一行「未获取到 help（退出码 1：[eval]:2）；其余命令不受影响。」
- 后果：这一版的命令行接口文档初稿是空的，只能靠 AI 查漏补缺时手工把真实用法补回来。下一版重新生成初稿，同样的问题会再出现。

## 复现步骤

1. 在项目根目录执行 `node scripts/atb.mjs apidocs start --id <版本计划号>`（或看板「文档与翻译」页点「AI 查漏补缺」）。
2. 打开生成的初稿 `agent-team-board/runtime/builds/versions/<版本计划号>/api-docs/API-bin.md`。
3. 等价的最小复现（不依赖版本计划，2026-12-07 实测）：在项目根执行 `node -e "$(cat bin/atb)" -- --help`，退出码 1，报错以 `[eval]:2` 开头。同一件事换成 `sh bin/atb --help` 则退出码 0，输出完整的 131 行用法。

## 期望行为

- 对 package.json `bin` 里配置的每个命令，都能取到真实的 `--help` 输出，无论命令文件是 JS 还是带 `#!/bin/sh` 等声明行的其他脚本。
- 本仓库执行 `apidocs start` 后，API-bin.md 的「atb」一节收录 `sh bin/atb --help` 的完整原文，并按既有格式列出参数说明、报错说明。
- 命令文件确实无法执行（文件不存在、没有可用的解释器、执行超时）时，仍然按原规格在该命令一节标注「未获取到 help（<原因>）」，其余命令照常生成。
