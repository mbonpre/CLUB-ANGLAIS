import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Exercises from './Exercises.jsx';
import {
  MessageCircle, GraduationCap, Settings, X, Menu, Home,
  Users, Rocket, Lock, BookOpen, Megaphone, Loader2, Phone, Mail,
  Pencil, Check, KeyRound, ClipboardList, User, ArrowLeft, AlertCircle, CheckCircle2,
} from 'lucide-react';
import Members from './Members.jsx';
import Projects from './Projects.jsx';
import Chat from './Chat.jsx';
import Posts from './Posts.jsx';
import Login from './Login.jsx';
import AdminPanel from './AdminPanel.jsx';
import Assessment from './Assessment.jsx';
import { API_BASE_URL } from '../config';

const SECTIONS = {
  debate: 'Débat',
  interpretation: 'Interprétation',
  news: 'Actualités',
  drama: 'Théâtre',
};

const WORD_OF_THE_DAY = [
  { en: 'Fluent', fr: 'Courant(e)', example: 'She speaks fluent English.' },
  { en: 'Overcome', fr: 'Surmonter', example: 'You can overcome your fear of speaking.' },
  { en: 'Rewarding', fr: 'Gratifiant', example: 'Learning a language is rewarding.' },
  { en: 'Consistency', fr: 'Régularité', example: 'Consistency beats motivation.' },
  { en: 'Mistake', fr: 'Erreur', example: "Don't be afraid to make mistakes." },
  { en: 'Improve', fr: "S'améliorer", example: 'Practice every day to improve.' },
  { en: 'Confidence', fr: 'Confiance en soi', example: 'Speaking builds confidence.' },
  { en: 'Debate', fr: 'Débat', example: "Let's join tonight's debate." },
  { en: 'Challenge', fr: 'Défi', example: 'Accept the challenge!' },
  { en: 'Achieve', fr: 'Atteindre / Réussir', example: 'You will achieve your goals.' },
];

const PROGRAMMES = [
  '🇺🇸 Parakou Bilingue English Program (3/9 mois)',
  "🇬🇧 CAPAR - Camp d'anglais accéléré (1 mois)",
  '🇨🇦 English Colony (Kids)',
  '🇺🇸🇫🇷 Traduction & Interprétation',
  'Club YEE (8 mois / année académique)',
];

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

const getWordOfTheDay = () => {
  const now = new Date();
  const startUtc = Date.UTC(now.getUTCFullYear(), 0, 0);
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dayOfYear = Math.floor((todayUtc - startUtc) / 86_400_000);
  return WORD_OF_THE_DAY[dayOfYear % WORD_OF_THE_DAY.length];
};

// "default.png" est la valeur par défaut en base : on la traite comme "pas de photo"
const hasCustomAvatar = (url) => Boolean(url && url !== 'default.png');

function AuthRequiredCard({ description, onLogin }) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 sm:p-10 text-center max-w-md mx-auto">
      <Lock className="mx-auto mb-3 text-slate-400" size={40} />
      <h2 className="font-bold text-lg text-slate-900 mb-2">Connexion requise</h2>
      <p className="text-sm text-slate-500 mb-5">{description}</p>
      <button
        type="button"
        onClick={onLogin}
        className="bg-red-600 hover:bg-red-700 text-white font-bold px-5 py-2 rounded text-sm transition"
      >
        Se connecter
      </button>
    </div>
  );
}

