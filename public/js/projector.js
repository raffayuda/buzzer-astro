/**
 * Client Script Tampilan Layar Proyektor / TV Panggung
 * Menampilkan animasi pemenang tercepat, runner-up, sound FX panggung, dan QR Code via Socket.IO
 */

const isBuzzerPath = typeof window !== 'undefined' && window.location.pathname.startsWith('/buzzer');
const basePath = isBuzzerPath ? '/buzzer' : '';

let socket = null;
let projectorState = {
  status: 'LOCKED',
  buzzList: [],
  round: 1,
  teams: [],
  settings: { showScoreboard: true }
};
let timerInterval = null;
let isHost = false; // proyektor hanya bisa mengontrol jika PIN juri valid

// DOM Elements
const projectorStatus = document.getElementById('projector-status');
const standbyView = document.getElementById('standby-view');
const standbyTitle = document.getElementById('standby-title');
const standbySub = document.getElementById('standby-sub');

const winnerView = document.getElementById('winner-view');
const championName = document.getElementById('champion-name');
const runnersRow = document.getElementById('runners-row');
const runner2 = document.getElementById('runner-2');
const runner2Name = document.getElementById('runner-2-name');
const runner2Delta = document.getElementById('runner-2-delta');
const runner3 = document.getElementById('runner-3');
const runner3Name = document.getElementById('runner-3-name');
const runner3Delta = document.getElementById('runner-3-delta');

const projQrImg = document.getElementById('proj-qr-img');
const projJoinUrl = document.getElementById('proj-join-url');
const projQrOverlay = document.getElementById('proj-qr-overlay');
const projQrImgLarge = document.getElementById('proj-qr-img-large');
const projJoinUrlLarge = document.getElementById('proj-join-url-large');
const projPodiumOverlay = document.getElementById('proj-podium-overlay');
const projPodiumTitle = document.getElementById('proj-podium-title');
const projPodiumStage = document.getElementById('proj-podium-stage');
const projPodiumRest = document.getElementById('proj-podium-rest');
const roundNumber = document.getElementById('round-number');
const timerBarWrap = document.getElementById('timer-bar-wrap');
const timerBarFill = document.getElementById('timer-bar-fill');
const timerSecondsBadge = document.getElementById('timer-seconds-badge');
// Inisialisasi Audio Context pada interaksi pertama di proyektor
let soundEnabled = false;
function enableAudio() {
  if (!soundEnabled) {
    window.soundEngine.init();
    soundEnabled = true;
  }
}
document.addEventListener('click', enableAudio, { once: true });
document.addEventListener('keydown', enableAudio, { once: true });
document.addEventListener('touchstart', enableAudio, { once: true });

// Toggle Fullscreen dengan double-click di mana saja pada layar proyektor
document.addEventListener('dblclick', () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else {
    document.exitFullscreen().catch(() => {});
  }
});

// 1. Inisialisasi Socket.IO
function initSocket() {
  socket = io({
    path: `${basePath}/socket.io`,
    auth: { token: window.hostAuth.getToken() }
  });

  socket.on('auth:status', (data) => {
    isHost = Boolean(data && data.isHost);
    if (!isHost) socket.auth = {};
  });

  socket.on('connect', () => {
    fetchInfo();
  });

  socket.on('disconnect', () => {
    projectorStatus.className = 'projector-status-box status-box-locked';
    projectorStatus.textContent = 'TERPUTUS';
  });

  socket.on('connect_error', () => {
    projectorStatus.className = 'projector-status-box status-box-locked';
    projectorStatus.textContent = 'MENGHUBUNGKAN...';
  });

  // Menerima siaran event real-time dari server
  socket.on('buzzer:event', (event) => {
    handleProjectorEvent(event);
  });
}

