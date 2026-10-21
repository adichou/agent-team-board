# 方案 — REQ-20261021-003

## 角色与依赖

- baord-data.mjs：item、boardData、seedHold、seedHomepageData，以及官网配置常量。boardData 先铺设公共条目，再调用用例补充 seed；其余 setup、faults、query、viewport 等配置透传，不执行浏览器操作。
- utils.mjs：openBoard、openHomepageSettings、createMemoryRoute、seedWebFiles、itemDirectory、lane、row、readState、readItems、openItem、clipboard 及公共路径常量。只依赖 Playwright、Node 标准库和既有内存环境装配，不依赖 baord-data。
- 业务用例分别从两个模块导入所需职责，不保留旧模块转发层。

官网数据与需求数据均通过 seed 显式注入。官网打开设置的方法复用 openBoard，再执行设置按钮操作；通过参数保留原有 1280×720 视口和空权限列表。需求页面默认仍为 1440×1000 和剪贴板权限。

静态资源由 utils 原样播种到内存，业务样本由 baord-data 播种；随后依次执行 setup、注入故障、打开真实页面。关闭顺序及页面异常、未声明调用、残留请求和监听检查统一保留。

## 验证

先新增架构与数据初始化测试，因 baord-data 尚不存在而出现 ERR_MODULE_NOT_FOUND；再执行拆分和更新全部引用。新增三项测试检查依赖方向、真实内存环境中的初始化顺序及无数据回调时公共浏览器方法可独立使用。官网与创建 14 例已通过。

沿用既有依赖，没有新增 npm 库。只改测试，不修复已登记的两个产品缺陷。

修改位于 codex/tdd-mock，按根 AGENTS.md 的特性分支例外实施；条目保持 submitted，不手工提交实现或推送。
