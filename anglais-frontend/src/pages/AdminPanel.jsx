import { useState, useEffect, useMemo } from 'react';
import { Crown, ClipboardList, Megaphone, Trash2, AlertTriangle, TrendingUp, BarChart3, KeyRound } from 'lucide-react';
import { API_BASE_URL } from '../config';
import AdminExercises from './AdminExercises.jsx';

const authHeaders = () => ({
  'Content-Type': 'application/json',
  'Authorization': `Bearer ${localStorage.getItem('token')}`,
});

const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

const LEVEL_COLORS = {
  A1: 'bg-slate-400', A2: 'bg-blue-400', B1: 'bg-emerald-500',
  B2: 'bg-amber-500', C1: 'bg-orange-500', C2: 'bg-red-600',
};

const LEVEL_HEX = {
  A1: '#94a3b8', A2: '#60a5fa', B1: '#10b981',
  B2: '#f59e0b', C1: '#f97316', C2: '#dc2626',
};

const SECTIONS = [
  { value: 'debate', label: 'Débat' },
  { value: 'interpretation', label: 'Interprétation' },
  { value: 'news', label: 'Actualités' },
  { value: 'drama', label: 'Théâtre' },
];

const PREVIEW_MEMBERS_COUNT = 5;

const toIsoDeadline = (localDatetimeValue) => {
  if (!localDatetimeValue) return null;
  const parsed = new Date(localDatetimeValue);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
};

function levelToScore(level) {
  if (!level) return null;
  const idx = CEFR_LEVELS.indexOf(String(level).toUpperCase());
  return idx >= 0 ? idx + 1 : null;
}

function scoreToLevelLabel(score) {
  const rounded = Math.round(score);
  if (rounded < 1) return 'A1';
  if (rounded > 6) return 'C2';
  return CEFR_LEVELS[rounded - 1];
}

