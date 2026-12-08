from typing import Any
import httpx
from app.providers.base import BaseLLMProvider


class OpenAILLMProvider(BaseLLMProvider):
    name = "openai"

    def __init__(self, api_key: str) -> None:
        self.api_key = api_key

    async def complete(
        self, model: str, messages: list[dict[str, str]], temperature: float = 0.6
    ) -> dict[str, Any]:
        async with httpx.AsyncClient(timeout=60) as client:
            res = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": model,
                    "messages": messages,
                    "temperature": temperature,
                    "response_format": {"type": "json_object"},
                },
            )
            res.raise_for_status()
            return res.json()
