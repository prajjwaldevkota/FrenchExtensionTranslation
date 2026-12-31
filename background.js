// Background service worker - handles TTS, translation, history, and offscreen audio

// ── Persistent Cache ─────────────────────────────────────────────────────────
class SimpleCache {
    constructor(maxSize = 200, ttlMs = 2 * 60 * 60 * 1000) {
        this.maxSize = maxSize;
        this.ttlMs = ttlMs;
        this.cache = new Map();
    }

    get(key) {
        const entry = this.cache.get(key);
        if (!entry) return null;
        if (Date.now() - entry.timestamp > this.ttlMs) {
            this.cache.delete(key);
            return null;
        }
        // Move to end (LRU)
        this.cache.delete(key);
        this.cache.set(key, entry);
        return entry.value;
    }

    set(key, value) {
        if (this.cache.size >= this.maxSize) {
            const oldest = this.cache.keys().next().value;
            this.cache.delete(oldest);
        }
        this.cache.set(key, { value, timestamp: Date.now() });
    }

    // Export items for storage serialization
    toJSON() {
        const out = [];
        for (const [key, entry] of this.cache.entries()) {
            if (Date.now() - entry.timestamp <= this.ttlMs) {
                out.push([key, entry]);
            }
        }
        return out.slice(-100); // store top 100
    }

    // Restore items from storage
    fromJSON(entries) {
        if (!Array.isArray(entries)) return;
        const now = Date.now();
        for (const [key, entry] of entries) {
            if (entry && now - entry.timestamp <= this.ttlMs) {
                this.cache.set(key, entry);
            }
        }
    }
}

const ttsCache = new SimpleCache(200, 2 * 60 * 60 * 1000); // 2 hours
const translationCache = new SimpleCache(300, 2 * 60 * 60 * 1000); // 2 hours

// Restore cache from chrome.storage.local on worker startup
chrome.storage.local.get(['ttsCacheData', 'transCacheData'], (res) => {
    if (res.ttsCacheData) ttsCache.fromJSON(res.ttsCacheData);
    if (res.transCacheData) translationCache.fromJSON(res.transCacheData);
    console.log('Restored cache from storage. TTS entries:', ttsCache.cache.size, 'Translation entries:', translationCache.cache.size);
});

let saveTimer = null;
function persistCaches() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        chrome.storage.local.set({
            ttsCacheData: ttsCache.toJSON(),
            transCacheData: translationCache.toJSON()
        }).catch(() => { });
    }, 1500);
}

// In-flight deduplication
const inflightRequests = new Map();

// Rate limiter — small safety gap (250ms) to prevent accidental burst flood
const rateLimiter = {
    lastCallTime: 0,
    minGapMs: 250,

    async waitForSlot() {
        const now = Date.now();
        const elapsed = now - this.lastCallTime;
        if (elapsed < this.minGapMs) {
            await new Promise(r => setTimeout(r, this.minGapMs - elapsed));
        }
        this.lastCallTime = Date.now();
    }
};

// Per-provider 429 Cooldown Tracker
// Prevents one rate-limited provider (e.g. Google on Cloudflare WARP) from blocking fallbacks
const providerCooldowns = new Map();

function createCooldownTracker(baseSec = 60, maxSec = 300) {
    return {
        until: 0,
        hits: 0,
        isActive() {
            return Date.now() < this.until;
        },
        trigger() {
            this.hits++;
            const waitSec = Math.min(maxSec, baseSec * Math.pow(2, this.hits - 1));
            this.until = Date.now() + waitSec * 1000;
            return waitSec;
        },
        reset() {
            this.hits = 0;
            this.until = 0;
        }
    };
}

function getProviderCooldown(provider) {
    if (!providerCooldowns.has(provider)) {
        providerCooldowns.set(provider, createCooldownTracker(60, 300));
    }
    return providerCooldowns.get(provider);
}


// ── Offscreen Document Management ───────────────────────────────────────────

async function ensureOffscreenDocument() {
    try {
        const existingContexts = await chrome.runtime.getContexts({
            contextTypes: ['OFFSCREEN_DOCUMENT']
        });

        if (existingContexts.length === 0) {
            await chrome.offscreen.createDocument({
                url: 'offscreen.html',
                reasons: ['AUDIO_PLAYBACK'],
                justification: 'Play TTS audio for French pronunciation'
            });
            console.log('Offscreen document created');
        }
    } catch (e) {
        if (!e.message?.includes('already exists')) {
            console.warn('Offscreen creation error:', e.message);
        }
    }
}