// 2. Ambil Info Server (IP, QR Code, dan State)
async function fetchInfo() {
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const publicUrl = urlParams.get('public_url') || ((window.location.hostname.includes('oktaa.my.id') || window.location.hostname.includes('astro.nurulfikri.ac.id')) ? 'https://astro.nurulfikri.ac.id/buzzer' : '');
    const apiUrl = publicUrl ? `${basePath}/api/info?public_url=${encodeURIComponent(publicUrl)}` : `${basePath}/api/info`;
    const res = await fetch(apiUrl);
    const data = await res.json();
    if (data.qrCodeDataUrl) {
      if (projQrImg) projQrImg.src = data.qrCodeDataUrl;
      if (projQrImgLarge) projQrImgLarge.src = data.qrCodeDataUrl;
    }
    if (data.joinUrl) {
      if (projJoinUrl) projJoinUrl.textContent = data.joinUrl;
      if (projJoinUrlLarge) projJoinUrlLarge.textContent = data.joinUrl;
    }
    if (data.state) {
      projectorState = data.state;
      renderProjector();
      renderScoreboard();
      renderRules();
      renderQrOverlay();
      renderPodium();
    }
  } catch (err) {
    console.error('Gagal mengambil info:', err);
  }
}

// 3. Tangani Event Real-Time dari Server
function handleProjectorEvent(event) {
  if (!event || !event.type) return;

  switch (event.type) {
    case 'STATE_UPDATE':
      stopTimer();
      window.soundEngine.stopAll();
      projectorState = event.state;
      renderProjector();
      renderScoreboard();
      renderRules();
      renderQrOverlay();
      renderPodium();
      if (event.soundTrigger === 'unlock') {
        window.soundEngine.playUnlock();
        showFeedbackFlash('BEL DIBUKA (START)', '#10b981');
      } else if (event.soundTrigger === 'reset') {
        window.soundEngine.playReset();
        showFeedbackFlash('ANTREAN DI-RESET', '#f59e0b');
      }
      break;

    case 'BUZZ':
      projectorState.buzzList = event.buzzList;
      projectorState.status = event.status;
      renderProjector();
      // Mainkan suara BUZZER saat peserta memencet bel pertama
      if (event.buzz && event.buzz.rank === 1) {
        window.soundEngine.playBuzzer();
      }
      break;

    case 'PLAY_SOUND':
      if (event.sound === 'truth' || event.sound === 'correct') {
        stopTimer();
        window.soundEngine.playTruth();
        showFeedbackFlash('TRUTH (BENAR)', '#10b981');
      } else if (event.sound === 'lie' || event.sound === 'wrong') {
        stopTimer();
        window.soundEngine.playLie();
        showFeedbackFlash('LIE (SALAH)', '#f43f5e');
      } else if (event.sound === 'buzzer') {
        window.soundEngine.playBuzzer();
      }
      break;

    case 'TIMER_START':
      startTimer(event.seconds || 5);
      break;

    case 'SCORE_UPDATE':
      projectorState.teams = event.teams || [];
      if (event.buzzList) {
        projectorState.buzzList = event.buzzList;
        renderProjector();
      }
      renderScoreboard(event.change);
      renderPodium();
      break;

    case 'SETTINGS_UPDATE':
      projectorState.settings = event.settings || projectorState.settings;
      renderScoreboard();
      renderRules();
      renderQrOverlay();
      renderPodium();
      break;

    case 'JUDGE':
      stopTimer();
      projectorState.teams = event.teams || [];
      projectorState.buzzList = event.buzzList || [];
      renderProjector();
      renderScoreboard(event.change);
      renderPodium();
      if (event.sound === 'truth') window.soundEngine.playTruth();
      else if (event.sound === 'lie') window.soundEngine.playLie();
      if (event.buzz && event.result !== 'undo') {
        const correct = event.result === 'correct';
        const hasPts = projectorState.settings?.roundType === 'group' || projectorState.settings?.roundType === 'individual_points';
        const pts = (hasPts && event.points) ? ` ${formatSigned(event.points)}` : '';
        showFeedbackFlash(`${event.buzz.name} — ${correct ? 'BENAR' : 'SALAH'}${pts}`, correct ? '#10b981' : '#f43f5e');
      }
      break;
  }
}

