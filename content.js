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

    async function speak(text, slow) {
        try {
            if (!chrome.runtime?.id) {
                console.log('Extension context invalid - refresh the page');
                return;
            }

            // Stop any currently playing audio and wait for it to complete
            try {
                await chrome.runtime.sendMessage({ action: 'stopAudio' });
            } catch (e) {
                // Extension context may be invalid, but try to continue
            }

            // Brief delay to ensure stop completes before playing new audio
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

            // Request TTS - audio playback happens in offscreen document (bypasses CSP)
            const response = await chrome.runtime.sendMessage({
                action: 'getTTS',
                text: text,
                slow: slow
            });

            if (response?.error) {
                console.log('TTS returned error:', response.error);
            }

            // Reset button state after a delay (audio typically finishes)
            setTimeout(() => {
                if (playBtn) {
                    playBtn.textContent = '▶ Play';
                    playBtn.style.background = '#4287f5';
                    playBtn.style.animation = '';
                }
                if (slowBtn) {
                    slowBtn.textContent = '🐢 Slow';
                    slowBtn.style.animation = '';
                }
            }, 3000);

        } catch (e) {
            console.log('TTS error:', e.message);
        }
    }

    function hideTooltip() {
        if (tooltip) tooltip.style.display = 'none';
        chrome.runtime.sendMessage({ action: 'stopAudio' }).catch(() => { });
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
        <div id="fph-word" style="color:#ffffff;font-size:20px;font-weight:700;margin:8px 0 10px 0;line-height:1.4;word-break:break-word;"></div>
        <div id="fph-trans" style="color:#99bbdd;font-size:15px;margin-bottom:14px;min-height:22px;"></div>
        <div style="display:flex;gap:10px;">
          <button id="fph-play" style="flex:1;padding:12px;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;background:#4287f5;color:#fff;transition:all 0.2s;">▶ Play</button>
          <button id="fph-slow" style="flex:1;padding:12px;border:1px solid #555;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;background:#2a2a3e;color:#fff;transition:all 0.2s;">🐢 Slow</button>
        </div>
      `;

            document.body.appendChild(tooltip);

            document.getElementById('fph-close').onclick = hideTooltip;
            document.getElementById('fph-play').onclick = () => speak(document.getElementById('fph-word').textContent, false);
            document.getElementById('fph-slow').onclick = () => speak(document.getElementById('fph-word').textContent, true);
        }

        document.getElementById('fph-word').textContent = text;
        document.getElementById('fph-trans').textContent = '...';

        // Smart positioning — avoid clipping off screen edges
        const tooltipWidth = 380;
        const tooltipHeight = 180;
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

        fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=fr&tl=en&dt=t&q=${encodeURIComponent(text)}`)
            .then(r => r.json())
            .then(d => {
                const t = d[0]?.map(s => s[0]).join('');
                const translation = t && t.toLowerCase() !== text.toLowerCase() ? t : '';
                document.getElementById('fph-trans').textContent = translation ? '→ ' + translation : '';

                // Save to history
                chrome.runtime.sendMessage({
                    action: 'saveWord',
                    word: text,
                    translation: translation
                }).catch(() => { });
            })
            .catch(() => { });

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
        }, 300);
    });

    document.addEventListener('mousedown', e => {
        if (tooltip && !tooltip.contains(e.target)) hideTooltip();
    });

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') hideTooltip();
    });
})();
