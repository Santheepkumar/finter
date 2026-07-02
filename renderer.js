// Finter Renderer Process Logic
let config = null;
let folders = [];
let filteredFolders = [];
let selectedIndex = -1;
let isIndexing = false;
let recordingInput = null;

// UI Elements
const onboardingScreen = document.getElementById('onboarding-screen');
const searchScreen = document.getElementById('search-screen');
const searchInput = document.getElementById('search-input');
const resultsList = document.getElementById('results-list');
const noResults = document.getElementById('no-results');
const footerPath = document.getElementById('footer-selected-path');
const indexingBanner = document.getElementById('indexing-banner');
const indexingStatusText = document.getElementById('indexing-status-text');

// Actions Menu Drawer
const actionsOverlay = document.getElementById('actions-overlay');
const actionsList = document.getElementById('actions-list');
const actionsFolderName = document.getElementById('actions-folder-name');
let selectedActionIndex = -1;

// Settings Overlay
const settingsOverlay = document.getElementById('settings-overlay');
const settingsCloseBtn = document.getElementById('settings-close-btn');
const settingsBtn = document.getElementById('settings-btn');
const settingsShortcutInput = document.getElementById('settings-shortcut-input');
const settingsPathsList = document.getElementById('settings-paths-list');
const settingsAddPathBtn = document.getElementById('settings-add-path-btn');
const settingsDepthInput = document.getElementById('settings-depth-input');
const depthValDisplay = document.getElementById('depth-val-display');
const settingsIgnoreInput = document.getElementById('settings-ignore-input');
const actionsEditorList = document.getElementById('actions-editor-list');
const addCustomActionBtn = document.getElementById('add-custom-action-btn');
const reindexBtn = document.getElementById('reindex-btn');
const indexStatusBadge = document.getElementById('index-status-badge');
const indexDetails = document.getElementById('index-details');

// Onboarding Elements
const obShortcutInput = document.getElementById('ob-shortcut-input');
const obPathsList = document.getElementById('ob-paths-list');
const obAddPathBtn = document.getElementById('ob-add-path-btn');
const obStartBtn = document.getElementById('ob-start-btn');
let onboardingPaths = [];

// Default Configurations
const DEFAULT_CONFIG = {
  shortcut: 'Alt+Space', // Mac Option+Space is Alt+Space in Electron
  searchPaths: [],
  searchDepth: 3,
  ignoredFolders: ['node_modules', '.git', 'Library', 'dist', 'build', '.DS_Store', 'bower_components', 'tmp', 'temp'],
  actions: [
    { id: 'finder', name: 'Finder', command: 'open "{path}"', default: true },
    { id: 'terminal', name: 'Terminal', command: 'open -a Terminal "{path}"', default: false },
    { id: 'vscode', name: 'VS Code', command: 'open -a "Visual Studio Code" "{path}"', default: false }
  ]
};

// Custom Action Dialog
const actionDialog = document.getElementById('action-dialog');
const actionNameInput = document.getElementById('action-name-input');
const actionCmdInput = document.getElementById('action-cmd-input');
const dialogCancelBtn = document.getElementById('dialog-cancel-btn');
const dialogSaveBtn = document.getElementById('dialog-save-btn');
const dialogTitle = document.getElementById('dialog-title');
let editingActionId = null;

// Initialize
window.addEventListener('DOMContentLoaded', async () => {
  setupEventListeners();
  await initApp();
});

