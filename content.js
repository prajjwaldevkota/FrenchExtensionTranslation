// French Pronunciation Helper - Content Script
(function () {
    let tooltip = null;
    let enabled = true;
    let autoPlay = false;
    let debounceTimer = null;

    // Load settings from storage
    chrome.storage.sync.get(['enabled', 'autoPlay'], (result) => {
        enabled = result.enabled !== false; // default true
        autoPlay = result.autoPlay === true; // default false
    });

    // Listen for setting changes in real-time
    chrome.storage.onChanged.addListener((changes) => {
        if (changes.enabled) enabled = changes.enabled.newValue;
        if (changes.autoPlay) autoPlay = changes.autoPlay.newValue;
    });

    function resetButtons() {
        const playBtn = document.getElementById('fph-play');
        const slowBtn = document.getElementById('fph-slow');
        if (playBtn) {
            playBtn.textContent = '▶ Play';
            playBtn.style.background = '#4287f5';
            playBtn.style.animation = '';
        }
        if (slowBtn) {
            slowBtn.textContent = '🐢 Slow';
            slowBtn.style.background = '#2a2a3e';
            slowBtn.style.animation = '';
        }
    }

    chrome.runtime.onMessage.addListener((request) => {
        if (request.action === 'audioPlaybackEnded') {
            resetButtons();
        }
    });

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function speakWithWebSpeech(text, slow) {
        if (!('speechSynthesis' in window)) {
            resetButtons();
            return;
        }
        try {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = 'fr-FR';
            utterance.rate = slow ? 0.65 : 0.95;
            const voices = window.speechSynthesis.getVoices();
            const frVoice = voices.find(v => v.lang.toLowerCase().startsWith('fr'));
            if (frVoice) utterance.voice = frVoice;
            utterance.onend = () => resetButtons();
            utterance.onerror = () => resetButtons();
            window.speechSynthesis.speak(utterance);
        } catch (e) {
            console.log('Web Speech fallback error:', e.message);
            resetButtons();
        }
    }

    async function speak(text, slow) {
        try {
            if ('speechSynthesis' in window) window.speechSynthesis.cancel();

            if (!chrome.runtime?.id) {
                speakWithWebSpeech(text, slow);
                return;
            }

            // Stop any currently playing audio and wait for it to complete
            try {
                await chrome.runtime.sendMessage({ action: 'stopAudio' });
            } catch (e) {
                // Ignore
            }

            await new Promise(r => setTimeout(r, 50));

            // Show playing state on buttons
            const playBtn = document.getElementById('fph-play');
            const slowBtn = document.getElementById('fph-slow');
            if (playBtn) {
                playBtn.textContent = slow ? '▶ Play' : '⏹ Playing...';
                playBtn.style.background = slow ? '#4287f5' : '#2563eb';
                playBtn.style.animation = slow ? '' : 'fph-pulse 1.5s infinite';
            }
            if (slowBtn) {
                slowBtn.textContent = slow ? '⏹ Playing...' : '🐢 Slow';
                slowBtn.style.animation = slow ? 'fph-pulse 1.5s infinite' : '';
            }

            // Request TTS - audio playback happens in offscreen document
            const response = await chrome.runtime.sendMessage({
                action: 'getTTS',
                text: text,
                slow: slow
            });

            if (!response || response.error || response.success === false) {
                console.log('TTS fallback to Web Speech:', response?.error);
                speakWithWebSpeech(text, slow);
                return;
            }

            // Safety timeout: reset button state if audio finishes without event
            setTimeout(resetButtons, 5000);

        } catch (e) {
            console.log('TTS fallback to Web Speech:', e.message);
            speakWithWebSpeech(text, slow);
        }
    }

    function hideTooltip() {
        if (tooltip) tooltip.style.display = 'none';
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
        chrome.runtime.sendMessage({ action: 'stopAudio' }).catch(() => { });
    }

    function renderTooltipBreakdown(container, text) {
        if (!container) return;
        if (!window.FrenchPronunciation || !text) {
            container.style.display = 'none';
            container.innerHTML = '';
            return;
        }
        const analysis = window.FrenchPronunciation.analyze(text);
        if (!analysis.words.length) {
            container.style.display = 'none';
            container.innerHTML = '';
            return;
        }

        const wordsHtml = analysis.words.map(w => {
            const sylsHtml = w.syllables.map((s, idx) => {
                const cls = s.stressed ? 'fph-syl fph-syl-stressed' : 'fph-syl';
                const dot = idx < w.syllables.length - 1 ? '<span class="fph-dot">·</span>' : '';
                return `<span class="${cls}">${escapeHtml(s.text)}</span>${dot}`;
            }).join('');
            return `<span class="fph-pron-word" data-word="${escapeHtml(w.word)}" title="Click to hear '${escapeHtml(w.word)}'">${sylsHtml}</span>`;
        }).join('');

        const suffix = analysis.truncated ? '<span class="fph-dot">…</span>' : '';
        const tipsHtml = analysis.tips.length
            ? `<div class="fph-tips">${analysis.tips.map(t =>
                `<div class="fph-tip">💡 <strong>${escapeHtml(t.label)}:</strong> ${escapeHtml(t.text)}</div>`
            ).join('')}</div>`
            : '';

        container.innerHTML = `
            <div class="fph-pron-header">
                <span>SOUNDS LIKE</span>
                <span>bold = stressed</span>
            </div>
            <div class="fph-pron-syllables">${wordsHtml}${suffix}</div>
            ${tipsHtml}
        `;
        container.style.display = 'block';

        container.querySelectorAll('.fph-pron-word').forEach(el => {
            el.onclick = (ev) => {
                ev.stopPropagation();
                const w = el.dataset.word;
                if (w) speak(w, false);
            };
        });
    }

    function showTooltip(x, y, text) {
        if (!tooltip) {
            tooltip = document.createElement('div');
            tooltip.id = 'french-helper-tooltip';

            // Inject keyframe animation for pulse effect
            const styleEl = document.createElement('style');
            styleEl.textContent = `
                @keyframes fph-pulse {
                    0%, 100% { opacity: 1; }
                    50% { opacity: 0.6; }
                }
                @keyframes fph-wave {
                    0%, 100% { height: 4px; }
                    50% { height: 14px; }
                }
                #french-helper-tooltip .fph-bars {
                    display: none;
                    gap: 2px;
                    height: 16px;
                    align-items: center;
                    margin-left: 8px;
                }
                #french-helper-tooltip .fph-bars.active {
                    display: inline-flex;
                }
                #french-helper-tooltip .fph-bar {
                    width: 3px;
                    background: #4287f5;
                    border-radius: 2px;
                    animation: fph-wave 0.8s infinite;
                }
                #french-helper-tooltip .fph-bar:nth-child(2) { animation-delay: 0.15s; }
                #french-helper-tooltip .fph-bar:nth-child(3) { animation-delay: 0.3s; }
                #french-helper-tooltip .fph-bar:nth-child(4) { animation-delay: 0.45s; }
                #french-helper-tooltip #fph-breakdown {
                    background: rgba(15, 23, 42, 0.72);
                    border: 1px solid rgba(56, 189, 248, 0.25);
                    border-radius: 10px;
                    padding: 9px 11px;
                    margin: 6px 0 12px 0;
                }
                #french-helper-tooltip .fph-pron-header {
                    display: flex;
                    justify-content: space-between;
                    font-size: 9px;
                    letter-spacing: 0.08em;
                    color: #94a3b8;
                    margin-bottom: 5px;
                }
                #french-helper-tooltip .fph-pron-syllables {
                    display: flex;
                    flex-wrap: wrap;
                    align-items: baseline;
                    gap: 5px 11px;
                    font-size: 16px;
                    line-height: 1.45;
                }
                #french-helper-tooltip .fph-pron-word {
                    display: inline-flex;
                    align-items: baseline;
                    gap: 3px;
                    cursor: pointer;
                    padding: 1px 4px;
                    margin: -1px -4px;
                    border-radius: 5px;
                    transition: background 0.15s;
                }
                #french-helper-tooltip .fph-pron-word:hover {
                    background: rgba(56, 189, 248, 0.16);
                }
                #french-helper-tooltip .fph-syl {
                    color: #cbd5e1;
                    font-weight: 400;
                }
                #french-helper-tooltip .fph-syl-stressed {
                    color: #38bdf8;
                    font-weight: 700;
                    border-bottom: 2px solid rgba(56, 189, 248, 0.55);
                    padding-bottom: 1px;
                }
                #french-helper-tooltip .fph-dot {
                    color: #64748b;
                    font-weight: 700;
                    user-select: none;
                }
                #french-helper-tooltip .fph-tips {
                    margin-top: 7px;
                    padding-top: 7px;
                    border-top: 1px solid rgba(255, 255, 255, 0.08);
                    display: flex;
                    flex-direction: column;
                    gap: 3px;
                }
                #french-helper-tooltip .fph-tip {
                    font-size: 11px;
                    color: #94a3b8;
                    line-height: 1.35;
                }
                #french-helper-tooltip .fph-tip strong {
                    color: #e2e8f0;
                    font-weight: 600;
                }
            `;
            document.head.appendChild(styleEl);

            Object.assign(tooltip.style, {
                position: 'fixed',
                zIndex: '2147483647',
                background: '#1e1e2e',
                border: '2px solid #4287f5',
                borderRadius: '12px',
                padding: '16px',
                minWidth: '220px',
                maxWidth: '380px',
                fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
                boxShadow: '0 10px 40px rgba(0,0,0,0.7)',
                display: 'block'
            });

            tooltip.innerHTML = `
        <div style="height:4px;background:linear-gradient(90deg,#0055a4 33%,#fff 33%,#fff 66%,#ef4135 66%);border-radius:10px 10px 0 0;position:absolute;top:0;left:0;right:0;"></div>
        <button id="fph-close" style="position:absolute;top:8px;right:12px;background:none;border:none;color:#888;font-size:22px;cursor:pointer;">×</button>
        <div id="fph-word" style="color:#ffffff;font-size:20px;font-weight:700;margin:8px 24px 6px 0;line-height:1.35;word-break:break-word;"></div>
        <div id="fph-breakdown" style="display:none;"></div>
        <div id="fph-trans" style="color:#99bbdd;font-size:15px;margin-bottom:14px;min-height:22px;"></div>
        <div style="display:flex;gap:10px;">
          <button id="fph-play" style="flex:1;padding:12px;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;background:#4287f5;color:#fff;transition:all 0.2s;">▶ Play</button>
          <button id="fph-slow" style="flex:1;padding:12px;border:1px solid #555;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;background:#2a2a3e;color:#fff;transition:all 0.2s;">🐢 Slow</button>
        </div>
      `;

            document.body.appendChild(tooltip);

            document.getElementById('fph-close').onclick = hideTooltip;
            document.getElementById('fph-play').onclick = () => {
                const playBtn = document.getElementById('fph-play');
                if (playBtn && playBtn.textContent.includes('Playing')) {
                    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
                    chrome.runtime.sendMessage({ action: 'stopAudio' }).catch(() => { });
                    resetButtons();
                } else {
                    speak(document.getElementById('fph-word').textContent, false);
                }
            };
            document.getElementById('fph-slow').onclick = () => speak(document.getElementById('fph-word').textContent, true);
        }

        document.getElementById('fph-word').textContent = text;
        renderTooltipBreakdown(document.getElementById('fph-breakdown'), text);
        document.getElementById('fph-trans').textContent = '...';

        // Smart positioning — avoid clipping off screen edges
        const tooltipWidth = 380;
        const tooltipHeight = 250;
        const margin = 12;
        const vw = window.innerWidth;
        const vh = window.innerHeight;

        let posX = x + margin;
        let posY = y + margin;

        // If too close to right edge, position to the left of cursor
        if (posX + tooltipWidth > vw - margin) {
            posX = Math.max(margin, x - tooltipWidth - margin);
        }
        // If too close to bottom edge, position above cursor
        if (posY + tooltipHeight > vh - margin) {
            posY = Math.max(margin, y - tooltipHeight - margin);
        }

        tooltip.style.display = 'block';
        tooltip.style.left = posX + 'px';
        tooltip.style.top = posY + 'px';

        chrome.runtime.sendMessage({
            action: 'translate',
            text: text,
            srcLang: 'fr',
            tgtLang: 'en'
        }).then(result => {
            const t = result?.translated;
            const translation = t && t.toLowerCase() !== text.toLowerCase() ? t : '';
            document.getElementById('fph-trans').textContent = translation ? '→ ' + translation : '';

            // Save to history
            chrome.runtime.sendMessage({
                action: 'saveWord',
                word: text,
                translation: translation
            }).catch(() => { });
        }).catch(() => { });

        // Auto-play if enabled
        if (autoPlay) {
            setTimeout(() => speak(text, false), 300);
        }
    }

    // Detect if text is likely French using a scoring system
    // Returns true only when confidence is high enough to avoid English false positives
    function detectFrench(text) {
        const lower = text.toLowerCase().trim();
        if (!lower) return false;

        let score = 0;
        const words = lower.split(/\s+/);
        const wordCount = words.length;

        // French-specific accented characters — very strong signal (+3)
        const frenchAccents = /[àâæçéèêëîïôœùûüÿ]/;
        if (frenchAccents.test(lower)) score += 3;

        // Strong indicators: words that are uniquely/predominantly French (+2 each)
        const strongFrench = new Set([
            'nous', 'vous', 'ils', 'elles', 'cette', 'ces', 'mes', 'tes',
            'ses', 'notre', 'votre', 'leurs', 'mais', 'donc', 'avec',
            'sans', 'dans', 'sous', 'entre', 'sont', 'suis', 'sommes',
            'avoir', 'très', 'beaucoup', 'trop', 'aussi', 'jamais',
            'rien', 'personne', 'bonjour', 'merci', 'oui', 'non',
            'alors', 'comme', 'tout', 'tous', 'autre', 'autres',
            'après', 'avant', 'encore', 'même', 'peut', 'faire',
            'chez', 'quand', 'comment', 'pourquoi', 'parce',
            'toujours', 'depuis', 'pendant', 'quelque', 'chaque',
            'maintenant', 'voici', 'voilà', 'déjà', 'bientôt'
        ]);

        // Weak indicators: words shared with English or very short/ambiguous (+1 each)
        const weakFrench = new Set([
            'le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'au', 'aux',
            'je', 'tu', 'il', 'elle', 'on', 'ce', 'mon', 'ma', 'ton', 'ta',
            'son', 'sa', 'leur', 'et', 'ou', 'car', 'ni', 'que', 'qui',
            'quoi', 'sur', 'pour', 'par', 'est', 'ne', 'pas', 'plus',
            'bien', 'mal', 'peu'
        ]);

        for (const word of words) {
            // Check for French contractions (l'homme, d'accord, j'ai, etc.) — strong signal
            if (/^[ljndscq]u?'/.test(word) && word.length > 2) {
                score += 2;
                continue;
            }
            if (strongFrench.has(word)) {
                score += 2;
            } else if (weakFrench.has(word)) {
                score += 1;
            }
        }

        // Threshold: single words need stronger evidence than phrases
        const threshold = wordCount === 1 ? 3 : 2;
        return score >= threshold;
    }

    // Debounced mouseup handler — 300ms delay prevents rapid-fire API calls
    document.addEventListener('mouseup', e => {
        if (!enabled) return;
        if (tooltip?.contains(e.target)) return;

        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            const t = window.getSelection().toString().trim();
            if (t && detectFrench(t)) showTooltip(e.clientX, e.clientY, t);
        }, 600);
    });

    document.addEventListener('mousedown', e => {
        if (tooltip && !tooltip.contains(e.target)) hideTooltip();
    });

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') hideTooltip();
    });
})();
