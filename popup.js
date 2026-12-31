// French Pronunciation Helper - Popup
let speakingTimeout = null;
let currentText = '';

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function renderPronunciationBreakdown(container, text, compact = false) {
    if (!container) return;
    if (!window.FrenchPronunciation || !text || !text.trim()) {
        container.innerHTML = '';
        if (compact) container.style.display = 'none';
        return;
    }

    const analysis = window.FrenchPronunciation.analyze(text);
    if (!analysis.words.length) {
        container.innerHTML = '';
        if (compact) container.style.display = 'none';
        return;
    }

    const wordsHtml = analysis.words.map(w => {
        const sylsHtml = w.syllables.map((s, idx) => {
            const cls = s.stressed ? 'pron-syl stressed' : 'pron-syl';
            const dot = idx < w.syllables.length - 1 ? '<span class="pron-dot">·</span>' : '';
            return `<span class="${cls}">${escapeHtml(s.text)}</span>${dot}`;
        }).join('');
        return `<span class="pron-word" data-word="${escapeHtml(w.word)}" title="Click to hear '${escapeHtml(w.word)}'">${sylsHtml}</span>`;
    }).join('');

    const suffix = analysis.truncated ? '<span class="pron-dot">…</span>' : '';

    if (compact) {
        container.innerHTML = `
            <div class="pron-label"><span>Sounds like</span></div>
            <div class="pron-syllables">${wordsHtml}${suffix}</div>
        `;
        container.style.display = 'block';
    } else {
        const tipsHtml = analysis.tips.length
            ? `<div class="pron-tips">${analysis.tips.map(t =>
                `<div class="pron-tip">💡 <strong>${escapeHtml(t.label)}:</strong> ${escapeHtml(t.text)}</div>`
            ).join('')}</div>`
            : '';

        container.innerHTML = `
            <div class="pron-box">
                <div class="pron-label">
                    <span>Sounds like</span>
                    <span style="font-size: 9px; opacity: 0.75;">bold = stressed</span>
                </div>
                <div class="pron-syllables">${wordsHtml}${suffix}</div>
                ${tipsHtml}
            </div>
        `;
    }

    // Allow clicking any word in the breakdown to hear that specific word
    container.querySelectorAll('.pron-word').forEach(el => {
        el.onclick = () => {
            const w = el.dataset.word;
            if (w) speak(w, false, 'fr');
        };
    });
}

function speakWithWebSpeech(text, slow, lang = 'fr') {
    if (!('speechSynthesis' in window)) {
        resetSpeakingUI();
        return;
    }
    try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang === 'fr' ? 'fr-FR' : 'en-US';
        utterance.rate = slow ? 0.65 : 0.95;

        const voices = window.speechSynthesis.getVoices();
        const prefix = lang === 'fr' ? 'fr' : 'en';
        const match = voices.find(v => v.lang.toLowerCase().startsWith(prefix));
        if (match) utterance.voice = match;

        utterance.onend = () => resetSpeakingUI();
        utterance.onerror = () => resetSpeakingUI();
        window.speechSynthesis.speak(utterance);
    } catch (e) {
        console.warn('Web Speech fallback error:', e.message);
        resetSpeakingUI();
    }
}

function resetSpeakingUI() {
    clearTimeout(speakingTimeout);
    speakingTimeout = null;
    const playBtn = document.getElementById('playBtn');
    const voiceBars = document.getElementById('voiceBars');
    if (playBtn) playBtn.classList.remove('speaking');
    if (voiceBars) voiceBars.style.display = 'none';
}

async function speak(text, slow, lang = 'fr') {
    resetSpeakingUI();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();

    const playBtn = document.getElementById('playBtn');
    const voiceBars = document.getElementById('voiceBars');

    if (playBtn) playBtn.classList.add('speaking');
    if (voiceBars) voiceBars.style.display = 'flex';

    // Safety fallback: reset UI after 6s in case playback event doesn't fire
    speakingTimeout = setTimeout(resetSpeakingUI, 6000);

    try {
        if (!chrome.runtime?.id) {
            speakWithWebSpeech(text, slow, lang);
            return;
        }

        const response = await chrome.runtime.sendMessage({
            action: 'getTTS',
            text: text,
            slow: slow,
            lang: lang
        });

        if (!response || response.error || response.success === false) {
            console.warn('TTS fallback to Web Speech:', response?.error);
            speakWithWebSpeech(text, slow, lang);
        }
    } catch (e) {
        console.warn('TTS fallback to Web Speech:', e.message);
        speakWithWebSpeech(text, slow, lang);
    }
}

// Reset speaking state when offscreen audio player finishes
chrome.runtime.onMessage.addListener((request) => {
    if (request.action === 'audioPlaybackEnded') {
        resetSpeakingUI();
    }
});