async function generateAndSaveTrayIcon() {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 22;
    canvas.height = 22;
    const ctx = canvas.getContext('2d');
    
    // Draw pixel-perfect status tray icon matching the new solid squircle folder icon
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#000000';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    // Draw the squircle plate border (22x22 canvas, squircle from 2 to 20)
    const r = 4;
    ctx.beginPath();
    ctx.moveTo(6, 2);
    ctx.lineTo(16, 2);
    ctx.quadraticCurveTo(20, 2, 20, 6);
    ctx.lineTo(20, 16);
    ctx.quadraticCurveTo(20, 20, 16, 20);
    ctx.lineTo(6, 20);
    ctx.quadraticCurveTo(2, 20, 2, 16);
    ctx.lineTo(2, 6);
    ctx.quadraticCurveTo(2, 2, 6, 2);
    ctx.closePath();
    ctx.stroke();
    
    // Draw solid folder inside squircle
    ctx.beginPath();
    ctx.moveTo(6, 15);
    ctx.lineTo(6, 7);
    ctx.lineTo(10, 7);
    ctx.lineTo(11.5, 8.5);
    ctx.lineTo(16, 8.5);
    ctx.lineTo(16, 15);
    ctx.closePath();
    ctx.fill();
    
    // Cut out the magnifying glass lens
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(11, 12, 2.5, 0, Math.PI * 2);
    ctx.fill();
    
    // Draw lens border and handle in black
    ctx.globalCompositeOperation = 'source-over';
    ctx.beginPath();
    ctx.arc(11, 12, 2.5, 0, Math.PI * 2);
    ctx.stroke();
    
    // Draw magnifying glass handle
    ctx.beginPath();
    ctx.moveTo(12.7, 13.7);
    ctx.lineTo(15.5, 16.5);
    ctx.stroke();
    
    const dataURL = canvas.toDataURL('image/png');
    await window.finter.saveTrayIcon(dataURL);
  } catch (err) {
    console.error('Failed to generate tray icon:', err);
  }
}

// App Lifecycle Initializer
async function initApp() {
  await generateAndSaveTrayIcon();
  config = await window.finter.getConfig();
  
  if (!config) {
    // Populate onboarding inputs with defaults
    obShortcutInput.value = DEFAULT_CONFIG.shortcut;
    
    // Auto-detect installed developer apps for macOS out of the box!
    let detectedActions = DEFAULT_CONFIG.actions;
    try {
      const detected = await window.finter.detectApps();
      if (detected && detected.length > 0) {
        detectedActions = detected;
      }
    } catch (e) {
      console.error('Failed to detect installed apps:', e);
    }
    
    // Store detected actions in a temp variable to save upon onboarding completion
    window.onboardingActions = detectedActions;
    
    // Defaults for onboarding ignore and depth
    document.getElementById('ob-depth-input').value = 2;
    document.getElementById('ob-depth-val').innerText = 2;
    document.getElementById('ob-ignore-input').value = DEFAULT_CONFIG.ignoredFolders.join(', ');
    
    onboardingPaths = [];
    updateOnboardingPathsUI();
    showScreen('onboarding');
  } else {
    showScreen('search');
    // Set settings UI values
    loadSettingsIntoUI();
    // Perform initial crawl
    await crawlDirectories();
  }
}

function showScreen(screenType) {
  if (screenType === 'onboarding') {
    onboardingScreen.classList.remove('hidden');
    searchScreen.classList.add('hidden');
  } else {
    onboardingScreen.classList.add('hidden');
    searchScreen.classList.remove('hidden');
    searchInput.focus();
  }
}

// ----------------------------------------------------
// UI Logic & View Updates
// ----------------------------------------------------

function updateIndexingUI(indexing) {
  if (indexing) {
    indexingBanner.classList.remove('hidden');
    indexStatusBadge.classList.add('indexing');
    indexStatusBadge.innerText = 'Indexing';
    indexStatusBadge.style.background = 'rgba(139, 92, 246, 0.15)';
    indexStatusBadge.style.color = '#c084fc';
  } else {
    indexingBanner.classList.add('hidden');
    indexStatusBadge.classList.remove('indexing');
    indexStatusBadge.innerText = 'Ready';
    indexStatusBadge.style.background = 'rgba(16, 185, 129, 0.15)';
    indexStatusBadge.style.color = 'var(--accent-success)';
  }
}

function updateOnboardingPathsUI() {
  obPathsList.innerHTML = '';
  onboardingPaths.forEach((p, idx) => {
    const li = document.createElement('li');
    li.className = 'path-item';
    li.innerHTML = `
      <span class="path-text" title="${p}">${p}</span>
      <button class="path-remove" data-idx="${idx}">&times;</button>
    `;
    obPathsList.appendChild(li);
  });
  
  // Attach removes
  obPathsList.querySelectorAll('.path-remove').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const idx = parseInt(e.target.getAttribute('data-idx'));
      onboardingPaths.splice(idx, 1);
      updateOnboardingPathsUI();
    });
  });
}

