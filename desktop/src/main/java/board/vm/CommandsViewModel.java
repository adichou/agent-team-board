package board.vm;

import board.core.AtbLocator;
import board.core.CliRegistry;
import board.core.CliRunner;
import board.core.CommandRecents;
import java.nio.file.Path;
import java.time.Clock;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.Executor;
import javafx.beans.property.BooleanProperty;
import javafx.beans.property.ObjectProperty;
import javafx.beans.property.ReadOnlyBooleanProperty;
import javafx.beans.property.ReadOnlyStringProperty;
import javafx.beans.property.SimpleBooleanProperty;
import javafx.beans.property.SimpleObjectProperty;
import javafx.beans.property.SimpleStringProperty;
import javafx.beans.property.StringProperty;
import javafx.collections.FXCollections;
import javafx.collections.ObservableList;

/**
 * 命令模块视图模型（对齐浏览器 commands 模块行为：REQ-20260920-004 建立、
 * BUG-20260921-009 / 010 / REQ-20260922-001 修正后的当前口径）。
 * 左右页签（最近执行默认）、搜索过滤、参数装配与预览、白名单下发（per 项目互斥）、
 * 高危二次确认、执行历史 20 条、按命令去重最近 10 条（成功计入、按项目持久化到
 * runtime/desktop/）、隐藏命令残留记录忽略不删除、迟到结果代际守卫。
 * 业务规则全部下沉 board.core；视图层只做布线与绑定。
 */
public final class CommandsViewModel {

  /** 执行历史（会话内最近 20 次，超限淘汰最旧）。 */
  public static final int HISTORY_LIMIT = 20;

  /** 一条执行历史（cmd 为展示 argv；spawnError 非空表示拉起/中断/占用失败）。 */
  public record HistoryEntry(String cmd, String at, boolean ok, Integer exitCode, String stdout, String stderr,
      String spawnError, Long durationMs) {}

  /** 执行前控制态（missing / needInit / disabled 同一口径供表单与执行按钮消费）。 */
  public record Controls(List<String> missing, boolean needInit, boolean disabled) {}

  private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm:ss");

  private final CliRegistry registry;
  private final CliRunner runner;
  private final Executor worker;
  private final Executor apply;
  private final Clock clock;

  private final StringProperty tab = new SimpleStringProperty("recent");
  private final StringProperty query = new SimpleStringProperty("");
  private final StringProperty selected = new SimpleStringProperty("");
  private final StringProperty extra = new SimpleStringProperty("");
  private final BooleanProperty running = new SimpleBooleanProperty(false);
  private final StringProperty feedback = new SimpleStringProperty("");
  private final StringProperty feedbackKind = new SimpleStringProperty("");
  private final ObjectProperty<HistoryEntry> result = new SimpleObjectProperty<>();
  private final ObservableList<HistoryEntry> history = FXCollections.observableArrayList();
  private final ObservableList<CommandRecents.Recent> recents = FXCollections.observableArrayList();
  private final BooleanProperty confirmPending = new SimpleBooleanProperty(false);
  private final StringProperty confirmPreview = new SimpleStringProperty("");
  private final StringProperty projectDir = new SimpleStringProperty("");

  private final Map<String, String> argValues = new LinkedHashMap<>();
  private Path projectRoot;
  private CommandRecents store = new CommandRecents(null);
  private String recentsProject = "\u0000";
  private Path atbCli;
  private boolean initialized;
  private long generation = 0;

  public CommandsViewModel(CliRegistry registry, CliRunner runner, Executor worker, Executor apply, Clock clock) {
    this.registry = registry;
    this.runner = runner;
    this.worker = worker;
    this.apply = apply;
    this.clock = clock;
  }

  // ---------- 属性 ----------

  public StringProperty tab() {
    return tab;
  }

  public StringProperty query() {
    return query;
  }

  public StringProperty selected() {
    return selected;
  }

  public StringProperty extra() {
    return extra;
  }

  public ReadOnlyBooleanProperty running() {
    return running;
  }

  public ReadOnlyStringProperty feedback() {
    return feedback;
  }

  public ReadOnlyStringProperty feedbackKind() {
    return feedbackKind;
  }

  public ObjectProperty<HistoryEntry> result() {
    return result;
  }

  public ObservableList<HistoryEntry> history() {
    return history;
  }

  public ObservableList<CommandRecents.Recent> recents() {
    return recents;
  }

  public BooleanProperty confirmPending() {
    return confirmPending;
  }

  public ReadOnlyStringProperty confirmPreview() {
    return confirmPreview;
  }

  public ReadOnlyStringProperty projectDir() {
    return projectDir;
  }

  /** 当前命令的参数表单值（键为参数 label；随命令切换重置）。 */
  public Map<String, String> argValues() {
    return argValues;
  }

  /** atb.mjs 是否定位成功（false 时执行入口如实禁用并提示）。 */
  public boolean cliAvailable() {
    return atbCli != null;
  }

