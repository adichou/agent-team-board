// lite 骨架冒烟：node --test 环境下验证 openBoard 引导链（隔离 create 用例文件其余内容）
import { test } from 'node:test';
import { openReqBoard } from './lite-board.mjs';

test('lite 骨架冒烟', { timeout: 30_000 }, async (t) => {
  const f = await openReqBoard(t);
  console.log('BOOT OK url =', f.page.url());
  console.log('chips =', await f.page.locator('#filterBar .filter-chip').count());
});