function loadSettingsIntoUI() {
  if (!config) return;
  settingsShortcutInput.value = config.shortcut || '';
  settingsDepthInput.value = config.searchDepth || 3;
  depthValDisplay.innerText = config.searchDepth || 3;
  settingsIgnoreInput.value = (config.ignoredFolders || []).join(', ');
  
  // Set theme radio selection
  const themeVal = config.theme || 'dark';
  const radio = document.querySelector(`input[name="settings-theme"][value="${themeVal}"]`);
  if (radio) radio.checked = true;
  applyTheme(themeVal);
  
  renderSettingsPaths();
  renderSettingsActions();
}

function renderSettingsPaths() {
  settingsPathsList.innerHTML = '';
  (config.searchPaths || []).forEach((p, idx) => {
    const li = document.createElement('li');
    li.className = 'path-item';
    li.innerHTML = `
      <span class="path-text" title="${p}">${p}</span>
      <button class="path-remove" data-idx="${idx}">&times;</button>
    `;
    settingsPathsList.appendChild(li);
  });
  
  // Attach removes
  settingsPathsList.querySelectorAll('.path-remove').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const idx = parseInt(e.target.getAttribute('data-idx'));
      config.searchPaths.splice(idx, 1);
      await saveConfig();
      renderSettingsPaths();
    });
  });
}

function renderSettingsActions() {
  actionsEditorList.innerHTML = '';
  (config.actions || []).forEach((act) => {
    const item = document.createElement('div');
    item.className = 'editor-action-item';
    item.innerHTML = `
      <div class="editor-action-info">
        <span class="editor-action-name">${act.name}</span>
        <span class="editor-action-cmd">${act.command}</span>
        ${act.default ? '<span class="action-default-badge">Default</span>' : ''}
      </div>
      <div class="editor-action-btns">
        <button class="action-icon-btn make-default-btn" data-id="${act.id}" title="Set as Default">⭐</button>
        <button class="action-icon-btn edit-action-btn" data-id="${act.id}" title="Edit">✏️</button>
        <button class="action-icon-btn delete-action-btn" data-id="${act.id}" title="Delete">🗑️</button>
      </div>
    `;
    actionsEditorList.appendChild(item);
  });

  // Attach event listeners
  actionsEditorList.querySelectorAll('.make-default-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = e.currentTarget.getAttribute('data-id');
      config.actions = config.actions.map(a => ({
        ...a,
        default: a.id === id
      }));
      await saveConfig();
      renderSettingsActions();
    });
  });

  actionsEditorList.querySelectorAll('.edit-action-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const id = e.currentTarget.getAttribute('data-id');
      const action = config.actions.find(a => a.id === id);
      if (action) {
        editingActionId = id;
        dialogTitle.innerText = 'Edit Application Action';
        actionNameInput.value = action.name;
        actionCmdInput.value = action.command;
        actionDialog.classList.remove('hidden');
      }
    });
  });

  actionsEditorList.querySelectorAll('.delete-action-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = e.currentTarget.getAttribute('data-id');
      // Do not allow deleting the last action
      if (config.actions.length <= 1) {
        alert("Cannot delete the only remaining application suggestion.");
        return;
      }
      const isDefault = config.actions.find(a => a.id === id)?.default;
      config.actions = config.actions.filter(a => a.id !== id);
      if (isDefault && config.actions.length > 0) {
        config.actions[0].default = true;
      }
      await saveConfig();
      renderSettingsActions();
    });
  });
}

// ----------------------------------------------------
// Folder Crawling & Fuzzy Search
// ----------------------------------------------------

async function crawlDirectories() {
  if (isIndexing) return;
  if (!config || !config.searchPaths || config.searchPaths.length === 0) {
    folders = [];
    filterFolders('');
    indexDetails.innerText = 'No search paths configured.';
    return;
  }
  
  isIndexing = true;
  updateIndexingUI(true);
  
  try {
    const depth = parseInt(config.searchDepth) || 3;
    const start = performance.now();
    folders = await window.finter.crawlDirectories(config.searchPaths, depth, config.ignoredFolders);
    const end = performance.now();
    
    // Sort folders alphabetically
    folders.sort((a, b) => a.name.localeCompare(b.name));
    
    indexDetails.innerText = `${folders.length.toLocaleString()} folders indexed in ${((end - start) / 1000).toFixed(2)}s`;
    
    filterFolders(searchInput.value);
  } catch (err) {
    console.error('Indexing failed:', err);
    indexDetails.innerText = `Indexing error: ${err.message}`;
  } finally {
    isIndexing = false;
    updateIndexingUI(false);
  }
}

