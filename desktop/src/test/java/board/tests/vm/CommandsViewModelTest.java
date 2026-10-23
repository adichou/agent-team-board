package board.tests.vm;

import board.core.CliRegistry;
import board.core.CliRunner;
import board.vm.CommandsViewModel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executor;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

/** 用例 V1-V7（命令模块视图模型：进入 / 浏览搜索 / 选择回填 / 校验确认 / 执行收敛 / 重试 / 历史）。单号：REQ-20261023-003 */
public class CommandsViewModelTest {

  private Path tmp;
  private Path projA;
  private Path projB;
  private Path projPlain;
  private CliRegistry registry;
  private Path nodeOk;
  private Path nodeFail;
  private Path nodeBlock;
  private Path blockerMarker;
  private String originalUserDir;
  private final Clock clock = Clock.fixed(Instant.parse("2026-10-23T10:00:00Z"), ZoneOffset.UTC);

  @BeforeMethod
  public void setUp() throws Exception {
    tmp = Files.createTempDirectory("atb-cmdvm-");
    originalUserDir = System.getProperty("user.dir");
    projA = newProject("a");
    projB = newProject("b");
    projPlain = Files.createDirectories(tmp.resolve("plain"));
    Path regFile = tmp.resolve("reg.json");
    Files.writeString(regFile, board.tests.core.CliRegistryTest.TEST_JSON);
    registry = new CliRegistry(regFile);
    nodeOk = script("node-ok.sh", "echo ok", "exit 0");
    nodeFail = script("node-fail.sh", "echo bad >&2", "exit 3");
    blockerMarker = tmp.resolve("vm-blocker.marker");
    nodeBlock = script("node-block.sh", "echo go > \"" + blockerMarker + "\"", "sleep 5", "exit 0");
  }

  @org.testng.annotations.AfterMethod
  public void tearDown() {
    System.setProperty("user.dir", originalUserDir);
  }

  private Path newProject(String name) throws Exception {
    Path project = Files.createDirectories(tmp.resolve(name));
    Files.createDirectories(project.resolve("agent-team-board/runtime/desktop"));
    Files.createDirectories(project.resolve("scripts"));
    Files.writeString(project.resolve("scripts/atb.mjs"), "#!/usr/bin/env node\n");
    return project;
  }

  private Path script(String name, String... lines) throws Exception {
    Path file = tmp.resolve(name);
    StringBuilder body = new StringBuilder("#!/bin/sh\n");
    for (String line : lines) {
      body.append(line).append('\n');
    }
    Files.writeString(file, body.toString());
    file.toFile().setExecutable(true);
    return file;
  }

  private CommandsViewModel vm(Path node) {
    return new CommandsViewModel(registry, new CliRunner(node.toString()), Runnable::run, Runnable::run, clock);
  }

  /** worker 直跑、apply 挂起（迟到结果场景用）。 */
  private CommandsViewModel deferredApplyVm(Path node, List<Runnable> deferred) {
    return new CommandsViewModel(registry, new CliRunner(node.toString()), Runnable::run,
        (Executor) deferred::add, clock);
  }

  /** worker 挂起（running 期间交互场景用）。 */
  private CommandsViewModel heldVm(Path node, List<Runnable> held) {
    return new CommandsViewModel(registry, new CliRunner(node.toString()), (Executor) held::add,
        Runnable::run, clock);
  }

  private void runQuick(CommandsViewModel vm) {
    vm.selectCommand("quick");
    vm.requestRun();
  }

  /** 快照式排空挂起任务（避免重复执行同一任务）。 */
  private static void drain(List<Runnable> queue) {
    List<Runnable> snapshot = new ArrayList<>(queue);
    queue.clear();
    snapshot.forEach(Runnable::run);
  }

