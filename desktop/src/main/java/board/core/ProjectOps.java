package board.core;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 项目管理操作（REQ-20260910-005 / 010，对齐 server.mjs 项目管理端点与 core.mjs initData）：
 * 路径预检（两步走第一步）、初始化（目录树 + git dev 工作流降级口径 + .gitignore 唯一忽略规则）、
 * 导入（requireInitialized + 显式登记清 removed 闸门）、目录存在性检测、批量移出逐项重核实。
 */
public final class ProjectOps {

  /** 路径预检结果（root 规范化；dataDir null = 未初始化；wouldWrite = 实际将写入位置）。 */
  public record Preview(String root, String name, String dataDir, String wouldWrite, boolean initialized) {}

  /** 初始化结果（gitError 非空 = git 环境性失败已降级放行，数据目录照常创建）。 */
  public record InitOutcome(String root, String dataDir, String gitError) {}

  /** 检测行（state: exists / missing / error）。 */
  public record ScanRow(String path, String state, String reason) {}

  /** 检测汇总。 */
  public record ScanReport(List<ScanRow> rows, int total, int missing, int error) {}

  /** 批量移出结果（skipped：路径 → 跳过原因）。 */
  public record MissingRemoval(List<String> removed, Map<String, String> skipped) {}

  /** Git 工作流只读状态（设置页 GW 区）：非仓库时 branch/devExists/mainBranch 为空/false/null。 */
  public record BranchState(boolean isRepo, String branch, boolean devExists, String mainBranch) {}

  /** 切换 dev 结果（devCreated=本次创建；switched=本次发生切换；after=切换后只读状态）。 */
  public record SwitchOutcome(boolean devCreated, boolean switched, BranchState after) {}

  static final String RUNTIME_README = """
      # Agent Team Board 运行数据（runtime/）

      本目录是「智能体团队看板」的**运行应用数据**：条目实时状态（status/）、编号计数器
      （config.json）、锁与各模块执行账本。由 atb 工具维护，**请勿手改**（Agent 写入也会被钩子拦截），
      整目录已在项目根 .gitignore 忽略，**不提交进 git**。

      用户数据（需求 / Bug 条目文档）在同级 `../data/`，整目录随项目代码提交进 git。

      单设备约束：本目录不跨设备同步，条目状态与单号计数器以本地文件为准，多设备使用不在支持范围。
      本文件由模板生成，可随时重建。
      """;

  private final String gitBinary;

  public ProjectOps(String gitBinary) {
    this.gitBinary = gitBinary;
  }

  /** 宽松「疑似绝对路径」提交前门（BUG-20260914-001）：POSIX / 盘符 UNC 三形态，不比服务端严。 */
  public static boolean isLikelyAbsolutePath(String raw) {
    return raw != null && raw.matches("^(?:/|[a-zA-Z]:[\\\\/]|\\\\\\\\).*");
  }

  /** 路径预检（不落盘）：解析实际将写入的目标位置；非绝对路径拒绝。 */
  public Preview preview(String rawPath) {
    Path raw = requireAbsolute(rawPath);
    Path root = canonical(raw);
    Path dataDir = BoardPaths.boardRootFrom(root);
    Path gitRoot = BoardPaths.gitRootFrom(root);
    Path base = gitRoot == null ? root : gitRoot;
    return new Preview(root.toString(), root.getFileName() == null ? root.toString() : root.getFileName().toString(),
        dataDir == null ? null : dataDir.toString(), base.resolve(BoardPaths.BOARD_REL_DIR).toString(),
        dataDir != null);
  }

  /** 初始化：initData 同构（目录树 / config.json / runtime README / .gitignore 唯一忽略规则 / 显式登记）。 */
  public InitOutcome init(String rawPath, ProjectRegistry registry) {
    Path raw = requireAbsolute(rawPath);
    Path existing = BoardPaths.boardRootFrom(raw);
    if (existing != null) {
      throw new AtbException("已初始化：" + existing);
    }
    Path abs = raw.toAbsolutePath().normalize();
    String gitError = null;
    try {
      ensureDevWorkflow(abs);
    } catch (RuntimeException e) {
      gitError = e.getMessage(); // BUG-20261014-002：git 环境性失败降级放行，数据目录照常创建
    }
    Path gitRoot = BoardPaths.gitRootFrom(abs);
    Path root = canonical(gitRoot == null ? abs : gitRoot); // 注册表 canonical 同口径
    Path board = root.resolve(BoardPaths.BOARD_REL_DIR);
    try {
      Files.createDirectories(board.resolve("data/requirements"));
      Files.createDirectories(board.resolve("data/bugs"));
      Files.createDirectories(board.resolve("runtime/status"));
      Files.createDirectories(board.resolve("runtime/.locks"));
      JsonUtil.writeAtomic(board.resolve("runtime/config.json"), Map.of(
          "version", 1,
          "date", Ids.localDateStamp(LocalDate.now()),
          "counters", Map.of("requirement", 0, "bug", 0)));
      Files.writeString(board.resolve("runtime/README.md"), RUNTIME_README);
      BoardPaths.ensureRuntimeIgnore(root);
    } catch (IOException e) {
      throw new AtbException("初始化失败：" + e.getMessage());
    }
    registry.register(root, true);
    return new InitOutcome(root.toString(), board.toString(), gitError);
  }

