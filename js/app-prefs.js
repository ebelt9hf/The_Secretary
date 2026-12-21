// Preferences screen: general, schedule, AI and calendar sync settings.

let activePrefsTab = 'general';

function switchPrefsTab(tabId) {
  activePrefsTab = tabId;
  if (window.__secretaryPrefsBridge && typeof window.__secretaryPrefsBridge.setActiveTab === 'function') {
    window.__secretaryPrefsBridge.setActiveTab(tabId);
  }
  document.querySelectorAll('.prefs-tab-btn').forEach(btn => {
    const isCurrent = (btn.dataset.tab === tabId);
    btn.classList.toggle('active', isCurrent);
    btn.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
  });
  const sections = {
    general: ['prefs-sec-user-info', 'prefs-sec-profile', 'prefs-sec-language'],
    appearance: ['prefs-sec-appearance'],
    schedule: ['prefs-sec-schedule'],
    ai: ['prefs-sec-ai'],
    sync: ['prefs-sec-sync', 'prefs-sec-user-info'],
    system: ['prefs-sec-folder', 'prefs-sec-maintenance', 'prefs-sec-help', 'prefs-sec-about']
  };
  const aboutVerEl = document.getElementById('prefs-about-version');
  if (aboutVerEl) {
    const ver = document.getElementById('connect-version-hint')?.getAttribute('data-version');
    if (ver) aboutVerEl.textContent = ver;
  }
  Object.entries(sections).forEach(([tId, secIds]) => {
    const isCurrent = (tId === tabId);
    secIds.forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        if (id === 'prefs-sec-user-info') {
          const isFirebase = window.FirebaseSyncService?.state?.engine === 'firebase';
          el.style.display = (tabId === 'general' || (tabId === 'sync' && isFirebase)) ? 'block' : 'none';
        } else {
          el.style.display = isCurrent ? 'block' : 'none';
        }
      }
    });
  });
}
window.switchPrefsTab = switchPrefsTab;