  // V1：进入默认最近执行；项目切换重载持久化；同项目重复进入不覆盖；CLI 定位
  @Test
  public void enterSemantics() throws Exception {
    // 预置持久化：一条可见命令 + 一条隐藏命令（残留记录忽略不删除，REQ-20260922-001）
    Files.writeString(projA.resolve("agent-team-board/runtime/desktop/cmd-recents.json"), """
        [
          {"name": "show", "vals": {"ID": "REQ-1"}, "extra": "--json", "at": "09:00:00"},
          {"name": "batch x", "vals": {}, "extra": "", "at": "09:01:00"}
        ]
        """);
    CommandsViewModel vm = vm(nodeOk);
    vm.enter(projA, projA.resolve("agent-team-board"));
    assertEquals(vm.tab().get(), "recent", "每次进入默认最近执行");
    assertEquals(vm.recents().size(), 2, "原始记录保留（含隐藏残留）");
    assertEquals(vm.recentModel().size(), 1, "残留隐藏命令被忽略不展示");
    assertTrue(vm.cliAvailable(), "项目内 scripts/atb.mjs 定位成功");
    // 同项目重复进入不覆盖内存态：先产生一条新最近执行再进入
    runQuick(vm);
    assertEquals(vm.recentModel().stream().filter(r -> r.name().equals("quick")).count(), 1);
    vm.enter(projA, projA.resolve("agent-team-board"));
    assertTrue(vm.recents().stream().anyMatch(r -> r.name().equals("quick")),
        "同项目重复进入不回读旧盘数据覆盖内存");
    // 切项目：重载新项目持久化（空）
    vm.enter(projB, projB.resolve("agent-team-board"));
    assertTrue(vm.recents().isEmpty());
    // CLI 缺失：项目与工作目录链都无 scripts/atb.mjs
    Path noScriptProject = Files.createDirectories(tmp.resolve("no-script"));
    System.setProperty("user.dir", Files.createDirectories(tmp.resolve("empty-userdir")).toString());
    CommandsViewModel noCli = vm(nodeOk);
    noCli.enter(noScriptProject, null);
    assertFalse(noCli.cliAvailable());
  }

  // V2：页签切换 / 搜索过滤 / 分组隐藏 / 无匹配空态
  @Test
  public void browseAndSearch() throws Exception {
    CommandsViewModel vm = vm(nodeOk);
    vm.enter(projA, projA.resolve("agent-team-board"));
    vm.switchTab("all");
    assertEquals(vm.tab().get(), "all");
    vm.switchTab("bogus");
    assertEquals(vm.tab().get(), "all", "非法页签忽略");
    vm.switchTab("recent");
    assertEquals(vm.tab().get(), "recent");
    vm.switchTab("all");
    vm.setQuery("删除危险");
    List<CliRegistry.Group> model = vm.catalogModel();
    assertEquals(model.size(), 1);
    assertEquals(model.get(0).commands().size(), 1);
    assertEquals(model.get(0).commands().get(0).name(), "del", "按命令名 + 说明包含匹配");
    vm.setQuery("zzz");
    assertTrue(vm.catalogModel().isEmpty(), "无匹配 → 空态（界面提示无匹配命令）");
    vm.setQuery(null);
    assertEquals(vm.catalogModel().size(), 1, "清空恢复：仅 query 组可见（空命令分组被隐藏）");
    assertFalse(vm.catalogModel().stream().anyMatch(g -> g.id().equals("empty")),
        "分组内无命令（含空分组）不出现");
    assertFalse(vm.catalogModel().stream().anyMatch(g -> g.commands().stream()
        .anyMatch(c -> c.name().equals("ag"))), "agentOnly 命令搜索不到");
  }

