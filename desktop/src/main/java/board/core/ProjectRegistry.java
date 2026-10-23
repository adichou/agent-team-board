package board.core;

import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 项目注册表（~/.agent-team-board/projects.json，对齐 server.mjs 注册/移出/removed 闸门/默认播种）。 */
public class ProjectRegistry {

  /** 注册表数据（removed：显式移出的真实路径闸门）。 */
  public record RegistryData(List<String> projects, List<String> removed) {}

  /** 目录存在性分类（exists / missing / error）。 */
  public record RootCheck(String state, String reason) {}

  private final Path registryFile;

  public ProjectRegistry(Path registryFile) {
    this.registryFile = registryFile;
  }

  public static Path defaultRegistryFile() {
    return Path.of(System.getProperty("user.home"), ".agent-team-board", "projects.json");
  }

  /** 读取（缺失/损坏 → 空表）。 */
  public RegistryData load() {
    JsonNode node = JsonUtil.readTree(registryFile);
    List<String> projects = new ArrayList<>();
    List<String> removed = new ArrayList<>();
    if (node != null && node.path("projects").isArray()) {
      node.path("projects").forEach(p -> projects.add(p.asText()));
    }
    if (node != null && node.path("removed").isArray()) {
      node.path("removed").forEach(p -> removed.add(p.asText()));
    }
    return new RegistryData(projects, removed);
  }

  private void save(RegistryData data) {
    try {
      Files.createDirectories(registryFile.getParent());
    } catch (IOException e) {
      throw new java.io.UncheckedIOException(e);
    }
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("version", 1);
    body.put("projects", data.projects());
    if (!data.removed().isEmpty()) {
      body.put("removed", data.removed());
    }
    JsonUtil.writeAtomic(registryFile, body);
  }

  /** 注册（explicit=true 显式导入：清除 removed 标记）。 */
  public synchronized void register(Path root, boolean explicit) {
    RegistryData data = load();
    String path = canonical(root);
    boolean changed = false;
    if (!data.projects().contains(path)) {
      data.projects().add(path);
      changed = true;
    }
    if (explicit && data.removed().contains(path)) {
      data.removed().remove(path);
      changed = true;
    }
    if (changed) {
      save(data);
    }
  }

  /** 移出（projects → removed；未注册抛错）。 */
  public synchronized void unregister(Path root) {
    RegistryData data = load();
    String path = canonical(root);
    if (!data.projects().contains(path)) {
      throw new AtbException("该项目不在列表中：" + path);
    }
    data.projects().remove(path);
    if (!data.removed().contains(path)) {
      data.removed().add(path);
    }
    save(data);
  }

  /** 默认项目：首个注册项；空表播种启动目录（被 removed 的不再回播 → null）。 */
  public synchronized Path defaultProjectRoot(Path cwd) {
    RegistryData data = load();
    if (!data.projects().isEmpty()) {
      return Path.of(data.projects().get(0));
    }
    Path seeded = Path.of(canonical(cwd));
    if (data.removed().contains(seeded.toString())) {
      return null;
    }
    register(seeded, false);
    return seeded;
  }

  private static String canonical(Path root) {
    try {
      return root.toRealPath().toString();
    } catch (IOException e) {
      return root.toAbsolutePath().normalize().toString();
    }
  }

  /** 目录存在性分类。 */
  public static RootCheck classify(Path root) {
    if (Files.isDirectory(root)) {
      return new RootCheck("exists", null);
    }
    if (Files.isRegularFile(root)) {
      return new RootCheck("missing", "路径不是目录（可能是普通文件），项目根目录不存在");
    }
    return new RootCheck("missing", null);
  }
}
