package board.vm;

import board.core.AtbException;
import board.core.BoardPaths;
import board.core.DispatchSettings;
import board.core.LayoutMigration;
import board.core.ProjectOps;
import board.core.PublishConfig;
import board.core.TaskSettingsStore;
import java.nio.file.Path;
import java.util.concurrent.Executor;
import javafx.beans.property.BooleanProperty;
import javafx.beans.property.IntegerProperty;
import javafx.beans.property.ObjectProperty;
import javafx.beans.property.SimpleBooleanProperty;
import javafx.beans.property.SimpleIntegerProperty;
import javafx.beans.property.SimpleObjectProperty;
import javafx.beans.property.SimpleStringProperty;
import javafx.beans.property.StringProperty;

/**
 * 设置模块视图模型（REQ-20261023-003 第 4 批）：六分区独立加载/重试/保存——派发设置（容错读 +
 * 未初始化错误卡）、官网配置（全局共享）、上架目标（按项目映射 + ASC 凭据存在性）、批量任务
 * （autoPlan 开关）、Git 工作流（只读状态 + 人工切换 dev）、数据布局（探测 + 一键迁移）；
 * 顶栏「待处理 N」badge 计数（REQ-20260906-024）。业务规则下沉 board.core；
 * worker/apply 执行器注入（测试同步；UI 后台线程 + FX 线程）；apply 代际守卫防迟到覆盖。
 */
public final class SettingsViewModel {

  private final ProjectOps ops;
  private final LayoutMigration migration;
  private final PublishConfig publish;
  private final Executor worker;
  private final Executor apply;

  private final StringProperty dispatchError = new SimpleStringProperty("");
  private final StringProperty homeRoot = new SimpleStringProperty("");
  private final StringProperty homeProduct = new SimpleStringProperty("");
  private final BooleanProperty homeLoading = new SimpleBooleanProperty(false);
  private final StringProperty homeError = new SimpleStringProperty("");
  private final StringProperty homeMessage = new SimpleStringProperty("");
  private final StringProperty rtValue = new SimpleStringProperty("none");
  private final BooleanProperty rtAscConfigured = new SimpleBooleanProperty(false);
  private final StringProperty rtError = new SimpleStringProperty("");
  private final StringProperty rtMessage = new SimpleStringProperty("");
  private final BooleanProperty tsAutoPlan = new SimpleBooleanProperty(false);
  private final BooleanProperty tsLoading = new SimpleBooleanProperty(false);
  private final StringProperty tsError = new SimpleStringProperty("");
  private final StringProperty tsMessage = new SimpleStringProperty("");
  private final BooleanProperty tsBusy = new SimpleBooleanProperty(false);
  private final ObjectProperty<ProjectOps.BranchState> gitState =
      new SimpleObjectProperty<>(new ProjectOps.BranchState(false, null, false, null));
  private final StringProperty gitError = new SimpleStringProperty("");
  private final StringProperty gitMessage = new SimpleStringProperty("");
  private final BooleanProperty gitBusy = new SimpleBooleanProperty(false);
  private final StringProperty layoutHint = new SimpleStringProperty("");
  private final BooleanProperty layoutLegacy = new SimpleBooleanProperty(false);
  private final BooleanProperty layoutLoading = new SimpleBooleanProperty(false);
  private final StringProperty layoutError = new SimpleStringProperty("");
  private final StringProperty layoutMessage = new SimpleStringProperty("");
  private final BooleanProperty layoutBusy = new SimpleBooleanProperty(false);
  private final IntegerProperty pendingCount = new SimpleIntegerProperty(0);

  private Path projectRoot;
  private long generation = 0;

  public SettingsViewModel(ProjectOps ops, LayoutMigration migration, PublishConfig publish,
                           Executor worker, Executor apply) {
    this.ops = ops;
    this.migration = migration;
    this.publish = publish;
    this.worker = worker;
    this.apply = apply;
  }

  /** apply 线程代际守卫（单点判定，迟到的异步结果不覆盖切换后的新项目状态）。 */
  private boolean stale(long gen) {
    return gen != generation;
  }

  /** 当前板根（项目未初始化 → null）。 */
  private Path boardOrNull() {
    return projectRoot == null ? null : BoardPaths.boardRootFrom(projectRoot);
  }

  /** 当前项目目录名（发布配置映射键；无项目 → 空串）。 */
  private String projectName() {
    return projectRoot == null ? "" : projectRoot.getFileName().toString();
  }

  // ---------- 属性 ----------

