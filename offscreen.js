// Offscreen audio player - handles audio playback outside of page CSP
let audio = null;

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    // Use dedicated action names so only the offscreen doc responds to these
    if (request.action === 'playAudioInOffscreen') {
        playAudio(request.dataUrl);
        sendResponse({ success: true });
    } else if (request.action === 'stopAudioInOffscreen') {
        stopAudio();
        sendResponse({ success: true });
    }
    return true;
});

function playAudio(dataUrl) {
    stopAudio();

    try {
        audio = new Audio(dataUrl);
        audio.volume = 1;

        // Use both 'canplaythrough' and 'canplay' as fallback — some browsers
        // skip 'canplaythrough' for data URLs or small files
        let started = false;

        const tryPlay = () => {
            if (started) return;
            started = true;
            audio.play().catch(e => console.log('Play error:', e));
        };

        audio.oncanplaythrough = tryPlay;
        audio.oncanplay = tryPlay;

        // Safety net: if neither event fires within 500ms, force play
        setTimeout(() => {
            if (!started && audio && audio.readyState >= 2) {
                console.log('Fallback: forcing play after timeout');
                tryPlay();
            }
        }, 500);

        audio.onerror = (e) => {
            console.log('Audio error:', e.type, audio?.error?.message);
            audio = null;
        };

        audio.onended = () => {
            audio = null;
        };

        audio.load();
    } catch (e) {
        console.log('Audio creation error:', e);
        audio = null;
    }
}

function stopAudio() {
    if (audio) {
        try {
            audio.pause();
            audio.src = '';
        } catch (e) {
            // ignore cleanup errors
        }
        audio = null;
    }
}