  // ---------- 进入与项目上下文 ----------

  /** 进入命令模块（每次默认「最近执行」页签；项目变化时重载该项目持久化最近执行；
   * 同项目重复进入不覆盖内存态——内存含未落盘的降级数据，对齐浏览器 enter 口径）。 */
  public void enter(Path projectRoot, Path boardRoot) {
    generation++;
    this.projectRoot = projectRoot;
    this.initialized = boardRoot != null;
    projectDir.set(projectRoot == null ? "" : projectRoot.toAbsolutePath().normalize().toString());
    tab.set("recent");
    if (!recentsProject.equals(projectDir.get())) {
      store = new CommandRecents(boardRoot);
      recents.setAll(store.load());
      recentsProject = projectDir.get();
    }
    atbCli = AtbLocator.locate(projectRoot, Path.of(System.getProperty("user.dir")));
    confirmPending.set(false);
  }

  // ---------- 浏览与搜索 ----------

  /** 切换左缘页签（recent / all；非法值忽略保持原页签）。 */
  public void switchTab(String next) {
    if ("recent".equals(next) || "all".equals(next)) {
      tab.set(next);
    }
  }

  public void setQuery(String raw) {
    query.set(Objects.requireNonNullElse(raw, ""));
  }

  /** 当前搜索下的目录模型（命令名 + 说明包含匹配；分组内无匹配隐藏该分组）。 */
  public List<CliRegistry.Group> catalogModel() {
    String q = query.get().trim().toLowerCase(Locale.ROOT);
    List<CliRegistry.Group> out = new ArrayList<>();
    for (CliRegistry.Group g : registry.visibleGroups()) {
      List<CliRegistry.CommandSpec> kept = new ArrayList<>();
      for (CliRegistry.CommandSpec c : g.commands()) {
        if ((c.name() + " " + c.desc()).toLowerCase(Locale.ROOT).contains(q)) {
          kept.add(c);
        }
      }
      if (!kept.isEmpty()) {
        out.add(new CliRegistry.Group(g.id(), g.label(), false, List.copyOf(kept)));
      }
    }
    return out;
  }

  /** 可见清单内查找（对齐浏览器 findCmd 只搜可见目录：agentOnly 命令在界面任何入口不可达）。 */
  public CliRegistry.CommandSpec findVisible(String name) {
    String n = Objects.requireNonNullElse(name, "").trim();
    for (CliRegistry.Group g : registry.visibleGroups()) {
      for (CliRegistry.CommandSpec c : g.commands()) {
        if (c.name().equals(n)) {
          return c;
        }
      }
    }
    return null;
  }

  /** 最近执行可见模型（残留的隐藏命令记录被忽略不删除，REQ-20260922-001）。 */
  public List<CommandRecents.Recent> recentModel() {
    List<CommandRecents.Recent> out = new ArrayList<>();
    for (CommandRecents.Recent r : recents) {
      if (findVisible(r.name()) != null) {
        out.add(r);
      }
    }
    return out;
  }

  // ---------- 选择与回填 ----------

  /** 选中命令（换命令重置参数与附加参数；同命令保留正在编辑的参数）。 */
  public void selectCommand(String name) {
    CliRegistry.CommandSpec spec = findVisible(name);
    if (spec == null) {
      return;
    }
    if (!selected.get().equals(name)) {
      argValues.clear();
      extra.set("");
    }
    selected.set(name);
  }

  /** 就地更新参数值（label → 值；预览与执行态由界面联动刷新）。 */
  public void updateArgument(String label, String raw) {
    argValues.put(label, Objects.requireNonNullElse(raw, ""));
  }

  /** 附加参数（空白分隔逐 token 透传；统一 trim）。 */
  public void updateExtra(String raw) {
    extra.set(Objects.requireNonNullElse(raw, "").trim());
  }

  /** 点击最近执行条目：回填该命令最近一次参数（不自动执行）；未知 / 隐藏命令或无记录返回 false。 */
  public boolean selectRecent(String name) {
    if (findVisible(name) == null) {
      return false;
    }
    CommandRecents.Recent recent = null;
    for (CommandRecents.Recent r : recents) {
      if (r.name().equals(name)) {
        recent = r;
        break;
      }
    }
    if (recent == null) {
      return false;
    }
    selected.set(name);
    argValues.clear();
    argValues.putAll(recent.vals());
    extra.set(recent.extra());
    setFeedback("warn", "已回填该命令最近一次执行参数，核对后可直接执行。");
    return true;
  }

  // ---------- 执行前校验与确认 ----------

  public CliRegistry.CommandSpec current() {
    return findVisible(selected.get());
  }

  /** 注册表（界面只读消费：清单渲染与最近记录回查）。 */
  public CliRegistry registry() {
    return registry;
  }

