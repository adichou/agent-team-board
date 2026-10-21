# 开源依赖

| 库名 | 版本 | 引入方式 | License | 仓库地址 |
| --- | --- | --- | --- | --- |
| @playwright/test | 1.64.1 | npm devDependency，锁定精确版本 | Apache-2.0 | https://github.com/microsoft/playwright |
| playwright / playwright-core | 1.64.1 | @playwright/test 的 npm 传递依赖 | Apache-2.0 | https://github.com/microsoft/playwright |
| litenvi-node | 0.1.0 | 沿用本地 npm 依赖 file:../litenvi-node | MIT | 本地源仓库 ../litenvi-node |

未复制第三方库源码。Chromium 由 Playwright 官方安装命令下载到用户缓存，不进入仓库。
