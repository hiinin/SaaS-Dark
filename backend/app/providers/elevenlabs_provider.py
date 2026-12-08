import httpx
from app.providers.base import BaseTTSProvider


class ElevenLabsTTSProvider(BaseTTSProvider):
    name = "elevenlabs"

    def __init__(self, api_key: str) -> None:
        self.api_key = api_key

    async def synthesize(
        self, text: str, voice_id: str = "21m00Tcm4TlvDq8ikWAM", model_id: str = "eleven_multilingual_v2"
    ) -> bytes:
        async with httpx.AsyncClient(timeout=90) as client:
            res = await client.post(
                f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}",
                headers={
                    "xi-api-key": self.api_key,
                    "Content-Type": "application/json",
                    "Accept": "audio/mpeg",
                },
                json={"text": text, "model_id": model_id},
            )
            res.raise_for_status()
            return res.content
