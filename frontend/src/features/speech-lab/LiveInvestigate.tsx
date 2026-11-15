import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { useSelection } from '../../state/selection';
import './speech-lab.css';
import './live.css';

const outcome = z.object({ status: z.enum(['completed', 'not_tested', 'unsupported', 'technical_error', 'incompatible_output']),
  transcript_raw: z.string().nullable(), cer: z.number().finite().nonnegative().nullable(), flags: z.array(z.string()) });
const responseSchema = z.object({ auto: outcome, guided: outcome, paired_delta_cer: z.number().finite().nullable(),
  source: z.literal('user_microphone'), n_selected: z.literal(1), model_id: z.string(), reference: z.string(), language_id: z.string() });
type Result = z.infer<typeof responseSchema>;
const languages = ['english', 'urdu', 'punjabi', 'cantonese', 'arabic', 'mandarin_chinese'];
const base = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');

export default function LiveInvestigate({ active }: { active: boolean }) {
  const { selection } = useSelection();
  const language = selection.language_id;
  const [consent, setConsent] = useState(false);
  const [reference, setReference] = useState('');
  const [clip, setClip] = useState<Blob | null>(null);
  const [url, setUrl] = useState('');
  const [phase, setPhase] = useState<'idle' | 'permission' | 'recording' | 'sending'>('idle');
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const revision = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const supported = languages.includes(language);

  function release() {
    clearTimeout(timer.current);
    if (recorder.current?.state === 'recording') recorder.current.stop();
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
  }
  useEffect(() => {
    return () => { revision.current++; release(); controller.current?.abort(); };
  }, []);
  useEffect(() => {
    revision.current++; release(); controller.current?.abort(); setPhase('idle');
    setClip(null); setReference(''); setResult(null); setMessage(''); setConsent(false);
  }, [language]);
  useEffect(() => {
    if (!active) { revision.current++; release(); controller.current?.abort(); setPhase('idle'); }
  }, [active]);
  useEffect(() => {
    const next = clip ? URL.createObjectURL(clip) : '';
    setUrl(next);
    return () => { if (next) URL.revokeObjectURL(next); };
  }, [clip]);

  async function record() {
    if (!consent || !supported) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMessage('Microphone recording is unavailable in this browser. Open this app on localhost in a supported browser.'); return;
    }
    const mime = ['audio/webm', 'audio/ogg', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type));
    if (!mime) { setMessage('This browser has no supported audio recording format.'); return; }
    const token = ++revision.current;
    setPhase('permission'); setMessage(''); setResult(null); setClip(null);
    try {
      const input = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (token !== revision.current) { input.getTracks().forEach(track => track.stop()); return; }
      stream.current = input;
      const recording = new MediaRecorder(input, { mimeType: mime });
      recorder.current = recording;
      const chunks: Blob[] = [];
      let size = 0;
      recording.ondataavailable = event => {
        size += event.data.size;
        chunks.push(event.data);
        if (size > 4 * 1024 * 1024) release();
      };
      recording.onerror = () => { revision.current++; release(); setPhase('idle'); setMessage('Recording failed. Please try again.'); };
      recording.onstop = () => {
        input.getTracks().forEach(track => track.stop());
        if (token !== revision.current) return;
        clearTimeout(timer.current);
        setPhase('idle');
        if (!size || size > 4 * 1024 * 1024) { setMessage('Recording is empty or exceeds 4 MiB. Try a shorter clip.'); return; }
        setClip(new Blob(chunks, { type: mime }));
      };
      recording.start(250); setPhase('recording');
      timer.current = setTimeout(release, 30000);
    } catch {
      if (token === revision.current) { release(); setPhase('idle'); setMessage('Microphone access failed. Allow microphone access, then try again.'); }
    }
  }

  async function compare() {
    if (!clip || !consent || !reference.trim()) return;
    const token = ++revision.current;
    setPhase('sending'); setMessage(''); setResult(null);
    const abort = new AbortController(); controller.current = abort;
    const timeout = setTimeout(() => abort.abort(), 135000);
    try {
      const bytes = new Uint8Array(await clip.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      const response = await fetch(`${base}/api/live/compare`, { method: 'POST', signal: abort.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ consent: true, language_id: language, reference, mime: clip.type, audio_base64: btoa(binary) }) });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(typeof (payload as { detail?: unknown }).detail === 'string' ? (payload as { detail: string }).detail : 'Live comparison failed.');
      const parsed = responseSchema.parse(payload);
      if (parsed.language_id !== language || parsed.reference !== reference) throw new Error('The response does not match this recording request.');
      if (token === revision.current) setResult(parsed);
    } catch (error) {
      if (token === revision.current) setMessage(error instanceof Error && error.name !== 'AbortError' && !(error instanceof z.ZodError)
        ? error.message : 'Live comparison unavailable or timed out. No score was invented. Saved audio samples remain available.');
    } finally { clearTimeout(timeout); if (token === revision.current) setPhase('idle'); }
  }

  return <div className="speech-lab live-investigate">
    {!supported ? <p>Select one of the six languages above to begin.</p> : null}
    <section className="speech-record">
      <label className="live-consent"><input type="checkbox" checked={consent} disabled={phase !== 'idle'} onChange={e => setConsent(e.target.checked)} />
        Allow recording and transcription with ElevenLabs.</label>
      <div className="live-actions">
        <button className={`microphone-button ${phase === 'recording' ? 'is-recording' : ''}`} disabled={!supported || !consent || phase === 'permission' || phase === 'sending'}
          aria-label={phase === 'recording' ? 'Stop recording' : phase === 'permission' ? 'Waiting for microphone' : clip ? 'Record again' : 'Start recording'} aria-pressed={phase === 'recording'}
          onClick={phase === 'recording' ? release : record}><svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            {phase === 'recording' ? <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none" /> : <><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" /></>}
          </svg></button>
        <span role="status">{phase === 'recording' ? 'Recording… tap to stop' : phase === 'sending' ? 'Comparing…' : phase === 'permission' ? 'Allow microphone access' : clip ? 'Tap to record again' : 'Tap to record · up to 30 seconds'}</span>
      </div>
      {url ? <audio controls src={url} aria-label="Your recording" /> : null}
      <label className="live-reference" htmlFor="live-reference">What did you say?</label>
      <p id="live-reference-help" className="speech-note">Enter the exact words in the original language.</p>
      <textarea id="live-reference" aria-describedby="live-reference-help" dir="auto" rows={3} maxLength={2000} value={reference}
        disabled={phase !== 'idle'} onChange={e => { setReference(e.target.value); setResult(null); }} placeholder="Enter your spoken words…" />
      <button className="primary-button" disabled={!clip || !reference.trim() || !consent || !supported || phase !== 'idle'} onClick={compare}>Compare</button>
      {message ? <p role="alert">{message}</p> : null}
    </section>
    {result ? <section aria-label="Live comparison" aria-live="polite">
      <h3>Your comparison</h3>
      <p className="speech-note">1 user-recorded clip · {result.model_id} · Character error rate: lower is better; may exceed 100%. This measures transcription against your reference, not your speaking ability.</p>
      <div className="speech-modes">{(['auto', 'guided'] as const).map(mode => <section className="speech-mode" key={mode}>
        <h4>{mode === 'auto' ? 'Without a language hint' : 'With a language hint'}</h4>
        <dl className="speech-stats"><dt>Character error rate</dt><dd>{result[mode].cer === null ? 'Unavailable' : `${(result[mode].cer * 100).toFixed(1)}%`}</dd></dl>
        {result[mode].status !== 'completed' ? <p>{result[mode].status.replaceAll('_', ' ')}</p> : null}
        <p className="speech-transcript" dir="auto">{result[mode].transcript_raw ?? 'No transcript returned.'}</p>
        {result[mode].flags.length ? <p className="speech-note">Review: {result[mode].flags.join(', ').replaceAll('_', ' ')}</p> : null}
      </section>)}</div>
      <p>{result.paired_delta_cer === null ? 'A comparable pair of scores is unavailable.' : Math.abs(result.paired_delta_cer) < 1e-12 ? 'The hint made no difference to the error rate.' : `The hint ${result.paired_delta_cer > 0 ? 'reduced' : 'increased'} errors by ${Math.abs(result.paired_delta_cer * 100).toFixed(1)} percentage points.`}</p>
    </section> : null}
  </div>;
}
