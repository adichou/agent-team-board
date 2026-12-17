# BUG-20261217-025 依赖一致性检查在依赖库处于调试模式（本地链接）时误报传递依赖未安装，挡住收口合回

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：BUG-20261215-004（依赖一致性防御预检：合回和全量测试前，核对项目根 `node_modules` 里实际安装的版本与 `package-lock.json` 声明是否一致）
- 创建：2026-12-17T14:26:49.544Z

## 现象

问题现象：项目开着「依赖库调试模式」（`node_modules` 里的 `litenvi-node`、`atb-eslint-plugin` 是指向本地目录的链接）时，条目收口合回被挡，提示（节选）：

> 依赖一致性核对未通过：@altano/repository-tools 在 package-lock.json 声明为 2.1.3，但项目根 node_modules 里未安装；@sinonjs/commons 在 package-lock.json 声明为 3.0.1，但项目根 node_modules 里未安装；……

一共点名 30 个包。2026-12-17 在 agent-team-board 项目收口 REQ-20261217-008 时实际发生，两次合回都被挡。

原因：这 30 个包没有一个是项目直接依赖的，全部是被链接的两个库的传递依赖（依赖的依赖）：

| 包 | 被谁依赖 |
| --- | --- |
| `@sinonjs/fake-timers`、`@sinonjs/commons` | `litenvi-node` |
| `eslint-plugin-package-json`、`@altano/repository-tools`、`semver` 等 | `atb-eslint-plugin` |

库是 npm 下载的普通目录时，它自己不带依赖，依赖装在项目的 `node_modules` 里。库被链接到本地目录后，本地目录里有自己的 `node_modules`，依赖改由那里提供，npm 整理 `node_modules` 时会把项目里那份当作多余的包移除。这是 npm 的正常行为，依赖本身没有坏。

检查代码（`scripts/lib/deps-consistency.mjs`）已经跳过了「目录是符号链接」的包本身，但没有跳过只经由这些链接引入的传递依赖，于是逐条报「声明了但未安装」。

后果：依赖库调试模式和收口合回互斥。想合回就得先关掉调试模式（执行不带参数的 `npm install`），而关掉之后只要再保存一次调试设置，问题就重现。

## 复现步骤

**在 agent-team-board 项目（2026-12-17 实测）**

1. 设置页「依赖库调试」里勾选 litenvi-node 与 atb-eslint-plugin，点保存（即执行 `npm install --no-save ../litenvi-node ../atb-eslint-plugin`）。
2. 查看 `node_modules/@sinonjs/fake-timers`、`node_modules/eslint-plugin-package-json`：目录不存在。
3. 对任意一个开发中的条目执行 `atb report`，或对合回挂起的条目点「确认并继续」。
4. 看到上面的「依赖一致性核对未通过」提示，合回被挡。

对照：在项目根执行不带参数的 `npm install` 后重复第 3 步，依赖检查通过（两个链接同时被换回 npm 版本，调试模式失效）。

**最小复现（临时目录即可，不依赖本项目）**

1. 建项目 P，`npm install` 一个带传递依赖的包 L（例如 L 依赖 X）。
2. 把 L 复制到本地目录，并在本地目录里 `npm install`（让 X 装在 L 自己的 `node_modules` 里）。
3. 在 P 里执行 `npm install --no-save <本地 L 目录>`。
4. 此时 P 的 `node_modules/X` 被移除；调用 `i_depsConsistencyOf(P)`，返回里出现「X 声明了但未安装」。

## 预期行为

- EXPECT-01：项目根的某个顶层包是本地链接（符号链接）时，只经由它引入的传递依赖不再要求出现在项目根的 `node_modules` 里，不作为「未安装」或「版本不一致」。
- EXPECT-02：这些传递依赖如果在项目根 `node_modules` 里确实存在，且同时被别的（非链接的）包依赖，照常核对版本，不放宽。
- EXPECT-03：没有任何本地链接时，检查结果与修改前逐条一致（BUG-20261215-004 的既有用例全部不变）。
- EXPECT-04：被链接的包本身仍按原口径跳过（已有行为，保持）。
- EXPECT-05：被跳过的包在拒绝提示里不再出现；检查通过时不输出多余信息。

## 验收标准

- [ ] 依赖库调试模式开着（库是本地链接）时，收口合回的依赖检查通过，拒绝提示不再点名只经链接引入的传递依赖（EXPECT-01 / EXPECT-05，红灯用例 SC-01～SC-05 转绿）。
- [ ] BUG-20261215-004 的既有用例全部照常通过（EXPECT-03；分析阶段实跑 3/3 通过）。
- [ ] 「不放宽」口径保持：共享传递依赖未安装 / 版本不符仍拦（EXPECT-02）、链接库本身仍跳过（EXPECT-04），由护栏用例与既有用例承接（这两类实现前就是绿的，不登记红灯）。
