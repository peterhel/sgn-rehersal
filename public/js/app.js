let audioContext;
let songs = [];
let currentSong = null;
let stems = [];
let isPlaying = false;
let startTime = 0;
let offset = 0;
let animationFrameId;

const songListContainer = document.getElementById('song-list-items');
const playerControls = document.getElementById('player-controls');
const currentSongTitle = document.getElementById('current-song-title');
const playPauseBtn = document.getElementById('play-pause');
const seekBar = document.getElementById('seek-bar');
const timeDisplay = document.getElementById('time-display');
const stemsContainer = document.getElementById('stems-container');

// Fetch songs from API or static JSON
async function loadSongs() {
    try {
        // Try to fetch static songs.json first (useful for static hosting like Cloudflare Pages)
        // Fallback to /api/songs if not found (for local development)
        let response = await fetch('/songs.json');
        if (!response.ok) {
            response = await fetch('/api/songs');
        }
        songs = await response.json();
        
        songs.forEach((song, index) => {
            const li = document.createElement('li');
            li.textContent = song.name;
            li.addEventListener('click', () => selectSong(index));
            songListContainer.appendChild(li);
        });
    } catch (err) {
        console.error('Failed to load songs:', err);
    }
}

async function selectSong(index) {
    // UI feedback for selected song
    Array.from(songListContainer.children).forEach((li, i) => {
        if (i === index) {
            li.classList.add('selected');
        } else {
            li.classList.remove('selected');
        }
    });

    stopPlayback();
    currentSong = songs[index];
    currentSongTitle.textContent = currentSong.name;
    playerControls.classList.remove('hidden');
    
    await initAudioContext();
    await loadStems(currentSong);
    
    // Autostart after loading
    if (currentSong === songs[index]) {
        startPlayback();
    }
}

// Remove old songListSelect listener if any
// (It's replaced by selectSong called on click)

async function initAudioContext() {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioContext.state === 'suspended') {
        await audioContext.resume();
    }
}

async function loadStems(song) {
    stemsContainer.innerHTML = '<p class="loading">Loading stems...</p>';
    stems = [];
    offset = 0;
    seekBar.value = 0;
    updateTimeDisplay();

    const loadPromises = song.stems.map(async (stemData) => {
        const response = await fetch(stemData.url);
        const arrayBuffer = await response.arrayBuffer();
        const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
        
        const gainNode = audioContext.createGain();
        gainNode.connect(audioContext.destination);
        
        const stem = {
            name: stemData.name,
            buffer: audioBuffer,
            gainNode: gainNode,
            isMuted: false,
            isSoloed: false,
            volume: 1.0,
            source: null
        };
        stems.push(stem);
        return stem;
    });

    await Promise.all(loadPromises);
    renderStems();
}

function renderStems() {
    stemsContainer.innerHTML = '';
    stems.forEach((stem, index) => {
        const stemEl = document.createElement('div');
        stemEl.className = 'stem-track';
        stemEl.innerHTML = `
            <div class="stem-name">${stem.name}</div>
            <div class="stem-controls">
                <button class="mute" data-index="${index}">Mute</button>
                <button class="solo" data-index="${index}">Solo</button>
            </div>
            <input type="range" class="volume-slider" min="0" max="1" step="0.01" value="${stem.volume}" data-index="${index}">
        `;
        
        const muteBtn = stemEl.querySelector('.mute');
        const soloBtn = stemEl.querySelector('.solo');
        const volumeSlider = stemEl.querySelector('.volume-slider');

        muteBtn.addEventListener('click', () => toggleMute(index));
        soloBtn.addEventListener('click', () => toggleSolo(index));
        volumeSlider.addEventListener('input', (e) => setVolume(index, e.target.value));

        stemsContainer.appendChild(stemEl);
    });
    updateMuteSoloUI();
}

function toggleMute(index) {
    stems[index].isMuted = !stems[index].isMuted;
    updateAudioLevels();
    updateMuteSoloUI();
}

function toggleSolo(index) {
    stems[index].isSoloed = !stems[index].isSoloed;
    // If any stem is soloed, everything else is muted unless also soloed
    updateAudioLevels();
    updateMuteSoloUI();
}

function setVolume(index, value) {
    stems[index].volume = parseFloat(value);
    updateAudioLevels();
}

function updateAudioLevels() {
    if (!audioContext) return;
    const hasSolo = stems.some(s => s.isSoloed);
    stems.forEach(stem => {
        let level = stem.volume;
        if (stem.isMuted) {
            level = 0;
        } else if (hasSolo && !stem.isSoloed) {
            level = 0;
        }
        stem.gainNode.gain.setTargetAtTime(level, audioContext.currentTime, 0.02);
    });
}

function updateMuteSoloUI() {
    const muteBtns = stemsContainer.querySelectorAll('.mute');
    const soloBtns = stemsContainer.querySelectorAll('.solo');
    
    stems.forEach((stem, i) => {
        muteBtns[i].classList.toggle('active', stem.isMuted);
        soloBtns[i].classList.toggle('active', stem.isSoloed);
    });
}

playPauseBtn.addEventListener('click', () => {
    if (isPlaying) {
        pausePlayback();
    } else {
        startPlayback();
    }
});

function startPlayback() {
    if (!audioContext || stems.length === 0) return;
    
    isPlaying = true;
    playPauseBtn.textContent = 'Pause';
    startTime = audioContext.currentTime;

    stems.forEach(stem => {
        if (stem.source) stem.source.stop();
        stem.source = audioContext.createBufferSource();
        stem.source.buffer = stem.buffer;
        stem.source.connect(stem.gainNode);
        stem.source.start(0, offset);
    });

    updateAudioLevels();
    requestAnimationFrame(updateProgress);
}

function pausePlayback() {
    isPlaying = false;
    playPauseBtn.textContent = 'Play';
    if (audioContext) {
        offset += audioContext.currentTime - startTime;
    }
    stems.forEach(stem => {
        if (stem.source) {
            stem.source.stop();
            stem.source = null;
        }
    });
    cancelAnimationFrame(animationFrameId);
}

function stopPlayback() {
    pausePlayback();
    offset = 0;
    seekBar.value = 0;
    updateTimeDisplay();
}

seekBar.addEventListener('input', (e) => {
    const wasPlaying = isPlaying;
    if (wasPlaying) pausePlayback();
    
    const duration = stems[0]?.buffer.duration || 0;
    offset = (e.target.value / 100) * duration;
    updateTimeDisplay();
    
    if (wasPlaying) startPlayback();
});

function updateProgress() {
    if (!isPlaying || !audioContext) return;

    const duration = stems[0]?.buffer.duration || 0;
    const currentTime = offset + (audioContext.currentTime - startTime);
    
    if (currentTime >= duration) {
        stopPlayback();
        return;
    }

    seekBar.value = (currentTime / duration) * 100;
    updateTimeDisplay(currentTime, duration);
    animationFrameId = requestAnimationFrame(updateProgress);
}

function updateTimeDisplay(current = offset, duration = stems[0]?.buffer.duration || 0) {
    timeDisplay.textContent = `${formatTime(current)} / ${formatTime(duration)}`;
}

function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

loadSongs();
