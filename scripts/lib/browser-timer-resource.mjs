import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';

// 浏览器按包名加载的 litenvi-node 页面端模块白名单（REQ-20261208-005 起含剪贴板与事件观察）：
// scripts/web/index.html 的 import map 把这三个 specifier 映射到 /vendor 同源地址，资源服务只
// 回源这张表内的真实模块文件（import.meta.resolve 取依赖包内文件），表外一律 404，不暴露依赖目录。
const f_VENDOR_MODULES = [
  { specifier: 'litenvi-node/lite-browser-timer.mjs', label: 'timer' },
  { specifier: 'litenvi-node/lite-browser-clipboard.mjs', label: 'clipboard' },
  { specifier: 'litenvi-node/lite-browser-events.mjs', label: 'events' },
].map(({ specifier, label }) => ({
  path: `/vendor/${specifier}`,
  file: fileURLToPath(import.meta.resolve(specifier)),
  label,
}));

// 内部方法：仅供包内服务装配使用；只回源白名单内的浏览器依赖模块，不暴露依赖目录其他文件。
export function i_withBrowserVendorResource(next) {
  return (req, res) => {
    if (req.method !== 'GET') return next(req, res);
    const target = f_VENDOR_MODULES.find((m) => m.path === req.url.split('?')[0]);
    if (!target) return next(req, res);
    try {
      const source = fs.readFileSync(target.file);
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(source);
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(`browser ${target.label} unavailable`);
    }
  };
}