  // V3：选择 / 回填 / 参数更新
  @Test
  public void selectionAndRefill() throws Exception {
    Files.writeString(projA.resolve("agent-team-board/runtime/desktop/cmd-recents.json"), """
        [
          {"name": "show", "vals": {"ID": "REQ-7"}, "extra": "--x", "at": "08:00:00"},
          {"name": "flagc", "vals": {"要点": "旧要点"}, "extra": "--json", "at": "09:00:00"}
        ]
        """);
    CommandsViewModel vm = vm(nodeOk);
    vm.enter(projA, projA.resolve("agent-team-board"));
    vm.selectCommand("show");
    vm.updateArgument("ID", "REQ-1");
    vm.updateExtra(" --json ");
    assertEquals(vm.extra().get(), "--json", "附加参数 trim");
    vm.selectCommand("del");
    assertTrue(vm.argValues().isEmpty(), "换命令参数重置");
    assertEquals(vm.extra().get(), "");
    vm.updateArgument("ID", "BUG-9");
    vm.selectCommand("del");
    assertEquals(vm.argValues().get("ID"), "BUG-9", "同命令重复选择保留参数");
    vm.selectCommand("不存在");
    assertEquals(vm.selected().get(), "del", "未知命令不改变选择");
    assertTrue(vm.selectRecent("flagc"), "最近执行回填成功");
    assertEquals(vm.selected().get(), "flagc");
    assertEquals(vm.argValues().get("要点"), "旧要点");
    assertEquals(vm.extra().get(), "--json");
    assertTrue(vm.feedback().get().contains("已回填"));
    assertFalse(vm.selectRecent("batch x"), "持久化残留的隐藏命令不可回填");
    Files.writeString(projA.resolve("agent-team-board/runtime/desktop/cmd-recents.json"), "[]");
    CommandsViewModel empty = vm(nodeOk);
    empty.enter(projA, projA.resolve("agent-team-board"));
    assertFalse(empty.selectRecent("del"), "清单中存在但无最近记录 → false");
    empty.updateArgument("ID", null);
    assertEquals(empty.argValues().get("ID"), "", "null 参数值归一为空串");
    empty.updateExtra(null);
    assertEquals(empty.extra().get(), "");
  }

  // V4：必填校验 / 高危确认 / 未初始化引导 / 执行前提
  @Test
  public void validationAndConfirm() throws Exception {
    CommandsViewModel vm = vm(nodeOk);
    vm.enter(projA, projA.resolve("agent-team-board"));
    vm.selectCommand("show");
    CommandsViewModel.Controls missing = vm.commandControls(vm.current());
    assertEquals(missing.missing(), List.of("ID"));
    assertTrue(missing.disabled());
    assertFalse(missing.needInit(), "已初始化项目 needsBoard 不再拦截");
    vm.requestRun();
    assertTrue(vm.feedback().get().contains("必填项缺失"));
    vm.updateArgument("ID", "REQ-1");
    assertFalse(vm.commandControls(vm.current()).disabled());
    // 高危：确认挂起 → 取消保留参数
    vm.selectCommand("del");
    vm.updateArgument("ID", "REQ-2");
    vm.requestRun();
    assertTrue(vm.confirmPending().get());
    assertTrue(vm.confirmPreview().get().contains("atb del REQ-2"));
    assertTrue(vm.confirmPreview().get().contains("--dir"));
    vm.cancelConfirm();
    assertFalse(vm.confirmPending().get());
    assertTrue(vm.feedback().get().contains("已取消"));
    assertEquals(vm.argValues().get("ID"), "REQ-2", "取消后参数保留");
    vm.cancelConfirm();
    assertTrue(vm.feedback().get().contains("已取消"), "未挂起时取消无副作用但仍反馈");
    // 确认后执行
    vm.requestRun();
    vm.confirmRun();
    assertFalse(vm.confirmPending().get());
    assertEquals(vm.history().size(), 1);
    assertTrue(vm.history().get(0).ok());
    vm.confirmRun(); // 未挂起：无执行
    assertEquals(vm.history().size(), 1);
    // 挂起确认但选择已失效（构造态）：确认不执行
    vm.confirmPending().set(true);
    vm.selected().set("");
    vm.confirmRun();
    assertFalse(vm.confirmPending().get());
    assertEquals(vm.history().size(), 1, "无有效命令不执行");
    // 未初始化项目：needsBoard 引导
    vm.enter(projPlain, null);
    vm.selectCommand("show");
    assertTrue(vm.commandControls(vm.current()).needInit());
    assertTrue(vm.commandControls(vm.current()).disabled());
    vm.selectCommand("quick");
    assertFalse(vm.commandControls(vm.current()).needInit(), "needsBoard=false 不受引导限制");
    // 无项目 / 无 CLI 的执行前提反馈
    CommandsViewModel noProject = vm(nodeOk);
    noProject.enter(null, null);
    noProject.selectCommand("quick");
    noProject.requestRun();
    assertTrue(noProject.feedback().get().contains("未选择项目"));
    Path noScriptProject = Files.createDirectories(tmp.resolve("no-script2"));
    System.setProperty("user.dir", Files.createDirectories(tmp.resolve("empty-ud2")).toString());
    CommandsViewModel noCli = vm(nodeOk);
    noCli.enter(noScriptProject, null);
    assertFalse(noCli.cliAvailable());
    noCli.selectCommand("quick");
    noCli.requestRun();
    assertTrue(noCli.feedback().get().contains("未找到 atb.mjs"), "CLI 缺失如实提示不可下发");
  }

