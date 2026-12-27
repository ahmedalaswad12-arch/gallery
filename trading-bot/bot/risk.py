from .config import Config


def stop_price(entry: float, cfg: Config) -> float:
    return round(entry * (1 - cfg.stop_loss), 2)


def position_size(equity: float, cash: float, price: float, cfg: Config) -> int:
    """Whole shares to buy, limited by risk, position size and cash (no margin)."""
    if price <= 0 or equity <= 0 or cash <= 0:
        return 0
    by_risk = equity * cfg.risk_per_trade / (price * cfg.stop_loss)
    by_value = equity * cfg.max_position / price
    # Keep 1% of cash spare: a market order can fill above the quoted price.
    by_cash = cash * 0.99 / price
    return int(min(by_risk, by_value, by_cash))


def daily_loss_hit(equity: float, previous_equity: float, cfg: Config) -> bool:
    return previous_equity > 0 and equity <= previous_equity * (1 - cfg.max_daily_loss)