// 4a. Badge Penilaian (BENAR / SALAH) & Aturan Poin
const championVerdict = document.getElementById('champion-verdict');
const runner2Verdict = document.getElementById('runner-2-verdict');
const runner3Verdict = document.getElementById('runner-3-verdict');
const ruleCorrect = document.getElementById('rule-correct');
const ruleWrong = document.getElementById('rule-wrong');

function formatSigned(value) {
  const n = Math.round(Number(value) || 0);
  return `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n).toLocaleString('id-ID')}`;
}

function renderVerdict(el, buzz) {
  if (!el) return;
  if (!buzz || !buzz.judged) {
    el.style.display = 'none';
    return;
  }
  const correct = buzz.judged === 'correct';
  const hasPts = projectorState.settings?.roundType === 'group' || projectorState.settings?.roundType === 'individual_points';
  const deltaText = (hasPts && buzz.judgedDelta) ? ` ${formatSigned(buzz.judgedDelta)}` : '';
  el.className = `verdict-badge ${el.classList.contains('verdict-sm') ? 'verdict-sm ' : ''}${correct ? 'is-up' : 'is-down'}`;
  el.textContent = `${correct ? '✓ BENAR' : '✗ SALAH'}${deltaText}`;
  el.style.display = 'inline-flex';
}

function renderRules() {
  const s = projectorState.settings || {};
  if (ruleCorrect) ruleCorrect.textContent = formatSigned(s.pointsCorrect ?? 100);
  if (ruleWrong) ruleWrong.textContent = formatSigned(s.pointsWrong ?? -50);
}

function renderQrOverlay() {
  if (!projQrOverlay) return;
  projQrOverlay.style.display = projectorState.settings?.showQr ? 'flex' : 'none';
}

