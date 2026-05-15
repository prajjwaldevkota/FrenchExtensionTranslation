// Background service worker - handles TTS requests, toggle, and word history

async function ensureOffscreenDocument() {
    // Always check if the offscreen document actually exists — Chrome may close it
    // after ~30s of inactivity, so we can't rely on a cached boolean.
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
        // If creation fails because one already exists, that's fine
        if (!e.message?.includes('already exists')) {
            console.log('Offscreen creation error:', e.message);
            throw e;
        }
    }
}

// Handle keyboard shortcut
chrome.commands.onCommand.addListener(async (command) => {
    if (command === 'toggle-extension') {
        const { enabled = true } = await chrome.storage.sync.get('enabled');
        const newState = !enabled;
        await chrome.storage.sync.set({ enabled: newState });
        console.log('Extension toggled:', newState ? 'ON' : 'OFF');
    }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getTTS') {
        handleTTS(request.text, request.slow)
            .then(result => sendResponse(result))
            .catch(err => {
                console.log('TTS Error:', err.message);
                sendResponse({ error: err.message });
            });
        return true;
    } else if (request.action === 'stopAudio') {
        // Ensure offscreen doc exists before telling it to stop
        ensureOffscreenDocument()
            .then(() => chrome.runtime.sendMessage({ action: 'stopAudioInOffscreen' }))
            .catch(() => { });
        sendResponse({ success: true });
        return true;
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
});

async function saveWordToHistory(word, translation) {
    const { history = [] } = await chrome.storage.sync.get('history');

    // Don't add duplicates (same word within last 20)
    const filtered = history.filter(h => h.word.toLowerCase() !== word.toLowerCase());

    // Prepend new word and cap at 20
    filtered.unshift({
        word: word,
        translation: translation || '',
        timestamp: Date.now()
    });

    if (filtered.length > 20) filtered.length = 20;

    await chrome.storage.sync.set({ history: filtered });
}

async function handleTTS(text, slow) {
    const dataUrl = await fetchAudioWithRetry(text, slow);

    await ensureOffscreenDocument();

    // Send play command to offscreen document with a dedicated action name
    // to avoid the background script's own listener catching it
    try {
        await chrome.runtime.sendMessage({ action: 'playAudioInOffscreen', dataUrl });
    } catch (e) {
        // Offscreen doc may have been closed between the check and the message
        // Recreate and retry once
        console.log('Offscreen message failed, retrying:', e.message);
        await ensureOffscreenDocument();
        await chrome.runtime.sendMessage({ action: 'playAudioInOffscreen', dataUrl });
    }

    return { success: true };
}

async function fetchAudioWithRetry(text, slow, retries = 2) {
    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            return await fetchAudio(text, slow);
        } catch (e) {
            if (attempt === retries) throw e;
            console.log(`TTS attempt ${attempt + 1} failed, retrying...`);
            // Brief delay before retry
            await new Promise(r => setTimeout(r, 300));
        }
    }
}

async function fetchAudio(text, slow) {
    let ttsText = text;
    if (ttsText.length > 200) {
        ttsText = ttsText.substring(0, 200);
        const lastSpace = ttsText.lastIndexOf(' ');
        if (lastSpace > 100) ttsText = ttsText.substring(0, lastSpace);
    }

    const encoded = encodeURIComponent(ttsText);
    const speed = slow ? '0.24' : '1';

    const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=fr&client=tw-ob&ttsspeed=${speed}&q=${encoded}`;

    try {
        console.log('Fetching TTS from Google Translate...');
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(`Google TTS returned: ${response.status}`);
        }

        const arrayBuffer = await response.arrayBuffer();
        console.log('TTS buffer size:', arrayBuffer.byteLength);

        if (arrayBuffer.byteLength < 100) {
            throw new Error('TTS response too small');
        }

        const bytes = new Uint8Array(arrayBuffer);
        let binary = '';
        for (let j = 0; j < bytes.byteLength; j++) {
            binary += String.fromCharCode(bytes[j]);
        }
        const base64 = btoa(binary);
        const dataUrl = `data:audio/mpeg;base64,${base64}`;

        console.log('Success! Data URL length:', dataUrl.length);
        return dataUrl;

    } catch (e) {
        console.log('Google TTS error:', e.message);
        throw new Error('TTS failed: ' + e.message);
    }
}
