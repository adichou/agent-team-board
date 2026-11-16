// 文件浏览业务：层栈、读取缓存、项目隔离与选择竞态；DOM 由 View 回调承接。
import { i_fetchApi, i_apiUrl } from './http.mjs';
const f_DEFAULT_PATH = 'agent-team-board/data';
function f_openLayer(layers, dirPath) {
    const stack = Array.isArray(layers) ? layers : [];
    const dir = String(dirPath ?? '');
    const idx = stack.indexOf(dir);
    if (idx !== -1) return stack.slice(0, idx + 1);
    if (dir === '') return [''];
    return [...stack, dir];
  }

function f_truncateTo(layers, dirPath) {
    const stack = Array.isArray(layers) ? layers : [];
    const dir = String(dirPath ?? '');
    const idx = stack.indexOf(dir);
    if (idx === -1) return stack.slice();
    return stack.slice(0, idx + 1);
  }

function f_crumbOf(layers, rootLabel) {
    const stack = Array.isArray(layers) ? layers : [];
    const segs = [{ name: String(rootLabel ?? ''), path: '' }];
    for (const p of stack.slice(1)) {
      segs.push({ name: p.split('/').filter(Boolean).pop() || p, path: p });
    }
    return segs;
  }
function f_createFilesActions(components) {
  const { state, renderBanner, scrollLastLayer, showFile, saveSnapshot } = components;
  function truncateLayer(path) { state.banner.layers = f_truncateTo(state.banner.layers, path); renderBanner(); saveSnapshot(); }
  async function openDirLayer(path) {
    const banner = state.banner, project = state.project;
    const layers = f_openLayer(banner.layers, path), deepest = layers.at(-1);
    if (deepest == null) return;
    if (!banner.entriesByPath[deepest]) {
      const res = await i_fetchApi(`/api/fs?path=${encodeURIComponent(deepest)}`, {}, project);
      if (state.banner !== banner || state.project !== project) return;
      banner.entriesByPath[deepest] = res.entries;
    }
    banner.layers = layers;
    renderBanner(); saveSnapshot(); scrollLastLayer();
  }
  async function refreshBannerLayers() {
    const banner = state.banner, project = state.project;
    if (banner.refreshing) return;
    banner.refreshing = true;
    try {
      const fresh = await Promise.all(banner.layers.slice().map(async (path) => {
        try { const res = await i_fetchApi(`/api/fs?path=${encodeURIComponent(path)}`, {}, project); return [path, res.entries]; }
        catch { return null; }
      }));
      if (state.banner !== banner || state.project !== project) return;
      for (const result of fresh) if (result) banner.entriesByPath[result[0]] = result[1];
      renderBanner();
    } finally { banner.refreshing = false; }
  }
  async function openFile(key, opts = {}) {
    const banner = state.banner, project = state.project;
    const seq = banner.fileSeq = (banner.fileSeq || 0) + 1;
    const mine = () => state.banner === banner && state.project === project && banner.fileSeq === seq;
    banner.activeFile = key; renderBanner(); showFile({ phase: 'loading', key });
    const ext = key.includes('.') ? key.split('.').pop().toLowerCase() : '';
    if (['png','jpg','jpeg','gif','webp','svg','ico','bmp','avif'].includes(ext)) {
      saveSnapshot(); showFile({ phase: 'ready', key, kind: 'image', url: i_apiUrl(`/api/fs/raw?path=${encodeURIComponent(key)}`, project) }); return;
    }
    const isMd = ['md','markdown'].includes(ext), source = opts.source ?? !isMd;
    if (isMd) banner.mdSource = source;
    saveSnapshot();
    try {
      const f = await i_fetchApi(`/api/fs/file?path=${encodeURIComponent(key)}`, {}, project);
      if (!mine()) return;
      showFile({ phase: 'ready', key, kind: isMd && !source ? 'markdown' : 'code', isMd, source, content: f.content, ext: f.ext, wrap: banner.wrap });
    } catch (e) { if (mine()) showFile({ phase: 'error', key, error: e.message }); }
  }
  async function initialize() {
    const banner = state.banner;
    if (banner.initialized) return refreshBannerLayers();
    banner.initialized = true;
    try { await openDirLayer(''); }
    catch (e) { banner.initialized = false; showFile({ phase: 'init-error', error: e.message }); return; }
    const layers = banner.restoredLayers, file = banner.restoredFile;
    banner.restoredLayers = null; banner.restoredFile = null;
    if (Array.isArray(layers) && layers.length) {
      for (const path of layers.slice(1)) { try { await openDirLayer(path); } catch { break; } }
      if (file) {
        const parent = file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '';
        const alive = (banner.entriesByPath[parent] || []).some((en) => !en.dir && `${parent ? `${parent}/` : ''}${en.name}` === file);
        if (alive) await openFile(file, { source: banner.mdSource });
        else { banner.activeFile = null; renderBanner(); showFile({ phase: 'missing' }); }
      }
      return;
    }
    let prefix = '';
    for (const seg of f_DEFAULT_PATH.split('/').filter(Boolean)) { prefix = prefix ? `${prefix}/${seg}` : seg; try { await openDirLayer(prefix); } catch { break; } }
  }
  return { openDirLayer, refreshBannerLayers, openFile, truncateLayer, initialize };
}

// 文件横幅初值随项目切换重新创建。
function f_newBannerState() {
  return { initialized: false, layers: [], entriesByPath: {}, activeFile: null, mdSource: false, wrap: false, refreshing: false, restoredLayers: null, restoredFile: null };
}

// 迁移聚合导出（REQ-20261031-001）：action 桥以默认导入取本模块公共接口对象。
export default { DEFAULT_PATH: f_DEFAULT_PATH, openLayer: f_openLayer, truncateTo: f_truncateTo, crumbOf: f_crumbOf, createFilesActions: f_createFilesActions, newBannerState: f_newBannerState };