// ── Message Router ──────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    // Ignore internal offscreen playback messages
    if (request.action === 'playAudioInOffscreen' ||
        request.action === 'stopAudioInOffscreen' ||
        request.action === 'audioPlaybackEnded') {
        return false;
    }

    if (request.action === 'getTTS') {
        handleTTS(request.text, request.slow, request.lang || 'fr')
            .then(result => sendResponse(result))
            .catch(err => {
                console.warn('TTS Error:', err.message);
                sendResponse({ error: err.message });
            });
        return true;
    } else if (request.action === 'translate') {
        handleTranslation(request.text, request.srcLang || 'fr', request.tgtLang || 'en')
            .then(result => sendResponse(result))
            .catch(err => {
                console.warn('Translation Error:', err.message);
                sendResponse({ error: err.message });
            });
        return true;
    } else if (request.action === 'stopAudio') {
        ensureOffscreenDocument()
            .then(() => chrome.runtime.sendMessage({ action: 'stopAudioInOffscreen' }))
            .catch(() => { });
        sendResponse({ success: true });
        return false;
    } else if (request.action === 'saveWord') {
        saveWordToHistory(request.word, request.translation)
            .then(() => sendResponse({ success: true }))
            .catch(() => sendResponse({ error: 'Failed to save' }));
        return true;
    } else if (request.action === 'clearHistory') {
        chrome.storage.sync.set({ history: [] })
            .then(() => sendResponse({ success: true }));
        return true;
    }

    return false;
});

// Keyboard shortcut toggle
chrome.commands.onCommand.addListener(async (command) => {
    if (command === 'toggle-extension') {
        const { enabled = true } = await chrome.storage.sync.get('enabled');
        await chrome.storage.sync.set({ enabled: !enabled });
        console.log('Extension toggled:', !enabled ? 'ON' : 'OFF');
    }
});


// ── Word History ────────────────────────────────────────────────────────────

async function saveWordToHistory(word, translation) {
    const { history = [] } = await chrome.storage.sync.get('history');
    const filtered = history.filter(h => h.word.toLowerCase() !== word.toLowerCase());
    filtered.unshift({
        word: word,
        translation: translation || '',
        timestamp: Date.now()
    });
    if (filtered.length > 20) filtered.length = 20;
    await chrome.storage.sync.set({ history: filtered });
}


// ── Translation with Multi-Provider Fallback (WARP / 429 Resilient) ─────────

async function handleTranslation(text, srcLang = 'fr', tgtLang = 'en') {
    const cleanText = text.trim();
    if (!cleanText) return { translated: '' };

    const cacheKey = `trans:${srcLang}:${tgtLang}:${cleanText.toLowerCase()}`;
    const cached = translationCache.get(cacheKey);
    if (cached !== null) {
        return cached;
    }

    if (inflightRequests.has(cacheKey)) {
        return await inflightRequests.get(cacheKey);
    }

    const promise = fetchTranslationWithFallback(cleanText, srcLang, tgtLang);
    inflightRequests.set(cacheKey, promise);

    try {
        const result = await promise;
        if (result?.translated) {
            translationCache.set(cacheKey, result);
            persistCaches();
        }
        return result;
    } finally {
        inflightRequests.delete(cacheKey);
    }
}

// Split long text into chunks (<= maxLen) along sentence/space boundaries for providers with query length limits
function chunkText(text, maxLen = 450) {
    if (text.length <= maxLen) return [text];
    const chunks = [];
    let remaining = text;

    while (remaining.length > maxLen) {
        let splitIdx = -1;
        // Prefer splitting at sentence end
        const slice = remaining.slice(0, maxLen);
        const sentenceEnd = Math.max(
            slice.lastIndexOf('. '),
            slice.lastIndexOf('! '),
            slice.lastIndexOf('? '),
            slice.lastIndexOf('\n')
        );
        if (sentenceEnd > maxLen * 0.4) {
            splitIdx = sentenceEnd + 1;
        } else {
            const lastSpace = slice.lastIndexOf(' ');
            splitIdx = lastSpace > 0 ? lastSpace : maxLen;
        }
        chunks.push(remaining.slice(0, splitIdx).trim());
        remaining = remaining.slice(splitIdx).trim();
    }
    if (remaining) chunks.push(remaining);
    return chunks;
}

