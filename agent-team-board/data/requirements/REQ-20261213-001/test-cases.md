# 测试用例 — REQ-20261213-001

## 既有用例影响

| 用例 | 位置 | 修订依据 |
| --- | --- | --- |
| REQ-20261208-005 SC-4.1 | `scripts/tests/config/eslint.config.test.mjs` 的 `test_SC_4_1_no_undef接线来自插件工厂且ATB无自有分片` | 比较公共工厂输出时允许剥离仅声明指定测试文件全局的配置块。继续验证各类文件的 no-undef 为 error。 |
| REQ-20261210-001 SC-05 | `scripts/tests/config/eslint.config.test.mjs` 的 `test_SC_05_接线是唯一自有追加且公共配置不承担` | 工厂配置比较同样剥离新的文件级声明。仍检查库边界块、规则表与库外放行。 |

## 规格与用例

### SPEC-01 保留浏览器源码目录和 `atb serve` 启动入口，由 ATB 根 ESLint 配置按实际测试文件声明所需的浏览器全局。测试保留 Node 全局，未列出的文件及未声明的名字仍由 no-undef 以 error 报告。

##### SC-01 文件级声明只放行实际需要的全局

- 用真实根配置和 ESLint 检查实际需要 document 的设置测试路径，以及未配置浏览器全局的 config 测试路径。
- 指定文件允许 process 和 document，单独报告拼错的名字。未配置的文件使用 document 仍报 error。
- 执行 `node --test --test-name-pattern=REQ-20261213-001 scripts/tests/config/eslint.config.test.mjs`。开发完成后用新版工厂运行 `npm run lint` 核对全仓。

```code-ref-js
{"path":"scripts/tests/config/eslint.config.test.mjs","method":"test_文件级浏览器全局"}
```
