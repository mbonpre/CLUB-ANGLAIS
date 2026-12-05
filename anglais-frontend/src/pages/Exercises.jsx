import { useState, useEffect, useRef } from 'react';
import { ClipboardList, FileText, Mic, Square, RotateCcw, Send, Loader2, CheckCircle2, Clock } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { formatDateTime, timeLeftLabel, parseServerDate } from '../utils/date';

const authOnly = () => ({ 'Authorization': `Bearer ${localStorage.getItem('token')}` });
const MAX_SECONDS = 180;

const pickMimeType = () => {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t)) || '';
};

function AudioRecorder({ onChange }) {
  const [status, setStatus] = useState('idle'); // idle | recording | recorded
  const [seconds, setSeconds] = useState(0);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [error, setError] = useState('');
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const previewRef = useRef(null);

  const releaseMic = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => () => {
    clearInterval(timerRef.current);
    releaseMic();
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
  }, []);

  const stop = () => {
    clearInterval(timerRef.current);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
  };

  useEffect(() => {
    if (status === 'recording' && seconds >= MAX_SECONDS) stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds, status]);

  const start = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError("Ton navigateur ne permet pas l'enregistrement audio.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickMimeType();
      const options = { audioBitsPerSecond: 32000 };
      if (mimeType) options.mimeType = mimeType;
      const rec = new MediaRecorder(stream, options);
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        const type = rec.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        releaseMic();
        if (blob.size < 200) {
          setError('Enregistrement vide, réessaie.');
          setStatus('idle');
          onChange(null);
          return;
        }
        if (previewRef.current) URL.revokeObjectURL(previewRef.current);
        const url = URL.createObjectURL(blob);
        previewRef.current = url;
        setPreviewUrl(url);
        setStatus('recorded');
        onChange(blob);
      };
      recorderRef.current = rec;
      rec.start();
      setSeconds(0);
      setStatus('recording');
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch (e) {
      releaseMic();
      setError("Impossible d'accéder au micro. Autorise-le dans ton navigateur puis réessaie.");
    }
  };

  const reset = () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setPreviewUrl(null);
    setStatus('idle');
    setSeconds(0);
    onChange(null);
  };

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  return (
    <div className="space-y-2">
      {error && <p className="text-xs text-red-600">{error}</p>}
      {status === 'idle' && (
        <button type="button" onClick={start} className="flex items-center gap-2 bg-slate-800 hover:bg-slate-900 text-white text-sm font-bold px-4 py-2 rounded transition">
          <Mic size={16} /> Commencer l'enregistrement
        </button>
      )}
      {status === 'recording' && (
        <div className="flex items-center gap-3">
          <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse"></span>
          <span className="text-sm font-mono">{mm}:{ss} / 03:00</span>
          <button type="button" onClick={stop} className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white text-sm font-bold px-4 py-2 rounded transition">
            <Square size={14} /> Arrêter
          </button>
        </div>
      )}
      {status === 'recorded' && (
        <div className="space-y-2">
          <audio controls src={previewUrl} className="w-full" />
          <button type="button" onClick={reset} className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800">
            <RotateCcw size={13} /> Recommencer
          </button>
        </div>
      )}
    </div>
  );
}