function togglePassVisibility(inputId, btnEl) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isPass = input.type === 'password';
  input.type = isPass ? 'text' : 'password';
  if (btnEl) {
    btnEl.innerHTML = isPass
      ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
      : `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
  }
}
window.togglePassVisibility = togglePassVisibility;

function prefsThemeChanged(val) {
  if (!settings.ui) settings.ui = {};
  settings.ui.theme = val;
  saveLocalSettings();
  applySettings();
  broadcastSync({ type: 'SETTINGS_UPDATED', settings });
  saveFolderSettingsDebounced();
}

function prefsAccentChanged(val) {
  if (!settings.ui) settings.ui = {};
  settings.ui.accent = val;
  saveLocalSettings();
  applySettings();
  broadcastSync({ type: 'SETTINGS_UPDATED', settings });
  saveFolderSettingsDebounced();
  const colorEl = document.getElementById('prefs-accent-color');
  const presetEl = document.getElementById('prefs-accent-preset');
  if (colorEl) colorEl.value = val;
  if (presetEl) presetEl.value = val;
}
function prefsUsernameChanged(val) {
  settings.username = val.trim();
  saveLocalSettings();
  saveFolderSettingsDebounced();
  if (typeof updateExternalAgentPromptDisplay === 'function') updateExternalAgentPromptDisplay();
  if (typeof rebuildCollaborativeAggregates === 'function') rebuildCollaborativeAggregates();
  if (typeof renderBoard === 'function') renderBoard();
  if (typeof renderTeamPanel === 'function' && (activeTab === 'team' || activeTab === 'decisions')) renderTeamPanel();
}

function prefsLanguageChanged(val) {
  setAppLanguage(val);
  saveFolderSettingsDebounced();
  renderBoard();
  renderPrefs();
}
window.prefsLanguageChanged = prefsLanguageChanged;

function prefsWorkingLanguageChanged(val) {
  settings.workingLanguage = val;
  saveLocalSettings();
  saveFolderSettingsDebounced();
  broadcastSync({ type: 'SETTINGS_UPDATED', settings });
  renderPrefs();
}
window.prefsWorkingLanguageChanged = prefsWorkingLanguageChanged;

const PREFS_AI_PROVIDERS = [
  {
    id: 'lmstudio',
    name: 'LM Studio',
    tag: 'Local • 100% Private',
    descKey: 'setupWizard.providerLmStudioDesc',
    linkUrl: 'https://lmstudio.ai',
    endpoint: 'http://127.0.0.1:1234/v1',
    model: 'qwen2.5-coder-7b-instruct',
    apiKey: 'lm-studio',
    icon: '🖥️'
  },
  {
    id: 'ollama',
    name: 'Ollama',
    tag: 'Local • Open Source',
    descKey: 'setupWizard.providerOllamaDesc',
    linkUrl: 'https://ollama.com',
    endpoint: 'http://127.0.0.1:11434/v1',
    model: 'llama3.1',
    apiKey: 'ollama',
    icon: '🦙'
  },
  {
    id: 'openai',
    name: 'OpenAI',
    tag: 'Cloud • GPT-4o',
    descKey: 'setupWizard.providerOpenAiDesc',
    linkUrl: 'https://platform.openai.com/api-keys',
    endpoint: 'https://api.openai.com/v1',
    model: 'gpt-4o',
    apiKey: '',
    icon: '🟢'
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    tag: 'Cloud • Claude',
    descKey: 'setupWizard.providerAnthropicDesc',
    linkUrl: 'https://console.anthropic.com/settings/keys',
    endpoint: 'https://api.anthropic.com/v1',
    model: 'claude-3-5-sonnet-20241022',
    apiKey: '',
    icon: '🧠'
  },
  {
    id: 'google',
    name: 'Google Gemini',
    tag: 'Cloud • Gemini 2.0',
    descKey: 'setupWizard.providerGoogleDesc',
    linkUrl: 'https://aistudio.google.com/app/apikey',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    model: 'gemini-2.0-flash-exp',
    apiKey: '',
    icon: '✨'
  },
  {
    id: 'groq',
    name: 'Groq',
    tag: 'Cloud • Ultra-Fast',
    descKey: 'setupWizard.providerGroqDesc',
    linkUrl: 'https://console.groq.com/keys',
    endpoint: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
    apiKey: '',
    icon: '⚡'
  },
  {
    id: 'custom',
    name: 'Custom / OpenRouter',
    tag: 'Compatible API',
    descKey: 'setupWizard.providerCustomDesc',
    linkUrl: 'https://openrouter.ai/keys',
    endpoint: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
    apiKey: '',
    icon: '🌐'
  }
];

function getPrefsAiProviders() {
  if (typeof SetupWizardController !== 'undefined' && Array.isArray(SetupWizardController.providers)) {
    return SetupWizardController.providers;
  }
  return PREFS_AI_PROVIDERS;
}

function renderPrefsAiProviderCards() {
  const bridge = typeof window !== 'undefined' ? window.__secretaryPrefsAiBridge : null;
  if (!bridge || typeof bridge.setProviders !== 'function') return;
  const providers = getPrefsAiProviders();
  const currentProvider = (settings.ai && settings.ai.provider) || 'custom';
  bridge.setProviders(providers, currentProvider);
}

function selectPrefsAiProvider(providerId) {
  if (!settings.ai) settings.ai = {};
  const prevProvider = settings.ai.provider;
  settings.ai.provider = providerId;

  // Sync hidden select element
  const sel = document.getElementById('prefs-ai-provider');
  if (sel) sel.value = providerId;

  const providers = getPrefsAiProviders();
  const found = providers.find(p => p.id === providerId);
  if (found && prevProvider !== providerId) {
    if (found.endpoint) settings.ai.endpoint = found.endpoint;
    if (found.model) settings.ai.model = found.model;
    if (found.apiKey !== undefined) settings.ai.apiKey = found.apiKey;

    const epEl = document.getElementById('prefs-ai-endpoint'); if (epEl) epEl.value = settings.ai.endpoint;
    const mdEl = document.getElementById('prefs-ai-model'); if (mdEl) mdEl.value = settings.ai.model;
    const keyEl = document.getElementById('prefs-ai-key'); if (keyEl) keyEl.value = settings.ai.apiKey;
  }

  saveLocalSettings();
  saveFolderSettingsDebounced();
  renderPrefsAiProviderCards();
  if (typeof updateAiJsonSchemaDisplay === 'function') updateAiJsonSchemaDisplay();
  if (typeof updateLLMToolbarVisibility === 'function') updateLLMToolbarVisibility();
}

function openAiProviderLink(providerId) {
  const providers = getPrefsAiProviders();
  const found = providers.find(p => p.id === providerId);
  if (found && found.linkUrl) {
    window.open(found.linkUrl, '_blank');
  }
}
window.selectPrefsAiProvider = selectPrefsAiProvider;
window.openAiProviderLink = openAiProviderLink;

function prefsAiSettingChanged() {
  if (!settings.ai) settings.ai = {};
  const enabledCb = document.getElementById('prefs-ai-enabled');
  if (enabledCb) settings.ai.enabled = !!enabledCb.checked;

  const providersContainer = document.getElementById('prefs-ai-providers-container');
  if (providersContainer) {
    providersContainer.classList.toggle('is-disabled', !settings.ai.enabled);
  }

  settings.ai.provider = document.getElementById('prefs-ai-provider')?.value || settings.ai.provider || 'custom';
  settings.ai.endpoint = document.getElementById('prefs-ai-endpoint')?.value?.trim() || '';
  settings.ai.apiKey   = document.getElementById('prefs-ai-key')?.value?.trim() || '';
  settings.ai.model    = document.getElementById('prefs-ai-model')?.value?.trim() || '';
  settings.ai.language = document.getElementById('prefs-ai-language')?.value || 'auto';
  settings.ai.returnPreset = document.getElementById('prefs-ai-return-preset')?.value || 'full';
  const suggestWsCb = document.getElementById('prefs-ai-suggest-workstreams');
  if (suggestWsCb) settings.ai.suggestWorkstreams = !!suggestWsCb.checked;
  saveLocalSettings();
  saveFolderSettingsDebounced();
  renderPrefsAiProviderCards();
  if (typeof updateAiJsonSchemaDisplay === 'function') updateAiJsonSchemaDisplay();
  if (typeof updateExternalAgentPromptDisplay === 'function') updateExternalAgentPromptDisplay();
  if (typeof updateLLMToolbarVisibility === 'function') updateLLMToolbarVisibility();
}

function detectAiProviderFromEndpoint(endpoint) {
  const raw = String(endpoint || '').trim().toLowerCase();
  if (!raw) return 'custom';
  if (raw.includes('127.0.0.1:1234') || raw.includes('localhost:1234') || raw.includes('lmstudio')) {
    return 'lmstudio';
  }
  if (raw.includes('127.0.0.1:11434') || raw.includes('localhost:11434') || raw.includes('ollama')) {
    return 'ollama';
  }
  let hostname = '';
  try {
    const urlStr = raw.includes('://') ? raw : `https://${raw}`;
    hostname = new URL(urlStr).hostname.toLowerCase();
  } catch (_) {
    hostname = '';
  }
  if (hostname === 'api.openai.com' || hostname.endsWith('.openai.com')) {
    return 'openai';
  }
  if (hostname === 'api.anthropic.com' || hostname.endsWith('.anthropic.com')) {
    return 'anthropic';
  }
  if (hostname === 'api.groq.com' || hostname.endsWith('.groq.com')) {
    return 'groq';
  }
  if (hostname === 'generativelanguage.googleapis.com' || hostname.endsWith('.googleapis.com')) {
    return 'google';
  }
  return 'custom';
}

