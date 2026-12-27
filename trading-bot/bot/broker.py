"""Thin wrapper around alpaca-py. Paper trading only, on purpose."""
import time
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from alpaca.common.exceptions import APIError
from alpaca.data.enums import Adjustment, DataFeed
from alpaca.data.historical import StockHistoricalDataClient
from alpaca.data.requests import StockBarsRequest, StockLatestTradeRequest
from alpaca.data.timeframe import TimeFrame
from alpaca.trading.client import TradingClient
from alpaca.trading.enums import OrderClass, OrderSide, OrderType, QueryOrderStatus, TimeInForce
from alpaca.trading.requests import (
    GetOrdersRequest, MarketOrderRequest, StopLossRequest, StopOrderRequest,
)

from .strategy import Bar

NEW_YORK = ZoneInfo("America/New_York")


@dataclass(frozen=True)
class Account:
    equity: float
    previous_equity: float
    cash: float
    blocked: bool


@dataclass(frozen=True)
class Position:
    symbol: str
    qty: float
    entry: float
    price: float
    profit: float


@dataclass(frozen=True)
class OpenOrder:
    id: str
    symbol: str
    is_buy: bool
    is_market: bool


class AlpacaBroker:
    def __init__(self, key: str, secret: str):
        # paper=True is fixed: this bot has no switch for real money.
        self.trading = TradingClient(key, secret, paper=True)
        self.data = StockHistoricalDataClient(key, secret)

    def clock(self) -> tuple[bool, datetime, datetime]:
        """(market is open, current New York time, next open)"""
        c = self.trading.get_clock()
        return c.is_open, c.timestamp.astimezone(NEW_YORK), c.next_open.astimezone(NEW_YORK)

    def account(self) -> Account:
        a = self.trading.get_account()
        return Account(float(a.equity), float(a.last_equity), float(a.cash),
                       bool(a.trading_blocked or a.account_blocked))

    def positions(self) -> dict[str, Position]:
        return {
            p.symbol: Position(p.symbol, float(p.qty), float(p.avg_entry_price),
                               float(p.current_price or 0), float(p.unrealized_pl or 0))
            for p in self.trading.get_all_positions()
        }

    def open_orders(self) -> list[OpenOrder]:
        orders = self.trading.get_orders(GetOrdersRequest(status=QueryOrderStatus.OPEN, limit=500))
        return [OpenOrder(str(o.id), o.symbol, o.side == OrderSide.BUY,
                          o.type == OrderType.MARKET) for o in orders]

    def daily_bars(self, symbols, start: date, before: date) -> dict[str, list[Bar]]:
        """Split/dividend-adjusted daily bars with start <= day < before."""
        # The free plan serves full-market (SIP) history older than 15 minutes.
        end = min(datetime.now(timezone.utc) - timedelta(minutes=20),
                  datetime.combine(before, datetime.min.time(), NEW_YORK))
        result = self.data.get_stock_bars(StockBarsRequest(
            symbol_or_symbols=list(symbols), timeframe=TimeFrame.Day,
            start=datetime.combine(start, datetime.min.time(), NEW_YORK), end=end,
            adjustment=Adjustment.ALL, feed=DataFeed.SIP))
        out = {}
        for symbol in symbols:
            bars = [Bar(b.timestamp.astimezone(NEW_YORK).date(), b.open, b.high, b.low, b.close)
                    for b in result.data.get(symbol, [])]
            out[symbol] = [b for b in bars if b.day < before]
        return out

    def latest_price(self, symbol: str) -> float:
        trades = self.data.get_stock_latest_trade(
            StockLatestTradeRequest(symbol_or_symbols=symbol, feed=DataFeed.IEX))
        return float(trades[symbol].price)

    def already_ordered(self, client_id: str) -> bool:
        try:
            self.trading.get_order_by_client_id(client_id)
            return True
        except APIError as e:
            if e.status_code == 404:
                return False
            raise

    def buy(self, symbol: str, qty: int, stop: float, client_id: str) -> None:
        """Market buy with a stop-loss held at the broker, so it works if the bot is off."""
        self.trading.submit_order(MarketOrderRequest(
            symbol=symbol, qty=qty, side=OrderSide.BUY, time_in_force=TimeInForce.GTC,
            order_class=OrderClass.OTO, stop_loss=StopLossRequest(stop_price=stop),
            client_order_id=client_id))

    def place_stop(self, symbol: str, qty: int, stop: float) -> None:
        self.trading.submit_order(StopOrderRequest(
            symbol=symbol, qty=qty, side=OrderSide.SELL,
            time_in_force=TimeInForce.GTC, stop_price=stop))

    def close(self, symbol: str) -> None:
        """Cancel the symbol's orders (they reserve the shares), then sell everything."""
        for order in self.open_orders():
            if order.symbol == symbol:
                self.trading.cancel_order_by_id(order.id)
        for _ in range(20):
            if not any(o.symbol == symbol for o in self.open_orders()):
                break
            time.sleep(0.5)
        else:
            raise RuntimeError(f"orders for {symbol} were not cancelled in time")
        self.trading.close_position(symbol)