  // V5：执行收敛（成功 / 失败 / 拉起失败 / 占用冲突 / 迟到结果 / 历史上限）
  @Test
  public void runOutcomes() throws Exception {
    CommandsViewModel vm = vm(nodeOk);
    vm.enter(projA, projA.resolve("agent-team-board"));
    runQuick(vm);
    assertFalse(vm.running().get());
    assertEquals(vm.history().size(), 1);
    assertTrue(vm.result().get().ok());
    assertEquals(vm.result().get().cmd(), "atb quick --dir " + projA.toAbsolutePath().normalize());
    assertEquals(vm.recentModel().size(), 1, "成功计入最近执行");
    assertTrue(Files.exists(projA.resolve("agent-team-board/runtime/desktop/cmd-recents.json")),
        "最近执行按项目持久化");
    assertTrue(vm.feedback().get().contains("执行成功"));
    // 失败：非 0 退出不计最近执行（干净项目 B 上验证）
    CommandsViewModel failing = vm(nodeFail);
    failing.enter(projB, projB.resolve("agent-team-board"));
    failing.selectCommand("quick");
    failing.requestRun();
    assertEquals(failing.history().size(), 1);
    assertFalse(failing.history().get(0).ok());
    assertEquals(failing.history().get(0).exitCode(), Integer.valueOf(3));
    assertTrue(failing.feedback().get().contains("退出码 3"));
    assertTrue(failing.recentModel().isEmpty(), "失败执行不计入最近执行");
    // 拉起失败
    CommandsViewModel broken = vm(tmp.resolve("no-such-node"));
    broken.enter(projA, projA.resolve("agent-team-board"));
    runQuick(broken);
    assertTrue(broken.feedback().get().contains("执行失败：拉起失败"));
    // 占用冲突：同一 CliRunner 实例同项目互斥（阻塞脚本占用中，vm 下发得到 conflict 反馈、不进历史）
    CliRunner blocker = new CliRunner(nodeBlock.toString());
    Thread occupy = new Thread(() -> blocker.execute(projA.toAbsolutePath().normalize(),
        registry.findCommand("quick"), List.of(), projA.resolve("scripts/atb.mjs")));
    occupy.start();
    long deadline = System.currentTimeMillis() + 5000;
    while (!Files.exists(blockerMarker) && System.currentTimeMillis() < deadline) {
      Thread.sleep(30);
    }
    assertTrue(Files.exists(blockerMarker), "占用进程已派生");
    CommandsViewModel conflicted = new CommandsViewModel(registry, blocker, Runnable::run, Runnable::run, clock);
    conflicted.enter(projA, projA.resolve("agent-team-board"));
    conflicted.selectCommand("quick");
    conflicted.requestRun();
    assertTrue(conflicted.feedback().get().contains("已有命令在执行中"));
    assertTrue(conflicted.history().isEmpty(), "冲突未派生进程、不进历史");
    occupy.join(10_000);
    // 迟到结果：项目切换后完成 → 只入历史，不写新项目最近执行
    List<Runnable> deferred = new ArrayList<>();
    CommandsViewModel late = deferredApplyVm(nodeOk, deferred);
    late.enter(projA, projA.resolve("agent-team-board"));
    late.selectCommand("quick");
    late.requestRun();
    assertTrue(late.running().get());
    late.enter(projB, projB.resolve("agent-team-board"));
    drain(deferred);
    assertFalse(late.running().get());
    assertEquals(late.history().size(), 1, "迟到结果仍入会话内历史");
    assertEquals(late.result().get(), late.history().get(0), "迟到结果仅回显输出");
    assertFalse(late.recentModel().stream().anyMatch(r -> r.name().equals("quick")),
        "迟到结果不写入新项目最近执行");
    assertFalse(Files.exists(projB.resolve("agent-team-board/runtime/desktop/cmd-recents.json")),
        "新项目持久化文件未被创建");
    // 历史上限 20
    CommandsViewModel loop = vm(nodeOk);
    loop.enter(projA, projA.resolve("agent-team-board"));
    for (int i = 0; i < 25; i++) {
      loop.selectCommand("quick");
      loop.requestRun();
    }
    assertEquals(loop.history().size(), CommandsViewModel.HISTORY_LIMIT);
    assertEquals(loop.recentModel().size(), 1, "25 次成功去重后仍 1 条");
  }

