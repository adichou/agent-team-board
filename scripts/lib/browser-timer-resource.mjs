import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';

const f_moduleFile = fileURLToPath(import.meta.resolve('litenvi-node/lite-browser-timer.mjs'));
const f_modulePath = '/vendor/litenvi-node/lite-browser-timer.mjs';

// 内部方法：仅供包内服务装配使用；只开放明确列出的浏览器依赖，不暴露依赖目录。
export function pkg_withBrowserTimerResource(next) {
  return (req, res) => {
    if (req.method !== 'GET' || req.url.split('?')[0] !== f_modulePath) return next(req, res);
    try {
      const source = fs.readFileSync(f_moduleFile);
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(source);
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end('browser timer unavailable');
    }
  };
}
