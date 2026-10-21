# 设计 — REQ-20261021-008

保留 blackbox 根目录的公共模块，将 homepage-repository.test.mjs 移到 setting，将 requirements-*.test.mjs 共 11 个文件移到 requirements。只将业务用例的 ./utils.mjs 和 ./baord-data.mjs 导入改为 ../ 相对路径，不改变用例正文或断言。

聚合入口沿用 readdirSync，增加 recursive: true 后筛选 .test.mjs 并排序。无需新增递归函数或依赖，任意深度的后续子目录都可自动发现；辅助模块不会被当作测试。

新增真实聚合入口副本合同，使用设置、需求和更深层三例测试，验证三例成功及一例失败时的统计与退出码。实现前确认因“目录必须包含可执行用例”失败；实现后通过。
