const settingsForm = document.getElementById('settingsForm');
const workDurationInput = document.getElementById('workDuration');
const shortBreakDurationInput = document.getElementById('shortBreakDuration');
const longBreakDurationInput = document.getElementById('longBreakDuration');
const sessionsBeforeLongBreakInput = document.getElementById('sessionsBeforeLongBreak');
const focusTaskInput = document.getElementById('focusTask');
const autoStartNextCheckbox = document.getElementById('autoStartNext');
const applySettingsButton = document.getElementById('applySettings');
const restoreDefaultsButton = document.getElementById('restoreDefaults');
const timerModeText = document.getElementById('timerMode');
const timerDisplay = document.getElementById('timerDisplay');
const progressFill = document.getElementById('progressFill');
const startPauseButton = document.getElementById('startPauseButton');
const resetButton = document.getElementById('resetButton');
const cycleText = document.getElementById('cycleText');
const sessionText = document.getElementById('sessionText');
const productivityScore = document.getElementById('productivityScore');
const productivitySummary = document.getElementById('productivitySummary');
const todaySessions = document.getElementById('todaySessions');
const todayMinutes = document.getElementById('todayMinutes');
const currentTaskText = document.getElementById('currentTask');
const timerStatus = document.getElementById('timerStatus');
const nextSessionText = document.getElementById('nextSessionText');
const goalFill = document.getElementById('goalFill');
const historyList = document.getElementById('historyList');
const clearHistoryButton = document.getElementById('clearHistory');

const STORAGE_KEY = 'study-timer-pomodoro';
const DEFAULTS = {
  workMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  sessionsBeforeLongBreak: 4,
  dailyTargetSessions: 6,
  focusTask: '',
  autoStart: true,
};

let settings = { ...DEFAULTS };
let timerState = {
  mode: 'work',
  remainingSeconds: settings.workMinutes * 60,
  isRunning: false,
  completedSessions: 0,
  sessionCycle: 1,
  today: getTodayKey(),
  history: [],
};
let timerInterval = null;

function getTodayKey() {
  return new Date().toISOString().split('T')[0];
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && saved.settings) {
      settings = { ...DEFAULTS, ...saved.settings };
    }
    if (saved && saved.state) {
      const stored = saved.state;
      if (stored.today === getTodayKey()) {
        timerState = { ...timerState, ...stored };
      } else {
        timerState.today = getTodayKey();
        timerState.completedSessions = 0;
        timerState.history = stored.history || [];
      }
    }
  } catch (error) {
    console.warn('Unable to load saved timer state.', error);
  }
}