function updateAiProviderHelperVisibility() {
  const provider = document.getElementById('prefs-ai-provider')?.value || settings.ai?.provider || 'custom';
  const keyBtn = document.getElementById('btn-prefs-ai-key-helper');
  const localBtn = document.getElementById('btn-prefs-ai-local-helper');
  
  if (keyBtn) {
    keyBtn.style.display = ['openai', 'anthropic', 'groq', 'google'].includes(provider) ? 'inline-block' : 'none';
  }
  if (localBtn) {
    localBtn.style.display = ['lmstudio', 'ollama', 'custom'].includes(provider) ? 'inline-block' : 'none';
  }
}

function openAiKeyHelper() {
  const provider = document.getElementById('prefs-ai-provider')?.value || settings.ai?.provider || 'custom';
  let url = 'https://platform.openai.com/api-keys';
  if (provider === 'anthropic') url = 'https://console.anthropic.com/settings/keys';
  if (provider === 'groq') url = 'https://console.groq.com/keys';
  if (provider === 'google') url = 'https://aistudio.google.com/app/apikey';
  window.open(url, '_blank');
}

function openAiLocalSetupHelper() {
  const provider = document.getElementById('prefs-ai-provider')?.value || settings.ai?.provider || 'custom';
  let url = 'https://lmstudio.ai';
  if (provider === 'ollama') url = 'https://ollama.com';
  window.open(url, '_blank');
}

function prefsAiProviderChanged(provider) {
  if (!settings.ai) settings.ai = {};
  settings.ai.provider = provider || 'custom';
  updateAiProviderHelperVisibility();
  saveLocalSettings();
  saveFolderSettingsDebounced();
  renderPrefsAiProviderCards();
}

function applyAiProviderPreset() {
  if (!settings.ai) settings.ai = {};
  const provider = document.getElementById('prefs-ai-provider')?.value || settings.ai.provider || 'custom';

  if (provider === 'lmstudio') {
    settings.ai.provider = 'lmstudio';
    settings.ai.endpoint = 'http://127.0.0.1:1234/v1';
    if (!settings.ai.model || !settings.ai.model.trim()) settings.ai.model = 'qwen2.5-coder-7b-instruct';
    if (!settings.ai.apiKey || !settings.ai.apiKey.trim()) settings.ai.apiKey = 'lm-studio';
    saveLocalSettings();
    saveFolderSettingsDebounced();
    renderPrefs();
    toast(t('common.lmStudioPresetApplied') || 'LM Studio preset applied!');
    return;
  }
  
  if (provider === 'ollama') {
    settings.ai.provider = 'ollama';
    settings.ai.endpoint = 'http://127.0.0.1:11434/v1';
    if (!settings.ai.model || !settings.ai.model.trim()) settings.ai.model = 'llama3.1';
    if (!settings.ai.apiKey || !settings.ai.apiKey.trim()) settings.ai.apiKey = 'ollama';
    saveLocalSettings();
    saveFolderSettingsDebounced();
    renderPrefs();
    toast('Ollama preset applied!');
    return;
  }

  if (provider === 'openai') {
    settings.ai.provider = 'openai';
    settings.ai.endpoint = 'https://api.openai.com/v1';
    settings.ai.model = 'gpt-4o';
    saveLocalSettings();
    saveFolderSettingsDebounced();
    renderPrefs();
    toast(t('common.openAiPresetApplied') || 'OpenAI preset applied!');
    return;
  }

  if (provider === 'anthropic') {
    settings.ai.provider = 'anthropic';
    settings.ai.endpoint = 'https://api.anthropic.com/v1';
    settings.ai.model = 'claude-3-5-sonnet-20241022';
    saveLocalSettings();
    saveFolderSettingsDebounced();
    renderPrefs();
    toast(t('common.anthropicPresetApplied') || 'Anthropic preset applied!');
    return;
  }

  if (provider === 'groq') {
    settings.ai.provider = 'groq';
    settings.ai.endpoint = 'https://api.groq.com/openai/v1';
    settings.ai.model = 'llama-3.3-70b-versatile';
    saveLocalSettings();
    saveFolderSettingsDebounced();
    renderPrefs();
    toast('Groq preset applied!');
    return;
  }

  if (provider === 'google') {
    settings.ai.provider = 'google';
    settings.ai.endpoint = 'https://generativelanguage.googleapis.com/v1beta/openai/';
    settings.ai.model = 'gemini-2.0-flash-exp';
    saveLocalSettings();
    saveFolderSettingsDebounced();
    renderPrefs();
    toast('Google Gemini preset applied!');
    return;
  }

  settings.ai.provider = 'custom';
  saveLocalSettings();
  saveFolderSettingsDebounced();
  renderPrefs();
  toast(t('common.customEndpointModeSelected'));
}

function toggleAiFeatureEnabled() {
  if (!settings.ai) settings.ai = {};
  settings.ai.enabled = !settings.ai.enabled;
  saveLocalSettings();
  saveFolderSettingsDebounced();
  renderPrefs();
  if (typeof updateLLMToolbarVisibility === 'function') updateLLMToolbarVisibility();
  toast(settings.ai.enabled ? t('common.localLlmEnabled') : t('common.localLlmDisabled'));
}

