"""Consent-gated, ephemeral microphone comparison. Never writes recordings."""
import base64
import binascii
import hashlib
import json
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from starlette.concurrency import run_in_threadpool

from app.services.elevenlabs_adapter import ConfigurationError, ElevenLabsAdapter, MODEL_ID
from app.services.text_metrics import CODE_ALIASES, POLICY, normalize, error_ratio, script_flags

router = APIRouter(prefix="/api/live")
MAX_AUDIO = 4 * 1024 * 1024
MAX_BODY = 6 * 1024 * 1024


class LiveInput(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    consent: Literal[True]
    language_id: Literal["english", "urdu", "punjabi", "cantonese", "arabic", "mandarin_chinese"]
    reference: str = Field(min_length=1, max_length=2000)
    mime: Literal["audio/webm", "audio/ogg", "audio/mp4"]
    audio_base64: str = Field(min_length=1, max_length=5592408)


def score(reference, language, attempt):
    text = attempt.transcript_raw
    status = attempt.status
    flags = []
    cer = None
    if status == "completed" and text is not None:
        flags = script_flags(reference, text, language)
        if attempt.detected_language_code and attempt.detected_language_code not in CODE_ALIASES[language]:
            flags.append("detected_language_mismatch_requires_review")
        if len(text) > 8000:
            flags.append("output_too_long")
        if flags:
            status = "incompatible_output"
        else:
            cer = error_ratio("".join(normalize(reference, language).split()),
                              "".join(normalize(text, language).split()))
    return dict(status=status, transcript_raw=text, cer=cer, flags=flags,
                error_code=attempt.error_code, request_id=attempt.request_id,
                language_hint=attempt.request_options.get("language_code"))


def compare(data, audio):
    try:
        adapter = ElevenLabsAdapter(live_input=True)
    except ConfigurationError:
        raise HTTPException(503, "Live transcription is unavailable. Configure the server API key; saved Investigate still works.") from None
    try:
        outcomes = {mode: score(data.reference, data.language_id,
                    adapter.transcribe_bytes(audio, data.language_id, mode, data.mime))
                    for mode in ("auto", "guided")}
    finally:
        adapter.close()
    a, g = outcomes["auto"]["cer"], outcomes["guided"]["cer"]
    return dict(**outcomes, paired_delta_cer=a-g if a is not None and g is not None else None,
                source="user_microphone", n_selected=1, model_id=MODEL_ID, metric_policy=POLICY,
                audio_sha256=hashlib.sha256(audio).hexdigest(), language_id=data.language_id,
                reference=data.reference)


@router.post("/compare")
async def live_compare(request: Request):
    if request.headers.get("content-type", "").split(";")[0] != "application/json":
        raise HTTPException(415, "Expected JSON audio envelope")
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > MAX_BODY:
            raise HTTPException(413, "Recording exceeds the upload limit")
    try:
        data = LiveInput.model_validate(json.loads(body))
        audio = base64.b64decode(data.audio_base64, validate=True)
    except (ValidationError, ValueError, binascii.Error):
        raise HTTPException(422, "Invalid recording, reference, language or consent") from None
    if not audio or len(audio) > MAX_AUDIO:
        raise HTTPException(413, "Recording must be between 1 byte and 4 MiB")
    valid = (data.mime == "audio/webm" and audio.startswith(b"\x1a\x45\xdf\xa3")
             or data.mime == "audio/ogg" and audio.startswith(b"OggS")
             or data.mime == "audio/mp4" and audio[4:8] == b"ftyp")
    if not valid:
        raise HTTPException(415, "Recording container does not match its audio type")
    if not "".join(normalize(data.reference, data.language_id).split()) or script_flags(data.reference, "", data.language_id):
        raise HTTPException(422, "Enter the exact spoken words in the original language and script (Punjabi: Gurmukhi), not a translation.")
    return await run_in_threadpool(compare, data, audio)
