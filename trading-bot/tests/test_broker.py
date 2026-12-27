"""Runs the real alpaca-py client against canned HTTP replies."""
import json
from datetime import date

import pytest
import requests

from bot.broker import AlpacaBroker


@pytest.fixture
def http(monkeypatch):
    sent, replies = [], {}

    def fake(self, method, url, **kw):
        sent.append((method, url, kw))
        status, body = next(v for k, v in replies.items() if k in url)
        r = requests.Response()
        r.status_code, r._content, r.url = status, json.dumps(body).encode(), url
        return r

    monkeypatch.setattr(requests.Session, "request", fake)
    return sent, replies


ORDER = {
    "id": "61e69015-8549-4bfd-b9c3-01e75843f47d", "client_order_id": "x", "symbol": "AAPL",
    "created_at": "2026-03-11T15:00:00Z", "updated_at": "2026-03-11T15:00:00Z",
    "submitted_at": "2026-03-11T15:00:00Z", "order_class": "oto", "time_in_force": "gtc",
    "status": "accepted", "extended_hours": False, "side": "buy", "type": "market",
    "order_type": "market", "qty": "5",
}


def test_buy_goes_to_paper_with_stop(http):
    sent, replies = http
    replies["/orders"] = (200, ORDER)
    AlpacaBroker("k", "s").buy("AAPL", 5, 95.0, "x")
    method, url, kw = sent[0]
    assert method == "POST" and url == "https://paper-api.alpaca.markets/v2/orders"
    body = kw["json"]
    assert body["order_class"] == "oto" and body["stop_loss"]["stop_price"] == 95.0
    assert (body["side"], body["qty"], body["client_order_id"]) == ("buy", 5, "x")


def test_open_orders_and_duplicate_lookup(http):
    _, replies = http
    b = AlpacaBroker("k", "s")
    replies["by_client_order_id"] = (404, {"code": 40410000, "message": "order not found"})
    replies["/orders"] = (200, [ORDER])
    assert not b.already_ordered("x")
    (o,) = b.open_orders()
    assert o.is_buy and o.is_market
    replies["by_client_order_id"] = (403, {"code": 1, "message": "forbidden"})
    with pytest.raises(Exception):
        b.already_ordered("x")


def test_bars_exclude_current_day(http):
    sent, replies = http
    row = {"o": 1, "h": 2, "l": 1, "c": 2, "v": 1, "n": 1, "vw": 1}
    replies["/bars"] = (200, {"next_page_token": None, "bars": {"AAPL": [
        {**row, "t": "2026-03-10T04:00:00Z"}, {**row, "t": "2026-03-11T04:00:00Z"}]}})
    out = AlpacaBroker("k", "s").daily_bars(["AAPL", "MSFT"], date(2026, 1, 1), date(2026, 3, 11))
    assert [b.day for b in out["AAPL"]] == [date(2026, 3, 10)] and out["MSFT"] == []
