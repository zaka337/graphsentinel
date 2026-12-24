import time
from collections import defaultdict, deque


class RateLimiter:
    """Sliding window kept in memory. It covers one server process; several processes
    would each count separately."""

    def __init__(self, limit: int, window_seconds: int):
        self.limit, self.window = limit, window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def hit(self, key: str) -> int:
        """Record an attempt. Returns 0 if allowed, otherwise the seconds to wait."""
        now = time.monotonic()
        if len(self._hits) > 10_000:
            self._drop_expired(now)
        hits = self._hits[key]
        while hits and hits[0] <= now - self.window:
            hits.popleft()
        if len(hits) >= self.limit:
            return int(hits[0] + self.window - now) + 1
        hits.append(now)
        return 0

    def reset(self, key: str) -> None:
        self._hits.pop(key, None)

    def _drop_expired(self, now: float) -> None:
        for key in [k for k, hits in self._hits.items() if not hits or hits[-1] <= now - self.window]:
            del self._hits[key]
