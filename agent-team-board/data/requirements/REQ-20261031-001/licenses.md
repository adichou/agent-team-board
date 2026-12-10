# licenses — REQ-20261031-001 ESLint 边界守卫依赖

按 REQ-20260909-015 开源选型约束登记（白名单 License，npm 依赖方式引入，未 vendor）。

| 库名 | 版本 | 引入方式 | License | 仓库地址 |
| ---- | ---- | ---- | ---- | ---- |
| eslint | 9.39.4 | devDependencies（npm registry，精确版本） | MIT | https://github.com/eslint/eslint |
| eslint-plugin-playwright | 2.12.2 | devDependencies（npm registry，精确版本） | MIT | https://github.com/mskelton/eslint-plugin-playwright |
| eslint-plugin-package-json | 0.91.2 | atb-eslint-plugin 的 dependencies（npm registry，精确版本；公共工厂固定使用其 parser） | MIT | https://github.com/michaelfaith/eslint-plugin-package-json |
| globals | 17.14.0 | devDependencies（npm registry，精确版本） | MIT | https://github.com/sindresorhus/globals |
| @eslint/json | 0.14.0 | devDependencies（npm registry，精确版本） | Apache-2.0 | https://github.com/eslint/json |

## 选版记录（与条目 README/design 的差异核对）

- **eslint 9.39.4（MIT）**：flat config 承载全部分区；v10 需 Node ≥22.13.1，本仓 Node 22.12.0 引擎约束下不可用，维持 v9 线并同步设计文档结论。
- **eslint-node-test 1.0.1 未采用**：其当前发布要求 ESLint ≥10.4（ESLint 10 又要求 Node ≥22.13.1），与本仓 Node 22.12.0 / ESLint 9.39.4 不兼容；R5 七类质量约束与五项细化检查由自研 `lint-rules/test-quality.mjs`、`lint-rules/case-comments.mjs` 承接（套件内以本仓真实 node:test/@playwright/test 绑定逐条验证），缺口不以上游不兼容为由暂缓。
- **eslint-plugin-playwright 2.12.2（MIT）**：仅启用 `missing-playwright-await`（含 `includePageLocatorMethods: true`，已验证识别本仓 fixture.page / locator 别名形态）、`no-wait-for-timeout`、`no-force-option` 三条，不整体继承 recommended。
- **eslint-plugin-package-json 0.91.2（MIT）**：R11 独立 JSON 分区（valid-* / unique-dependencies / restrict-dependency-ranges 四组 pin 政策）；1.x 需 Node ≥22.22 不可用，0.91.2 为 Node 22.12.0 下可用的已发布版本。与 `eslint-package-json` 为不同包，未混用规则名。
- **@eslint/json 0.14.0（Apache-2.0）**：随 eslint-plugin-package-json 推荐解析链引入（条目 eslint.config.mjs JSON 分区语言选项）；1.x 需 Node ≥22.22，0.14.0 与 0.91.2 插件兼容。
- **globals 17.14.0（MIT）**：flat config 浏览器/Node 分区全局声明。

2026-11-18：`atb-eslint-plugin` 0.1.0（MIT，仓库 https://github.com/adichou/atb-eslint-plugin）沿用 npm `file:../atb-eslint-plugin` 本地依赖，由 devDependencies 移至 dependencies。原因是设置服务需要在运行时读取公开规则目录和校验选择，不只在开发时运行 ESLint。没有复制插件源码或新增其他库。

2026-11-21：用户取消规则选择功能，运行时不再导入插件目录或校验器，`atb-eslint-plugin` 移回 devDependencies；来源和 License 不变。

2026-11-23：JSON parser 固定由 atb-eslint-plugin 提供，eslint-plugin-package-json 从该插件的开发依赖移入运行时依赖，版本仍为 0.91.2、License 仍为 MIT。ATB 和 litenvi-node 删除该包的重复直接依赖，改由公共工厂接线；只使用其 parser，不整体继承第三方 recommended 规则。三仓锁文件按现有离线缓存同步，没有复制库源码。
