from datetime import date, datetime, timedelta

import pytest

from bot.backtest import backtest
from bot.broker import NEW_YORK, Account, OpenOrder, Position
from bot.config import Config, load_config
from bot.engine import Engine
from bot.risk import position_size
from bot.strategy import Bar, signal

CFG = Config(("AAA", "BBB"), fast=2, slow=3)
TODAY = date(2026, 3, 11)
UP = [10, 9, 8, 12]     # crosses up on the last bar
DOWN = [10, 11, 12, 5]  # fast average below slow
HOLD = [10, 11, 12, 13]  # already up, no new cross


def bars(closes, last=TODAY - timedelta(days=1)):
    n = len(closes)
    return [Bar(last - timedelta(days=n - 1 - i), c, c, c, c) for i, c in enumerate(closes)]


class FakeBroker:
    def __init__(self, a=HOLD, b=HOLD, equity=100_000, positions=(), orders=(), is_open=True):
        self.history = {"AAA": bars(a), "BBB": bars(b)}
        self.equity, self.is_open = equity, is_open
        self.pos = {p.symbol: p for p in positions}
        self.orders, self.calls, self.ids = list(orders), [], set()
        self.fail_buy = False

    def clock(self):
        now = datetime(2026, 3, 11, 11, tzinfo=NEW_YORK)
        return self.is_open, now, now

    def account(self): return Account(self.equity, 100_000, 50_000, False)
    def positions(self): return self.pos
    def open_orders(self): return self.orders
    def daily_bars(self, symbols, start, before): return self.history
    def latest_price(self, symbol): return 100.0
    def already_ordered(self, client_id): return client_id in self.ids

    def buy(self, symbol, qty, stop, client_id):
        if self.fail_buy and symbol == "AAA":
            raise RuntimeError("rejected")
        self.ids.add(client_id)
        self.calls.append(("buy", symbol, qty, stop))

    def place_stop(self, *a): self.calls.append(("stop", *a))
    def close(self, symbol): self.calls.append(("close", symbol))


def run(broker, tmp_path, cfg=CFG, **kw):
    ok = Engine(broker, cfg, tmp_path / "state.json", **kw).run_once()
    return ok, broker.calls


def pos(symbol="AAA", qty=10, entry=100.0, price=110.0):
    return Position(symbol, qty, entry, price, 0)


STOP = OpenOrder("1", "AAA", False, False)


def test_signal():
    assert signal([1, 2, 3], 2, 3) is None
    assert signal(UP, 2, 3).enter
    assert signal(DOWN, 2, 3).exit
    s = signal(HOLD, 2, 3)
    assert not s.enter and not s.exit


def test_position_size_limits():
    assert position_size(100_000, 100_000, 100, CFG) == 100                    # 10% cap
    wide = Config(("A",), stop_loss=0.2)
    assert position_size(100_000, 100_000, 100, wide) == 50                    # 1% risk
    assert position_size(100_000, 1_000, 100, CFG) == 9                        # cash
    assert position_size(100_000, -5, 100, CFG) == 0


def test_buys_once_per_signal(tmp_path):
    b = FakeBroker(a=UP)
    run(b, tmp_path)
    _, calls = run(b, tmp_path)
    assert calls == [("buy", "AAA", 100, 95.0)]


def test_market_closed_and_dry_run_send_nothing(tmp_path):
    assert run(FakeBroker(a=UP, is_open=False), tmp_path) == (True, [])
    assert run(FakeBroker(a=UP, equity=90_000), tmp_path, dry_run=True) == (True, [])
    assert not (tmp_path / "state.json").exists()


def test_exit_on_trend_end(tmp_path):
    assert run(FakeBroker(a=DOWN, positions=[pos()], orders=[STOP]), tmp_path)[1] == [("close", "AAA")]


def test_no_double_exit_while_sell_pending(tmp_path):
    pending = OpenOrder("2", "AAA", False, True)
    assert run(FakeBroker(a=DOWN, positions=[pos()], orders=[pending]), tmp_path)[1] == []


def test_missing_stop_is_restored(tmp_path):
    assert run(FakeBroker(positions=[pos()]), tmp_path)[1] == [("stop", "AAA", 10, 95.0)]
    assert run(FakeBroker(positions=[pos(price=90)]), tmp_path)[1] == [("close", "AAA")]
    assert run(FakeBroker(positions=[pos()], orders=[STOP]), tmp_path)[1] == []


def test_daily_loss_halts_buys_all_day_but_not_exits(tmp_path):
    b = FakeBroker(a=DOWN, b=UP, equity=96_000, positions=[pos()], orders=[STOP])
    assert run(b, tmp_path)[1] == [("close", "AAA")]
    assert run(FakeBroker(b=UP, equity=100_000), tmp_path)[1] == []


def test_position_limit(tmp_path):
    cfg = Config(("AAA", "BBB"), fast=2, slow=3, max_positions=1)
    assert len(run(FakeBroker(a=UP, b=UP), tmp_path, cfg)[1]) == 1


def test_one_failure_does_not_block_others(tmp_path):
    b = FakeBroker(a=UP, b=UP)
    b.fail_buy = True
    ok, calls = run(b, tmp_path)
    assert not ok and [c[1] for c in calls] == ["BBB"]


def test_stale_data_is_ignored(tmp_path):
    b = FakeBroker(a=UP)
    b.history["AAA"] = bars(UP, TODAY - timedelta(days=10))
    assert run(b, tmp_path)[1] == []


def test_backtest_fills_next_open_and_gap_stop():
    d = date(2026, 1, 1)
    rows = [(10, 10, 10, 10), (9, 9, 9, 9), (8, 8, 8, 8), (12, 12, 12, 12),  # cross at 12
            (20, 21, 20, 21),                                             # filled at open 20
            (15, 16, 14, 16)]                                             # gaps below stop 19
    hist = {"AAA": [Bar(d + timedelta(days=i), *r) for i, r in enumerate(rows)]}
    cfg = Config(("AAA",), fast=2, slow=3)
    r = backtest(hist, cfg, 100_000, d)
    (t,) = r.trades
    assert (t.entry_day, t.exit_day, t.reason) == (d + timedelta(days=4), d + timedelta(days=5), "stop")
    qty = int(10_000 / (20 * 1.0005))
    assert t.profit == pytest.approx(qty * (15 * 0.9995 - 20 * 1.0005))
    assert r.curve[-1][1] == pytest.approx(100_000 + t.profit)


def test_config(tmp_path):
    from pathlib import Path
    load_config(Path(__file__).parent.parent / "config.toml")
    with pytest.raises(ValueError):
        Config(("A",), stop_loss=5)
    bad = tmp_path / "c.toml"
    bad.write_text('symbols=["A"]\n[risk]\nstop_los=0.1\n')
    with pytest.raises(TypeError):
        load_config(bad)
