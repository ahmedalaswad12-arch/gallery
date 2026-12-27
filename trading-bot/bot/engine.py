"""One trading cycle: protect and exit positions first, then look for entries."""
import json
import logging
from datetime import date, timedelta
from pathlib import Path

from .config import Config
from .risk import daily_loss_hit, position_size, stop_price
from .strategy import signal

log = logging.getLogger("bot")


class Engine:
    def __init__(self, broker, cfg: Config, state_file: Path, dry_run: bool = False):
        self.broker, self.cfg, self.state_file, self.dry_run = broker, cfg, state_file, dry_run

    def _act(self, message: str, action, *args) -> bool:
        """Run one order action. A failure is logged and must not stop the other symbols."""
        if self.dry_run:
            log.info("[dry-run] %s", message)
            return True
        try:
            action(*args)
        except Exception as e:
            log.error("FAILED %s: %s", message, e)
            self.errors += 1
            return False
        log.info(message)
        return True

    def _halted(self, today: date, account) -> bool:
        """Once the daily limit is hit, stay halted that day even if equity recovers."""
        try:
            halted_on = json.loads(self.state_file.read_text())["halted_on"]
        except FileNotFoundError:
            halted_on = None
        if halted_on == today.isoformat():
            return True
        if not daily_loss_hit(account.equity, account.previous_equity, self.cfg):
            return False
        log.warning("Daily loss limit hit: no new buys today")
        if not self.dry_run:
            self.state_file.write_text(json.dumps({"halted_on": today.isoformat()}))
        return True

    def run_once(self) -> bool:
        """Returns False if any action failed."""
        self.errors = 0
        cfg, broker = self.cfg, self.broker
        is_open, now, next_open = broker.clock()
        if not is_open:
            log.info("Market closed. Next open: %s", next_open.strftime("%Y-%m-%d %H:%M %Z"))
            return True

        today = now.date()
        account = broker.account()
        halted = self._halted(today, account)
        positions = broker.positions()
        orders = broker.open_orders()
        history = broker.daily_bars(cfg.symbols, today - timedelta(days=cfg.slow * 2 + 30), today)

        signals = {}
        for symbol in cfg.symbols:
            bars = history[symbol]
            if not bars or (today - bars[-1].day).days > 5:
                log.warning("%s: no recent price data", symbol)
                continue
            signals[symbol] = signal([b.close for b in bars], cfg.fast, cfg.slow)
            if signals[symbol] is None:
                log.warning("%s: not enough price history", symbol)

        for symbol in cfg.symbols:
            position = positions.get(symbol)
            if position is None or position.qty <= 0:
                continue
            pending = [o for o in orders if o.symbol == symbol]
            if any(o.is_market for o in pending):
                continue  # an entry or exit is still being filled
            sig = signals.get(symbol)
            if sig and sig.exit:
                self._act(f"SELL {symbol} (trend ended)", broker.close, symbol)
            elif not pending:
                # The stop can vanish, e.g. Alpaca expires GTC orders after 90 days.
                stop = stop_price(position.entry, cfg)
                if position.price <= stop:
                    self._act(f"SELL {symbol} (below stop)", broker.close, symbol)
                elif int(position.qty) > 0:
                    self._act(f"STOP {symbol} at {stop}", broker.place_stop,
                              symbol, int(position.qty), stop)

        if halted or account.blocked:
            log.warning("New buys are paused (%s)", "daily loss" if halted else "account blocked")
            return self.errors == 0

        busy = set(positions) | {o.symbol for o in orders}
        cash = account.cash
        for symbol in cfg.symbols:
            sig = signals.get(symbol)
            if not sig or not sig.enter or symbol in busy:
                continue
            if len(busy) >= cfg.max_positions:
                log.info("%s: buy signal skipped, position limit reached", symbol)
                continue
            # One buy per signal: Alpaca rejects a repeated client order id, and the
            # check below avoids re-buying after being stopped out the same day.
            client_id = f"sma-{symbol}-{history[symbol][-1].day}"
            try:
                if broker.already_ordered(client_id):
                    continue
                price = broker.latest_price(symbol)
            except Exception as e:
                log.error("%s: skipped, lookup failed: %s", symbol, e)
                self.errors += 1
                continue
            qty = position_size(account.equity, cash, price, cfg)
            if qty < 1:
                log.info("%s: buy signal skipped, not enough money for one share", symbol)
                continue
            stop = stop_price(price, cfg)
            busy.add(symbol)
            cash -= qty * price
            self._act(f"BUY {qty} {symbol} near {price:.2f}, stop {stop}",
                      broker.buy, symbol, qty, stop, client_id)

        log.info("Cycle done. Equity %.2f, positions %d", account.equity, len(positions))
        return self.errors == 0
