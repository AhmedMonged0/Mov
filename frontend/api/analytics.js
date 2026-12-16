import { put, get } from '@vercel/blob';
import crypto from 'crypto';

const BLOB_URL = 'https://gbawmvigpohlszyw.public.blob.vercel-storage.com/analytics/traffic.json';
const BLOB_PATH = 'analytics/traffic.json';

const GIFT_SECRET = process.env.BLOB_READ_WRITE_TOKEN || 'movora_super_secret_gift_key_2026_x89f';
const ADMIN_FALLBACK_PASSWORD = process.env.ADMIN_SECRET || 'Ahmed@678599';
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const failedAdminLogins = new Map(); // IP -> { count, lockedUntil }

function signGiftPayload(payload) {
  const data = JSON.stringify(payload);
  const sig = crypto.createHmac('sha256', GIFT_SECRET).update(data).digest('hex');
  return Buffer.from(JSON.stringify({ data, sig })).toString('base64url');
}

function verifyGiftPayload(token) {
  try {
    const raw = Buffer.from(token, 'base64url').toString('utf8');
    const { data, sig } = JSON.parse(raw);
    const expected = crypto.createHmac('sha256', GIFT_SECRET).update(data).digest('hex');
    if (sig !== expected) return null;
    return JSON.parse(data);
  } catch {
    return null;
  }
}

function hashAdminPassword(password) {
  return crypto.scryptSync(String(password), `movora_adm_salt:${GIFT_SECRET}`, 32).toString('hex');
}

function verifyAdminPassword(enteredPassword, storedHash) {
  const candidate = String(enteredPassword || '').trim();
  if (!candidate) return false;
  const expectedHashHex = storedHash || hashAdminPassword(ADMIN_FALLBACK_PASSWORD);
  const actualHashHex = hashAdminPassword(candidate);
  const a = Buffer.from(actualHashHex, 'hex');
  const b = Buffer.from(expectedHashHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function extractAdminToken(req, body = {}) {
  const authHeader = req.headers['authorization'] || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.headers['x-admin-token']) {
    return String(req.headers['x-admin-token']).trim();
  }
  return String(body.adminToken || '').trim();
}

function verifyAdminToken(token) {
  if (!token) return null;
  const payload = verifyGiftPayload(token);
  if (!payload || payload.type !== 'admin_session' || payload.role !== 'admin') return null;
  if (!payload.exp || Date.now() > payload.exp) return null;
  return payload;
}

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (fwd) return String(fwd).split(',')[0].trim();
  return req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
}

const DAYS_ORDER = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

