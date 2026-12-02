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
      message: 'Games Wishlist: Update games.json',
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

    if (putRes.ok) {
      alert('🚀 Вишлист игр опубликован на GitHub!\nСайт обновится в течение 15–30 секунд.');
    } else {
      const errData = await putRes.json().catch(() => ({}));
      alert('Ошибка при публикации: ' + (errData.message || 'Проверьте токен'));
    }
  } catch (err) {
    alert('Сетевая ошибка: ' + err.message);
  } finally {
    btn.textContent = '💾 Опубликовать на GitHub';
    btn.disabled = false;
  }
}

// --- EVENT LISTENERS ---
function setupGamesEventListeners() {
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