async function runFirstStartSetupIfNeeded() {
  if (settings && settings.firstRunSetupDone) return;
  // If first run setup is not done, launch the Setup Wizard
  if (typeof SetupWizardController !== 'undefined') {
    SetupWizardController.open();
  }
}
function prefsWorkTimeChanged() {
  const s = document.getElementById('prefs-work-start')?.value || '09:00';
  const e = document.getElementById('prefs-work-end')?.value   || '18:30';
  workStartTime = s;
  workEndTime   = e;
  try { localStorage.setItem('secretaryWorkStart', s); } catch(ex) {}
  try { localStorage.setItem('secretaryWorkEnd',   e); } catch(ex) {}
  if (!settings.ui) settings.ui = {};
  settings.ui.workStartTime = s;
  settings.ui.workEndTime   = e;
  saveLocalSettings();
  saveFolderSettingsDebounced();
  if (activeTab === 'planner') {
    window._plannerInitialScrollDone = false;
    renderPlanner();
  }
}
function prefsDefaultDurationChanged() {
  const d = parseInt(document.getElementById('prefs-default-duration')?.value || '30') || 30;
  defaultPlannerDuration = d;
  try { localStorage.setItem('secretaryDefaultDuration', String(d)); } catch(ex) {}
  if (!settings.ui) settings.ui = {};
  settings.ui.defaultPlannerDuration = d;
  saveLocalSettings();
  saveFolderSettingsDebounced();
}
function prefsLaneSortChanged(val) { if (!settings.ui) settings.ui = {}; settings.ui.laneSort = val; saveLocalSettings(); saveFolderSettingsDebounced(); try { localStorage.setItem('secretaryLaneSort', val); } catch(e) {} laneSortMode = val; const laneSortSel = document.getElementById('prefs-lane-sorting'); if (laneSortSel && laneSortSel.value !== val) laneSortSel.value = val; renderBoard(); }
function prefsWeekCutoffChanged(val) {
  const v = Math.max(1, Math.min(104, parseInt(val) || 8));
  weekCutoffWeeks = v;
  if (!settings.ui) settings.ui = {};
  settings.ui.weekCutoffWeeks = v;
  try { localStorage.setItem('secretaryWeekCutoff', String(v)); } catch(e) {}
  saveLocalSettings();
  saveFolderSettingsDebounced();
  renderBoard();
}
async function changeFolderFromPrefs() {
  try {
    const handle = await showSecretaryFolderPicker();
    await mountFolder(handle);
    await saveHandleIDB(handle);
  } catch (e) { if (e.name !== 'AbortError') toast(t('common.couldNotOpenFolder', { message: e.message }), true); }
}

async function clearSavedFolder() {
  try {
    await saveHandleIDB(null);
    settings.folder.last = null;
    rememberedFolderHandle = null;
    saveLocalSettings();
    toast(t('common.forgotSavedFolder'));
    const resumeWrap = document.getElementById('landing-resume-wrap');
    if (resumeWrap) resumeWrap.style.display = 'none';
    const divider = document.getElementById('landing-divider');
    if (divider) divider.style.display = 'none';
    const btnOpen = document.getElementById('btn-open-folder');
    if (btnOpen) btnOpen.classList.add('landing-btn-open-hero');
    const btnResume = document.getElementById('btn-resume-folder');
    if (btnResume) {
      btnResume.style.display = 'none';
      btnResume.onclick = null;
    }
  } catch (e) { toast(t('common.couldNotClearSavedFolder', { message: e.message }), true); }
}

async function loadSettingsFromFolder() {
  if (!rootHandle) return null;
  for (const p of ['secretary-settings.json', '.secretary/settings.json']) {
    try {
      if (await StorageAPI.hasSettings(p)) {
        const s = await StorageAPI.readSettings(p);
        deepMerge(settings, s);
        if (settings.storageEngine === 'firebase' && window.StorageAPI) {
          window.StorageAPI.setStorageEngine('firebase');
        }
        saveLocalSettings();
        applySettings();
        return s;
      }
    } catch (e) { console.warn('Failed reading settings from', p, e); }
  }
  return null;
}

async function loadSettingsFromFolderUI() {
  try {
    const s = await loadSettingsFromFolder();
    if (s) toast(t('common.loadedSettings'));
    else toast(t('common.noSettingsFile'), true);
    renderPrefs();
  } catch (e) { toast(t('common.loadFailed', { message: e.message }), true); }
}

function gatherPrefsFromDOM() {
  if (!settings.ui) settings.ui = {};
  if (!settings.ui.colors) settings.ui.colors = {};
  if (!settings.ai) settings.ai = {};
  if (!settings.folder) settings.folder = {};

  const themeEl = document.getElementById('prefs-theme');
  if (themeEl) settings.ui.theme = themeEl.value;

  const mappings = {
    bg: 'pref-color-bg',
    text: 'pref-color-text',
    accent: 'pref-color-accent',
    cardBg: 'pref-color-cardBg',
    cardBgAlt: 'pref-color-cardBgAlt',
    todoRankBg: 'pref-color-todoRankBg',
    todoRankText: 'pref-color-todoRankText'
  };
  Object.entries(mappings).forEach(([k, id]) => {
    const el = document.getElementById(id);
    if (el) settings.ui.colors[k] = el.value;
  });

  const laneSortEl = document.getElementById('prefs-lane-sorting');
  if (laneSortEl) settings.ui.laneSort = laneSortEl.value;

  const weekCutoffEl = document.getElementById('prefs-week-cutoff');
  if (weekCutoffEl) settings.ui.weekCutoffWeeks = parseInt(weekCutoffEl.value) || 8;

  const wsEl = document.getElementById('prefs-work-start');
  if (wsEl) settings.ui.workStartTime = wsEl.value;
  const weEl = document.getElementById('prefs-work-end');
  if (weEl) settings.ui.workEndTime = weEl.value;

  const selectedDays = [];
  [1, 2, 3, 4, 5, 6, 0].forEach(day => {
    const cb = document.getElementById(`pref-wd-${day}`);
    if (cb && cb.checked) selectedDays.push(day);
  });
  settings.ui.workingDays = selectedDays;
  plannerWorkingDays = selectedDays;

  const ddEl = document.getElementById('prefs-default-duration');
  if (ddEl) settings.ui.defaultPlannerDuration = parseInt(ddEl.value) || 30;

  const usernameEl = document.getElementById('prefs-username');
  if (usernameEl) settings.username = usernameEl.value.trim();

  // rememberPassphrase is managed exclusively by toggleRememberPassphraseUI / the keychain save path
  // (never inferred from the checkbox, which may not reflect a successful save).



  const langSel = document.getElementById('prefs-language');
  if (langSel) settings.language = langSel.value;

  const aiEnabledEl = document.getElementById('prefs-ai-enabled');
  if (aiEnabledEl) settings.ai.enabled = aiEnabledEl.checked;

  const providerEl = document.getElementById('prefs-ai-provider');
  if (providerEl) settings.ai.provider = providerEl.value;

  const endpointEl = document.getElementById('prefs-ai-endpoint');
  if (endpointEl) settings.ai.endpoint = endpointEl.value.trim();

  const apiKeyEl = document.getElementById('prefs-ai-key');
  if (apiKeyEl) settings.ai.apiKey = apiKeyEl.value.trim();

  const modelEl = document.getElementById('prefs-ai-model');
  if (modelEl) settings.ai.model = modelEl.value.trim();

  const aiLangEl = document.getElementById('prefs-ai-language');
  if (aiLangEl) settings.ai.language = aiLangEl.value;

  const returnPresetEl = document.getElementById('prefs-ai-return-preset');
  if (returnPresetEl) settings.ai.returnPreset = returnPresetEl.value;

  const suggestWsEl = document.getElementById('prefs-ai-suggest-workstreams');
  if (suggestWsEl) settings.ai.suggestWorkstreams = suggestWsEl.checked;
}

