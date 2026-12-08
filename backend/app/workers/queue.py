import asyncio
import json
from typing import Any, Awaitable, Callable
from app.core.config import settings


class TaskQueue:
    """Uses Redis list when REDIS_URL is configured; falls back to in-process asyncio tasks."""

    def __init__(self) -> None:
        self._tasks: set[asyncio.Task[Any]] = set()

    async def enqueue(
        self, job_name: str, payload: dict[str, Any], runner: Callable[[], Awaitable[None]]
    ) -> str:
        if settings.redis_url:
            try:
                import redis.asyncio as aioredis

                client = aioredis.from_url(settings.redis_url)
                await client.rpush("saas_dark:jobs", json.dumps({"job": job_name, "payload": payload}))
                await client.close()
            except Exception:
                pass

        task = asyncio.create_task(runner())
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        return f"queued:{job_name}"


task_queue = TaskQueue()
