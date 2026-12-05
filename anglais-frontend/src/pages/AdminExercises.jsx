import { useState, useEffect } from 'react';
import { ClipboardList, FileText, Mic, Trash2, Copy, Check, Loader2, Eye, AlertTriangle } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { formatDateTime } from '../utils/date';

const auth = () => ({ 'Authorization': `Bearer ${localStorage.getItem('token')}` });
const jsonAuth = () => ({ 'Content-Type': 'application/json', ...auth() });

const SECTIONS = [
  { value: 'debate', label: 'Débat' },
  { value: 'interpretation', label: 'Interprétation' },
  { value: 'news', label: 'Actualités' },
  { value: 'drama', label: 'Théâtre' },
];
const sectionLabel = (v) => SECTIONS.find((s) => s.value === v)?.label || v;

const nowLocalForInput = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

function AudioPlayer({ submissionId }) {
  const [url, setUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE_URL}/exercises/submissions/${submissionId}/audio`, { headers: auth() });
      if (!res.ok) throw new Error();
      setUrl(URL.createObjectURL(await res.blob()));
    } catch (e) {
      setError("Impossible de charger l'audio.");
    } finally {
      setLoading(false);
    }
  };

  if (url) return <audio controls autoPlay src={url} className="w-full mt-2" />;
  return (
    <div className="mt-2">
      <button type="button" onClick={load} disabled={loading} className="flex items-center gap-1.5 text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white px-3 py-1.5 rounded transition disabled:opacity-50">
        {loading ? <Loader2 size={13} className="animate-spin" /> : <Mic size={13} />} Écouter
      </button>
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  );
}

export default function AdminExercises({ currentUser }) {
  const isSuper = !!currentUser?.is_super_admin;
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [type, setType] = useState('text');
  const [deadline, setDeadline] = useState('');
  const [section, setSection] = useState('debate');
  const [creating, setCreating] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [copied, setCopied] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const load = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/exercises/`, { headers: auth() });
      setItems(res.ok ? await res.json() : []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setFeedback('');
    if (!deadline) { setFeedback('Choisis une date limite.'); return; }
    setCreating(true);
    try {
      const payload = {
  title: title.trim(),
  instructions: instructions.trim(),
  response_type: type,
  deadline: new Date(deadline).toISOString(),

  // Le Super Admin choisit la section.
  // L'Admin publie automatiquement dans sa propre section.
  section: isSuper ? section : currentUser?.section,
};
      const res = await fetch(`${API_BASE_URL}/exercises/`, { method: 'POST', headers: jsonAuth(), body: JSON.stringify(payload) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Vérifie les champs du formulaire.');
      setTitle(''); setInstructions(''); setDeadline(''); setType('text');
      load();
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setCreating(false);
    }
  };

  const openDetail = async (id) => {
    setLoadingDetail(true);
    setCopied(false);
    try {
      const res = await fetch(`${API_BASE_URL}/exercises/${id}`, { headers: auth() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Erreur.');
      setDetail(data);
    } catch (err) { alert(err.message); }
    finally { setLoadingDetail(false); }
  };

  const handleDelete = async (ex) => {
    if (!window.confirm(`Supprimer l'exercice "${ex.title}" et tous ses rendus ? Action irréversible.`)) return;
    setDeletingId(ex.id);
    try {
      const res = await fetch(`${API_BASE_URL}/exercises/${ex.id}`, { method: 'DELETE', headers: auth() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Erreur.');
      if (detail?.exercise.id === ex.id) setDetail(null);
      load();
    } catch (err) { alert(err.message); }
    finally { setDeletingId(null); }
  };

  const copyMissing = async () => {
    const lines = detail.missing.map((m) => `- ${m.full_name}`).join('\n');
    const text = `Exercice « ${detail.exercise.title} » — n'ont pas rendu :\n${lines}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) { alert(text); }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-5">
        <h2 className="font-bold text-slate-900 mb-3 flex items-center gap-2"><ClipboardList size={18} /> Publier un exercice</h2>
        {feedback && <p className="text-xs mb-2 text-amber-600 flex items-center gap-1.5"><AlertTriangle size={13} /> {feedback}</p>}
        <form onSubmit={handleCreate} className="space-y-2">
          <input type="text" placeholder="Titre de l'exercice" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200}
            className="w-full p-2 border border-slate-200 rounded text-sm" required />
          <textarea placeholder="Consigne : décris l'exercice que les membres doivent faire..." value={instructions} onChange={(e) => setInstructions(e.target.value)}
            className="w-full p-2 border border-slate-200 rounded text-sm h-28 resize-y" required />
          <div className="flex flex-wrap gap-3 items-end">
            <label className="text-xs text-slate-600">
              Type de réponse
              <select value={type} onChange={(e) => setType(e.target.value)} className="block mt-1 p-2 border border-slate-200 rounded text-sm bg-white">
                <option value="text">Texte (écrit)</option>
                <option value="audio">Audio (enregistrement)</option>
              </select>
            </label>
            <label className="text-xs text-slate-600">
              Date limite
              <input type="datetime-local" value={deadline} min={nowLocalForInput()} onChange={(e) => setDeadline(e.target.value)}
                className="block mt-1 p-2 border border-slate-200 rounded text-sm bg-white" required />
            </label>
            {isSuper && (
              <label className="text-xs text-slate-600">
                Section
                <select value={section} onChange={(e) => setSection(e.target.value)} className="block mt-1 p-2 border border-slate-200 rounded text-sm bg-white">
                  {SECTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </label>
            )}
          </div>
          <button type="submit" disabled={creating} className="bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2 rounded text-sm transition disabled:opacity-50">
            {creating ? 'Publication...' : "Publier l'exercice"}
          </button>
        </form>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-5">
        <h2 className="font-bold text-slate-900 mb-3">Exercices publiés ({items.length})</h2>
        {loading ? (
          <p className="text-sm text-slate-500">Chargement...</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-slate-400 italic">Aucun exercice pour le moment.</p>
        ) : (
          <div className="space-y-2">
            {items.map((ex) => (
              <div key={ex.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3 border border-slate-100 rounded-lg">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5 break-words">
                    {ex.response_type === 'audio' ? <Mic size={13} /> : <FileText size={13} />} {ex.title}
                    <span className={`text-[10px] px-1.5 py-0.5 rounded ${ex.is_open ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                      {ex.is_open ? 'Ouvert' : 'Clôturé'}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {sectionLabel(ex.section)} · limite {formatDateTime(ex.deadline)} · <strong>{ex.submitted_count}/{ex.expected_count}</strong> ont rendu
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button onClick={() => openDetail(ex.id)} className="flex items-center gap-1 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold px-3 py-1.5 rounded transition">
                    <Eye size={13} /> Voir les rendus
                  </button>
                  <button onClick={() => handleDelete(ex)} disabled={deletingId === ex.id} className="bg-red-50 hover:bg-red-100 text-red-600 px-2.5 py-1.5 rounded transition disabled:opacity-50">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {loadingDetail && <p className="text-sm text-slate-500">Chargement des rendus...</p>}

      {detail && (
        <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-5 space-y-4">
          <div className="flex justify-between items-start gap-2">
            <div>
              <h3 className="font-bold text-slate-900">{detail.exercise.title}</h3>
              <p className="text-xs text-slate-500">{sectionLabel(detail.exercise.section)} · limite {formatDateTime(detail.exercise.deadline)}</p>
            </div>
            <button onClick={() => setDetail(null)} className="text-xs text-slate-500 hover:text-slate-800">Fermer</button>
          </div>

          <div className="border border-red-100 bg-red-50/50 rounded-lg p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h4 className="text-sm font-bold text-red-700">
                {detail.exercise.is_open ? 'Pas encore rendu' : "N'ont pas rendu"} ({detail.missing.length})
              </h4>
              {detail.missing.length > 0 && (
                <button onClick={copyMissing} className="flex items-center gap-1.5 text-xs font-bold bg-white border border-red-200 text-red-700 px-2.5 py-1 rounded hover:bg-red-50">
                  {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copié' : 'Copier la liste'}
                </button>
              )}
            </div>
            {detail.missing.length === 0 ? (
              <p className="text-xs text-emerald-700">Tout le monde a rendu.</p>
            ) : (
              <ul className="text-sm text-slate-800 space-y-0.5">
                {detail.missing.map((m) => <li key={m.user_id}>{m.full_name} <span className="text-xs text-slate-400">· {m.email}</span></li>)}
              </ul>
            )}
          </div>

          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-2">Rendus ({detail.submissions.length})</h4>
            {detail.submissions.length === 0 ? (
              <p className="text-xs text-slate-400 italic">Aucun rendu pour le moment.</p>
            ) : (
              <div className="space-y-2">
                {detail.submissions.map((s) => (
                  <div key={s.id} className="p-3 border border-slate-100 rounded-lg">
                    <p className="text-sm font-semibold text-slate-900">
                      {s.full_name} <span className="text-xs font-normal text-slate-400">· rendu {formatDateTime(s.submitted_at)}</span>
                    </p>
                    {s.text_content && <p className="text-sm text-slate-700 whitespace-pre-wrap mt-1">{s.text_content}</p>}
                    {s.has_audio && <AudioPlayer submissionId={s.id} />}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}