async function savePrefs() {
  try {
    const oldUsername = settings.username || '';
    const oldLang = settings.language || '';
    const oldLaneSort = (settings.ui && settings.ui.laneSort) || '';
    const oldWeekCutoff = (settings.ui && settings.ui.weekCutoffWeeks) || 8;
    const oldWorkStart = (settings.ui && settings.ui.workStartTime) || '';
    const oldWorkEnd = (settings.ui && settings.ui.workEndTime) || '';
    const oldWorkingDays = (settings.ui && settings.ui.workingDays || []).join(',');

    gatherPrefsFromDOM();
    saveLocalSettings();
    applySettings();

    const newUsername = settings.username || '';
    const newLang = settings.language || '';
    const newLaneSort = (settings.ui && settings.ui.laneSort) || '';
    const newWeekCutoff = (settings.ui && settings.ui.weekCutoffWeeks) || 8;
    const newWorkStart = (settings.ui && settings.ui.workStartTime) || '';
    const newWorkEnd = (settings.ui && settings.ui.workEndTime) || '';
    const newWorkingDays = (settings.ui && settings.ui.workingDays || []).join(',');

    let needsBoardRender = false;
    let needsCollabRebuild = false;

    if (oldUsername !== newUsername) {
      needsCollabRebuild = true;
      needsBoardRender = true;
    }
    if (oldLang !== newLang) {
      setAppLanguage(newLang);
      needsBoardRender = true;
    }
    if (oldLaneSort !== newLaneSort) {
      laneSortMode = newLaneSort;
      needsBoardRender = true;
    }
    if (oldWeekCutoff !== newWeekCutoff) {
      needsBoardRender = true;
    }
    if (oldWorkStart !== newWorkStart || oldWorkEnd !== newWorkEnd || oldWorkingDays !== newWorkingDays) {
      if (activeTab === 'planner') {
        window._plannerInitialScrollDone = false;
        renderPlanner();
      }
      if (typeof window.updateRetroFlashAndHoverState === 'function') {
        window.updateRetroFlashAndHoverState();
      }
    }

    if (needsCollabRebuild && typeof rebuildCollaborativeAggregates === 'function') {
      rebuildCollaborativeAggregates();
    }
    if (needsBoardRender && typeof renderBoard === 'function') {
      renderBoard();
    }

    if (rootHandle) {
      await StorageAPI.writeSettings(settings);
      toast(t('common.settingsSaved'));
    } else {
      toast(t('common.settingsSavedLocally'));
    }
    renderPrefs();
  } catch (e) { toast(t('common.saveFailed', { message: e.message }), true); }
}

function normalizeToHexColor(colorStr) {
  if (!colorStr) return '';
  colorStr = colorStr.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(colorStr)) return colorStr.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(colorStr)) {
    return ('#' + colorStr[1] + colorStr[1] + colorStr[2] + colorStr[2] + colorStr[3] + colorStr[3]).toLowerCase();
  }
  const rgb = colorStr.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*[\d.]+)?\)$/i);
  if (rgb) {
    const r = parseInt(rgb[1]).toString(16).padStart(2, '0');
    const g = parseInt(rgb[2]).toString(16).padStart(2, '0');
    const b = parseInt(rgb[3]).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`;
  }
  if (typeof document !== 'undefined') {
    const temp = document.createElement('div');
    temp.style.color = colorStr;
    document.body.appendChild(temp);
    const computedColor = getComputedStyle(temp).color;
    temp.remove();
    const resolvedRgb = computedColor.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*[\d.]+)?\)$/i);
    if (resolvedRgb) {
      const r = parseInt(resolvedRgb[1]).toString(16).padStart(2, '0');
      const g = parseInt(resolvedRgb[2]).toString(16).padStart(2, '0');
      const b = parseInt(resolvedRgb[3]).toString(16).padStart(2, '0');
      return `#${r}${g}${b}`;
    }
  }
  return '';
}