function escapeHtmlProj(text) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return String(text).replace(/[&<>"']/g, m => map[m]);
}

let podiumRevealed = false;

function renderPodium() {
  if (!projPodiumOverlay || !projPodiumStage) return;
  const rt = projectorState.settings?.roundType;
  const hasPts = rt === 'group' || rt === 'individual_points';
  const teams = projectorState.teams || [];
  const show = Boolean(projectorState.settings?.showPodium) && hasPts && teams.length > 0;
  projPodiumOverlay.style.display = show ? 'flex' : 'none';
  if (!show) {
    podiumRevealed = false;
    return;
  }

  const animateNow = !podiumRevealed;
  podiumRevealed = true;
  projPodiumStage.classList.toggle('no-anim', !animateNow);
  if (projPodiumRest) projPodiumRest.classList.toggle('no-anim', !animateNow);

  if (projPodiumTitle) {
    projPodiumTitle.textContent = rt === 'group' ? 'PODIUM JUARA KELOMPOK' : 'PODIUM JUARA INDIVIDU';
  }

  const sorted = [...teams].sort((a, b) => b.score - a.score);
  const top3 = sorted.slice(0, 3);
  // Urutan visual podium: #2 (kiri), #1 (tengah), #3 (kanan)
  const slots = [];
  if (top3[1]) slots.push({ rank: 2, medal: '🥈', tier: 'silver', team: top3[1] });
  if (top3[0]) slots.push({ rank: 1, medal: '🏆', tier: 'gold', team: top3[0] });
  if (top3[2]) slots.push({ rank: 3, medal: '🥉', tier: 'bronze', team: top3[2] });

  projPodiumStage.innerHTML = slots
    .map(
      ({ rank, medal, tier, team }) => `
      <div class="podium-col is-${tier}" style="--team-color: ${escapeHtmlProj(team.color || '#3b82f6')};">
        <div class="podium-card">
          <div class="podium-medal">${medal}</div>
          <div class="podium-team-name">${escapeHtmlProj(team.name)}</div>
          <div class="podium-team-score">${formatScore(team.score)} <span>poin</span></div>
        </div>
        <div class="podium-step">
          <span class="podium-rank">#${rank}</span>
        </div>
      </div>`
    )
    .join('');

  if (projPodiumRest) {
    const rest = sorted.slice(3);
    if (rest.length > 0) {
      projPodiumRest.style.display = 'flex';
      projPodiumRest.innerHTML = rest
        .map(
          (team, idx) => `
          <div class="podium-rest-pill" style="--team-color: ${escapeHtmlProj(team.color || '#3b82f6')};">
            <span class="podium-rest-rank">#${idx + 4}</span>
            <span class="podium-rest-dot"></span>
            <span class="podium-rest-name">${escapeHtmlProj(team.name)}</span>
            <strong class="podium-rest-score">${formatScore(team.score)}</strong>
          </div>`
        )
        .join('');
    } else {
      projPodiumRest.style.display = 'none';
    }
  }
}

// 4b. Papan Skor Peserta
const scoreboardEl = document.getElementById('scoreboard');
const scoreboardTitleEl = document.getElementById('scoreboard-title');
const scoreboardGrid = document.getElementById('scoreboard-grid');
const scoreCards = new Map(); // id -> { el, nameEl, scoreEl, shown, anim }

function renderScoreboard(change = null) {
  if (!scoreboardEl || !scoreboardGrid) return;
  const rt = projectorState.settings?.roundType;
  const hasPts = rt === 'group' || rt === 'individual_points';
  if (scoreboardTitleEl) {
    scoreboardTitleEl.textContent = rt === 'group' ? 'PAPAN SKOR KELOMPOK' : 'PAPAN SKOR INDIVIDU';
  }
  const teams = projectorState.teams || [];
  const visible = hasPts && (projectorState.settings?.showScoreboard !== false);
  scoreboardEl.style.display = visible ? 'flex' : 'none';
  document.body.classList.toggle('has-scoreboard', visible);

  // Hapus kartu tim yang sudah tidak ada
  const ids = new Set(teams.map(t => t.id));
  for (const [id, card] of scoreCards) {
    if (!ids.has(id)) {
      card.el.remove();
      scoreCards.delete(id);
    }
  }

  let emptyEl = scoreboardGrid.querySelector('.scoreboard-empty');
  if (teams.length === 0) {
    if (!emptyEl) {
      emptyEl = document.createElement('div');
      emptyEl.className = 'scoreboard-empty';
      emptyEl.textContent = rt === 'group'
        ? 'Menunggu daftar kelompok dari panel juri...'
        : 'Skor peserta akan tampil otomatis setelah juri menilai jawaban.';
      scoreboardGrid.appendChild(emptyEl);
    }
    return;
  }
  if (emptyEl) emptyEl.remove();

  const maxScore = teams.length ? Math.max(...teams.map(t => t.score)) : 0;
  const leaderCount = teams.filter(t => t.score === maxScore).length;

  teams.forEach((team, index) => {
    let card = scoreCards.get(team.id);
    if (!card) {
      const el = document.createElement('div');
      el.className = 'score-card';
      el.innerHTML = `
        <span class="score-card-bar"></span>
        <span class="score-card-leader">TERATAS</span>
        <span class="score-card-name"></span>
        <span class="score-card-value">0</span>
      `;
      card = {
        el,
        nameEl: el.querySelector('.score-card-name'),
        scoreEl: el.querySelector('.score-card-value'),
        shown: team.score,
        current: team.score,
        anim: null
      };
      card.scoreEl.textContent = formatScore(team.score);
      scoreCards.set(team.id, card);
    }

    // Jaga urutan DOM sesuai urutan tim dari server
    if (scoreboardGrid.children[index] !== card.el) {
      scoreboardGrid.insertBefore(card.el, scoreboardGrid.children[index] || null);
    }

    card.el.style.setProperty('--team-color', team.color || '#3b82f6');
    card.nameEl.textContent = team.name;
    card.el.classList.toggle('is-leader', maxScore > 0 && team.score === maxScore && leaderCount < teams.length);

    if (card.shown !== team.score) {
      animateScore(card, team.score);
    }
  });

  if (change && change.delta) {
    const card = scoreCards.get(change.id);
    if (card) showScoreDelta(card, change.delta);
  }
}

function formatScore(value) {
  return Math.round(value).toLocaleString('id-ID');
}

// Animasi angka berjalan dari angka yang sedang tampil ke skor baru
function animateScore(card, target) {
  if (card.anim) cancelAnimationFrame(card.anim);
  const from = card.current;
  const duration = 900;
  const start = performance.now();
  card.shown = target;

  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    card.current = from + (target - from) * eased;
    card.scoreEl.textContent = formatScore(card.current);
    card.anim = t < 1 ? requestAnimationFrame(step) : null;
  };
  card.anim = requestAnimationFrame(step);
}

