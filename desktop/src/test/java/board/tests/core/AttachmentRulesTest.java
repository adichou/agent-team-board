package board.tests.core;

import board.core.AtbException;
import board.core.AttachmentRules;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import org.testng.annotations.Test;
import org.testng.annotations.BeforeMethod;

/** 用例 A1/A2/A3（附件校验、引用行、读取边界）。单号：REQ-20261023-001 */
public class AttachmentRulesTest {

  private Path dir;

  @BeforeMethod
  public void setUp() throws IOException {
    dir = Files.createTempDirectory("atb-att-");
  }

  private AttachmentRules.NewAttachment att(String name, String text) {
    return new AttachmentRules.NewAttachment(name, Base64.getEncoder().encodeToString(text.getBytes(StandardCharsets.UTF_8)), null);
  }

  // A1：张数 >9 拒绝；非图片后缀拒绝；>8MB 拒绝；路径形态名拒绝；同名加序号不覆盖
  @Test
  public void validationAndUniqueTarget() throws IOException {
    AtbException tooMany = Tsupport.expectAtb(() -> AttachmentRules.parse(many(10)));
    assertTrue(tooMany.getMessage().contains("9"));
    Tsupport.expectAtb(() -> AttachmentRules.parse(List.of(att("../evil.png", "x"))));
    Tsupport.expectAtb(() -> AttachmentRules.parse(List.of(att("a.exe", "x"))));
    Tsupport.expectAtb(() -> AttachmentRules.parse(List.of(att(".hidden.png", "x"))));
    Tsupport.expectAtb(() -> AttachmentRules.parse(List.of(att("a/b.png", "x"))));
    Tsupport.expectAtb(() -> AttachmentRules.parse(List.of(att("a.png", "x"), new AttachmentRules.NewAttachment("b.png", null, null))));
    Tsupport.expectAtb(() -> AttachmentRules.parse(List.of(new AttachmentRules.NewAttachment("c.png", Base64.getEncoder().encodeToString("y".repeat(9 * 1024 * 1024).getBytes()), null))));
    // null / 非数组语义：null → 空列表
    assertEquals(AttachmentRules.parse(null), List.of());
    // 合法解析：字节数据直通
    byte[] raw = "raw".getBytes(StandardCharsets.UTF_8);
    List<AttachmentRules.Attachment> parsed = AttachmentRules.parse(List.of(new AttachmentRules.NewAttachment("ok.png", null, raw)));
    assertEquals(new String(parsed.get(0).data(), StandardCharsets.UTF_8), "raw");
    // 同名加序号
    Path attDir = Files.createDirectories(dir.resolve("attachments"));
    Files.writeString(attDir.resolve("dup.png"), "old");
    Files.writeString(attDir.resolve("dup-2.png"), "old2");
    Path target = AttachmentRules.uniqueTarget(attDir, "dup.png");
    assertEquals(target.getFileName().toString(), "dup-3.png");
    assertEquals(AttachmentRules.uniqueTarget(attDir, "fresh.png").getFileName().toString(), "fresh.png");
    // 中文与特殊字符文件名拒绝（含路径分隔符/控制字符）
    Tsupport.expectAtb(() -> AttachmentRules.parse(List.of(att("a\u0000b.png", "x"))));
    Tsupport.expectAtb(() -> AttachmentRules.parse(List.of(att("a:b.png", "x"))));
  }

  private static List<AttachmentRules.NewAttachment> many(int n) {
    List<AttachmentRules.NewAttachment> list = new ArrayList<>();
    for (int i = 0; i < n; i++) {
      list.add(new AttachmentRules.NewAttachment("f" + i + ".png", Base64.getEncoder().encodeToString("x".getBytes()), null));
    }
    return list;
  }

  // A2：描述引用行组合（有/无描述）与 URL 编码
  @Test
  public void referenceComposition() {
    assertEquals(AttachmentRules.composeDescription("描述内容", List.of("a b.png")),
        "描述内容\n\n" + AttachmentRules.referenceLine("a b.png"));
    assertTrue(AttachmentRules.referenceLine("a b.png").contains("attachments/a%20b.png"));
    assertEquals(AttachmentRules.composeDescription("", List.of("x.png")), AttachmentRules.referenceLine("x.png"));
    assertEquals(AttachmentRules.composeDescription("正文", List.of()), "正文");
  }

  // A3：读取白名单 + 防穿越 + 缺失 + 超 8MB
  @Test
  public void readForPreviewBoundaries() throws IOException {
    assertNull(AttachmentRules.mimeOf("a.txt"));
    assertEquals(AttachmentRules.mimeOf("a.PNG"), "image/png");
    Files.writeString(Files.createDirectories(dir.resolve("attachments")).resolve("good.png"), "img");
    assertEquals(new String(AttachmentRules.readForPreview(dir, "good.png"), StandardCharsets.UTF_8), "img");
    AtbException missing = Tsupport.expectAtb(() -> AttachmentRules.readForPreview(dir, "none.png"));
    assertTrue(missing.getMessage().contains("附件不存在"));
    Tsupport.expectAtb(() -> AttachmentRules.readForPreview(dir, "../escape.png"));
    Tsupport.expectAtb(() -> AttachmentRules.readForPreview(dir, "notimage.txt"));
    Files.write(Files.createDirectories(dir.resolve("attachments")).resolve("big.png"), new byte[(int) (AttachmentRules.MAX_BYTES + 1)]);
    AtbException big = Tsupport.expectAtb(() -> AttachmentRules.readForPreview(dir, "big.png"));
    assertTrue(big.getMessage().contains("8MB"));
    Tsupport.expectAtb(() -> AttachmentRules.parse(java.util.Arrays.asList(null, null)));
    assertEquals(AttachmentRules.IMAGE_MIME.get(".png"), "image/png");
    assertEquals(AttachmentRules.MAX_BYTES, 8L * 1024 * 1024);
    assertEquals(AttachmentRules.MAX_COUNT, 9);
    assertEquals(AttachmentRules.IMAGE_MIME.keySet().stream().filter(x -> x.equals(".svg")).count(), 1);
    Map<String, String> mime = AttachmentRules.IMAGE_MIME;
    assertTrue(mime.containsKey(".jpg") && mime.containsKey(".jpeg") && mime.containsKey(".gif")
        && mime.containsKey(".webp") && mime.containsKey(".ico") && mime.containsKey(".bmp") && mime.containsKey(".avif"));
  }
}
