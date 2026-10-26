// 子用例统一 spawn 层（BUG-20261024-001）：action.test.mjs 聚合器此前内联 spawnSync 且未设
// maxBuffer——Node 默认上限 1MiB，MIGRATION_CASES / CASES_SUMMARY 等大 JSON 行使部分子用例
// 输出在 1MiB 边缘波动，超限即 result.error（ENOBUFS）+ stdout 截断，NETWORK_MOCK_SUMMARY 与
// CASES_SUMMARY 两行同时丢失，被聚合入口按「网络隔离失败：未执行网络审计」误判文件级失败
// （单独执行同文件全绿，全量偶发红）。本模块把「子用例如何被 spawn」收敛为唯一出处：
// 显式 maxBuffer 32MiB（实测大输出 ~1-2MiB，留 10 倍以上余量；缓冲按需增长，仅为封顶），
// 并保留聚合入口既有口径——网络 guard 预载 + --experimental-vm-modules + 锁定时区。
// 引入来源：REQ-20261007-001（聚合入口引入 spawnSync 未设 maxBuffer；BUG-20261024-001 修复）。
// 供 scripts/tests/action.test.mjs 与 bug-20261024-001.test.mjs 共用。
import { spawnSync } from 'node:child_process';

// 子用例 stdout 收集上限：32MiB（默认 1MiB 的 32 倍）
export const TEST_CASE_MAX_BUFFER = 32 * 1024 * 1024;

// spawn 一个子用例测试文件（vm modules + 网络 guard 预载 + 锁定时区 + 显式大 maxBuffer），
// 返回 spawnSync 结果，崩溃分类与汇总解析仍由调用方（聚合入口）负责。
export function spawnTestCase({ testFile, networkGuard }) {
  return spawnSync(
    process.execPath,
    ['--require', networkGuard, '--experimental-vm-modules', testFile],
    {
      stdio: ['inherit', 'pipe', 'pipe'],
      env: { ...process.env, TZ: 'Asia/Shanghai' },
      maxBuffer: TEST_CASE_MAX_BUFFER,
    },
  );
}