// Chip "+10" / "-5" melayang di atas kartu + efek denyut warna
function showScoreDelta(card, delta) {
  const positive = delta > 0;
  const chip = document.createElement('span');
  chip.className = `score-delta-chip ${positive ? 'is-up' : 'is-down'}`;
  chip.textContent = `${positive ? '+' : '−'}${formatScore(Math.abs(delta))}`;
  card.el.appendChild(chip);
  setTimeout(() => chip.remove(), 1800);

  card.el.classList.remove('pulse-up', 'pulse-down');
  void card.el.offsetWidth; // restart animasi
  card.el.classList.add(positive ? 'pulse-up' : 'pulse-down');
}

// 4. Render Tampilan Proyektor Sesuai State
function renderProjector() {
  const status = projectorState.status;
  const list = projectorState.buzzList || [];
  roundNumber.textContent = projectorState.round || 1;

  if (status === 'ACTIVE') {
    // Bel Terbuka / Siap Berebut
    projectorStatus.className = 'projector-status-box status-box-active';
    projectorStatus.textContent = 'SIAP / BEREBUT BEL';

    standbyView.style.display = 'flex';
    standbyTitle.textContent = 'SIAPKAN JARI ANDA DI ATAS BEL';
    standbyTitle.style.color = '#059669';
    standbySub.textContent = 'Bel sudah terbuka. Peserta tercepat mendapat giliran menjawab.';

    winnerView.style.display = 'none';
  } else if (status === 'LOCKED' && list.length === 0) {
    // Bel Terkunci (Standby)
    projectorStatus.className = 'projector-status-box status-box-locked';
    projectorStatus.textContent = 'MENUNGGU SOAL';

    standbyView.style.display = 'flex';
    standbyTitle.textContent = 'MENUNGGU ABA-ABA JURI';
    standbyTitle.style.color = '#1e3a8a';
    standbySub.textContent = 'Juri akan membuka bel setelah selesai membacakan pertanyaan.';

    winnerView.style.display = 'none';
  } else if (list.length > 0) {
    // Sudah Ada Peserta yang Memencet Bel
    projectorStatus.className = 'projector-status-box status-box-buzzed';
    projectorStatus.textContent = 'BEL DITEKAN';

    standbyView.style.display = 'none';
    winnerView.style.display = 'flex';

    // Tentukan giliran menjawab saat ini: pemenang BENAR diprioritaskan agar spotlight tidak berpindah setelah terjawab benar
    const activeTurn = list.find(b => b.judged === 'correct') || list.find(b => !b.judged) || list[list.length - 1];
    const spotlightEl = document.querySelector('.champion-spotlight');
    const rankBadgeEl = document.querySelector('.champion-rank-badge');
    const timeBadgeEl = document.querySelector('.champion-time-badge');

    if (spotlightEl) {
      spotlightEl.classList.toggle('is-correct', activeTurn.judged === 'correct');
      spotlightEl.classList.toggle('is-wrong', activeTurn.judged === 'wrong');
    }

    if (rankBadgeEl) {
      if (activeTurn.judged === 'correct') rankBadgeEl.textContent = `JAWABAN BENAR (#${activeTurn.rank})`;
      else if (activeTurn.judged === 'wrong') rankBadgeEl.textContent = 'SEMUA SALAH — LANJUT RONDE BERIKUTNYA';
      else if (activeTurn.rank === 1) rankBadgeEl.textContent = 'PEMENANG BEL TERCEPAT';
      else rankBadgeEl.textContent = `GILIRAN MENJAWAB (#${activeTurn.rank})`;
    }
    if (timeBadgeEl) {
      timeBadgeEl.textContent = activeTurn.rank === 1
        ? 'WAKTU TERCEPAT (0 ms)'
        : `ANTREAN #${activeTurn.rank} (+${(activeTurn.deltaMs / 1000).toFixed(3)}s)`;
    }

    championName.textContent = activeTurn.name;
    championName.style.textShadow = 'none';
    renderVerdict(championVerdict, activeTurn);

    // Antrean lainnya selain yang sedang di-spotlight
    const others = list.filter(b => b.rank !== activeTurn.rank);
    if (others.length > 0) {
      runnersRow.style.display = 'flex';

      const r1 = others[0];
      const r1RankEl = runner2.querySelector('.runner-rank');
      runner2.style.display = 'flex';
      if (r1RankEl) r1RankEl.textContent = `#${r1.rank}`;
      runner2Name.textContent = r1.name;
      runner2Delta.textContent = r1.rank === 1 ? '0 ms' : `+${(r1.deltaMs / 1000).toFixed(3)}s`;
      renderVerdict(runner2Verdict, r1);

      if (others.length > 1) {
        const r2 = others[1];
        const r2RankEl = runner3.querySelector('.runner-rank');
        runner3.style.display = 'flex';
        if (r2RankEl) r2RankEl.textContent = `#${r2.rank}`;
        runner3Name.textContent = r2.name;
        runner3Delta.textContent = r2.rank === 1 ? '0 ms' : `+${(r2.deltaMs / 1000).toFixed(3)}s`;
        renderVerdict(runner3Verdict, r2);
      } else {
        runner3.style.display = 'none';
      }
    } else {
      runnersRow.style.display = 'none';
      runner2.style.display = 'none';
      runner3.style.display = 'none';
    }
  }
}

