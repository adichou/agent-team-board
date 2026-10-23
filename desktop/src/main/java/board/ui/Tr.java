package board.ui;

import board.core.I18n;
import javafx.beans.binding.Bindings;
import javafx.beans.binding.StringBinding;
import javafx.scene.control.Button;
import javafx.scene.control.Label;
import javafx.scene.control.TextInputControl;
import javafx.scene.control.ToggleButton;

/**
 * 可翻译控件工厂（UI 层布线，不进门禁）：文本经语言属性绑定，切换语言即时重绑
 * （浏览器 MutationObserver 全量重译的 JavaFX 等价）。中文原文为键；未命中保持原文。
 */
public final class Tr {

  private final I18n i18n;

  public Tr(I18n i18n) {
    this.i18n = i18n;
  }

  /** 翻译单条（渲染数据文案用，如命令分组/说明）。 */
  public String t(String zh) {
    return i18n.t(zh);
  }

  /** 多行翻译（报告/清单逐行）。 */
  public String tLines(String multiline) {
    return String.join("\n", i18n.tLines(multiline));
  }

  /** 语言变化即重算的文本绑定（VM 动态消息展示侧翻译）。 */
  public StringBinding bind(String zh) {
    return Bindings.createStringBinding(() -> i18n.t(zh), i18n.languageProperty());
  }

  /** 语言变化即重算的文本绑定（取值函数：VM 属性 × 语言）。 */
  public StringBinding bindOf(javafx.beans.value.ObservableValue<?> dependency,
      java.util.concurrent.Callable<String> source) {
    return Bindings.createStringBinding(source, dependency, i18n.languageProperty());
  }

  /** 语言切换回调（面板整体重渲染）。 */
  public void onLanguageChange(Runnable action) {
    i18n.languageProperty().addListener((obs, old, now) -> action.run());
  }

  /** 语言属性本体（作为绑定依赖用）。 */
  public javafx.beans.property.ReadOnlyStringProperty language() {
    return i18n.languageProperty();
  }

  public Label label(String zh) {
    Label label = new Label();
    label.textProperty().bind(bind(zh));
    return label;
  }

  public Button button(String zh) {
    Button button = new Button();
    button.textProperty().bind(bind(zh));
    return button;
  }

  public ToggleButton toggle(String zh) {
    ToggleButton button = new ToggleButton();
    button.textProperty().bind(bind(zh));
    return button;
  }

  public void prompt(TextInputControl control, String zh) {
    control.promptTextProperty().bind(bind(zh));
  }
}
