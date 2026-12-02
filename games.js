// State
let allGames = [];
let currentGameFilter = 'Все';
let gameSearchQuery = '';

const GITHUB_OWNER = "Uzapax";
const GITHUB_REPO = "copper-dub";

// DOM Elements
const gamesGrid = document.getElementById('games-grid');
const filterPills = document.querySelectorAll('.pill');
const searchInput = document.getElementById('games-search-input');
const statTotal = document.getElementById('stat-games-total');
const statDone = document.getElementById('stat-games-done');
const statTodo = document.getElementById('stat-games-todo');
const gamesAdminModal = document.getElementById('games-admin-modal');
const gamesAdminList = document.getElementById('games-admin-list');

// --- THEME SWITCHER (Shared with main site) ---
function initTheme() {
  const savedTheme = localStorage.getItem('copperdub_theme') || 'white';
  applyTheme(savedTheme);

  const themeBtn = document.getElementById('theme-toggle-btn');
  if (themeBtn) {
    themeBtn.addEventListener('click', toggleTheme);
  }
}

function applyTheme(themeName) {
  const icon = document.getElementById('theme-icon');
  const label = document.getElementById('theme-label');
  const isWhite = (themeName === 'white' || themeName === 'copper' || themeName === 'light');

  if (isWhite) {
    document.body.classList.add('theme-white');
    document.body.classList.add('theme-copper');
    if (icon) icon.textContent = '☀️';
    if (label) label.textContent = 'Белая тема';
  } else {
    document.body.classList.remove('theme-white');
    document.body.classList.remove('theme-copper');
    if (icon) icon.textContent = '🌙';
    if (label) label.textContent = 'Тёмная тема';
  }
}

function toggleTheme() {
  const isWhite = document.body.classList.contains('theme-white') || document.body.classList.contains('theme-copper');
  const nextTheme = isWhite ? 'dark' : 'white';
  localStorage.setItem('copperdub_theme', nextTheme);
  applyTheme(nextTheme);
}

// --- STEAM / POSTER URL HELPER ---
function normalizePosterUrl(rawUrl) {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  const steamMatch = trimmed.match(/store\.steampowered\.com\/app\/(\d+)/i);
  if (steamMatch) {
    return `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${steamMatch[1]}/library_600x900.jpg`;
  }
  return trimmed;
}

// --- INIT ---
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  if (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData) {
    window.Telegram.WebApp.ready();
    window.Telegram.WebApp.expand();
    document.body.classList.add('inside-telegram');
  }
  loadGamesList();
  setupGamesEventListeners();
  checkGamesAuthStatus();
});

async function loadGamesList() {
  try {
    const res = await fetch('./games.json?v=' + Date.now());
    if (res.ok) {
      allGames = await res.json();
    } else {
      allGames = [];
    }
  } catch (e) {
    console.error('Error loading games.json:', e);
    allGames = [];
  }
  updateGamesStats();
  renderGamesGrid();
}

function updateGamesStats() {
  const total = allGames.length;
  const done = allGames.filter(g => g.status === 'Пройдено').length;
  const todo = allGames.filter(g => g.status !== 'Пройдено').length;

  if (statTotal) statTotal.textContent = total;
  if (statDone) statDone.textContent = done;
  if (statTodo) statTodo.textContent = todo;
}