  public StringProperty dispatchError() {
    return dispatchError;
  }

  public StringProperty homeRootValue() {
    return homeRoot;
  }

  public StringProperty homeProductIdValue() {
    return homeProduct;
  }

  public BooleanProperty homeLoading() {
    return homeLoading;
  }

  public StringProperty homeError() {
    return homeError;
  }

  public StringProperty homeMessage() {
    return homeMessage;
  }

  public StringProperty rtValue() {
    return rtValue;
  }

  public BooleanProperty rtAscConfigured() {
    return rtAscConfigured;
  }

  public StringProperty rtError() {
    return rtError;
  }

  public StringProperty rtMessage() {
    return rtMessage;
  }

  public BooleanProperty tsAutoPlan() {
    return tsAutoPlan;
  }

  public BooleanProperty tsLoading() {
    return tsLoading;
  }

  public StringProperty tsError() {
    return tsError;
  }

  public StringProperty tsMessage() {
    return tsMessage;
  }

  public BooleanProperty tsBusy() {
    return tsBusy;
  }

  public ObjectProperty<ProjectOps.BranchState> gitState() {
    return gitState;
  }

  public StringProperty gitError() {
    return gitError;
  }

  public StringProperty gitMessage() {
    return gitMessage;
  }

  public BooleanProperty gitBusy() {
    return gitBusy;
  }

  public StringProperty layoutHint() {
    return layoutHint;
  }

  public BooleanProperty layoutLegacy() {
    return layoutLegacy;
  }

  public BooleanProperty layoutLoading() {
    return layoutLoading;
  }

  public StringProperty layoutError() {
    return layoutError;
  }

  public StringProperty layoutMessage() {
    return layoutMessage;
  }

  public BooleanProperty layoutBusy() {
    return layoutBusy;
  }

  public IntegerProperty pendingCount() {
    return pendingCount;
  }

  // ---------- 进入与分区重载 ----------

  /** 进入设置模块：六分区独立加载（互不阻塞；项目相关分区随项目态进入错误/就绪）。 */
  public void enter(Path root) {
    projectRoot = root;
    generation++;
    long gen = generation;
    reloadDispatch(gen);
    reloadTask(gen);
    reloadHomepage(gen);
    reloadRelease(gen);
    reloadGit(gen);
    reloadLayout(gen);
  }

  /** 分区独立重试（错误卡入口）：以传入项目为准重载对应分区。 */
  public void retrySection(String section, Path root) {
    projectRoot = root;
    generation++;
    long gen = generation;
    if ("task".equals(section)) {
      reloadTask(gen);
    } else if ("git".equals(section)) {
      reloadGit(gen);
    } else if ("layout".equals(section)) {
      reloadLayout(gen);
    } else if ("homepage".equals(section)) {
      reloadHomepage(gen);
    } else if ("release".equals(section)) {
      reloadRelease(gen);
    }
  }

  /** 派发设置分区重试（错误卡入口）。 */
  public void retryDispatch(Path root) {
    projectRoot = root;
    generation++;
    reloadDispatch(generation);
  }

  private void reloadDispatch(long gen) {
    Path board = boardOrNull();
    worker.execute(() -> {
      String error = "";
      try {
        DispatchSettings.load(board); // 缺失/损坏 → null（成功态默认生效）；无板根 → AtbException
      } catch (AtbException e) {
        error = e.getMessage();
      }
      String err = error;
      apply.execute(() -> {
        if (stale(gen)) {
          return;
        }
        dispatchError.set(err);
      });
    });
  }

  private void reloadTask(long gen) {
    tsLoading.set(true);
    tsError.set("");
    tsMessage.set("");
    tsBusy.set(false);
    Path board = boardOrNull();
    if (board == null) {
      apply.execute(() -> {
        if (stale(gen)) {
          return;
        }
        tsLoading.set(false);
        tsError.set("未找到 agent-team-board，请先初始化");
      });
      return;
    }
    worker.execute(() -> {
      boolean on = TaskSettingsStore.autoPlanOn(board); // 宽松读：缺失/损坏/非严格 true → 关闭
      apply.execute(() -> {
        if (stale(gen)) {
          return;
        }
        tsLoading.set(false);
        tsAutoPlan.set(on);
      });
    });
  }

