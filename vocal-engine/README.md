# LYRIQ Vocal Engine

Self-hosted vocal/instrumental separation API for the LYRIQ karaoke editor.

## Stack
- FastAPI upload/job/download API
- Demucs `htdemucs` two-stem source separation
- CPU inference (no user-device model download)
- FFmpeg MP3 320 kbps output
- Docker image preloads the Demucs weights at build time

## API
- `GET /health`
- `POST /api/separate` with multipart field `file`
- `GET /api/jobs/{job_id}`
- `GET /api/jobs/{job_id}/download`

Uploads are limited to 80 MB. Job state and output are temporary and stored on the service filesystem; a service restart clears in-progress jobs and temporary results.

## Deploy
The root `render.yaml` provisions the Docker web service in Frankfurt using the `2c-4g` compute plan. This plan is intentionally larger than Render's free tier because Demucs CPU inference and PyTorch can exceed 512 MB RAM. Review the current price in Render before applying the Blueprint.

The frontend currently targets:
`https://lyriq-vocal-engine.onrender.com`

If Render assigns a different hostname, set `localStorage.setItem('lyriq_vocal_api', 'https://YOUR-SERVICE.onrender.com')` in the browser console or update `API_BASE` in `vocal-remover.html`.
