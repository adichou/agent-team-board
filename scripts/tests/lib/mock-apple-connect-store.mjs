import liteServer from 'litenvi-node/lite-server.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';

const f_HOST = 'api.appstoreconnect.apple.com';

// 模拟 ASC 的构建与本地化资源；所有状态只存在测试进程内。
export async function t_createMockAppleConnectStore({ builds = [], buildResponses = [], localizations = [] } = {}) {
  if (!liteServer.isMocked() || !liteHttp.isMocked()) throw new Error('模拟 ASC 需要先启用 lite-server 和 lite-http');
  const state = { builds: structuredClone(builds), buildResponses: structuredClone(buildResponses), localizations: structuredClone(localizations), calls: [] };
  const server = liteServer.createServer((req, res) => {
    const url = new URL(req.url, `https://${f_HOST}`);
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      let body;
      try { body = raw ? JSON.parse(raw) : null; } catch { res.writeHead(400); res.end(); return; }
      state.calls.push({ method: req.method, path: url.pathname, query: url.search, headers: { ...req.headers }, body });
      const reply = (status, data) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
      if (req.method === 'GET' && url.pathname === '/v1/builds') {
        const version = url.searchParams.get('filter[preReleaseVersion.version]');
        const build = url.searchParams.get('filter[version]');
        const available = state.buildResponses.length ? state.buildResponses.shift() : state.builds;
        return reply(200, { data: available.filter(item => (!version || item.releaseVersion === version) && (!build || item.attributes?.version === build)).map(({ releaseVersion, ...item }) => item) });
      }
      const list = url.pathname.match(/^\/v1\/builds\/([^/]+)\/betaBuildLocalizations$/);
      if (req.method === 'GET' && list) return reply(200, { data: state.localizations.filter(item => item.buildId === list[1]).map(({ buildId, ...item }) => item) });
      if (req.method === 'POST' && url.pathname === '/v1/betaBuildLocalizations') {
        const id = `localization-${state.localizations.length + 1}`;
        const item = { id, type: 'betaBuildLocalizations', attributes: body?.data?.attributes || {}, buildId: body?.data?.relationships?.build?.data?.id };
        state.localizations.push(item);
        const { buildId, ...resource } = item;
        return reply(201, { data: resource });
      }
      const update = url.pathname.match(/^\/v1\/betaBuildLocalizations\/([^/]+)$/);
      if (req.method === 'PATCH' && update) {
        const item = state.localizations.find(entry => entry.id === update[1]);
        if (!item) return reply(404, { errors: [{ detail: 'localization not found' }] });
        Object.assign(item.attributes, body?.data?.attributes || {});
        const { buildId, ...resource } = item;
        return reply(200, { data: resource });
      }
      return reply(404, { errors: [{ detail: 'unknown endpoint' }] });
    });
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen({ host: f_HOST, port: 443, virtual: true }, resolve); });
  return Object.freeze({
    calls: () => structuredClone(state.calls),
    localizations: () => structuredClone(state.localizations),
    setBuilds: builds => { state.builds = structuredClone(builds); },
    close: () => new Promise(resolve => server.close(resolve)),
  });
}
