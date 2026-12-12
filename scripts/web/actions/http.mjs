// action 层 API 通道：运行在前端，用全局 fetch 同源调用看板服务端。
// 需要（且仅在）调用时发起请求——无装配、无注入；project 是看板全部接口的公共查询参数，
// 由调用方传入后拼进 URL（相对路径 fetch 即同源，无须拼接 origin）。
// 错误语义对齐看板前端契约：非 2xx 抛 Error（服务端 error 文案优先）；常驻服务版本过旧
// 导致的「未知接口」404 附加自愈指引（BUG-20260907-017）。
// 拼接公共 project 查询参数：本模块 fetch 通道与 items 文档增强（链接/截图改写）共用同一口径
export function i_apiUrl(pathname, project) {
  if (!project) return pathname;
  return `${pathname}${pathname.includes('?') ? '&' : '?'}project=${encodeURIComponent(project)}`;
}

// 请求体归一：普通对象 body 序列化为 JSON 文本并补 Content-Type（浏览器 fetch 不接受对象
// body）；字符串 / 其他形态原样透传（调用方已自行序列化或为非 JSON 载荷）。
function f_apiOpts(opts = {}) {
  if (opts.body && typeof opts.body === 'object') {
    return {
      ...opts,
      body: JSON.stringify(opts.body),
      headers: { 'Content-Type': 'application/json', ...opts.headers },
    };
  }
  return opts;
}

// 非 2xx 抛错文案口径（fetchApi 与原始响应收敛共用）：服务端 error 文案优先；
// 常驻服务版本过旧导致的「未知接口」404 附加自愈指引（BUG-20260907-017）。
// projectRemoved 标记（BUG-20261211-003）随 Error 透传：当前深链项目已被移出项目列表，
// 主轮询据此渲染提示卡而不是按离线处理。
export function i_apiError(status, statusText, body) {
  if (typeof body?.error === 'string' && body.error.startsWith('未知接口：')) {
    return new Error(`${body.error}。看板服务版本过旧：请在终端运行 atb serve 自动重启过旧服务，然后刷新页面`);
  }
  const err = new Error(body?.error || `${status} ${statusText}`);
  if (body?.projectRemoved === true) err.projectRemoved = true;
  return err;
}

export async function i_fetchApi(pathname, opts = {}, project) {
  const r = await fetch(i_apiUrl(pathname, project), f_apiOpts(opts));
  let j = {};
  try { j = await r.json(); } catch { j = {}; /* 响应非 JSON：保持空对象走下方状态码分支 */ }
  if (!r.ok) throw i_apiError(r.status, r.statusText, j);
  return j;
}

// BUG-20261203-005 详情耗时观测：fetch 发起到响应体读完的端到端耗时（requestMs，含网络投递
// 阶段）+ 回包 x-request-id（与服务端 perf.log 的 kind:"request" 记录关联）。非 2xx 同样抛错。
export async function i_fetchApiMeasured(pathname, opts = {}, project) {
  const startedAt = performance.now();
  const r = await fetch(i_apiUrl(pathname, project), f_apiOpts(opts));
  let j = {};
  try { j = await r.json(); } catch { j = {}; }
  const requestMs = performance.now() - startedAt;
  if (!r.ok) throw i_apiError(r.status, r.statusText, j);
  return { body: j, requestId: r.headers?.get('x-request-id') || null, requestMs };
}

// 浏览器诊断入口：详情加载记录保留在页面内存（window.boardPerf 数组），不上报服务端。
export function i_recordBoardPerf(entry) {
  (window.boardPerf = window.boardPerf || []).push({ ...entry });
}

// 原始响应形态：不抛错、保留状态码——供 action 层数据函数返回 { status, ok, body, text,
// headers }，让调用方（编排或用例）自行判定契约（创建 201、守卫 400/403/404、二进制附件等）。
// body 的 JSON 解析用响应对象的 json()（宿主侧替身预解析，保证 realm 一致），本模块不做本地 parse。
export async function i_fetchApiResponse(pathname, opts = {}, project) {
  const r = await fetch(i_apiUrl(pathname, project), f_apiOpts(opts));
  let body = {};
  let text;
  try {
    body = await r.json();
  } catch {
    try { text = await r.text(); } catch { text = undefined; /* 无响应体：保持 text 未定义 */ }
  }
  // Headers 的条目通过迭代读取；Content-Type 保留既有原始响应调用方的字段契约。
  const headers = Object.fromEntries(r.headers || []);
  if (r.headers?.has('content-type')) headers['Content-Type'] = r.headers.get('content-type');
  return { status: r.status, statusText: r.statusText, ok: r.ok, body, text, headers };
}

// 原始响应收敛（薄壳之上业务编排用）：非 2xx 按 fetchApi 同款口径抛错，2xx 解包 body——
// 业务 action 收归数据薄壳时保持前端错误文案契约不回归。