  /** 导入：要求已初始化（requireInitialized 语义）；显式登记并清除 removed 闸门。 */
  public void importProject(String rawPath, ProjectRegistry registry) {
    Path raw = requireAbsolute(rawPath);
    Path dataDir = BoardPaths.boardRootFrom(canonical(raw));
    if (dataDir == null) {
      throw new AtbException("目录未初始化看板数据（未找到 " + BoardPaths.BOARD_REL_DIR
          + "）：请改用「初始化项目」，或先在该项目内运行 atb init");
    }
    registry.register(dataDir.getParent(), true);
  }

  /** 目录存在性检测（只读）：逐项分类 + 汇总。 */
  public ScanReport scan(ProjectRegistry registry) {
    List<ScanRow> rows = new ArrayList<>();
    for (String path : registry.load().projects()) {
      rows.add(classify(Path.of(path)));
    }
    int missing = 0;
    for (ScanRow row : rows) {
      if ("missing".equals(row.state())) {
        missing++;
      }
    }
    return new ScanReport(rows, rows.size(), missing, 0);
  }

  /** 批量移出失效目录：确认时逐项重核实——已恢复存在 / 已不在列表 一律跳过并说明，仅移出仍缺失项。 */
  public MissingRemoval removeMissing(List<String> paths, ProjectRegistry registry) {
    if (paths == null || paths.isEmpty()) {
      throw new AtbException("paths 必须是待移出项目根路径的非空数组");
    }
    List<String> registered = registry.load().projects();
    List<String> removed = new ArrayList<>();
    Map<String, String> skipped = new LinkedHashMap<>();
    for (String path : paths) {
      if (!registered.contains(path)) {
        skipped.put(path, "已不在列表（其他窗口已移出）");
        continue;
      }
      ScanRow row = classify(Path.of(path));
      if ("exists".equals(row.state())) {
        skipped.put(path, "目录已恢复存在，跳过移出");
      } else {
        registry.unregister(Path.of(path));
        removed.add(path);
      }
    }
    return new MissingRemoval(removed, skipped);
  }

  /** 目录分类（exists / missing：不是目录的路径按缺失处理并附原因）。 */
  static ScanRow classify(Path path) {
    if (Files.isDirectory(path)) {
      return new ScanRow(path.toAbsolutePath().normalize().toString(), "exists", null);
    }
    if (Files.isRegularFile(path)) {
      return new ScanRow(path.toAbsolutePath().normalize().toString(), "missing",
          "路径不是目录（可能是普通文件），项目根目录不存在");
    }
    return new ScanRow(path.toAbsolutePath().normalize().toString(), "missing", null);
  }

  private static Path requireAbsolute(String rawPath) {
    if (rawPath == null || rawPath.isBlank()) {
      throw new AtbException("路径不能为空：请输入项目根目录的绝对路径");
    }
    Path raw = Path.of(rawPath.trim());
    if (!raw.isAbsolute()) {
      throw new AtbException("路径必须是项目根的绝对路径：" + rawPath);
    }
    return raw;
  }

  private static Path canonical(Path raw) {
    try {
      return raw.toRealPath();
    } catch (IOException e) {
      return raw.toAbsolutePath().normalize();
    }
  }

  // ---------- Git 工作流状态（设置页 GW 区；git-flow.mjs 设置页可见口径） ----------

  /**
   * 只读工作流状态：非 git 仓库 → isRepo=false（branch/devExists/mainBranch 为空/false/null）；
   * 当前在 dev 或 refs/heads/dev 存在即「dev 就绪」；主分支 main 优先、master 回退、皆无 null。
   */
  public BranchState branchState(Path root) {
    if (gitStatus(root, "rev-parse", "--is-inside-work-tree") != 0) {
      return new BranchState(false, null, false, null);
    }
    String branch = branchOf(root);
    boolean devExists = "dev".equals(branch)
        || gitStatus(root, "rev-parse", "--verify", "--quiet", "refs/heads/dev") == 0;
    String mainBranch = null;
    if (gitStatus(root, "rev-parse", "--verify", "--quiet", "refs/heads/main") == 0) {
      mainBranch = "main";
    } else if (gitStatus(root, "rev-parse", "--verify", "--quiet", "refs/heads/master") == 0) {
      mainBranch = "master";
    }
    return new BranchState(true, branch, devExists, mainBranch);
  }