function createDefaultCustomMovies() {
  return [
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
}

function extractEmbedUrl(input = '') {
  const str = String(input || '').trim();
  if (!str) return '';
  const match = str.match(/src=["']([^"']+)["']/i);
  return match && match[1] ? match[1].trim() : str;
}

function getArabicDayName(date = new Date()) {
  const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  return days[date.getDay()];
}

function createEmptyAnalytics() {
  return {
    totalVisits: 0,
    uniqueVisitorsCount: 0,
    uniqueVisitorIds: [],
    totalStreams: 0,
    deviceCounts: { Mobile: 0, Desktop: 0, Tablet: 0 },
    browserCounts: { Chrome: 0, Safari: 0, Edge: 0, Firefox: 0, Opera: 0, Brave: 0 },
    dailyTraffic: DAYS_ORDER.map(day => ({ day, visits: 0, streams: 0 })),
    topMovies: [],
    recentEvents: [],
    activeSessions: {},
    liveActiveCount: 1,
    adSettings: {
      enabled: true,
      adNetwork: 'adsterra',
      bannerPlayerCode: '',
      antiAdultShield: true,
      lastUpdated: Date.now()
    },
    movieRequests: [],
    vipCodes: [],
    customMovies: createDefaultCustomMovies(),
    lastUpdated: Date.now()
  };
}

// Auto-heal data so visits, devices, and streams are always consistent
function autoHealAnalytics(data) {
  if (!data) return createEmptyAnalytics();

  const streams = Number(data.totalStreams) || 0;
  let visits = Number(data.totalVisits) || 0;

  // A stream is always a visit - visits must be at least equal to streams
  if (visits < streams) {
    visits = streams;
    data.totalVisits = visits;
  }

  // Ensure unique visitors is at least 1 if there were visits or streams
  if ((Number(data.uniqueVisitorsCount) || 0) < 1 && visits > 0) {
    data.uniqueVisitorsCount = 1;
    if (!data.uniqueVisitorIds || data.uniqueVisitorIds.length === 0) {
      data.uniqueVisitorIds = ['v_initial_user'];
    }
  }

  // Ensure device breakdown is credited if devices sum is 0 but visits > 0
  if (!data.deviceCounts) data.deviceCounts = { Mobile: 0, Desktop: 0, Tablet: 0 };
  const totalDev = (data.deviceCounts.Mobile || 0) + (data.deviceCounts.Desktop || 0) + (data.deviceCounts.Tablet || 0);
  if (totalDev === 0 && visits > 0) {
    const hasMobile = (data.recentEvents || []).some(e => e.device === 'Mobile');
    if (hasMobile) {
      data.deviceCounts.Mobile = visits;
    } else {
      data.deviceCounts.Desktop = visits;
    }
  }

  // Ensure browser breakdown is credited
  if (!data.browserCounts) data.browserCounts = {};
  const totalBrow = Object.values(data.browserCounts).reduce((a, b) => a + Number(b), 0);
  if (totalBrow === 0 && visits > 0) {
    const hasSafari = (data.recentEvents || []).some(e => e.browser === 'Safari');
    if (hasSafari) {
      data.browserCounts.Safari = visits;
    } else {
      data.browserCounts.Chrome = visits;
    }
  }

  // Fix daily traffic so visits are at least equal to streams for each day
  if (Array.isArray(data.dailyTraffic)) {
    data.dailyTraffic.forEach(dayItem => {
      const s = Number(dayItem.streams) || 0;
      const v = Number(dayItem.visits) || 0;
      if (v < s) dayItem.visits = s;
    });
  }

  // Ensure adSettings exists
  if (!data.adSettings) {
    data.adSettings = {
      enabled: true,
      adNetwork: 'adsterra',
      bannerPlayerCode: '',
      antiAdultShield: true,
      lastUpdated: Date.now()
    };
  }

  // Ensure movieRequests exists
  if (!Array.isArray(data.movieRequests)) {
    data.movieRequests = [];
  }

  // Ensure vipCodes exists
  if (!Array.isArray(data.vipCodes)) {
    data.vipCodes = [];
  }

  // Ensure customMovies exists (seed default exclusive movie only on first initialization)
  if (!Array.isArray(data.customMovies)) {
    data.customMovies = createDefaultCustomMovies();
    data._migratedStreamtapeAvengers = true;
  } else {
    const avgIdx = data.customMovies.findIndex(m => String(m.tmdbId) === '1003596');
    if (avgIdx > -1) {
      const existingServers = Array.isArray(data.customMovies[avgIdx].servers)
        ? data.customMovies[avgIdx].servers
        : [];
      const streamtapeUrl = 'https://streamtape.com/e/bGGMdM1ro2iP0b7?c1_file=https://www.movora.me/subs/avengers-doomsday-2026-ar.vtt&c1_label=Arabic&c2_file=https://www.movora.me/subs/avengers-doomsday-2026-en.vtt&c2_label=English';
      if (!data._migratedStreamtapeAvengers) {
        const hasStreamtape = existingServers.some(s => s.id === 'movora_exclusive_streamtape_1');
        if (!hasStreamtape) {
          data.customMovies[avgIdx].servers = [
            {
              id: 'movora_exclusive_streamtape_1',
              name: 'سيرفر موفورا المترجم (عربي + إنجليزي) ⚡🇪🇬',
              url: streamtapeUrl,
              isExclusive: true
            },
            ...existingServers
          ];
        }
        data._migratedStreamtapeAvengers = true;
      } else {
        data.customMovies[avgIdx].servers = existingServers.map(s =>
          s.id === 'movora_exclusive_streamtape_1' && typeof s.url === 'string' && s.url.includes('/AVG.mp4?')
            ? { ...s, url: s.url.replace('/AVG.mp4?', '?') }
            : s
        );
      }
    }
  }

  return data;
}

export default async function handler(req, res) {
  // 1. Universal CORS Headers
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization, x-admin-token'
  );
  res.setHeader('Access-Control-Expose-Headers', 'X-Server-Time, Date');
  res.setHeader('X-Server-Time', String(Date.now()));

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Helper to fetch current analytics from Blob (Always fresh, bypassing CDN cache)
  async function getCurrentData() {
    try {
      const response = await fetch(`${BLOB_URL}?t=${Date.now()}&_r=${Math.random()}`, {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate, max-age=0',
          'Pragma': 'no-cache'
        },
        cache: 'no-store'
      });
      if (response.ok) {
        const json = await response.json();
        if (json && typeof json === 'object') return autoHealAnalytics(json);
      }
    } catch (err) {
      console.warn('Failed to fetch from primary blob url, fallback to get:', err.message);
      try {
        const blobRes = await get(BLOB_PATH, {
          token: process.env.BLOB_READ_WRITE_TOKEN,
          access: 'public'
        });
        if (blobRes && blobRes.statusCode === 200 && blobRes.stream) {
          const text = await new Response(blobRes.stream).text();
          if (text) {
            const json = JSON.parse(text);
            if (json && typeof json === 'object') return autoHealAnalytics(json);
          }
        }
      } catch (e) {}
    }
    return createEmptyAnalytics();
  }

  // 2. GET: Return current global data (sanitize sensitive admin fields for public callers)
  if (req.method === 'GET') {
    const data = await getCurrentData();
    const adminSess = verifyAdminToken(extractAdminToken(req));
    const safeData = { ...data };
    delete safeData.adminPassHash;
    if (!adminSess) {
      delete safeData.vipCodes;
    }
    res.setHeader('Cache-Control', 'no-store, max-age=0, must-revalidate');
    return res.status(200).json(safeData);
  }

  // 3. POST: Record event or update
  if (req.method === 'POST') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch (e) {}
      }
      body = body || {};

      const now = Date.now();
      const action = body.action;

      // FAST-PATH 1: Synchronize server clock (ultra-lightweight, 0 DB/Blob overhead)
      if (action === 'server_time') {
        return res.status(200).json({ success: true, serverTime: now });
      }

      // FAST-PATH 1B: Verify existing admin HMAC session token
      if (action === 'admin_verify_session') {
        const sess = verifyAdminToken(extractAdminToken(req, body));
        return res.status(200).json({ valid: !!sess, expiresAt: sess?.exp || null });
      }

      // FAST-PATH 2: Secure Gift Token Initialization (Anti-Tampering Cryptographic Token)
      if (action === 'init_gift') {
        const visitorId = (body.visitorId || '').trim();
        const createdAt = now;
        const unlockAt = createdAt + (24 * 60 * 60 * 1000);
        const token = signGiftPayload({ visitorId, createdAt, unlockAt });
        return res.status(200).json({
          success: true,
          token,
          createdAt,
          unlockAt,
          serverTime: now
        });
      }

      // FAST-PATH 3: Verify Gift Claim with Cryptographic Signature Check
      if (action === 'verify_gift_claim') {
        const { visitorId, token } = body;
        const unlockAt = Number(body.unlockAt) || 0;

        if (token) {
          const verified = verifyGiftPayload(token);
          if (!verified) {
            return res.status(403).json({
              success: false,
              error: 'رمز الهدية غير صالح أو تم التلاعب به!',
              serverTime: now
            });
          }
          if (verified.visitorId && visitorId && verified.visitorId !== visitorId) {
            return res.status(403).json({
              success: false,
              error: 'رمز الهدية غير مخصص لهذا الجهاز!',
              serverTime: now
            });
          }
          // Check if 24 hours have actually passed according to server clock (60s grace margin for network latency)
          if (now < (verified.unlockAt - 60000)) {
            const msLeft = Math.max(0, verified.unlockAt - now);
            const hoursLeft = Math.ceil(msLeft / (1000 * 60 * 60));
            return res.status(403).json({
              success: false,
              error: `محاولة غير صالحة: ما زال متبقياً في العداد الحقيقي ${hoursLeft} ساعة تقريباً في خوادم موفورا.`,
              serverTime: now
            });
          }
          return res.status(200).json({ success: true, serverTime: now });
        }

        // Fallback for requests without token (legacy or offline client fallback)
        if (unlockAt > 0 && now >= (unlockAt - 60000)) {
          return res.status(200).json({ success: true, serverTime: now });
        } else {
          const msLeft = Math.max(0, unlockAt - now);
          const hoursLeft = Math.ceil(msLeft / (1000 * 60 * 60));
          return res.status(403).json({
            success: false,
            error: `محاولة غير صالحة: ما زال متبقياً في العداد الحقيقي ${hoursLeft} ساعة تقريباً.`,
            serverTime: now
          });
        }
      }

      const current = await getCurrentData();
      const today = getArabicDayName();

      // ADMIN AUTHENTICATION (Server-Side Password Verification + Rate Limit)
      if (action === 'admin_login') {
        const ip = getClientIp(req);
        const attempt = failedAdminLogins.get(ip);
        if (attempt && attempt.lockedUntil && now < attempt.lockedUntil) {
          const minsLeft = Math.ceil((attempt.lockedUntil - now) / 60000);
          return res.status(429).json({
            success: false,
            error: `تم حظر محاولات الدخول مؤقتاً بسبب تكرار الأخطاء. حاول بعد ${minsLeft} دقيقة.`
          });
        }

        const entered = body.password || '';
        const isValid = verifyAdminPassword(entered, current.adminPassHash);
        if (!isValid) {
          const prevCount = attempt && (!attempt.lockedUntil || now >= attempt.lockedUntil) ? attempt.count : 0;
          const nextCount = prevCount + 1;
          const lockedUntil = nextCount >= 5 ? now + (15 * 60 * 1000) : null;
          failedAdminLogins.set(ip, { count: nextCount, lockedUntil });
          const remaining = Math.max(0, 5 - nextCount);
          return res.status(401).json({
            success: false,
            error: lockedUntil
              ? 'تم حظر IP مؤقتاً لمدة 15 دقيقة بعد 5 محاولات خاطئة.'
              : `كلمة المرور غير صحيحة (متبقي ${remaining} محاولات).`
          });
        }

        failedAdminLogins.delete(ip);
        const exp = now + ADMIN_SESSION_TTL_MS;
        const adminToken = signGiftPayload({ type: 'admin_session', role: 'admin', iat: now, exp });
        return res.status(200).json({ success: true, adminToken, expiresAt: exp });
      }

      // Enforce Admin Session Token for ALL protected admin actions
      const PROTECTED_ADMIN_ACTIONS = new Set([
        'reset',
        'update_ads',
        'delete_movie_request',
        'toggle_movie_request_status',
        'get_vip_codes',
        'create_vip_code',
        'delete_vip_code',
        'cancel_vip_code',
        'upsert_custom_movie',
        'delete_custom_movie',
        'admin_change_password'
      ]);

      if (PROTECTED_ADMIN_ACTIONS.has(action)) {
        const adminSess = verifyAdminToken(extractAdminToken(req, body));
        if (!adminSess) {
          return res.status(401).json({
            success: false,
            error: 'غير مصرح: جلسة الأدمن غير صالحة أو منتهية الصلاحية.'
          });
        }
      }

      // Change Admin Password (Stored as scrypt hash in Cloud)
      if (action === 'admin_change_password') {
        const oldPassword = String(body.oldPassword || '').trim();
        const newPassword = String(body.newPassword || '').trim();
        if (!verifyAdminPassword(oldPassword, current.adminPassHash)) {
          return res.status(400).json({ success: false, error: 'كلمة المرور الحالية غير صحيحة' });
        }
        if (newPassword.length < 6) {
          return res.status(400).json({ success: false, error: 'يجب أن تتكون كلمة المرور الجديدة من 6 خانات على الأقل' });
        }
        current.adminPassHash = hashAdminPassword(newPassword);
        current.lastUpdated = now;
        await put(BLOB_PATH, JSON.stringify(current), {
          access: 'public',
          token: process.env.BLOB_READ_WRITE_TOKEN,
          addRandomSuffix: false,
          allowOverwrite: true,
          cacheControlMaxAge: 0
        });
        const exp = now + ADMIN_SESSION_TTL_MS;
        const adminToken = signGiftPayload({ type: 'admin_session', role: 'admin', iat: now, exp });
        return res.status(200).json({ success: true, message: 'تم تحديث كلمة المرور بنجاح وحفظها سحابياً', adminToken });
      }

      const {
        path,
        movie,
        server,
        visitorId,
        sessionId,
        device = 'Desktop',
        browser = 'Chrome',
        os = 'Windows'
      } = body;

      // Robust device detection (Client-provided or User-Agent fallback)
      const ua = (req.headers['user-agent'] || '').toLowerCase();
      let clientDevice = device;
      if (!clientDevice || clientDevice === 'Desktop') {
        if (/mobile|iphone|ipod|android|blackberry/i.test(ua)) clientDevice = 'Mobile';
        else if (/tablet|ipad/i.test(ua)) clientDevice = 'Tablet';
        else clientDevice = clientDevice || 'Desktop';
      }

      let clientBrowser = browser;
      if (!clientBrowser || clientBrowser === 'Chrome') {
        if (/safari/i.test(ua) && !/chrome/i.test(ua)) clientBrowser = 'Safari';
        else if (/firefox/i.test(ua)) clientBrowser = 'Firefox';
        else if (/edg/i.test(ua)) clientBrowser = 'Edge';
        else clientBrowser = clientBrowser || 'Chrome';
      }

      // Handle Admin Reset (preserve admin password, VIP codes, custom movies, and ad settings)
      if (action === 'reset') {
        const empty = createEmptyAnalytics();
        if (current.adminPassHash) empty.adminPassHash = current.adminPassHash;
        if (Array.isArray(current.vipCodes)) empty.vipCodes = current.vipCodes;
        if (Array.isArray(current.customMovies)) empty.customMovies = current.customMovies;
        if (current.adSettings) empty.adSettings = current.adSettings;
        await put(BLOB_PATH, JSON.stringify(empty), {
          access: 'public',
          token: process.env.BLOB_READ_WRITE_TOKEN,
          addRandomSuffix: false,
          allowOverwrite: true,
          cacheControlMaxAge: 0
        });
        const safeEmpty = { ...empty };
        delete safeEmpty.adminPassHash;
        return res.status(200).json(safeEmpty);
      }

      // Handle Ad Settings Update
      if (action === 'update_ads') {
        current.adSettings = {
          ...(current.adSettings || {}),
          ...(body.adSettings || {}),
          lastUpdated: now
        };
        await put(BLOB_PATH, JSON.stringify(current), {
          access: 'public',
          token: process.env.BLOB_READ_WRITE_TOKEN,
          addRandomSuffix: false,
          allowOverwrite: true,
          cacheControlMaxAge: 0
        });
        return res.status(200).json(current);
      }

      // Handle Visitor Movie Request Submission
      if (action === 'request_movie') {
        const title = (body.title || '').trim();
        if (title) {
          if (!Array.isArray(current.movieRequests)) current.movieRequests = [];
          const newRequest = {
            id: 'req_' + now.toString(36) + Math.random().toString(36).substring(2, 6),
            title,
            year: (body.year || '').trim(),
            notes: (body.notes || '').trim(),
            contact: (body.contact || '').trim(),
            status: 'pending', // 'pending' | 'fulfilled'
            createdAt: now,
            device: clientDevice,
            browser: clientBrowser
          };
          current.movieRequests.unshift(newRequest);
          if (current.movieRequests.length > 250) {
            current.movieRequests = current.movieRequests.slice(0, 250);
          }
          current.lastUpdated = now;

          await put(BLOB_PATH, JSON.stringify(current), {
            access: 'public',
            token: process.env.BLOB_READ_WRITE_TOKEN,
            addRandomSuffix: false,
            allowOverwrite: true,
            cacheControlMaxAge: 0
          });
          return res.status(200).json({ success: true, request: newRequest, allRequests: current.movieRequests });
        }
        return res.status(400).json({ error: 'Movie title is required' });
      }

      // Handle Delete Movie Request
      if (action === 'delete_movie_request') {
        const reqId = body.requestId;
        if (reqId && Array.isArray(current.movieRequests)) {
          current.movieRequests = current.movieRequests.filter(r => r.id !== reqId);
          current.lastUpdated = now;

          await put(BLOB_PATH, JSON.stringify(current), {
            access: 'public',
            token: process.env.BLOB_READ_WRITE_TOKEN,
            addRandomSuffix: false,
            allowOverwrite: true,
            cacheControlMaxAge: 0
          });
          return res.status(200).json({ success: true, movieRequests: current.movieRequests });
        }
        return res.status(400).json({ error: 'Request ID is required' });
      }

      // Handle Toggle Movie Request Status (Pending <-> Fulfilled)
      if (action === 'toggle_movie_request_status') {
        const reqId = body.requestId;
        if (reqId && Array.isArray(current.movieRequests)) {
          const target = current.movieRequests.find(r => r.id === reqId);
          if (target) {
            target.status = target.status === 'fulfilled' ? 'pending' : 'fulfilled';
            target.updatedAt = now;
            current.lastUpdated = now;

            await put(BLOB_PATH, JSON.stringify(current), {
              access: 'public',
              token: process.env.BLOB_READ_WRITE_TOKEN,
              addRandomSuffix: false,
              allowOverwrite: true,
              cacheControlMaxAge: 0
            });
            return res.status(200).json({ success: true, request: target, movieRequests: current.movieRequests });
          }
        }
        return res.status(404).json({ error: 'Request not found' });
      }

      // =============================================================
      // VIP PROMO CODES & AD-FREE MEMBERSHIP ACTIONS
      // =============================================================

      // 1. Get All VIP Codes (Admin)
      if (action === 'get_vip_codes') {
        return res.status(200).json({ success: true, vipCodes: current.vipCodes || [] });
      }

      // 2. Create New VIP Code (Admin)
      if (action === 'create_vip_code') {
        const rawCode = (body.code || '').trim().toUpperCase();
        if (!rawCode) {
          return res.status(400).json({ error: 'رمز الكود مطلوب' });
        }

        if (!Array.isArray(current.vipCodes)) current.vipCodes = [];

        // Check if code already exists
        const exists = current.vipCodes.some(c => c.code === rawCode);
        if (exists) {
          return res.status(400).json({ error: 'هذا الكود مسجل بالفعل، يرجى اختيار رمز آخر' });
        }

        const durationDays = Number(body.durationDays) || 30;
        const newVipCode = {
          id: 'vip_' + now.toString(36) + Math.random().toString(36).substring(2, 6),
          code: rawCode,
          durationDays,
          planName: body.planName || (durationDays >= 9000 ? 'مدى الحياة' : `${durationDays} يوم`),
          note: (body.note || '').trim(),
          status: 'active', // active, redeemed, cancelled
          createdAt: now,
          redeemedAt: null,
          redeemedBy: null,
          expiresAt: null
        };

        current.vipCodes.unshift(newVipCode);
        if (current.vipCodes.length > 500) {
          current.vipCodes = current.vipCodes.slice(0, 500);
        }
        current.lastUpdated = now;

        await put(BLOB_PATH, JSON.stringify(current), {
          access: 'public',
          token: process.env.BLOB_READ_WRITE_TOKEN,
          addRandomSuffix: false,
          allowOverwrite: true,
          cacheControlMaxAge: 0
        });

        return res.status(200).json({ success: true, code: newVipCode, vipCodes: current.vipCodes });
      }

      // 3. Redeem VIP Code (Visitor / Member)
      if (action === 'redeem_vip_code') {
        const codeInput = (body.code || '').trim().toUpperCase();
        if (!codeInput) {
          return res.status(400).json({ error: 'يرجى إدخال رمز كود الـ VIP' });
        }

        if (!Array.isArray(current.vipCodes)) current.vipCodes = [];

        const targetCode = current.vipCodes.find(c => c.code === codeInput);
        if (!targetCode) {
          return res.status(404).json({ error: 'كود غير صحيح، يرجى التأكد من كتابة الكود بشكل سليم' });
        }

        if (targetCode.status === 'redeemed') {
          return res.status(400).json({ error: 'هذا الكود تم استخدامه وتفعيله بالفعل من قبل' });
        }

        if (targetCode.status === 'cancelled') {
          return res.status(400).json({ error: 'هذا الكود تم إلغاؤه من قبل إدارة الموقع' });
        }

        // Calculate subscription expiry
        const durationDays = targetCode.durationDays || 30;
        const durationMs = durationDays >= 9000 
          ? (100 * 365 * 24 * 60 * 60 * 1000) // 100 years for lifetime
          : (durationDays * 24 * 60 * 60 * 1000);
        const expiresAt = now + durationMs;

        targetCode.status = 'redeemed';
        targetCode.redeemedAt = now;
        targetCode.redeemedBy = visitorId || sessionId || 'user_' + now.toString(36);
        targetCode.expiresAt = expiresAt;
        targetCode.updatedAt = now;
        current.lastUpdated = now;

        await put(BLOB_PATH, JSON.stringify(current), {
          access: 'public',
          token: process.env.BLOB_READ_WRITE_TOKEN,
          addRandomSuffix: false,
          allowOverwrite: true,
          cacheControlMaxAge: 0
        });

        const vipToken = signGiftPayload({
          code: targetCode.code,
          durationDays: targetCode.durationDays,
          planName: targetCode.planName,
          expiresAt,
          visitorId: visitorId || ''
        });

        return res.status(200).json({
          success: true,
          valid: true,
          code: targetCode.code,
          durationDays: targetCode.durationDays,
          planName: targetCode.planName,
          expiresAt,
          vipToken
        });
      }

      // 4. Delete VIP Code (Admin)
      if (action === 'delete_vip_code') {
        const codeId = body.codeId;
        const codeStr = (body.code || '').trim().toUpperCase();
        if (codeId || codeStr) {
          if (!Array.isArray(current.vipCodes)) current.vipCodes = [];
          current.vipCodes = current.vipCodes.filter(c => {
            if (codeId && c.id === codeId) return false;
            if (codeStr && c.code && c.code.toUpperCase() === codeStr) return false;
            return true;
          });
          current.lastUpdated = now;

          await put(BLOB_PATH, JSON.stringify(current), {
            access: 'public',
            token: process.env.BLOB_READ_WRITE_TOKEN,
            addRandomSuffix: false,
            allowOverwrite: true,
            cacheControlMaxAge: 0
          });
          return res.status(200).json({ success: true, vipCodes: current.vipCodes });
        }
        return res.status(400).json({ error: 'معرف الكود مطلوب' });
      }

      // 5. Verify VIP Membership Status (Client Heartbeat & Cancellation Sync)
      if (action === 'verify_vip_status') {
        const codeStr = (body.code || '').trim().toUpperCase();
        const token = body.token;
        if (!codeStr) {
          return res.status(200).json({ valid: false, reason: 'no_code' });
        }

        // Validate cryptographic server signature if token is passed
        if (token) {
          const verified = verifyGiftPayload(token);
          if (!verified || verified.code !== codeStr) {
            return res.status(200).json({ valid: false, reason: 'invalid_signature' });
          }
        }

        if (!Array.isArray(current.vipCodes)) current.vipCodes = [];

        const target = current.vipCodes.find(c => c.code && c.code.toUpperCase() === codeStr);
        if (!target) {
          // The code was DELETED by admin -> revoke client VIP immediately!
          return res.status(200).json({ valid: false, reason: 'code_deleted' });
        }
        if (target.status === 'cancelled') {
          // The code was REVOKED by admin -> revoke client VIP immediately!
          return res.status(200).json({ valid: false, reason: 'code_cancelled' });
        }

        return res.status(200).json({
          valid: true,
          status: target.status,
          durationDays: target.durationDays,
          planName: target.planName,
          expiresAt: target.expiresAt
        });
      }

      // 6. Cancel / Revoke VIP Code (Admin)
      if (action === 'cancel_vip_code') {
        const codeId = body.codeId;
        const codeStr = (body.code || '').trim().toUpperCase();
        if (codeId || codeStr) {
          if (!Array.isArray(current.vipCodes)) current.vipCodes = [];
          const target = current.vipCodes.find(c => (codeId && c.id === codeId) || (codeStr && c.code && c.code.toUpperCase() === codeStr));
          if (target) {
            target.status = 'cancelled';
            target.updatedAt = now;
            current.lastUpdated = now;

            await put(BLOB_PATH, JSON.stringify(current), {
              access: 'public',
              token: process.env.BLOB_READ_WRITE_TOKEN,
              addRandomSuffix: false,
              allowOverwrite: true,
              cacheControlMaxAge: 0
            });
            return res.status(200).json({ success: true, vipCodes: current.vipCodes });
          }
        }
        return res.status(404).json({ error: 'الكود غير موجود' });
      }

      // =============================================================
      // CUSTOM EXCLUSIVE MOVIES & PRIVATE SERVERS MANAGEMENT
      // =============================================================

      // 1. Get All Custom Movies
      if (action === 'get_custom_movies') {
        return res.status(200).json({
          success: true,
          customMovies: Array.isArray(current.customMovies) ? current.customMovies : []
        });
      }

      // 2. Add or Update Custom Movie & Its Private Servers
      if (action === 'upsert_custom_movie') {
        const rawTmdbId = String(body.tmdbId || '').trim();
        if (!rawTmdbId) {
          return res.status(400).json({ error: 'معرف الفيلم (TMDB ID) مطلوب' });
        }

        const rawServers = Array.isArray(body.servers) ? body.servers : [];
        const cleanServers = rawServers
          .map((srv, idx) => {
            const cleanUrl = extractEmbedUrl(srv.url || '');
            if (!cleanUrl) return null;
            return {
              id: srv.id || `custom_srv_${idx + 1}_${now.toString(36)}`,
              name: (srv.name || `سيرفر موفورا الخاص ${idx + 1} ⚡`).trim(),
              url: cleanUrl,
              isExclusive: true
            };
          })
          .filter(Boolean);

        if (cleanServers.length === 0) {
          return res.status(400).json({ error: 'يرجى إضافة رابط سيرفر أو كود iframe واحد على الأقل' });
        }

        if (!Array.isArray(current.customMovies)) current.customMovies = [];

        const existingIndex = current.customMovies.findIndex(
          m => String(m.tmdbId) === rawTmdbId || (body.id && m.id === body.id)
        );

        const movieEntry = {
          id: existingIndex > -1 ? current.customMovies[existingIndex].id : ('cm_' + now.toString(36) + Math.random().toString(36).substring(2, 5)),
          tmdbId: rawTmdbId,
          title: (body.title || '').trim() || 'فيلم حصري',
          originalTitle: (body.originalTitle || '').trim(),
          posterPath: (body.posterPath || '').trim(),
          backdropPath: (body.backdropPath || '').trim(),
          releaseDate: (body.releaseDate || '').trim(),
          voteAverage: Number(body.voteAverage) || 8.0,
          overview: (body.overview || '').trim(),
          quality: (body.quality || 'حصري 🔥').trim(),
          pinToHome: body.pinToHome !== false,
          servers: cleanServers,
          createdAt: existingIndex > -1 ? current.customMovies[existingIndex].createdAt : now,
          updatedAt: now
        };

        if (existingIndex > -1) {
          current.customMovies[existingIndex] = movieEntry;
        } else {
          current.customMovies.unshift(movieEntry);
        }

        current.lastUpdated = now;
        await put(BLOB_PATH, JSON.stringify(current), {
          access: 'public',
          token: process.env.BLOB_READ_WRITE_TOKEN,
          addRandomSuffix: false,
          allowOverwrite: true,
          cacheControlMaxAge: 0
        });

        return res.status(200).json({
          success: true,
          movie: movieEntry,
          customMovies: current.customMovies
        });
      }

      // 3. Delete Custom Movie
      if (action === 'delete_custom_movie') {
        const targetId = String(body.id || '').trim();
        const targetTmdbId = String(body.tmdbId || '').trim();
        if (!targetId && !targetTmdbId) {
          return res.status(400).json({ error: 'معرف الفيلم مطلوب للحذف' });
        }

        if (!Array.isArray(current.customMovies)) current.customMovies = [];
        current.customMovies = current.customMovies.filter(m => {
          if (targetId && m.id === targetId) return false;
          if (targetTmdbId && String(m.tmdbId) === targetTmdbId) return false;
          return true;
        });

        current.lastUpdated = now;
        await put(BLOB_PATH, JSON.stringify(current), {
          access: 'public',
          token: process.env.BLOB_READ_WRITE_TOKEN,
          addRandomSuffix: false,
          allowOverwrite: true,
          cacheControlMaxAge: 0
        });

        return res.status(200).json({
          success: true,
          customMovies: current.customMovies
        });
      }



      // -------------------------------------------------------------
      // UNIVERSAL TRACKING: Applies to BOTH Pageviews & Movie Streams
      // -------------------------------------------------------------

      // 1. Track Unique Visitor
      const vId = visitorId || sessionId || ('v_' + now.toString(36) + Math.random().toString(36).substring(2, 6));
      if (!Array.isArray(current.uniqueVisitorIds)) current.uniqueVisitorIds = [];
      if (!current.uniqueVisitorIds.includes(vId)) {
        current.uniqueVisitorIds.push(vId);
        if (current.uniqueVisitorIds.length > 5000) {
          current.uniqueVisitorIds = current.uniqueVisitorIds.slice(-5000);
        }
      }
      current.uniqueVisitorsCount = Math.max(current.uniqueVisitorIds.length, 1);

      // 2. Track Device Breakdown
      if (!current.deviceCounts) current.deviceCounts = { Mobile: 0, Desktop: 0, Tablet: 0 };
      current.deviceCounts[clientDevice] = (Number(current.deviceCounts[clientDevice]) || 0) + 1;

      // 3. Track Browser Breakdown
      if (!current.browserCounts) current.browserCounts = {};
      current.browserCounts[clientBrowser] = (Number(current.browserCounts[clientBrowser]) || 0) + 1;

      // 4. Ensure Daily Traffic Structure exists
      if (!Array.isArray(current.dailyTraffic) || current.dailyTraffic.length === 0) {
        current.dailyTraffic = DAYS_ORDER.map(d => ({ day: d, visits: 0, streams: 0 }));
      }
      const dayItem = current.dailyTraffic.find(d => d.day === today);

      // 5. Action Specific Logic: Pageview
      if (action === 'pageview') {
        current.totalVisits = (Number(current.totalVisits) || 0) + 1;
        if (dayItem) {
          dayItem.visits = (Number(dayItem.visits) || 0) + 1;
        }

        const label = path === '/' ? 'تصفح الصفحة الرئيسية' : `زيارة: ${path || '/'}`;
        const newEvent = {
          id: 'ev_' + now.toString(36) + Math.random().toString(36).substring(2, 5),
          type: 'page_view',
          label,
          device: clientDevice,
          browser: clientBrowser,
          os,
          time: 'الآن',
          path: path || '/',
          timestamp: now,
        };
        current.recentEvents = [newEvent, ...(Array.isArray(current.recentEvents) ? current.recentEvents : [])].slice(0, 30);
      }

      // 6. Action Specific Logic: Movie Stream
      if (action === 'stream') {
        current.totalStreams = (Number(current.totalStreams) || 0) + 1;
        // A stream is always a visit as well!
        current.totalVisits = Math.max((Number(current.totalVisits) || 0) + 1, current.totalStreams);

        if (dayItem) {
          dayItem.streams = (Number(dayItem.streams) || 0) + 1;
          dayItem.visits = Math.max((Number(dayItem.visits) || 0) + 1, dayItem.streams);
        }

        if (movie && (movie.id || movie.title)) {
          const title = movie.title || movie.original_title || 'فيلم بدون عنوان';
          if (!Array.isArray(current.topMovies)) current.topMovies = [];
          const idx = current.topMovies.findIndex(m => String(m.id) === String(movie.id));
          if (idx > -1) {
            current.topMovies[idx].streams = (Number(current.topMovies[idx].streams) || 0) + 1;
            current.topMovies[idx].server = server || 'primary';
          } else {
            current.topMovies.push({
              id: movie.id,
              title,
              streams: 1,
              rating: movie.vote_average ? Number(movie.vote_average).toFixed(1) : '8.0',
              server: server || 'primary',
            });
          }
          current.topMovies.sort((a, b) => (b.streams || 0) - (a.streams || 0));
          current.topMovies = current.topMovies.slice(0, 20);
        }

        const title = movie ? (movie.title || movie.original_title || 'فيلم') : 'فيلم';
        const newEvent = {
          id: 'ev_' + now.toString(36) + Math.random().toString(36).substring(2, 5),
          type: 'movie_stream',
          label: `بدء تشغيل فيلم: ${title}`,
          device: clientDevice,
          browser: clientBrowser,
          time: 'الآن',
          server: server || 'primary',
          timestamp: now,
        };
        current.recentEvents = [newEvent, ...(Array.isArray(current.recentEvents) ? current.recentEvents : [])].slice(0, 30);
      }

      // 7. Active Session Heartbeat
      if (sessionId) {
        if (!current.activeSessions) current.activeSessions = {};
        current.activeSessions[sessionId] = now;
      }

      // Prune active sessions older than 5 minutes
      let activeCount = 0;
      const pruned = {};
      if (current.activeSessions) {
        for (const [sId, time] of Object.entries(current.activeSessions)) {
          if (now - Number(time) < 300000) {
            pruned[sId] = time;
            activeCount++;
          }
        }
      }
      current.activeSessions = pruned;
      current.liveActiveCount = Math.max(activeCount, 1);
      current.lastUpdated = now;

      // Auto-heal before write
      const finalData = autoHealAnalytics(current);

      // Save back to Vercel Blob
      await put(BLOB_PATH, JSON.stringify(finalData), {
        access: 'public',
        token: process.env.BLOB_READ_WRITE_TOKEN,
        addRandomSuffix: false,
        allowOverwrite: true,
        cacheControlMaxAge: 0
      });

      return res.status(200).json(finalData);
    } catch (err) {
      console.error('Analytics API error:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  return res.status(405).json({ message: 'Method Not Allowed' });
}
