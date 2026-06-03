/* ============================================================
   POMODORO — app.js
   ============================================================ */

'use strict';

const STORAGE_KEY  = 'pomo_records_v2';
const SETTINGS_KEY = 'pomo_settings_v2';

let settings = { focusMin: 25, focusMax: 30, setsCount: 4 };
let timerState = {
  phase: 'work',
  remaining: 0, total: 0,
  running: false,
  currentFocus: 0, currentBreak: 0,
  completedSets: 0,
  interval: null
};
let timeVisible = true;

/* ============================================================
   STORAGE
   ============================================================ */

function loadSettings() {
  try {
    const s = localStorage.getItem(SETTINGS_KEY);
    if (s) settings = { ...settings, ...JSON.parse(s) };
  } catch (e) {}
}

function saveSettingsToStorage() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
}

function getRecords() {
  try {
    const r = localStorage.getItem(STORAGE_KEY);
    return r ? JSON.parse(r) : {};
  } catch (e) { return {}; }
}

function saveRecord(dateStr, minutes, sets) {
  const rec = getRecords();
  if (!rec[dateStr]) rec[dateStr] = { minutes: 0, sets: 0 };
  rec[dateStr].minutes += minutes;
  rec[dateStr].sets    += sets;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(rec)); } catch (e) {}
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

/* ============================================================
   HELPERS
   ============================================================ */

function getBreakTime(focusMin) {
  if (focusMin < 15) return 3;
  if (focusMin < 30) return 5;
  if (focusMin < 40) return 8;
  if (focusMin < 50) return 10;
  return 15;
}

function randFocus() {
  const { focusMin, focusMax } = settings;
  if (focusMin >= focusMax) return focusMin;
  return Math.floor(Math.random() * (focusMax - focusMin + 1)) + focusMin;
}

/* ============================================================
   ALARM
   ============================================================ */

function playAlarm(type) {
  if (!document.getElementById('alarm-toggle').checked) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const freqs = type === 'work' ? [880, 660, 880] : [440, 550];
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.frequency.value = f;
      o.type = 'sine';
      const t = ctx.currentTime + i * 0.28;
      g.gain.setValueAtTime(0.3, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      o.start(t); o.stop(t + 0.45);
    });
  } catch (e) {}
  if ('vibrate' in navigator) {
    navigator.vibrate(type === 'work' ? [200, 100, 200] : [300]);
  }
}

/* ============================================================
   TIMER CORE
   ============================================================ */

function initTimerPhase() {
  if (timerState.phase === 'work') {
    timerState.currentFocus = randFocus();
    timerState.currentBreak = getBreakTime(timerState.currentFocus);
    timerState.total = timerState.currentFocus * 60;
  } else {
    timerState.total = timerState.currentBreak * 60;
  }
  timerState.remaining = timerState.total;
  renderTimer();
}

function toggleTimer() {
  if (timerState.remaining === 0 || timerState.total === 0) initTimerPhase();
  timerState.running = !timerState.running;
  const btn = document.getElementById('btn-start');
  if (timerState.running) {
    btn.textContent = '一時停止';
    timerState.interval = setInterval(tick, 1000);
  } else {
    btn.textContent = '再開';
    clearInterval(timerState.interval);
  }
}

function tick() {
  timerState.remaining--;
  if (timerState.remaining <= 0) {
    phaseComplete();
  } else {
    renderTimer();
  }
}

function phaseComplete() {
  clearInterval(timerState.interval);
  timerState.running = false;
  const btn = document.getElementById('btn-start');

  if (timerState.phase === 'work') {
    playAlarm('break');
    saveRecord(todayStr(), timerState.currentFocus, 1);
    timerState.completedSets++;
    timerState.phase = 'break';
    btn.textContent = '休憩を開始';
    btn.classList.add('break-mode');
  } else {
    playAlarm('work');
    timerState.phase = 'work';
    btn.textContent = '集中を開始';
    btn.classList.remove('break-mode');
  }

  initTimerPhase();
  renderTodayStats();
}

function resetTimer() {
  clearInterval(timerState.interval);
  timerState.running = false;
  timerState.phase = 'work';
  timerState.remaining = 0;
  timerState.total = 0;
  timerState.currentFocus = 0;
  timerState.currentBreak = 0;
  const btn = document.getElementById('btn-start');
  btn.textContent = '開始';
  btn.classList.remove('break-mode');
  renderTimer();
}

function skipPhase() {
  clearInterval(timerState.interval);
  timerState.running = false;
  timerState.remaining = 0;
  phaseComplete();
}

/* ============================================================
   TIME VISIBILITY TOGGLE
   ============================================================ */

