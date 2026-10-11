// 发布域 action：版本计划发布运行账本、SKU 映射、产品发布状态与配置、冻结链路与构建版本
// 账本的读取与写入通道（任务模块子面板的 AI 总结 / 翻译收敛已收归 actions/tasks.mjs）。
import { fetchApi, fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });

export const fetchReleaseState = (components) => call(components, '/api/release/state');
export const fetchReleaseTargets = (components) => call(components, '/api/release/targets');
export const createReleaseRun = (components, payload) => post(components, '/api/release/run', payload);
export const fetchReleaseRun = (components, id) => call(components, `/api/release/run/${encodeURIComponent(id)}`);
export const saveReleaseRun = (components, payload) => post(components, '/api/release/run/save', payload);
export const saveSkuMapping = (components, payload) => post(components, '/api/release/sku', payload);
export const fetchProductReleaseState = (components) => call(components, '/api/product-release/state');
export const saveProductReleaseConfig = (components, payload) => post(components, '/api/product-release/config', payload);
export const freezeFromBuild = (components, payload) => post(components, '/api/product-release/from-build', payload);
export const fetchProductReleaseRun = (components, id) => call(components, `/api/product-release/run/${encodeURIComponent(id)}`);
export const fetchProductReleasePlan = (components, id) => call(components, `/api/product-release/run/${encodeURIComponent(id)}/plan`);
export const createBuildVersion = (components, payload) => post(components, '/api/build/version', payload);
export const deleteBuildVersion = (components, payload) => post(components, '/api/build/version/delete', payload);

// 构建发布配置（官网仓库根 / 产品 ID / 上架目标）：设置页读取与保存（View 直调，解析载荷）
export function fetchPublishConfig(components) {
  return fetchApi('/api/build-publish/config', {}, components.state.project);
}
export function savePublishConfig(components, payload) {
  return fetchApi('/api/build-publish/config', { method: 'POST', body: payload ?? {} }, components.state.project);
}

// ---------- 发布域词表与筛选口径（无状态；release.js View 留薄壳 / 经桥取用） ----------

// 发布目标（表单与列表共用顺序）：web / storage 预留未开放。
export const RELEASE_TARGETS = [
  { key: 'git', label: 'Git 远端', enabled: true },
  { key: 'apple', label: 'Apple App Store', enabled: true },
  { key: 'electron', label: '桌面应用（Electron）', enabled: true },
  { key: 'web', label: '网站', enabled: false },
  { key: 'storage', label: '网络存储', enabled: false },
];
export const RELEASE_TARGET_LABEL = Object.fromEntries(RELEASE_TARGETS.map((x) => [x.key, x.label]));
export const RELEASE_PLATFORM_LABEL = { mac: 'macOS', win: 'Windows' };
export const RELEASE_CHIP_CLASS = (target) => (target === 'git' ? 'git' : target === 'apple' ? 'apple' : target === 'electron' ? 'electron' : 'web');
export const RELEASE_STATUS_LABEL = {
  draft: '草稿', prechecking: '预检', running: '进行中', 'waiting-manual': '等待人工',
  succeeded: '成功', failed: '失败', canceled: '已取消',
};
export const RELEASE_STATUS_ORDER = ['draft', 'prechecking', 'running', 'waiting-manual', 'succeeded', 'failed', 'canceled'];

// 产品发布运行状态词表（PREL 二级页签，REQ-20260915-002）：成功态文案为「已发布」。
export const RELEASE_PRODUCT_STATUS_LABEL = {
  draft: '草稿', prechecking: '预检', running: '进行中', 'waiting-manual': '等待人工',
  succeeded: '已发布', failed: '失败', canceled: '已取消',
};
// 产品发布产物目标状态词表（webapp / site 等 targets 键）。
export const RELEASE_TARGET_STATUS_LABEL = { pending: '待执行', running: '进行中', done: '已完成', failed: '失败', canceled: '已取消' };

// 运行列表筛选：目标 + 状态双维（空值 = 不过滤），保序不过滤翻页。
export function filterReleaseRuns(components, runs) {
  const { targetFilter, statusFilter } = components.state;
  return (runs || []).filter((r) => (!targetFilter || r.target === targetFilter)
    && (!statusFilter || r.status === statusFilter));
}