  /** 执行前控制态（必填缺失 / 未初始化引导 / 在途禁用同一口径）。 */
  public Controls commandControls(CliRegistry.CommandSpec spec) {
    List<String> missing = CliRegistry.missingRequired(spec, argValues);
    boolean needInit = spec.needsBoard() & !initialized;
    boolean disabled = !missing.isEmpty() | running.get() | needInit;
    return new Controls(missing, needInit, disabled);
  }

  /** 命令预览（与实际下发同构；含注入的 --dir）。 */
  public String previewOf(CliRegistry.CommandSpec spec) {
    return CliRegistry.previewText(spec, argValues, extra.get(), projectDir.get());
  }

  /** 请求执行（必填缺失就近提示；高危先挂起确认；取消保留参数）。 */
  public void requestRun() {
    CliRegistry.CommandSpec spec = current();
    if (spec == null) {
      return;
    }
    List<String> missing = CliRegistry.missingRequired(spec, argValues);
    if (!missing.isEmpty()) {
      setFeedback("warn", "必填项缺失：" + String.join("、", missing));
      return;
    }
    if (spec.danger()) {
      confirmPending.set(true);
      confirmPreview.set(previewOf(spec));
      return;
    }
    doRun(spec);
  }

  /** 取消高危确认：不执行、参数保留。 */
  public void cancelConfirm() {
    if (!confirmPending.get()) {
      return;
    }
    confirmPending.set(false);
    setFeedback("warn", "已取消：高危命令未执行，参数保留。");
  }

  /** 确认高危执行。 */
  public void confirmRun() {
    if (!confirmPending.get()) {
      return;
    }
    confirmPending.set(false);
    CliRegistry.CommandSpec spec = current();
    if (spec == null) {
      return;
    }
    doRun(spec);
  }

  // ---------- 执行与收敛 ----------

  private void doRun(CliRegistry.CommandSpec spec) {
    if (running.get()) {
      return;
    }
    if (projectRoot == null) {
      setFeedback("err", "未选择项目：命令按当前项目下发，请先选择项目。");
      return;
    }
    if (!cliAvailable()) {
      setFeedback("err", "未找到 atb.mjs CLI 入口：无法下发命令（请确认项目或应用来自本仓库）。");
      return;
    }
    long gen = generation;
    List<String> args = CliRegistry.buildArgs(spec, argValues, extra.get());
    running.set(true);
    setFeedback("", "已下发：" + previewOf(spec));
    worker.execute(() -> {
      CliRunner.RunOutcome outcome = runner.execute(projectRoot, spec, args, atbCli);
      apply.execute(() -> applyOutcome(gen, spec, outcome));
    });
  }

  private void applyOutcome(long gen, CliRegistry.CommandSpec spec, CliRunner.RunOutcome outcome) {
    if (gen != generation) {
      // 迟到结果（项目已切换）：仅记入会话内历史与输出，不写新项目的最近执行与提示
      running.set(false);
      recordHistory(outcome);
      return;
    }
    running.set(false);
    if (outcome.conflict()) {
      setFeedback("err", outcome.spawnError());
      return;
    }
    recordHistory(outcome);
    if (outcome.ok()) {
      recents.setAll(CommandRecents.record(recents, spec.name(), argValues, extra.get(), nowTime()));
      store.save(recents);
      setFeedback("ok", "执行成功 · 退出码 0 · 耗时 " + durationText(outcome.durationMs()));
      return;
    }
    setFeedback("err", outcome.spawnError() != null
        ? "执行失败：" + outcome.spawnError()
        : "执行失败 · 退出码 " + outcome.exitCode());
  }

  private void recordHistory(CliRunner.RunOutcome outcome) {
    HistoryEntry entry = new HistoryEntry(String.join(" ", outcome.argv()), nowTime(), outcome.ok(),
        outcome.exitCode(), outcome.stdout(), outcome.stderr(), outcome.spawnError(), outcome.durationMs());
    history.add(0, entry);
    if (history.size() > HISTORY_LIMIT) {
      history.remove(history.size() - 1);
    }
    result.set(entry);
  }

  /** 失败后就地重试（同命令同参数；对齐浏览器：不再重复高危确认）。 */
  public void retryRun() {
    if (running.get()) {
      return;
    }
    CliRegistry.CommandSpec spec = current();
    if (spec == null) {
      return;
    }
    doRun(spec);
  }

  /** 回看历史条目（越界清空不抛）。 */
  public void selectHistory(int index) {
    if (index < 0 || index >= history.size()) {
      result.set(null);
      return;
    }
    result.set(history.get(index));
  }

  private String nowTime() {
    return LocalTime.now(clock).format(TIME);
  }

  private static String durationText(long ms) {
    return String.format(Locale.ROOT, "%.1fs", ms / 1000.0);
  }

  private void setFeedback(String kind, String text) {
    feedbackKind.set(kind);
    feedback.set(text);
  }
}
