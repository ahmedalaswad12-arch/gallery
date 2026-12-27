"""Long-only moving-average crossover on completed daily bars."""
from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class Bar:
    day: date
    open: float
    high: float
    low: float
    close: float


@dataclass(frozen=True)
class Signal:
    enter: bool  # the fast average crossed above the slow one on the last bar
    exit: bool   # the fast average is at or below the slow one


def signal(closes: list[float], fast: int, slow: int) -> Signal | None:
    """Signal for the last close, or None when there is not enough history."""
    if len(closes) < slow + 1:
        return None

    def above(end: int) -> bool:
        return sum(closes[end - fast:end]) / fast > sum(closes[end - slow:end]) / slow

    n = len(closes)
    now = above(n)
    return Signal(enter=now and not above(n - 1), exit=not now)
