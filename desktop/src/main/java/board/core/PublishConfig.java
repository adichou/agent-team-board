package board.core;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

/**
 * 构建发布配置（build-publish-store.mjs / build-publish-api.mjs config 端点同构）：
 * 官网仓库根目录（全局共享、根变更递增修订）、按项目产品 id 映射（默认项目目录名）、
 * 按项目上架目标（REQ-20260929-004：仅 app-store / none，默认不涉及，none 不落映射）、
 * ASC 凭据存在性（仅检测 ~/.appstoreconnect/config.json，不读内容）。
 * 官网校验：绝对路径 + 目录可访问 + git 仓库根（rev-parse --show-toplevel 一致）+ main 分支。
 */
public final class PublishConfig {

  /** 设置页展示模型（GET /api/build-publish/config 口径）。 */
  public record Presentation(String rootDirectory, String productId, String releaseTarget,
                             boolean ascConfigured) {}

  private static final List<String> RELEASE_TARGETS = List.of("app-store", "none");

  private final Path configFile;
  private final Path homeDir;
  private final String gitBinary;

  public PublishConfig(Path configFile, Path homeDir, String gitBinary) {
    this.configFile = configFile;
    this.homeDir = homeDir;
    this.gitBinary = gitBinary;
  }

  /** 读取配置树：缺失 → 默认骨架；损坏 → AtbException（官网配置读取失败）。 */
  public JsonNode read() {
    String text = JsonUtil.readString(configFile);
    if (text == null) {
      return JsonUtil.MAPPER.createObjectNode();
    }
    try {
      JsonNode node = JsonUtil.MAPPER.readTree(text);
      if (!node.isObject()) {
        throw new IOException("根不是对象");
      }
      return node;
    } catch (IOException e) {
      throw new AtbException("官网配置读取失败：" + e.getMessage());
    }
  }

  /** 设置页展示：根目录 / 当前项目产品 id / 当前项目上架目标 / ASC 凭据存在性。 */
  public Presentation presentation(String projectName) {
    JsonNode config = read();
    return new Presentation(config.path("homepageRepoRoot").asText(""),
        resolveProductId(config, projectName), releaseTargetOf(config, projectName), ascConfigured());
  }

  /** 官网产品 id：映射缺省回项目目录名。 */
  public static String resolveProductId(JsonNode config, String projectName) {
    String id = config.path("productIds").path(projectName).asText("");
    return id.isEmpty() ? projectName : id;
  }

  /** 上架目标：仅 app-store / none，缺失/其余形态回默认 none。 */
  public static String releaseTargetOf(JsonNode config, String projectName) {
    String target = config.path("releaseTargets").path(projectName).asText("none");
    return RELEASE_TARGETS.contains(target) ? target : "none";
  }

  /** ASC 凭据仅存在性检测（内容不进入界面与日志）。 */
  public boolean ascConfigured() {
    return Files.exists(homeDir.resolve(".appstoreconnect/config.json"));
  }

  /** 保存官网仓库根目录：校验通过写 realpath；根变更 revision+1（旧预检失效依据）。 */
  public void saveHomepageRoot(String value) {
    Path root = validateRepo(value);
    JsonNode old = read();
    ObjectNode config = (ObjectNode) old;
    String previous = config.path("homepageRepoRoot").asText("");
    config.put("homepageRepoRoot", root.toString());
    config.put("revision", config.path("revision").asLong(0) + (previous.equals(root.toString()) ? 0 : 1));
    persist(config);
  }

  /** 保存当前项目产品 id：空/等于项目名 → 清映射回默认；非法字符整体拒绝。 */
  public void saveProductId(String projectName, String productId) {
    if (projectName == null || projectName.isBlank()) {
      throw new AtbException("缺少项目上下文，无法设置官网产品 id 映射");
    }
    String id = productId == null ? "" : productId.trim();
    JsonNode old = read();
    ObjectNode config = (ObjectNode) old;
    ObjectNode map = mapping(config, "productIds");
    if (id.isEmpty() || id.equals(projectName)) {
      map.remove(projectName);
    } else {
      if (!id.matches("^[A-Za-z0-9][A-Za-z0-9._-]*$")) {
        throw new AtbException("官网产品 id 非法：仅允许字母、数字与 . _ -，且以字母或数字开头");
      }
      map.put(projectName, id);
    }
    writeMapping(config, "productIds", map);
    persist(config);
  }

