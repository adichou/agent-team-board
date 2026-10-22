// 提前保留真实文件与进程边界；业务进程替换全局对象后仍能在退出时采集探针。
const fs = require('node:fs');
const path = require('node:path');
const host = process;
const manifest = JSON.parse(fs.readFileSync(host.env.ATB_NATIVE_SELFVERIFY, 'utf8'));
host.on('exit', () => {
  fs.writeFileSync(path.join(manifest.output, `${host.pid}.json`), JSON.stringify({
    coverage: globalThis.__coverage__ || {}, sha: globalThis.ATB_NATIVE_SOURCE_SHA || {},
  }));
});
