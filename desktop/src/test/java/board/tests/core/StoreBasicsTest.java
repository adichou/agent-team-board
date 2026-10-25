package board.tests.core;

import board.core.AtbException;
import board.core.BoardPaths;
import board.core.IdGenerator;
import board.core.Ids;
import board.core.ItemType;
import board.core.JsonUtil;
import board.core.Locks;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import org.testng.annotations.Test;
import org.testng.annotations.BeforeMethod;

/** 用例 ID1/ID2（编号生成与格式）、基础层（路径定位 / JSON 原子写 / 锁）。单号：REQ-20261023-001 */
public class StoreBasicsTest {

  private Path root;

  @BeforeMethod
  public void setUp() throws IOException {
    root = Files.createTempDirectory("atb-store-");
  }

  private Path board() throws IOException {
    Path board = root.resolve("agent-team-board");
    Files.createDirectories(board.resolve("data/requirements"));
    Files.createDirectories(board.resolve("data/bugs"));
    Files.createDirectories(board.resolve("runtime/status"));
    Files.createDirectories(board.resolve("runtime/.locks"));
    JsonUtil.writeAtomic(board.resolve("runtime/config.json"), Map.of("version", 1, "date", "20260901", "counters", Map.of("requirement", 0, "bug", 0)));
    return board;
  }

  // ID2：编号格式校验与类型映射
  @Test
  public void idFormat() {
    assertTrue(Ids.isValid("REQ-20260901-001"));
    assertTrue(Ids.isValid("BUG-20261023-123"));
    assertFalse(Ids.isValid("REQ-20260901-1"));
    assertFalse(Ids.isValid("DISC-20260901-001"));
    assertFalse(Ids.isValid("REQ-2026090a-001"));
    assertEquals(Ids.typeOf("REQ-20260901-001"), ItemType.REQUIREMENT);
    assertEquals(Ids.typeOf("BUG-20260901-001"), ItemType.BUG);
    Tsupport.expectAtb(() -> Ids.typeOf("bad"));
    Tsupport.expectAtb(() -> Ids.requireValid("bad"));
    assertEquals(Ids.localDateStamp(java.time.LocalDate.of(2026, 9, 1)), "20260901");
    assertEquals(Ids.pad(7, 3), "007");
    assertEquals(ItemType.REQUIREMENT.wire(), "requirement");
    assertEquals(ItemType.REQUIREMENT.dirName(), "requirements");
    assertEquals(ItemType.fromWire("bug"), ItemType.BUG);
    assertNull(ItemType.fromWire("other"));
  }

  // 路径定位：板根向上查找（data 或 runtime 任一存在）；条目目录向上有界；仓库根定位
  @Test
  public void pathDiscovery() throws IOException {
    Path board = board();
    Path nested = board.resolve("data/requirements/REQ-20260901-001");
    Files.createDirectories(nested);
    assertEquals(BoardPaths.boardRootFrom(nested), board);
    assertEquals(BoardPaths.boardRootFrom(board.resolve("data/requirements")), board);
    assertNull(BoardPaths.boardRootFrom(Files.createTempDirectory("atb-store-clean-")));
    assertEquals(BoardPaths.boardRootFromItemDir(nested, 8), board);
    assertNull(BoardPaths.boardRootFromItemDir(root, 3));
    assertEquals(BoardPaths.statusFileOfItemDir(nested), board.resolve("runtime/status/REQ-20260901-001.json"));
    assertEquals(BoardPaths.itemsRoot(board), board.resolve("data"));
    assertEquals(BoardPaths.runtimeRoot(board), board.resolve("runtime"));
    assertEquals(BoardPaths.projectRootOf(board), root.toAbsolutePath().normalize());
    // git 根定位
    assertNull(BoardPaths.gitRootFrom(root));
    Path gitDir = root.resolve("repo/.git");
    Files.createDirectories(gitDir);
    Path deep = root.resolve("repo/a/b");
    Files.createDirectories(deep);
    assertNotNull(BoardPaths.gitRootFrom(deep));
  }

