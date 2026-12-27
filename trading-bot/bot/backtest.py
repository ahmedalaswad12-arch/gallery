"""Daily portfolio backtest using the same signal and sizing code as the live bot."""
from dataclasses import dataclass, field
from datetime import date

from .config import Config
from .risk import position_size, stop_price
from .strategy import Bar, signal

SLIPPAGE = 0.0005  # paid on every fill


@dataclass
class Trade:
    symbol: str
    entry_day: date
    exit_day: date
    profit: float
    reason: str


@dataclass
class Result:
    start_cash: float
    curve: list[tuple[date, float]] = field(default_factory=list)
    trades: list[Trade] = field(default_factory=list)
    buy_and_hold: float = 0.0

    @property
    def total_return(self) -> float:
        return self.curve[-1][1] / self.start_cash - 1

    @property
    def max_drawdown(self) -> float:
        peak, worst = self.start_cash, 0.0
        for _, equity in self.curve:
            peak = max(peak, equity)
            worst = max(worst, 1 - equity / peak)
        return worst

    @property
    def win_rate(self) -> float:
        return sum(t.profit > 0 for t in self.trades) / len(self.trades) if self.trades else 0.0


def backtest(history: dict[str, list[Bar]], cfg: Config, cash: float, start: date) -> Result:
    """Signals use a day's close and fill at that symbol's next open. No look-ahead."""
    result = Result(cash)
    index = {s: {b.day: i for i, b in enumerate(bars)} for s, bars in history.items()}
    days = sorted({b.day for bars in history.values() for b in bars if b.day >= start})
    if not days:
        raise ValueError("no price data in the requested period")
    held: dict[str, dict] = {}
    last: dict[str, float] = {}

    def sell(symbol, price, day, reason):
        nonlocal cash
        p = held.pop(symbol)
        price *= 1 - SLIPPAGE
        cash += p["qty"] * price
        result.trades.append(Trade(symbol, p["day"], day, p["qty"] * (price - p["entry"]), reason))

    equity = cash
    for day in days:
        today = {s: (history[s], index[s][day]) for s in cfg.symbols if day in index.get(s, {})}
        signals = {
            s: signal([b.close for b in bars[max(0, i - cfg.slow - 1):i]], cfg.fast, cfg.slow)
            for s, (bars, i) in today.items()
        }
        for s, (bars, i) in today.items():
            if s in held and signals[s] and signals[s].exit:
                sell(s, bars[i].open, day, "signal")
        for s, (bars, i) in today.items():
            sig = signals[s]
            if s in held or not sig or not sig.enter or len(held) >= cfg.max_positions:
                continue
            price = bars[i].open * (1 + SLIPPAGE)
            qty = position_size(equity, cash, price, cfg)
            if qty:
                cash -= qty * price
                held[s] = {"qty": qty, "entry": price, "stop": stop_price(price, cfg), "day": day}
        for s, (bars, i) in today.items():
            if s in held and bars[i].low <= held[s]["stop"]:
                # A gap through the stop fills at the open, not at the stop price.
                sell(s, min(bars[i].open, held[s]["stop"]), day, "stop")
            last[s] = bars[i].close
        equity = cash + sum(p["qty"] * last[s] for s, p in held.items())
        result.curve.append((day, equity))

    for s in list(held):
        sell(s, last[s], days[-1], "end")
    result.curve[-1] = (days[-1], cash)

    returns = []
    for bars in history.values():
        window = [b for b in bars if b.day >= start]
        if window:
            returns.append(window[-1].close / window[0].open - 1)
    result.buy_and_hold = sum(returns) / len(returns)
    return result
