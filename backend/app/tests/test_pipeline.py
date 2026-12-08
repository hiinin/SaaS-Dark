from fastapi.testclient import TestClient
import pytest

from app.agents.editor import build_ffmpeg_command, build_srt_subtitles
from app.core.errors import DomainError
from app.main import app
from app.workers.pipeline_runner import PIPELINE_SEQUENCE

client = TestClient(app)


def test_health_endpoint() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["service"] == "saas-dark-fastapi"


def test_pipeline_sequence_has_all_agents() -> None:
    assert PIPELINE_SEQUENCE == [
        "researcher",
        "scriptwriter",
        "reviewer",
        "narrator",
        "visual",
        "editor",
        "publisher",
    ]


def test_srt_subtitle_generation() -> None:
    srt = build_srt_subtitles("Este é um teste real de geração automática de legendas para vídeo.", 12.0)
    assert "00:00:00,000 -->" in srt
    assert "Este é um teste real de geração" in srt


def test_ffmpeg_command_9_16_and_16_9() -> None:
    cmd_vertical = build_ffmpeg_command(
        visual_paths=["scene_0.mp4", "scene_1.png"],
        audio_path="narration.mp3",
        subtitle_path="subtitles.srt",
        output_path="out_9_16.mp4",
        aspect_ratio="9:16",
    )
    joined_v = " ".join(cmd_vertical)
    assert "1080:1920" in joined_v
    assert "subtitles=" in joined_v
    assert "out_9_16.mp4" in joined_v

    cmd_horizontal = build_ffmpeg_command(
        visual_paths=["scene_0.mp4"],
        audio_path="narration.mp3",
        subtitle_path=None,
        output_path="out_16_9.mp4",
        aspect_ratio="16:9",
    )
    joined_h = " ".join(cmd_horizontal)
    assert "1920:1080" in joined_h


def test_ffmpeg_requires_visuals() -> None:
    with pytest.raises(DomainError):
        build_ffmpeg_command([], "narration.mp3", None, "out.mp4", "9:16")
