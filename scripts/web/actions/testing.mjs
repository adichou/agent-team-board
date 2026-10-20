// 测试证据域 action（REQ-20261007-001，AM-05～07）：条目测试用例与覆盖率证据的读取、
// 展示模型与刷新编排。证据由服务端受控读取（/api/testing/evidence），View 只渲染展示模型。
// 合同要点（TAB-02 / CASE-01～05 / COV 展示）：
//   - 按「项目 | 条目」键控证据缓存：切项目/条目后旧证据丢弃，迟到响应不写入（CASE-05）
//   - 读取失败保留上次可读数据并标记错误，不显示为通过（TAB-02 / CASE-05）
//   - 展示模型（testCasesPresentation / coveragePresentation）不触碰 DOM，由 View 渲染
import { fetchApi } from './http.mjs';

export function createTestingActions(components) {
  const { state } = components;
  // 证据模型：loading/error 就近反馈；cases/coverage 保留最近一次可读结果（含其 key 与 runId）
  const model = {
    key: null, loading: false, error: null,
    cases: null, coverage: null, coverageView: null, evidenceStatus: null,
    seq: 0,
  };
  // 键控：项目根 + 条目编号（调用方保证 itemId 为字符串条目编号）
  const keyOf = (itemId) => `${state.project}|${itemId}`;

  // 读取条目测试证据（用例 + 覆盖率同源返回；runId 可选——提供且不匹配时服务端判 stale）。
  async function loadItemEvidence(itemId, runId) {
    const key = keyOf(itemId);
    const seq = ++model.seq;
    model.loading = true;
    model.error = null;
    try {
      const q = new URLSearchParams({ project: state.project, item: itemId });
      if (runId != null) q.set('run', runId);
      const r = await fetchApi(`/api/testing/evidence?${q}`, {}, state.project);
      if (seq !== model.seq || keyOf(itemId) !== key) return null; // 迟到丢弃
      model.key = key;
      model.cases = r.cases;
      model.coverage = r.coverage;
      model.coverageView = r.coverageView;
      model.evidenceStatus = r.evidence.status;
      return r;
    } catch (e) {
      if (seq === model.seq) model.error = `测试证据读取失败：${e.message}`; // 保留旧数据并标记
      return null;
    } finally {
      if (seq === model.seq) model.loading = false;
    }
  }

  // AM-05：读取指定条目的方法计划、用例清单与分析/开发结果。
  async function loadItemTestEvidence(itemId) {
    return loadItemEvidence(itemId);
  }

  // AM-07：读取条目覆盖率证据（可带 runId 校验新旧）。
  async function loadItemCoverageEvidence(itemId, runId) {
    return loadItemEvidence(itemId, runId);
  }

  // AM-06：按用例 ID 组合的展示模型（结构、红绿与全量统计由服务端展示层产出，此处供 View）。
  function testCasesPresentation() {
    return model.cases;
  }

  // AM-07：覆盖率展示模型（changed/all 计数、门禁状态与嵌入报告可用性）。
  function coveragePresentation() {
    return model.coverageView;
  }

  // AM-08：详情刷新入口——当前抽屉条目的证据刷新；无条目时清空（切条目丢弃旧结果）。
  async function refreshItemEvidence() {
    const itemId = state.drawer && state.drawer.id;
    if (!itemId) {
      model.key = null; model.cases = null; model.coverage = null; model.coverageView = null;
      model.evidenceStatus = null; model.seq += 1;
      return null;
    }
    return loadItemEvidence(itemId);
  }

  return {
    loadItemTestEvidence, loadItemCoverageEvidence, testCasesPresentation,
    coveragePresentation, refreshItemEvidence, evidenceModel: () => model,
  };
}
