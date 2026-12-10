# REQ-20261021-003 拆分 Subcutaneous 公共数据初始化与公共方法

- 状态：submitted（未代替人工接受、计划或完成）

## 描述

按用户明确指定的文件名，将 board-fixture.mjs 改为 baord-data.mjs，定位为测试所依赖的公共数据初始化。utils.mjs 定位为测试使用的公共方法。依赖仅允许 baord-data → utils，不允许 utils → baord-data。

## 验收标准

- [x] 移除旧 board-fixture.mjs，新增 baord-data.mjs。
- [x] 样本条目、条目文件、人工决策和官网配置/Git 初始数据集中到 baord-data。
- [x] 浏览器装配、请求桥接、页面操作及数据读取方法集中到 utils。
- [x] 官网与需求页面共用浏览器装配；保留原有初始化顺序、视口、权限、故障注入、setup 及清理检查。
- [x] 所有业务用例显式选择初始化数据；依赖方向有回归检查。
- [x] 最终覆盖率与全量结果已归档；变更分支 20/20、函数 208/208，三项新增回归通过；业务仍有已登记的两项缺陷，全量未全绿。

示例：

```js
import { openBoard } from './utils.mjs';
import { boardData, item } from './baord-data.mjs';

const fixture = await openBoard(t, boardData({ items: [item(1)] }));
```

见 [design.md](./design.md)、[test-cases.md](./test-cases.md)、[test-report.md](./test-report.md)。