// REQ-20261007-001：release 业务流程。状态与显示回调显式传入，DOM 和控件事件留在 View。
// 工厂只建立闭包；API、计时器与持久化均在用户操作或刷新时执行。
export function createReleaseActions(components) {
  const {
    applyPendingRestore,
    collectNewValues,
    pToast,
    readHomepageRoot,
    render,
    state
  } = components;
  const post = (path, body) => api(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const ppost = (path, body) => papi(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });

  function api(path, opts = {}) {
    const project = state.project ? `?project=${encodeURIComponent(state.project)}` : '';
    return fetch(`/api/release${path}${project}`, opts);
  }

  async function refresh({ keepDetail = false } = {}) {
    try {
      const r = await api('/state');
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      state.data = data;
      state.phase = 'ready';
      state.error = null;
    } catch (e) {
      state.phase = state.data ? 'ready' : 'error';
      state.error = e.message;
    }
    if (state.runId && !keepDetail) await fetchDetail(state.runId);
    else if (!state.runId) state.detail = null;
    schedulePoll();
    render();
  }

  async function fetchDetail(id) {
    state.runId = id;
    state.detailPhase = 'loading';
    render();
    try {
      const r = await api(`/run/${encodeURIComponent(id)}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      state.detail = data;
      state.detailPhase = 'ready';
    } catch (e) {
      state.detail = null;
      state.detailPhase = 'error';
      state.error = e.message;
    }
    render();
  }

  function schedulePoll() {
    if (state.pollTimer) { clearTimeout(state.pollTimer); state.pollTimer = null; }
    const active = state.data?.runs?.some((r) => ['prechecking', 'running'].includes(r.status));
    // REQ-20260915-002：产品发布活动运行同样轮询（当前页签决定刷新哪侧列表）
    const activeProduct = state.product?.data?.runs?.some((r) => ['prechecking', 'running'].includes(r.status));
    if ((active || activeProduct) && state.project) {
      state.pollTimer = setTimeout(async () => {
        if (!state.project) return;
        await refresh();
        if (state.subTab === 'product' && activeProduct) await refreshProduct();
      }, 2500);
    }
  }

  function defaultProductState() {
    return {
      phase: 'idle', data: null, error: null,
      runId: null, detail: null, detailPhase: 'idle',
      tab: 'overview', configOpen: false, configBusy: false, configError: null,
      planModal: null,
    };
  }

  function ensureProduct() {
    if (!state.product) state.product = defaultProductState();
    return state.product;
  }

  function papi(path, opts = {}) {
    const q = state.project ? `${path.includes('?') ? '&' : '?'}project=${encodeURIComponent(state.project)}` : '';
    return fetch(`/api/product-release${path}${q}`, opts);
  }

  async function refreshProduct() {
    const p = ensureProduct();
    if (!state.project) return;
    try {
      const r = await papi('/state');
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      p.data = data;
      p.phase = 'ready';
      p.error = null;
    } catch (e) {
      p.phase = p.data ? 'ready' : 'error';
      p.error = e.message;
    }
    // 首次进入自动选中最新运行（详情区即刻有内容；点击左侧卡片可切换）
    if (!p.runId && p.data?.runs?.length) p.runId = p.data.runs[0].id;
    if (p.runId) await fetchProductDetail(p.runId, { quiet: true });
    else render();
  }

  async function fetchProductDetail(id, { quiet = false } = {}) {
    const p = ensureProduct();
    p.runId = id;
    if (!quiet) { p.detailPhase = 'loading'; render(); }
    try {
      const r = await papi(`/run/${encodeURIComponent(id)}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      p.detail = data;
      p.detailPhase = 'ready';
    } catch (e) {
      p.detail = null;
      p.detailPhase = 'error';
      p.error = e.message;
    }
    render();
  }

  async function productAction(id, action) {
    const p = ensureProduct();
    if (!id || !action) return;
    try {
      const r = await ppost(`/run/${encodeURIComponent(id)}/${action}`, {});
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        p.error = data.error || `操作失败（${r.status}）`;
        pToast(`✕ ${p.error}`, true);
        render();
        return;
      }
      if (data.run) {
        p.detail = { run: data.run, logs: p.detail?.logs || {} };
        p.detailPhase = 'ready';
      }
      await refreshProduct();
    } catch (e) {
      p.error = e.message;
      render();
    }
  }

  async function openProductPlan(id) {
    const p = ensureProduct();
    if (!id) return;
    try {
      const r = await papi(`/run/${encodeURIComponent(id)}/plan`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      p.planModal = data.plan || {};
      render();
    } catch (e) {
      pToast(`✕ ${e.message}`, true);
    }
  }

  async function confirmProductStart(id) {
    const p = ensureProduct();
    p.planModal = null;
    if (!id) return;
    await productAction(id, 'start');
  }

  async function saveProductConfig() {
    const p = ensureProduct();
    const val = String(readHomepageRoot() || '').trim();
    p.configBusy = true;
    p.configError = null;
    render();
    try {
      const r = await ppost('/config', { homepageRepoRoot: val });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `保存失败（${r.status}）`);
      p.configOpen = false;
      pToast('✓ 官网仓库根目录已保存（后续发布自动带入；旧预检将失效）');
      await refreshProduct();
    } catch (e) {
      p.configError = e.message;
    } finally {
      p.configBusy = false;
      render();
    }
  }

  async function submitNew(mode) {
    const p = state.newPanel;
    if (!p || p.busy) return;
    p.values = collectNewValues();
    p.busy = true;
    p.error = null;
    render();
    try {
      let r = await post('/run', { target: p.type, config: p.values });
      let data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.fields ? Object.values(data.fields).join('；') : (data.error || '创建失败'));
      const run = data.run;
      if (mode === 'precheck' || mode === 'start') {
        r = await post('/run/precheck', { id: run.id });
        data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || '预检失败');
        // 轮询预检结果（只读阶段；失败展示原因）
        for (let i = 0; i < 100; i++) {
          const rr = await api(`/run/${encodeURIComponent(run.id)}`);
          const dd = await rr.json().catch(() => ({}));
          const st = dd.run?.status;
          const failed = dd.run?.stages?.find((s) => s.status === 'failed');
          if (st === 'failed' && failed) throw new Error(`预检失败（${failed.label}）：${failed.error?.message || ''}`);
          if (st === 'draft' && dd.run?.stages?.find((s) => s.key === (p.type === 'git' ? 'plan' : p.type === 'electron' ? 'local-precheck' : 'materials'))?.status === 'done') {
            p.precheckRun = dd.run;
            break;
          }
          await new Promise((res) => setTimeout(res, 500));
        }
        if (!p.precheckRun) throw new Error('预检超时：请稍后刷新查看');
        state.runId = run.id;
        state.detail = { run: p.precheckRun, logs: {} };
        state.detailPhase = 'ready';
      }
      await refresh({ keepDetail: true });
    } catch (e) {
      p.error = e.message;
    } finally {
      p.busy = false;
      render();
    }
  }

  async function actionRun(id, action) {
    if (!id) return;
    const r = await post(`/run/${action}`, { id });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      state.error = data.error || `${action} 失败`;
      render();
      return;
    }
    if (action === 'start') {
      state.runId = id;
    }
    await fetchDetail(id);
    await refresh({ keepDetail: true });
  }

  async function openPlanModal(id) {
    if (!id) return;
    let run = state.detail?.run?.id === id ? state.detail.run : null;
    if (!run) {
      const r = await api(`/run/${encodeURIComponent(id)}`);
      const data = await r.json().catch(() => ({}));
      run = data.run || null;
    }
    if (!run) return;
    state.planModal = { run };
    render();
  }

  async function enter(project) {
    const changed = project !== state.project;
    if (changed) {
      hardReset(project);
      render(); // 拉取前先呈现加载态（列表与详情拉取时显示加载指示）
    }
    if (!state.data || changed) {
      await refresh();
      if (state.pendingRestore && state.phase === 'ready') {
        applyPendingRestore();
        render();
      }
      return;
    }
    if (!state.rendered) render();
    schedulePoll();
  }

  function hardReset(project) {
    if (state.pollTimer) clearTimeout(state.pollTimer);
    Object.assign(state, {
      project: project ?? null, phase: 'loading', error: null, data: null, runId: null,
      tab: 'overview', targetFilter: '', statusFilter: '', detail: null, detailPhase: 'idle',
      newPanel: null, planModal: null, pollTimer: null, rendered: false,
      subTab: 'pipeline', product: null,
    });
  }

  function reset() {
    hardReset(state.project);
    state.pendingRestore = null;
    render();
  }

  return {
    saveProductConfig,
    api,
    refresh,
    fetchDetail,
    schedulePoll,
    defaultProductState,
    ensureProduct,
    papi,
    refreshProduct,
    fetchProductDetail,
    productAction,
    openProductPlan,
    confirmProductStart,
    submitNew,
    actionRun,
    openPlanModal,
    enter,
    hardReset,
    reset,
    post,
    ppost
  };
}
