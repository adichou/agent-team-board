# 需求 API 测试

`reqirement` 保留用户指定的目录拼写。

首个用例从真实 `POST /api/new` 创建需求，再用 `GET /api/board` 重新查询。验证返回 201、状态 submitted、确定性单号、创建历史、三份需求文档及描述持久化，不直接调用 createItem。

## 运行

```bash
npm ci                      # 登记依赖并生成 node_modules/litenvi-node -> ../../litenvi-node 软链
cd ../litenvi-node && npm install   # litenvi-node 自装 memfs 与 @sinonjs/fake-timers，缺此步用例报 ERR_MODULE_NOT_FOUND
node scripts/tests/action.test.mjs
```

前置条件：同级目录必须存在 litenvi-node 独立仓库（本仓库经 npm `file:../litenvi-node` 软链依赖引入）。原因：ESM 按 realpath 解析，`import 'memfs'` 从 litenvi-node 真实路径向上找 node_modules，不会落在本仓库的 node_modules。

根 tests 目录中的统一聚合入口会自动发现本目录的用例文件（utils.mjs 除外），为 Node 添加 `--experimental-vm-modules` 并设置测试时区；既有 `npm test` 也会执行该入口。直接运行子目录单个用例文件时需要显式添加 VM 模块开关并使用 Asia/Shanghai 时区。

## 环境边界

- environment 是跨项目通用组件，可在任意 Node 项目复用：虚拟项目根、源码根、进程环境、初始数据铺设与写失败注入均由调用方注入（projectRoot / srcRoot / env / initialData / failWrite），不含任何项目业务语义。
- ATB 专属装配（server.mjs 入口、ATB_* 环境变量、看板初始数据、project 查询参数）与业务断言集中在 utils，依赖方向 utils → environment。
- 真实生产 server.mjs 及其业务模块在独立 VM 内完整加载，不截断源码、不替换路由或创建函数。
- memfs 提供独立内存文件系统，fake-timers 提供时钟与定时器；配置、用户目录、随机值与进程能力显式注入。
- 观测面只读：fs / git 查询对象不暴露写方法，git 查询返回副本；写世界的入口只有 initialData 回调与被测业务自身。
- 内存 Git 沙盒模拟仓库：创建留痕走完整提交命令序列（status / add / commit --only / rev-parse），不运行真实 Git 或其他业务子进程。
- 内存假 HTTP 传输层与测试执行器是运行载体，不绑定真实端口；业务文件不写入真实项目或全局目录。
- 服务端外部 HTTP/HTTPS、业务进程与未声明模块调用立即失败并记入记账；环境收口（dispose）自动断言记账为空，避免业务捕获异常后静默放行，用例无须显式检查。
- finally 中关闭服务、清除定时任务和监听、释放内存数据。每次创建的环境（environment）都有独立模块图。

该用例是 API 集成基线，不覆盖浏览器控件、UI 事件绑定、Git 提交成功或生产 View–Action 分层。VM 注入是改造生产依赖入口前的过渡环境，生产源码本轮没有改动。不依赖 Playwright。
