// action 层 API 通道：运行在前端，用全局 fetch 同源调用看板服务端。
// 需要（且仅在）调用时发起请求——无装配、无注入；project 是看板全部接口的公共查询参数，
// 由调用方传入后拼进 URL（相对路径 fetch 即同源，无须拼接 origin）。
// 错误语义对齐看板前端契约：非 2xx 抛 Error（服务端 error 文案优先）；常驻服务版本过旧
// 导致的「未知接口」404 附加自愈指引（BUG-20260907-017）。
// 拼接公共 project 查询参数：本模块 fetch 通道与 items 文档增强（链接/截图改写）共用同一口径
export function apiUrl(pathname, project) {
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
export function apiError(status, statusText, body) {
  if (typeof body?.error === 'string' && body.error.startsWith('未知接口：')) {
    return new Error(`${body.error}。看板服务版本过旧：请在终端运行 atb serve 自动重启过旧服务，然后刷新页面`);
  }
  return new Error(body?.error || `${status} ${statusText}`);
}

export async function fetchApi(pathname, opts = {}, project) {
  const r = await fetch(apiUrl(pathname, project), f_apiOpts(opts));
  let j = {};
  try { j = await r.json(); } catch {}
  if (!r.ok) throw apiError(r.status, r.statusText, j);
  return j;
}

// 原始响应形态：不抛错、保留状态码——供 action 层数据函数返回 { status, ok, body, text,
// headers }，让调用方（编排或用例）自行判定契约（创建 201、守卫 400/403/404、二进制附件等）。
// body 的 JSON 解析用响应对象的 json()（宿主侧替身预解析，保证 realm 一致），本模块不做本地 parse。
export async function fetchApiResponse(pathname, opts = {}, project) {
  const r = await fetch(apiUrl(pathname, project), f_apiOpts(opts));
  let body = {};
  let text;
  try {
    body = await r.json();
  } catch {
    try { text = await r.text(); } catch { /* 无响应体 */ }
  }
  // Headers 的条目通过迭代读取；Content-Type 保留既有原始响应调用方的字段契约。
  const headers = Object.fromEntries(r.headers || []);
  if (r.headers?.has('content-type')) headers['Content-Type'] = r.headers.get('content-type');
  return { status: r.status, statusText: r.statusText, ok: r.ok, body, text, headers };
}

// 原始响应收敛（薄壳之上业务编排用）：非 2xx 按 fetchApi 同款口径抛错，2xx 解包 body——
// 业务 action 收归数据薄壳时保持前端错误文案契约不回归。
export function unwrapApiResponse(res) {
  if (!res.ok) throw apiError(res.status, res.statusText, res.body);
  return res.body;
}
