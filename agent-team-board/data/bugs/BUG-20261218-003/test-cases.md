# 测试用例

## 用例统计

新增红灯 0 条。SC-PACK-01 已覆盖复发条件，当前基线已有清理修复。

| 编号 | 名称 | 文件 | 方法 | 输入与预期 |
| --- | --- | --- | --- | --- |
| SC-PACK-01 | 打包 skills 文档全文无单号且扫描覆盖发布清单 | scripts/tests/config/package.test.mjs | test_打包skills文档全文无单号且扫描覆盖发布清单 | 读取真实发布清单和 skills 文件，确认发布范围完整且没有完整单号。 |

## 预期行为验证

- `node --test scripts/tests/config/package.test.mjs` 实跑 10 条通过、0 失败。
- 用 `npm pack --ignore-scripts --pack-destination <临时目录>` 构建本地压缩包。解包后用 `rg -n '\b(REQ|BUG)-[0-9]{8}-[0-9]{3}\b' <临时目录>/package/skills` 扫描，共 23 个文件，命中 0 个。
