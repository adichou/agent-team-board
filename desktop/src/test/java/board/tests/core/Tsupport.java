package board.tests.core;

import board.core.AtbException;

/** 测试支撑（test 范围，不入覆盖率门禁）。 */
public final class Tsupport {
  private Tsupport() {}

  /** 断言抛出 AtbException 并返回异常（供校验消息）。 */
  public static AtbException expectAtb(Runnable run) {
    try {
      run.run();
    } catch (AtbException e) {
      return e;
    }
    throw new AssertionError("预期抛出 AtbException，但未抛出");
  }

  /** 断言抛出指定类型异常并返回。 */
  public static RuntimeException expect(Class<? extends RuntimeException> type, Runnable run) {
    try {
      run.run();
    } catch (RuntimeException e) {
      if (type.isInstance(e)) {
        @SuppressWarnings("unchecked")
        RuntimeException cast = (RuntimeException) e;
        return cast;
      }
      throw e;
    }
    throw new AssertionError("预期抛出 " + type.getName() + "，但未抛出");
  }
}
