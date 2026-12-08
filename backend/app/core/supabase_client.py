from typing import Any
import httpx
from app.core.config import settings


class SupabaseRestClient:
    """Lightweight async Supabase PostgREST + Storage client."""

    def __init__(self) -> None:
        self.base_url = settings.supabase_url.rstrip("/")
        self.service_key = settings.supabase_service_role_key

    @property
    def is_configured(self) -> bool:
        return bool(self.base_url and self.service_key)

    def _headers(self) -> dict[str, str]:
        return {
            "apikey": self.service_key,
            "Authorization": f"Bearer {self.service_key}",
            "Content-Type": "application/json",
        }

    async def get_production(self, production_id: str) -> dict[str, Any] | None:
        if not self.is_configured:
            return None
        async with httpx.AsyncClient(timeout=20) as client:
            res = await client.get(
                f"{self.base_url}/rest/v1/productions?id=eq.{production_id}&select=*",
                headers=self._headers(),
            )
            res.raise_for_status()
            rows = res.json()
            return rows[0] if rows else None

    async def update_production(self, production_id: str, payload: dict[str, Any]) -> None:
        if not self.is_configured:
            return
        async with httpx.AsyncClient(timeout=20) as client:
            res = await client.patch(
                f"{self.base_url}/rest/v1/productions?id=eq.{production_id}",
                headers=self._headers(),
                json=payload,
            )
            res.raise_for_status()

    async def insert_log(
        self,
        user_id: str,
        production_id: str,
        agent_key: str | None,
        level: str,
        message: str,
    ) -> None:
        if not self.is_configured:
            return
        async with httpx.AsyncClient(timeout=20) as client:
            await client.post(
                f"{self.base_url}/rest/v1/production_logs",
                headers=self._headers(),
                json={
                    "user_id": user_id,
                    "production_id": production_id,
                    "agent_key": agent_key,
                    "level": level,
                    "message": message,
                },
            )

    async def upload_storage_file(
        self, bucket: str, path: str, content: bytes, content_type: str
    ) -> str:
        if not self.is_configured:
            return ""
        async with httpx.AsyncClient(timeout=120) as client:
            res = await client.post(
                f"{self.base_url}/storage/v1/object/{bucket}/{path}",
                headers={
                    "apikey": self.service_key,
                    "Authorization": f"Bearer {self.service_key}",
                    "Content-Type": content_type,
                    "x-upsert": "true",
                },
                content=content,
            )
            res.raise_for_status()

            sign_res = await client.post(
                f"{self.base_url}/storage/v1/object/sign/{bucket}/{path}",
                headers=self._headers(),
                json={"expiresIn": 604800},
            )
            sign_res.raise_for_status()
            signed_path = sign_res.json().get("signedURL", "")
            return f"{self.base_url}/storage/v1{signed_path}"
