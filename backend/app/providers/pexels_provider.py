from typing import Any
import httpx
from app.providers.base import BaseVisualProvider


class PexelsVisualProvider(BaseVisualProvider):
    name = "pexels"

    def __init__(self, api_key: str) -> None:
        self.api_key = api_key

    async def search_media(
        self, query: str, orientation: str = "portrait", per_page: int = 3
    ) -> list[dict[str, Any]]:
        async with httpx.AsyncClient(timeout=30) as client:
            res = await client.get(
                "https://api.pexels.com/videos/search",
                headers={"Authorization": self.api_key},
                params={"query": query, "orientation": orientation, "per_page": per_page},
            )
            res.raise_for_status()
            return res.json().get("videos", [])
