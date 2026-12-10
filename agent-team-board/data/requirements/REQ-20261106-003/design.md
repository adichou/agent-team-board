# 设计 — REQ-20261106-003 版本发布时，针对jis 项目，在 main 分支将 package.json 中的依赖引用从本地改为 npm 版本

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

2026-12-09 用户确定新做法：dev 与 main 的 `package.json` 完全一样，生态内依赖只写 npm 精确正式版本；本地开发要联调未发布代码时，用不写入清单与锁文件的 `npm install --no-save` 建链接（README 背景「2026-12-09 的决定」）。开发动手前 agent-team-board 的真实依赖分组还是旧状态：`devDependencies.atb-eslint-plugin=file:../atb-eslint-plugin`、`dependencies.litenvi-node=0.1.0`，锁文件里两个包都是本地链接，顶层登记键是第一轮的「开发态 / 发布态」双写法格式。

## 方案

（技术选型、接口设计、影响面）

本轮不新增任何代码、脚本、npm 命令或界面，交付物只有 `package.json` 与 `package-lock.json` 两个配置文件，共三处改动：

1. **真实依赖分组唯一写法（SPEC-01）**：`devDependencies.atb-eslint-plugin` 与 `dependencies.litenvi-node` 都写 `1.0.0`（纯 x.y.z 精确正式版本，不带 ^、~、latest，不写 file: / link:）。dev 与 main 从此同一份清单，发布前不再做任何切换。
2. **锁文件重装为 npm 条目（SPEC-03 第 2、3 步）**：逐包执行 `npm install <包名>@1.0.0 --save-exact`（atb-eslint-plugin 在 devDependencies，另加 `--save-dev` 保持原分组；不用裸 `npm install`，平级目录包版本号与清单相同时裸安装会保留本地链接——README 背景实测第 3 条）。默认源是旧 taobao 域名镜像、查不到 1.0.0（报 ETARGET），按 SPEC-04 给这两条命令单次加 `--registry=https://registry.npmjs.org`，不改 npm 配置。重装后锁文件 `packages` 无以 `../` 开头的键、无 `link: true` 条目，`packages[""]` 与清单逐字一致，`node_modules/atb-eslint-plugin`、`node_modules/litenvi-node` 是 registry 条目（version 1.0.0、resolved 指向 registry.npmjs.org）。附带说明：已发布的 atb-eslint-plugin@1.0.0 自己声明依赖 litenvi-node@0.1.0，会嵌套安装在 `node_modules/atb-eslint-plugin/node_modules/litenvi-node`，与顶层 1.0.0 并存；这是 README「待确认建议」已登记的已知现象，由 atb-eslint-plugin 仓后续发版解决，不在本单范围。
3. **顶层 `"//"` 登记键写全五部分（SPEC-01）**：①用途说明（约定来源单号 REQ-20261106-003、「npm 会忽略本键」「改依赖时同步维护本键」）；②当前写法登记两行，格式 `<分组>.<包名>=<精确正式版本>`，与真实依赖分组逐字相同；③本地开发链接方法（SPEC-02 的 `npm install --no-save ../litenvi-node ../atb-eslint-plugin` 与注意事项：哪个包需要链接就写哪个包、清单与锁逐字节不变、`npm ci` 或普通的 `npm install` 后重新执行、`ls -ld node_modules/<包名>` 核对、本地目录先装好自己的依赖、链接只在执行命令的目录生效）；④升级依赖版本五步（SPEC-03）；⑤常见报错处置（SPEC-04：404 加官方源、依赖包未发布先发布、安装失败恢复半截改动、锁内残留不提交、登记不一致被用例报红、JSON 写坏、合并被 REQ-20261116-003 守护拦截）。SC-04 用例常驻核对登记与真实字段的一致性，登记过期即报红。

**开源选型（REQ-20260909-015）**：本轮未引入新的开源库——只是把既有生态依赖从本地链接换成它们已发布的 npm 包（atb-eslint-plugin@1.0.0、litenvi-node@1.0.0，均为本仓生态、MIT 白名单口径，版本号登记在清单里），不新增第三方依赖，无需新建 licenses.md。

## 风险与边界

- **守护边界不变**：main 分支本地依赖的合并拦截与发布报警归 REQ-20261116-003，本单只负责依赖写法与操作说明（README「边界与归属」）；两仓（litenvi-node、atb-eslint-plugin）加登记键与对方条目验收修订是人工关联事项。
- **node_modules 不进 git**：本工作区的 `node_modules` 原是指向主仓的软链，重装后被 npm 换成真实目录（npm 移除了软链本身），只影响本工作区的安装环境，不影响主仓、别的目录和别的机器；主仓 `node_modules` 及其本地链接软链未动。
- **命令的安装效果不写自动化用例**：`--no-save` 建链接、清单与锁逐字节不变、`npm ci` 换回 npm 版本属 npm 自身行为，已在分析轮工作区实测（README 背景实测第 4 条）；测试只守护清单、锁文件与登记键的文字内容（test-cases.md「未覆盖范围」）。