function ExerciseCard({ exercise, onDone }) {
  const isOpen = exercise.is_open && parseServerDate(exercise.deadline).getTime() > Date.now();
  const isText = exercise.response_type === 'text';
  const [text, setText] = useState(exercise.my_text || '');
  const [blob, setBlob] = useState(null);
  const [recKey, setRecKey] = useState(0); // MODIF : permet de remettre l'enregistreur à zéro
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const canSend = isText ? text.trim().length > 0 : !!blob;

  const submit = async () => {
    setError('');
    setSending(true);
    try {
      let res;
      if (isText) {
        res = await fetch(`${API_BASE_URL}/exercises/${exercise.id}/submit-text`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authOnly() },
          body: JSON.stringify({ text }),
        });
      } else {
        const fd = new FormData();
        const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm';
        fd.append('file', blob, `exercice.${ext}`);
        res = await fetch(`${API_BASE_URL}/exercises/${exercise.id}/submit-audio`, {
          method: 'POST',
          headers: authOnly(),
          body: fd,
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.detail === 'string' ? data.detail : "Erreur lors de l'envoi.");
      setBlob(null);
      setRecKey((k) => k + 1); // MODIF : réinitialise l'enregistreur après envoi
      onDone();
    } catch (e) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  };

  let badge;
  if (exercise.submitted) {
    badge = <span className="flex items-center gap-1 text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-1 rounded-full"><CheckCircle2 size={13} /> Rendu</span>;
  } else if (isOpen) {
    badge = <span className="text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200 px-2 py-1 rounded-full">À rendre</span>;
  } else {
    badge = <span className="text-xs font-bold bg-red-50 text-red-700 border border-red-200 px-2 py-1 rounded-full">Non rendu</span>;
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-5 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-bold text-slate-900 break-words">{exercise.title}</h3>
          <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
            {isText ? <FileText size={12} /> : <Mic size={12} />}
            {isText ? 'Réponse écrite' : 'Réponse audio'}
          </p>
        </div>
        {badge}
      </div>

      <p className="text-sm text-slate-700 whitespace-pre-wrap">{exercise.instructions}</p>

      <p className={`text-xs flex items-center gap-1.5 ${isOpen ? 'text-slate-600' : 'text-red-600'}`}>
        <Clock size={13} /> Date limite : {formatDateTime(exercise.deadline)} — {timeLeftLabel(exercise.deadline)}
      </p>

      {isOpen ? (
        <div className="space-y-2 pt-1">
          {isText ? (
            <textarea
              value={text} onChange={(e) => setText(e.target.value)} maxLength={10000}
              placeholder="Écris ta réponse ici..."
              className="w-full p-2.5 border border-slate-200 rounded text-sm h-32 resize-y focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          ) : (
            <>
              {exercise.submitted && <p className="text-xs text-emerald-700">Ton audio est déjà envoyé. Enregistres-en un nouveau pour le remplacer.</p>}
              <AudioRecorder key={recKey} onChange={setBlob} /> {/* MODIF : ajout de key */}
            </>
          )}
          {error && <p className="text-xs text-red-600">{error}</p>}
          <button
            type="button" onClick={submit} disabled={!canSend || sending}
            className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white text-sm font-bold px-4 py-2 rounded transition disabled:opacity-40"
          >
            {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            {exercise.submitted ? 'Remplacer mon rendu' : 'Envoyer mon exercice'}
          </button>
        </div>
      ) : (
        <p className="text-xs text-slate-500">
          {exercise.submitted
            ? 'Ton exercice a été reçu avant la date limite.'
            : "La date limite est dépassée : cet exercice n'est plus accepté."}
        </p>
      )}
    </div>
  );
}

export default function Exercises({ onChanged }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [, setTick] = useState(0);

  const load = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/exercises/mine`, { headers: authOnly() });
      if (!res.ok) throw new Error();
      setItems(await res.json());
      setError('');
    } catch (e) {
      setError('Impossible de charger les exercices.');
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(() => setTick((x) => x + 1), 30000); // met à jour les comptes à rebours
    return () => clearInterval(t);
  }, []);

  const handleDone = () => { load(); onChanged?.(); };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-5">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2"><ClipboardList size={20} /> Mes exercices</h2>
        <p className="text-sm text-slate-500">Les exercices de ta section. Rends-les avant la date limite : après, ils ne sont plus acceptés.</p>
      </div>

      {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded p-3">{error}</p>}
      {items === null && !error && <p className="text-center text-slate-500 py-6">Chargement...</p>}
      {items && items.length === 0 && (
        <p className="text-center text-slate-400 italic py-6 bg-white rounded-lg border border-slate-200">Aucun exercice pour le moment.</p>
      )}
      {items && items.map((ex) => <ExerciseCard key={ex.id} exercise={ex} onDone={handleDone} />)}
    </div>
  );
}