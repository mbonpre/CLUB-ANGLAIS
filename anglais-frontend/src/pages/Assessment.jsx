import { useState, useEffect, useCallback, useRef } from 'react';
import { ExternalLink, CheckCircle2, ClipboardCheck, AlertTriangle, Sparkles, Lock, Upload, CalendarClock } from 'lucide-react';
import { API_BASE_URL } from '../config';

const FALLBACK_TEST_URL = import.meta.env.VITE_LEVEL_TEST_URL || 'URL_EXACTE_DU_TEST_ANGLAIS';

function formatAllowedDate(isoDate) {
  if (!isoDate) return null;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function Assessment() {
  const [testUrl, setTestUrl] = useState(FALLBACK_TEST_URL);
  const [currentLevel, setCurrentLevel] = useState('A1');
  const [detectedLevel, setDetectedLevel] = useState(null);
  const [isLocked, setIsLocked] = useState(false);
  const [nextAllowedAt, setNextAllowedAt] = useState(null);
  const [cooldownDays, setCooldownDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatedInfo, setUpdatedInfo] = useState(null);
  const [error, setError] = useState('');

  const openedExternalRef = useRef(false);

  const refreshCurrentUser = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!token) return null;
    const res = await fetch(`${API_BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const me = await res.json();
    localStorage.setItem('user', JSON.stringify(me));
    window.dispatchEvent(new CustomEvent('user-level-updated', { detail: me }));
    return me;
  }, []);

  useEffect(() => {
    const loadConfig = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${API_BASE_URL}/assessment/config`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const cfg = await res.json();
          if (cfg.test_url) setTestUrl(cfg.test_url);
          if (cfg.current_level) {
            setCurrentLevel(cfg.current_level);
          }
          if (typeof cfg.cooldown_days === 'number') {
            setCooldownDays(cfg.cooldown_days);
          }
          setNextAllowedAt(cfg.next_allowed_at || null);
          setIsLocked(Boolean(cfg.is_locked ?? cfg.is_assessed ?? cfg.locked));
          return;
        }
        const me = await refreshCurrentUser();
        if (me?.english_level) {
          setCurrentLevel(me.english_level);
        }
      } catch {
        setError('Impossible de charger la configuration du test de niveau.');
      } finally {
        setLoading(false);
      }
    };

    loadConfig();
  }, [refreshCurrentUser]);

  // Synchronisation du profil au retour sur l'onglet après passage du test externe
  useEffect(() => {
    const handleReturnToApp = async () => {
      if (document.visibilityState === 'hidden') return;
      if (!openedExternalRef.current) return;
      await refreshCurrentUser();
    };

    window.addEventListener('focus', handleReturnToApp);
    document.addEventListener('visibilitychange', handleReturnToApp);
    return () => {
      window.removeEventListener('focus', handleReturnToApp);
      document.removeEventListener('visibilitychange', handleReturnToApp);
    };
  }, [refreshCurrentUser]);

  const handleScreenshotUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || isLocked || saving) return;

    setError('');
    setSaving(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const token = localStorage.getItem('token');
      const res = await fetch(`${API_BASE_URL}/assessment/upload-screenshot`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Impossible de lire le niveau sur la capture d'écran.");
      }

      const refreshedUser = await refreshCurrentUser();
      const finalLevel = refreshedUser?.english_level || data.english_level || data.detected_level;
      const days = typeof data.cooldown_days === 'number' ? data.cooldown_days : cooldownDays;

      setCurrentLevel(finalLevel);
      setDetectedLevel(data.detected_level || finalLevel);
      setCooldownDays(days);
      setNextAllowedAt(data.next_allowed_at || null);
      setIsLocked(Boolean(data.is_locked ?? true));
      setUpdatedInfo({
        level: finalLevel,
        section: refreshedUser?.section ?? data.section ?? null,
        message:
          data.message ||
          `Capture lue, niveau mis à jour et verrouillé pour ${days} jours. L'image a été supprimée.`,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
      e.target.value = '';
    }
  };

  if (loading) {
    return <p className="text-center text-slate-500 py-10">Chargement...</p>;
  }

  const formattedNextDate = formatAllowedDate(nextAllowedAt);

  return (
    <div className="max-w-2xl mx-auto space-y-4 sm:space-y-6">
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
            <ClipboardCheck size={20} /> Évaluation de niveau d'anglais
          </h2>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-800 border border-slate-200 inline-flex items-center gap-1.5">
            Niveau actuel : {currentLevel}
            {isLocked && <Lock size={12} className="text-slate-600" />}
          </span>
        </div>
        <p className="text-sm text-slate-500">
          Passe ton test sur Nivelo (possible 1 fois tous les {cooldownDays} jours), puis importe une capture d'écran de ton résultat : ton niveau est lu et verrouillé automatiquement, puis l'image est supprimée.
        </p>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Étape 1 - Test externe Nivelo</p>
            <p className="text-sm font-medium text-slate-800 mt-0.5">
              Ouvre Nivelo pour passer le test (1 fois tous les {cooldownDays} jours), puis fais une capture d'écran de ton résultat.
            </p>
          </div>
          <a
            href={testUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => { openedExternalRef.current = true; }}
            className="inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-lg transition shrink-0"
          >
            Ouvrir Nivelo <ExternalLink size={15} />
          </a>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded flex items-center gap-2">
            <AlertTriangle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {saving && (
          <div className="p-3 bg-blue-50 border border-blue-200 text-blue-800 text-xs sm:text-sm rounded-lg flex items-center gap-2">
            <Sparkles size={16} className="shrink-0" />
            <span>Lecture de la capture d'écran, mise à jour et verrouillage mensuel en cours...</span>
          </div>
        )}

        {updatedInfo && !saving && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg space-y-1">
            <p className="text-sm font-bold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
              {updatedInfo.message}
            </p>
            <p className="text-xs text-emerald-800">
              Niveau enregistré et verrouillé : <strong>{updatedInfo.level}</strong>
              {updatedInfo.section ? ` · Section : ${updatedInfo.section}` : ''}
            </p>
          </div>
        )}

        <div className="pt-1">
          <label
            htmlFor="nivelo-screenshot-input"
            className="block text-xs font-semibold uppercase text-slate-600 mb-1.5"
          >
            Étape 2 - Capture d'écran du résultat Nivelo (détection auto + suppression immédiate)
          </label>
          <div className="p-4 rounded-lg border border-dashed border-slate-300 bg-slate-50/60">
            <div className="flex items-center gap-2 text-xs text-slate-600 mb-2.5">
              <Upload size={14} className="text-slate-700 shrink-0" />
              <span>
                {isLocked
                  ? `Niveau verrouillé (${currentLevel}) pour ${cooldownDays} jours - prochain passage autorisé${formattedNextDate ? ` le ${formattedNextDate}` : ' après 30 jours'}.`
                  : 'Sélectionne une image claire (PNG, JPG, WEBP) montrant ton résultat Nivelo.'}
              </span>
            </div>
            <input
              id="nivelo-screenshot-input"
              type="file"
              accept="image/*"
              disabled={isLocked || saving}
              onChange={handleScreenshotUpload}
              className="block w-full text-sm text-slate-700 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-slate-900 file:text-white hover:file:bg-slate-800 disabled:opacity-50"
            />
          </div>

          {detectedLevel && (
            <p className="text-xs text-emerald-700 mt-1.5 font-medium">
              Niveau détecté : <strong>{detectedLevel}</strong>
            </p>
          )}

          {isLocked && (
            <div className="text-xs text-slate-500 mt-2 space-y-1">
              <p className="flex items-center gap-1.5">
                <Lock size={13} /> Ton niveau est verrouillé pour {cooldownDays} jours après validation et la capture est supprimée automatiquement après lecture.
              </p>
              {formattedNextDate && (
                <p className="flex items-center gap-1.5 text-slate-600 font-medium">
                  <CalendarClock size={13} /> Tu pourras repasser le test à partir du {formattedNextDate}.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}