async function fetchFromGoogleTranslate(text, srcLang, tgtLang) {
    const googleCd = getProviderCooldown('google-translate');
    if (googleCd.isActive()) {
        console.log('Google Translate in 429 cooldown — skipping straight to fallback provider');
        return null;
    }

    const encoded = encodeURIComponent(text);
    const endpoints = [
        {
            name: 'clients5 dict-chrome-ex',
            url: `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${srcLang}&tl=${tgtLang}&q=${encoded}`,
            parse: (data) => {
                if (Array.isArray(data) && typeof data[0] === 'string') return data[0];
                if (Array.isArray(data) && Array.isArray(data[0])) {
                    return data[0].map(s => s[0]).filter(Boolean).join('');
                }
                return null;
            }
        },
        {
            name: 'googleapis gtx',
            url: `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${srcLang}&tl=${tgtLang}&dt=t&q=${encoded}`,
            parse: (data) => data[0]?.map(s => s[0]).filter(Boolean).join('') || null
        },
        {
            name: 'googleapis dict-chrome-ex',
            url: `https://translate.googleapis.com/translate_a/single?client=dict-chrome-ex&sl=${srcLang}&tl=${tgtLang}&dt=t&q=${encoded}`,
            parse: (data) => data[0]?.map(s => s[0]).filter(Boolean).join('') || null
        }
    ];

    for (const ep of endpoints) {
        try {
            await rateLimiter.waitForSlot();

            // credentials: 'omit' prevents Chrome from attaching flagged Google cookies
            const res = await fetch(ep.url, {
                method: 'GET',
                credentials: 'omit',
                cache: 'no-store'
            });

            if (res.status === 429) {
                // Shared IP (e.g. Cloudflare WARP) is rate-limited by Google.
                // Immediately put Google in cooldown and switch to a non-Google provider instead of hammering Google.
                const waitSec = googleCd.trigger();
                console.warn(`Google Translate (${ep.name}) returned 429 — cooling down Google for ${waitSec}s and falling back`);
                return null;
            }

            if (!res.ok) {
                console.warn(`Google Translate (${ep.name}) returned HTTP ${res.status}`);
                continue;
            }

            const json = await res.json();
            const translated = ep.parse(json);
            if (translated) {
                googleCd.reset();
                return { translated, provider: 'google' };
            }
        } catch (e) {
            console.warn(`Google Translate (${ep.name}) failed:`, e.message);
        }
    }

    return null;
}