function renderGamesGrid() {
  const filtered = allGames.filter(g => {
    const matchFilter = currentGameFilter === 'Все' || g.status === currentGameFilter;
    const matchSearch = !gameSearchQuery ||
      (g.title && g.title.toLowerCase().includes(gameSearchQuery)) ||
      (g.note && g.note.toLowerCase().includes(gameSearchQuery));
    return matchFilter && matchSearch;
  });

  if (filtered.length === 0) {
    gamesGrid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 48px 0;">В этой категории пока нет игр.</div>`;
    return;
  }

  gamesGrid.innerHTML = filtered.map(game => {
    let statusClass = 'game-badge-todo';
    let statusLabel = '⏳ В планах';
    let cardExtraClass = '';

    if (game.status === 'Пройдено') {
      statusClass = 'game-badge-done';
      statusLabel = '✅ Пройдено';
      cardExtraClass = 'is-done';
    } else if (game.status === 'Прохожу') {
      statusClass = 'game-badge-playing';
      statusLabel = '🎮 Прохожу';
      cardExtraClass = 'is-playing';
    }

    const poster = game.poster_url || 'https://via.placeholder.com/300x420?text=Нет+постера';

    return `
      <div class="game-card ${cardExtraClass}">
        <div class="game-poster-wrap">
          <img class="game-poster" src="${poster}" alt="${escapeHtml(game.title)}" loading="lazy" onerror="this.src='https://via.placeholder.com/300x420?text=Нет+постера'">
          <span class="game-status-badge ${statusClass}">${statusLabel}</span>
        </div>
        <div class="game-card-body">
          <h3 class="game-title" title="${escapeHtml(game.title)}">${escapeHtml(game.title)}</h3>
          ${game.note ? `<p class="game-note">${escapeHtml(game.note)}</p>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// --- ADMIN AUTHENTICATION (TOKEN ONLY) ---
function isUserAdminAuthorized() {
  const token = localStorage.getItem('copperdub_gh_token');
  return Boolean(token && (token.startsWith('ghp_') || token.startsWith('github_pat_')));
}

function getGitHubToken() {
  const input = document.getElementById('games-adm-gh-token');
  if (input && input.value.trim()) {
    localStorage.setItem('copperdub_gh_token', input.value.trim());
    return input.value.trim();
  }
  return localStorage.getItem('copperdub_gh_token') || "";
}

function checkGamesAuthStatus() {
  const isAuth = isUserAdminAuthorized();
  const btnOpen = document.getElementById('btn-open-games-admin');
  if (btnOpen) {
    btnOpen.style.display = isAuth ? 'inline-flex' : 'none';
  }
}

function checkGamesAdminAccessAndOpen() {
  if (isUserAdminAuthorized()) {
    openGamesAdminModal();
    return;
  }

  const entered = prompt('🔐 Вход в админ-панель Copper Dub:\nВведите ваш GitHub Personal Access Token (ghp_...):\n\n(Обычные пароли отключены. Доступ только по личному токену владельца)');
  if (!entered) return;

  const trimmed = entered.trim();
  if (trimmed.startsWith('ghp_') || trimmed.startsWith('github_pat_')) {
    localStorage.setItem('copperdub_gh_token', trimmed);
    localStorage.setItem('copperdub_admin_auth', '1');
    checkGamesAuthStatus();
    openGamesAdminModal();
  } else {
    alert('❌ Доступ запрещён! Вход возможен только по личному GitHub токену (ghp_...).');
  }
}

function logoutGamesAdmin() {
  if (confirm('Выйти из панели управления и удалить токен из этого браузера?')) {
    localStorage.removeItem('copperdub_gh_token');
    localStorage.removeItem('copperdub_admin_auth');
    closeGamesAdminModal();
    checkGamesAuthStatus();
  }
}

// --- ADMIN MODAL & CRUD ---
function openGamesAdminModal() {
  const tokenInput = document.getElementById('games-adm-gh-token');
  const savedToken = localStorage.getItem('copperdub_gh_token');
  if (tokenInput && savedToken) {
    tokenInput.value = savedToken;
  }
  renderGamesAdminList();
  gamesAdminModal.classList.add('active');
  gamesAdminModal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeGamesAdminModal() {
  updateGamesStats();
  renderGamesGrid();
  gamesAdminModal.classList.remove('active');
  gamesAdminModal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function renderGamesAdminList() {
  if (!allGames || allGames.length === 0) {
    gamesAdminList.innerHTML = `<div style="text-align:center; color:var(--text-muted); padding:24px;">Список игр пуст. Добавьте первую игру выше!</div>`;
    return;
  }

  gamesAdminList.innerHTML = allGames.map((g, idx) => {
    const poster = g.poster_url || 'https://via.placeholder.com/60x85?text=Нет';
    return `
      <div class="game-adm-row" data-idx="${idx}">
        <img src="${poster}" alt="" class="game-adm-thumb" onerror="this.src='https://via.placeholder.com/60x85?text=Нет'">
        <div class="game-adm-fields">
          <input type="text" class="game-adm-title" value="${escapeHtml(g.title)}" placeholder="Название игры" oninput="updateGameField(${idx}, 'title', this.value)">
          <input type="url" class="game-adm-poster" value="${escapeHtml(g.poster_url || '')}" placeholder="URL постера или ссылка на Steam" oninput="updateGamePoster(${idx}, this)">
          <input type="text" class="game-adm-note" value="${escapeHtml(g.note || '')}" placeholder="Заметка (необязательно)" oninput="updateGameField(${idx}, 'note', this.value)">
        </div>
        <div class="game-adm-status-btns">
          <button type="button" class="btn-status ${g.status === 'В планах' ? 'active todo' : ''}" onclick="setGameStatus(${idx}, 'В планах')" title="В планах">⏳</button>
          <button type="button" class="btn-status ${g.status === 'Прохожу' ? 'active playing' : ''}" onclick="setGameStatus(${idx}, 'Прохожу')" title="Прохожу">🎮</button>
          <button type="button" class="btn-status ${g.status === 'Пройдено' ? 'active done' : ''}" onclick="setGameStatus(${idx}, 'Пройдено')" title="Пройдено">✅</button>
          <button type="button" class="btn-del-ep" onclick="deleteGame(${idx})" title="Удалить игру">🗑</button>
        </div>
      </div>
    `;
  }).join('');
}

function updateGameField(idx, field, val) {
  if (!allGames[idx]) return;
  allGames[idx][field] = val.trim();
  updateGamesStats();
  renderGamesGrid();
}

function updateGamePoster(idx, inputEl) {
  if (!allGames[idx]) return;
  const normalized = normalizePosterUrl(inputEl.value);
  allGames[idx].poster_url = normalized;
  if (normalized !== inputEl.value.trim()) {
    inputEl.value = normalized;
  }
  const row = inputEl.closest('.game-adm-row');
  const thumb = row ? row.querySelector('.game-adm-thumb') : null;
  if (thumb) thumb.src = normalized || 'https://via.placeholder.com/60x85?text=Нет';
  renderGamesGrid();
}

function setGameStatus(idx, status) {
  if (!allGames[idx]) return;
  allGames[idx].status = status;
  updateGamesStats();
  renderGamesGrid();
  renderGamesAdminList();
}

function deleteGame(idx) {
  if (!allGames[idx]) return;
  if (confirm(`Удалить игру «${allGames[idx].title}» из вишлиста?`)) {
    allGames.splice(idx, 1);
    updateGamesStats();
    renderGamesGrid();
    renderGamesAdminList();
  }
}

async function commitGamesJsonToGitHub(token, commitMessage = 'Games Wishlist: Update games.json') {
  const contentStr = JSON.stringify(allGames, null, 2);
  const bytes = new TextEncoder().encode(contentStr);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const contentB64 = btoa(binary);

  const getUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/games.json`;
  const checkRes = await fetch(getUrl, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/vnd.github+json'
    }
  });

  let sha = null;
  if (checkRes.ok) {
    const existing = await checkRes.json();
    sha = existing.sha;
  }

  const payload = {
    message: commitMessage,
    content: contentB64
  };
  if (sha) payload.sha = sha;

  const putRes = await fetch(getUrl, {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/vnd.github+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!putRes.ok) {
    const errData = await putRes.json().catch(() => ({}));
    throw new Error(errData.message || 'Ошибка при публикации (проверьте токен)');
  }
}

async function publishGamesToGitHub() {
  const token = getGitHubToken();
  if (!token) {
    alert('Укажите ваш GitHub токен в поле вверху админки.');
    return;
  }

  const btn = document.getElementById('btn-games-save-github');
  btn.textContent = '⏳ Публикация...';
  btn.disabled = true;

  try {
    await commitGamesJsonToGitHub(token, 'Games Wishlist: Update games.json');
    alert('🚀 Вишлист игр опубликован на GitHub!\nСайт обновится в течение 15–30 секунд.');
  } catch (err) {
    alert('Ошибка: ' + err.message);
  } finally {
    btn.textContent = '💾 Опубликовать на GitHub';
    btn.disabled = false;
  }
}

// --- VERTICAL ROULETTE RANDOMIZER ---
let rouletteWinner = null;
let rouletteSpinning = false;
const ROULETTE_ITEM_HEIGHT = 96; // px (88px card + 8px gap)

function openRouletteModal() {
  const candidates = allGames.filter(g => g.status === 'В планах');
  if (candidates.length === 0) {
    alert('Нет игр со статусом «⏳ В планах»! Добавьте новые игры или поменяйте статус.');
    return;
  }

  const modal = document.getElementById('game-roulette-modal');
  modal.classList.add('active');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  spinGameRoulette();
}

function closeRouletteModal() {
  const modal = document.getElementById('game-roulette-modal');
  if (!modal) return;
  modal.classList.remove('active');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function spinGameRoulette() {
  if (rouletteSpinning) return;
  const candidates = allGames.filter(g => g.status === 'В планах');
  if (candidates.length === 0) return;

  rouletteSpinning = true;
  rouletteWinner = null;

  const heading = document.getElementById('roulette-heading');
  const statusMsg = document.getElementById('roulette-status-msg');
  const btnAccept = document.getElementById('btn-roulette-accept');
  const btnRespin = document.getElementById('btn-roulette-respin');
  const track = document.getElementById('roulette-reel-track');

  if (heading) heading.textContent = 'Крутим барабан...';
  if (statusMsg) statusMsg.textContent = '';
  if (btnAccept) btnAccept.style.display = 'none';
  if (btnRespin) btnRespin.disabled = true;

  // Pick winner uniformly at random
  const winnerIdx = Math.floor(Math.random() * candidates.length);
  const winner = candidates[winnerIdx];
  rouletteWinner = winner;

  // Build reel of 36 items, placing winner at index 30
  const TOTAL_SLOTS = 36;
  const WINNER_SLOT = 30;
  const reelItems = [];
  for (let i = 0; i < TOTAL_SLOTS; i++) {
    if (i === WINNER_SLOT) {
      reelItems.push(winner);
    } else {
      reelItems.push(candidates[Math.floor(Math.random() * candidates.length)]);
    }
  }

  track.style.transition = 'none';
  track.style.transform = 'translateY(0px)';

  track.innerHTML = reelItems.map((g, i) => {
    const poster = g.poster_url || 'https://via.placeholder.com/120x80?text=No+Art';
    return `
      <div class="roulette-reel-item" data-slot="${i}">
        <img src="${poster}" alt="" class="roulette-reel-thumb" onerror="this.src='https://via.placeholder.com/120x80?text=No+Art'">
        <div class="roulette-reel-info">
          <div class="roulette-reel-title">${escapeHtml(g.title)}</div>
          ${g.note ? `<div class="roulette-reel-note">${escapeHtml(g.note)}</div>` : ''}
        </div>
      </div>
    `;
  }).join('');

  // Viewport height = 280px -> center is at 140px. Card height is 88px (center at 44px).
  // Target Y so WINNER_SLOT center aligns with viewport center (140px):
  const viewportCenter = 140;
  const cardCenter = 44;
  const jitter = Math.floor(Math.random() * 16) - 8; // small natural offset inside card
  const targetY = -(WINNER_SLOT * ROULETTE_ITEM_HEIGHT - (viewportCenter - cardCenter) + jitter);

  // Trigger CSS transition on next animation frame
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      track.style.transition = 'transform 3.4s cubic-bezier(0.12, 0.85, 0.18, 1)';
      track.style.transform = `translateY(${targetY}px)`;
    });
  });

  setTimeout(() => {
    rouletteSpinning = false;
    if (btnRespin) btnRespin.disabled = false;

    const winCard = track.querySelector(`.roulette-reel-item[data-slot="${WINNER_SLOT}"]`);
    if (winCard) winCard.classList.add('is-winner');

    if (heading) heading.textContent = `🎉 Выпало: ${winner.title}!`;

    if (isUserAdminAuthorized()) {
      if (btnAccept) {
        btnAccept.style.display = 'inline-flex';
        btnAccept.disabled = false;
        btnAccept.textContent = '🎮 Играем! (В процессе + сохранить)';
      }
    } else {
      if (statusMsg) {
        statusMsg.textContent = 'Авторизуйтесь в админке, чтобы сразу отметить игру «В процессе» на сайте.';
      }
    }
  }, 3550);
}

async function confirmRouletteWinner() {
  if (!rouletteWinner) return;
  const token = getGitHubToken();
  if (!token) {
    alert('Войдите в админку по GitHub-токену, чтобы сохранить статус в базу.');
    return;
  }

  const btnAccept = document.getElementById('btn-roulette-accept');
  const statusMsg = document.getElementById('roulette-status-msg');
  if (btnAccept) {
    btnAccept.disabled = true;
    btnAccept.textContent = '⏳ Сохраняю в базу...';
  }

  rouletteWinner.status = 'Прохожу';
  updateGamesStats();
  renderGamesGrid();
  if (gamesAdminList) renderGamesAdminList();

  try {
    await commitGamesJsonToGitHub(token, `Roulette: Set '${rouletteWinner.title}' to Прохожу`);
    if (btnAccept) btnAccept.style.display = 'none';
    if (statusMsg) {
      statusMsg.innerHTML = `✅ Игра <b>${escapeHtml(rouletteWinner.title)}</b> отмечена как «🎮 Прохожу» и сохранена в базу на GitHub!`;
    }
  } catch (err) {
    if (btnAccept) {
      btnAccept.disabled = false;
      btnAccept.textContent = '🎮 Играем! (В процессе + сохранить)';
    }
    if (statusMsg) {
      statusMsg.textContent = '❌ Ошибка сохранения на GitHub: ' + err.message;
    }
  }
}

// --- RAWG GAME SEARCH ---
const RAWG_API_KEY = "f922d5480ef34f1f9d161727d2ee5cab";
let rawgSearchResults = [];
let rawgDebounceTimer = null;

function optimizeRawgImage(url) {
  if (!url) return '';
  return url.replace('https://media.rawg.io/media/', 'https://media.rawg.io/media/resize/640/-/');
}

async function searchGamesViaRawg(query) {
  const resultsEl = document.getElementById('rawg-search-results');
  if (!resultsEl) return;

  const q = (query || '').trim();
  if (q.length < 2) {
    resultsEl.innerHTML = '';
    rawgSearchResults = [];
    return;
  }

  resultsEl.innerHTML = `<div class="rawg-loading">⏳ Ищем «${escapeHtml(q)}»...</div>`;

  try {
    const url = `https://api.rawg.io/api/games?key=${RAWG_API_KEY}&search=${encodeURIComponent(q)}&page_size=6`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    rawgSearchResults = data.results || [];

    if (rawgSearchResults.length === 0) {
      resultsEl.innerHTML = `<div class="rawg-empty">Ничего не найдено по запросу «${escapeHtml(q)}». Попробуйте написать на английском!</div>`;
      return;
    }

    resultsEl.innerHTML = rawgSearchResults.map((g, idx) => {
      const thumb = optimizeRawgImage(g.background_image) || 'https://via.placeholder.com/120x80?text=No+Art';
      const year = g.released ? g.released.slice(0, 4) : '';
      const platforms = (g.parent_platforms || []).map(p => p.platform.name).slice(0, 3).join(', ');
      const meta = [year, platforms].filter(Boolean).join(' • ');
      const alreadyAdded = allGames.some(existing => existing.title.toLowerCase() === g.name.toLowerCase());

      return `
        <div class="rawg-result-card">
          <img src="${thumb}" alt="${escapeHtml(g.name)}" class="rawg-result-thumb" loading="lazy">
          <div class="rawg-result-info">
            <div class="rawg-result-title">${escapeHtml(g.name)}</div>
            <div class="rawg-result-meta">${escapeHtml(meta || 'Игра')}</div>
          </div>
          <button type="button" class="btn btn-sm ${alreadyAdded ? 'btn-secondary' : 'btn-primary'}" onclick="addGameFromRawg(${idx}, this)">
            ${alreadyAdded ? '✓ Уже в списке' : '➕ Добавить'}
          </button>
        </div>
      `;
    }).join('');
  } catch (err) {
    console.error('RAWG search error:', err);
    resultsEl.innerHTML = `<div class="rawg-empty">Ошибка поиска RAWG: ${escapeHtml(err.message)}</div>`;
  }
}

function addGameFromRawg(idx, btnEl) {
  const g = rawgSearchResults[idx];
  if (!g) return;

  const statusSel = document.getElementById('rawg-default-status');
  const chosenStatus = statusSel ? statusSel.value : 'В планах';
  const newId = allGames.reduce((max, item) => (item.id > max ? item.id : max), 0) + 1;

  allGames.unshift({
    id: newId,
    title: g.name,
    status: chosenStatus,
    poster_url: optimizeRawgImage(g.background_image),
    note: ''
  });

  updateGamesStats();
  renderGamesGrid();
  renderGamesAdminList();

  if (btnEl) {
    btnEl.textContent = '✓ Добавлено!';
    btnEl.classList.remove('btn-primary');
    btnEl.classList.add('btn-secondary');
  }
}

// --- EVENT LISTENERS ---
function setupGamesEventListeners() {
  const rawgInput = document.getElementById('rawg-search-input');
  const rawgBtn = document.getElementById('btn-rawg-search');
  if (rawgInput) {
    rawgInput.addEventListener('input', () => {
      clearTimeout(rawgDebounceTimer);
      rawgDebounceTimer = setTimeout(() => {
        searchGamesViaRawg(rawgInput.value);
      }, 420);
    });
    rawgInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        clearTimeout(rawgDebounceTimer);
        searchGamesViaRawg(rawgInput.value);
      }
    });
  }
  if (rawgBtn && rawgInput) {
    rawgBtn.addEventListener('click', () => {
      clearTimeout(rawgDebounceTimer);
      searchGamesViaRawg(rawgInput.value);
    });
  }
  filterPills.forEach(pill => {
    pill.addEventListener('click', () => {
      filterPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      currentGameFilter = pill.dataset.filter;
      renderGamesGrid();
    });
  });

  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      gameSearchQuery = e.target.value.trim().toLowerCase();
      renderGamesGrid();
    });
  }

  // Add new game form
  const addForm = document.getElementById('games-add-form');
  if (addForm) {
    addForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const titleInput = document.getElementById('new-game-title');
      const posterInput = document.getElementById('new-game-poster');
      const statusInput = document.getElementById('new-game-status');
      const noteInput = document.getElementById('new-game-note');

      const title = titleInput.value.trim();
      if (!title) return;

      const newId = allGames.reduce((max, g) => (g.id > max ? g.id : max), 0) + 1;
      allGames.unshift({
        id: newId,
        title: title,
        status: statusInput.value || 'В планах',
        poster_url: normalizePosterUrl(posterInput.value),
        note: noteInput.value.trim()
      });

      titleInput.value = '';
      posterInput.value = '';
      noteInput.value = '';

      updateGamesStats();
      renderGamesGrid();
      renderGamesAdminList();
    });
  }

  // Modal close handlers
  document.getElementById('games-admin-close-x').addEventListener('click', closeGamesAdminModal);
  document.getElementById('games-admin-close-backdrop').addEventListener('click', closeGamesAdminModal);

  const btnRoulette = document.getElementById('btn-open-roulette');
  if (btnRoulette) btnRoulette.addEventListener('click', openRouletteModal);

  const btnRouletteCloseX = document.getElementById('roulette-close-x');
  const btnRouletteBackdrop = document.getElementById('roulette-close-backdrop');
  if (btnRouletteCloseX) btnRouletteCloseX.addEventListener('click', closeRouletteModal);
  if (btnRouletteBackdrop) btnRouletteBackdrop.addEventListener('click', closeRouletteModal);

  const btnRespin = document.getElementById('btn-roulette-respin');
  const btnAccept = document.getElementById('btn-roulette-accept');
  if (btnRespin) btnRespin.addEventListener('click', spinGameRoulette);
  if (btnAccept) btnAccept.addEventListener('click', confirmRouletteWinner);

  document.getElementById('btn-games-save-github').addEventListener('click', publishGamesToGitHub);
  document.getElementById('btn-games-logout').addEventListener('click', logoutGamesAdmin);

  const btnOpenAdmin = document.getElementById('btn-open-games-admin');
  if (btnOpenAdmin) {
    btnOpenAdmin.addEventListener('click', checkGamesAdminAccessAndOpen);
  }

  // Secret admin openers (hotkey, 3x logo click, footer brand, ?admin)
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey && e.shiftKey && (e.key === 'A' || e.key === 'a' || e.code === 'KeyA')) ||
        (e.altKey && (e.key === 'a' || e.key === 'A' || e.code === 'KeyA'))) {
      e.preventDefault();
      checkGamesAdminAccessAndOpen();
    }
    if (e.key === 'Escape') {
      closeGamesAdminModal();
      closeRouletteModal();
    }
  });

  let logoClicks = 0;
  let logoTimer = null;
  const headerLogo = document.getElementById('header-logo');
  if (headerLogo) {
    headerLogo.addEventListener('click', () => {
      logoClicks++;
      clearTimeout(logoTimer);
      if (logoClicks >= 3) {
        logoClicks = 0;
        checkGamesAdminAccessAndOpen();
      } else {
        logoTimer = setTimeout(() => { logoClicks = 0; }, 1200);
      }
    });
  }

  const footerBrand = document.getElementById('footer-brand');
  if (footerBrand) {
    footerBrand.addEventListener('click', checkGamesAdminAccessAndOpen);
  }

  if (window.location.hash === '#admin' || window.location.search.includes('admin')) {
    setTimeout(checkGamesAdminAccessAndOpen, 400);
  }
}