  // JSON：原子写往返、缺失/损坏读 null
  @Test
  public void jsonRoundTrip() throws IOException {
    Path file = root.resolve("cfg.json");
    JsonUtil.writeAtomic(file, Map.of("a", 1));
    assertEquals(JsonUtil.readTree(file).get("a").asInt(), 1);
    assertNull(JsonUtil.readTree(root.resolve("missing.json")));
    Files.writeString(file, "{broken");
    assertNull(JsonUtil.readTree(file));
    assertEquals(JsonUtil.readString(file), "{broken");
  }

  // 锁：占用报持有者；过期接管；释放幂等；同 owner 幂等
  @Test
  public void locks() throws IOException, InterruptedException {
    Path lock = root.resolve("config.lock");
    Locks.acquire(lock, java.time.Duration.ofMillis(30000), Map.of("pid", 123));
    AtbException busy = Tsupport.expectAtb(() -> Locks.acquire(lock, java.time.Duration.ofMillis(30000), Map.of("pid", 456)));
    assertTrue(busy.getMessage().contains("锁被占用"));
    // 同 owner 幂等（含成功放行分支）
    Locks.release(lock);
    Locks.acquire(lock, java.time.Duration.ofMillis(30000), Map.of("owner", "worker-1"));
    Locks.acquireOrOwned(lock, java.time.Duration.ofMillis(30000), "worker-1");
    AtbException other = Tsupport.expectAtb(() -> Locks.acquireOrOwned(lock, java.time.Duration.ofMillis(30000), "worker-2"));
    assertTrue(other.getMessage().contains("锁被占用"));
    // 过期接管：mtime 回拨 + stale=1ms
    Files.setLastModifiedTime(lock, java.nio.file.attribute.FileTime.from(Instant.now().minusSeconds(60)));
    Locks.acquire(lock, java.time.Duration.ofMillis(30000), Map.of("pid", 789));
    Locks.release(lock);
    Locks.release(lock); // 幂等
    // 损坏持有者内容也能给出占用错误
    Files.writeString(lock, "{broken");
    Tsupport.expectAtb(() -> Locks.acquire(lock, java.time.Duration.ofMillis(30000), Map.of("pid", 1)));
    // 陈旧损坏锁被接管
    Files.setLastModifiedTime(lock, java.nio.file.attribute.FileTime.from(Instant.now().minusSeconds(60)));
    Locks.acquire(lock, java.time.Duration.ofMillis(30000), Map.of("pid", 2));
    // 非存在性冲突（父目录为文件）→ 原样抛出 IO 异常语义
    Path fileParent = root.resolve("f");
    Files.writeString(fileParent, "x");
    Tsupport.expect(RuntimeException.class, () -> Locks.acquire(fileParent.resolve("x/config.lock"), java.time.Duration.ofMillis(30000), Map.of("pid", 3)));
  }

  // ID1：按日计数器 REQ/BUG、跨日重置、并发经 config.lock；非法类型拒绝
  @Test
  public void idGeneration() throws IOException {
    Path board = board();
    Clock day1 = Clock.fixed(Instant.parse("2026-09-01T08:00:00Z"), ZoneOffset.UTC);
    assertEquals(IdGenerator.nextId(board, ItemType.REQUIREMENT, day1), "REQ-20260901-001");
    assertEquals(IdGenerator.nextId(board, ItemType.REQUIREMENT, day1), "REQ-20260901-002");
    assertEquals(IdGenerator.nextId(board, ItemType.BUG, day1), "BUG-20260901-001");
    Clock day2 = Clock.fixed(Instant.parse("2026-09-02T08:00:00Z"), ZoneOffset.UTC);
    assertEquals(IdGenerator.nextId(board, ItemType.REQUIREMENT, day2), "REQ-20260902-001");
    // config.json 缺失时自举
    Files.delete(board.resolve("runtime/config.json"));
    assertEquals(IdGenerator.nextId(board, ItemType.BUG, day1), "BUG-20260901-001");
    Tsupport.expectAtb(() -> IdGenerator.nextId(board, null, day1));
  }
}
