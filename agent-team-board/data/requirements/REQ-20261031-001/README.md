# REQ-20261031-001 引入 ESLint 承载边界守卫：blackbox 页面黑盒禁令与 f_/pkg_ 方法隔离访问规则

- 状态：submitted（待人工接受）
- 创建：2026-10-31T08:16:08.908Z

## 描述

以 ESLint（v9 flat config，MIT，npm 依赖引入）替代 blackbox 目录特征正则绊线的静态扫描部分：(1) 页面黑盒边界——禁 import 生产 action 层、禁 actionFixture/.action./.exports./route 桩，堵正则的动态 import 与别名逃逸；(2) 方法隔离三层命名访问规则——f_ 文件私有（禁跨文件 import 与导出面出现）、pkg_ 包内协作（禁跨包 import 与访问，消费侧含本仓对 litenvi-node）、无前缀公共不检；litenvi-node 残余 8 个 _ 前缀标识符随规则上线归位。台账/SHA-256/映射目标核验保留在现有守卫测试。

## 验收标准

- [ ] （待补充）