function formatShortDate(rawDate) {
  if (!rawDate) return '';
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return String(rawDate);
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

function buildEvolutionSeries(history = [], series = []) {
  if (Array.isArray(series) && series.length > 0) {
    return series
      .map((item, idx) => {
        const numericScore =
          typeof item.avg_score === 'number'
            ? item.avg_score
            : typeof item.average_score === 'number'
              ? item.average_score
              : levelToScore(item.level || item.average_level);
        if (numericScore === null) return null;
        return {
          id: item.id || idx,
          label: item.label || formatShortDate(item.date || item.recorded_at) || `#${idx + 1}`,
          score: Math.min(6, Math.max(1, numericScore)),
          levelLabel: item.level || item.average_level || scoreToLevelLabel(numericScore),
          detail: item.detail || (item.count ? `${item.count} évaluation(s)` : ''),
        };
      })
      .filter(Boolean);
  }

  if (!Array.isArray(history) || history.length === 0) {
    return [];
  }

  const sorted = [...history].sort((a, b) => {
    const da = new Date(a.created_at || a.recorded_at || 0).getTime();
    const db = new Date(b.created_at || b.recorded_at || 0).getTime();
    return da - db;
  });

  const byDay = new Map();
  for (const entry of sorted) {
    const rawDate = entry.created_at || entry.recorded_at;
    const dayKey = rawDate ? new Date(rawDate).toISOString().slice(0, 10) : `item-${byDay.size}`;
    const targetLevel = entry.new_level || entry.level;
    const score = levelToScore(targetLevel);
    if (score === null) continue;

    if (!byDay.has(dayKey)) {
      byDay.set(dayKey, {
        dateKey: dayKey,
        label: formatShortDate(rawDate) || dayKey,
        scores: [score],
        levels: [targetLevel],
      });
    } else {
      const bucket = byDay.get(dayKey);
      bucket.scores.push(score);
      bucket.levels.push(targetLevel);
    }
  }

  return Array.from(byDay.values()).map((bucket, index) => {
    const avg = bucket.scores.reduce((acc, v) => acc + v, 0) / bucket.scores.length;
    return {
      id: `${bucket.dateKey}-${index}`,
      label: bucket.label,
      score: Number(avg.toFixed(2)),
      levelLabel: scoreToLevelLabel(avg),
      detail: `${bucket.scores.length} validation(s) (${bucket.levels.join(', ')})`,
    };
  });
}

export default function AdminPanel() {
  const [tab, setTab] = useState('operationnel');

  const [requests, setRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(true);
  const [requestActionId, setRequestActionId] = useState(null);

  const [members, setMembers] = useState([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [showAllMembers, setShowAllMembers] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [promotingId, setPromotingId] = useState(null);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [editingLevelId, setEditingLevelId] = useState(null);
  const [banningId, setBanningId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [resettingPwdId, setResettingPwdId] = useState(null);
  const [resetResult, setResetResult] = useState(null);

  const [manageRooms, setManageRooms] = useState([]);
  const [closingRoomId, setClosingRoomId] = useState(null);

  const [announceTitle, setAnnounceTitle] = useState('');
  const [announceContent, setAnnounceContent] = useState('');
  const [announceSubmitting, setAnnounceSubmitting] = useState(false);
  const [announceFeedback, setAnnounceFeedback] = useState('');

  const [levelStats, setLevelStats] = useState(null);
  const [engagement, setEngagement] = useState(null);
  const [avgProgress, setAvgProgress] = useState(null);
  const [roomActivity, setRoomActivity] = useState(null);
  const [hoveredPointIdx, setHoveredPointIdx] = useState(null);

  const [exercises, setExercises] = useState([]);
  const [loadingExercises, setLoadingExercises] = useState(true);
  const [showExerciseForm, setShowExerciseForm] = useState(false);
  const [exTitle, setExTitle] = useState('');
  const [exInstructions, setExInstructions] = useState('');
  const [exResponseType, setExResponseType] = useState('text');
  const [exSection, setExSection] = useState('debate');
  const [exDeadline, setExDeadline] = useState('');
  const [savingExercise, setSavingExercise] = useState(false);
  const [deletingExerciseId, setDeletingExerciseId] = useState(null);

  const [statsError, setStatsError] = useState('');

  const [saFullName, setSaFullName] = useState('');
  const [saEmail, setSaEmail] = useState('');
  const [saPassword, setSaPassword] = useState('');
  const [saSubmitting, setSaSubmitting] = useState(false);
  const [saFeedback, setSaFeedback] = useState('');

  const fetchExercises = async () => {
    setLoadingExercises(true);
    try {
      const res = await fetch(`${API_BASE_URL}/exercises/`, { headers: authHeaders() });
      setExercises(res.ok ? await res.json() : []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingExercises(false);
    }
  };

  const resetExerciseForm = () => {
    setExTitle('');
    setExInstructions('');
    setExResponseType('text');
    setExSection(currentUser?.section || 'debate');
    setExDeadline('');
    setShowExerciseForm(false);
  };

  const handleCreateExercise = async (e) => {
    e.preventDefault();
    const isoDeadline = toIsoDeadline(exDeadline);
    if (!isoDeadline) {
      alert('Choisis une date limite valide.');
      return;
    }
    setSavingExercise(true);
    try {
      const payload = {
        title: exTitle.trim(),
        instructions: exInstructions.trim(),
        response_type: exResponseType,
        section: currentUser?.is_super_admin ? exSection : (currentUser?.section || exSection),
        deadline: isoDeadline,
      };
      const res = await fetch(`${API_BASE_URL}/exercises/`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Erreur lors de la création de l'exercice.");
      resetExerciseForm();
      fetchExercises();
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingExercise(false);
    }
  };

  const handleDeleteExercise = async (id) => {
    if (!window.confirm('Supprimer cet exercice ?')) return;
    setDeletingExerciseId(id);
    try {
      const res = await fetch(`${API_BASE_URL}/exercises/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Erreur lors de la suppression.');
      setExercises(prev => prev.filter(ex => ex.id !== id));
    } catch (err) {
      alert(err.message);
    } finally {
      setDeletingExerciseId(null);
    }
  };

  const fetchRequests = async () => {
    setLoadingRequests(true);
    try {
      const res = await fetch(`${API_BASE_URL}/account-requests/`, { headers: authHeaders() });
      const data = await res.json();
      setRequests(Array.isArray(data) ? data.filter(r => r.status === 'pending') : []);
    } catch (err) {
      console.error('Erreur chargement demandes :', err);
    } finally {
      setLoadingRequests(false);
    }
  };

  const fetchMembers = async () => {
    setLoadingMembers(true);
    try {
      const res = await fetch(`${API_BASE_URL}/users/`, { headers: authHeaders() });
      const data = await res.json();
      setMembers(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Erreur chargement membres :', err);
    } finally {
      setLoadingMembers(false);
    }
  };

  const fetchManageRooms = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/rooms/`, { headers: authHeaders() });
      const data = await res.json();
      setManageRooms(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Erreur chargement salons :', err);
    }
  };

  const handleBanToggle = async (member) => {
    if (!window.confirm(member.is_active
      ? `Bannir ${member.full_name} ? Il ne pourra plus se connecter, même s'il est actuellement en session.`
      : `Réactiver ${member.full_name} ?`)) return;

    setBanningId(member.id);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/users/${member.id}/toggle-active`, {
        method: 'PATCH', headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);
      setMembers(prev => prev.map(m => m.id === member.id ? { ...m, is_active: data.is_active } : m));
    } catch (err) {
      alert(err.message);
    } finally {
      setBanningId(null);
    }
  };

  const handleResetPassword = async (member) => {
    const customPwd = window.prompt(
      `Nouveau mot de passe pour ${member.full_name} (6 caractères min.) - ou laisse vide pour en générer un automatiquement :`
    );
    if (customPwd === null) return;

    const trimmedPwd = customPwd.trim();
    if (trimmedPwd && trimmedPwd.length < 6) {
      alert('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }

    setResettingPwdId(member.id);
    setResetResult(null);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/users/${member.id}/reset-password`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(trimmedPwd ? { new_password: trimmedPwd } : {}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Erreur lors de la réinitialisation.');
      setResetResult({
        memberName: member.full_name,
        email: member.email,
        password: data.temporary_password,
      });
    } catch (err) {
      alert(err.message);
    } finally {
      setResettingPwdId(null);
    }
  };

  const handleDeleteUser = async (member) => {
    if (!window.confirm(`SUPPRIMER DÉFINITIVEMENT le compte de ${member.full_name} ? Cette action est irréversible et effacera son accès au site.`)) return;
    setDeletingId(member.id);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/users/${member.id}`, { method: 'DELETE', headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);
      setMembers(prev => prev.filter(m => m.id !== member.id));
    } catch (err) {
      alert(err.message);
    } finally {
      setDeletingId(null);
    }
  };

  const handleCloseRoom = async (room) => {
    if (!window.confirm(`Fermer le salon "${room.name}" ? Plus personne ne pourra y écrire (l'historique reste visible).`)) return;
    setClosingRoomId(room.id);
    try {
      const res = await fetch(`${API_BASE_URL}/rooms/${room.id}/close`, {
        method: 'PATCH', headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);
      setManageRooms(prev => prev.map(r => r.id === room.id ? { ...r, is_closed: true } : r));
    } catch (err) {
      alert(err.message);
    } finally {
      setClosingRoomId(null);
    }
  };

  const handleDeleteRoom = async (room) => {
    if (!window.confirm(`SUPPRIMER DÉFINITIVEMENT "${room.name}" ? Efface tous ses messages, action irréversible.`)) return;
    setClosingRoomId(room.id);
    try {
      const res = await fetch(`${API_BASE_URL}/rooms/${room.id}`, { method: 'DELETE', headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);
      setManageRooms(prev => prev.filter(r => r.id !== room.id));
    } catch (err) {
      alert(err.message);
    } finally {
      setClosingRoomId(null);
    }
  };

  const fetchStats = async () => {
    setStatsError('');
    try {
      const [levelRes, engagementRes, progressRes, roomsRes] = await Promise.all([
        fetch(`${API_BASE_URL}/stats/level-distribution`, { headers: authHeaders() }),
        fetch(`${API_BASE_URL}/stats/engagement`, { headers: authHeaders() }),
        fetch(`${API_BASE_URL}/stats/average-progress`, { headers: authHeaders() }),
        fetch(`${API_BASE_URL}/stats/room-activity`, { headers: authHeaders() }),
      ]);
      if (!levelRes.ok || !engagementRes.ok || !progressRes.ok || !roomsRes.ok) throw new Error('Erreur lors du chargement des statistiques.');
      setLevelStats(await levelRes.json());
      setEngagement(await engagementRes.json());
      setAvgProgress(await progressRes.json());
      setRoomActivity(await roomsRes.json());
    } catch (err) {
      setStatsError(err.message);
    }
  };

  useEffect(() => {
    fetchRequests();
    fetchMembers();
    fetchManageRooms();
    fetchExercises();
    fetch(`${API_BASE_URL}/auth/me`, { headers: authHeaders() })
      .then(r => r.ok ? r.json() : null)
      .then((u) => {
        setCurrentUser(u);
        if (u?.section) setExSection(u.section);
      })
      .catch(() => {});
  }, []);

  const handlePromoteAdmin = async (member) => {
    const section = member._section || 'debate';
    const sectionLabel = SECTIONS.find(s => s.value === section)?.label || section;
    if (!window.confirm(`Promouvoir ${member.full_name} en Admin de la section "${sectionLabel}" ? Il aura les pouvoirs d'Admin uniquement sur cette section.`)) return;
    setPromotingId(member.id);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/users/${member.id}/promote?new_role=ADMIN&section=${section}`, { method: 'PUT', headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);
      setMembers(prev => prev.map(m => m.id === member.id ? { ...m, role: 'ADMIN', section } : m));
    } catch (err) {
      alert(err.message);
    } finally {
      setPromotingId(null);
    }
  };

  const filteredMembers = members.filter(m =>
    m.full_name.toLowerCase().includes(memberSearch.toLowerCase()) || m.email.toLowerCase().includes(memberSearch.toLowerCase())
  );

  const visibleMembers = memberSearch.trim() || showAllMembers
    ? filteredMembers
    : filteredMembers.slice(0, PREVIEW_MEMBERS_COUNT);

  useEffect(() => {
    if (tab === 'stats') fetchStats();
  }, [tab]);

  const handleApprove = async (id) => {
    setRequestActionId(id);
    try {
      const res = await fetch(`${API_BASE_URL}/account-requests/${id}/approve`, { method: 'POST', headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);
      fetchRequests();
      fetchMembers();
    } catch (err) {
      alert(err.message);
    } finally {
      setRequestActionId(null);
    }
  };

  const handleReject = async (id) => {
    setRequestActionId(id);
    try {
      const res = await fetch(`${API_BASE_URL}/account-requests/${id}/reject`, { method: 'POST', headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);
      fetchRequests();
    } catch (err) {
      alert(err.message);
    } finally {
      setRequestActionId(null);
    }
  };

  const handleLevelChange = async (userId, newLevel, memberName) => {
    if (!window.confirm(`Confirmer le changement de niveau de ${memberName} vers ${newLevel} ?`)) return;
    setEditingLevelId(userId);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/users/${userId}/level`, {
        method: 'PATCH', headers: authHeaders(), body: JSON.stringify({ english_level: newLevel }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);
      setMembers(prev => prev.map(m => m.id === userId ? { ...m, english_level: newLevel } : m));
    } catch (err) {
      alert(err.message);
    } finally {
      setEditingLevelId(null);
    }
  };

  const handleSectionChange = async (userId, newSection, memberName) => {
    if (!window.confirm(`Confirmer le changement de section de ${memberName} vers "${SECTIONS.find(s => s.value === newSection)?.label}" ?`)) return;
    try {
      const res = await fetch(`${API_BASE_URL}/admin/users/${userId}/section`, {
        method: 'PATCH', headers: authHeaders(), body: JSON.stringify({ section: newSection }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail);
      setMembers(prev => prev.map(m => m.id === userId ? { ...m, section: newSection } : m));
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSendAnnouncement = async (e) => {
    e.preventDefault();
    setAnnounceFeedback('');
    setAnnounceSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/posts/`, {
        method: 'POST', headers: authHeaders(),
        body: JSON.stringify({ title: announceTitle, content: announceContent, post_type: 'official' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Erreur lors de l'envoi.");
      setAnnounceFeedback('ok:Annonce publiée dans le flux officiel.');
      setAnnounceTitle('');
      setAnnounceContent('');
    } catch (err) {
      setAnnounceFeedback(`err:${err.message}`);
    } finally {
      setAnnounceSubmitting(false);
    }
  };

  const handleCreateSuperAdmin = async (e) => {
    e.preventDefault();
    setSaFeedback(''); setSaSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/create-super-admin`, {
        method: 'POST', headers: authHeaders(),
        body: JSON.stringify({ full_name: saFullName, email: saEmail, password: saPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Erreur.");
      setSaFeedback(`ok:${data.message}`);
      setSaFullName(''); setSaEmail(''); setSaPassword('');
    } catch (err) {
      setSaFeedback(`err:${err.message}`);
    } finally {
      setSaSubmitting(false);
    }
  };

  const renderFeedback = (feedback) => {
    if (!feedback) return null;
    const isOk = feedback.startsWith('ok:');
    const text = feedback.slice(feedback.indexOf(':') + 1);
    return (
      <p className={`text-xs mb-2 flex items-center gap-1.5 ${isOk ? 'text-emerald-600' : 'text-amber-600'}`}>
        {!isOk && <AlertTriangle size={13} />} {text}
      </p>
    );
  };

  const evolutionPoints = useMemo(() => {
    const rawHistory =
      avgProgress?.history ||
      avgProgress?.level_history ||
      levelStats?.history ||
      [];
    const rawSeries =
      avgProgress?.evolution_series ||
      avgProgress?.series ||
      levelStats?.evolution_series ||
      [];
    return buildEvolutionSeries(rawHistory, rawSeries);
  }, [avgProgress, levelStats]);

  const svgWidth = 640;
  const svgHeight = 210;
  const padLeft = 42;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 32;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const curveCoords = useMemo(() => {
    if (evolutionPoints.length === 0) return [];
    return evolutionPoints.map((pt, i) => {
      const x =
        evolutionPoints.length === 1
          ? padLeft + plotW / 2
          : padLeft + (i / (evolutionPoints.length - 1)) * plotW;
      const normalizedY = (pt.score - 1) / 5;
      const y = padTop + (1 - normalizedY) * plotH;
      return { ...pt, x, y };
    });
  }, [evolutionPoints, plotW, plotH]);

  const linePath = useMemo(() => {
    if (curveCoords.length === 0) return '';
    return curveCoords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  }, [curveCoords]);

  const areaPath = useMemo(() => {
    if (curveCoords.length === 0) return '';
    const baseY = padTop + plotH;
    const first = curveCoords[0];
    const last = curveCoords[curveCoords.length - 1];
    return `${linePath} L ${last.x.toFixed(1)} ${baseY.toFixed(1)} L ${first.x.toFixed(1)} ${baseY.toFixed(1)} Z`;
  }, [curveCoords, linePath, plotH]);

  const activePoint =
    hoveredPointIdx !== null ? curveCoords[hoveredPointIdx] : curveCoords[curveCoords.length - 1];

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="bg-slate-900 text-white rounded-lg p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-black">Espace Administration</h1>
          <p className="text-sm text-slate-400">Gestion du club et suivi des statistiques</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={() => setTab('operationnel')} className={`px-3 sm:px-4 py-2 rounded text-xs sm:text-sm font-bold transition ${tab === 'operationnel' ? 'bg-red-600' : 'bg-white/10 hover:bg-white/20'}`}>
            Gestion Opérationnelle
          </button>
          <button onClick={() => setTab('stats')} className={`px-3 sm:px-4 py-2 rounded text-xs sm:text-sm font-bold transition ${tab === 'stats' ? 'bg-red-600' : 'bg-white/10 hover:bg-white/20'}`}>
            Statistiques & Analyses
          </button>
          {currentUser?.role === 'ADMIN' && (
            <button onClick={() => setTab('exercises')} className={`px-3 sm:px-4 py-2 rounded text-xs sm:text-sm font-bold transition ${tab === 'exercises' ? 'bg-red-600' : 'bg-white/10 hover:bg-white/20'}`}>
              Exercices
            </button>
          )}
        </div>
      </div>

      {tab === 'operationnel' && (
        <div className="space-y-4 sm:space-y-6">
          {currentUser?.is_super_admin && (
            <div className="bg-white rounded-lg shadow-sm border border-purple-200 p-4 sm:p-5">
              <h2 className="font-bold text-slate-900 mb-3 flex items-center gap-2"><Crown size={18} className="text-purple-600" /> Créer un nouveau Super Admin</h2>
              {renderFeedback(saFeedback)}
              <form onSubmit={handleCreateSuperAdmin} className="space-y-2">
                <input type="text" placeholder="Nom complet" value={saFullName} onChange={(e) => setSaFullName(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded text-sm" required />
                <input type="email" placeholder="Email" value={saEmail} onChange={(e) => setSaEmail(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded text-sm" required />
                <input type="password" placeholder="Mot de passe" value={saPassword} onChange={(e) => setSaPassword(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded text-sm" required minLength={6} />
                <button type="submit" disabled={saSubmitting}
                  className="w-full sm:w-auto bg-purple-600 hover:bg-purple-700 text-white font-bold px-4 py-2 rounded text-sm transition disabled:opacity-50">
                  {saSubmitting ? 'Création...' : 'Créer ce Super Admin'}
                </button>
              </form>
            </div>
          )}

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-5">
            <h2 className="font-bold text-slate-900 mb-3">
              Demandes de compte en attente {requests.length > 0 && <span className="text-red-600">({requests.length})</span>}
            </h2>
            {loadingRequests ? (
              <p className="text-sm text-slate-500">Chargement...</p>
            ) : requests.length === 0 ? (
              <p className="text-sm text-slate-400 italic">Aucune demande en attente.</p>
            ) : (
              <div className="space-y-3">
                {requests.map(req => (
                  <div key={req.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3 border border-slate-200 rounded-lg">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900 break-words">
                        {req.full_name} - {req.email}
                      </p>
                      {req.message && <p className="text-xs text-slate-500 italic mt-0.5 break-words">"{req.message}"</p>}
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button onClick={() => handleApprove(req.id)} disabled={requestActionId === req.id} className="flex-1 sm:flex-none bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded transition disabled:opacity-50">Approuver</button>
                      <button onClick={() => handleReject(req.id)} disabled={requestActionId === req.id} className="flex-1 sm:flex-none bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold px-3 py-1.5 rounded transition disabled:opacity-50">Refuser</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-5">
            <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
              <h2 className="font-bold text-slate-900 flex items-center gap-2">
                <ClipboardList size={18} /> Exercices ({exercises.length})
              </h2>
              <button
                onClick={() => { resetExerciseForm(); setShowExerciseForm(true); }}
                className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-3 py-1.5 rounded transition"
              >
                + Nouvel exercice
              </button>
            </div>

            {showExerciseForm && (
              <form onSubmit={handleCreateExercise} className="mb-4 p-3 sm:p-4 border border-slate-200 rounded-lg space-y-2.5 bg-slate-50">
                <input
                  type="text"
                  placeholder="Titre de l'exercice"
                  value={exTitle}
                  onChange={(e) => setExTitle(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded text-sm bg-white"
                  required
                />
                <textarea
                  placeholder="Écris librement la consigne de l'exercice..."
                  value={exInstructions}
                  onChange={(e) => setExInstructions(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded text-sm bg-white h-24 resize-none"
                  required
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Type de réponse</label>
                    <select
                      value={exResponseType}
                      onChange={(e) => setExResponseType(e.target.value)}
                      className="w-full p-1.5 border border-slate-200 rounded text-xs bg-white"
                    >
                      <option value="text">Texte</option>
                      <option value="audio">Audio</option>
                    </select>
                  </div>
                  {currentUser?.is_super_admin && (
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Section</label>
                      <select
                        value={exSection}
                        onChange={(e) => setExSection(e.target.value)}
                        className="w-full p-1.5 border border-slate-200 rounded text-xs bg-white"
                      >
                        {SECTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Date limite</label>
                    <input
                      type="datetime-local"
                      value={exDeadline}
                      onChange={(e) => setExDeadline(e.target.value)}
                      className="w-full p-1.5 border border-slate-200 rounded text-xs bg-white"
                      required
                    />
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingExercise}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded transition disabled:opacity-50"
                  >
                    {savingExercise ? 'Création...' : "Publier l'exercice"}
                  </button>
                  <button type="button" onClick={resetExerciseForm} className="text-xs text-slate-500 px-3 py-1.5">
                    Annuler
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {loadingExercises ? (
                <p className="text-sm text-slate-500">Chargement...</p>
              ) : exercises.length === 0 ? (
                <p className="text-sm text-slate-400 italic">Aucun exercice créé pour le moment.</p>
              ) : (
                exercises.map(ex => (
                  <div key={ex.id} className="flex items-center justify-between gap-2 p-2.5 border border-slate-100 rounded-lg">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">{ex.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">{ex.instructions}</p>
                      <p className="text-[10px] text-slate-400">
                        Réponse : {ex.response_type === 'audio' ? 'Audio' : 'Texte'}
                        {ex.section && ` · ${SECTIONS.find(s => s.value === ex.section)?.label || ex.section}`}
                        {ex.deadline && ` · Limite : ${new Date(ex.deadline).toLocaleString('fr-FR')}`}
                      </p>
                    </div>
                    <button
                      onClick={() => handleDeleteExercise(ex.id)}
                      disabled={deletingExerciseId === ex.id}
                      className="text-xs bg-red-50 hover:bg-red-100 text-red-600 px-2 py-1 rounded shrink-0 disabled:opacity-50"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-5">
            <h2 className="font-bold text-slate-900 mb-3 flex items-center gap-2"><Megaphone size={18} /> Envoyer une annonce officielle</h2>
            {renderFeedback(announceFeedback)}
            <form onSubmit={handleSendAnnouncement} className="space-y-2">
              <input type="text" placeholder="Titre de l'annonce" value={announceTitle} onChange={(e) => setAnnounceTitle(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-red-500" required />
              <textarea placeholder="Contenu..." value={announceContent} onChange={(e) => setAnnounceContent(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded text-sm h-20 resize-none focus:outline-none focus:ring-2 focus:ring-red-500" required />
              <button type="submit" disabled={announceSubmitting} className="w-full sm:w-auto bg-red-600 hover:bg-red-700 text-white text-sm font-bold px-4 py-2 rounded transition disabled:opacity-50">
                {announceSubmitting ? 'Envoi...' : 'Publier dans le flux officiel'}
              </button>
            </form>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="font-bold text-slate-900">
                Membres ({filteredMembers.length}/{members.length})
              </h2>
              {!memberSearch.trim() && filteredMembers.length > PREVIEW_MEMBERS_COUNT && (
                <button
                  type="button"
                  onClick={() => setShowAllMembers((prev) => !prev)}
                  className="text-xs font-bold text-blue-900 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition"
                >
                  {showAllMembers
                    ? 'Réduire la liste'
                    : `Voir toute la liste (${filteredMembers.length})`}
                </button>
              )}
            </div>

            <input
              type="text"
              value={memberSearch}
              onChange={(e) => {
                setMemberSearch(e.target.value);
                if (e.target.value.trim()) {
                  setShowAllMembers(true);
                }
              }}
              placeholder="Rechercher un membre par nom ou email..."
              className="w-full mb-3 p-2 border border-slate-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
            />

            {resetResult && (
              <div className="mb-3 p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
                <div>
                  Mot de passe défini pour <strong>{resetResult.memberName}</strong> ({resetResult.email}) :{' '}
                  <code className="bg-white px-2 py-0.5 rounded border border-emerald-300 font-bold select-all">
                    {resetResult.password}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => setResetResult(null)}
                  className="text-emerald-700 hover:underline font-semibold"
                >
                  Fermer
                </button>
              </div>
            )}

            {loadingMembers ? (
              <p className="text-sm text-slate-500">Chargement...</p>
            ) : filteredMembers.length === 0 ? (
              <p className="text-sm text-slate-400 italic">Aucun membre trouvé.</p>
            ) : (
              <>
                <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
                  <table className="w-full text-sm min-w-[780px] sm:min-w-0">
                    <thead>
                      <tr className="text-left text-xs uppercase text-slate-400 border-b border-slate-100">
                        <th className="pb-2">Nom</th>
                        <th className="pb-2">Email</th>
                        <th className="pb-2">Rôle</th>
                        <th className="pb-2">Section</th>
                        <th className="pb-2">Niveau</th>
                        <th className="pb-2">Statut</th>
                        <th className="pb-2">Mot de passe</th>
                        <th className="pb-2">Supprimer</th>
                        {currentUser?.is_super_admin && <th className="pb-2">Admin</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleMembers.map((m) => (
                        <tr key={m.id} className="border-b border-slate-50">
                          <td className="py-2 font-medium text-slate-800">{m.full_name}</td>
                          <td className="py-2 text-slate-500">{m.email}</td>
                          <td className="py-2 text-slate-500">{m.role}</td>
                          <td className="py-2 text-xs">
                            {currentUser?.is_super_admin ? (
                              <select
                                value={m.section || ''}
                                onChange={(e) => handleSectionChange(m.id, e.target.value, m.full_name)}
                                className="border border-slate-200 rounded px-2 py-1 text-xs bg-white focus:outline-none"
                              >
                                {SECTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                              </select>
                            ) : (
                              SECTIONS.find(s => s.value === m.section)?.label || '-'
                            )}
                          </td>
                          <td className="py-2">
                            <select
                              value={m.english_level || 'A1'}
                              disabled={editingLevelId === m.id}
                              onChange={(e) => handleLevelChange(m.id, e.target.value, m.full_name)}
                              className="border border-slate-200 rounded px-2 py-1 text-xs bg-white focus:outline-none disabled:opacity-50"
                            >
                              {CEFR_LEVELS.map(lvl => <option key={lvl} value={lvl}>{lvl}</option>)}
                            </select>
                          </td>
                          <td className="py-2">
                            <button
                              onClick={() => handleBanToggle(m)}
                              disabled={banningId === m.id || m.role === 'ADMIN'}
                              title={m.role === 'ADMIN' ? "Impossible de bannir un Admin" : ''}
                              className={`text-xs font-bold px-3 py-1 rounded-full transition disabled:opacity-40 ${
                                m.is_active === false ? 'bg-slate-200 text-slate-600 hover:bg-slate-300' : 'bg-red-50 text-red-600 border border-red-200 hover:bg-red-100'
                              }`}
                            >
                              {banningId === m.id ? '...' : (m.is_active === false ? 'Réactiver' : 'Bannir')}
                            </button>
                          </td>
                          <td className="py-2">
                            <button
                              type="button"
                              onClick={() => handleResetPassword(m)}
                              disabled={resettingPwdId === m.id || (!currentUser?.is_super_admin && m.role === 'ADMIN')}
                              title={
                                !currentUser?.is_super_admin && m.role === 'ADMIN'
                                  ? 'Réservé au Super Admin pour un compte Admin'
                                  : 'Réinitialiser le mot de passe'
                              }
                              className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 disabled:opacity-40 transition"
                            >
                              <KeyRound size={12} />
                              {resettingPwdId === m.id ? '...' : 'Reset'}
                            </button>
                          </td>
                          <td className="py-2">
                            <button
                              onClick={() => handleDeleteUser(m)}
                              disabled={deletingId === m.id || m.role === 'ADMIN'}
                              title={m.role === 'ADMIN' ? "Impossible de supprimer un Admin" : ''}
                              className="text-xs font-bold px-3 py-1 rounded-full bg-red-600 text-white hover:bg-red-700 disabled:opacity-40 transition"
                            >
                              {deletingId === m.id ? '...' : 'Supprimer'}
                            </button>
                          </td>
                          {currentUser?.is_super_admin && (
                            <td className="py-2">
                              {m.role === 'ADMIN' ? (
                                <span className="text-[10px] text-slate-400">Déjà Admin ({SECTIONS.find(s => s.value === m.section)?.label || '-'})</span>
                              ) : (
                                <div className="flex items-center gap-1">
                                  <select
                                    value={m._section || 'debate'}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setMembers(prev => prev.map(item => item.id === m.id ? { ...item, _section: val } : item));
                                    }}
                                    className="border border-slate-200 rounded px-1.5 py-1 text-xs bg-white"
                                  >
                                    {SECTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                                  </select>
                                  <button
                                    onClick={() => handlePromoteAdmin(m)}
                                    disabled={promotingId === m.id}
                                    className="text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white px-2.5 py-1 rounded transition disabled:opacity-50"
                                  >
                                    {promotingId === m.id ? '...' : 'Promouvoir'}
                                  </button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {!memberSearch.trim() && filteredMembers.length > PREVIEW_MEMBERS_COUNT && (
                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Affichage de {visibleMembers.length} sur {filteredMembers.length} membres
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAllMembers((prev) => !prev)}
                      className="font-bold text-red-600 hover:text-red-700 transition"
                    >
                      {showAllMembers ? 'Réduire la liste' : 'Voir toute la liste'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-5">
            <h2 className="font-bold text-slate-900 mb-3">Salons de discussion ({manageRooms.length})</h2>
            {manageRooms.length === 0 ? (
              <p className="text-sm text-slate-400 italic">Aucun salon créé pour le moment.</p>
            ) : (
              <div className="space-y-2">
                {manageRooms.map(room => (
                  <div key={room.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 border border-slate-100 rounded-lg">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{room.name}</p>
                      <p className="text-xs text-slate-400">{room.is_closed ? 'Fermé' : 'Ouvert'}</p>
                    </div>
                    <div className="flex gap-2">
                      {!room.is_closed && (
                        <button
                          onClick={() => handleCloseRoom(room)}
                          disabled={closingRoomId === room.id}
                          className="text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 px-3 py-1 rounded transition disabled:opacity-50"
                        >
                          Fermer
                        </button>
                      )}
                      <button
                        onClick={() => handleDeleteRoom(room)}
                        disabled={closingRoomId === room.id}
                        className="text-xs font-bold bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 px-3 py-1 rounded transition disabled:opacity-50"
                      >
                        Supprimer
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'stats' && (
        <div className="space-y-4 sm:space-y-6">
          {statsError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded flex items-center gap-2">
              <AlertTriangle size={16} className="shrink-0" />
              <span>{statsError}</span>
            </div>
          )}

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-5">
            <h2 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
              <BarChart3 size={18} className="text-slate-700" />
              Répartition des niveaux d&apos;anglais
            </h2>
            {!levelStats ? (
              <p className="text-sm text-slate-500">Chargement...</p>
            ) : (
              <div className="space-y-2">
                {(levelStats.distribution || []).map((row) => (
                  <div key={row.level} className="flex items-center gap-3">
                    <span className="w-8 text-xs font-bold text-slate-600">{row.level}</span>
                    <div className="flex-1 bg-slate-100 rounded-full h-4 overflow-hidden">
                      <div
                        className={`h-full ${LEVEL_COLORS[row.level] || 'bg-slate-500'} transition-all`}
                        style={{ width: `${row.percentage}%` }}
                      />
                    </div>
                    <span className="w-24 text-xs text-slate-500 text-right tabular-nums">
                      {row.count} ({row.percentage}%)
                    </span>
                  </div>
                ))}
                <p className="text-xs text-slate-400 pt-2">
                  {levelStats.total_members} membres au total
                </p>
              </div>
            )}
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="font-bold text-slate-900 flex items-center gap-2">
                  <TrendingUp size={18} className="text-red-600" />
                  Courbe d&apos;évolution des membres du club
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Progression chronologique des niveaux validés (repères CEFR de A1 à C2).
                </p>
              </div>
              {activePoint && (
                <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700">
                  <span className="font-semibold">{activePoint.label}</span> · Repère :{' '}
                  <strong className="text-slate-900">{activePoint.levelLabel}</strong> ({activePoint.score}/6)
                  {activePoint.detail ? ` - ${activePoint.detail}` : ''}
                </div>
              )}
            </div>

            {!levelStats && !avgProgress ? (
              <p className="text-sm text-slate-500">Chargement...</p>
            ) : curveCoords.length === 0 ? (
              <p className="text-sm text-slate-400 italic">
                Pas encore assez de données - le suivi vient de commencer, les chiffres apparaîtront avec le temps.
              </p>
            ) : (
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  className="w-full min-w-[420px] h-auto select-none"
                  role="img"
                  aria-label="Courbe d'évolution des membres du club"
                >
                  <defs>
                    <linearGradient id="adminClubEvolutionArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#dc2626" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#dc2626" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {CEFR_LEVELS.map((lvl, i) => {
                    const scoreVal = i + 1;
                    const y = padTop + (1 - (scoreVal - 1) / 5) * plotH;
                    return (
                      <g key={lvl}>
                        <line
                          x1={padLeft}
                          y1={y}
                          x2={svgWidth - padRight}
                          y2={y}
                          stroke="#e2e8f0"
                          strokeDasharray="3 3"
                          strokeWidth="1"
                        />
                        <text
                          x={padLeft - 10}
                          y={y + 4}
                          textAnchor="end"
                          className="fill-slate-500 text-[11px] font-semibold"
                        >
                          {lvl}
                        </text>
                      </g>
                    );
                  })}

                  {curveCoords.length > 1 && <path d={areaPath} fill="url(#adminClubEvolutionArea)" />}

                  {curveCoords.length > 1 && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#dc2626"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {curveCoords.map((pt, idx) => {
                    const isHovered = hoveredPointIdx === idx;
                    return (
                      <g
                        key={pt.id}
                        onMouseEnter={() => setHoveredPointIdx(idx)}
                        onMouseLeave={() => setHoveredPointIdx(null)}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isHovered ? 6 : 4.5}
                          fill="#ffffff"
                          stroke={LEVEL_HEX[pt.levelLabel] || '#dc2626'}
                          strokeWidth="2.5"
                        />
                        <text
                          x={pt.x}
                          y={svgHeight - 10}
                          textAnchor="middle"
                          className="fill-slate-500 text-[10px]"
                        >
                          {pt.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-5">
            <h2 className="font-bold text-slate-900 mb-3">Taux d&apos;engagement (7 derniers jours)</h2>
            {!engagement ? (
              <p className="text-sm text-slate-500">Chargement...</p>
            ) : (
              <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                <div className="text-3xl sm:text-4xl font-black text-red-600">{engagement.engagement_rate}%</div>
                <p className="text-sm text-slate-500">
                  {engagement.active_this_week} membre(s) actif(s) sur {engagement.total_members} inscrits
                  <br />
                  <span className="text-xs text-slate-400">Basé sur les connexions enregistrées.</span>
                </p>
              </div>
            )}
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-5">
            <h2 className="font-bold text-slate-900 mb-3">Progrès moyen pour monter d&apos;un niveau</h2>
            {!avgProgress ? (
              <p className="text-sm text-slate-500">Chargement...</p>
            ) : avgProgress.average_days_per_level === null ? (
              <p className="text-sm text-slate-400 italic">{avgProgress.message}</p>
            ) : (
              <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                <div className="text-3xl sm:text-4xl font-black text-red-600">
                  {avgProgress.average_days_per_level}j
                </div>
                <p className="text-sm text-slate-500">
                  En moyenne, sur {avgProgress.sample_size} changement(s) de niveau enregistré(s).
                </p>
              </div>
            )}
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 sm:p-5">
            <h2 className="font-bold text-slate-900 mb-3">Activité par salon de discussion</h2>
            {!roomActivity ? (
              <p className="text-sm text-slate-500">Chargement...</p>
            ) : roomActivity.length === 0 ? (
              <p className="text-sm text-slate-400 italic">Aucun salon créé pour le moment.</p>
            ) : (
              <div className="space-y-2">
                {roomActivity.map((r, idx) => (
                  <div
                    key={r.room_name}
                    className="flex items-center justify-between gap-2 p-2 border-b border-slate-50 last:border-0"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-bold text-slate-400 w-5 shrink-0">#{idx + 1}</span>
                      <span className="text-sm font-medium text-slate-800 truncate">{r.room_name}</span>
                      {r.is_closed && (
                        <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded shrink-0">
                          Fermé
                        </span>
                      )}
                    </div>
                    <span className="text-sm font-bold text-red-600 shrink-0">{r.message_count} msg</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'exercises' && currentUser?.role === 'ADMIN' && <AdminExercises currentUser={currentUser} />}
    </div>
  );
}
