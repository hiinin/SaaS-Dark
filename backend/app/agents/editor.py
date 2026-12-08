import asyncio
import math
import os
import shutil
from pathlib import Path
from typing import Any
import httpx

from app.agents.base import BaseAgent
from app.core.config import settings
from app.core.errors import DomainError
from app.core.supabase_client import SupabaseRestClient


def format_srt_timestamp(seconds: float) -> str:
    ms = int(round((seconds - math.floor(seconds)) * 1000))
    total = int(math.floor(seconds))
    hrs = total // 3600
    mins = (total % 3600) // 60
    secs = total % 60
    return f"{hrs:02d}:{mins:02d}:{secs:02d},{ms:03d}"


def build_srt_subtitles(narration_text: str, total_duration: float = 30.0) -> str:
    """Split narration text into evenly-timed SRT subtitle blocks."""
    words = narration_text.strip().split()
    if not words:
        return ""
    chunk_size = 7
    chunks = [" ".join(words[i : i + chunk_size]) for i in range(0, len(words), chunk_size)]
    per_chunk = max(1.5, total_duration / len(chunks))

    lines: list[str] = []
    for idx, chunk in enumerate(chunks, start=1):
        start_s = (idx - 1) * per_chunk
        end_s = min(total_duration, idx * per_chunk)
        lines.append(f"{idx}")
        lines.append(f"{format_srt_timestamp(start_s)} --> {format_srt_timestamp(end_s)}")
        lines.append(chunk)
        lines.append("")
    return "\n".join(lines)


def build_ffmpeg_command(
    visual_paths: list[str],
    audio_path: str,
    subtitle_path: str | None,
    output_path: str,
    aspect_ratio: str = "9:16",
    music_path: str | None = None,
    music_volume: float = 0.12,
) -> list[str]:
    """Construct an FFmpeg command supporting 9:16 (1080x1920) & 16:9 (1920x1080)."""
    if not visual_paths:
        raise DomainError("Nenhum arquivo visual disponível para montagem FFmpeg.")

    width, height = (1080, 1920) if aspect_ratio == "9:16" else (1920, 1080)

    cmd: list[str] = ["ffmpeg", "-y"]

    # Input visual clips / images
    for path in visual_paths:
        if path.lower().endswith((".png", ".jpg", ".jpeg", ".webp")):
            cmd.extend(["-loop", "1", "-t", "6", "-i", path])
        else:
            cmd.extend(["-i", path])

    audio_idx = len(visual_paths)
    cmd.extend(["-i", audio_path])

    music_idx: int | None = None
    if music_path:
        music_idx = audio_idx + 1
        cmd.extend(["-stream_loop", "-1", "-i", music_path])

    # Build filtergraph: scale & crop every visual stream to exact target resolution, concat
    filter_parts: list[str] = []
    concat_inputs: list[str] = []
    for i in range(len(visual_paths)):
        filter_parts.append(
            f"[{i}:v]scale={width}:{height}:force_original_aspect_ratio=increase,"
            f"crop={width}:{height},setsar=1,fps=30[v{i}]"
        )
        concat_inputs.append(f"[v{i}]")

    filter_parts.append(f"{''.join(concat_inputs)}concat=n={len(visual_paths)}:v=1:a=0[vcat]")

    video_out_label = "[vcat]"
    if subtitle_path:
        escaped_srt = subtitle_path.replace("\\", "/").replace(":", "\\:")
        filter_parts.append(
            f"[vcat]subtitles='{escaped_srt}':force_style='FontSize=20,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=2'[vsub]"
        )
        video_out_label = "[vsub]"

    audio_out_label = f"{audio_idx}:a"
    if music_idx is not None:
        filter_parts.append(
            f"[{music_idx}:a]volume={music_volume}[bgm];[{audio_idx}:a][bgm]amix=inputs=2:duration=first:dropout_transition=2[aout]"
        )
        audio_out_label = "[aout]"

    cmd.extend(
        [
            "-filter_complex",
            ";".join(filter_parts),
            "-map",
            video_out_label,
            "-map",
            audio_out_label,
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-shortest",
            output_path,
        ]
    )
    return cmd


class EditorAgent(BaseAgent):
    agent_key = "editor"

    async def run(self, context: dict[str, Any]) -> dict[str, Any]:
        if not shutil.which("ffmpeg"):
            raise DomainError(
                "FFmpeg não encontrado no ambiente do worker. Instale ffmpeg no sistema ou use o Dockerfile."
            )

        production_id = str(context["production_id"])
        user_id = str(context["user_id"])
        aspect_ratio = str(context.get("aspect_ratio", "9:16"))
        narration_data = context.get("narration_data") or {}
        visual_data = context.get("visual_data") or {}
        script_data = context.get("script_data") or {}
        review_data = context.get("review_data") or {}

        audio_url = narration_data.get("signed_url")
        if not audio_url:
            raise DomainError("Narração (signed_url) obrigatória antes da edição.")

        work_dir = Path(settings.media_temp_dir) / production_id
        work_dir.mkdir(parents=True, exist_ok=True)

        audio_file = work_dir / "narration.mp3"
        async with httpx.AsyncClient(timeout=120) as client:
            audio_res = await client.get(audio_url)
            audio_res.raise_for_status()
            audio_file.write_bytes(audio_res.content)

            visual_files: list[str] = []
            for idx, asset in enumerate((visual_data.get("assets") or [])[:5]):
                asset_url = asset.get("url")
                if not asset_url:
                    continue
                ext = ".png" if asset.get("type") == "image" else ".mp4"
                target = work_dir / f"scene_{idx}{ext}"
                v_res = await client.get(asset_url)
                if v_res.is_success:
                    target.write_bytes(v_res.content)
                    visual_files.append(str(target))

        if not visual_files:
            raise DomainError("Falha ao baixar arquivos visuais para renderização FFmpeg.")

        narration_text = str(
            review_data.get("revised_narration_text")
            or script_data.get("full_narration_text")
            or ""
        )
        duration = float(narration_data.get("duration_seconds") or 30.0)
        srt_content = build_srt_subtitles(narration_text, duration)
        srt_file = work_dir / "subtitles.srt"
        srt_path: str | None = None
        if srt_content:
            srt_file.write_text(srt_content, encoding="utf-8")
            srt_path = str(srt_file)

        output_mp4 = work_dir / "final_render.mp4"
        cmd = build_ffmpeg_command(
            visual_paths=visual_files,
            audio_path=str(audio_file),
            subtitle_path=srt_path,
            output_path=str(output_mp4),
            aspect_ratio=aspect_ratio,
        )

        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        _stdout, stderr = await proc.communicate()
        if proc.returncode != 0:
            raise DomainError(f"FFmpeg falhou: {stderr.decode(errors='ignore')[:400]}")

        sb = SupabaseRestClient()
        storage_path = f"{user_id}/{production_id}/final_render.mp4"
        video_url = await sb.upload_storage_file(
            bucket="saas-dark-media",
            path=storage_path,
            content=output_mp4.read_bytes(),
            content_type="video/mp4",
        )

        # Cleanup temp files
        shutil.rmtree(work_dir, ignore_errors=True)

        resolution = "1080x1920" if aspect_ratio == "9:16" else "1920x1080"
        return {
            "video_storage_path": storage_path,
            "video_url": video_url,
            "duration_seconds": duration,
            "resolution": resolution,
        }
