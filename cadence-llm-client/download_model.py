import os
import sys

def download():
    model_size = os.getenv("WHISPER_MODEL", "base")
    compute_type = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
    device = os.getenv("WHISPER_DEVICE", "cpu")

    print(f"[Build] Pre-downloading faster-whisper model '{model_size}' (device={device}, compute_type={compute_type})...")
    try:
        from faster_whisper import WhisperModel
        WhisperModel(model_size, device=device, compute_type=compute_type)
        print(f"[Build] Successfully pre-downloaded faster-whisper model '{model_size}'.")
    except Exception as e:
        print(f"[Build Error] Failed to pre-download model: {e}", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    download()
