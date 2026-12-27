import argparse
import logging
import os
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path

from dotenv import load_dotenv

from .backtest import backtest
from .broker import NEW_YORK, AlpacaBroker
from .config import load_config
from .engine import Engine

ROOT = Path(__file__).resolve().parent.parent
log = logging.getLogger("bot")


def main() -> int:
    parser = argparse.ArgumentParser(prog="python -m bot", description="Alpaca paper-trading bot")
    parser.add_argument("--config", type=Path, default=ROOT / "config.toml")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("status", help="show the account and open positions")
    bt = sub.add_parser("backtest", help="test the strategy on past prices")
    bt.add_argument("--years", type=float, default=5)
    bt.add_argument("--cash", type=float, default=100_000)
    run = sub.add_parser("run", help="trade on the paper account")
    run.add_argument("--once", action="store_true", help="run one cycle and exit")
    run.add_argument("--dry-run", action="store_true", help="log orders without sending them")
    args = parser.parse_args()

    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s",
        handlers=[logging.StreamHandler(),
                  logging.FileHandler(ROOT / "bot.log", encoding="utf-8")])
    cfg = load_config(args.config)
    load_dotenv(ROOT / ".env")
    key, secret = os.getenv("APCA_API_KEY_ID"), os.getenv("APCA_API_SECRET_KEY")
    if not key or not secret:
        print("Missing keys: copy .env.example to .env and add your Alpaca PAPER keys.",
              file=sys.stderr)
        return 2
    broker = AlpacaBroker(key, secret)

    if args.command == "status":
        account = broker.account()
        print(f"Equity {account.equity:,.2f}  Cash {account.cash:,.2f}  "
              f"Today {account.equity - account.previous_equity:+,.2f}")
        for p in broker.positions().values():
            print(f"{p.symbol:6} {p.qty:g} @ {p.entry:.2f}  now {p.price:.2f}  P/L {p.profit:+,.2f}")
        return 0

    if args.command == "backtest":
        today = datetime.now(NEW_YORK).date()
        start = today - timedelta(days=round(args.years * 365.25))
        history = broker.daily_bars(cfg.symbols, start - timedelta(days=cfg.slow * 2 + 30), today)
        r = backtest(history, cfg, args.cash, start)
        print(f"Period        {r.curve[0][0]} to {r.curve[-1][0]}\n"
              f"Final equity  {r.curve[-1][1]:,.2f}\n"
              f"Return        {r.total_return:+.1%}\n"
              f"Buy and hold  {r.buy_and_hold:+.1%}  (same symbols, equal weights)\n"
              f"Max drawdown  {r.max_drawdown:.1%}\n"
              f"Trades        {len(r.trades)}, {r.win_rate:.0%} profitable")
        return 0

    engine = Engine(broker, cfg, ROOT / "state.json", args.dry_run)
    if args.once:
        return 0 if engine.run_once() else 1
    log.info("Paper bot started for %s. Press Ctrl+C to stop.", ", ".join(cfg.symbols))
    while True:
        try:
            engine.run_once()
        except Exception:
            log.exception("Cycle failed, will retry")
        time.sleep(cfg.interval_seconds)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("Stopped. Stop-loss orders stay active at Alpaca.")
