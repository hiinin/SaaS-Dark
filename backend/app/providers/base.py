from abc import ABC, abstractmethod
from typing import Any


class BaseLLMProvider(ABC):
    name: str

    @abstractmethod
    async def complete(
        self, model: str, messages: list[dict[str, str]], temperature: float = 0.6
    ) -> dict[str, Any]:
        raise NotImplementedError


class BaseTTSProvider(ABC):
    name: str

    @abstractmethod
    async def synthesize(self, text: str, voice_id: str, model_id: str) -> bytes:
        raise NotImplementedError


class BaseVisualProvider(ABC):
    name: str

    @abstractmethod
    async def search_media(
        self, query: str, orientation: str = "portrait", per_page: int = 3
    ) -> list[dict[str, Any]]:
        raise NotImplementedError


class BasePublisherAdapter(ABC):
    platform: str

    @abstractmethod
    async def publish(self, payload: dict[str, Any], access_token: str) -> dict[str, Any]:
        raise NotImplementedError
