import { useState, useEffect, useCallback, useRef } from 'react';
import { Pencil, Trash2, Languages, Heart, Lock, X, ImagePlus, Plus } from 'lucide-react';
import { API_BASE_URL } from '../config';

const detectLanguage = (t) =>
  /[àâäéèêëîïôöùûüç]|(?:\b(le|la|les|des|une|un|est|vous|je|nous|avec|bonjour|merci)\b)/i.test(t)
    ? 'fr'
    : 'en';

const getInitials = (n) => {
  if (!n) return '?';
  const p = n.trim().split(/\s+/);
  return p.length >= 2 ? (p[0][0] + p[1][0]).toUpperCase() : p[0].slice(0, 2).toUpperCase();
};

const parseServerDate = (iso) => {
  if (!iso) return new Date(NaN);
  let s = String(iso).replace(/(\.\d{3})\d+/, '$1');
  if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) s += 'Z';
  return new Date(s);
};

const timeAgo = (iso) => {
  const t = parseServerDate(iso).getTime();
  if (Number.isNaN(t)) return '';
  const m = Math.max(0, Math.floor((Date.now() - t) / 60000));
  if (m < 1) return "À l'instant";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h`;
  return `${Math.floor(h / 24)} j`;
};

const isImageUrl = (url = '') => /\.(jpeg|jpg|gif|png|webp)(\?.*)?$/i.test(url);
const isAudioUrl = (url = '') => /\.(mp3|wav|ogg|m4a)(\?.*)?$/i.test(url);
const isVideoUrl = (url = '') => /\.(mp4|webm)(\?.*)?$/i.test(url);

const optimizeMediaUrl = (url, width = 800) => {
  if (!url || typeof url !== 'string') return url;
  if (
    url.includes('res.cloudinary.com') &&
    url.includes('/upload/') &&
    !/\/upload\/[^/]*f_auto/.test(url)
  ) {
    return url.replace('/upload/', `/upload/f_auto,q_auto,w_${width}/`);
  }
  return url;
};

// Récupère tous les médias d'une publication sans casser les anciens posts qui n'ont que image_url
const extractPostMedia = (post) => {
  const rawList = Array.isArray(post.media_urls)
    ? post.media_urls
    : Array.isArray(post.images)
      ? post.images
      : [];
  const normalized = rawList
    .map((item) => (typeof item === 'string' ? item : item?.url || item?.image_url || ''))
    .filter(Boolean);

  if (normalized.length > 0) return normalized;
  return post.image_url ? [post.image_url] : [];
};

function CommentItem({ c, onLike }) {
  const [liked, setLiked] = useState(false);
  const [count, setCount] = useState(c.likes_count || 0);
  const like = () => {
    if (liked) return;
    setLiked(true);
    setCount((x) => x + 1);
    onLike(c.id);
  };
  return (
    <div className="flex gap-2 mb-1.5">
      <div className="w-7 h-7 shrink-0 rounded-full bg-gradient-to-br from-red-500 to-rose-700 text-white flex items-center justify-center text-[10px] font-bold">
        {getInitials(c.author?.full_name)}
      </div>
      <div className="flex-1 min-w-0">
        <div className="bg-slate-100 rounded-2xl px-3 py-1.5 inline-block max-w-full">
          <p className="text-xs font-semibold text-slate-800">{c.author?.full_name || 'Membre'}</p>
          <p className="text-xs text-slate-700 break-words">{c.text}</p>
        </div>
        <div className="flex items-center gap-3 mt-0.5 ml-2 text-[10px] text-slate-400 font-semibold">
          <button type="button" onClick={like} className={liked ? 'text-red-600' : 'hover:underline'}>
            J&apos;aime
          </button>
          <span>{timeAgo(c.created_at)}</span>
          {count > 0 && (
            <span className="flex items-center gap-0.5">
              <Heart size={10} className="fill-current" /> {count}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function FacebookMediaGrid({ urls, onOpenLightbox }) {
  if (!urls || urls.length === 0) return null;

  const images = urls.filter(isImageUrl);
  const others = urls.filter((u) => !isImageUrl(u));

  const renderImageTile = (url, index, extraClass = '', overlayExtraCount = 0) => (
    <div
      key={`${url}-${index}`}
      onClick={() => onOpenLightbox?.(images, Math.max(0, images.indexOf(url)))}
      className={`relative overflow-hidden bg-slate-100 border border-slate-200 cursor-pointer group ${extraClass}`}
    >
      <img
        src={optimizeMediaUrl(url, 800)}
        alt={`Média ${index + 1}`}
        loading="lazy"
        decoding="async"
        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
      />
      {overlayExtraCount > 0 && (
        <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center text-white text-xl font-black">
          +{overlayExtraCount}
        </div>
      )}
    </div>
  );

  return (
    <div className="mb-3 space-y-2">
      {images.length === 1 && (
        <div className="rounded-lg overflow-hidden border border-slate-200 max-h-80">
          {renderImageTile(images[0], 0, 'max-h-80 w-full')}
        </div>
      )}

      {images.length === 2 && (
        <div className="grid grid-cols-2 gap-1.5 rounded-lg overflow-hidden h-64">
          {images.map((url, idx) => renderImageTile(url, idx, 'h-full w-full'))}
        </div>
      )}

      {images.length === 3 && (
        <div className="grid grid-cols-2 gap-1.5 rounded-lg overflow-hidden h-72">
          {renderImageTile(images[0], 0, 'row-span-2 h-full w-full')}
          {renderImageTile(images[1], 1, 'h-full w-full')}
          {renderImageTile(images[2], 2, 'h-full w-full')}
        </div>
      )}

      {images.length >= 4 && (
        <div className="grid grid-cols-2 gap-1.5 rounded-lg overflow-hidden h-72">
          {images.slice(0, 4).map((url, idx) =>
            renderImageTile(
              url,
              idx,
              'h-full w-full',
              idx === 3 && images.length > 4 ? images.length - 4 : 0
            )
          )}
        </div>
      )}

      {others.map((url, idx) => (
        <div key={`other-${url}-${idx}`}>
          {isAudioUrl(url) && (
            <audio controls preload="none" className="w-full mt-1">
              <source src={url} />
            </audio>
          )}
          {isVideoUrl(url) && (
            <video controls preload="metadata" className="rounded-lg max-h-72 w-full mt-1 border border-slate-200">
              <source src={url} />
            </video>
          )}
        </div>
      ))}
    </div>
  );
}

export default function Posts({ activeTab, isAuthenticated, onRequestLogin }) {
  const [posts, setPosts] = useState([]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [postType, setPostType] = useState(activeTab === 'official' ? 'official' : 'community');
  const [mediaItems, setMediaItems] = useState([]);
  const [lightbox, setLightbox] = useState(null);
  const [error, setError] = useState('');
  const [postsError, setPostsError] = useState('');
  const [loading, setLoading] = useState(true);
  const [creatingPost, setCreatingPost] = useState(false);
  const [translations, setTranslations] = useState({});
  const [translatingPostId, setTranslatingPostId] = useState(null);
  const [myLikedIds, setMyLikedIds] = useState(new Set());
  const [likingId, setLikingId] = useState(null);
  const [commentInputs, setCommentInputs] = useState({});
  const [submittingCommentId, setSubmittingCommentId] = useState(null);
  const [expandedComments, setExpandedComments] = useState(new Set());
  const [currentUser, setCurrentUser] = useState(null);
  const [editingPostId, setEditingPostId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingPostId, setDeletingPostId] = useState(null);

  const lastAuthStateRef = useRef(isAuthenticated);

  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('token')}`,
  });

  const targetTab = activeTab === 'official' ? 'official' : 'community';

  useEffect(() => {
    setPostType(targetTab);
  }, [targetTab]);

  useEffect(() => {
    return () => {
      mediaItems.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, [mediaItems]);

  const handleFilesSelected = (e) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;

    const mapped = selected.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
      isImage: file.type.startsWith('image/'),
    }));

    setMediaItems((prev) => [...prev, ...mapped]);
    e.target.value = '';
  };

  const removeSelectedMedia = (indexToRemove) => {
    setMediaItems((prev) => {
      const target = prev[indexToRemove];
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, idx) => idx !== indexToRemove);
    });
  };

  const clearSelectedMedia = () => {
    setMediaItems((prev) => {
      prev.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
      return [];
    });
  };

  const fetchPosts = useCallback(async () => {
    setPostsError('');
    try {
      const r = await fetch(`${API_BASE_URL}/posts/?post_type=${targetTab}`);
      if (!r.ok) throw new Error(`Erreur serveur (${r.status})`);
      const d = await r.json();
      if (Array.isArray(d)) setPosts(d);
    } catch {
      setPostsError('Impossible de charger les publications. Vérifie le serveur backend.');
    } finally {
      setLoading(false);
    }
  }, [targetTab]);

  const fetchMyLikes = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!isAuthenticated || !token) {
      setMyLikedIds(new Set());
      return;
    }
    try {
      const r = await fetch(`${API_BASE_URL}/posts/my-likes`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (r.ok) setMyLikedIds(new Set(await r.json()));
    } catch {}
  }, [isAuthenticated]);

  const fetchCurrentUser = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!isAuthenticated || !token) {
      setCurrentUser(null);
      return;
    }
    try {
      const r = await fetch(`${API_BASE_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (r.ok) setCurrentUser(await r.json());
    } catch {}
  }, [isAuthenticated]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  useEffect(() => {
    if (lastAuthStateRef.current === isAuthenticated && !isAuthenticated) return;
    lastAuthStateRef.current = isAuthenticated;
    fetchMyLikes();
    fetchCurrentUser();
  }, [isAuthenticated, fetchMyLikes, fetchCurrentUser]);

  useEffect(() => {
    const onLevelUpdated = () => {
      fetchCurrentUser();
    };
    window.addEventListener('user-level-updated', onLevelUpdated);
    return () => window.removeEventListener('user-level-updated', onLevelUpdated);
  }, [fetchCurrentUser]);

  const handleCreatePost = async (e) => {
    e.preventDefault();
    if (creatingPost) return;
    setError('');
    setCreatingPost(true);
    const token = localStorage.getItem('token');

    try {
      const uploadedUrls = [];
      for (const item of mediaItems) {
        const fd = new FormData();
        fd.append('file', item.file);
        const up = await fetch(`${API_BASE_URL}/upload/`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: fd,
        });
        if (!up.ok) throw new Error("Erreur lors de l'upload d'un média.");
        const upData = await up.json();
        if (upData?.url) uploadedUrls.push(upData.url);
      }

      const payload = {
        title: title.trim(),
        content: content.trim(),
        post_type: postType,
        image_url: uploadedUrls[0] || '',
        media_urls: uploadedUrls,
      };

      const r = await fetch(`${API_BASE_URL}/posts/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail || 'Erreur.');

      setTitle('');
      setContent('');
      clearSelectedMedia();
      setIsFormOpen(false);
      fetchPosts();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreatingPost(false);
    }
  };

  const startEditPost = (post) => {
    setEditingPostId(post.id);
    setEditTitle(post.title);
    setEditContent(post.content);
  };

  const cancelEditPost = () => {
    setEditingPostId(null);
    setEditTitle('');
    setEditContent('');
  };

  const handleUpdatePost = async (post) => {
    if (!editTitle.trim() || !editContent.trim()) return;
    setSavingEdit(true);
    try {
      const r = await fetch(`${API_BASE_URL}/posts/${post.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          title: editTitle.trim(),
          content: editContent.trim(),
          image_url: post.image_url || null,
          media_urls: extractPostMedia(post),
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail || 'Erreur lors de la modification.');
      setPosts((p) =>
        p.map((x) => (x.id === post.id ? { ...x, title: d.title, content: d.content } : x))
      );
      setTranslations((prev) => {
        const n = { ...prev };
        delete n[post.id];
        return n;
      });
      cancelEditPost();
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeletePost = async (post) => {
    if (!window.confirm('Supprimer définitivement cette publication ?')) return;
    setDeletingPostId(post.id);
    try {
      const r = await fetch(`${API_BASE_URL}/posts/${post.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail || 'Erreur lors de la suppression.');
      setPosts((p) => p.filter((x) => x.id !== post.id));
    } catch (err) {
      alert(err.message);
    } finally {
      setDeletingPostId(null);
    }
  };

  const handleTranslate = async (postId, text) => {
    const cur = translations[postId];
    if (cur?.isTranslated) {
      setTranslations((prev) => ({ ...prev, [postId]: { ...prev[postId], isTranslated: false } }));
      return;
    }
    if (cur?.translatedText) {
      setTranslations((prev) => ({ ...prev, [postId]: { ...prev[postId], isTranslated: true } }));
      return;
    }
    setTranslatingPostId(postId);
    try {
      const target = detectLanguage(text) === 'fr' ? 'en' : 'fr';
      const r = await fetch(
        `${API_BASE_URL}/translate/?text=${encodeURIComponent(text.slice(0, 490))}&target=${target}`
      );
      if (!r.ok) {
        const e = await r.json().catch(() => ({}));
        throw new Error(e.detail || `Erreur ${r.status}`);
      }
      const d = await r.json();
      if (!d.translatedText) throw new Error('Réponse vide');
      setTranslations((prev) => ({
        ...prev,
        [postId]: { translatedText: d.translatedText, isTranslated: true },
      }));
    } catch (err) {
      alert(`Traduction indisponible (${err.message})`);
    } finally {
      setTranslatingPostId(null);
    }
  };

  const handleLike = async (postId) => {
    if (!isAuthenticated) {
      onRequestLogin?.();
      return;
    }
    setLikingId(postId);
    try {
      const r = await fetch(`${API_BASE_URL}/posts/${postId}/like`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });
      if (!r.ok) throw new Error(`Erreur ${r.status}`);
      const d = await r.json();
      setPosts((p) => p.map((x) => (x.id === postId ? { ...x, likes_count: d.likes_count } : x)));
      setMyLikedIds((prev) => {
        const n = new Set(prev);
        d.liked ? n.add(postId) : n.delete(postId);
        return n;
      });
    } catch {} finally {
      setLikingId(null);
    }
  };

  const handleAddComment = async (postId, e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequestLogin?.();
      return;
    }
    const text = commentInputs[postId];
    if (!text?.trim()) return;
    setSubmittingCommentId(postId);
    try {
      const r = await fetch(`${API_BASE_URL}/posts/${postId}/comments`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ text: text.trim() }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail || 'Erreur.');
      setPosts((p) =>
        p.map((x) => (x.id === postId ? { ...x, comments: [...(x.comments || []), d] } : x))
      );
      setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
      setExpandedComments((prev) => new Set(prev).add(postId));
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmittingCommentId(null);
    }
  };

  const likeComment = (commentId) => {
    fetch(`${API_BASE_URL}/posts/comments/${commentId}/like`, {
      method: 'POST',
      headers: authHeaders(),
    }).catch(() => {});
  };

  const activeLightboxImage = lightbox?.images?.[lightbox.index] || null;

  return (
    <div className="space-y-6 sm:space-y-8">
      {isAuthenticated ? (
        <div className="bg-white p-4 sm:p-5 rounded-xl shadow-sm border border-slate-200">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">Fil de publication</h2>
              <p className="text-xs text-slate-500">
                Partage une annonce, un débat ou un média avec le club.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setError('');
                setIsFormOpen((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2 rounded-lg text-xs sm:text-sm transition shrink-0"
            >
              {isFormOpen ? (
                <>
                  <X size={15} /> Fermer
                </>
              ) : (
                <>
                  <Plus size={15} /> Publier
                </>
              )}
            </button>
          </div>

          {isFormOpen && (
            <div className="mt-4 pt-4 border-t border-slate-100">
              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded">
                  {error}
                </div>
              )}
              <form onSubmit={handleCreatePost} className="space-y-3 sm:space-y-4">
                <input
                  type="text"
                  placeholder="Titre..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full p-2.5 border border-slate-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                  required
                />
                <textarea
                  placeholder="Message..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full p-2.5 border border-slate-200 rounded text-sm h-24 focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
                  required
                />

                <div>
                  <label className="flex items-center justify-between text-sm font-medium text-slate-700 mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <ImagePlus size={16} className="text-red-600" />
                      Photos / Médias
                    </span>
                    {mediaItems.length > 0 && (
                      <span className="text-xs text-slate-500">{mediaItems.length} sélectionné(s)</span>
                    )}
                  </label>
                  <input
                    type="file"
                    accept="image/*,audio/*,video/*"
                    multiple
                    onChange={handleFilesSelected}
                    className="w-full text-xs sm:text-sm text-slate-500 file:mr-3 sm:file:mr-4 file:py-2 file:px-3 sm:file:px-4 file:rounded file:border-0 file:text-xs sm:file:text-sm file:font-semibold file:bg-red-50 file:text-red-700 hover:file:bg-red-100"
                  />

                  {mediaItems.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3">
                      {mediaItems.map((item, idx) => (
                        <div
                          key={item.previewUrl}
                          className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-50 aspect-square flex items-center justify-center"
                        >
                          {item.isImage ? (
                            <img
                              src={item.previewUrl}
                              alt={`Aperçu ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-xs text-slate-600 px-2 text-center break-all">
                              {item.file.name}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => removeSelectedMedia(idx)}
                            title="Retirer ce média"
                            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white flex items-center justify-center"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 sm:items-center">
                  <select
                    value={postType}
                    onChange={(e) => setPostType(e.target.value)}
                    className="w-full sm:w-auto p-2 border border-slate-200 rounded text-sm bg-white"
                  >
                    <option value="community">Fil de la Communauté</option>
                    <option value="official">Annonce Officielle</option>
                  </select>
                  <button
                    type="submit"
                    disabled={creatingPost}
                    className="w-full sm:w-auto bg-red-600 hover:bg-red-700 text-white font-bold px-5 py-2 rounded text-sm disabled:opacity-50"
                  >
                    {creatingPost ? 'Publication...' : 'Valider la publication'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white p-6 rounded-lg shadow-sm border border-slate-200 text-center">
          <p className="text-sm text-slate-600 mb-3 flex items-center justify-center gap-1.5">
            <Lock size={14} /> Connecte-toi pour publier.
          </p>
          <button
            type="button"
            onClick={onRequestLogin}
            className="bg-red-600 hover:bg-red-700 text-white font-bold px-5 py-2 rounded text-sm"
          >
            Se connecter
          </button>
        </div>
      )}

      <div className="space-y-4">
        {loading ? (
          <p className="text-center text-slate-500 py-6">Chargement...</p>
        ) : postsError ? (
          <p className="text-center text-red-700 py-6 bg-red-50 border border-red-200 rounded-lg px-4">
            ⚠️ {postsError}
          </p>
        ) : posts.length === 0 ? (
          <p className="text-center text-slate-500 py-6 bg-white p-6 rounded-lg border border-slate-200">
            Aucune publication.
          </p>
        ) : (
          posts.map((post) => {
            const trans = translations[post.id];
            const displayed = trans?.isTranslated ? trans.translatedText : post.content;
            const isLiked = myLikedIds.has(post.id);
            const isTranslating = translatingPostId === post.id;
            const label =
              detectLanguage(post.content) === 'fr'
                ? 'Traduire en anglais'
                : 'Traduire en français';
            const comments = post.comments || [];
            const expanded = expandedComments.has(post.id);
            const visibleComments = expanded ? comments : comments.slice(-2);
            const isEditing = editingPostId === post.id;
            const isOwner = currentUser && post.author_id === currentUser.id;
            const canDelete =
              currentUser && (isOwner || ['ADMIN', 'COMMUNITY_MANAGER'].includes(currentUser.role));
            const postMediaUrls = extractPostMedia(post);

            return (
              <div
                key={post.id}
                className={`p-3.5 sm:p-5 rounded-lg shadow-sm border ${
                  post.post_type === 'official'
                    ? 'border-red-200 bg-red-50/40'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-9 h-9 shrink-0 rounded-full bg-gradient-to-br from-red-500 to-rose-700 text-white flex items-center justify-center text-xs font-bold">
                      {getInitials(post.author?.full_name)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-black text-sm sm:text-base text-slate-900 leading-tight break-words">
                        {post.title}
                      </h3>
                      <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                        {post.author?.full_name || 'Membre'}
                        {post.author?.english_level && ` · ${post.author.english_level}`} ·{' '}
                        {timeAgo(post.created_at)}
                      </p>
                    </div>
                  </div>
                  {(isOwner || canDelete) && !isEditing && (
                    <div className="flex gap-1 shrink-0">
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => startEditPost(post)}
                          className="text-xs bg-slate-100 hover:bg-slate-200 px-2 py-1 rounded"
                        >
                          <Pencil size={13} />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeletePost(post)}
                          disabled={deletingPostId === post.id}
                          className="text-xs bg-red-50 hover:bg-red-100 text-red-600 px-2 py-1 rounded disabled:opacity-50"
                        >
                          {deletingPostId === post.id ? '...' : <Trash2 size={13} />}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <div className="space-y-2 mb-3">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full p-2 border border-slate-200 rounded text-sm font-bold"
                      required
                    />
                    <textarea
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="w-full p-2 border border-slate-200 rounded text-sm h-24 resize-none"
                      required
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleUpdatePost(post)}
                        disabled={savingEdit}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded transition disabled:opacity-50"
                      >
                        {savingEdit ? '...' : 'Enregistrer'}
                      </button>
                      <button
                        type="button"
                        onClick={cancelEditPost}
                        className="text-xs text-slate-500 px-3 py-1.5"
                      >
                        Annuler
                      </button>
                    </div>
                  </div>
                ) : (
                  <p
                    className="text-slate-700 text-sm whitespace-pre-wrap leading-relaxed mb-2 notranslate"
                    translate="no"
                  >
                    {displayed}
                  </p>
                )}

                {!isEditing && (
                  <FacebookMediaGrid
                    urls={postMediaUrls}
                    onOpenLightbox={(images, index) => setLightbox({ images, index })}
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-slate-100 pt-2 mb-2 text-xs">
                  <button
                    type="button"
                    onClick={() => handleTranslate(post.id, post.content)}
                    disabled={isTranslating}
                    className="text-red-600 font-semibold disabled:opacity-50 flex items-center gap-1"
                  >
                    <Languages size={13} />{' '}
                    {isTranslating
                      ? '...'
                      : trans?.isTranslated
                        ? "Voir l'original"
                        : label}
                  </button>
                  <div className="flex items-center gap-3 text-slate-500">
                    {post.likes_count > 0 && (
                      <span className="flex items-center gap-1">
                        <Heart size={12} className="fill-current text-red-500" /> {post.likes_count}
                      </span>
                    )}
                    {comments.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedComments((p) => {
                            const n = new Set(p);
                            n.has(post.id) ? n.delete(post.id) : n.add(post.id);
                            return n;
                          })
                        }
                        className="hover:underline"
                      >
                        {comments.length} commentaire(s)
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex border-t border-b border-slate-100 py-1 mb-2">
                  <button
                    type="button"
                    onClick={() => handleLike(post.id)}
                    disabled={likingId === post.id}
                    className={`flex-1 text-xs font-bold py-1.5 rounded hover:bg-slate-50 flex items-center justify-center gap-1.5 ${
                      isLiked ? 'text-red-600' : 'text-slate-500'
                    }`}
                  >
                    <Heart size={14} className={isLiked ? 'fill-current' : ''} />{' '}
                    {isLiked ? 'Aimé' : "J'aime"}
                  </button>
                </div>

                {comments.length > 2 && !expanded && (
                  <button
                    type="button"
                    onClick={() => setExpandedComments((p) => new Set(p).add(post.id))}
                    className="text-xs text-slate-400 hover:underline mb-2 block"
                  >
                    Voir les {comments.length - 2} autres commentaires
                  </button>
                )}
                {visibleComments.map((c) => (
                  <CommentItem key={c.id} c={c} onLike={likeComment} />
                ))}

                {isAuthenticated ? (
                  <form
                    onSubmit={(e) => handleAddComment(post.id, e)}
                    className="flex gap-2 mt-2 items-center"
                  >
                    <div className="w-7 h-7 shrink-0 rounded-full bg-slate-200" />
                    <input
                      type="text"
                      placeholder="Écrire un commentaire..."
                      value={commentInputs[post.id] || ''}
                      onChange={(e) =>
                        setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                      }
                      className="flex-1 px-3 py-1.5 bg-slate-100 rounded-full text-xs focus:outline-none focus:ring-2 focus:ring-red-500"
                    />
                    <button
                      type="submit"
                      disabled={submittingCommentId === post.id || !commentInputs[post.id]?.trim()}
                      className="text-xs font-bold text-red-600 px-3 py-1.5 rounded-full hover:bg-red-50 disabled:opacity-40"
                    >
                      {submittingCommentId === post.id ? '...' : 'Envoyer'}
                    </button>
                  </form>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      {activeLightboxImage && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full max-h-[85vh] flex flex-col items-center"
          >
            <button
              type="button"
              onClick={() => setLightbox(null)}
              className="self-end mb-2 text-white/80 hover:text-white bg-white/10 rounded-full p-2"
            >
              <X size={20} />
            </button>
            <img
              src={optimizeMediaUrl(activeLightboxImage, 1600)}
              alt="Aperçu plein écran"
              className="max-h-[75vh] w-auto object-contain rounded-lg"
            />
            {lightbox.images.length > 1 && (
              <div className="flex items-center gap-4 mt-3 text-white text-sm">
                <button
                  type="button"
                  onClick={() =>
                    setLightbox((prev) => ({
                      ...prev,
                      index: (prev.index - 1 + prev.images.length) % prev.images.length,
                    }))
                  }
                  className="px-3 py-1 rounded bg-white/10 hover:bg-white/20"
                >
                  Précédent
                </button>
                <span>
                  {lightbox.index + 1} / {lightbox.images.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setLightbox((prev) => ({
                      ...prev,
                      index: (prev.index + 1) % prev.images.length,
                    }))
                  }
                  className="px-3 py-1 rounded bg-white/10 hover:bg-white/20"
                >
                  Suivant
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}