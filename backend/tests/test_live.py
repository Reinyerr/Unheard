import base64
from types import SimpleNamespace
from fastapi.testclient import TestClient
from app.main import create_app
from app.routes import live


def envelope(**changes):
    return dict(consent=True, language_id="english", reference="abc", mime="audio/webm",
                audio_base64=base64.b64encode(b"\x1a\x45\xdf\xa3fixture").decode()) | changes


def test_pair_uses_identical_audio_language_only_hint(monkeypatch):
    calls = []
    class Adapter:
        def __init__(self, **kwargs): pass
        def close(self): pass
        def transcribe_bytes(self, audio, language, mode, mime):
            calls.append((audio, language, mode, mime))
            return SimpleNamespace(status="completed", transcript_raw="adc" if mode == "auto" else "abc",
                detected_language_code="eng", error_code=None, request_id=None,
                request_options={} if mode == "auto" else {"language_code": "eng"})
    monkeypatch.setattr(live, "ElevenLabsAdapter", Adapter)
    result = TestClient(create_app()).post('/api/live/compare', json=envelope())
    assert result.status_code == 200
    data = result.json()
    assert data['auto']['cer'] == 1/3 and data['guided']['cer'] == 0
    assert data['n_selected'] == 1 and data['source'] == 'user_microphone'
    assert calls[0][0] == calls[1][0]
    assert [c[2] for c in calls] == ['auto', 'guided']


def test_invalid_inputs_never_call_provider(monkeypatch):
    monkeypatch.setattr(live, 'compare', lambda *args: (_ for _ in ()).throw(AssertionError('provider invoked')))
    client = TestClient(create_app())
    for changes in ({'consent': False}, {'language_id': '../secret'}, {'reference': '!!!'},
                    {'audio_base64': 'bad'}, {'language_id': 'urdu', 'reference': 'English translation'},
                    {'audio_base64': base64.b64encode(b'not audio').decode()}):
        assert client.post('/api/live/compare', json=envelope(**changes)).status_code in {415, 422}
    assert client.post('/api/live/compare', content=b'x' * (live.MAX_BODY+1), headers={'Content-Type':'application/json'}).status_code == 413


def test_failure_and_scripts_have_no_score():
    def attempt(status, text):
        return SimpleNamespace(status=status, transcript_raw=text, detected_language_code=None,
                               error_code=None, request_id=None, request_options={})
    for status in ['technical_error', 'unsupported', 'not_tested']:
        assert live.score('abc', 'english', attempt(status, None))['cer'] is None
    assert live.score('abc', 'english', attempt('completed', '中文'))['status'] == 'incompatible_output'
    assert live.score('abc', 'english', attempt('completed', ''))['cer'] == 1
    assert live.score('a', 'english', attempt('completed', 'aaaa'))['cer'] == 3