function saveState() {
  const payload = {
    settings,
    state: {
      ...timerState,
      remainingSeconds: timerState.remainingSeconds,
      isRunning: timerState.isRunning,
      history: timerState.history,
    },
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, '0');
  const remainder = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${minutes}:${remainder}`;
}

function getModeDuration(mode) {
  if (mode === 'work') return settings.workMinutes * 60;
  if (mode === 'long') return settings.longBreakMinutes * 60;
  return settings.shortBreakMinutes * 60;
}

function updateDisplay() {
  timerModeText.textContent = timerState.mode === 'work' ? 'Work' : timerState.mode === 'long' ? 'Long break' : 'Short break';
  timerDisplay.textContent = formatTime(timerState.remainingSeconds);
  const total = getModeDuration(timerState.mode);
  const progress = total ? ((total - timerState.remainingSeconds) / total) * 100 : 0;
  progressFill.style.width = `${Math.min(100, Math.max(0, progress))}%`;
  cycleText.textContent = `Cycle ${timerState.sessionCycle} of ${settings.sessionsBeforeLongBreak}`;
  sessionText.textContent = `Completed sessions: ${timerState.completedSessions}`;
  startPauseButton.textContent = timerState.isRunning ? 'Pause' : 'Start';
  currentTaskText.textContent = settings.focusTask || 'No task set';

  const nextMode = timerState.mode === 'work'
    ? (timerState.sessionCycle >= settings.sessionsBeforeLongBreak ? 'Long break' : 'Short break')
    : 'Work';
  nextSessionText.textContent = `Next: ${nextMode}`;

  timerStatus.textContent = timerState.isRunning
    ? `In progress — ${timerState.mode === 'work' ? 'keep going' : 'restore energy'}`
    : timerState.mode === 'work'
      ? 'Ready to focus'
      : 'Break time';
  timerDisplay.classList.toggle('animate', timerState.isRunning);
}

function updateSettingsInputs() {
  workDurationInput.value = settings.workMinutes;
  shortBreakDurationInput.value = settings.shortBreakMinutes;
  longBreakDurationInput.value = settings.longBreakMinutes;
  sessionsBeforeLongBreakInput.value = settings.sessionsBeforeLongBreak;
  focusTaskInput.value = settings.focusTask;
  autoStartNextCheckbox.checked = settings.autoStart;
}

function updateProductivity() {
  const completed = timerState.history.filter(entry => entry.type === 'work' && entry.date === getTodayKey()).length;
  const focusedMinutes = timerState.history
    .filter(entry => entry.type === 'work' && entry.date === getTodayKey())
    .reduce((sum, entry) => sum + entry.durationMinutes, 0);
  const ratio = Math.min(1, completed / settings.dailyTargetSessions);
  const score = Math.round(Math.min(100, ratio * 80 + Math.min(20, focusedMinutes / 5)));

  productivityScore.textContent = score;
  productivitySummary.textContent = completed > 0
    ? `You completed ${completed} session${completed === 1 ? '' : 's'} today.`
    : 'Start your first focus session to build momentum.';
  todaySessions.textContent = completed;
  todayMinutes.textContent = focusedMinutes;
  goalFill.style.width = `${Math.min(100, ratio * 100)}%`;
}

function renderHistory() {
  historyList.innerHTML = '';
  const items = [...timerState.history].reverse().slice(0, 12);
  if (!items.length) {
    historyList.innerHTML = '<p class="empty-state">No sessions recorded yet.</p>';
    return;
  }
  items.forEach(entry => {
    const item = document.createElement('div');
    item.className = 'history-item';
    item.innerHTML = `
      <p><strong>${entry.label}</strong> • ${entry.durationMinutes} min</p>
      <time>${entry.timestamp}</time>
    `;
    historyList.appendChild(item);
  });
}

function switchMode() {
  if (timerState.mode === 'work') {
    timerState.completedSessions += 1;
    const durationMinutes = Math.round(settings.workMinutes);
    timerState.history.push({
      id: Date.now(),
      type: 'work',
      label: 'Work session',
      durationMinutes,
      timestamp: new Date().toLocaleString(),
      date: getTodayKey(),
    });
    if (timerState.sessionCycle >= settings.sessionsBeforeLongBreak) {
      timerState.mode = 'long';
      timerState.sessionCycle = 1;
    } else {
      timerState.mode = 'short';
      timerState.sessionCycle += 1;
    }
  } else {
    timerState.mode = 'work';
  }
  timerState.remainingSeconds = getModeDuration(timerState.mode);
  saveState();
  updateAll();
  if (settings.autoStart) {
    startTimer();
  }
}

function tick() {
  if (timerState.remainingSeconds <= 0) {
    clearInterval(timerInterval);
    timerInterval = null;
    timerState.isRunning = false;
    switchMode();
    return;
  }
  timerState.remainingSeconds -= 1;
  updateDisplay();
}

function startTimer() {
  if (timerState.isRunning) return;
  timerState.isRunning = true;
  timerInterval = setInterval(tick, 1000);
  updateDisplay();
  saveState();
}

function pauseTimer() {
  if (!timerState.isRunning) return;
  timerState.isRunning = false;
  clearInterval(timerInterval);
  timerInterval = null;
  updateDisplay();
  saveState();
}

function resetTimer() {
  pauseTimer();
  timerState.mode = 'work';
  timerState.remainingSeconds = getModeDuration('work');
  timerState.sessionCycle = 1;
  updateDisplay();
  saveState();
}

function applySettings() {
  const newWork = Number(workDurationInput.value) || DEFAULTS.workMinutes;
  const newShort = Number(shortBreakDurationInput.value) || DEFAULTS.shortBreakMinutes;
  const newLong = Number(longBreakDurationInput.value) || DEFAULTS.longBreakMinutes;
  const newSessions = Math.max(2, Number(sessionsBeforeLongBreakInput.value) || DEFAULTS.sessionsBeforeLongBreak);

  settings.workMinutes = newWork;
  settings.shortBreakMinutes = newShort;
  settings.longBreakMinutes = newLong;
  settings.sessionsBeforeLongBreak = newSessions;
  settings.focusTask = focusTaskInput.value.trim();
  settings.autoStart = autoStartNextCheckbox.checked;
  timerState.remainingSeconds = getModeDuration(timerState.mode);
  saveState();
  updateAll();
}

function restoreDefaults() {
  settings = { ...DEFAULTS };
  timerState.remainingSeconds = getModeDuration(timerState.mode);
  updateSettingsInputs();
  saveState();
  updateAll();
}

function clearHistory() {
  timerState.history = [];
  saveState();
  renderHistory();
  updateProductivity();
}

function updateAll() {
  updateSettingsInputs();
  updateDisplay();
  updateProductivity();
  renderHistory();
}

applySettingsButton.addEventListener('click', applySettings);
restoreDefaultsButton.addEventListener('click', restoreDefaults);
startPauseButton.addEventListener('click', () => {
  if (timerState.isRunning) pauseTimer(); else startTimer();
});
resetButton.addEventListener('click', resetTimer);
clearHistoryButton.addEventListener('click', clearHistory);

loadState();
updateAll();

window.addEventListener('beforeunload', () => {
  saveState();
});
