import tomllib
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Config:
    symbols: tuple[str, ...]
    fast: int = 20
    slow: int = 50
    risk_per_trade: float = 0.01
    stop_loss: float = 0.05
    max_position: float = 0.10
    max_positions: int = 5
    max_daily_loss: float = 0.03
    interval_seconds: int = 300

    def __post_init__(self):
        if not self.symbols or len(set(self.symbols)) != len(self.symbols):
            raise ValueError("symbols must be a non-empty list without duplicates")
        if not 1 <= self.fast < self.slow:
            raise ValueError("strategy must satisfy 1 <= fast < slow")
        for name in ("risk_per_trade", "stop_loss", "max_position", "max_daily_loss"):
            if not 0 < getattr(self, name) < 1:
                raise ValueError(f"{name} must be a fraction between 0 and 1 (5% is 0.05)")
        if self.max_positions < 1 or self.interval_seconds < 30:
            raise ValueError("max_positions must be >= 1 and interval_seconds >= 30")


def load_config(path: Path) -> Config:
    raw = tomllib.loads(path.read_text(encoding="utf-8"))
    symbols = tuple(s.strip().upper() for s in raw.get("symbols", []))
    # An unknown key raises TypeError, so a typo cannot silently disable a limit.
    return Config(symbols, **raw.get("strategy", {}), **raw.get("risk", {}), **raw.get("run", {}))
