import { useState, useEffect, useCallback, useRef } from 'react';
import { ExternalLink, CheckCircle2, ClipboardCheck, AlertTriangle, Sparkles } from 'lucide-react';
import { API_BASE_URL } from '../config';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const FALLBACK_TEST_URL = import.meta.env.VITE_LEVEL_TEST_URL || 'https://getnivelo.com';

const LEVEL_ALIASES = {
  'A1-A2': 'A2',
  'A2-B1': 'A2',
  'B1-B2': 'B1',
  'B2-C1': 'B2',
  'C1-C2': 'C1',
};

function detectLevelFromText(input) {
  if (!input || typeof input !== 'string') return null;
  const upper = input.trim().toUpperCase();
  if (!upper) return null;

  const likelyMatch = upper.match(/MOST\s+LIKELY\s*[:\-]?\s*(A1|A2|B1|B2|C1|C2)/);
  if (likelyMatch) return likelyMatch[1];

  const normalizedPair = upper.replace(/\//g, '-');
  const pairMatch = normalizedPair.match(/\b(A1|A2|B1|B2|C1|C2)\s*-\s*(A1|A2|B1|B2|C1|C2)\b/);
  if (pairMatch) {
    const pairKey = `${pairMatch[1]}-${pairMatch[2]}`;
    return LEVEL_ALIASES[pairKey] || pairMatch[1];
  }

  if (LEVEL_ALIASES[normalizedPair]) {
    return LEVEL_ALIASES[normalizedPair];
  }

  const singleMatch = upper.match(/\b(A1|A2|B1|B2|C1|C2)\b/);
  if (singleMatch) return singleMatch[1];

  return null;
}

export default function Assessment() {
  const [testUrl, setTestUrl] = useState(FALLBACK_TEST_URL);
  const [currentLevel, setCurrentLevel] = useState('A1');
  const [selectedLevel, setSelectedLevel] = useState('A1');
  const [rawResultInput, setRawResultInput] = useState('');
  const [detectedLevel, setDetectedLevel] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatedInfo, setUpdatedInfo] = useState(null);
  const [error, setError] = useState('');

  const lastAutoAppliedRef = useRef(null);
  const openedExternalRef = useRef(false);

  const authHeaders = () => ({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${localStorage.getItem('token')}`,
  });

  const refreshCurrentUser = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!token) return null;
    const res = await fetch(`${API_BASE_URL}/auth/me`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const me = await res.json();
    localStorage.setItem('user', JSON.stringify(me));
    window.dispatchEvent(new CustomEvent('user-level-updated', { detail: me }));
    return me;
  }, []);

  const applyLevelAutomatically = useCallback(async (targetLevel, source = 'nivelo_auto') => {
    if (!LEVELS.includes(targetLevel)) return;
    setError('');
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE_URL}/assessment/set-level`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ level: targetLevel, source }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Erreur lors de la mise à jour du niveau.');

      const refreshedUser = await refreshCurrentUser();
      const finalLevel = refreshedUser?.english_level || data.english_level || targetLevel;
      setCurrentLevel(finalLevel);
      setSelectedLevel(finalLevel);
      lastAutoAppliedRef.current = finalLevel;
      setUpdatedInfo({
        level: finalLevel,
        section: refreshedUser?.section ?? data.section ?? null,
        message: data.message || 'Ton niveau a été mis à jour automatiquement.',
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }, [refreshCurrentUser]);

  useEffect(() => {
    const loadConfig = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/assessment/config`, {
          headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` },
        });
        if (res.ok) {
          const cfg = await res.json();
          if (cfg.test_url) setTestUrl(cfg.test_url);
          if (cfg.current_level) {
            setCurrentLevel(cfg.current_level);
            setSelectedLevel(cfg.current_level);
            lastAutoAppliedRef.current = cfg.current_level;
          }
          return;
        }
        const me = await refreshCurrentUser();
        if (me?.english_level) {
          setCurrentLevel(me.english_level);
          setSelectedLevel(me.english_level);
          lastAutoAppliedRef.current = me.english_level;
        }
      } catch {
        setError('Impossible de charger la configuration du test de niveau.');
      } finally {
        setLoading(false);
      }
    };

    loadConfig();
  }, [refreshCurrentUser]);

  // Détection automatique dès que l'utilisateur saisit ou colle le résultat Nivelo (ex: "A2-B1" / "Most likely: A2")
  const handleResultTextChange = (value) => {
    setRawResultInput(value);
    const found = detectLevelFromText(value);
    setDetectedLevel(found);

    if (found && found !== lastAutoAppliedRef.current && !saving) {
      setSelectedLevel(found);
      applyLevelAutomatically(found, 'nivelo_detected');
    }
  };

  // Synchronisation automatique au retour sur l'onglet après ouverture du test externe
  useEffect(() => {
    const handleReturnToApp = async () => {
      if (document.visibilityState === 'hidden') return;
      if (!openedExternalRef.current) return;

      const candidate = detectedLevel || (selectedLevel !== currentLevel ? selectedLevel : null);
      if (candidate && candidate !== lastAutoAppliedRef.current && !saving) {
        await applyLevelAutomatically(candidate, 'nivelo_return');
      } else {
        await refreshCurrentUser();
      }
    };

    window.addEventListener('focus', handleReturnToApp);
    document.addEventListener('visibilitychange', handleReturnToApp);
    return () => {
      window.removeEventListener('focus', handleReturnToApp);
      document.removeEventListener('visibilitychange', handleReturnToApp);
    };
  }, [applyLevelAutomatically, currentLevel, detectedLevel, refreshCurrentUser, saving, selectedLevel]);

  const handleManualLevelSelect = async (newLvl) => {
    setSelectedLevel(newLvl);
    if (newLvl !== lastAutoAppliedRef.current && !saving) {
      await applyLevelAutomatically(newLvl, 'manual_select');
    }
  };

  if (loading) {
    return <p className="text-center text-slate-500 py-10">Chargement...</p>;
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4 sm:space-y-6">
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
            <ClipboardCheck size={20} /> Évaluation de niveau d'anglais
          </h2>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
            Niveau actuel : {currentLevel}
          </span>
        </div>
        <p className="text-sm text-slate-500">
          Passe ton test sur Nivelo, puis colle ou indique ton résultat : ton niveau, ta section et ton CV sont mis à jour automatiquement.
        </p>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Étape 1 — Test externe Nivelo</p>
            <p className="text-sm font-medium text-slate-800 mt-0.5">
              Ouvre Nivelo pour passer le test, puis reviens ici pour enregistrer automatiquement ton niveau.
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
            <span>Mise à jour automatique de ton niveau et de ton CV en cours...</span>
          </div>
        )}

        {updatedInfo && !saving && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg space-y-1">
            <p className="text-sm font-bold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
              {updatedInfo.message}
            </p>
            <p className="text-xs text-emerald-800">
              Niveau actif sur ton profil et ton CV : <strong>{updatedInfo.level}</strong>
              {updatedInfo.section ? ` · Section : ${updatedInfo.section}` : ''}
            </p>
          </div>
        )}

        <div className="space-y-4 pt-1">
          <div>
            <label htmlFor="nivelo-result-input" className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">
              Étape 2 — Détection automatique (colle ton résultat Nivelo, ex. « A2-B1 — Most likely: A2 »)
            </label>
            <input
              id="nivelo-result-input"
              type="text"
              value={rawResultInput}
              onChange={(e) => handleResultTextChange(e.target.value)}
              placeholder="Ex: A2-B1 — Most likely: A2"
              className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
            {detectedLevel && (
              <p className="text-xs text-emerald-700 mt-1.5 font-medium">
                Niveau détecté et synchronisé : <strong>{detectedLevel}</strong>
              </p>
            )}
          </div>

          <div>
            <label htmlFor="level-select" className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">
              Ou sélectionne directement ton niveau (mise à jour immédiate)
            </label>
            <select
              id="level-select"
              value={selectedLevel}
              disabled={saving}
              onChange={(e) => handleManualLevelSelect(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-lg text-sm font-semibold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500 disabled:opacity-50"
            >
              {LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>{lvl}</option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}