function filterFolders(query) {
  query = query.trim().toLowerCase();
  
  if (!query) {
    filteredFolders = folders.slice(0, 50);
  } else {
    const scored = folders.map(f => {
      const lowerName = f.name.toLowerCase();
      let score = 0;
      
      if (lowerName === query) {
        score = 100;
      } else if (lowerName.startsWith(query)) {
        score = 80 - lowerName.indexOf(query);
      } else if (lowerName.includes(query)) {
        score = 50 - lowerName.indexOf(query);
      } else if (f.path.toLowerCase().includes(query)) {
        score = 20; // path match is fallback
      }
      return { folder: f, score };
    }).filter(item => item.score > 0);
    
    scored.sort((a, b) => b.score - a.score || a.folder.name.localeCompare(b.folder.name));
    filteredFolders = scored.map(item => item.folder).slice(0, 50);
  }
  
  selectedIndex = filteredFolders.length > 0 ? 0 : -1;
  renderResults();
}

function renderResults() {
  resultsList.innerHTML = '';
  
  if (filteredFolders.length === 0) {
    noResults.classList.remove('hidden');
    resultsList.classList.add('hidden');
    footerPath.innerText = 'No folder selected';
    return;
  }
  
  noResults.classList.add('hidden');
  resultsList.classList.remove('hidden');
  
  // Draw Raycast style category header
  const header = document.createElement('div');
  header.className = 'list-category-header';
  header.innerText = searchInput.value.trim() ? 'Search Results' : 'Suggestions';
  resultsList.appendChild(header);
  
  filteredFolders.forEach((folder, idx) => {
    const item = document.createElement('div');
    item.className = `result-item ${idx === selectedIndex ? 'selected' : ''}`;
    
    const displayPath = escapeHTML(truncatePath(folder.path, 55));
    
    item.innerHTML = `
      <div class="result-item-left">
        <span class="item-icon">📂</span>
        <span class="item-name">${escapeHTML(folder.name)}</span>
        <span class="item-desc">${displayPath}</span>
      </div>
      <div class="result-item-right">
        <span class="item-category">Folder</span>
      </div>
    `;
    
    item.addEventListener('click', () => {
      selectedIndex = idx;
      renderResults();
      openActionsMenu();
    });
    
    resultsList.appendChild(item);
  });
  
  // Scroll selected item into view
  const selectedItem = resultsList.querySelector('.result-item.selected');
  if (selectedItem) {
    selectedItem.scrollIntoView({ block: 'nearest' });
    footerPath.innerText = truncatePath(filteredFolders[selectedIndex].path, 50);
  }
}

// ----------------------------------------------------
// Folder Action Executions
// ----------------------------------------------------

async function runFolderAction(action, folderPath) {
  window.finter.hideWindow();
  
  try {
    const result = await window.finter.executeAction(action.command, folderPath);
    if (!result.success) {
      alert(`Failed to run action "${action.name}":\n${result.error}`);
    }
  } catch (err) {
    console.error('Execute action failed:', err);
  }
}

// ----------------------------------------------------
// Actions Drawer Menu
// ----------------------------------------------------

function openActionsMenu() {
  if (selectedIndex === -1 || filteredFolders.length === 0) return;
  const folder = filteredFolders[selectedIndex];
  
  actionsFolderName.innerText = truncatePath(folder.path, 55);
  actionsList.innerHTML = '';
  selectedActionIndex = 0;
  
  (config.actions || []).forEach((act, idx) => {
    const item = document.createElement('li');
    item.className = `action-item ${idx === selectedActionIndex ? 'selected' : ''}`;
    item.innerHTML = `
      <div class="action-label-row">
        <span class="action-name">${act.name}</span>
        ${act.default ? '<span class="action-default-badge">Default</span>' : ''}
      </div>
      <kbd>${idx + 1}</kbd>
    `;
    
    item.addEventListener('click', () => {
      runFolderAction(act, folder.path);
      closeActionsMenu();
    });
    
    actionsList.appendChild(item);
  });
  
  actionsOverlay.classList.remove('hidden');
}

