from typing import Any
from app.agents.editor import EditorAgent
from app.core.supabase_client import SupabaseRestClient

PIPELINE_SEQUENCE = [
    "researcher",
    "scriptwriter",
    "reviewer",
    "narrator",
    "visual",
    "editor",
    "publisher",
]


async def run_render_pipeline(payload: dict[str, Any]) -> dict[str, Any]:
    editor = EditorAgent()
    return await editor.run(payload)


async def run_full_production_async(production_id: str, user_id: str) -> None:
    sb = SupabaseRestClient()
    production = await sb.get_production(production_id)
    if not production:
        return

    await sb.insert_log(
        user_id=user_id,
        production_id=production_id,
        agent_key="editor",
        level="info",
        message="Worker FastAPI recebeu a execução assíncrona da esteira.",
    )
    if production.get("status") == "editing":
        result = await run_render_pipeline(
            {
                "production_id": production_id,
                "user_id": user_id,
                "aspect_ratio": production.get("aspect_ratio", "9:16"),
                "narration_data": production.get("narration_data"),
                "visual_data": production.get("visual_data"),
                "script_data": production.get("script_data"),
                "review_data": production.get("review_data"),
            }
        )
        await sb.update_production(
            production_id,
            {
                "editor_data": result,
                "status": "awaiting_approval",
                "current_agent": "publisher",
                "progress": 92,
            },
        )