function renderPrefs() {
  const el = document.getElementById('prefs-panel');
  if (!el) return;
  const themeSel = document.getElementById('prefs-theme'); if (themeSel) themeSel.value = (settings.ui && settings.ui.theme) || 'system';
  const folderNameEl = document.getElementById('prefs-folder-name'); if (folderNameEl) folderNameEl.textContent = rootHandle ? rootHandle.name : (settings.folder && settings.folder.last) ? settings.folder.last : t('prefs.notSet');
  
  const accentVal = (settings.ui && settings.ui.accent) || '#4f46e5';
  const accentColorEl = document.getElementById('prefs-accent-color'); if (accentColorEl) accentColorEl.value = accentVal;
  const accentPresetEl = document.getElementById('prefs-accent-preset'); if (accentPresetEl) accentPresetEl.value = accentVal;

  const usernameEl = document.getElementById('prefs-username'); if (usernameEl) usernameEl.value = settings.username || '';
  const langSel = document.getElementById('prefs-language'); if (langSel) langSel.value = settings.language || (typeof getBrowserLanguageCode === 'function' ? getBrowserLanguageCode() : 'en');
  const workingLangSel = document.getElementById('prefs-working-language'); if (workingLangSel) workingLangSel.value = settings.workingLanguage || 'en';
  const laneSortSel = document.getElementById('prefs-lane-sorting'); if (laneSortSel) laneSortSel.value = (settings.ui && settings.ui.laneSort) || laneSortMode || 'recent';
  const weekCutoffEl = document.getElementById('prefs-week-cutoff'); if (weekCutoffEl) weekCutoffEl.value = (settings.ui && settings.ui.weekCutoffWeeks) || weekCutoffWeeks || 8;
  // Work time settings
  const wsEl = document.getElementById('prefs-work-start'); if (wsEl) wsEl.value = (settings.ui && settings.ui.workStartTime) || workStartTime || '09:00';
  const weEl = document.getElementById('prefs-work-end');   if (weEl) weEl.value = (settings.ui && settings.ui.workEndTime)   || workEndTime   || '18:30';
  const ddEl = document.getElementById('prefs-default-duration'); if (ddEl) ddEl.value = (settings.ui && settings.ui.defaultPlannerDuration) || defaultPlannerDuration || 30;
  
  [1, 2, 3, 4, 5, 6, 0].forEach(day => {
    const cb = document.getElementById(`pref-wd-${day}`);
    if (cb) cb.checked = plannerWorkingDays.includes(day);
  });

  const ai = settings.ai || {};
  const aiProvider = ai.provider || detectAiProviderFromEndpoint(ai.endpoint);
  const aiProviderEl = document.getElementById('prefs-ai-provider');
  if (aiProviderEl) aiProviderEl.value = aiProvider;
  
  const aiEnabled = !!ai.enabled;
  const aiEnabledHiddenEl = document.getElementById('prefs-ai-enabled');
  if (aiEnabledHiddenEl) aiEnabledHiddenEl.checked = aiEnabled;

  const aiProvidersContainer = document.getElementById('prefs-ai-providers-container');
  if (aiProvidersContainer) {
    aiProvidersContainer.classList.toggle('is-disabled', !aiEnabled);
  }

  const aiEndpointEl = document.getElementById('prefs-ai-endpoint'); if (aiEndpointEl) aiEndpointEl.value = ai.endpoint || 'http://localhost:1234/v1';
  const aiKeyEl = document.getElementById('prefs-ai-key'); if (aiKeyEl) aiKeyEl.value = ai.apiKey || '';
  const aiModelEl = document.getElementById('prefs-ai-model'); if (aiModelEl) aiModelEl.value = ai.model || (aiProvider === 'lmstudio' ? 'local-model' : 'qwen2.5-coder-7b-instruct');
  const aiLanguageEl = document.getElementById('prefs-ai-language'); if (aiLanguageEl) aiLanguageEl.value = ai.language || 'auto';
  const aiPresetEl = document.getElementById('prefs-ai-return-preset'); if (aiPresetEl) aiPresetEl.value = ai.returnPreset || 'full';
  const aiSuggestWsEl = document.getElementById('prefs-ai-suggest-workstreams'); if (aiSuggestWsEl) aiSuggestWsEl.checked = ai.suggestWorkstreams !== false;
  
  refreshRememberPassphraseControl();

  renderPrefsAiProviderCards();
  if (typeof updateAiJsonSchemaDisplay === 'function') updateAiJsonSchemaDisplay();
  if (typeof updateExternalAgentPromptDisplay === 'function') updateExternalAgentPromptDisplay();
  if (typeof renderCalendarSyncPrefs === 'function') renderCalendarSyncPrefs();
  if (typeof updateLLMToolbarVisibility === 'function') updateLLMToolbarVisibility();
  if (typeof switchPrefsTab === 'function') switchPrefsTab(activePrefsTab);
}

function getAiJsonSchema(preset) {
  const actionsEnum = [];
  if (!preset || preset === 'full') {
    actionsEnum.push('create_todo', 'log_decision', 'text_correction');
  } else if (preset === 'summary_actions' || preset === 'actions_only') {
    actionsEnum.push('create_todo', 'log_decision');
  } else if (preset === 'corrections_only') {
    actionsEnum.push('text_correction');
  }

  const schema = {
    type: 'object',
    properties: {
      general_comment: {
        type: 'string',
        description: (preset === 'actions_only' || preset === 'corrections_only')
          ? 'Laisser ce champ vide ou égal à ""'
          : 'Résumé du meeting en 2 à 4 phrases (les points clés entourés de <mark>...</mark>)'
      },
      suggested_actions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              enum: actionsEnum.length ? actionsEnum : ['unknown']
            },
            properties: {
              type: 'object',
              properties: {
                title: { type: 'string', description: 'Titre court de la tâche' },
                priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                assignee: { type: 'string', description: 'Nom du responsable (ou null)' },
                context_link: { type: 'string' },
                text: { type: 'string', description: 'Texte complet de la décision prise' },
                major_topic: { type: 'string' },
                supersedes: { type: 'string', description: 'Note ID ou texte remplacé' },
                diff: { type: 'string', description: 'Bloc Unified Diff (lignes avec - et +)' },
                annotation: { type: 'string', description: 'Pourquoi la correction est proposée' }
              },
              required: []
            }
          },
          required: ['action', 'properties']
        }
      }
    },
    required: ['general_comment', 'suggested_actions']
  };

  if (preset === 'summary_only') {
    schema.properties.suggested_actions = {
      type: 'array',
      maxItems: 0,
      description: 'Doit être strictement vide'
    };
  }

  return JSON.stringify(schema, null, 2);
}

function updateAiJsonSchemaDisplay() {
  const preset = document.getElementById('prefs-ai-return-preset')?.value || 'full';
  const textarea = document.getElementById('prefs-ai-schema-display');
  if (textarea) {
    textarea.value = getAiJsonSchema(preset);
  }
}

async function copyAiJsonSchema() {
  const textarea = document.getElementById('prefs-ai-schema-display');
  if (!textarea) return;
  try {
    await navigator.clipboard.writeText(textarea.value);
    toast(t('prefs.schemaCopied') || 'JSON Schema copied to clipboard!');
  } catch (err) {
    toast(t('common.copyFailed', { message: err.message }), true);
  }
}