function closeActionsMenu() {
  actionsOverlay.classList.add('hidden');
  selectedActionIndex = -1;
  searchInput.focus();
}

function renderActionsMenuSelection() {
  const items = actionsList.querySelectorAll('.action-item');
  items.forEach((item, idx) => {
    if (idx === selectedActionIndex) {
      item.classList.add('selected');
      item.scrollIntoView({ block: 'nearest' });
    } else {
      item.classList.remove('selected');
    }
  });
}

// ----------------------------------------------------
// Configurations Read & Save
// ----------------------------------------------------

async function saveConfig() {
  if (!config) return;
  const res = await window.finter.saveConfig(config);
  if (!res.success) {
    alert(`Failed to save configurations: ${res.error}`);
  }
}

// ----------------------------------------------------
// Key Event Recording & Hotkey Handling
// ----------------------------------------------------

const SPECIAL_KEYS = ['Control', 'Shift', 'Alt', 'Meta'];

function recordShortcut(e, inputEl) {
  e.preventDefault();
  e.stopPropagation();
  
  const keys = [];
  if (e.metaKey) keys.push('Command');
  if (e.ctrlKey) keys.push('Control');
  if (e.altKey) keys.push('Alt');
  if (e.shiftKey) keys.push('Shift');
  
  if (!SPECIAL_KEYS.includes(e.key)) {
    let keyName = '';
    
    // Map e.code to avoid macOS Option-modifier unicode replacements (e.g. Option+F -> ƒ)
    if (e.code.startsWith('Key')) {
      keyName = e.code.substring(3).toUpperCase();
    } else if (e.code.startsWith('Digit')) {
      keyName = e.code.substring(5);
    } else if (e.code === 'Space') {
      keyName = 'Space';
    } else if (e.code === 'ArrowUp') {
      keyName = 'Up';
    } else if (e.code === 'ArrowDown') {
      keyName = 'Down';
    } else if (e.code === 'ArrowLeft') {
      keyName = 'Left';
    } else if (e.code === 'ArrowRight') {
      keyName = 'Right';
    } else if (e.code === 'Comma') {
      keyName = ',';
    } else if (e.code === 'Period') {
      keyName = '.';
    } else if (e.code === 'Semicolon') {
      keyName = ';';
    } else if (e.code === 'Slash') {
      keyName = '/';
    } else if (e.code === 'Minus') {
      keyName = '-';
    } else if (e.code === 'Equal') {
      keyName = '=';
    } else {
      keyName = e.key;
      if (keyName.length === 1) keyName = keyName.toUpperCase();
    }
    
    keys.push(keyName);
    
    inputEl.value = keys.join('+');
    inputEl.blur();
    recordingInput = null;
    
    // Save dynamically if not onboarding
    if (inputEl.id === 'settings-shortcut-input') {
      config.shortcut = inputEl.value;
      saveConfig();
    }
  }
}

// ----------------------------------------------------
// Setup Global Event Listeners
// ----------------------------------------------------

