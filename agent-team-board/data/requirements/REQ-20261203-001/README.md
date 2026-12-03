# REQ-20261203-001 测试复验按文件类型选择运行器：支持 Swift Testing / XCTest 与 Python，不再对非 JS 用例执行 node --test

- 状态：submitted（待人工接受）
- 创建：2026-12-03T02:30:01.834Z

## 描述

确认闭环（重新核验 / 确认并继续）与单用例运行的测试复验写死 node --test。管理 Swift、Python 等非 Node 项目时，本单提交过的测试文件会被交给 Node 执行，必然退出码 1，确认永远无法通过。需要按文件类型选择运行器，至少覆盖 Swift Testing / XCTest（xcodebuild test / swift test）与 Python（unittest / pytest）。

## 验收标准

- [ ] （待补充）
