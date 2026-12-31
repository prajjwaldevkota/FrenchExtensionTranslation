// Offscreen audio player - handles audio playback outside of page CSP
let audio = null;

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'playAudioInOffscreen') {
        playAudio(request.dataUrl);
        sendResponse({ success: true });
        return false;
    } else if (request.action === 'stopAudioInOffscreen') {
        stopAudio();
        sendResponse({ success: true });
        return false;
    }
    return false;
});

function notifyEnded() {
    chrome.runtime.sendMessage({ action: 'audioPlaybackEnded' }).catch(() => { });
}

function playAudio(dataUrl) {
    stopAudio();

    if (!dataUrl) {
        notifyEnded();
        return;
    }

    try {
        audio = new Audio(dataUrl);
        audio.volume = 1;

        let started = false;

        const tryPlay = () => {
            if (started) return;
            started = true;
            audio.play().catch(e => {
                console.log('Audio play error:', e);
                notifyEnded();
            });
        };

        audio.oncanplaythrough = tryPlay;
        audio.oncanplay = tryPlay;

        setTimeout(() => {
            if (!started && audio && audio.readyState >= 2) {
                tryPlay();
            }
        }, 300);

        audio.onerror = (e) => {
            console.log('Audio playback error:', e.type, audio?.error?.message);
            stopAudio();
            notifyEnded();
        };

        audio.onended = () => {
            stopAudio();
            notifyEnded();
        };

        audio.load();
    } catch (e) {
        console.log('Audio creation error:', e);
        stopAudio();
        notifyEnded();
    }
}

function stopAudio() {
    if (audio) {
        try {
            audio.pause();
            audio.removeAttribute('src');
            audio.load();
        } catch (e) {
            // ignore cleanup
        }
        audio = null;
    }
}
