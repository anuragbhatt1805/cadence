import os
import asyncio

_model_cache = None

def get_whisper_model():
    global _model_cache
    if _model_cache is None:
        try:
            from faster_whisper import WhisperModel
            model_size = os.getenv("WHISPER_MODEL", "base")
            device = os.getenv("WHISPER_DEVICE", "cpu")
            compute_type = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
            print(f"[STT] Loading local faster-whisper model '{model_size}' on {device} ({compute_type})...")
            _model_cache = WhisperModel(model_size, device=device, compute_type=compute_type)
            print(f"[STT] Local faster-whisper model '{model_size}' loaded successfully into RAM.")
        except ImportError:
            raise RuntimeError("faster-whisper package is not installed.")
    return _model_cache

def warmup_model():
    """Eagerly warms up the model at application startup to eliminate cold-start latency."""
    try:
        get_whisper_model()
    except Exception as e:
        print(f"[STT Warning] Could not warm up local Whisper model on startup: {e}")

async def transcribe_audio_local(audio_path: str) -> str:
    """Transcribes audio using local faster-whisper model with a 60-second timeout."""
    def _run_transcription():
        model = get_whisper_model()
        segments, _ = model.transcribe(audio_path, beam_size=5)
        text_parts = [segment.text for segment in segments]
        return " ".join(text_parts).strip()

    try:
        # Run blocking model inference in default executor loop
        loop = asyncio.get_running_loop()
        return await asyncio.wait_for(loop.run_in_executor(None, _run_transcription), timeout=60.0)
    except asyncio.TimeoutError:
        raise RuntimeError("Local Whisper STT processing timed out after 60 seconds")
