package board.tests.core;

import board.core.AtbException;
import board.core.Discussions;
import board.core.HoldStore;
import board.core.ItemRepo;
import board.core.ItemType;
import board.core.JsonUtil;
import board.core.Prompts;
import board.core.TestingEvidence;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import org.testng.annotations.Test;
import org.testng.annotations.BeforeMethod;

/** 用例 AI1/AI2（调度提示词）、DI1（文档讨论）、TE1（测试证据）。单号：REQ-20261023-001 */
public class ModulesTest {

  private Path root;
  private Path board;
  private ItemRepo repo;
  private Clock clock;

  @BeforeMethod
  public void setUp() throws IOException {
    root = Files.createTempDirectory("atb-mod-");
    board = root.resolve("agent-team-board");
    Files.createDirectories(board.resolve("data/requirements"));
    Files.createDirectories(board.resolve("data/bugs"));
    Files.createDirectories(board.resolve("runtime/status"));
    Files.createDirectories(board.resolve("runtime/.locks"));
    JsonUtil.writeAtomic(board.resolve("runtime/config.json"), Map.of("version", 1, "date", "20260901", "counters", Map.of("requirement", 0, "bug", 0)));
    clock = Clock.fixed(Instant.parse("2026-09-01T08:00:00Z"), ZoneOffset.UTC);
    repo = new ItemRepo(clock, new HoldStore(clock));
  }

  // AI1：开发调度提示词（静态段 + 运行参数）
  @Test
  public void devPrompt() {
    String p = Prompts.devSchedulerPrompt("/tmp/proj", "/tmp/spec.md", "/tmp/atb.mjs");
    assertTrue(p.contains("AI 开发调度员"));
    assertTrue(p.contains("实时取单"));
    assertTrue(p.contains("项目：/tmp/proj"));
    assertTrue(p.contains("执行规范：/tmp/spec.md"));
    assertTrue(p.contains("调度核对入口：node /tmp/atb.mjs batch check --dir /tmp/proj"));
    assertTrue(p.contains(Prompts.FOLLOW_SESSION_PROMPT_LINE));
  }

  // AI2：分析调度提示词（autoPlan 两态 + 模型跟随行开关）
  @Test
  public void refinePrompt() {
    String off = Prompts.refineSchedulerPrompt("/tmp/proj", "/tmp/atb.mjs", false, true);
    assertTrue(off.contains("AI 分析调度员"));
    assertTrue(off.contains("atb refine next"));
    assertTrue(off.contains(Prompts.REFINE_SCHEDULER_KEEP_ACCEPTED_LINE));
    assertTrue(off.contains(Prompts.FOLLOW_SESSION_PROMPT_LINE));
    assertFalseStr(off, "自动转入计划");
    String on = Prompts.refineSchedulerPrompt("/tmp/proj", "/tmp/atb.mjs", true, true);
    assertTrue(on.contains("自动转入计划"));
    String bare = Prompts.refineSchedulerPrompt("/tmp/proj", "/tmp/atb.mjs", false, false);
    assertFalseStr(bare, Prompts.FOLLOW_SESSION_PROMPT_LINE);
  }

  private static void assertFalseStr(String haystack, String needle) {
    assertTrue(!haystack.contains(needle), "不应包含：" + needle);
  }