  private void reloadHomepage(long gen) {
    homeLoading.set(true);
    homeError.set("");
    homeMessage.set("");
    String name = projectName();
    worker.execute(() -> {
      String error = "";
      PublishConfig.Presentation view = null;
      try {
        view = publish.presentation(name); // 全局配置：损坏 → AtbException（读取失败）
      } catch (RuntimeException e) {
        error = e.getMessage();
      }
      PublishConfig.Presentation loaded = view;
      String err = error;
      apply.execute(() -> {
        if (stale(gen)) {
          return;
        }
        homeLoading.set(false);
        homeError.set(err);
        if (loaded != null) {
          homeRoot.set(loaded.rootDirectory());
          homeProduct.set(loaded.productId());
        }
      });
    });
  }

  private void reloadRelease(long gen) {
    rtError.set("");
    rtMessage.set("");
    String name = projectName();
    worker.execute(() -> {
      String error = "";
      PublishConfig.Presentation view = null;
      try {
        view = publish.presentation(name);
      } catch (RuntimeException e) {
        error = e.getMessage();
      }
      PublishConfig.Presentation loaded = view;
      String err = error;
      apply.execute(() -> {
        if (stale(gen)) {
          return;
        }
        rtError.set(err);
        if (loaded != null) {
          rtValue.set(loaded.releaseTarget());
          rtAscConfigured.set(loaded.ascConfigured());
        }
      });
    });
  }

  private void reloadGit(long gen) {
    gitError.set("");
    gitMessage.set("");
    gitBusy.set(false);
    Path root = projectRoot;
    if (root == null) {
      apply.execute(() -> {
        if (stale(gen)) {
          return;
        }
        gitError.set("请先选择项目");
      });
      return;
    }
    worker.execute(() -> {
      ProjectOps.BranchState state = ops.branchState(root);
      apply.execute(() -> {
        if (stale(gen)) {
          return;
        }
        gitState.set(state);
      });
    });
  }

  private void reloadLayout(long gen) {
    layoutLoading.set(true);
    layoutError.set("");
    layoutMessage.set("");
    layoutBusy.set(false);
    Path root = projectRoot;
    if (root == null) {
      apply.execute(() -> {
        if (stale(gen)) {
          return;
        }
        layoutLoading.set(false);
        layoutError.set("请先选择项目");
      });
      return;
    }
    worker.execute(() -> {
      LayoutMigration.State state = migration.state(root);
      apply.execute(() -> {
        if (stale(gen)) {
          return;
        }
        layoutLoading.set(false);
        layoutLegacy.set(state.legacy());
        layoutHint.set(LayoutMigration.hint(state));
      });
    });
  }

  // ---------- 保存与动作 ----------

  /** 批量任务开关保存：成功提示仅对后续任务生效；失败保留草稿可重试。 */
  public void saveTaskSettings() {
    Path board = boardOrNull();
    long gen = generation;
    boolean on = tsAutoPlan.get();
    tsBusy.set(true);
    tsMessage.set("");
    worker.execute(() -> {
      String error = "";
      try {
        if (board == null) {
          throw new AtbException("未找到 agent-team-board，请先初始化");
        }
        TaskSettingsStore.saveAutoPlan(board, on);
      } catch (RuntimeException e) {
        error = e.getMessage();
      }
      String err = error;
      apply.execute(() -> {
        tsBusy.set(false); // 迟到结果同样释放 busy，仅不落地消息（代际守卫）
        if (stale(gen)) {
          return;
        }
        if (err.isEmpty()) {
          tsMessage.set("已保存，仅对后续启动的任务生效");
        } else {
          tsMessage.set("保存失败：" + err + "（草稿已保留，可重试）");
        }
      });
    });
  }

  /** 官网配置保存（校验在 core validateRepo）：成功回填规范根并提示旧预检失效；失败就地提示保留输入。 */
  public void saveHomepage(String root, String productId) {
    String name = projectName();
    long gen = generation;
    homeMessage.set("");
    homeError.set("");
    worker.execute(() -> {
      String error = "";
      PublishConfig.Presentation view = null;
      try {
        publish.saveHomepageRoot(root);
        publish.saveProductId(name, productId);
        view = publish.presentation(name);
      } catch (RuntimeException e) {
        error = e.getMessage();
      }
      PublishConfig.Presentation saved = view;
      String err = error;
      apply.execute(() -> {
        if (stale(gen)) {
          return;
        }
        if (err.isEmpty()) {
          homeRoot.set(saved.rootDirectory());
          homeProduct.set(saved.productId());
          homeMessage.set("已保存。旧预检已失效：下次发布将重新拉取官网仓库。");
          return;
        }
        homeError.set(err);
      });
    });
  }

