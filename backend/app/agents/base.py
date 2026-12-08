from abc import ABC, abstractmethod
from typing import Any


class BaseAgent(ABC):
    agent_key: str

    @abstractmethod
    async def run(self, context: dict[str, Any]) -> dict[str, Any]:
        raise NotImplementedError
