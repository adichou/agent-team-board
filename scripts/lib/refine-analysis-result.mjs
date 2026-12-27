// 分析运行核验结论的读取：从分析运行账本（runtime/refine/runs/<RUN-ID>/run.json）里取某条目
// 最近一次「已完成」分析运行的用例执行情况或无红灯声明。原先放在 refine-store.mjs；BUG-20261221-009
// 起开发上报的规格映射核对（report-spec-mapping.mjs）也要按落账的无红灯声明套用引用豁免，而
// report-spec-mapping 与 refine-store 之间存在经 core → batch 的依赖环，按「下沉共同实现到独立
// 模块」口径把这份读取逻辑抽到本叶子模块（只依赖 core-base 与 litenvi fs），两个使用方各自导入。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { i_readJson } from './core-base.mjs';

// 私有：分析运行账本目录（与 refine-store.mjs 的同名私有函数同口径：dataDir/runtime/refine/runs）。
function f_refineRunsDir(dataDir) {
  return path.join(dataDir, 'runtime', 'refine', 'runs');
}

// 内部：包内协作——条目最近一次已完成分析运行的用例结论（server.mjs 的条目详情与开发上报的
// 无红灯豁免共用）。返回形态：
//   · { kind: 'declared', reason, at }：该运行以无红灯声明收尾（noRedTests 落账）；
//   · { kind: 'executed', executed, expectedRed, at }：该运行真实执行过红灯用例；
//   · null：没有已完成的运行，或最新运行既无声明也没执行过用例。
// 无红灯声明留痕是开发上报映射核对豁免「每项规格至少一个用例引用」的依据（BUG-20261221-009）；
// 分析在旧版本完成（无声明记录）的存量条目返回 executed 或 null，调用方按未声明处理、不追溯。
export function i_latestAnalysisTestResult(dataDir, itemId) {
  const dir = f_refineRunsDir(dataDir);
  if (!fs.existsSync(dir)) return null;
  const runs = fs.readdirSync(dir)
    .map((n) => i_readJson(path.join(dir, n, 'run.json')))
    .filter((r) => r && r.itemId === itemId && r.phase === 'done')
    .sort((a, b) =>
      String(b.finishedAt || b.createdAt || '').localeCompare(String(a.finishedAt || a.createdAt || '')) ||
      String(b.runId).localeCompare(String(a.runId)));
  const latest = runs[0];
  if (!latest) return null;
  if (latest.noRedTests) return { kind: 'declared', reason: String(latest.reason || ''), at: latest.finishedAt || null };
  const evidence = latest.analysisTests;
  if (evidence && Number.isInteger(evidence.executed) && evidence.executed > 0) {
    return {
      kind: 'executed',
      executed: evidence.executed,
      expectedRed: Number.isInteger(evidence.expectedRed) ? evidence.expectedRed : evidence.executed,
      at: latest.finishedAt || null,
    };
  }
  return null;
}
