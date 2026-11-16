# REQ-20261116-003 main 分支禁止 file:/link: 本地依赖

- 状态：submitted（待人工接受）
- 创建：2026-11-16T07:15:26.296Z

## 描述

### 背景

生态三个平级仓（agent-team-board、atb-eslint-plugin、litenvi-node）在开发分支用 `file:` / `link:` 协议互相引用联调——例如 board 的 devDependencies 写 `"atb-eslint-plugin": "file:../atb-eslint-plugin"`，install 时做成符号链接，改插件源码 board 的 lint 立即生效。这是开发期的正常形态。

### 痛点

`file:` / `link:` 本地依赖一旦进入 main 分支，会有三类问题：

1. **别处装不了**——依赖指向本机磁盘上的平级目录，其他开发者克隆仓库或 CI 构建时目录不存在，`npm install` 直接失败；
2. **发布语义变质**——带 `file:` 依赖执行 `npm publish` 时，npm 会把目标目录**打包进 tarball**（捆绑依赖），"引用"悄悄变成"快照"，可能把不该发布的代码发出去；
3. **声明悬空**——目标目录改名或移走后，清单里的路径变成死指，问题拖延到安装/构建时才炸。

此前 atb-eslint-plugin 的 `no-loose-dependency-specs` 用「本地来源白名单」在 ESLint 里管这件事（登记包名 + 路径 + 目标存在性核验）。但本质上这是**分支阶段问题**：非 main 分支允许用、main 分支不允许——静态检查无法区分分支，白名单反而把合法联调形态挡在门外。该检测已从规则中移除（插件仓本轮已改），main 分支的守护由本需求承接。

### 规格

1. **开发分支（非 main）**：允许使用 `file:` / `link:` 本地依赖做平级仓联调，不做任何限制；
2. **main 分支**：package.json（dependencies / devDependencies / optionalDependencies / peerDependencies 全部分组）**不得出现** `file:` / `link:` 协议的依赖声明——合入 main 前须替换为对应依赖包的**合适正式版本**（精确版本，遵守现有 dist-tag 禁令口径）；
3. **守护机制（待定，实施阶段确认）**：候选方案——CI 在 main 分支构建前扫描 package.json 拒绝本地依赖；或合入 main 的提交流程（钩子/门禁）拦截。两方案可并存，以「main 上漏入本地依赖时能被自动发现」为准。

## 验收标准

- [ ] 开发分支使用 `file:` 本地依赖联调不受影响（现状保持）；
- [ ] main 分支的 package.json 出现 `file:` / `link:` 依赖时会被自动拦截或报警（守护机制生效，含全部四个依赖分组）；
- [ ] 合入 main 前替换正式版本的路径有明确操作说明（改哪、怎么选版本）；
- [ ] `no-loose-dependency-specs` 保持不检本地来源（ESLint 侧不回潮）。
