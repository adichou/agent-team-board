# BUG-20261224-002 用例

## 用例统计

本单修订 1 个既有配置守护用例，覆盖 EXPECT-01。归在 `scripts/tests/config/`，经项目实际的 `package.json` 与 `package-lock.json` 验证，读取沿用现有 litenvi-node 1.3.0 的 `lite-fs` 门面，透传真实清单并清理 mock。

| 受影响用例 | 实际文件与方法 | 修订内容及原因 |
| --- | --- | --- |
| REQ-20261106-003 SC-04 清单登记与真实依赖字段保持一致 | `scripts/tests/config/package.test.mjs` 中的 `testManifestRegistryMatchesRealDependencies` | 保留恰好两条登记、生态依赖版本和格式断言；对比真实清单及锁文件，防止清理说明时误删 `node-diff3` 的实际运行依赖。 |

运行 `node --test --test-name-pattern='清单登记与真实依赖字段保持一致' scripts/tests/config/package.test.mjs` 得到 1 个预期红灯，退出码 1。清单与锁文件检查已通过，随后两条登记的断言报出额外的 `dependencies.node-diff3`。静态检查 `npx --no-install eslint scripts/tests/config/package.test.mjs --max-warnings 0` 为 0 错误、0 警告。合回复验和直接运行使用同一份清单守护断言，无异步、取消、重试或超时状态。

### 场景登记

- SCEN-01 清单登记记录两项生态依赖，独立检查第三方运行依赖仍可从清单与锁文件安装。（对应：EXPECT-01 SC-01）
- SCEN-02 误把第三方运行依赖写成登记行，或登记内容与真实字段不符时，配置守护给出断言错误。（对应：EXPECT-01 SC-01）

## 具体用例

### EXPECT-01 生态依赖登记准确且运行依赖完整

#### 正常流程

##### SC-01 清单登记与真实依赖字段保持一致

从真实配置守护用例读取仓库清单和锁文件。验收时 `node-diff3` 仍声明在真实运行依赖中，锁文件根记录和安装版本与它一致，生态依赖登记只含两条预期记录且版本与真实字段一致。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "testManifestRegistryMatchesRealDependencies"
}
```

#### 异常流程

由 SC-01 的既有严格比对和格式断言验证。当前基线把 `node-diff3` 写进登记表，预期测试捕捉不同的登记项集合。分组错误、版本不一致或无法解析的登记行也必须被拒绝。
