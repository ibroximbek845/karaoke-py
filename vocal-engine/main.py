from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

APP_ROOT = Path("/tmp/lyriq-jobs")
APP_ROOT.mkdir(parents=True, exist_ok=True)
MAX_UPLOAD_BYTES = 80 * 1024 * 1024
ALLOWED_EXTENSIONS = {".mp3", ".wav", ".m4a", ".flac", ".ogg", ".aac"}
JOB_TTL_SECONDS = 60 * 60
jobs: dict[str, dict[str, Any]] = {}
jobs_lock = threading.Lock()
executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="demucs")

app = FastAPI(title="LYRIQ Vocal Engine", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://ibroximbek845.github.io",
        "http://localhost:5500",
        "http://127.0.0.1:5500",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)


class JobResponse(BaseModel):
    id: str
    status: str
    progress: int
    message: str


def clean_old_jobs() -> None:
    cutoff = time.time() - JOB_TTL_SECONDS
    with jobs_lock:
        expired = [job_id for job_id, item in jobs.items() if item.get("created", 0) < cutoff]
        for job_id in expired:
            shutil.rmtree(APP_ROOT / job_id, ignore_errors=True)
            jobs.pop(job_id, None)


def update_job(job_id: str, **values: Any) -> None:
    with jobs_lock:
        if job_id in jobs:
            jobs[job_id].update(values)


def run_separation(job_id: str, source: Path, work_dir: Path) -> None:
    output_dir = work_dir / "separated"
    try:
        update_job(job_id, status="processing", progress=5, message="AI modeli ishga tushmoqda…")
        command = [
            "python", "-m", "demucs",
            "--two-stems=vocals",
            "-n", "htdemucs",
            "--device", "cpu",
            "--out", str(output_dir),
            str(source),
        ]
        update_job(job_id, progress=12, message="Qo‘shiq AI orqali tahlil qilinmoqda…")
        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            timeout=45 * 60,
            check=False,
        )
        if result.returncode != 0:
            detail = (result.stderr or result.stdout or "Demucs process failed")[-1800:]
            raise RuntimeError(detail)

        stem_dir = output_dir / "htdemucs" / source.stem
        instrumental_wav = stem_dir / "no_vocals.wav"
        if not instrumental_wav.exists():
            matches = list(output_dir.rglob("no_vocals.wav"))
            if not matches:
                raise RuntimeError("AI instrumental faylini yaratmadi.")
            instrumental_wav = matches[0]

        mp3_path = work_dir / "LYRIQ_instrumental.mp3"
        update_job(job_id, progress=88, message="Tayyor minusovka MP3 formatiga o‘tkazilmoqda…")
        convert = subprocess.run(
            [
                "ffmpeg", "-y", "-i", str(instrumental_wav),
                "-codec:a", "libmp3lame", "-b:a", "320k",
                str(mp3_path),
            ],
            capture_output=True,
            text=True,
            timeout=10 * 60,
            check=False,
        )
        if convert.returncode != 0 or not mp3_path.exists():
            raise RuntimeError((convert.stderr or "MP3 konvertatsiya xatosi")[-1200:])

        update_job(
            job_id,
            status="done",
            progress=100,
            message="Minusovka tayyor!",
            output=str(mp3_path),
            output_size=mp3_path.stat().st_size,
        )
    except subprocess.TimeoutExpired:
        update_job(job_id, status="error", progress=0, message="Jarayon vaqti tugadi. Qisqaroq audio bilan urinib ko‘r.")
    except Exception as exc:
        update_job(job_id, status="error", progress=0, message=f"AI xatosi: {str(exc)[:1200]}")
    finally:
        source.unlink(missing_ok=True)


@app.get("/")
def root():
    return {"service": "LYRIQ Vocal Engine", "status": "online", "engine": "Demucs htdemucs CPU"}


@app.get("/health")
def health():
    return {"ok": True, "engine": "demucs", "queue": executor._work_queue.qsize()}


@app.post("/api/separate", response_model=JobResponse)
async def create_separation(file: UploadFile = File(...)):
    clean_old_jobs()
    original_name = file.filename or "audio.mp3"
    extension = Path(original_name).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(415, "MP3, WAV, M4A, FLAC, OGG yoki AAC fayl yukla.")

    job_id = uuid.uuid4().hex
    work_dir = APP_ROOT / job_id
    work_dir.mkdir(parents=True, exist_ok=True)
    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", Path(original_name).name)[:100]
    source = work_dir / f"source{extension}"

    size = 0
    try:
        with source.open("wb") as target:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                size += len(chunk)
                if size > MAX_UPLOAD_BYTES:
                    raise HTTPException(413, "Fayl hajmi 80 MB dan oshmasin.")
                target.write(chunk)
    except Exception:
        shutil.rmtree(work_dir, ignore_errors=True)
        raise
    finally:
        await file.close()

    if size < 1024:
        shutil.rmtree(work_dir, ignore_errors=True)
        raise HTTPException(400, "Audio fayl juda kichik yoki bo‘sh.")

    with jobs_lock:
        jobs[job_id] = {
            "id": job_id,
            "status": "queued",
            "progress": 2,
            "message": f"{safe_name} navbatga qo‘shildi.",
            "created": time.time(),
            "output": None,
        }
    executor.submit(run_separation, job_id, source, work_dir)
    return JobResponse(id=job_id, status="queued", progress=2, message="Audio navbatga qo‘shildi.")


@app.get("/api/jobs/{job_id}", response_model=JobResponse)
def get_job(job_id: str):
    with jobs_lock:
        item = jobs.get(job_id)
        if not item:
            raise HTTPException(404, "Vazifa topilmadi yoki muddati tugagan.")
        return JobResponse(
            id=job_id,
            status=item["status"],
            progress=item["progress"],
            message=item["message"],
        )


@app.get("/api/jobs/{job_id}/download")
def download_result(job_id: str):
    with jobs_lock:
        item = jobs.get(job_id)
        if not item:
            raise HTTPException(404, "Vazifa topilmadi yoki muddati tugagan.")
        if item["status"] != "done" or not item.get("output"):
            raise HTTPException(409, "Minusovka hali tayyor emas.")
        output = Path(item["output"])
    if not output.exists():
        raise HTTPException(410, "Tayyor fayl saqlanmay qolgan. Qayta ishlov ber.")
    return FileResponse(
        output,
        media_type="audio/mpeg",
        filename="LYRIQ_instrumental.mp3",
    )