function setupEventListeners() {
  // Global App keydown dispatcher
  window.addEventListener('keydown', handleGlobalKeydown);
  
  // Shortcut Inputs
  [obShortcutInput, settingsShortcutInput].forEach(input => {
    input.addEventListener('focus', (e) => {
      recordingInput = e.target;
    });
    input.addEventListener('blur', () => {
      recordingInput = null;
    });
    input.addEventListener('keydown', (e) => {
      if (recordingInput) {
        recordShortcut(e, recordingInput);
      }
    });
  });

  // Onboarding Buttons
  obAddPathBtn.addEventListener('click', async () => {
    const paths = await window.finter.selectDirectories();
    if (paths && paths.length > 0) {
      onboardingPaths = [...onboardingPaths, ...paths];
      // remove duplicates
      onboardingPaths = [...new Set(onboardingPaths)];
      updateOnboardingPathsUI();
    }
  });

  const obDepthInput = document.getElementById('ob-depth-input');
  const obDepthVal = document.getElementById('ob-depth-val');
  if (obDepthInput && obDepthVal) {
    obDepthInput.addEventListener('input', (e) => {
      obDepthVal.innerText = e.target.value;
    });
  }

  obStartBtn.addEventListener('click', async () => {
    if (onboardingPaths.length === 0) {
      alert("Please add at least one folder search directory.");
      return;
    }
    
    const depthVal = parseInt(document.getElementById('ob-depth-input').value) || 2;
    const ignoreVal = document.getElementById('ob-ignore-input').value
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    
    config = {
      ...DEFAULT_CONFIG,
      shortcut: obShortcutInput.value || DEFAULT_CONFIG.shortcut,
      searchPaths: onboardingPaths,
      searchDepth: depthVal,
      ignoredFolders: ignoreVal,
      actions: window.onboardingActions || DEFAULT_CONFIG.actions
    };
    
    await saveConfig();
    showScreen('search');
    loadSettingsIntoUI();
    await crawlDirectories();
  });

  // Settings Toggles
  settingsBtn.addEventListener('click', () => {
    loadSettingsIntoUI();
    settingsOverlay.classList.remove('hidden');
  });
  
  settingsCloseBtn.addEventListener('click', () => {
    settingsOverlay.classList.add('hidden');
    searchInput.focus();
  });

  settingsAddPathBtn.addEventListener('click', async () => {
    const paths = await window.finter.selectDirectories();
    if (paths && paths.length > 0) {
      config.searchPaths = [...(config.searchPaths || []), ...paths];
      config.searchPaths = [...new Set(config.searchPaths)];
      await saveConfig();
      renderSettingsPaths();
    }
  });

  settingsDepthInput.addEventListener('input', (e) => {
    depthValDisplay.innerText = e.target.value;
  });

  settingsDepthInput.addEventListener('change', async (e) => {
    config.searchDepth = parseInt(e.target.value);
    await saveConfig();
  });

  settingsIgnoreInput.addEventListener('change', async (e) => {
    config.ignoredFolders = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
    await saveConfig();
  });

  document.querySelectorAll('input[name="settings-theme"]').forEach(radio => {
    radio.addEventListener('change', async (e) => {
      if (e.target.checked) {
        config.theme = e.target.value;
        applyTheme(config.theme);
        await saveConfig();
      }
    });
  });

  reindexBtn.addEventListener('click', async () => {
    await crawlDirectories();
  });

  const resetConfigBtn = document.getElementById('reset-config-btn');
  if (resetConfigBtn) {
    resetConfigBtn.addEventListener('click', async () => {
      if (confirm("Are you sure you want to reset Finter to default settings? This will clear your search directories and custom apps.")) {
        config = null;
        await window.finter.saveConfig(null);
        window.location.reload();
      }
    });
  }

  // Custom Action Modal Dialog
  addCustomActionBtn.addEventListener('click', () => {
    editingActionId = null;
    dialogTitle.innerText = 'Add Custom Application';
    actionNameInput.value = '';
    actionCmdInput.value = '';
    actionDialog.classList.remove('hidden');
  });

  dialogCancelBtn.addEventListener('click', () => {
    actionDialog.classList.add('hidden');
  });

  dialogSaveBtn.addEventListener('click', async () => {
    const name = actionNameInput.value.trim();
    const cmd = actionCmdInput.value.trim();
    
    if (!name || !cmd) {
      alert("Application Name and Command are required.");
      return;
    }
    
    if (!cmd.includes('{path}')) {
      alert("The Command must include the '{path}' placeholder so Finter knows where to pass the folder path.");
      return;
    }

    if (editingActionId) {
      // Modify
      config.actions = config.actions.map(a => {
        if (a.id === editingActionId) {
          return { ...a, name, command: cmd };
        }
        return a;
      });
    } else {
      // Add
      const newId = 'custom_' + Date.now();
      config.actions.push({
        id: newId,
        name,
        command: cmd,
        default: false
      });
    }

    await saveConfig();
    renderSettingsActions();
    actionDialog.classList.add('hidden');
  });

  // Search input typing
  searchInput.addEventListener('input', (e) => {
    filterFolders(e.target.value);
  });

  // Native window shown notifier (forces refocus search and optional background update check)
  window.finter.onWindowShown(() => {
    searchInput.value = '';
    filterFolders('');
    setTimeout(() => {
      searchInput.focus();
    }, 50);
  });

  window.finter.onOpenSettings(() => {
    loadSettingsIntoUI();
    settingsOverlay.classList.remove('hidden');
  });
}

