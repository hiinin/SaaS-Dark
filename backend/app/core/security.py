from fastapi import Header, HTTPException, status
from app.core.config import settings


async def verify_internal_secret(authorization: str | None = Header(default=None)) -> None:
    if not settings.fastapi_internal_secret:
        return
    expected = f"Bearer {settings.fastapi_internal_secret}"
    if authorization != expected:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal worker authorization token.",
        )
