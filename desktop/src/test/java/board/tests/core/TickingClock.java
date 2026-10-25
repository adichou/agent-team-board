package board.tests.core;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

/** 每次取时递增 1 秒的时钟（测试确定性时间戳，test 范围）。 */
public final class TickingClock extends Clock {
  private Instant current;
  private final ZoneId zone;

  public TickingClock(Instant start, ZoneOffset zone) {
    this.current = start;
    this.zone = zone;
  }

  @Override
  public ZoneId getZone() {
    return zone;
  }

  @Override
  public Clock withZone(ZoneId zone) {
    return this;
  }

  @Override
  public synchronized Instant instant() {
    Instant now = current;
    current = current.plusSeconds(1);
    return now;
  }
}
