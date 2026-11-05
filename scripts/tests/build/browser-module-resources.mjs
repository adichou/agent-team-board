// 浏览器仅从响应读取插桩副本；真实源码只读，路由由当前用例的收口钩子精确移除。
export async function installModuleResources(t, page, resources) {
  for (const [pathname, body] of Object.entries(resources)) {
    const matcher = url => url.pathname === pathname;
    const handler = route => route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body });
    t.after(() => page.unroute(matcher, handler));
    await page.route(matcher, handler);
  }
}
