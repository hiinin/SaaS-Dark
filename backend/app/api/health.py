from fastapi import APIRouter
from app.core.config import settings
from app.core.supabase_client import SupabaseRestClient

router = APIRouter()


@router.get("/health")
async def health_check() -> dict[str, object]:
    sb = SupabaseRestClient()
    return {
        "service": "saas-dark-fastapi",
        "status": "ok",
        "environment": settings.environment,
        "supabase_configured": sb.is_configured,
        "redis_configured": bool(settings.redis_url),
    }