let _currentCalendarSyncTab = 'feeds';

function switchCalendarSyncTab(tabId) {
  _currentCalendarSyncTab = tabId || 'feeds';
  const tabs = ['feeds', 'folder', 'agent'];
  tabs.forEach(t => {
    const tabBtn = document.getElementById(`prefs-sync-tab-${t}`);
    const pane = document.getElementById(`prefs-cal-pane-${t}`);
    const isActive = (t === _currentCalendarSyncTab);
    if (tabBtn) {
      tabBtn.classList.toggle('active', isActive);
      tabBtn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    }
    if (pane) {
      pane.style.display = isActive ? 'block' : 'none';
    }
  });

  if (_currentCalendarSyncTab === 'folder' && typeof CalendarSyncService !== 'undefined') {
    CalendarSyncService.updateExternalStatusUI();
  } else if (_currentCalendarSyncTab === 'agent') {
    updateExternalAgentPromptDisplay();
  }
}

function updateExternalAgentPromptDisplay() {
  const textareas = [
    document.getElementById('prefs-external-agent-prompt'),
    document.getElementById('prefs-external-agent-prompt-ai'),
    document.getElementById('wizard-external-agent-prompt')
  ].filter(Boolean);
  if (!textareas.length) return;

  const activeUserName = (typeof settings !== 'undefined' && settings && settings.username) ||
    (typeof window !== 'undefined' && window.settings && window.settings.username) || '';
  const wsPath = (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.getWatchedFolderPath === 'function' && CalendarSyncService.getWatchedFolderPath())
    || (typeof currentWorkspacePath !== 'undefined' && currentWorkspacePath)
    || (typeof rootHandle !== 'undefined' && rootHandle && rootHandle.path)
    || (typeof settings !== 'undefined' && settings && settings.folder && settings.folder.path)
    || '';
  const watchedInfo = (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.getWatchedFolderInfo === 'function')
    ? CalendarSyncService.getWatchedFolderInfo()
    : null;
  const watchedName = wsPath || watchedInfo?.name || '';

  let promptVal = '';
  if (typeof AppPrompts !== 'undefined' && typeof AppPrompts.buildExternalAgentEmailProposalPrompt === 'function') {
    promptVal = AppPrompts.buildExternalAgentEmailProposalPrompt({
      userName: activeUserName,
      workspacePath: wsPath,
      watchedFolderName: watchedName,
      isFirebase: watchedInfo?.mode === 'firebase',
      isDefaultLocal: Boolean(watchedInfo?.isDefault)
    });
  } else {
    promptVal = `# External AI Agent Guidelines: Extracting Calendar Events from Email into Secretary\n\nTarget file: planner-proposals.json in the root workspace.\nAlways append new proposals to planner-proposals.json without deleting existing entries.\nInclude event timezone (e.g. "timezone": "Europe/Paris" or "America/New_York") so Secretary imports it into your local time.\nAsk user for their mail application if unknown.`;
  }
  textareas.forEach(t => t.value = promptVal);
}

async function copyExternalAgentPrompt() {
  const textarea = document.getElementById('prefs-external-agent-prompt') || document.getElementById('prefs-external-agent-prompt-ai');
  if (!textarea) return;
  try {
    await navigator.clipboard.writeText(textarea.value);
    toast(t('prefs.agentPromptCopied') || 'External agent guidelines copied to clipboard!');
  } catch (err) {
    toast(t('common.copyFailed', { message: err.message }), true);
  }
}

window.switchCalendarSyncTab = switchCalendarSyncTab;
window.updateAiJsonSchemaDisplay = updateAiJsonSchemaDisplay;
window.copyAiJsonSchema = copyAiJsonSchema;
window.updateExternalAgentPromptDisplay = updateExternalAgentPromptDisplay;
window.copyExternalAgentPrompt = copyExternalAgentPrompt;

// ── Calendar Sync Helpers ──
function renderCalendarSyncPrefs() {
  const statusEl = document.getElementById('prefs-local-proposals-status');
  const pendingCount = (typeof plannerProposals !== 'undefined' && Array.isArray(plannerProposals))
    ? plannerProposals.filter(p => p && p.status === 'pending' && (typeof isPlannerProposalInPast !== 'function' || !isPlannerProposalInPast(p)) && !((typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents) ? plannerEvents : []).some(e => e && e.proposalId === p.id))).length
    : 0;
  if (statusEl) {
    const txtTemplate = (typeof t === 'function' ? t('prefs.proposalsWaiting') : '{count} proposal(s) waiting for review');
    statusEl.textContent = txtTemplate.replace('{count}', pendingCount);
  }

  if (typeof CalendarSyncService !== 'undefined') {
    CalendarSyncService.updateExternalStatusUI();
  }
  switchCalendarSyncTab(_currentCalendarSyncTab);

  if (typeof CalendarSyncService === 'undefined') return;

  const config = CalendarSyncService.getConfig();
  const feeds = (config.feeds || []).map(f => ({
    id: String(f.id || ''),
    name: String(f.name || ''),
    enabled: !!f.enabled,
    lastSynced: f.lastSynced || null,
    eventCount: f.eventCount || 0,
    lastError: f.lastError || null
  }));
  window.__secretaryPrefsScheduleBridge?.syncCalendarFeeds?.(feeds, pendingCount);
}

async function addCalendarFeedFromPrefs() {
  const nameInput = document.getElementById('prefs-feed-name-input');
  const urlInput = document.getElementById('prefs-feed-url-input');
  if (!urlInput || !nameInput) return;

  const url = (urlInput.value || '').trim();
  const name = (nameInput.value || '').trim() || 'Work Calendar';

  if (!url) {
    if (typeof toast === 'function') toast('Please enter a valid calendar URL', true);
    return;
  }

  try {
    if (typeof CalendarSyncService !== 'undefined') {
      await CalendarSyncService.addFeed({ name, url });
      nameInput.value = '';
      urlInput.value = '';
      renderCalendarSyncPrefs();
      if (typeof toast === 'function') toast(t('prefs.feedSyncSuccess', { count: 'all', name }) || `Calendar feed "${name}" added and synced!`);
    }
  } catch (err) {
    console.error('Failed to add calendar feed:', err);
    if (typeof toast === 'function') toast(err.message || 'Failed to add calendar feed', true);
  }
}

