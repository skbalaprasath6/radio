// 1. DOM Elements
const searchInput = document.getElementById("search-input");
const songsList = document.getElementById("songs-list");
const audioPlayer = document.getElementById("audio-player");

// Special Player Elements
const specialPlayer = document.getElementById("dynamic-island");
const playerArt = document.getElementById("player-art");
const defaultArtIcon = document.getElementById("default-art-icon");
const playerTitle = document.getElementById("player-title");
const playerArtist = document.getElementById("player-artist");
const stopClearBtn = document.getElementById("stop-clear-btn");
const islandSaveBtn = document.getElementById("island-save-btn");

// Seek & Transport Controls
const seekSlider = document.getElementById("seek-slider");
const currentTimeEl = document.getElementById("current-time");
const totalTimeEl = document.getElementById("total-time");
const shuffleBtn = document.getElementById("shuffle-btn");
const prevBtn = document.getElementById("prev-btn");
const playPauseBtn = document.getElementById("play-pause-btn");
const iconPlay = document.getElementById("icon-play");
const iconPause = document.getElementById("icon-pause");
const nextBtn = document.getElementById("next-btn");
const repeatBtn = document.getElementById("repeat-btn");

const navItems = document.querySelectorAll(".nav-item");
const timerButtons = document.querySelectorAll(".timer-btn");

// 2. App State
let selectedLanguage = "Tamil";
let selectedMood = "Romantic";
let currentSongs = [];
let currentTrack = null;
let activeTab = "home";
let savedPlaylist = JSON.parse(localStorage.getItem("radiobox_playlist")) || [];
let searchTimeout = null;

// Playback & Seek State
let isShuffle = false;
let isRepeat = false;
let isSeeking = false;
let playbackMode = "full";
let remainingSeconds = 0;
let countdownInterval = null;

// 3. Language + Mood Smart Queries
const LANGUAGE_MOOD_QUERIES = {
  Tamil: {
    Romantic: "Anirudh Sid Sriram Tamil love melody",
    Chill: "AR Rahman Harris Jayaraj Tamil melody",
    Energetic: "Anirudh Tamil kuthu dance hits",
    Sad: "Yuvan Shankar Raja Tamil sad melody",
  },
  Malayalam: {
    Romantic: "Malayalam romantic melody Vineeth Sreenivasan",
    Chill: "Malayalam chill melody Job Kurian",
    Energetic: "Sushin Shyam Malayalam mass hits",
    Sad: "Malayalam sad melody songs",
  },
  Hindi: {
    Romantic: "Arijit Singh Hindi romantic hits",
    Chill: "Pritam Hindi chill melody",
    Energetic: "Bollywood party dance hits",
    Sad: "Arijit Singh Hindi sad songs",
  },
  English: {
    Romantic: "Ed Sheeran English love pop",
    Chill: "English chill acoustic indie",
    Energetic: "The Weeknd Dua Lipa upbeat pop",
    Sad: "Lewis Capaldi English sad acoustic",
  },
};

function getQueryForSelection() {
  const langGroup = LANGUAGE_MOOD_QUERIES[selectedLanguage];
  return langGroup && langGroup[selectedMood]
    ? langGroup[selectedMood]
    : `${selectedLanguage} ${selectedMood}`;
}

function decodeHtml(text) {
  if (!text) return "";
  const txt = document.createElement("textarea");
  txt.innerHTML = text;
  return txt.value;
}