// 5. Animasi Countdown Timer Bar
function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  if (timerBarWrap) {
    timerBarWrap.style.display = 'none';
    timerBarWrap.classList.remove('is-urgent');
  }
}

function startTimer(seconds) {
  if (timerInterval) clearInterval(timerInterval);

  timerBarWrap.style.display = 'flex';
  timerBarWrap.classList.toggle('is-urgent', seconds <= 2);
  if (timerSecondsBadge) timerSecondsBadge.textContent = `${seconds}s`;
  timerBarFill.style.width = '100%';
  timerBarFill.style.transition = 'none';

  // Trigger reflow
  void timerBarFill.offsetWidth;

  timerBarFill.style.transition = `width ${seconds}s linear`;
  timerBarFill.style.width = '0%';

  let remaining = seconds;
  window.soundEngine.playTick(remaining <= 2);

  timerInterval = setInterval(() => {
    remaining -= 1;
    if (remaining > 0) {
      if (timerSecondsBadge) timerSecondsBadge.textContent = `${remaining}s`;
      timerBarWrap.classList.toggle('is-urgent', remaining <= 2);
      window.soundEngine.playTick(remaining <= 2);
    } else {
      clearInterval(timerInterval);
      timerInterval = null;
      if (timerSecondsBadge) timerSecondsBadge.textContent = '0s';
      window.soundEngine.playLie();
      showFeedbackFlash('⏱ WAKTU HABIS!', '#ef4444');
      setTimeout(() => {
        timerBarWrap.style.display = 'none';
        timerBarWrap.classList.remove('is-urgent');
      }, 1200);
    }
  }, 1000);
}

