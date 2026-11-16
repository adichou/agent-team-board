// 官网仓库 Controller：只依赖后端 HTTP，不引用 View，也不保存输入草稿。
import { i_fetchApi } from './http.mjs';

export function i_createHomepageRepoController(state, homepageRepo = {}) {
  Object.assign(homepageRepo, {
    name: '官网仓库',
    description: '所有项目全局共享。修改会影响所有项目后续预检，旧预检失效；历史运行目录快照保持原值。',
    architectureDescription: '站点为 Vite + Vue：产品需注册于官网仓库 src/data/apps.js，内容位于 content/<产品id>/ 中英成对；仓库须可访问并具有 main 分支。',
    value: null, productId: null, loaded: false, busy: false,
    error: null, message: '', source: null, seq: 0, saveSeq: 0, valuesVersion: 0,
    ...homepageRepo,
  });

  function getInitialValues() {
    return {
      rootDirectory: homepageRepo.value ?? '',
      projectId: homepageRepo.productId ?? String(state.project ?? '').split(/[\\/]/).pop(),
    };
  }

  function getStatus() {
    const h = homepageRepo;
    const loading = !h.loaded && !h.error;
    return {
      h,
      name: h.name,
      description: h.description,
      architectureDescription: h.architectureDescription,
      ...getInitialValues(),
      project: state.project,
      valuesVersion: h.valuesVersion,
      loading,
      loadingHidden: !loading,
      disabled: !h.loaded || h.busy,
      saveLabel: h.busy ? '保存中…' : '保存',
      message: h.error || h.message,
      error: h.error,
      retryHidden: !h.error,
      returnAvailable: !!h.source,
    };
  }

  function isCurrent(project, seq) {
    return state.project === project && homepageRepo.seq === seq;
  }

  async function load() {
    const h = homepageRepo, project = state.project, seq = ++h.seq;
    h.loaded = false; h.busy = false; h.error = null; h.message = '';
    try {
      const result = await i_fetchApi('/api/build-publish/config', {}, project);
      if (!isCurrent(project, seq)) return;
      h.value = result.config.homepageRepoRoot;
      h.productId = result.projectProductId;
      h.loaded = true;
      h.valuesVersion++;
    } catch (error) {
      if (isCurrent(project, seq)) h.error = `官网配置读取失败：${error.message}`;
    }
  }

  async function save({ rootDirectory, projectId }) {
    const h = homepageRepo;
    if (getStatus().disabled) return;
    const project = state.project, seq = ++h.seq;
    h.saveSeq = seq;
    h.busy = true; h.error = null; h.message = '';
    try {
      const result = await i_fetchApi('/api/build-publish/config', {
        method: 'POST',
        body: { homepageRepoRoot: rootDirectory, productId: projectId },
      }, project);
      if (!isCurrent(project, seq)) return;
      h.value = result.config.homepageRepoRoot;
      h.productId = result.projectProductId;
      h.loaded = true;
      h.valuesVersion++;
      h.message = '已保存。旧预检已失效，请返回发布重新预检。';
    } catch (error) {
      if (isCurrent(project, seq)) h.error = `保存失败：${error.message}`;
    } finally {
      // 旧项目的请求结束时，不能释放新项目正在进行的保存状态。
      if (h.saveSeq === seq) h.busy = false;
    }
  }

  return { getInitialValues, getStatus, load, save };
}
