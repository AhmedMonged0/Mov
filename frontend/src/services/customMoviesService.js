// ==========================================================================
// MOVORA CUSTOM EXCLUSIVE MOVIES & PRIVATE SERVERS SERVICE
// Manages admin-uploaded embed links & direct video servers synced via Vercel Blob
// ==========================================================================

import { API_ENDPOINT, VERCEL_BLOB_URL } from './analyticsTracker';
import { getAdminAuthHeaders } from './adminSession';

const CUSTOM_MOVIES_CACHE_KEY = 'movora_custom_movies_v1';
const CUSTOM_MOVIES_EVENT = 'movora_custom_movies_changed';

export const DEFAULT_CUSTOM_MOVIES = [
  {
    id: 'cm_avengers_doomsday',
    tmdbId: '1003596',
    title: 'أفنجرز: ظهور دكتور دووم',
    originalTitle: 'Avengers: Doomsday',
    posterPath: '/vWHqv3l0QiOnqAbVfDcPwIDnPcO.jpg',
    backdropPath: '/tXNt66khUBZcusc22INKCeGRr4l.jpg',
    releaseDate: '2026-12-16',
    voteAverage: 8.8,
    overview: 'مشاهدة فيلم أفنجرز الجديد Avengers: Doomsday (2026) بجودة عالية وسيرفر موفورا الحصري.',
    quality: 'حصري 🔥',
    pinToHome: true,
    servers: [
      {
        id: 'movora_exclusive_streamtape_1',
        name: 'سيرفر موفورا المترجم (عربي + إنجليزي) ⚡🇪🇬',
        url: 'https://streamtape.com/e/bGGMdM1ro2iP0b7?c1_file=https://www.movora.me/subs/avengers-doomsday-2026-ar.vtt&c1_label=Arabic&c2_file=https://www.movora.me/subs/avengers-doomsday-2026-en.vtt&c2_label=English',
        isExclusive: true
      },
      {
        id: 'movora_exclusive_1',
        name: 'سيرفر موفورا الاحتياطي (Byse HD) 🚀',
        url: 'https://byseraguci.com/e/5iei6c54fc4n',
        isExclusive: true
      }
    ],
    createdAt: 1797445950000
  }
];

let memoryCache = null;
let fetchPromise = null;

/**
 * Extract clean URL if user pasted a full <iframe src="..."></iframe> snippet
 */
export function extractEmbedUrl(input = '') {
  const str = String(input || '').trim();
  if (!str) return '';
  const match = str.match(/src=["']([^"']+)["']/i);
  return match && match[1] ? match[1].trim() : str;
}

/**
 * Check if URL points directly to a playable video stream (MP4/HLS/WebM) vs iframe embed
 */
export function isDirectVideoUrl(url = '') {
  if (!url) return false;
  const lower = url.toLowerCase();
  // Never treat third-party embed pages (e.g. streamtape.com/e/id/file.mp4) as direct <video> streams
  if (
    lower.includes('/e/') ||
    lower.includes('/embed/') ||
    lower.includes('streamtape.') ||
    lower.includes('filemoon.') ||
    lower.includes('vidhide.') ||
    lower.includes('byseraguci.') ||
    lower.includes('dood') ||
    lower.includes('mixdrop.')
  ) {
    return false;
  }
  const clean = lower.split('?')[0];
  return clean.endsWith('.mp4') || clean.endsWith('.m3u8') || clean.endsWith('.webm') || clean.endsWith('.mkv');
}

function saveCache(list) {
  const normalized = Array.isArray(list) ? list : [];
  memoryCache = normalized;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CUSTOM_MOVIES_CACHE_KEY, JSON.stringify(normalized));
    } catch (e) {}
    window.dispatchEvent(new CustomEvent(CUSTOM_MOVIES_EVENT, { detail: normalized }));
  }
}

export function getCachedCustomMovies() {
  if (Array.isArray(memoryCache)) return memoryCache;
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(CUSTOM_MOVIES_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          memoryCache = parsed;
          return parsed;
        }
      }
    } catch (e) {}
  }
  return DEFAULT_CUSTOM_MOVIES;
}