// Visual Flash Notification di Layar Proyektor
function showFeedbackFlash(text, color) {
  let flashEl = document.getElementById('feedback-flash');
  if (!flashEl) {
    flashEl = document.createElement('div');
    flashEl.id = 'feedback-flash';
    flashEl.style.position = 'fixed';
    flashEl.style.top = '35%';
    flashEl.style.left = '50%';
    flashEl.style.transform = 'translate(-50%, -50%)';
    flashEl.style.zIndex = '9999';
    flashEl.style.padding = '1.2rem 3rem';
    flashEl.style.borderRadius = 'var(--radius-full)';
    flashEl.style.fontFamily = 'var(--font-title)';
    flashEl.style.fontSize = '2.5rem';
    flashEl.style.fontWeight = '900';
    flashEl.style.letterSpacing = '0.04em';
    flashEl.style.color = '#fff';
    flashEl.style.boxShadow = 'var(--shadow-gloss), 0 16px 40px rgba(30, 58, 138, 0.3)';
    flashEl.style.pointerEvents = 'none';
    flashEl.style.transition = 'all 0.25s cubic-bezier(0.34, 1.56, 0.64, 1)';
    document.body.appendChild(flashEl);
  }

  flashEl.textContent = text;
  flashEl.style.backgroundColor = color;
  flashEl.style.opacity = '1';
  flashEl.style.transform = 'translate(-50%, -50%) scale(1)';

  setTimeout(() => {
    flashEl.style.opacity = '0';
    flashEl.style.transform = 'translate(-50%, -50%) scale(0.95)';
  }, 1500);
}

// Kontrol dari proyektor butuh PIN juri (diminta sekali, lalu disimpan di perangkat ini)
async function ensureHostAccess() {
  if (isHost) return true;
  if (!socket || !socket.connected) {
    showFeedbackFlash('BELUM TERHUBUNG', '#f43f5e');
    return false;
  }
  const pin = window.prompt('Masukkan PIN juri untuk mengontrol dari layar proyektor:');
  if (!pin || !pin.trim()) return false;
  const res = await window.hostAuth.login(socket, pin.trim());
  isHost = Boolean(res.success);
  if (!isHost) showFeedbackFlash(res.error || 'PIN SALAH', '#f43f5e');
  return isHost;
}

async function sendControl(action, payload = {}, onSuccess = null) {
  enableAudio();
  if (!(await ensureHostAccess())) return;

  socket.emit('CONTROL', { action, payload }, (res) => {
    if (!res) return;
    if (res.success === false) {
      if (res.code === 'UNAUTHORIZED') {
        isHost = false;
        window.hostAuth.clearToken();
      }
      if (res.error) showFeedbackFlash(res.error, '#f43f5e');
      return;
    }
    if (typeof onSuccess === 'function') onSuccess(res);
    if (res.state) {
      projectorState = res.state;
      renderProjector();
      renderScoreboard();
      renderRules();
    }
  });
}

// Shortcut Keyboard untuk Layar Proyektor (Bisa dikontrol via keyboard tanpa tombol UI)
window.addEventListener('keydown', (e) => {
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;

  if (e.code === 'Space') {
    e.preventDefault();
    sendControl('unlock');
  } else if (e.code === 'Enter') {
    e.preventDefault();
    sendControl('reset');
  } else if (e.key === 'k' || e.key === 'K') {
    e.preventDefault();
    sendControl('lock');
  } else if (e.key === 'l' || e.key === 'L') {
    e.preventDefault();
    enableAudio();
    sendControl('judge', { result: 'wrong' });
  } else if (e.key === 't' || e.key === 'T') {
    e.preventDefault();
    enableAudio();
    sendControl('judge', { result: 'correct' });
  } else if (e.key === 'c' || e.key === 'C') {
    e.preventDefault();
    enableAudio();
    sendControl('timer', {}); // durasi mengikuti pengaturan juri
  } else if (e.key === 'r' || e.key === 'R') {
    e.preventDefault();
    sendControl('reset-round', {}, () => showFeedbackFlash('RONDE DI-RESET KE 1', '#3b82f6'));
  } else if (e.key === 's' || e.key === 'S') {
    e.preventDefault();
    const show = projectorState.settings?.showScoreboard === false;
    sendControl('settings', { showScoreboard: show });
  }
});

// Listener Klik Indikator Ronde di Layar Proyektor
const roundIndicatorEl = document.getElementById('round-indicator');
if (roundIndicatorEl) {
  roundIndicatorEl.addEventListener('click', () => {
    sendControl('reset-round', {}, () => showFeedbackFlash('RONDE DI-RESET KE 1', '#3b82f6'));
  });
}

// Inisialisasi
if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', initSocket);
} else {
  initSocket();
}