  // V6：running 期间重试忽略；失败后就地重试；未选择忽略
  @Test
  public void retrySemantics() throws Exception {
    List<Runnable> held = new ArrayList<>();
    CommandsViewModel vm = heldVm(nodeOk, held);
    vm.enter(projA, projA.resolve("agent-team-board"));
    vm.selectCommand("quick");
    vm.requestRun();
    assertTrue(vm.running().get());
    int before = held.size();
    vm.retryRun();
    assertEquals(held.size(), before, "running 期间重试忽略");
    vm.requestRun(); // running 期间再次请求执行同样被 doRun 互斥忽略
    assertEquals(held.size(), before, "running 期间重复下发忽略");
    drain(held);
    assertFalse(vm.running().get());
    assertEquals(vm.history().size(), 1);
    vm.retryRun();
    drain(held);
    assertEquals(vm.history().size(), 2, "完成后就地重试（同命令同参数）");
    vm.selected().set("");
    vm.retryRun();
    assertEquals(vm.history().size(), 2, "未选择命令重试无副作用");
    // 空注册表：可见查找零命中（选择 / 回填 / 当前 / 请求全部无副作用）
    CommandsViewModel emptyReg = new CommandsViewModel(new CliRegistry(tmp.resolve("no-reg.json")),
        new CliRunner(nodeOk.toString()), Runnable::run, Runnable::run, clock);
    emptyReg.enter(projA, projA.resolve("agent-team-board"));
    emptyReg.selectCommand("show");
    assertEquals(emptyReg.selected().get(), "");
    assertFalse(emptyReg.selectRecent("show"));
    assertTrue(emptyReg.recentModel().isEmpty());
    assertNull(emptyReg.current());
    emptyReg.requestRun();
    assertTrue(emptyReg.history().isEmpty());
  }

  // V7：历史回看与越界
  @Test
  public void historyView() throws Exception {
    CommandsViewModel vm = vm(nodeOk);
    vm.enter(projA, projA.resolve("agent-team-board"));
    runQuick(vm);
    runQuick(vm);
    assertEquals(vm.history().size(), 2);
    vm.selectHistory(1);
    assertNotNull(vm.result().get());
    assertEquals(vm.result().get(), vm.history().get(1), "回看历史条目");
    vm.selectHistory(-1);
    assertNull(vm.result().get(), "越界清空");
    runQuick(vm);
    vm.selectHistory(vm.history().size());
    assertNull(vm.result().get(), "越界清空（上界）");
    vm.selectHistory(0);
    assertEquals(vm.result().get(), vm.history().get(0));
  }
}