  /** 上架目标草稿更新（未保存提示；保存前不落盘）。 */
  public void updateReleaseTarget(String target) {
    rtValue.set(target);
    rtMessage.set("有未保存的更改");
    rtError.set("");
  }

  /** 上架目标保存（app-store / none）：非法值或缺项目上下文整体拒绝并保留草稿。 */
  public void saveReleaseTarget() {
    String name = projectName();
    String target = rtValue.get();
    long gen = generation;
    rtMessage.set("");
    worker.execute(() -> {
      String error = "";
      PublishConfig.Presentation view = null;
      try {
        publish.saveReleaseTarget(name, target);
        view = publish.presentation(name);
      } catch (RuntimeException e) {
        error = e.getMessage();
      }
      PublishConfig.Presentation saved = view;
      String err = error;
      apply.execute(() -> {
        if (stale(gen)) {
          return;
        }
        if (err.isEmpty()) {
          rtValue.set(saved.releaseTarget());
          rtAscConfigured.set(saved.ascConfigured());
          rtMessage.set("已保存。版本计划页签与发布检查按新目标即时生效。");
          return;
        }
        rtMessage.set("保存失败：" + err + "（选择已保留，可重试）");
      });
    });
  }

  /** 人工切换 dev：成功刷新只读状态；失败如实提示可重试（不丢弃工作区修改）；busy 防重入。 */
  public void switchDev() {
    if (gitBusy.get()) {
      return;
    }
    Path root = projectRoot;
    long gen = generation;
    gitBusy.set(true);
    gitMessage.set("");
    worker.execute(() -> {
      String error = "";
      ProjectOps.SwitchOutcome outcome = null;
      try {
        outcome = ops.switchDev(root);
      } catch (RuntimeException e) {
        error = e.getMessage();
      }
      ProjectOps.SwitchOutcome result = outcome;
      String err = error;
      apply.execute(() -> {
        gitBusy.set(false);
        if (stale(gen)) {
          return;
        }
        if (err.isEmpty()) {
          gitState.set(result.after());
          gitMessage.set("已切换至 dev 分支（dev 就绪，发布提交将收集到 dev）");
          return;
        }
        gitMessage.set("失败：" + err + "（可重试；不会丢弃工作区修改）");
      });
    });
  }

  /** 一键数据布局迁移：成功重探测并提示；迁移冲突与普通失败文案区分；busy 防重入（幂等可重试）。 */
  public void migrateLayout() {
    if (layoutBusy.get()) {
      return;
    }
    Path root = projectRoot;
    long gen = generation;
    layoutBusy.set(true);
    layoutMessage.set("");
    worker.execute(() -> {
      String conflict = null;
      String failure = null;
      LayoutMigration.Result result = null;
      LayoutMigration.State after = null;
      try {
        result = migration.migrate(root, null);
        after = migration.state(root);
      } catch (RuntimeException e) {
        String message = String.valueOf(e.getMessage());
        if (message.startsWith("迁移冲突")) {
          conflict = message;
        } else {
          failure = message;
        }
      }
      LayoutMigration.Result done = result;
      LayoutMigration.State state = after;
      String conflictMsg = conflict;
      String failureMsg = failure;
      apply.execute(() -> {
        layoutBusy.set(false);
        if (stale(gen)) {
          return;
        }
        if (conflictMsg != null) {
          layoutMessage.set("失败：" + conflictMsg + "（真实冲突：需人工核对处理；其余数据保持原位）");
          return;
        }
        if (failureMsg != null) {
          layoutMessage.set("失败：" + failureMsg + "（可重试；迁移幂等，不会产生重复数据）");
          return;
        }
        layoutLegacy.set(state.legacy());
        layoutHint.set(LayoutMigration.hint(state));
        layoutMessage.set(done.changed()
            ? "已迁移到新布局（git mv " + done.moved().gitMv() + " 处、直接移动 " + done.moved().plain()
                + " 处、退出索引 " + done.moved().untracked() + " 处、判重 " + done.moved().duplicate()
                + " 处），看板数据目录已更新为 agent-team-board/。"
            : "已是新布局，无需迁移。");
      });
    });
  }

  /** 待处理 badge 计数（open 记录数；缺失/损坏/无板根容错 0）。同步读取（本地廉价 IO）。 */
  public void refreshPending(Path root) {
    pendingCount.set(DispatchSettings.pendingOpen(
        root == null ? null : BoardPaths.boardRootFrom(root)).size());
  }
}