// ----------------------------------------------------
// Global Keydown Handler
// ----------------------------------------------------

function handleGlobalKeydown(e) {
  // If recording shortcut, suppress other shortcuts
  if (recordingInput) return;

  // Escape to close drawers/panels or hide app
  if (e.key === 'Escape') {
    if (!actionDialog.classList.contains('hidden')) {
      actionDialog.classList.add('hidden');
    } else if (!actionsOverlay.classList.contains('hidden')) {
      closeActionsMenu();
    } else if (!settingsOverlay.classList.contains('hidden')) {
      settingsOverlay.classList.add('hidden');
      searchInput.focus();
    } else {
      window.finter.hideWindow();
    }
    return;
  }

  // Settings shortcut (Cmd+, or Ctrl+,)
  if ((e.metaKey || e.ctrlKey) && e.key === ',') {
    e.preventDefault();
    if (settingsOverlay.classList.contains('hidden')) {
      loadSettingsIntoUI();
      settingsOverlay.classList.remove('hidden');
    } else {
      settingsOverlay.classList.add('hidden');
      searchInput.focus();
    }
    return;
  }

  // If Dialog modal is open, trap key controls inside it
  if (!actionDialog.classList.contains('hidden')) {
    if (e.key === 'Enter') {
      dialogSaveBtn.click();
    }
    return;
  }

  // If Actions Drawer modal is open, control it
  if (!actionsOverlay.classList.contains('hidden')) {
    const numActions = config.actions.length;
    
    // Quick number selection (1-9)
    const num = parseInt(e.key);
    if (!isNaN(num) && num >= 1 && num <= numActions) {
      e.preventDefault();
      const folder = filteredFolders[selectedIndex];
      const act = config.actions[num - 1];
      runFolderAction(act, folder.path);
      closeActionsMenu();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedActionIndex = (selectedActionIndex + 1) % numActions;
      renderActionsMenuSelection();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedActionIndex = (selectedActionIndex - 1 + numActions) % numActions;
      renderActionsMenuSelection();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedActionIndex !== -1) {
        const folder = filteredFolders[selectedIndex];
        const act = config.actions[selectedActionIndex];
        runFolderAction(act, folder.path);
        closeActionsMenu();
      }
    }
    return;
  }

  // If Search screen is active
  if (!searchScreen.classList.contains('hidden')) {
    const numResults = filteredFolders.length;

    // Open Actions (Tab or Cmd+K)
    if (e.key === 'Tab' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      if (selectedIndex !== -1) {
        openActionsMenu();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (numResults > 0) {
        selectedIndex = (selectedIndex + 1) % numResults;
        renderResults();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (numResults > 0) {
        selectedIndex = (selectedIndex - 1 + numResults) % numResults;
        renderResults();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex !== -1) {
        openActionsMenu();
      }
    }
  }
}

// Helper Utilities
function escapeHTML(str) {
  return str.replace(/[&<>'"]/g, 
    tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag] || tag)
  );
}

function truncatePath(pathStr, maxLen = 65) {
  if (pathStr.length <= maxLen) return pathStr;
  
  const isWindows = pathStr.includes('\\');
  const sep = isWindows ? '\\' : '/';
  const parts = pathStr.split(sep);
  
  if (parts.length <= 3) {
    return '...' + pathStr.slice(-(maxLen - 3));
  }
  
  const first = parts.slice(0, 2).join(sep);
  const last = parts.slice(-2).join(sep);
  
  const middleLen = maxLen - first.length - last.length - 5;
  if (middleLen > 5) {
    const middleFull = parts.slice(2, -2).join(sep);
    const truncatedMiddle = '...' + middleFull.slice(-middleLen);
    return `${first}${sep}${truncatedMiddle}${sep}${last}`;
  } else {
    return `${first}${sep}...${sep}${last}`;
  }
}

function applyTheme(theme) {
  if (theme === 'light') {
    document.body.classList.add('light-theme');
  } else {
    document.body.classList.remove('light-theme');
  }
}