  // DI1：讨论创建/清单/提示词/发布成果/归档/应用
  @Test
  public void discussions() throws Exception {
    String reqId = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "讨论需求", "", null, "human", List.of(), false)).id;
    Discussions disc = new Discussions(clock);
    Tsupport.expectAtb(() -> disc.create(board, "BUG-20260901-001"));
    Tsupport.expectAtb(() -> disc.create(board, "REQ-20260901-999"));
    Discussions.DiscussionMeta meta = disc.create(board, reqId);
    assertEquals(meta.id(), "DISC-20260901-001");
    assertEquals(disc.list(board).size(), 1);
    assertEquals(disc.listFor(board, reqId).size(), 1);
    String start = disc.startPrompt(board, meta.id());
    assertTrue(start.contains("需求文档讨论参与者"));
    assertTrue(start.contains(reqId));
    assertTrue(start.contains("minutes.md"));
    // 未发布：waiting
    assertEquals(disc.readOutcome(board, meta.id()).state(), "waiting");
    // 收尾提示词 + requestFinish 幂等
    String finish = disc.finishPrompt(board, meta.id());
    assertTrue(finish.contains("readme-draft.json"));
    disc.requestFinish(board, meta.id(), "human");
    disc.requestFinish(board, meta.id(), "human");
    // 半成品（只有 PUBLISH）→ error
    Path rd = board.resolve("runtime/discussions/" + meta.id() + "/rounds/1");
    JsonUtil.writeAtomic(rd.resolve("PUBLISH.json"), Map.of("discussionId", meta.id(), "reqId", reqId, "round", 1));
    assertEquals(disc.readOutcome(board, meta.id()).state(), "error");
    // 归档未发布拒绝
    Tsupport.expectAtb(() -> disc.archiveRound(board, meta.id(), "human", null));
    // 完整发布（描述先改为唯一占位文本，保证 before 唯一）
    repo.edit(board, reqId, null, "唯一占位文本", "human");
    String readme = Files.readString(board.resolve("data/requirements/" + reqId + "/README.md"));
    String baseline = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(readme.getBytes(StandardCharsets.UTF_8)));
    Files.writeString(rd.resolve("minutes.md"), "# 纪要\n");
    JsonUtil.writeAtomic(rd.resolve("readme-draft.json"), Map.of(
        "discussionId", meta.id(), "reqId", reqId, "round", 1, "baseline", baseline,
        "changes", List.of(Map.of("id", "c1", "title", "改", "before", "唯一占位文本", "after", "（已补充）", "basis", "明确共识第 1 项"))));
    Discussions.Outcome published = disc.readOutcome(board, meta.id());
    assertEquals(published.state(), "published");
    assertEquals(published.minutes(), "# 纪要\n");
    // 未选择修改项拒绝（应用前）
    Tsupport.expectAtb(() -> disc.applyDraft(board, meta.id(), List.of(), "human"));
    // 归档
    disc.archiveRound(board, meta.id(), "human", null);
    // 应用草稿：README 替换 + 旧版保留
    Discussions.AppliedResult applied = disc.applyDraft(board, meta.id(), List.of("c1"), "human");
    assertEquals(applied.afterVersion(), 2);
    assertTrue(Files.readString(board.resolve("data/requirements/" + reqId + "/README.md")).contains("（已补充）"));
    assertFalseStr(Files.readString(board.resolve("data/requirements/" + reqId + "/README.md")), "唯一占位文本");
    assertTrue(Files.exists(board.resolve("runtime/discussions/" + meta.id() + "/readme-versions/v1.md")));
    // 幂等重放
    assertEquals(disc.applyDraft(board, meta.id(), List.of("c1"), "human").alreadyApplied(), true);
    // 不存在的轮次拒绝
    Tsupport.expectAtb(() -> disc.readOutcome(board, meta.id(), 9));
  }

  // 草稿校验分支（绑定不符 / 缺 changes / 非法条目 / 重复 id / 坏 baseline）
  @Test
  public void draftValidation() throws Exception {
    String reqId = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "校验需求", "", null, "human", List.of(), false)).id;
    Discussions disc = new Discussions(clock);
    Discussions.DiscussionMeta meta = disc.create(board, reqId);
    Path rd = board.resolve("runtime/discussions/" + meta.id() + "/rounds/1");
    String readme = Files.readString(board.resolve("data/requirements/" + reqId + "/README.md"));
    String baseline = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(readme.getBytes(StandardCharsets.UTF_8)));
    JsonUtil.writeAtomic(rd.resolve("PUBLISH.json"), Map.of("discussionId", meta.id(), "reqId", reqId, "round", 1));
    Files.writeString(rd.resolve("minutes.md"), "m");
    // 绑定不符
    JsonUtil.writeAtomic(rd.resolve("readme-draft.json"), Map.of("discussionId", "DISC-99999999-999", "reqId", reqId, "round", 1, "changes", List.of()));
    assertEquals(disc.readOutcome(board, meta.id()).state(), "error");
    // 缺 changes
    JsonUtil.writeAtomic(rd.resolve("readme-draft.json"), Map.of("discussionId", meta.id(), "reqId", reqId, "round", 1));
    assertEquals(disc.readOutcome(board, meta.id()).state(), "error");
    // 合法但空 changes → published，应用时拒绝（无修改可应用）
    JsonUtil.writeAtomic(rd.resolve("readme-draft.json"), Map.of("discussionId", meta.id(), "reqId", reqId, "round", 1, "changes", List.of()));
    assertEquals(disc.readOutcome(board, meta.id()).state(), "published");
    Tsupport.expectAtb(() -> disc.applyDraft(board, meta.id(), List.of("c1"), "human"));
    // 非法条目 / 重复 id / 坏 baseline
    JsonUtil.writeAtomic(rd.resolve("readme-draft.json"), Map.of("discussionId", meta.id(), "reqId", reqId, "round", 1,
        "changes", List.of(Map.of("id", "", "before", "a", "after", "b"))));
    assertEquals(disc.readOutcome(board, meta.id()).state(), "error");
    JsonUtil.writeAtomic(rd.resolve("readme-draft.json"), Map.of("discussionId", meta.id(), "reqId", reqId, "round", 1,
        "changes", List.of(Map.of("id", "c1", "before", "a", "after", "b"), Map.of("id", "c1", "before", "a", "after", "b"))));
    assertEquals(disc.readOutcome(board, meta.id()).state(), "error");
    JsonUtil.writeAtomic(rd.resolve("readme-draft.json"), Map.of("discussionId", meta.id(), "reqId", reqId, "round", 1, "baseline", "zz",
        "changes", List.of(Map.of("id", "c1", "before", "a", "after", "b"))));
    assertEquals(disc.readOutcome(board, meta.id()).state(), "error");
    // 基线不一致拒绝应用
    JsonUtil.writeAtomic(rd.resolve("readme-draft.json"), Map.of("discussionId", meta.id(), "reqId", reqId, "round", 1,
        "baseline", HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest("other".getBytes(StandardCharsets.UTF_8))),
        "changes", List.of(Map.of("id", "c1", "before", "（待补充）", "after", "x"))));
    assertEquals(disc.readOutcome(board, meta.id()).state(), "published");
    AtbException stale = Tsupport.expectAtb(() -> disc.applyDraft(board, meta.id(), List.of("c1"), "human"));
    assertTrue(stale.getMessage().contains("基线不一致"));
    // 原文不唯一 / 找不到
    JsonUtil.writeAtomic(rd.resolve("readme-draft.json"), Map.of("discussionId", meta.id(), "reqId", reqId, "round", 1, "baseline", baseline,
        "changes", List.of(
            Map.of("id", "c1", "before", "描述", "after", "x"),
            Map.of("id", "c2", "before", "绝不存在原文", "after", "y"))));
    AtbException notFound = Tsupport.expectAtb(() -> disc.applyDraft(board, meta.id(), List.of("c1", "c2"), "human"));
    assertTrue(notFound.getMessage().contains("未在 README 中找到") || notFound.getMessage().contains("出现多次"));
  }

  // TE1：测试证据读取（ok / partial / empty / invalid / broken）
  @Test
  public void testingEvidence() throws IOException {
    assertEquals(TestingEvidence.load(board, "bad").status(), "invalid");
    String id = repo.create(board, new ItemRepo.CreateCommand(ItemType.REQUIREMENT, "证据单", "", null, "human", List.of(), false)).id;
    Path dir = board.resolve("data/requirements/" + id);
    assertEquals(TestingEvidence.load(board, id).status(), "empty");
    Path tests = Files.createDirectories(dir.resolve("tests"));
    JsonUtil.writeAtomic(tests.resolve("manifest.json"), Map.of("cases", Map.of(), "methods", List.of()));
    TestingEvidence.Evidence partial = TestingEvidence.load(board, id);
    assertEquals(partial.status(), "partial");
    assertTrue(partial.problems().stream().anyMatch(x -> x.contains("缺失")));
    JsonUtil.writeAtomic(tests.resolve("analysis-red.json"), Map.of("phase", "valid-red", "results", List.of()));
    JsonUtil.writeAtomic(tests.resolve("develop-results.json"), Map.of("phase", "verified", "results", List.of()));
    JsonUtil.writeAtomic(tests.resolve("full-results.json"), Map.of("totals", Map.of("tests", 3, "pass", 3), "durationMs", 12));
    TestingEvidence.Evidence ok = TestingEvidence.load(board, id);
    assertEquals(ok.status(), "ok");
    TestingEvidence.Presentation p = TestingEvidence.presentation(ok);
    assertEquals(p.totals().total(), 3);
    assertEquals(p.totals().passed(), 3);
    assertTrue(p.analysisRed());
    // 损坏文件 → partial + 问题
    Files.writeString(tests.resolve("manifest.json"), "{broken");
    TestingEvidence.Evidence broken = TestingEvidence.load(board, id);
    assertEquals(broken.status(), "partial");
    assertTrue(broken.problems().stream().anyMatch(x -> x.contains("损坏")));
    // 无 manifest 的展示模型
    TestingEvidence.Presentation emptyP = TestingEvidence.presentation(TestingEvidence.load(board, id));
    assertNull(emptyP.totals());
    // 覆盖率证据
    assertEquals(TestingEvidence.loadCoverage(board, id, null).status(), "empty");
    Path cov = Files.createDirectories(dir.resolve("coverage"));
    JsonUtil.writeAtomic(cov.resolve("summary.json"), Map.of("runId", "run-1", "changed", Map.of("covered", 4, "total", 4), "all", Map.of("covered", 9, "total", 9)));
    assertEquals(TestingEvidence.loadCoverage(board, id, "run-1").status(), "ok");
    assertEquals(TestingEvidence.loadCoverage(board, id, "run-2").status(), "stale");
    Files.writeString(cov.resolve("summary.json"), "{bad");
    assertEquals(TestingEvidence.loadCoverage(board, id, null).status(), "broken");
  }
}