function formatTime(totalSecs) {
  if (!isFinite(totalSecs) || totalSecs < 0) return "0:00";
  const mins = Math.floor(totalSecs / 60);
  const secs = Math.floor(totalSecs % 60);
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

function updatePlayPauseIcons() {
  const isPlaying = !audioPlayer.paused && Boolean(audioPlayer.src);
  iconPlay.classList.toggle("hidden", isPlaying);
  iconPause.classList.toggle("hidden", !isPlaying);
  specialPlayer.classList.toggle("active-glow", Boolean(currentTrack));
}

function updateIslandSaveButton() {
  if (!currentTrack) {
    islandSaveBtn.textContent = "+";
    islandSaveBtn.classList.remove("saved");
    return;
  }
  const isSaved = savedPlaylist.some((item) => item.id === currentTrack.id);
  islandSaveBtn.textContent = isSaved ? "✓" : "+";
  islandSaveBtn.classList.toggle("saved", isSaved);
}

// 4. Interactive Seek Line (0:00 to Full Song Finish Time)
function updateSeekVisuals() {
  if (!audioPlayer.src || !isFinite(audioPlayer.duration) || audioPlayer.duration <= 0) {
    seekSlider.value = 0;
    seekSlider.style.setProperty("--progress", "0%");
    currentTimeEl.textContent = "0:00";
    totalTimeEl.textContent = "0:00";
    return;
  }

  if (!isSeeking) {
    const percent = (audioPlayer.currentTime / audioPlayer.duration) * 100;
    seekSlider.value = percent;
    seekSlider.style.setProperty("--progress", `${percent}%`);
    currentTimeEl.textContent = formatTime(audioPlayer.currentTime);
  }
  totalTimeEl.textContent = formatTime(audioPlayer.duration);
}

// User dragging the seek dot anytime
seekSlider.addEventListener("input", () => {
  isSeeking = true;
  const percent = parseFloat(seekSlider.value);
  seekSlider.style.setProperty("--progress", `${percent}%`);

  if (isFinite(audioPlayer.duration) && audioPlayer.duration > 0) {
    const previewTime = (percent / 100) * audioPlayer.duration;
    currentTimeEl.textContent = formatTime(previewTime);
  }
});

// Jump audio to exact second on release / click
seekSlider.addEventListener("change", () => {
  if (isFinite(audioPlayer.duration) && audioPlayer.duration > 0) {
    const targetTime = (parseFloat(seekSlider.value) / 100) * audioPlayer.duration;
    audioPlayer.currentTime = targetTime;
  }
  isSeeking = false;
  updateSeekVisuals();
});

audioPlayer.addEventListener("timeupdate", updateSeekVisuals);
audioPlayer.addEventListener("loadedmetadata", updateSeekVisuals);

// 5. Previous, Next, Shuffle, Repeat Controls
function getActiveSongList() {
  return activeTab === "playlist" ? savedPlaylist : currentSongs;
}

function playNextTrack() {
  const list = getActiveSongList();
  if (!list || list.length === 0) return;

  if (isShuffle && list.length > 1) {
    let randomIdx;
    do {
      randomIdx = Math.floor(Math.random() * list.length);
    } while (currentTrack && list[randomIdx].id === currentTrack.id);
    loadTrack(list[randomIdx]);
    return;
  }

  const idx = currentTrack ? list.findIndex((s) => s.id === currentTrack.id) : -1;
  const nextIdx = idx + 1 < list.length ? idx + 1 : 0;
  loadTrack(list[nextIdx]);
}

function playPreviousTrack() {
  const list = getActiveSongList();
  if (!list || list.length === 0) return;

  // 3 seconds-ku mela odi irundha adhe song-ah 0:00-la irundhu restart pannum
  if (audioPlayer.currentTime > 3) {
    audioPlayer.currentTime = 0;
    updateSeekVisuals();
    return;
  }

  const idx = currentTrack ? list.findIndex((s) => s.id === currentTrack.id) : 0;
  const prevIdx = idx - 1 >= 0 ? idx - 1 : list.length - 1;
  loadTrack(list[prevIdx]);
}

nextBtn.addEventListener("click", playNextTrack);
prevBtn.addEventListener("click", playPreviousTrack);

shuffleBtn.addEventListener("click", () => {
  isShuffle = !isShuffle;
  shuffleBtn.classList.toggle("active", isShuffle);
});

repeatBtn.addEventListener("click", () => {
  isRepeat = !isRepeat;
  repeatBtn.classList.toggle("active", isRepeat);
});

audioPlayer.addEventListener("ended", () => {
  clearInterval(countdownInterval);
  if (isRepeat && currentTrack) {
    audioPlayer.currentTime = 0;
    audioPlayer.play();
    return;
  }
  playNextTrack();
});

// 6. Optional Timer Pills (Full / 1 Min / 2 Mins)
timerButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    timerButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    playbackMode = btn.dataset.mins;
    clearInterval(countdownInterval);

    if (playbackMode !== "full" && currentTrack && !audioPlayer.paused) {
      startOptionalTimer(parseFloat(playbackMode) * 60);
    }
  });
});