function toggleTimeVisibility() {
  timeVisible = !timeVisible;
  const mask = document.getElementById('time-mask');
  const eyeBtn = document.getElementById('eye-btn');

  if (timeVisible) {
    mask.classList.remove('visible');
    eyeBtn.setAttribute('aria-label', '残り時間を隠す');
    eyeBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16">
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
        <circle cx="12" cy="12" r="3"/>
      </svg>`;
  } else {
    mask.classList.add('visible');
    eyeBtn.setAttribute('aria-label', '残り時間を表示する');
    eyeBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
        <line x1="1" y1="1" x2="23" y2="23"/>
      </svg>`;
  }
  updateMaskDots();
}

function updateMaskDots() {
  document.querySelectorAll('.mask-dot').forEach(d => {
    d.className = 'mask-dot ' + (timerState.phase === 'break' ? 'break' : '');
  });
}

/* ============================================================
   RENDER TIMER
   ============================================================ */

function renderTimer() {
  const { remaining, total, phase, currentFocus, currentBreak, completedSets } = timerState;
  const m = Math.floor(remaining / 60);
  const s = remaining % 60;

  // Time display
  const el = document.getElementById('time-display');
  el.textContent = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  el.className = 'time-display ' + phase;

  // Phase badge
  const badge = document.getElementById('phase-badge');
  badge.textContent = phase === 'work' ? '集中時間' : '休憩中';
  badge.className = 'phase-badge' + (phase === 'break' ? ' break' : '');

  // Ring progress
  const arc = document.getElementById('ring-progress');
  const circumference = 553;
  const progress = total > 0 ? 1 - remaining / total : 0;
  arc.style.strokeDashoffset = circumference * (1 - progress);
  arc.style.stroke = phase === 'work' ? 'var(--tomato)' : 'var(--green)';

  // Info values
  document.getElementById('current-focus-val').textContent = currentFocus ? currentFocus + ' 分' : '—';
  document.getElementById('current-break-val').textContent = currentBreak ? currentBreak + ' 分' : '—';

  // Set dots
  const setsEl = document.getElementById('sets-display');
  setsEl.innerHTML = '';
  const doneSets = completedSets % settings.setsCount;
  for (let i = 0; i < settings.setsCount; i++) {
    const dot = document.createElement('div');
    const isDone    = i < doneSets;
    const isCurrent = i === doneSets && phase === 'work';
    dot.className = 'set-dot' + (isDone ? ' done' : '') + (isCurrent ? ' current' : '');
    setsEl.appendChild(dot);
  }

  // Mask dots
  updateMaskDots();
}

function renderTodayStats() {
  const rec = getRecords();
  const t = rec[todayStr()];
  document.getElementById('today-total').textContent = (t ? t.minutes : 0) + ' 分';
  document.getElementById('today-sets').textContent  = (t ? t.sets    : 0) + ' 回';
}

/* ============================================================
   TABS
   ============================================================ */

function switchTab(tab) {
  document.querySelectorAll('.tab').forEach((el, i) => {
    const names = ['timer', 'settings', 'records'];
    el.classList.toggle('active', names[i] === tab);
    el.setAttribute('aria-selected', names[i] === tab ? 'true' : 'false');
  });
  document.querySelectorAll('.panel').forEach(el => el.classList.remove('active'));
  document.getElementById('panel-' + tab).classList.add('active');
  if (tab === 'records') renderRecords();
  if (tab === 'settings') renderSettingsUI();
}

/* ============================================================
   SETTINGS
   ============================================================ */

function updateSettings() {
  let min = parseInt(document.getElementById('focus-min').value);
  let max = parseInt(document.getElementById('focus-max').value);
  if (min > max) {
    if (event.target.id === 'focus-min') { document.getElementById('focus-min').value = max; min = max; }
    else { document.getElementById('focus-max').value = min; max = min; }
  }
  document.getElementById('focus-min-val').textContent = min + '分';
  document.getElementById('focus-max-val').textContent = max + '分';
  document.getElementById('sets-count-val').textContent = document.getElementById('sets-count').value + '回';
  renderBreakTable(min, max);
}

function renderBreakTable(min, max) {
  const allVals = [];
  for (let v = Math.min(5, min); v <= Math.max(60, max); v++) allVals.push(v);
  const grouped = {};
  allVals.forEach(v => {
    const bk = getBreakTime(v);
    if (!grouped[bk]) grouped[bk] = [];
    grouped[bk].push(v);
  });
  let html = '';
  Object.entries(grouped).forEach(([bk, vs]) => {
    const fMin = Math.min(...vs), fMax = Math.max(...vs);
    const inRange = vs.some(v => v >= min && v <= max);
    const label = fMin === fMax ? fMin + '分' : fMin + '〜' + fMax + '分';
    html += `<tr class="${inRange ? 'in-range' : ''}"><td>${label}の集中</td><td>${bk}分休憩</td></tr>`;
  });
  document.getElementById('break-table').innerHTML = html;
}

