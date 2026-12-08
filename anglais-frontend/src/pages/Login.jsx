import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { API_BASE_URL } from '../config';

const SAVED_EMAIL_KEY = 'yee_login_email';
const SAVED_SECTION_KEY = 'yee_login_section';

const sanitizeFullName = (raw) =>
  raw
    .replace(/[0-9]/g, '')
    .replace(/[^\p{L}\s'-]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trimStart();

const isValidFullName = (name) => {
  const cleaned = name.trim();
  if (cleaned.length < 2) return false;
  if (/[0-9]/.test(cleaned)) return false;
  if (!/[\p{L}]/u.test(cleaned)) return false;
  return /^[\p{L}\s'-]+$/u.test(cleaned);
};

export default function Login({ onLoginSuccess }) {
  const [mode, setMode] = useState('login'); // 'login', 'forgot', 'request'

  const [email, setEmail] = useState(() => localStorage.getItem(SAVED_EMAIL_KEY) || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  // Mot de passe oublié
  const [forgotEmail, setForgotEmail] = useState(() => localStorage.getItem(SAVED_EMAIL_KEY) || '');
  const [confirmGenerate, setConfirmGenerate] = useState(false);
  const [forgotSuccess, setForgotSuccess] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);

  // Demande de compte
  const [reqFullName, setReqFullName] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqSection, setReqSection] = useState('debate');
  const [reqPassword, setReqPassword] = useState('');
  const [showReqPassword, setShowReqPassword] = useState(false);
  const [loginSection, setLoginSection] = useState(
    () => localStorage.getItem(SAVED_SECTION_KEY) || 'debate'
  );
  const [reqMessage, setReqMessage] = useState('');
  const [reqSuccess, setReqSuccess] = useState('');
  const [reqSubmitting, setReqSubmitting] = useState(false);

  const switchMode = (nextMode) => {
    setError('');
    setReqSuccess('');
    setForgotSuccess('');
    setConfirmGenerate(false);
    if (nextMode === 'forgot') {
      setForgotEmail((prev) => prev || email);
    }
    setMode(nextMode);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError('Veuillez renseigner votre adresse e-mail et votre mot de passe.');
      return;
    }

    localStorage.setItem(SAVED_EMAIL_KEY, cleanEmail);
    localStorage.setItem(SAVED_SECTION_KEY, loginSection);

    const formData = new URLSearchParams();
    formData.append('username', cleanEmail);
    formData.append('password', password);
    formData.append('section', loginSection);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData,
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Identifiants incorrects');

      localStorage.setItem('token', data.access_token);
      if (onLoginSuccess) onLoginSuccess();
      else window.location.reload();
    } catch (err) {
      setError(err.message || 'Identifiants incorrects ou serveur indisponible.');
    }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setError('');
    setForgotSuccess('');

    const cleanForgotEmail = forgotEmail.trim();
    if (!cleanForgotEmail) {
      setError('Veuillez renseigner votre adresse e-mail.');
      return;
    }
    if (!confirmGenerate) {
      setError('Veuillez confirmer que vous souhaitez générer et recevoir un nouveau mot de passe.');
      return;
    }

    setForgotSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanForgotEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Impossible de traiter la demande.');

      setForgotSuccess(data.message);
      setConfirmGenerate(false);
    } catch (err) {
      setError(err.message || 'Erreur serveur.');
    } finally {
      setForgotSubmitting(false);
    }
  };

  const handleRequestAccount = async (e) => {
    e.preventDefault();
    setError('');
    setReqSuccess('');

    const cleanName = reqFullName.trim().replace(/\s{2,}/g, ' ');
    const cleanReqEmail = reqEmail.trim();
    const cleanMessage = reqMessage.trim();

    if (!isValidFullName(cleanName)) {
      setError('Entre un nom complet valide (lettres uniquement, sans chiffres, au moins 2 caractères).');
      return;
    }

    if (!cleanReqEmail) {
      setError('Entre une adresse e-mail valide.');
      return;
    }

    if (reqPassword.length < 6) {
      setError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }

    setReqSubmitting(true);

    try {
      const res = await fetch(`${API_BASE_URL}/account-requests/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: cleanName,
          email: cleanReqEmail,
          section: reqSection,
          password: reqPassword,
          message: cleanMessage || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Erreur lors de l'envoi de la demande.");

      setReqSuccess(
        "Ta demande a bien été envoyée ! Un admin va l'examiner et tu pourras te connecter une fois approuvée."
      );
      setReqFullName('');
      setReqEmail('');
      setReqPassword('');
      setReqMessage('');
      setReqSection('debate');
    } catch (err) {
      setError(err.message);
    } finally {
      setReqSubmitting(false);
    }
  };

  return (
    <div className="flex justify-center items-center min-h-[80vh] px-4">
      <div className="bg-white p-5 sm:p-8 rounded-lg shadow-sm border border-slate-200 w-full max-w-md">
        <h2 className="text-lg sm:text-xl font-bold mb-6 text-center text-slate-900">
          {mode === 'request'
            ? 'Demander un accès au club'
            : mode === 'forgot'
            ? 'Mot de passe oublié'
            : "Club d'Anglais - Connexion"}
        </h2>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded">{error}</div>
        )}
        {reqSuccess && (
          <div className="mb-4 p-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded">
            {reqSuccess}
          </div>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgotPassword} className="space-y-4">
            {forgotSuccess ? (
              <div className="p-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded">
                {forgotSuccess}
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Adresse e-mail du compte
                  </label>
                  <input
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    onBlur={() => setForgotEmail((prev) => prev.trim())}
                    placeholder="exemple@email.com"
                    className="w-full p-2.5 border border-slate-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>
                <label className="flex items-start gap-2 text-xs sm:text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmGenerate}
                    onChange={(e) => setConfirmGenerate(e.target.checked)}
                    className="mt-1 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    required
                  />
                  <span>
                    Je confirme vouloir <strong>générer un nouveau mot de passe</strong> et le recevoir
                    par e-mail (mon ancien mot de passe sera remplacé).
                  </span>
                </label>
                <button
                  type="submit"
                  disabled={forgotSubmitting}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold p-2.5 rounded text-sm transition disabled:opacity-50"
                >
                  {forgotSubmitting ? 'Envoi en cours...' : 'Générer et envoyer par e-mail'}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full text-center text-sm text-slate-600 hover:underline"
            >
              Retour à la connexion
            </button>
          </form>
        )}

        {mode === 'request' && !reqSuccess && (
          <form onSubmit={handleRequestAccount} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nom complet</label>
              <input
                type="text"
                value={reqFullName}
                onChange={(e) => setReqFullName(sanitizeFullName(e.target.value))}
                onBlur={() => setReqFullName((prev) => prev.trim().replace(/\s{2,}/g, ' '))}
                title="Le nom ne doit contenir que des lettres, espaces, apostrophes ou tirets"
                placeholder="Ex : Jean Dupont"
                className="w-full p-2.5 border border-slate-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Adresse E-mail</label>
              <input
                type="email"
                value={reqEmail}
                onChange={(e) => setReqEmail(e.target.value)}
                onBlur={() => setReqEmail((prev) => prev.trim())}
                placeholder="exemple@email.com"
                className="w-full p-2.5 border border-slate-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Section souhaitée</label>
              <select
                value={reqSection}
                onChange={(e) => setReqSection(e.target.value)}
                className="w-full p-2.5 border border-slate-200 rounded text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
                required
              >
                <option value="debate">Débat</option>
                <option value="interpretation">Interprétation</option>
                <option value="news">Actualités</option>
                <option value="drama">Théâtre</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Choisis un mot de passe</label>
              <div className="relative">
                <input
                  type={showReqPassword ? 'text' : 'password'}
                  value={reqPassword}
                  onChange={(e) => setReqPassword(e.target.value)}
                  className="w-full p-2.5 pr-10 border border-slate-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                  required
                  minLength={6}
                />
                <button
                  type="button"
                  onClick={() => setShowReqPassword(!showReqPassword)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
                  aria-label={showReqPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  tabIndex={-1}
                >
                  {showReqPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                6 caractères minimum. Utilisable seulement si ta demande est approuvée.
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Pourquoi veux-tu rejoindre le club ? (optionnel)
              </label>
              <textarea
                value={reqMessage}
                onChange={(e) => setReqMessage(e.target.value)}
                className="w-full p-2.5 border border-slate-200 rounded text-sm h-20 resize-none focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
            <button
              type="submit"
              disabled={reqSubmitting}
              className="w-full bg-red-600 hover:bg-red-700 text-white font-bold p-2.5 rounded text-sm transition disabled:opacity-50"
            >
              {reqSubmitting ? 'Envoi...' : 'Envoyer ma demande'}
            </button>
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full text-center text-sm text-slate-600 hover:underline"
            >
              Retour à la connexion
            </button>
          </form>
        )}

        {mode === 'request' && reqSuccess && (
          <button
            type="button"
            onClick={() => {
              setReqSuccess('');
              switchMode('login');
            }}
            className="w-full bg-blue-900 hover:bg-blue-800 text-white font-bold p-2.5 rounded text-sm transition"
          >
            Retour à la connexion
          </button>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Adresse E-mail</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => setEmail((prev) => prev.trim())}
                className="w-full p-2.5 border border-slate-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Section souhaitée</label>
              <select
                value={loginSection}
                onChange={(e) => setLoginSection(e.target.value)}
                className="w-full p-2.5 border border-slate-200 rounded text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
                required
              >
                <option value="debate">Débat</option>
                <option value="interpretation">Interprétation</option>
                <option value="news">Actualités</option>
                <option value="drama">Théâtre</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Mot de passe</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full p-2.5 pr-10 border border-slate-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold p-2.5 rounded text-sm transition"
            >
              Se connecter
            </button>
            <div className="flex justify-between text-xs mt-1">
              <button type="button" onClick={() => switchMode('request')} className="text-slate-600 hover:underline">
                Pas encore de compte ?
              </button>
              <button type="button" onClick={() => switchMode('forgot')} className="text-red-600 hover:underline">
                Mot de passe oublié ?
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}