async function fetchFromMyMemory(text, srcLang, tgtLang) {
    const mmCd = getProviderCooldown('mymemory');
    if (mmCd.isActive()) return null;

    const chunks = chunkText(text, 450);
    const translatedParts = [];

    for (const chunk of chunks) {
        try {
            await rateLimiter.waitForSlot();
            const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=${encodeURIComponent(srcLang)}|${encodeURIComponent(tgtLang)}`;
            const res = await fetch(url, {
                method: 'GET',
                credentials: 'omit',
                cache: 'no-store'
            });

            if (res.status === 429) {
                mmCd.trigger();
                return null;
            }
            if (!res.ok) return null;

            const data = await res.json();
            if (data.quotaFinished || data.responseStatus !== 200) {
                mmCd.trigger();
                return null;
            }

            const part = data.responseData?.translatedText;
            if (!part || part.toUpperCase().includes('MYMEMORY WARNING')) {
                mmCd.trigger();
                return null;
            }

            translatedParts.push(part);
        } catch (e) {
            console.warn('MyMemory translation failed:', e.message);
            return null;
        }
    }

    if (translatedParts.length === chunks.length) {
        mmCd.reset();
        return { translated: translatedParts.join(' '), provider: 'mymemory' };
    }
    return null;
}

async function fetchFromChromeTranslator(text, srcLang, tgtLang) {
    try {
        if (typeof self.Translator === 'undefined' || typeof self.Translator.create !== 'function') {
            return null;
        }
        const availability = await self.Translator.availability({
            sourceLanguage: srcLang,
            targetLanguage: tgtLang
        });
        if (availability === 'unavailable') return null;

        const translator = await self.Translator.create({
            sourceLanguage: srcLang,
            targetLanguage: tgtLang
        });
        const translated = await translator.translate(text);
        if (translated) {
            return { translated, provider: 'chrome-ondevice' };
        }
    } catch (e) {
        console.warn('Chrome on-device Translator unavailable:', e.message);
    }
    return null;
}

async function fetchTranslationWithFallback(text, srcLang, tgtLang) {
    // 1. Try Google Translate (skipped immediately if in 429 cooldown)
    const googleResult = await fetchFromGoogleTranslate(text, srcLang, tgtLang);
    if (googleResult?.translated) return googleResult;

    // 2. Fallback to MyMemory (independent of Google IP rate limits, works on Cloudflare WARP)
    const myMemoryResult = await fetchFromMyMemory(text, srcLang, tgtLang);
    if (myMemoryResult?.translated) return myMemoryResult;

    // 3. Fallback to Chrome's built-in on-device Translator API (if supported)
    const chromeResult = await fetchFromChromeTranslator(text, srcLang, tgtLang);
    if (chromeResult?.translated) return chromeResult;

    throw new Error('All translation providers failed or are rate-limited');
}


// ── TTS with Multi-Endpoint Fallback & Cookie Omission ──────────────────────

async function handleTTS(text, slow, lang = 'fr') {
    const cleanText = text.trim();
    if (!cleanText) return { success: false, error: 'Empty text' };

    const cacheKey = `tts:${lang}:${slow ? 'slow' : 'normal'}:${cleanText.toLowerCase()}`;
    let dataUrl = ttsCache.get(cacheKey);

    if (!dataUrl) {
        if (inflightRequests.has(cacheKey)) {
            dataUrl = await inflightRequests.get(cacheKey);
        } else {
            const promise = fetchAudioWithRetry(cleanText, slow, lang);
            inflightRequests.set(cacheKey, promise);
            try {
                dataUrl = await promise;
                if (dataUrl) {
                    ttsCache.set(cacheKey, dataUrl);
                    persistCaches();
                }
            } finally {
                inflightRequests.delete(cacheKey);
            }
        }
    }

    if (dataUrl) {
        await ensureOffscreenDocument();
        try {
            await chrome.runtime.sendMessage({ action: 'playAudioInOffscreen', dataUrl });
        } catch (e) {
            console.warn('Offscreen playback retry:', e.message);
            await ensureOffscreenDocument();
            await chrome.runtime.sendMessage({ action: 'playAudioInOffscreen', dataUrl });
        }
        return { success: true, dataUrl };
    }

    return { success: false, error: 'No audio data' };
}

async function fetchAudioWithRetry(text, slow, lang = 'fr') {
    const ttsCd = getProviderCooldown('google-tts');
    if (ttsCd.isActive()) {
        throw new Error('Google TTS in 429 cooldown');
    }

    let ttsText = text;
    if (ttsText.length > 200) {
        ttsText = ttsText.substring(0, 200);
        const lastSpace = ttsText.lastIndexOf(' ');
        if (lastSpace > 100) ttsText = ttsText.substring(0, lastSpace);
    }

    const encoded = encodeURIComponent(ttsText);
    const speed = slow ? '0.24' : '1';

    const endpoints = [
        {
            name: 'clients5 dict-chrome-ex',
            url: `https://clients5.google.com/translate_tts?ie=UTF-8&tl=${lang}&client=dict-chrome-ex&ttsspeed=${speed}&q=${encoded}`
        },
        {
            name: 'google.com tw-ob',
            url: `https://translate.google.com/translate_tts?ie=UTF-8&tl=${lang}&client=tw-ob&ttsspeed=${speed}&q=${encoded}`
        },
        {
            name: 'googleapis dict-chrome-ex',
            url: `https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=${lang}&client=dict-chrome-ex&ttsspeed=${speed}&q=${encoded}`
        },
        {
            name: 'google.com gtx',
            url: `https://translate.google.com/translate_tts?ie=UTF-8&tl=${lang}&client=gtx&ttsspeed=${speed}&q=${encoded}`
        }
    ];

    let lastError = null;

    for (let i = 0; i < endpoints.length; i++) {
        const ep = endpoints[i];
        try {
            await rateLimiter.waitForSlot();

            const res = await fetch(ep.url, {
                method: 'GET',
                credentials: 'omit',
                cache: 'no-store'
            });

            if (res.status === 429) {
                const waitSec = ttsCd.trigger();
                console.warn(`TTS endpoint ${ep.name} returned 429 — cooling down Google TTS for ${waitSec}s`);
                throw new Error('TTS rate limited (429)');
            }

            if (!res.ok) {
                console.warn(`TTS endpoint ${ep.name} returned HTTP ${res.status}, trying next...`);
                continue;
            }

            const arrayBuffer = await res.arrayBuffer();
            if (arrayBuffer.byteLength < 100) {
                continue;
            }

            ttsCd.reset();

            // Convert arrayBuffer to base64 Data URL
            const bytes = new Uint8Array(arrayBuffer);
            let binary = '';
            for (let j = 0; j < bytes.byteLength; j++) {
                binary += String.fromCharCode(bytes[j]);
            }
            const base64 = btoa(binary);
            return `data:audio/mpeg;base64,${base64}`;

        } catch (e) {
            lastError = e;
            console.warn(`TTS endpoint ${ep.name} failed:`, e.message);
            if (e.message?.includes('429')) break;
        }
    }

    throw lastError || new Error('All TTS endpoints failed');
}