function startOptionalTimer(durationSeconds) {
  clearInterval(countdownInterval);
  remainingSeconds = Math.round(durationSeconds);

  countdownInterval = setInterval(() => {
    if (!audioPlayer.paused && playbackMode !== "full") {
      remainingSeconds--;
      if (remainingSeconds <= 0) {
        clearInterval(countdownInterval);
        audioPlayer.pause();
        updatePlayPauseIcons();
        refreshCurrentView();
      }
    }
  }, 1000);
}

// 7. Fetch Full-Length Songs with Album Artwork
async function fetchSongsFromAPI(query) {
  songsList.innerHTML = `<p style="color: var(--text-muted); font-size: 0.9rem;">Loading ${selectedLanguage} songs...</p>`;

  const saavnEndpoints = [
    `https://saavn.dev/api/search/songs?query=${encodeURIComponent(query)}&limit=15`,
    `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(query)}&limit=15`,
  ];

  for (const endpoint of saavnEndpoints) {
    try {
      const response = await fetch(endpoint);
      if (!response.ok) continue;

      const json = await response.json();
      const rawResults = json?.data?.results || [];

      const tracks = rawResults
        .map((item) => {
          const downloads = item.downloadUrl || [];
          const bestStream =
            downloads.find((d) => d.quality === "320kbps") ||
            downloads.find((d) => d.quality === "160kbps") ||
            downloads[downloads.length - 1];

          const images = item.image || [];
          const bestImage =
            images.find((i) => i.quality === "500x500") ||
            images.find((i) => i.quality === "150x150") ||
            images[images.length - 1];

          const artistNames =
            item.artists?.primary?.map((a) => a.name).join(", ") ||
            item.primaryArtists ||
            "Unknown Artist";

          return {
            id: String(item.id),
            title: decodeHtml(item.name || item.title),
            artist: decodeHtml(artistNames),
            url: bestStream?.url || bestStream?.link || "",
            artwork: bestImage?.url || bestImage?.link || "",
          };
        })
        .filter((track) => track.url);

      if (tracks.length > 0) {
        currentSongs = tracks;
        if (activeTab !== "playlist") renderSongs(currentSongs);
        return;
      }
    } catch (err) {
      console.warn("Primary endpoint skipped:", err);
    }
  }

  // Secondary Fallback: Audius Full-Track API
  try {
    const audiusRes = await fetch(
      `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(query)}&limit=15`
    );
    if (audiusRes.ok) {
      const audiusJson = await audiusRes.json();
      const audiusTracks = (audiusJson.data || []).map((item) => ({
        id: String(item.id),
        title: item.title,
        artist: item.user?.name || "Unknown Artist",
        url: `https://discoveryprovider.audius.co/v1/tracks/${item.id}/stream`,
        artwork: item.artwork?.["480x480"] || item.artwork?.["150x150"] || "",
      }));

      if (audiusTracks.length > 0) {
        currentSongs = audiusTracks;
        if (activeTab !== "playlist") renderSongs(currentSongs);
        return;
      }
    }
  } catch (err) {
    console.warn("Audius fallback skipped:", err);
  }

  fetchFromItunesFallback(query);
}

