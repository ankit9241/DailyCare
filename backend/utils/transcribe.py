import json
import logging
import os
import re
import shutil
import subprocess
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger(__name__)


def _transcribe_with_gemini(file_path: str, output_dir: str) -> dict:
    """Fallback transcription using google-genai when WhisperX CLI is not installed."""
    from google import genai
    from google.genai import types

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("Missing GEMINI_API_KEY in .env file (needed for Gemini audio transcription fallback)")

    model_name = os.getenv("GEMINI_TRANSCRIBE_MODEL", "gemini-3.5-flash-lite")
    client = genai.Client(api_key=api_key)
    uploaded_file = None

    try:
        logger.info(f"WhisperX not found; transcribing with Gemini ({model_name}): {file_path}")
        uploaded_file = client.files.upload(
            file=file_path,
            config=types.UploadFileConfig(display_name=os.path.basename(file_path)),
        )

        prompt = (
            "Transcribe this conversation between a patient and an AI health assistant. "
            "Identify speaker turns (use SPEAKER_00 for the patient and SPEAKER_01 for the assistant when distinguishable). "
            "Return ONLY valid JSON matching this exact shape with no markdown fences:\n"
            '{"language": "en", "segments": [{"speaker": "SPEAKER_00", "start": 0.0, "end": 0.0, "text": "..."}]}'
        )

        response = client.models.generate_content(
            model=model_name,
            contents=[uploaded_file, prompt],
            config=types.GenerateContentConfig(temperature=0.0),
        )

        raw_text = (getattr(response, "text", None) or "").strip()
        # Strip optional markdown code fences if present
        fence_match = re.search(r"```(?:json)?\s*\n(.*?)\n```", raw_text, re.DOTALL)
        json_text = fence_match.group(1).strip() if fence_match else raw_text

        try:
            transcript_data = json.loads(json_text)
        except json.JSONDecodeError:
            transcript_data = {
                "language": "en",
                "segments": [{"speaker": "SPEAKER_00", "start": 0.0, "end": 0.0, "text": raw_text}],
            }

        base_name = os.path.splitext(os.path.basename(file_path))[0]
        json_output_path = os.path.join(output_dir, f"{base_name}.json")
        with open(json_output_path, "w", encoding="utf-8") as f:
            json.dump(transcript_data, f, ensure_ascii=False, indent=2)

        return transcript_data
    finally:
        if uploaded_file and getattr(uploaded_file, "name", None):
            try:
                client.files.delete(name=uploaded_file.name)
            except Exception as cleanup_err:
                logger.warning(f"Could not delete temporary Gemini audio file: {cleanup_err}")


def transcribe_audio(file_path: str, output_dir: str = "uploads/transcripts"):
    """
    Transcribe audio using WhisperX CLI with diarization if available on PATH,
    falling back to Gemini audio transcription otherwise.
    """
    print("transcribe called")
    os.makedirs(output_dir, exist_ok=True)

    if not shutil.which("whisperx"):
        return _transcribe_with_gemini(file_path, output_dir)

    cmd = [
        "whisperx",
        file_path,
        "--model", "medium",
        "--output_dir", output_dir,
        "--output_format", "json",
        "--diarize",
        "--language", "en",
        "--compute_type", "int8",
        "--diarize_model", "pyannote/speaker-diarization-3.0",
        "--max_speakers", "2",
    ]

    try:
        subprocess.run(cmd, capture_output=True, text=True, check=True)

        base_name = os.path.splitext(os.path.basename(file_path))[0]
        json_output_path = os.path.join(output_dir, f"{base_name}.json")

        if not os.path.exists(json_output_path):
            raise FileNotFoundError(f"WhisperX output not found at {json_output_path}")

        with open(json_output_path, "r", encoding="utf-8") as f:
            transcript_data = json.load(f)

        if "segments" in transcript_data:
            for segment in transcript_data["segments"]:
                segment.pop("words", None)

        transcript_data.pop("word_segments", None)

        with open(json_output_path, "w", encoding="utf-8") as f:
            json.dump(transcript_data, f, ensure_ascii=False, indent=2)

        return transcript_data

    except subprocess.CalledProcessError as e:
        raise Exception(f"Transcription failed: {e.stderr}")
