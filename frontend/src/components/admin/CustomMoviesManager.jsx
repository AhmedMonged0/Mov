import React, { useState, useEffect } from 'react';
import { 
  Film, Search, Plus, Trash2, ExternalLink, CheckCircle2, 
  AlertCircle, Loader2, Server, Sparkles, Edit3, Pin, Link2
} from 'lucide-react';
import { searchMovies, fetchMovieDetails, getPosterUrl } from '../../services/tmdb';
import { 
  fetchCustomMovies, 
  upsertCustomMovie, 
  deleteCustomMovie, 
  extractEmbedUrl 
} from '../../services/customMoviesService';

const EMPTY_SERVER = () => ({
  id: 'srv_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 5),
  name: 'سيرفر موفورا الحصري ⚡',
  url: ''
});

export default function CustomMoviesManager() {
  const [moviesList, setMoviesList] = useState([]);
  const [loadingList, setLoadingList] = useState(true);

  // Search TMDB state
  const [tmdbQuery, setTmdbQuery] = useState('');
  const [searchingTmdb, setSearchingTmdb] = useState(false);
  const [tmdbResults, setTmdbResults] = useState([]);

  // Form state
  const [editingId, setEditingId] = useState(null);
  const [tmdbId, setTmdbId] = useState('');
  const [title, setTitle] = useState('');
  const [originalTitle, setOriginalTitle] = useState('');
  const [posterPath, setPosterPath] = useState('');
  const [backdropPath, setBackdropPath] = useState('');
  const [releaseDate, setReleaseDate] = useState('');
  const [voteAverage, setVoteAverage] = useState('8.5');
  const [overview, setOverview] = useState('');
  const [quality, setQuality] = useState('حصري 🔥');
  const [pinToHome, setPinToHome] = useState(true);
  const [servers, setServers] = useState([EMPTY_SERVER()]);

  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const loadList = async () => {
    setLoadingList(true);
    const list = await fetchCustomMovies(true);
    setMoviesList(list || []);
    setLoadingList(false);
  };

  useEffect(() => {
    loadList();
  }, []);

  const handleTmdbSearch = async (e) => {
    e.preventDefault();
    const q = tmdbQuery.trim();
    if (!q) return;
    setSearchingTmdb(true);
    setTmdbResults([]);
    setFeedback(null);
    try {
      if (/^\d+$/.test(q)) {
        const details = await fetchMovieDetails(q);
        if (details && details.id) {
          setTmdbResults([details]);
        }
      } else {
        const results = await searchMovies(q, 1);
        setTmdbResults((results || []).slice(0, 6));
      }
    } catch (err) {
      setFeedback({ type: 'error', message: 'تعذر البحث في TMDB، تأكد من الاسم أو رقم TMDB ID' });
    } finally {
      setSearchingTmdb(false);
    }
  };

  const handlePickTmdbMovie = (m) => {
    setEditingId(null);
    setTmdbId(String(m.id));
    setTitle(m.title || m.original_title || '');
    setOriginalTitle(m.original_title || '');
    setPosterPath(m.poster_path || '');
    setBackdropPath(m.backdrop_path || '');
    setReleaseDate(m.release_date || '');
    setVoteAverage(m.vote_average ? Number(m.vote_average).toFixed(1) : '8.5');
    setOverview(m.overview || '');
    setTmdbResults([]);
    setFeedback({ type: 'success', message: `تم اختيار الفيلم: ${m.title || m.original_title} (TMDB: ${m.id})` });
  };

  const handleEditExisting = (item) => {
    setEditingId(item.id);
    setTmdbId(String(item.tmdbId || ''));
    setTitle(item.title || '');
    setOriginalTitle(item.originalTitle || '');
    setPosterPath(item.posterPath || '');
    setBackdropPath(item.backdropPath || '');
    setReleaseDate(item.releaseDate || '');
    setVoteAverage(String(item.voteAverage || '8.5'));
    setOverview(item.overview || '');
    setQuality(item.quality || 'حصري 🔥');
    setPinToHome(item.pinToHome !== false);
    setServers(
      Array.isArray(item.servers) && item.servers.length > 0
        ? item.servers.map(s => ({ ...s }))
        : [EMPTY_SERVER()]
    );
    setFeedback(null);
  };

  const handleResetForm = () => {
    setEditingId(null);
    setTmdbId('');
    setTitle('');
    setOriginalTitle('');
    setPosterPath('');
    setBackdropPath('');
    setReleaseDate('');
    setVoteAverage('8.5');
    setOverview('');
    setQuality('حصري 🔥');
    setPinToHome(true);
    setServers([EMPTY_SERVER()]);
    setFeedback(null);
  };

  const handleServerChange = (idx, field, value) => {
    setServers(prev => prev.map((srv, i) => {
      if (i !== idx) return srv;
      const nextVal = field === 'url' ? extractEmbedUrl(value) : value;
      return { ...srv, [field]: nextVal };
    }));
  };

  const handleAddServerRow = () => {
    setServers(prev => [
      ...prev,
      {
        id: 'srv_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 5),
        name: `سيرفر موفورا ${prev.length + 1} ⚡`,
        url: ''
      }
    ]);
  };

  const handleRemoveServerRow = (idx) => {
    setServers(prev => prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFeedback(null);

    if (!tmdbId.trim()) {
      setFeedback({ type: 'error', message: 'يرجى البحث عن الفيلم واختياره أو إدخال رقم TMDB ID' });
      return;
    }

    const validServers = servers
      .map(s => ({ ...s, url: extractEmbedUrl(s.url) }))
      .filter(s => s.url);

    if (validServers.length === 0) {
      setFeedback({ type: 'error', message: 'يرجى لصق رابط السيرفر أو كود الـ iframe الخاص بالفيلم' });
      return;
    }

    setIsSaving(true);
    const res = await upsertCustomMovie({
      id: editingId,
      tmdbId: tmdbId.trim(),
      title: title.trim(),
      originalTitle: originalTitle.trim(),
      posterPath: posterPath.trim(),
      backdropPath: backdropPath.trim(),
      releaseDate: releaseDate.trim(),
      voteAverage: Number(voteAverage) || 8.5,
      overview: overview.trim(),
      quality: quality.trim() || 'حصري 🔥',
      pinToHome,
      servers: validServers
    });
    setIsSaving(false);

    if (res.success) {
      setMoviesList(res.customMovies || []);
      setFeedback({ type: 'success', message: `تم حفظ ونشر "${title || tmdbId}" في الموقع بنجاح! 🚀` });
      if (!editingId) {
        handleResetForm();
        setFeedback({ type: 'success', message: `تم نشر الفيلم وإضافة السيرفر الحصري بنجاح! 🚀` });
      }
    } else {
      setFeedback({ type: 'error', message: res.error || 'تعذر الحفظ' });
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`هل أنت متأكد من إزالة السيرفرات الخاصة لفيلم "${item.title || item.tmdbId}"؟`)) return;
    const res = await deleteCustomMovie(item.id || item.tmdbId);
    if (res.success) {
      setMoviesList(res.customMovies || []);
      if (editingId === item.id) handleResetForm();
    }
  };

  return (
    <div className="admin-section-block" dir="rtl">
      <div className="admin-panel-card" style={{ padding: '26px', border: '1px solid rgba(250, 204, 21, 0.25)' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{
              width: '46px', height: '46px', borderRadius: '12px',
              background: 'rgba(250, 204, 21, 0.14)', border: '1px solid rgba(250, 204, 21, 0.4)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#facc15'
            }}>
              <Server size={23} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#fff' }}>
                إدارة السيرفرات الخاصة والأفلام الحصرية 🎬⚡
              </h3>
              <span style={{ fontSize: '13px', color: '#94a3b8' }}>
                اربط أي فيلم برفعه على Filemoon / VidHide / Streamtape أو رابط MP4 ليظهر كـ السيرفر الأول في الموقع
              </span>
            </div>
          </div>

          {editingId && (
            <button
              type="button"
              onClick={handleResetForm}
              style={{
                background: 'rgba(255,255,255,0.08)', color: '#fff', border: '1px solid rgba(255,255,255,0.15)',
                padding: '8px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '12.5px', fontFamily: 'inherit'
              }}
            >
              + إضافة فيلم جديد
            </button>
          )}
        </div>

        {/* Step 1: Search TMDB */}
        <form onSubmit={handleTmdbSearch} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' }}>
          <div style={{ flex: 1, minWidth: '240px', position: 'relative' }}>
            <input
              type="text"
              value={tmdbQuery}
              onChange={(e) => setTmdbQuery(e.target.value)}
              placeholder="ابحث باسم الفيلم (مثال: Avengers) أو اكتب رقم TMDB ID..."
              style={{
                width: '100%', padding: '11px 14px', borderRadius: '10px',
                background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(255,255,255,0.12)',
                color: '#fff', fontSize: '13.5px', fontFamily: 'inherit'
              }}
            />
          </div>
          <button
            type="submit"
            disabled={searchingTmdb}
            style={{
              background: 'linear-gradient(135deg, #ff315a 0%, #e11d48 100%)',
              color: '#fff', border: 'none', padding: '11px 20px', borderRadius: '10px',
              fontWeight: 700, fontSize: '13.5px', cursor: 'pointer', display: 'inline-flex',
              alignItems: 'center', gap: '7px', fontFamily: 'inherit'
            }}
          >
            {searchingTmdb ? <Loader2 size={15} className="spin" /> : <Search size={15} />}
            <span>بحث TMDB</span>
          </button>
        </form>

        {/* TMDB Search Picker Results */}
        {tmdbResults.length > 0 && (
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
            gap: '10px', marginBottom: '20px', padding: '12px',
            background: 'rgba(15, 23, 42, 0.65)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.08)'
          }}>
            {tmdbResults.map(m => (
              <button
                key={m.id}
                type="button"
                onClick={() => handlePickTmdbMovie(m)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '10px', textAlign: 'right',
                  background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '10px', padding: '8px', cursor: 'pointer', color: '#fff', fontFamily: 'inherit'
                }}
              >
                {m.poster_path ? (
                  <img
                    src={getPosterUrl(m.poster_path, 'w92')}
                    alt={m.title}
                    style={{ width: '42px', height: '62px', objectFit: 'cover', borderRadius: '6px', flexShrink: 0 }}
                  />
                ) : (
                  <div style={{ width: '42px', height: '62px', background: '#1e293b', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Film size={18} />
                  </div>
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '13px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {m.title || m.original_title}
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                    {m.release_date ? m.release_date.split('-')[0] : ''} • ID: {m.id}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Feedback Alert */}
        {feedback && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: '8px', padding: '11px 14px',
            borderRadius: '10px', marginBottom: '16px', fontSize: '13px', fontWeight: 600,
            background: feedback.type === 'success' ? 'rgba(34, 197, 94, 0.12)' : 'rgba(239, 68, 68, 0.12)',
            border: `1px solid ${feedback.type === 'success' ? 'rgba(34, 197, 94, 0.35)' : 'rgba(239, 68, 68, 0.35)'}`,
            color: feedback.type === 'success' ? '#4ade80' : '#f87171'
          }}>
            {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Step 2: Movie & Server Form */}
        <form onSubmit={handleSave} style={{
          background: 'rgba(15, 23, 42, 0.55)', padding: '18px', borderRadius: '14px',
          border: '1px solid rgba(255,255,255,0.08)', marginBottom: '24px'
        }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '5px' }}>رقم TMDB ID *</label>
              <input
                type="text"
                value={tmdbId}
                onChange={(e) => setTmdbId(e.target.value)}
                placeholder="مثال: 1003596"
                style={{
                  width: '100%', padding: '9px 12px', borderRadius: '8px',
                  background: 'rgba(2, 6, 23, 0.7)', border: '1px solid rgba(255,255,255,0.12)',
                  color: '#fff', fontSize: '13px', fontFamily: 'monospace'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '5px' }}>اسم الفيلم بالعربي / العرض *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="أفنجرز: ظهور دكتور دووم"
                style={{
                  width: '100%', padding: '9px 12px', borderRadius: '8px',
                  background: 'rgba(2, 6, 23, 0.7)', border: '1px solid rgba(255,255,255,0.12)',
                  color: '#fff', fontSize: '13px', fontFamily: 'inherit'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '5px' }}>شارة الجودة (Badge)</label>
              <input
                type="text"
                value={quality}
                onChange={(e) => setQuality(e.target.value)}
                placeholder="حصري 🔥"
                style={{
                  width: '100%', padding: '9px 12px', borderRadius: '8px',
                  background: 'rgba(2, 6, 23, 0.7)', border: '1px solid rgba(255,255,255,0.12)',
                  color: '#fff', fontSize: '13px', fontFamily: 'inherit'
                }}
              />
            </div>
          </div>

          {/* Servers List */}
          <div style={{ marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#facc15', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Link2 size={14} /> روابط السيرفرات الخاصة (يقبل الرابط المباشر أو كود &lt;iframe&gt; كاملاً):
              </label>
              <button
                type="button"
                onClick={handleAddServerRow}
                style={{
                  background: 'rgba(56, 189, 248, 0.14)', color: '#38bdf8',
                  border: '1px solid rgba(56, 189, 248, 0.35)', padding: '5px 11px',
                  borderRadius: '8px', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                  display: 'inline-flex', alignItems: 'center', gap: '5px', fontFamily: 'inherit'
                }}
              >
                <Plus size={13} /> إضافة سيرفر آخر
              </button>
            </div>

            {servers.map((srv, idx) => (
              <div key={srv.id || idx} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px', alignItems: 'center' }}>
                <input
                  type="text"
                  value={srv.name}
                  onChange={(e) => handleServerChange(idx, 'name', e.target.value)}
                  placeholder="اسم السيرفر (مثال: سيرفر موفورا الحصري ⚡)"
                  style={{
                    flex: '1 1 200px', padding: '9px 12px', borderRadius: '8px',
                    background: 'rgba(2, 6, 23, 0.7)', border: '1px solid rgba(255,255,255,0.12)',
                    color: '#fff', fontSize: '13px', fontFamily: 'inherit'
                  }}
                />
                <input
                  type="text"
                  value={srv.url}
                  onChange={(e) => handleServerChange(idx, 'url', e.target.value)}
                  placeholder='الصق رابط Embed أو كود <iframe src="..."> هنا'
                  dir="ltr"
                  style={{
                    flex: '2 1 300px', padding: '9px 12px', borderRadius: '8px',
                    background: 'rgba(2, 6, 23, 0.7)', border: '1px solid rgba(250, 204, 21, 0.35)',
                    color: '#facc15', fontSize: '12.5px', fontFamily: 'monospace'
                  }}
                />
                {servers.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveServerRow(idx)}
                    title="حذف هذا السيرفر"
                    style={{
                      background: 'rgba(239, 68, 68, 0.15)', color: '#f87171',
                      border: '1px solid rgba(239, 68, 68, 0.35)', padding: '9px',
                      borderRadius: '8px', cursor: 'pointer'
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: '#e2e8f0' }}>
              <input
                type="checkbox"
                checked={pinToHome}
                onChange={(e) => setPinToHome(e.target.checked)}
                style={{ width: '16px', height: '16px', accentColor: '#facc15' }}
              />
              <Pin size={14} style={{ color: '#facc15' }} />
              <span>تثبيت الفيلم في الواجهة الرئيسية (Hero + قسم حصرياً على موفورا)</span>
            </label>

            <button
              type="submit"
              disabled={isSaving}
              style={{
                background: 'linear-gradient(135deg, #eab308 0%, #ca8a04 100%)',
                color: '#0f172a', border: 'none', padding: '10px 22px', borderRadius: '10px',
                fontWeight: 800, fontSize: '13.5px', cursor: 'pointer', display: 'inline-flex',
                alignItems: 'center', gap: '7px', fontFamily: 'inherit'
              }}
            >
              {isSaving ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
              <span>{editingId ? 'تحديث بيانات وسيرفرات الفيلم' : 'حفظ ونشر في الموقع الآن 🚀'}</span>
            </button>
          </div>
        </form>

        {/* Saved Custom Movies List */}
        <div>
          <h4 style={{ margin: '0 0 12px', fontSize: '15px', fontWeight: 800, color: '#fff' }}>
            الأفلام المضافة بسيرفرات خاصة ({moviesList.length})
          </h4>

          {loadingList ? (
            <div style={{ color: '#94a3b8', fontSize: '13px', padding: '12px 0' }}>جاري تحميل الأفلام الخاصة...</div>
          ) : moviesList.length === 0 ? (
            <div style={{ color: '#64748b', fontSize: '13px', padding: '16px', background: 'rgba(15,23,42,0.4)', borderRadius: '10px', textAlign: 'center' }}>
              لا توجد أفلام خاصة مضافة حالياً. ابحث عن أي فيلم بالأعلى وأضف رابطه!
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {moviesList.map(item => (
                <div key={item.id || item.tmdbId} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px',
                  background: 'rgba(15, 23, 42, 0.7)', border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '12px', padding: '12px 14px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: '240px', flex: 1 }}>
                    {item.posterPath ? (
                      <img
                        src={getPosterUrl(item.posterPath, 'w92')}
                        alt={item.title}
                        style={{ width: '48px', height: '70px', objectFit: 'cover', borderRadius: '8px', flexShrink: 0 }}
                      />
                    ) : (
                      <div style={{ width: '48px', height: '70px', background: '#1e293b', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Film size={20} />
                      </div>
                    )}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong style={{ color: '#fff', fontSize: '14.5px' }}>{item.title || item.originalTitle}</strong>
                        <span style={{ fontSize: '11px', background: 'rgba(250,204,21,0.15)', color: '#facc15', padding: '2px 8px', borderRadius: '99px', fontWeight: 700 }}>
                          TMDB: {item.tmdbId}
                        </span>
                        {item.pinToHome !== false && (
                          <span style={{ fontSize: '11px', background: 'rgba(34,197,94,0.15)', color: '#4ade80', padding: '2px 8px', borderRadius: '99px', fontWeight: 700 }}>
                            مثبت بالرئيسية 📌
                          </span>
                        )}
                      </div>
                      <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        {(item.servers || []).map((srv, i) => (
                          <div key={srv.id || i} style={{ fontSize: '12px', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span style={{ color: '#38bdf8', fontWeight: 700 }}>{srv.name}:</span>
                            <code dir="ltr" style={{ color: '#94a3b8', fontSize: '11.5px', wordBreak: 'break-all' }}>{srv.url}</code>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <a
                      href={`/movie/${item.tmdbId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        background: 'rgba(56, 189, 248, 0.14)', color: '#38bdf8',
                        border: '1px solid rgba(56, 189, 248, 0.35)', padding: '7px 12px',
                        borderRadius: '8px', fontSize: '12px', fontWeight: 700, textDecoration: 'none',
                        display: 'inline-flex', alignItems: 'center', gap: '5px'
                      }}
                    >
                      <ExternalLink size={13} /> معاينة
                    </a>
                    <button
                      type="button"
                      onClick={() => handleEditExisting(item)}
                      style={{
                        background: 'rgba(250, 204, 21, 0.14)', color: '#facc15',
                        border: '1px solid rgba(250, 204, 21, 0.35)', padding: '7px 12px',
                        borderRadius: '8px', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                        display: 'inline-flex', alignItems: 'center', gap: '5px', fontFamily: 'inherit'
                      }}
                    >
                      <Edit3 size={13} /> تعديل / إضافة سيرفر
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      style={{
                        background: 'rgba(239, 68, 68, 0.14)', color: '#f87171',
                        border: '1px solid rgba(239, 68, 68, 0.35)', padding: '7px 10px',
                        borderRadius: '8px', fontSize: '12px', cursor: 'pointer',
                        display: 'inline-flex', alignItems: 'center'
                      }}
                      title="حذف"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