  /** 保存上架目标（按项目目录名映射）：非法值整体拒绝；none 清映射回默认。 */
  public void saveReleaseTarget(String projectName, String target) {
    if (!RELEASE_TARGETS.contains(target)) {
      throw new AtbException("上架目标位置非法：" + target
          + "（只能是 app-store（App Store） / none（不涉及））");
    }
    String name = projectName == null ? "" : projectName.trim();
    if (name.isEmpty()) {
      throw new AtbException("缺少项目上下文，无法保存上架目标位置");
    }
    JsonNode old = read();
    ObjectNode config = (ObjectNode) old;
    ObjectNode map = mapping(config, "releaseTargets");
    if ("none".equals(target)) {
      map.remove(name);
    } else {
      map.put(name, target);
    }
    writeMapping(config, "releaseTargets", map);
    persist(config);
  }

  private static ObjectNode mapping(ObjectNode config, String field) {
    return config.has(field) && config.get(field).isObject()
        ? (ObjectNode) config.get(field) : JsonUtil.MAPPER.createObjectNode();
  }

  private static void writeMapping(ObjectNode config, String field, ObjectNode map) {
    if (map.isEmpty()) {
      config.remove(field);
    } else {
      config.set(field, map);
    }
  }

  private void persist(ObjectNode config) {
    JsonUtil.writeAtomic(configFile, config);
  }

  /** 官网仓库校验（validateRepo 同口径）：绝对路径 / 目录可访问 / git 仓库根 + main 分支。 */
  private Path validateRepo(String value) {
    String raw = value == null ? "" : value.trim();
    if (raw.isEmpty() || !Path.of(raw).isAbsolute()) {
      throw new AtbException("官网仓库必须填写完整绝对路径");
    }
    Path root = Path.of(raw);
    // 位运算合并可访问性四查（纯谓词无副作用）：不可达文件系统态（存在但不可读写等）无短路分支
    boolean accessible = Files.isDirectory(root) & Files.isReadable(root)
        & Files.isWritable(root) & Files.isExecutable(root);
    if (!accessible) {
      throw new AtbException("官网目录不可访问：" + raw);
    }
    try {
      String top = git(root, "rev-parse", "--show-toplevel");
      if (!realPath(root).equals(realPath(Path.of(top.trim())))) {
        throw new AtbException("必须为仓库根目录");
      }
      git(root, "rev-parse", "--verify", "refs/heads/main");
    } catch (AtbException e) {
      throw new AtbException("官网必须是具有 main 分支的 Git 仓库根目录：" + e.getMessage());
    }
    return realPath(root);
  }

  private static Path realPath(Path p) {
    try {
      return p.toRealPath();
    } catch (IOException e) {
      return p.toAbsolutePath().normalize();
    }
  }

  private String git(Path cwd, String... args) {
    List<String> command = new java.util.ArrayList<>();
    command.add(gitBinary);
    command.addAll(List.of(args));
    Process p;
    try {
      p = new ProcessBuilder(command).directory(cwd.toFile()).start();
    } catch (IOException e) {
      throw new AtbException(e.getMessage());
    }
    try {
      if (!p.waitFor(GitTrail.GIT_TIMEOUT_SECONDS, java.util.concurrent.TimeUnit.SECONDS)) {
        p.destroyForcibly();
        throw new AtbException("git 命令超时：" + String.join(" ", args));
      }
      String out = new String(p.getInputStream().readAllBytes());
      String err = new String(p.getErrorStream().readAllBytes());
      if (p.exitValue() != 0) {
        throw new AtbException((err.isBlank() ? out : err).trim());
      }
      return out;
    } catch (IOException e) {
      throw new AtbException(e.getMessage());
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new AtbException("git 执行被中断");
    }
  }
}
