// action 层 API 通道：运行在前端，用全局 fetch 同源调用看板服务端。
// 需要（且仅在）调用时发起请求——无装配、无注入；project 是看板全部接口的公共查询参数，
// 由调用方传入后拼进 URL（相对路径 fetch 即同源，无须拼接 origin）。
// 错误语义对齐看板前端契约：非 2xx 抛 Error（服务端 error 文案优先）；常驻服务版本过旧
// 导致的「未知接口」404 附加自愈指引（BUG-20260907-017）。
function apiUrl(pathname, project) {
  if (!project) return pathname;
  return `${pathname}${pathname.includes('?') ? '&' : '?'}project=${encodeURIComponent(project)}`;
}

export async function fetchApi(pathname, opts = {}, project) {
  const r = await fetch(apiUrl(pathname, project), opts);
  let j = {};
  try { j = await r.json(); } catch {}
  if (!r.ok) {
    if (typeof j.error === 'string' && j.error.startsWith('未知接口：')) {
      throw new Error(`${j.error}。看板服务版本过旧：请在终端运行 atb serve 自动重启过旧服务，然后刷新页面`);
    }
    throw new Error(j.error || `${r.status} ${r.statusText}`);
  }
  return j;
}

// 原始响应形态：不抛错、保留状态码——供 action 层数据函数返回 { status, ok, body, text,
// headers }，让调用方（编排或用例）自行判定契约（创建 201、守卫 400/403/404、二进制附件等）。
// body 的 JSON 解析用响应对象的 json()（宿主侧替身预解析，保证 realm 一致），本模块不做本地 parse。
export async function fetchApiResponse(pathname, opts = {}, project) {
  const r = await fetch(apiUrl(pathname, project), opts);
  let body = {};
  let text;
  try {
    body = await r.json();
  } catch {
    try { text = await r.text(); } catch { /* 无响应体 */ }
  }
  return { status: r.status, ok: r.ok, body, text, headers: { ...r.headers } };
}