export async function fetchCustomMovies(force = false) {
  if (!force && fetchPromise) return fetchPromise;

  fetchPromise = (async () => {
    try {
      const res = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'get_custom_movies' })
      });

      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.customMovies)) {
          saveCache(data.customMovies);
          return data.customMovies;
        }
      }
    } catch (err) {
      // Fallback to direct public blob URL if API unreachable
      try {
        const blobRes = await fetch(`${VERCEL_BLOB_URL}?t=${Date.now()}`, { cache: 'no-store' });
        if (blobRes.ok) {
          const blobJson = await blobRes.json();
          if (Array.isArray(blobJson?.customMovies)) {
            saveCache(blobJson.customMovies);
            return blobJson.customMovies;
          }
        }
      } catch (e) {}
    } finally {
      fetchPromise = null;
    }
    return getCachedCustomMovies();
  })();

  return fetchPromise;
}

export function subscribeToCustomMovies(callback) {
  if (typeof window === 'undefined') return () => {};
  const handler = (e) => {
    callback(Array.isArray(e.detail) ? e.detail : getCachedCustomMovies());
  };
  window.addEventListener(CUSTOM_MOVIES_EVENT, handler);
  return () => window.removeEventListener(CUSTOM_MOVIES_EVENT, handler);
}

/**
 * Get custom exclusive servers for a given TMDB movie ID
 */
export function getCustomServersForMovie(movieId, listOverride = null) {
  if (!movieId) return [];
  const cleanId = String(movieId).split('-')[0].trim();
  const list = Array.isArray(listOverride) ? listOverride : getCachedCustomMovies();
  const match = list.find(m => String(m.tmdbId) === cleanId);
  if (!match || !Array.isArray(match.servers)) return [];

  return match.servers
    .filter(s => s && s.url)
    .map((s, idx) => ({
      id: s.id || `custom_srv_${idx + 1}`,
      name: s.name || `سيرفر موفورا الحصري ${idx + 1} ⚡`,
      title: 'سيرفر موفورا الخاص المرفوع يدوياً',
      url: extractEmbedUrl(s.url),
      isExclusive: true,
      isDirectVideo: isDirectVideoUrl(s.url)
    }));
}

/**
 * Get custom movies pinned to Home / Hero formatted as TMDB movie objects
 */
export function getPinnedCustomMovies(listOverride = null) {
  const list = Array.isArray(listOverride) ? listOverride : getCachedCustomMovies();
  return list
    .filter(m => m && m.tmdbId && m.pinToHome !== false)
    .map(m => ({
      id: Number(m.tmdbId) || m.tmdbId,
      title: m.title || m.originalTitle || 'فيلم حصري',
      original_title: m.originalTitle || m.title || '',
      poster_path: m.posterPath || null,
      backdrop_path: m.backdropPath || m.posterPath || null,
      release_date: m.releaseDate || '2026',
      vote_average: Number(m.voteAverage) || 8.5,
      overview: m.overview || '',
      quality: m.quality || 'حصري 🔥',
      isExclusive: true
    }));
}

/**
 * Admin: Add or update a custom movie and its servers
 */
export async function upsertCustomMovie(payload) {
  try {
    const res = await fetch(API_ENDPOINT, {
      method: 'POST',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify({
        action: 'upsert_custom_movie',
        ...payload
      })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      saveCache(data.customMovies || []);
      return { success: true, movie: data.movie, customMovies: data.customMovies };
    }
    return { success: false, error: data.error || 'تعذر حفظ السيرفر الخاص' };
  } catch (err) {
    return { success: false, error: 'تعذر الاتصال بالخادم، حاول مجدداً' };
  }
}

/**
 * Admin: Delete a custom movie entry
 */
export async function deleteCustomMovie(idOrTmdbId) {
  try {
    const res = await fetch(API_ENDPOINT, {
      method: 'POST',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify({
        action: 'delete_custom_movie',
        id: idOrTmdbId,
        tmdbId: idOrTmdbId
      })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      saveCache(data.customMovies || []);
      return { success: true, customMovies: data.customMovies };
    }
    return { success: false, error: data.error || 'تعذر حذف الفيلم الحصري' };
  } catch (err) {
    return { success: false, error: 'تعذر الاتصال بالخادم' };
  }
}

