# 测试用例 — REQ-20261022-001

| 用例 | 输入与观察 | 预期 |
| --- | --- | --- |
| 真实官网配置 HTTP 读写 | 内存仓库，GET → POST → GET 两次 | 路由持久化归一配置，只提交一次，父进程时间不变 |
| 真实官网页面初始化 | 无头 Chromium 打开设置 | 展示内存配置，无隐式保存，明确使用 process 后端 |
| 真实官网页面保存 | 填写新目录与产品 id，保存并刷新 | 真实后端校验 Git、修订递增并保持其他项目配置 |
| 双世界隔离 | 两个独立进程同时运行同一 ESM 依赖 | 模块计数、文件、假时钟、Git 独立 |
| 异步边界 | fs/promises、导入 node:process、假 timer | 请求可完成，导入进程模块不破坏 IPC，tickAsync 推进正确 |
| 错误与拒绝 | 启动异常、未声明模块/getBuiltinModule、虚拟 CLI | 原因保留；业务吞异常后 dispose 仍失败 |
| IPC 故障 | 同步发送异常、回调异常、超时与迟到回复 | 请求被拒绝；已结算的请求不被迟到消息复活 |
| 清理 | 在途请求、重复释放、空闲异常退出、确认后挂起 | 取消在途请求、释放幂等、异常或强杀不误报成功 |
| 文件快照 | 二进制、覆盖、删除、文件与空目录转换 | 内容保真，差异同步，释放后快照清空 |
| VM 兼容 | 默认参数、空存储、重复 side entry、虚拟 Node CLI | 原有入口行为保持，缺 VM 开关给出错误指引 |
| 汇总诊断 | 正常用例、测试进程提前退出 | 完整统计退出零；不完整统计退出非零并给出英文原因，新增条件 2/2 分支 |
| 覆盖率自证 | 库合同、浏览器、项目装配矩阵 | 新增/修改函数分支 100%，执行 SHA-256 与当前源码一致 |

入口：`node scripts/tests/native-process-req-20261022-001.test.mjs`；`node scripts/tests/native-coverage-req-20261022-001.test.mjs`；`node --test scripts/tests/blackbox/setting/homepage-repository.test.mjs`；`node scripts/tests/blackbox.test.mjs`。库合同执行 `cd ../litenvi-node && npm test`。