function loadHistory() {
    const historyList = document.getElementById('historyList');
    chrome.storage.sync.get('history', ({ history = [] }) => {
        if (history.length === 0) {
            historyList.innerHTML = '<li class="history-empty">No words looked up yet</li>';
            return;
        }

        historyList.innerHTML = history.map(h => `
            <li class="history-item" data-word="${h.word.replace(/"/g, '&quot;')}">
                <span class="history-word">${h.word}</span>
                <span class="history-trans">${h.translation ? '→ ' + h.translation : ''}</span>
            </li>
        `).join('');

        // Click on history item to look it up
        historyList.querySelectorAll('.history-item').forEach(item => {
            item.onclick = () => {
                const word = item.dataset.word;
                document.getElementById('wordInput').value = word;
                lookupWord(word);
            };
        });
    });
}

function lookupWord(t) {
    currentText = t;
    const card = document.getElementById('resultCard');
    const word = document.getElementById('resultWord');
    const phonetic = document.getElementById('resultPhonetic');
    const trans = document.getElementById('resultTranslation');

    word.textContent = t;
    renderPronunciationBreakdown(phonetic, t, false);
    trans.textContent = '...';
    card.style.display = 'block';

    chrome.runtime.sendMessage({
        action: 'translate',
        text: t,
        srcLang: 'fr',
        tgtLang: 'en'
    }).then(result => {
        const translated = result?.translated;
        trans.textContent = translated && translated.toLowerCase() !== t.toLowerCase() ? '→ ' + translated : '';
    }).catch(() => { trans.textContent = ''; });

    speak(t, false);
}