function renderSettingsUI() {
  document.getElementById('focus-min').value = settings.focusMin;
  document.getElementById('focus-max').value = settings.focusMax;
  document.getElementById('sets-count').value = settings.setsCount;
  document.getElementById('focus-min-val').textContent = settings.focusMin + '分';
  document.getElementById('focus-max-val').textContent = settings.focusMax + '分';
  document.getElementById('sets-count-val').textContent = settings.setsCount + '回';
  renderBreakTable(settings.focusMin, settings.focusMax);
}

function saveSettings() {
  settings.focusMin  = parseInt(document.getElementById('focus-min').value);
  settings.focusMax  = parseInt(document.getElementById('focus-max').value);
  settings.setsCount = parseInt(document.getElementById('sets-count').value);
  saveSettingsToStorage();
  resetTimer();
  alert('設定を保存しました！');
}

/* ============================================================
   RECORDS
   ============================================================ */

function renderRecords() {
  const rec = getRecords();
  const now = new Date();

  // Month stats
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  let monthMins = 0, monthSets = 0;
  Object.entries(rec).forEach(([d, v]) => {
    if (d >= monthStart.toISOString().slice(0, 10)) {
      monthMins += v.minutes; monthSets += v.sets;
    }
  });

  // Week stats
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - now.getDay());
  let weekMins = 0;
  Object.entries(rec).forEach(([d, v]) => {
    if (d >= weekStart.toISOString().slice(0, 10)) weekMins += v.minutes;
  });

  // Streak
  let streak = 0;
  const dd = new Date(now);
  while (true) {
    const key = dd.toISOString().slice(0, 10);
    if (rec[key] && rec[key].minutes > 0) { streak++; dd.setDate(dd.getDate() - 1); }
    else break;
  }

  document.getElementById('r-month-total').textContent = monthMins;
  document.getElementById('r-week-total').textContent  = weekMins;
  document.getElementById('r-month-sets').textContent  = monthSets;
  document.getElementById('r-streak').textContent      = streak;

  // Week grid
  const DAYS_JP = ['日', '月', '火', '水', '木', '金', '土'];
  const grid = document.getElementById('week-grid');
  grid.innerHTML = '';
  for (let i = 0; i < 7; i++) {
    const d2 = new Date(weekStart);
    d2.setDate(weekStart.getDate() + i);
    const key = d2.toISOString().slice(0, 10);
    const val = rec[key] ? rec[key].minutes : 0;
    const cell = document.createElement('div');
    cell.className = 'week-cell' + (val > 0 ? ' has-data' : '');
    cell.innerHTML = `<span class="day-mins">${val > 0 ? val : ''}</span><span class="day-label">${DAYS_JP[d2.getDay()]}</span>`;
    if (val > 0) cell.title = val + '分';
    grid.appendChild(cell);
  }

  // Month bars
  const MONTHS = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  const monthData = [];
  for (let i = 5; i >= 0; i--) {
    const d2  = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = d2.getFullYear() + '-' + String(d2.getMonth() + 1).padStart(2, '0');
    let mins = 0;
    Object.entries(rec).forEach(([dk, v]) => { if (dk.startsWith(key)) mins += v.minutes; });
    monthData.push({ label: MONTHS[d2.getMonth()], mins });
  }
  const maxMins = Math.max(...monthData.map(m => m.mins), 1);
  const bars = document.getElementById('month-bars');
  if (monthData.every(m => m.mins === 0)) {
    bars.innerHTML = '<div class="no-data">まだ記録がありません</div>';
  } else {
    bars.innerHTML = monthData.map(m =>
      `<div class="bar-row">
        <span class="bar-label">${m.label}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.round(m.mins / maxMins * 100)}%"></div></div>
        <span class="bar-val">${m.mins}分</span>
      </div>`
    ).join('');
  }

  // Week range label
  document.getElementById('week-range').textContent =
    weekStart.toLocaleDateString('ja-JP', { month: 'short', day: 'numeric' }) + '〜' +
    now.toLocaleDateString('ja-JP', { month: 'short', day: 'numeric' });
}

function clearRecords() {
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
  renderRecords();
  renderTodayStats();
}

/* ============================================================
   EVENT BINDING
   ============================================================ */

document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => switchTab(tab.dataset.tab));
});

document.getElementById('focus-min').addEventListener('input', updateSettings);
document.getElementById('focus-max').addEventListener('input', updateSettings);
document.getElementById('sets-count').addEventListener('input', updateSettings);

/* ============================================================
   INIT
   ============================================================ */

loadSettings();
renderTimer();
renderTodayStats();