function HomeFeedView({
  isAuthenticated,
  pendingExercises,
  memberCount,
  postCount,
  programmes,
  word,
  activeTab,
  setActiveTab,
  isMemberRole,
  onNavigate,
  onLogin,
  onChatClick,
}) {
  const topRef = useRef(null);
  const feedRef = useRef(null);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) return;

    const timer = setTimeout(() => {
      feedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 700);

    return () => clearTimeout(timer);
  }, []);

  const scrollToFeed = () => {
    feedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToTop = () => {
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div ref={topRef} className="space-y-6 sm:space-y-8 scroll-mt-20">
      {pendingExercises > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('exercises')}
          className="w-full text-left bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-4 py-3 text-sm font-semibold flex items-center gap-2 hover:bg-amber-100 transition"
        >
          <ClipboardList size={16} /> Tu as {pendingExercises} exercice(s) à rendre. Clique ici pour les voir.
        </button>
      )}

      {/* Vitrine YEE dominante en pleine largeur */}
      <section className="relative overflow-hidden rounded-2xl bg-blue-950 text-white px-4 py-7 sm:px-8 sm:py-12 md:px-10 md:py-14 border-b-4 border-red-600 shadow-lg">
        <img
          src="/assets/yee-assemblee.jpg"
          alt="Assemblée Générale YEE"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
          className="absolute inset-0 w-full h-full object-cover object-top brightness-110 contrast-105"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/60 to-slate-950/40" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-end md:justify-between gap-5 sm:gap-6">
          <div className="bg-slate-950/55 backdrop-blur-[2px] rounded-xl p-4 sm:p-5 max-w-2xl border border-white/10">
            <span className="inline-block text-[10px] sm:text-xs font-bold uppercase tracking-widest text-red-400 mb-2">
              🇬🇧 YOUNG EAGLES OF ENGLISH (YEE) · Eagles Institute Training Center
            </span>
            <h2 className="text-lg sm:text-3xl md:text-4xl font-black leading-tight mb-2 sm:mb-2.5">
              Apprends, pratique, progresse en anglais à Parakou.
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              Le club international d&apos;anglais de l&apos;Eagles Institute Training Center - 8 mois / une année académique de pratique, débats et échanges avec une communauté active d&apos;apprenants.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:flex sm:gap-4 shrink-0">
            <div className="text-center bg-slate-950/60 border border-white/20 rounded-xl px-4 sm:px-5 py-2.5 sm:py-3 sm:min-w-[96px] backdrop-blur-sm">
              <p className="text-xl sm:text-3xl font-black">{memberCount ?? '-'}</p>
              <p className="text-[10px] uppercase tracking-wider text-slate-300">Membres</p>
            </div>
            <div className="text-center bg-slate-950/60 border border-white/20 rounded-xl px-4 sm:px-5 py-2.5 sm:py-3 sm:min-w-[96px] backdrop-blur-sm">
              <p className="text-xl sm:text-3xl font-black">{postCount ?? '-'}</p>
              <p className="text-[10px] uppercase tracking-wider text-slate-300">Publications</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-5 sm:mt-7 flex flex-wrap items-center gap-3">
          {!isAuthenticated && (
            <button
              type="button"
              onClick={onLogin}
              className="bg-red-600 hover:bg-red-700 text-white font-bold px-5 py-2.5 rounded-lg text-sm transition shadow-md"
            >
              Rejoindre le club →
            </button>
          )}
          <button
            type="button"
            onClick={scrollToFeed}
            className="bg-white/15 hover:bg-white/25 text-white font-semibold px-4 py-2.5 rounded-lg text-xs sm:text-sm backdrop-blur-sm border border-white/20 transition"
          >
            Voir les publications ↓
          </button>
        </div>
      </section>

      {/* Programmes */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-3 sm:p-4 flex flex-wrap gap-2 justify-center text-[11px] sm:text-xs">
        {programmes.map((p) => (
          <span
            key={p}
            className="bg-slate-50 border border-slate-200 rounded-full px-3 py-1.5 font-semibold text-slate-700"
          >
            {p}
          </span>
        ))}
      </div>

      {/* Bandeau compact Mot du jour + Accès rapide */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-red-600 mb-1.5 flex items-center gap-1.5">
              <BookOpen size={13} /> Mot du jour
            </p>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-lg sm:text-xl font-black text-slate-900 leading-tight">{word.en}</p>
              <p className="text-xs sm:text-sm font-medium text-slate-500">{word.fr}</p>
            </div>
          </div>
          <p className="text-xs italic text-slate-400 border-t border-slate-100 pt-2 mt-2.5">
            &ldquo;{word.example}&rdquo;
          </p>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col justify-between">
          <p className="text-[10px] font-bold uppercase tracking-widest text-blue-900 mb-2">
            Accès rapide
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-semibold">
            <button
              type="button"
              onClick={onChatClick}
              className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 transition"
            >
              <span className="flex items-center gap-1.5 truncate">
                <MessageCircle size={14} className="text-blue-900 shrink-0" />
                <span className="truncate">Messagerie</span>
              </span>
              <span className="shrink-0 ml-1">→</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? 'assessment' : 'login')}
              className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 transition"
            >
              <span className="flex items-center gap-1.5 truncate">
                <GraduationCap size={14} className="text-red-600 shrink-0" />
                <span className="truncate">Test de niveau</span>
              </span>
              <span className="shrink-0 ml-1">→</span>
            </button>

            {isMemberRole && (
              <button
                type="button"
                onClick={() => onNavigate('exercises')}
                className="sm:col-span-2 flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 transition"
              >
                <span className="flex items-center gap-1.5 truncate">
                  <ClipboardList size={14} className="text-amber-600 shrink-0" />
                  <span className="truncate">Exercices</span>
                </span>
                {pendingExercises > 0 ? (
                  <span className="bg-red-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0">
                    {pendingExercises}
                  </span>
                ) : (
                  <span className="shrink-0 ml-1">→</span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Fil des publications au premier plan */}
      <div ref={feedRef} className="space-y-4 sm:space-y-5 scroll-mt-20">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 max-w-3xl mx-auto w-full">
          <div className="flex border border-slate-200 bg-white rounded-xl p-1.5 shadow-sm flex-1 w-full">
            <button
              type="button"
              onClick={() => setActiveTab('official')}
              className={`flex-1 py-2 sm:py-2.5 flex items-center justify-center gap-1.5 font-bold text-xs sm:text-sm rounded-lg transition ${
                activeTab === 'official' ? 'bg-blue-900 text-white shadow' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Megaphone size={15} />
              <span className="hidden sm:inline">À la Une du Club (Officiel)</span>
              <span className="sm:hidden">À la Une</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('community')}
              className={`flex-1 py-2 sm:py-2.5 flex items-center justify-center gap-1.5 font-bold text-xs sm:text-sm rounded-lg transition ${
                activeTab === 'community' ? 'bg-red-600 text-white shadow' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users size={15} />
              <span className="hidden sm:inline">Fil de la Communauté</span>
              <span className="sm:hidden">Communauté</span>
            </button>
          </div>

          <button
            type="button"
            onClick={scrollToTop}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-xl px-3 py-2.5 shadow-sm transition shrink-0"
          >
            ↑ Vitrine
          </button>
        </div>

        <Posts activeTab={activeTab} isAuthenticated={isAuthenticated} onRequestLogin={onLogin} />
      </div>
    </div>
  );
}

export default function Dashboard({ isAuthenticated, onLoginSuccess, onLogout }) {
  const navigate = useNavigate();
  const location = useLocation();
  const currentPage = location.pathname === '/' ? 'home' : location.pathname.slice(1);
  const goTo = (page) => navigate(page === 'home' ? '/' : `/${page}`);

  const [activeTab, setActiveTab] = useState('official');
  const [currentUser, setCurrentUser] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [uploadingPic, setUploadingPic] = useState(false);
  const [banner, setBanner] = useState(null);

  // Modification du nom du compte
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);

  // Modification de l'e-mail du compte
  const [editingEmail, setEditingEmail] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  // Changement de mot de passe
  const [showPwdForm, setShowPwdForm] = useState(false);
  const [pwdForm, setPwdForm] = useState({ current: '', next: '', confirm: '' });
  const [savingPwd, setSavingPwd] = useState(false);

  const isStaff = Boolean(currentUser && ['ADMIN', 'COMMUNITY_MANAGER'].includes(currentUser.role));
  const isMemberRole = currentUser?.role === 'MEMBER';

  const authHeaders = useCallback(() => {
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  const handleForcedLogout = useCallback(
    (message) => {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      setCurrentUser(null);
      if (message) {
        setBanner({ type: 'error', text: message });
      }
      onLogout();
    },
    [onLogout]
  );

  const fetchCurrentUser = useCallback(() => {
    if (!isAuthenticated) {
      setCurrentUser(null);
      return;
    }

    fetch(`${API_BASE_URL}/auth/me`, { headers: authHeaders() })
      .then(async (res) => {
        if (res.status === 401) {
          handleForcedLogout('Session expirée. Reconnecte-toi pour continuer.');
          return null;
        }
        const data = await res.json().catch(() => null);
        if (res.status === 403) {
          const detailText = typeof data?.detail === 'string' ? data.detail.toLowerCase() : '';
          if (data?.is_suspended === true || detailText.includes('suspend')) {
            handleForcedLogout('Ton compte a été suspendu par un administrateur.');
            return null;
          }
          return null;
        }
        return res.ok ? data : null;
      })
      .then((data) => {
        if (data) {
          setCurrentUser(data);
          localStorage.setItem('user', JSON.stringify(data));
        }
      })
      .catch(() => {
        // Garde l'état actuel en cas d'erreur réseau ponctuelle
      });
  }, [isAuthenticated, authHeaders, handleForcedLogout]);

  useEffect(() => {
    fetchCurrentUser();
  }, [fetchCurrentUser]);

  useEffect(() => {
    const onLevelUpdated = (event) => {
      if (event?.detail?.english_level || event?.detail?.section || event?.detail?.active_section) {
        setCurrentUser((prev) => (prev ? { ...prev, ...event.detail } : prev));
      }
      fetchCurrentUser();
    };
    window.addEventListener('user-level-updated', onLevelUpdated);
    return () => window.removeEventListener('user-level-updated', onLevelUpdated);
  }, [fetchCurrentUser]);

  const [pendingExercises, setPendingExercises] = useState(0);
  const lastPendingRef = useRef(null);

  const fetchPendingExercises = useCallback(async () => {
    if (!isAuthenticated || !isMemberRole) return;
    try {
      const res = await fetch(`${API_BASE_URL}/exercises/mine`, { headers: authHeaders() });
      if (!res.ok) return;
      const list = await res.json();
      if (!Array.isArray(list)) return;
      const count = list.filter((e) => e.is_open && !e.submitted).length;
      if (
        lastPendingRef.current !== null &&
        count > lastPendingRef.current &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification('Nouvel exercice à rendre', {
            body: `Tu as ${count} exercice(s) à rendre.`,
          });
        } catch {
          // Ignore si les notifications système sont bloquées
        }
      }
      lastPendingRef.current = count;
      setPendingExercises(count);
    } catch {
      // Ignore les erreurs réseau transitoires
    }
  }, [isAuthenticated, isMemberRole, authHeaders]);

  useEffect(() => {
    if (!isAuthenticated || !isMemberRole) {
      setPendingExercises(0);
      lastPendingRef.current = null;
      return;
    }
    fetchPendingExercises();
    const timer = setInterval(fetchPendingExercises, 60000);
    return () => clearInterval(timer);
  }, [isAuthenticated, isMemberRole, fetchPendingExercises]);

  const handleImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setBanner({ type: 'error', text: 'Sélectionne un fichier image valide.' });
      e.target.value = '';
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setBanner({ type: 'error', text: "L'image ne doit pas dépasser 2 Mo." });
      e.target.value = '';
      return;
    }

    setUploadingPic(true);
    setBanner(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploadRes = await fetch(`${API_BASE_URL}/upload/`, {
        method: 'POST',
        headers: authHeaders(),
        body: formData,
      });
      if (!uploadRes.ok) throw new Error("Échec de l'envoi de l'image.");
      const uploadData = await uploadRes.json();

      const saveRes = await fetch(`${API_BASE_URL}/users/me/profile-image`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ profile_image: uploadData.url }),
      });
      if (!saveRes.ok) throw new Error("Échec de l'enregistrement de la photo.");
      const saved = await saveRes.json();
      setCurrentUser(saved);
      localStorage.setItem('user', JSON.stringify(saved));
      setBanner({ type: 'success', text: 'Photo de profil mise à jour.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err?.message || 'Impossible de mettre à jour la photo de profil.',
      });
    } finally {
      setUploadingPic(false);
      e.target.value = '';
    }
  };

  const startEditName = () => {
    setNameInput(currentUser?.full_name || '');
    setEditingName(true);
  };

  const handleSaveName = async () => {
    const cleaned = nameInput.replace(/[0-9]/g, '').trim();
    if (!cleaned) {
      setBanner({ type: 'error', text: 'Le nom ne peut pas être vide.' });
      return;
    }
    setSavingName(true);
    setBanner(null);
    try {
      const res = await fetch(`${API_BASE_URL}/users/me`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ full_name: cleaned }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Erreur lors de la modification du nom.');
      setCurrentUser((prev) => {
        const updated = { ...prev, ...data };
        localStorage.setItem('user', JSON.stringify(updated));
        return updated;
      });
      setEditingName(false);
      setBanner({ type: 'success', text: 'Nom mis à jour.' });
    } catch (err) {
      setBanner({ type: 'error', text: err?.message || 'Erreur lors de la modification du nom.' });
    } finally {
      setSavingName(false);
    }
  };

  const startEditEmail = () => {
    setEmailInput(currentUser?.email || '');
    setEditingEmail(true);
  };

  const handleSaveEmail = async () => {
    const cleaned = emailInput.trim().toLowerCase();
    if (!cleaned) {
      setBanner({ type: 'error', text: "L'adresse e-mail ne peut pas être vide." });
      return;
    }
    setSavingEmail(true);
    setBanner(null);
    try {
      const res = await fetch(`${API_BASE_URL}/users/me/email`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ email: cleaned }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || "Erreur lors de la modification de l'e-mail.");
      setCurrentUser((prev) => {
        const updated = { ...prev, email: data.email || cleaned };
        localStorage.setItem('user', JSON.stringify(updated));
        return updated;
      });
      setEditingEmail(false);
      setBanner({ type: 'success', text: 'Adresse e-mail mise à jour.' });
    } catch (err) {
      setBanner({ type: 'error', text: err?.message || "Erreur lors de la modification de l'e-mail." });
    } finally {
      setSavingEmail(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwdForm.next.length < 8) {
      setBanner({ type: 'error', text: 'Le nouveau mot de passe doit faire au moins 8 caractères.' });
      return;
    }
    if (pwdForm.next !== pwdForm.confirm) {
      setBanner({ type: 'error', text: 'La confirmation ne correspond pas au nouveau mot de passe.' });
      return;
    }
    setSavingPwd(true);
    setBanner(null);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ current_password: pwdForm.current, new_password: pwdForm.next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Erreur lors du changement de mot de passe.');
      setBanner({ type: 'success', text: 'Mot de passe mis à jour avec succès.' });
      setPwdForm({ current: '', next: '', confirm: '' });
      setShowPwdForm(false);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err?.message || 'Erreur lors du changement de mot de passe.',
      });
    } finally {
      setSavingPwd(false);
    }
  };

  const [memberCount, setMemberCount] = useState(null);
  const [postCount, setPostCount] = useState(null);

  useEffect(() => {
    fetch(`${API_BASE_URL}/users/`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setMemberCount(data.length);
      })
      .catch(() => setMemberCount(null));

    fetch(`${API_BASE_URL}/posts/`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setPostCount(data.length);
      })
      .catch(() => setPostCount(null));
  }, []);

  const goToLogin = () => {
    goTo('login');
    setMobileMenuOpen(false);
  };
  const handleLoginSuccess = () => {
    setBanner(null);
    onLoginSuccess();
    goTo('home');
    setMobileMenuOpen(false);
  };
  const handleChatClick = () => {
    goTo(isAuthenticated ? 'chat' : 'login');
    setMobileMenuOpen(false);
  };
  const navigateTo = (page) => {
    goTo(page);
    setMobileMenuOpen(false);
  };

  const navLinkClass = (page) =>
    currentPage === page
      ? 'text-white border-b-2 border-red-500 pb-0.5 font-semibold'
      : 'hover:text-white transition';

  const mobileNavLinkClass = (page) =>
    `w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition ${
      currentPage === page ? 'bg-white/15 text-white' : 'text-slate-200 hover:bg-white/10'
    }`;

  const word = getWordOfTheDay();

  return (
    <div className="min-h-screen bg-slate-100 font-sans notranslate flex flex-col" translate="no">
      <header className="bg-blue-900 text-white border-b-4 border-red-600 sticky top-0 z-20 shadow-md">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 py-3 flex justify-between items-center gap-2">
          <div className="flex items-center space-x-6 min-w-0">
            <h1
              className="text-base sm:text-xl font-black tracking-wide flex items-center gap-1.5 sm:gap-2 cursor-pointer shrink-0"
              onClick={() => navigateTo('home')}
            >
              <span>EAGLES INSTITUTE</span>
              <span className="text-[10px] sm:text-xs bg-red-600 text-white font-bold px-1.5 py-0.5 rounded uppercase">
                YEE
              </span>
            </h1>
            <nav className="hidden md:flex space-x-5 text-sm font-medium text-slate-300">
              <button type="button" onClick={() => navigateTo('home')} className={navLinkClass('home')}>
                Accueil
              </button>
              <button type="button" onClick={() => navigateTo('members')} className={navLinkClass('members')}>
                Membres & CV
              </button>
              <button type="button" onClick={() => navigateTo('projects')} className={navLinkClass('projects')}>
                Projets & Offres
              </button>
              <button type="button" onClick={handleChatClick} className={`flex items-center gap-1.5 ${navLinkClass('chat')}`}>
                <MessageCircle size={16} /> Messagerie{' '}
                {!isAuthenticated && <span className="text-[10px] text-slate-400">(connexion requise)</span>}
              </button>
              <button
                type="button"
                onClick={() => navigateTo(isAuthenticated ? 'assessment' : 'login')}
                className={`flex items-center gap-1.5 ${navLinkClass('assessment')}`}
              >
                <GraduationCap size={16} /> Test de niveau
              </button>
              {isMemberRole && (
                <button type="button" onClick={() => navigateTo('exercises')} className={`flex items-center gap-1.5 ${navLinkClass('exercises')}`}>
                  <ClipboardList size={16} /> Exercices
                  {pendingExercises > 0 && (
                    <span className="bg-red-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                      {pendingExercises}
                    </span>
                  )}
                </button>
              )}
              {isStaff && (
                <button type="button" onClick={() => navigateTo('admin')} className={`flex items-center gap-1.5 ${navLinkClass('admin')}`}>
                  <Settings size={16} /> Administration
                </button>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={() => navigateTo('profile')}
                  className={`hidden md:inline-flex items-center gap-2 text-xs px-2.5 py-1.5 rounded-full border transition ${
                    currentPage === 'profile'
                      ? 'bg-white text-slate-900 border-white font-bold'
                      : 'bg-white/10 hover:bg-white/20 text-slate-100 border-white/15'
                  }`}
                  title="Mon profil"
                >
                  <span className="w-5 h-5 rounded-full overflow-hidden bg-blue-800 flex items-center justify-center shrink-0">
                    {hasCustomAvatar(currentUser?.profile_image) ? (
                      <img src={currentUser.profile_image} alt="Profil" className="w-full h-full object-cover" />
                    ) : (
                      <User size={12} />
                    )}
                  </span>
                  <span className="max-w-[110px] truncate">{currentUser?.full_name?.split(' ')[0] || 'Profil'}</span>
                  {currentUser?.active_section && (
                    <span className="hidden lg:inline-flex items-center gap-0.5 text-[10px] opacity-80">
                      · {SECTIONS[currentUser.active_section] || currentUser.active_section}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="hidden md:inline-flex bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-3 py-1.5 rounded transition shadow-sm"
                >
                  Déconnexion
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={goToLogin}
                className="hidden md:inline-flex bg-white hover:bg-slate-100 text-slate-900 text-xs font-bold px-3.5 py-1.5 rounded transition shadow-sm"
              >
                Se connecter
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 -mr-1 rounded-lg text-white/90 hover:text-white hover:bg-white/10 transition"
              aria-label="Menu"
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 bg-blue-900 px-3 py-3 space-y-1">
            <button type="button" onClick={() => navigateTo('home')} className={`flex items-center gap-2 ${mobileNavLinkClass('home')}`}>
              <Home size={16} /> Accueil
            </button>
            <button type="button" onClick={() => navigateTo('members')} className={`flex items-center gap-2 ${mobileNavLinkClass('members')}`}>
              <Users size={16} /> Membres & CV
            </button>
            <button type="button" onClick={() => navigateTo('projects')} className={`flex items-center gap-2 ${mobileNavLinkClass('projects')}`}>
              <Rocket size={16} /> Projets & Offres
            </button>
            <button type="button" onClick={handleChatClick} className={`flex items-center gap-2 ${mobileNavLinkClass('chat')}`}>
              <MessageCircle size={16} /> Messagerie{' '}
              {!isAuthenticated && <span className="text-[10px] text-slate-400">(connexion requise)</span>}
            </button>
            <button
              type="button"
              onClick={() => navigateTo(isAuthenticated ? 'assessment' : 'login')}
              className={`flex items-center gap-2 ${mobileNavLinkClass('assessment')}`}
            >
              <GraduationCap size={16} /> Test de niveau
            </button>
            {isMemberRole && (
              <button type="button" onClick={() => navigateTo('exercises')} className={`flex items-center gap-2 ${mobileNavLinkClass('exercises')}`}>
                <ClipboardList size={16} /> Exercices
                {pendingExercises > 0 && (
                  <span className="bg-red-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                    {pendingExercises}
                  </span>
                )}
              </button>
            )}
            {isStaff && (
              <button type="button" onClick={() => navigateTo('admin')} className={`flex items-center gap-2 ${mobileNavLinkClass('admin')}`}>
                <Settings size={16} /> Administration
              </button>
            )}

            <div className="pt-2 mt-2 border-t border-white/10 space-y-1.5">
              {isAuthenticated ? (
                <>
                  <button type="button" onClick={() => navigateTo('profile')} className={`flex items-center gap-2 ${mobileNavLinkClass('profile')}`}>
                    <User size={16} /> Mon profil ({currentUser?.full_name || 'Compte'})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onLogout();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full bg-red-600 hover:bg-red-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition"
                  >
                    Déconnexion
                  </button>
                </>
              ) : (
                <button type="button" onClick={goToLogin} className="w-full bg-white hover:bg-slate-100 text-slate-900 text-sm font-bold px-4 py-2 rounded-lg transition">
                  Se connecter
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-4 py-5 sm:py-7 flex-1 w-full space-y-4">
        {banner && (
          <div
            role="status"
            className={`rounded-lg border px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 ${
              banner.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <span className="flex items-center gap-2">
              {banner.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
              {banner.text}
            </span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs opacity-70 hover:opacity-100"
              aria-label="Fermer le message"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {currentPage === 'login' && <Login onLoginSuccess={handleLoginSuccess} />}
        {currentPage === 'members' && <Members />}
        {currentPage === 'projects' && <Projects isAuthenticated={isAuthenticated} onRequestLogin={goToLogin} />}

        {currentPage === 'profile' &&
          (isAuthenticated ? (
            <div className="max-w-xl mx-auto bg-white rounded-xl shadow-sm border border-slate-200 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-6 pb-3 border-b border-slate-100">
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <User size={18} className="text-red-600" /> Mon profil
                </h2>
                <button
                  type="button"
                  onClick={() => navigateTo('home')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 px-3 py-1.5 rounded-lg transition"
                >
                  <ArrowLeft size={14} /> Retour aux publications
                </button>
              </div>

              <div className="flex flex-col items-center text-center">
                <div className="relative w-24 h-24 mb-3 group">
                  <div className="w-24 h-24 bg-slate-200 rounded-full overflow-hidden flex items-center justify-center text-3xl font-bold text-slate-700 border-2 border-slate-300">
                    {hasCustomAvatar(currentUser?.profile_image) ? (
                      <img src={currentUser.profile_image} alt="Profil" className="w-full h-full object-cover" />
                    ) : (
                      <span>👑</span>
                    )}
                  </div>
                  <label
                    htmlFor="profile-pic-input"
                    className="absolute inset-0 bg-black/45 rounded-full flex items-center justify-center text-white text-xs opacity-0 group-hover:opacity-100 transition cursor-pointer"
                  >
                    {uploadingPic ? <Loader2 size={18} className="animate-spin" /> : 'Modifier'}
                  </label>
                  <input
                    id="profile-pic-input"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageChange}
                    disabled={uploadingPic}
                  />
                </div>

                {editingName ? (
                  <div className="flex items-center gap-1.5 justify-center mt-1">
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value.replace(/[0-9]/g, ''))}
                      className="text-sm font-bold text-center border border-slate-300 rounded px-2.5 py-1 w-44 focus:outline-none focus:ring-2 focus:ring-red-500"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleSaveName}
                      disabled={savingName}
                      className="text-emerald-600 hover:text-emerald-700 disabled:opacity-50"
                      aria-label="Enregistrer le nom"
                    >
                      {savingName ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingName(false)}
                      className="text-slate-400 hover:text-slate-600"
                      aria-label="Annuler"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <h3 className="text-base font-bold text-slate-900 flex items-center justify-center gap-1.5">
                    {currentUser?.full_name || 'Chargement...'}
                    {currentUser && (
                      <button
                        type="button"
                        onClick={startEditName}
                        className="text-slate-400 hover:text-red-600 transition"
                        aria-label="Modifier mon nom"
                      >
                        <Pencil size={14} />
                      </button>
                    )}
                  </h3>
                )}

                <p className="text-xs text-red-600 font-semibold uppercase mt-1">
                  {currentUser?.role === 'ADMIN'
                    ? 'Super Admin'
                    : currentUser?.role === 'COMMUNITY_MANAGER'
                      ? 'Community Manager'
                      : currentUser?.role === 'COACH'
                        ? 'Coach'
                        : 'Membre'}
                  {currentUser?.english_level && ` · ${currentUser.english_level}`}
                  {currentUser?.active_section && ` · ${SECTIONS[currentUser.active_section] || currentUser.active_section}`}
                </p>

                {currentUser?.email && (
                  <div className="mt-2">
                    {editingEmail ? (
                      <div className="flex items-center gap-1.5 justify-center">
                        <input
                          type="email"
                          value={emailInput}
                          onChange={(e) => setEmailInput(e.target.value)}
                          className="text-xs border border-slate-300 rounded px-2.5 py-1 w-56 focus:outline-none focus:ring-2 focus:ring-red-500"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={handleSaveEmail}
                          disabled={savingEmail}
                          className="text-emerald-600 hover:text-emerald-700 disabled:opacity-50"
                          aria-label="Enregistrer l'e-mail"
                        >
                          {savingEmail ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingEmail(false)}
                          className="text-slate-400 hover:text-slate-600"
                          aria-label="Annuler la modification de l'e-mail"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 flex items-center justify-center gap-1.5">
                        <Mail size={13} className="text-slate-400" />
                        <span>{currentUser.email}</span>
                        <button
                          type="button"
                          onClick={startEditEmail}
                          className="text-slate-400 hover:text-red-600 transition"
                          aria-label="Modifier mon adresse e-mail"
                        >
                          <Pencil size={13} />
                        </button>
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-6 pt-5 border-t border-slate-100 space-y-2 text-sm">
                <button
                  type="button"
                  onClick={() => navigateTo('members')}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-700 font-medium transition flex items-center gap-2"
                >
                  <Users size={16} /> Annuaire des membres
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('projects')}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-700 font-medium transition flex items-center gap-2"
                >
                  <Rocket size={16} /> Projets & Offres
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('chat')}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-700 font-medium transition flex items-center gap-2"
                >
                  <MessageCircle size={16} /> Messagerie
                </button>
                {isStaff && (
                  <button
                    type="button"
                    onClick={() => navigateTo('admin')}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-red-50 text-red-600 font-medium transition flex items-center gap-2"
                  >
                    <Settings size={16} /> Administration
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowPwdForm(!showPwdForm)}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-700 font-medium transition flex items-center gap-2"
                >
                  <KeyRound size={16} /> Changer mon mot de passe
                </button>
                {showPwdForm && (
                  <form onSubmit={handleChangePassword} className="space-y-2 pt-2 px-1">
                    <input
                      type="password"
                      placeholder="Mot de passe actuel"
                      required
                      value={pwdForm.current}
                      onChange={(e) => setPwdForm({ ...pwdForm, current: e.target.value })}
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-red-500"
                    />
                    <input
                      type="password"
                      placeholder="Nouveau mot de passe (8 caractères min.)"
                      required
                      value={pwdForm.next}
                      onChange={(e) => setPwdForm({ ...pwdForm, next: e.target.value })}
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-red-500"
                    />
                    <input
                      type="password"
                      placeholder="Confirmer le nouveau mot de passe"
                      required
                      value={pwdForm.confirm}
                      onChange={(e) => setPwdForm({ ...pwdForm, confirm: e.target.value })}
                      className="w-full text-xs border border-slate-300 rounded px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-red-500"
                    />
                    <button
                      type="submit"
                      disabled={savingPwd}
                      className="w-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold py-2 rounded transition disabled:opacity-50"
                    >
                      {savingPwd ? 'Enregistrement...' : 'Enregistrer'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          ) : (
            <AuthRequiredCard description="Connecte-toi pour accéder à ton profil." onLogin={goToLogin} />
          ))}

        {currentPage === 'admin' &&
          (isStaff ? (
            <AdminPanel />
          ) : (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-10 text-center max-w-md mx-auto">
              <Lock className="mx-auto mb-3 text-slate-400" size={40} />
              <h2 className="font-bold text-lg text-slate-900 mb-2">Accès réservé</h2>
              <p className="text-sm text-slate-500">Cette section est réservée aux Admins et Community Managers.</p>
            </div>
          ))}

        {currentPage === 'chat' &&
          (isAuthenticated ? (
            <Chat />
          ) : (
            <AuthRequiredCard description="La messagerie est réservée aux membres connectés." onLogin={goToLogin} />
          ))}

        {currentPage === 'assessment' &&
          (isAuthenticated ? (
            <Assessment />
          ) : (
            <AuthRequiredCard description="Le test de niveau est réservé aux membres connectés." onLogin={goToLogin} />
          ))}

        {currentPage === 'exercises' &&
          (isAuthenticated ? (
            <Exercises onChanged={fetchPendingExercises} />
          ) : (
            <AuthRequiredCard description="Les exercices sont réservés aux membres connectés." onLogin={goToLogin} />
          ))}

        {currentPage === 'home' && (
          <HomeFeedView
            isAuthenticated={isAuthenticated}
            pendingExercises={pendingExercises}
            memberCount={memberCount}
            postCount={postCount}
            programmes={PROGRAMMES}
            word={word}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            isMemberRole={isMemberRole}
            onNavigate={navigateTo}
            onLogin={goToLogin}
            onChatClick={handleChatClick}
          />
        )}
      </main>

      <footer className="bg-blue-900 text-blue-200 text-xs mt-12 py-6 px-4 border-t-4 border-red-600">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between gap-3">
          <div>
            <p className="text-white font-bold mb-1">Eagles Institute Training Center</p>
            <p>Quartier Arafat, La terre rouge, derrière le décanat de l&apos;ENATSE/UP, Parakou</p>
            <p>RCCM : RB/PKO/25 A 25829 · IFU : 0202214437704</p>
          </div>
          <div className="text-left md:text-right space-y-0.5">
            <p className="flex items-center gap-1.5 md:justify-end">
              <Phone size={13} /> +229 01 95 83 25 32 / 01 66 83 15 91
            </p>
            <p className="flex items-center gap-1.5 md:justify-end">
              <Mail size={13} /> eaglesinstitute9@gmail.com
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}