async function removeCalendarFeedFromPrefs(feedId) {
  if (typeof CalendarSyncService === 'undefined') return;
  await CalendarSyncService.removeFeed(feedId);
  renderCalendarSyncPrefs();
}

async function toggleCalendarFeedFromPrefs(feedId, enabled) {
  if (typeof CalendarSyncService === 'undefined') return;
  await CalendarSyncService.toggleFeed(feedId, enabled);
  renderCalendarSyncPrefs();
}

async function syncCalendarFeedFromPrefs(feedId) {
  if (typeof CalendarSyncService === 'undefined') return;
  try {
    const res = await CalendarSyncService.syncFeed(feedId);
    renderCalendarSyncPrefs();
    const msg = (typeof t === 'function' ? t('prefs.feedSyncSuccess', { count: res.totalEvents, name: res.feedName }) : `Synced ${res.totalEvents} events!`);
    if (typeof toast === 'function') toast(msg);
  } catch (err) {
    renderCalendarSyncPrefs();
    if (typeof toast === 'function') toast(err.message || 'Sync failed', true);
  }
}

async function copyWatchedFolderPath() {
  const folderPath = (typeof CalendarSyncService !== 'undefined' && typeof CalendarSyncService.getWatchedFolderPath === 'function')
    ? CalendarSyncService.getWatchedFolderPath()
    : '';
  if (!folderPath) {
    const msg = (typeof t === 'function' ? t('prefs.noObservedFolderToast') : 'No observed folder configured');
    if (typeof toast === 'function') toast(msg, true);
    return;
  }
  try {
    await navigator.clipboard.writeText(folderPath);
    const msg = (typeof t === 'function' ? t('prefs.folderPathCopied') : 'Observed folder path copied to clipboard!');
    if (typeof toast === 'function') toast(msg);
  } catch (err) {
    if (typeof toast === 'function') toast((typeof t === 'function' ? t('common.copyFailed', { message: err.message }) : `Copy failed: ${err.message}`), true);
  }
}
window.copyWatchedFolderPath = copyWatchedFolderPath;

async function copyLocalCalendarSyncCmd() {
  const cmdInput = document.getElementById('prefs-local-sync-cmd');
  if (!cmdInput) return;
  const cmd = (cmdInput.value || cmdInput.textContent || cmdInput.dataset?.cmd || '').trim();
  if (!cmd) {
    const msg = (typeof t === 'function' ? t('prefs.noObservedFolderToast') : 'No observed folder configured');
    if (typeof toast === 'function') toast(msg, true);
    return;
  }
  try {
    await navigator.clipboard.writeText(cmd);
    if (typeof toast === 'function') toast(t('prefs.localScriptCopied') || 'Command copied to clipboard!');
  } catch (err) {
    if (typeof toast === 'function') toast(t('common.copyFailed', { message: err.message }), true);
  }
}
window.copyLocalCalendarSyncCmd = copyLocalCalendarSyncCmd;

let _currentPrefsGuideTab = 'outlook';
let _prefsGuideOpen = false;

function toggleCalendarGuidePrefs() {
  const container = document.getElementById('prefs-calendar-guide-container');
  const isCurrentlyOpen = container ? container.style.display === 'block' : _prefsGuideOpen;
  _prefsGuideOpen = !isCurrentlyOpen;
  window.__secretaryPrefsScheduleBridge?.setGuideOpen?.(_prefsGuideOpen);
  if (_prefsGuideOpen) {
    switchPrefsCalendarGuide(_currentPrefsGuideTab || 'outlook');
  }
}

function switchPrefsCalendarGuide(providerId) {
  _currentPrefsGuideTab = providerId;
  const openPortalFn = (pId) => {
    const urls = {
      outlook: 'https://outlook.office.com/mail/options/calendar/SharedCalendars',
      google: 'https://calendar.google.com/calendar/r/settings',
      apple: 'https://www.icloud.com/calendar/'
    };
    window.open(urls[pId] || urls.outlook, '_blank', 'noopener,noreferrer');
  };
  window.openCalendarProviderPortal = openPortalFn;
  window.__secretaryPrefsScheduleBridge?.setGuideTab?.(providerId);
}

window.renderCalendarSyncPrefs = renderCalendarSyncPrefs;
window.addCalendarFeedFromPrefs = addCalendarFeedFromPrefs;
window.removeCalendarFeedFromPrefs = removeCalendarFeedFromPrefs;
window.toggleCalendarFeedFromPrefs = toggleCalendarFeedFromPrefs;
window.syncCalendarFeedFromPrefs = syncCalendarFeedFromPrefs;
window.copyLocalCalendarSyncCmd = copyLocalCalendarSyncCmd;
window.toggleCalendarGuidePrefs = toggleCalendarGuidePrefs;
window.switchPrefsCalendarGuide = switchPrefsCalendarGuide;

function prefsWorkingDaysChanged() {
  const selected = [];
  [1, 2, 3, 4, 5, 6, 0].forEach(day => {
    const cb = document.getElementById(`pref-wd-${day}`);
    if (cb && cb.checked) selected.push(day);
  });
  plannerWorkingDays = selected;
  try { localStorage.setItem('secretaryWorkingDays', JSON.stringify(selected)); } catch(e) {}
  if (!settings.ui) settings.ui = {};
  settings.ui.workingDays = selected;
  saveLocalSettings();
  broadcastSync({ type: 'SETTINGS_UPDATED', settings });
  saveFolderSettingsDebounced();
  if (activeTab === 'planner') {
    renderPlanner();
  }
}