document.addEventListener('DOMContentLoaded', () => {
    // ── Pronunciation Tab Elements ──
    const input = document.getElementById('wordInput');
    const card = document.getElementById('resultCard');
    const playBtn = document.getElementById('playBtn');
    const slowBtn = document.getElementById('slowBtn');
    const enableToggle = document.getElementById('enableToggle');
    const autoPlayToggle = document.getElementById('autoPlayToggle');
    const clearHistoryBtn = document.getElementById('clearHistoryBtn');

    // ── Tab Elements ──
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabPanels = document.querySelectorAll('.tab-panel');

    // ── Translate Tab Elements ──
    const translateInput = document.getElementById('translateInput');
    const translateOutput = document.getElementById('translateOutput');
    const translatePron = document.getElementById('translatePron');
    const swapLangBtn = document.getElementById('swapLangBtn');
    const srcLangLabel = document.getElementById('srcLangLabel');
    const tgtLangLabel = document.getElementById('tgtLangLabel');
    const outputLangLabel = document.getElementById('outputLangLabel');
    const charCount = document.getElementById('charCount');
    const copyTransBtn = document.getElementById('copyTransBtn');
    const listenTransBtn = document.getElementById('listenTransBtn');

    let translateTimer = null;
    let srcLang = 'fr';   // source language code
    let tgtLang = 'en';   // target language code

    // ── Tab Switching ──
    tabBtns.forEach(btn => {
        btn.onclick = () => {
            const tab = btn.dataset.tab;
            tabBtns.forEach(b => b.classList.remove('active'));
            tabPanels.forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(tab === 'pronunciation' ? 'panelPronunciation' : 'panelTranslate').classList.add('active');

            // Save last active tab
            chrome.storage.sync.set({ lastTab: tab });

            // Focus the right input
            if (tab === 'pronunciation') input.focus();
            else translateInput.focus();
        };
    });

    // Hide result card initially
    card.style.display = 'none';

    // Load settings
    chrome.storage.sync.get(['enabled', 'autoPlay', 'lastTab', 'translateDir'], (result) => {
        enableToggle.checked = result.enabled !== false; // default true
        autoPlayToggle.checked = result.autoPlay === true; // default false

        // Restore last active tab
        if (result.lastTab === 'translate') {
            tabBtns.forEach(b => b.classList.remove('active'));
            tabPanels.forEach(p => p.classList.remove('active'));
            document.getElementById('tabTranslate').classList.add('active');
            document.getElementById('panelTranslate').classList.add('active');
            translateInput.focus();
        } else {
            input.focus();
        }

        // Restore translation direction
        if (result.translateDir === 'en-fr') {
            srcLang = 'en';
            tgtLang = 'fr';
            updateLangLabels();
        }
    });

    // Toggle enabled
    enableToggle.onchange = () => {
        chrome.storage.sync.set({ enabled: enableToggle.checked });
    };

    // Toggle auto-play
    autoPlayToggle.onchange = () => {
        chrome.storage.sync.set({ autoPlay: autoPlayToggle.checked });
    };

    // Search
    input.onkeypress = e => {
        if (e.key === 'Enter') {
            const t = input.value.trim();
            if (t) {
                currentText = t;
                lookupWord(t);
            }
        }
    };

    playBtn.onclick = () => {
        if (currentText) {
            if (playBtn.classList.contains('speaking')) {
                if ('speechSynthesis' in window) window.speechSynthesis.cancel();
                chrome.runtime.sendMessage({ action: 'stopAudio' });
                resetSpeakingUI();
            } else {
                speak(currentText, false);
            }
        }
    };

    slowBtn.onclick = () => {
        if (currentText) speak(currentText, true);
    };

    // Clear history
    clearHistoryBtn.onclick = () => {
        chrome.runtime.sendMessage({ action: 'clearHistory' }).then(() => {
            loadHistory();
        });
    };

    // Load history
    loadHistory();

    // Listen for history changes to refresh the list
    chrome.storage.onChanged.addListener((changes) => {
        if (changes.history) loadHistory();
    });

    // ── Translation Logic ──

    function updateLangLabels() {
        if (srcLang === 'fr') {
            srcLangLabel.innerHTML = '<span class="lang-flag">🇫🇷</span> French';
            tgtLangLabel.innerHTML = '<span class="lang-flag">🇬🇧</span> English';
            outputLangLabel.textContent = 'English';
        } else {
            srcLangLabel.innerHTML = '<span class="lang-flag">🇬🇧</span> English';
            tgtLangLabel.innerHTML = '<span class="lang-flag">🇫🇷</span> French';
            outputLangLabel.textContent = 'French';
        }
    }

    // Swap languages
    swapLangBtn.onclick = () => {
        const temp = srcLang;
        srcLang = tgtLang;
        tgtLang = temp;
        updateLangLabels();
        chrome.storage.sync.set({ translateDir: `${srcLang}-${tgtLang}` });

        // Swap input/output text too if there's content
        const currentOutput = translateOutput.textContent;
        const currentInput = translateInput.value.trim();
        if (currentOutput && !translateOutput.classList.contains('placeholder') && !translateOutput.classList.contains('loading')) {
            translateInput.value = currentOutput;
            charCount.textContent = `${currentOutput.length} / 5000`;
            doTranslate(currentOutput);
        }
    };

    // Character counter + auto-translate on input
    translateInput.addEventListener('input', () => {
        const len = translateInput.value.length;
        charCount.textContent = `${len} / 5000`;

        clearTimeout(translateTimer);
        const text = translateInput.value.trim();
        if (!text) {
            translateOutput.textContent = 'Translation will appear here...';
            translateOutput.className = 'translate-output placeholder';
            if (translatePron) {
                translatePron.innerHTML = '';
                translatePron.style.display = 'none';
            }
            return;
        }

        // Debounce: translate after 400ms of no typing
        translateTimer = setTimeout(() => doTranslate(text), 400);
    });

    // Also translate on Enter (immediate)
    translateInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            clearTimeout(translateTimer);
            const text = translateInput.value.trim();
            if (text) doTranslate(text);
        }
    });

    function doTranslate(text) {
        translateOutput.textContent = 'Translating...';
        translateOutput.className = 'translate-output loading';
        if (translatePron) {
            translatePron.innerHTML = '';
            translatePron.style.display = 'none';
        }

        chrome.runtime.sendMessage({
            action: 'translate',
            text: text,
            srcLang: srcLang,
            tgtLang: tgtLang
        }).then(result => {
            const translated = result?.translated;
            if (translated) {
                translateOutput.textContent = translated;
                translateOutput.className = 'translate-output';
                // Show Google-style pronunciation breakdown when output is French
                if (tgtLang === 'fr') {
                    renderPronunciationBreakdown(translatePron, translated, true);
                }
            } else if (result?.error) {
                translateOutput.textContent = 'Translation error — please retry';
                translateOutput.className = 'translate-output placeholder';
            } else {
                translateOutput.textContent = 'No translation found';
                translateOutput.className = 'translate-output placeholder';
            }
        }).catch(() => {
            translateOutput.textContent = 'Translation failed — check your connection';
            translateOutput.className = 'translate-output placeholder';
        });
    }

    // Copy translation
    copyTransBtn.onclick = () => {
        const text = translateOutput.textContent;
        if (!text || translateOutput.classList.contains('placeholder')) return;

        navigator.clipboard.writeText(text).then(() => {
            copyTransBtn.classList.add('copied');
            copyTransBtn.textContent = '✓';
            setTimeout(() => {
                copyTransBtn.classList.remove('copied');
                copyTransBtn.textContent = '📋';
            }, 1500);
        });
    };

    // Listen to translation
    listenTransBtn.onclick = () => {
        const text = translateOutput.textContent;
        if (!text || translateOutput.classList.contains('placeholder') || translateOutput.classList.contains('loading')) return;
        speak(text, false, tgtLang);
    };
});
