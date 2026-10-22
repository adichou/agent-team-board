import { expect } from '@playwright/test';
import { openBoard } from '../utils.mjs';

// 官网设置复用同一浏览器装配；初始数据由调用方显式提供。
export async function openHomepageSettings(t, options) {
  const fixture = await openBoard(t, {
    viewport: { width: 1280, height: 720 }, permissions: [], backend: 'process', ...options,
  });
  await fixture.page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(fixture.page.locator('#homepageRoot')).toBeEnabled();
  return { ...fixture, homepageRequests: method => fixture.requests(method, '/api/build-publish/config') };
}
