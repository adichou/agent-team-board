- 条目：REQ-20261031-001
- 生成时间：2026-11-09T15:55:51.933Z
- 测试文件（2）：scripts/tests/lint/roles-req-20261031-001.test.mjs、scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs
- 命令：node --test --experimental-test-coverage --test-coverage-exclude=**/node_modules/** --test-coverage-exclude=/Users/adichou/Documents/src/litenvi-node/** /Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs /Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs
- 退出结果：退出码：1

## 运行输出

````text
# start of coverage report
# ------------------------------------------------------------------------------------------------------------------------------------------------
# file                                            | line % | branch % | funcs % | uncovered lines
# ------------------------------------------------------------------------------------------------------------------------------------------------
# scripts                                         |        |          |         | 
#  tests                                          |        |          |         | 
#   lint                                          |        |          |         | 
#    plugin-integration-req-20261031-001.test.mjs |  84.33 |    39.29 |   47.62 | 72-78 80 121-125 166-187 221-224 226 261-262
#    roles-req-20261031-001.test.mjs              |  88.36 |    74.73 |   75.61 | 77-87 142-148 246-290 385-424 991-1022 1071-1078 1080 1125-1129
# ------------------------------------------------------------------------------------------------------------------------------------------------
# all files                                       |  87.66 |    66.39 |   69.90 | 
# ------------------------------------------------------------------------------------------------------------------------------------------------
# end of coverage report
````

## 标准错误输出

````text
(node:68368) ExperimentalWarning: glob is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)

````
