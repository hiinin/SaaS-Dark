from typing import Any
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from app.core.security import verify_internal_secret
from app.workers.pipeline_runner import run_full_production_async, run_render_pipeline
from app.workers.queue import task_queue

router = APIRouter(prefix="/api/v1/productions", tags=["productions"])


class RenderRequest(BaseModel):
    user_id: str
    aspect_ratio: str = "9:16"
    narration_data: dict[str, Any] | None = None
    visual_data: dict[str, Any] | None = None
    script_data: dict[str, Any] | None = None
    review_data: dict[str, Any] | None = None


class RunRequest(BaseModel):
    user_id: str


@router.post("/{production_id}/render", dependencies=[Depends(verify_internal_secret)])
async def render_production(production_id: str, body: RenderRequest) -> dict[str, Any]:
    return await run_render_pipeline(
        {
            "production_id": production_id,
            "user_id": body.user_id,
            "aspect_ratio": body.aspect_ratio,
            "narration_data": body.narration_data,
            "visual_data": body.visual_data,
            "script_data": body.script_data,
            "review_data": body.review_data,
        }
    )


@router.post("/{production_id}/run", dependencies=[Depends(verify_internal_secret)])
async def enqueue_production(production_id: str, body: RunRequest) -> dict[str, str]:
    job_id = await task_queue.enqueue(
        job_name=f"run:{production_id}",
        payload={"production_id": production_id, "user_id": body.user_id},
        runner=lambda: run_full_production_async(production_id, body.user_id),
    )
    return {"status": "queued", "job_id": job_id, "production_id": production_id}