  /**
   * 人工切换 dev（设置页按钮）：非 git 项目拒绝（不出现必然失败的入口由 UI 承接，VM 如实报错）；
   * dev 不存在 → 创建并切换；dev 存在且当前不在 dev → 切换；已在 dev → 无操作；
   * 切换后 main 出生保障（master 命中不补建）。工作区修改不受影响。
   */
  public SwitchOutcome switchDev(Path root) {
    if (gitStatus(root, "rev-parse", "--is-inside-work-tree") != 0) {
      throw new AtbException("当前项目不是 Git 仓库，无法切换 dev 分支");
    }
    String before = branchOf(root);
    boolean devExists = gitStatus(root, "rev-parse", "--verify", "--quiet", "refs/heads/dev") == 0;
    boolean created = false;
    boolean switched = false;
    if (!devExists) {
      git(root, "switch", "-q", "-c", "dev");
      created = true;
      switched = true;
    } else if (!"dev".equals(before)) {
      git(root, "switch", "-q", "dev");
      switched = true;
    }
    ensureMainBranch(root);
    return new SwitchOutcome(created, switched, branchState(root));
  }

  // ---------- git dev 工作流（git-flow.mjs ensureDevWorkflow 同构；失败降级由调用方承接） ----------

  private void ensureDevWorkflow(Path root) {
    if (!Files.exists(root.resolve(".git"))) {
      git(root, "init", "-q", "-b", "main");
    }
    String before = branchOf(root);
    boolean devExists = gitStatus(root, "rev-parse", "--verify", "--quiet", "refs/heads/dev") == 0;
    if (!devExists) {
      git(root, "switch", "-q", "-c", "dev"); // 空仓库等价于把未出生分支改名为 dev
    } else if (!"dev".equals(before)) {
      git(root, "switch", "-q", "dev");
    }
    String after = branchOf(root);
    if (!"dev".equals(after)) {
      throw new AtbException("初始化后当前分支应为 dev（实际 " + (after.isEmpty() ? "未知" : after) + "）");
    }
    ensureMainBranch(root);
  }

  /** main 出生保障（幂等补建；master 回退命中不补建）。 */
  private void ensureMainBranch(Path root) {
    if (gitStatus(root, "rev-parse", "--verify", "--quiet", "refs/heads/main") == 0) {
      return;
    }
    if (gitStatus(root, "rev-parse", "--verify", "--quiet", "refs/heads/master") == 0) {
      return; // master 即主分支（REQ-20260916-005 回退口径）
    }
    String roots = gitRaw(root, "rev-list", "--max-parents=0", "HEAD");
    if (roots.isBlank()) {
      return; // 空仓库（HEAD 未出生）：跳过不报错
    }
    git(root, "branch", "main", roots.split("\n")[0].trim());
  }

  private String branchOf(Path root) {
    return gitRaw(root, "symbolic-ref", "--short", "HEAD").trim();
  }

  private String gitRaw(Path cwd, String... args) {
    return runGit(cwd, args, true);
  }

  private void git(Path cwd, String... args) {
    runGit(cwd, args, false);
  }

  private int gitStatus(Path cwd, String... args) {
    Process p;
    try {
      p = start(cwd, args);
    } catch (IOException e) {
      throw new AtbException("git 执行失败：" + e.getMessage());
    }
    try {
      if (!p.waitFor(GitTrail.GIT_TIMEOUT_SECONDS, java.util.concurrent.TimeUnit.SECONDS)) {
        p.destroyForcibly();
        throw new AtbException("git 命令超时：" + String.join(" ", args));
      }
      return p.exitValue();
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new AtbException("git 执行被中断");
    }
  }

  private String runGit(Path cwd, String[] args, boolean lenient) {
    Process p;
    try {
      p = start(cwd, args);
    } catch (IOException e) {
      throw new AtbException("git 执行失败：" + e.getMessage());
    }
    try {
      // 先等待收敛再读流：睡眠中的脚本不会被流读取阻塞（输出量为 git 常规量级）
      if (!p.waitFor(GitTrail.GIT_TIMEOUT_SECONDS, java.util.concurrent.TimeUnit.SECONDS)) {
        p.destroyForcibly();
        throw new AtbException("git 命令超时：" + String.join(" ", args));
      }
      byte[] stdout = p.getInputStream().readAllBytes();
      byte[] stderr = p.getErrorStream().readAllBytes();
      if (p.exitValue() != 0) {
        if (lenient) {
          return "";
        }
        throw new AtbException("git 命令失败（" + p.exitValue() + "）：" + new String(stderr).trim());
      }
      return new String(stdout);
    } catch (IOException e) {
      throw new AtbException("git 执行失败：" + e.getMessage());
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new AtbException("git 执行被中断");
    }
  }

  private Process start(Path cwd, String[] args) throws IOException {
    List<String> command = new ArrayList<>();
    command.add(gitBinary);
    command.addAll(List.of(args));
    ProcessBuilder pb = new ProcessBuilder(command);
    pb.directory(cwd.toFile());
    pb.redirectErrorStream(false);
    return pb.start();
  }
}