function fetchFromItunesFallback(query) {
  const callbackName = "rbItunes_" + Date.now();
  const script = document.createElement("script");

  window[callbackName] = function (data) {
    delete window[callbackName];
    script.remove();

    currentSongs = (data.results || [])
      .filter((item) => item.previewUrl)
      .map((item) => ({
        id: String(item.trackId),
        title: item.trackName,
        artist: item.artistName,
        url: item.previewUrl,
        artwork: item.artworkUrl100
          ? item.artworkUrl100.replace("100x100", "300x300")
          : "",
      }));

    if (activeTab !== "playlist") renderSongs(currentSongs);
  };

  script.onerror = function () {
    delete window[callbackName];
    script.remove();
    songsList.innerHTML = `<p style="color: var(--text-muted); font-size: 0.9rem;">Internet connection check panni refresh pannu macha.</p>`;
  };

  script.src = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&country=IN&media=music&entity=song&limit=15&callback=${callbackName}`;
  document.body.appendChild(script);
}

// 8. Render Song Cards (With Special Active Styling + Artwork)
function renderSongs(songs) {
  songsList.innerHTML = "";

  if (!songs || songs.length === 0) {
    const emptyMsg =
      activeTab === "playlist"
        ? "Playlist empty-ah irukku. Song card-la '+' click panni save panniko!"
        : "Indha filter-ku songs kedaikala. Vera mood/search try pannu!";
    songsList.innerHTML = `<p style="color: var(--text-muted); font-size: 0.9rem;">${emptyMsg}</p>`;
    return;
  }

  songs.forEach((song) => {
    const isSaved = savedPlaylist.some((item) => item.id === song.id);
    const isSelected = currentTrack && currentTrack.id === song.id;
    const isPlaying = isSelected && !audioPlayer.paused;

    const card = document.createElement("div");
    card.className = `song-card ${isSelected ? "playing" : ""}`;

    const artMarkup = song.artwork
      ? `<img src="${song.artwork}" alt="${song.title}" onerror="this.style.display='none'" />`
      : `♫`;

    const eqMarkup = isPlaying
      ? `<span class="eq-bars"><span></span><span></span><span></span></span>`
      : "";

    card.innerHTML = `
      <div class="song-info">
        <div class="song-icon-box">${artMarkup}</div>
        <div class="song-meta">
          <p class="song-title">${eqMarkup}${song.title}</p>
          <span class="song-artist">${song.artist}</span>
        </div>
      </div>
      <div class="card-actions">
        <button class="save-playlist-btn ${isSaved ? "saved" : ""}" title="Save to Playlist">
          ${isSaved ? "✓" : "+"}
        </button>
        <button class="card-play-btn">${isPlaying ? "Playing" : "Play"}</button>
      </div>
    `;

    card.addEventListener("click", (e) => {
      if (e.target.closest(".save-playlist-btn")) return;
      loadTrack(song);
    });

    card.querySelector(".save-playlist-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      togglePlaylist(song);
    });

    songsList.appendChild(card);
  });
}

// 9. Load & Play Selected Song
function loadTrack(song) {
  if (!song || !song.url) return;

  clearInterval(countdownInterval);
  currentTrack = song;

  playerTitle.textContent = song.title;
  playerArtist.textContent = song.artist;

  if (song.artwork) {
    playerArt.src = song.artwork;
    playerArt.classList.remove("hidden");
    defaultArtIcon.classList.add("hidden");
  } else {
    playerArt.classList.add("hidden");
    defaultArtIcon.classList.remove("hidden");
  }

  updateIslandSaveButton();
  refreshCurrentView();

  audioPlayer.pause();
  audioPlayer.src = song.url;
  audioPlayer.currentTime = 0;
  audioPlayer.load();

  audioPlayer
    .play()
    .then(() => {
      if (playbackMode !== "full") {
        startOptionalTimer(parseFloat(playbackMode) * 60);
      }
      updatePlayPauseIcons();
      refreshCurrentView();
    })
    .catch((err) => {
      console.error("Audio Play Error:", err);
      updatePlayPauseIcons();
    });
}

function togglePlayPause() {
  if (!audioPlayer.src) {
    if (currentSongs.length > 0) loadTrack(currentSongs[0]);
    return;
  }

  if (audioPlayer.paused) {
    audioPlayer.play().then(() => {
      if (playbackMode !== "full" && remainingSeconds <= 0) {
        startOptionalTimer(parseFloat(playbackMode) * 60);
      }
      updatePlayPauseIcons();
      refreshCurrentView();
    });
  } else {
    audioPlayer.pause();
    updatePlayPauseIcons();
    refreshCurrentView();
  }
}

playPauseBtn.addEventListener("click", togglePlayPause);

stopClearBtn.addEventListener("click", () => {
  clearInterval(countdownInterval);
  audioPlayer.pause();
  audioPlayer.src = "";
  currentTrack = null;
  playerTitle.textContent = "Select a song";
  playerArtist.textContent = "RadioBox";
  playerArt.classList.add("hidden");
  defaultArtIcon.classList.remove("hidden");
  updateSeekVisuals();
  updatePlayPauseIcons();
  updateIslandSaveButton();
  refreshCurrentView();
});

islandSaveBtn.addEventListener("click", () => {
  if (currentTrack) {
    togglePlaylist(currentTrack);
  }
});

function refreshCurrentView() {
  renderSongs(getActiveSongList());
}

// 10. Playlist Save / Remove
function togglePlaylist(song) {
  const index = savedPlaylist.findIndex((item) => item.id === song.id);
  if (index === -1) {
    savedPlaylist.unshift(song);
  } else {
    savedPlaylist.splice(index, 1);
  }
  localStorage.setItem("radiobox_playlist", JSON.stringify(savedPlaylist));
  updateIslandSaveButton();
  refreshCurrentView();
}

// 11. Language & Mood Filter Pills
function setupPillGroup(containerId, onSelect) {
  const container = document.getElementById(containerId);
  const buttons = container.querySelectorAll(".pill-btn");

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      buttons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      onSelect(btn.textContent.trim());
    });
  });
}

setupPillGroup("language-pills", (lang) => {
  selectedLanguage = lang;
  switchToTab("home");
  fetchSongsFromAPI(getQueryForSelection());
});

setupPillGroup("mood-pills", (mood) => {
  selectedMood = mood;
  switchToTab("home");
  fetchSongsFromAPI(getQueryForSelection());
});

// 12. Live Search
searchInput.addEventListener("input", (e) => {
  clearTimeout(searchTimeout);
  const query = e.target.value.trim();

  searchTimeout = setTimeout(() => {
    switchToTab("home");
    if (query.length > 0) {
      fetchSongsFromAPI(query);
    } else {
      fetchSongsFromAPI(getQueryForSelection());
    }
  }, 400);
});

// 13. Navigation Tabs
function switchToTab(tabName) {
  activeTab = tabName;
  navItems.forEach((nav) => {
    nav.classList.toggle("active", nav.dataset.tab === tabName);
  });
}

navItems.forEach((item) => {
  item.addEventListener("click", () => {
    const tab = item.dataset.tab;
    switchToTab(tab);

    if (tab === "home") {
      renderSongs(currentSongs);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (tab === "search") {
      searchInput.focus();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (tab === "playlist") {
      renderSongs(savedPlaylist);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });
});

// 14. Keyboard Shortcuts (Space = Play/Pause, Left/Right = Prev/Next)
document.addEventListener("keydown", (e) => {
  const tag = e.target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || e.target.isContentEditable) return;

  if (e.code === "Space" || e.key === " ") {
    e.preventDefault();
    if (document.activeElement && document.activeElement.tagName === "BUTTON") {
      document.activeElement.blur();
    }
    togglePlayPause();
  } else if (e.code === "ArrowRight") {
    e.preventDefault();
    playNextTrack();
  } else if (e.code === "ArrowLeft") {
    e.preventDefault();
    playPreviousTrack();
  }
});

// 15. Initial Load
fetchSongsFromAPI(getQueryForSelection());