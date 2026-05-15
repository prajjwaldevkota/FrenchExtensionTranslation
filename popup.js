// French Pronunciation Helper - Popup
let audio = null;

async function speak(text, slow) {
    if (audio) { audio.pause(); audio = null; }

    const playBtn = document.getElementById('playBtn');
    const voiceBars = document.getElementById('voiceBars');

    playBtn.classList.add('speaking');
    if (voiceBars) voiceBars.style.display = 'flex';

    try {
        if (!chrome.runtime?.id) {
            console.log('Extension context invalid');
            return;
        }

        const response = await chrome.runtime.sendMessage({
            action: 'getTTS',
            text: text,
            slow: slow
        });

        if (response && response.dataUrl) {
            audio = new Audio(response.dataUrl);
            audio.volume = 1;
            audio.onended = () => {
                playBtn.classList.remove('speaking');
                if (voiceBars) voiceBars.style.display = 'none';
            };
            audio.oncanplaythrough = () => audio.play().catch(e => console.log(e));
            audio.load();
        }
    } catch (e) {
        console.log('TTS error:', e.message);
        playBtn.classList.remove('speaking');
        if (voiceBars) voiceBars.style.display = 'none';
    }
}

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
    const card = document.getElementById('resultCard');
    const word = document.getElementById('resultWord');
    const phonetic = document.getElementById('resultPhonetic');
    const trans = document.getElementById('resultTranslation');

    word.textContent = t;
    if (phonetic) phonetic.textContent = '';
    trans.textContent = '...';
    card.style.display = 'block';

    fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=fr&tl=en&dt=t&q=${encodeURIComponent(t)}`)
        .then(r => r.json())
        .then(d => {
            const translated = d[0]?.map(s => s[0]).join('');
            trans.textContent = translated && translated.toLowerCase() !== t.toLowerCase() ? '→ ' + translated : '';
        })
        .catch(() => { trans.textContent = ''; });

    speak(t, false);
}

document.addEventListener('DOMContentLoaded', () => {
    const input = document.getElementById('wordInput');
    const card = document.getElementById('resultCard');
    const playBtn = document.getElementById('playBtn');
    const slowBtn = document.getElementById('slowBtn');
    const enableToggle = document.getElementById('enableToggle');
    const autoPlayToggle = document.getElementById('autoPlayToggle');
    const clearHistoryBtn = document.getElementById('clearHistoryBtn');

    let currentText = '';

    // Hide result card initially
    card.style.display = 'none';

    // Load settings
    chrome.storage.sync.get(['enabled', 'autoPlay'], (result) => {
        enableToggle.checked = result.enabled !== false; // default true
        autoPlayToggle.checked = result.autoPlay === true; // default false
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

    playBtn.onclick = () => { if (currentText) speak(currentText, false); };
    slowBtn.onclick = () => { if (currentText) speak(currentText, true); };

    // Clear history
    clearHistoryBtn.onclick = () => {
        chrome.runtime.sendMessage({ action: 'clearHistory' }).then(() => {
            loadHistory();
        });
    };

    // Load history and focus input
    loadHistory();

    // Listen for history changes to refresh the list
    chrome.storage.onChanged.addListener((changes) => {
        if (changes.history) loadHistory();
    });

    input.focus();
});
