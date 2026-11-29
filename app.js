window.__appBooted = true;

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
    getAuth,
    GoogleAuthProvider,
    signInWithPopup,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
    getFirestore,
    collection,
    addDoc,
    onSnapshot,
    query,
    orderBy,
    doc,
    setDoc,
    updateDoc,
    deleteDoc,
    Timestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import {
    DEFAULT_GRINDER,
    DEFAULT_GRIND,
    DEFAULT_POWDER_GRIND,
    DEFAULT_TEMP,
    POWDER_GRIND_OPTIONS,
    ROAST_LEVEL_OPTIONS,
    BREW_TIME_PRESETS,
    DEFAULT_POUR_TIMES,
    RATING_KEYS,
    generateUniqueId,
    normalizeMasterData,
    escapeHtml,
    debounce,
    formatBrewTime,
    parseBrewTimeToSec,
    formatGrindDisplay,
    calcRatingSum,
    showToast,
    renderPentagonRadarSVG,
    renderMasterListsUI,
    initMastersHandlers,
    renderStatsDashboard,
    initCsvHandlers
} from "./masters-stats.js";

const firebaseConfig = {
    apiKey: "AIzaSyAtbibgICThaebwVaLMccxdv0a7QELd9D4",
    authDomain: "coffee-drip-log.firebaseapp.com",
    projectId: "coffee-drip-log",
    storageBucket: "coffee-drip-log.firebasestorage.app",
    messagingSenderId: "407013958359",
    appId: "1:407013958359:web:fb27f89df1a07642094692",
    measurementId: "G-LFKXHQV2FK"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

// masters-stats.js と共有するアプリケーション状態
const state = {
    currentUser: null,
    cloudLogs: [],
    selectedGrinderId: DEFAULT_GRINDER.id,
    selectedGrinderName: 'C3',
    masterData: normalizeMasterData({})
};

let unsubscribeLogs = null;
let unsubscribeMasters = null;
let activeTab = 'record';

let drinkType = 'black';
let inputMode = 'beans';
let flavorMode = 'normal';
let beanFormMode = 'beans';
let currentRecipe = null;
let isScheduleManuallyEdited = false;

let filteredLogs = [];
let sortOrder = 'desc';
let viewMode = 'grid';
let gridCols = 3;
let pageSize = 10;
let currentPage = 1;
let initialRestoreApplied = false;

const GRID_COL_CLASSES = {
    1: 'grid grid-cols-1 gap-4',
    2: 'grid grid-cols-1 sm:grid-cols-2 gap-4',
    3: 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4',
    4: 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3',
    5: 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5'
};

const DOM = {
    authLoadingScreen: document.getElementById('auth-loading-screen'),
    loginGateScreen: document.getElementById('login-gate-screen'),
    appMainContainer: document.getElementById('app-main-container'),
    desktopNav: document.getElementById('desktop-nav'),
    mobileBottomNav: document.getElementById('mobile-bottom-nav'),
    headerAuthArea: document.getElementById('header-auth-area'),
    btnLoginGate: document.getElementById('btn-login-gate'),
    btnLogout: document.getElementById('btn-logout'),
    userAvatar: document.getElementById('user-avatar'),
    userName: document.getElementById('user-name'),

    // テンプレート・復帰バー
    selectTemplateLoad: document.getElementById('select-template-load'),
    btnApplyTemplate: document.getElementById('btn-apply-template'),
    btnSaveTemplate: document.getElementById('btn-save-template'),
    chkRestoreLastInput: document.getElementById('chk-restore-last-input'),
    btnResetFormDefaults: document.getElementById('btn-reset-form-defaults'),

    // Recipe Calculator
    btnDrinkBlack: document.getElementById('btn-drink-black'),
    btnDrinkLatte: document.getElementById('btn-drink-latte'),
    btnBeans: document.getElementById('btn-type-beans'),
    btnYield: document.getElementById('btn-type-yield'),
    btnFlavorSweet: document.getElementById('btn-flavor-sweet'),
    btnFlavorNormal: document.getElementById('btn-flavor-normal'),
    btnFlavorAcidic: document.getElementById('btn-flavor-acidic'),
    inputLabel: document.getElementById('input-label'),
    baseAmount: document.getElementById('base-amount'),
    isIceToggle: document.getElementById('is-ice-toggle'),
    resBeans: document.getElementById('res-beans'),
    resWater: document.getElementById('res-water'),
    resHotWater: document.getElementById('res-hot-water'),
    resIce: document.getElementById('res-ice'),
    resMilk: document.getElementById('res-milk'),
    iceSection: document.getElementById('ice-section'),
    milkSection: document.getElementById('milk-section'),
    pourList: document.getElementById('pour-list'),
    scheduleEditedBadge: document.getElementById('schedule-edited-badge'),
    btnResetSchedule: document.getElementById('btn-reset-schedule'),
    btnAddPour: document.getElementById('btn-add-pour'),

    // Save to Log
    logForm: document.getElementById('log-form'),
    btnSubmit: document.getElementById('btn-submit'),
    logRoasterName: document.getElementById('log-roaster-name'),
    roastersList: document.getElementById('roasters-list'),
    logBeansName: document.getElementById('log-beans-name'),
    beansList: document.getElementById('beans-list'),
    beanAutofillHint: document.getElementById('bean-autofill-hint'),
    logBrewerName: document.getElementById('log-brewer-name'),
    brewersList: document.getElementById('brewers-list'),
    btnFormBeans: document.getElementById('btn-form-beans'),
    btnFormPowder: document.getElementById('btn-form-powder'),
    logRoast: document.getElementById('log-roast'),
    btnGrinderSelector: document.getElementById('btn-grinder-selector'),
    logGrindLabel: document.getElementById('log-grind-label'),
    grinderLabelChevron: document.getElementById('grinder-label-chevron'),
    grinderSelectDropdown: document.getElementById('grinder-select-dropdown'),
    logGrind: document.getElementById('log-grind'),
    grindDropdown: document.getElementById('grind-dropdown'),
    logTemp: document.getElementById('log-temp'),
    tempDropdown: document.getElementById('temp-dropdown'),
    logBrewTime: document.getElementById('log-brew-time'),
    timeDropdown: document.getElementById('time-dropdown'),
    newRatingSum: document.getElementById('new-rating-sum'),
    logOverallScore: document.getElementById('log-overall-score'),
    logsContainer: document.getElementById('logs-container'),
    ratingContainer: document.getElementById('rating-inputs-container'),
    logNotes: document.getElementById('log-notes'),
    logDatetime: document.getElementById('log-datetime'),

    // History
    searchText: document.getElementById('search-text'),
    filterRoaster: document.getElementById('filter-roaster'),
    filterDrink: document.getElementById('filter-drink'),
    filterTemp: document.getElementById('filter-temp'),
    filterRoast: document.getElementById('filter-roast'),
    sortCriteria: document.getElementById('sort-criteria'),
    btnSortOrder: document.getElementById('btn-sort-order'),
    logCountBadge: document.getElementById('log-count-badge'),

    btnViewGrid: document.getElementById('btn-view-grid'),
    btnViewList: document.getElementById('btn-view-list'),
    gridColsControl: document.getElementById('grid-cols-control'),
    selectGridCols: document.getElementById('select-grid-cols'),
    selectPageSize: document.getElementById('select-page-size'),
    paginationInfo: document.getElementById('pagination-info'),
    paginationButtons: document.getElementById('pagination-buttons'),

    // Tabs & Settings
    tabBtnRecord: document.getElementById('tab-btn-record'),
    tabBtnHistory: document.getElementById('tab-btn-history'),
    tabBtnStats: document.getElementById('tab-btn-stats'),
    tabBtnMasters: document.getElementById('tab-btn-masters'),
    bottomTabBtnRecord: document.getElementById('bottom-tab-btn-record'),
    bottomTabBtnHistory: document.getElementById('bottom-tab-btn-history'),
    bottomTabBtnStats: document.getElementById('bottom-tab-btn-stats'),
    bottomTabBtnMasters: document.getElementById('bottom-tab-btn-masters'),
    contentRecord: document.getElementById('tab-content-record'),
    contentHistory: document.getElementById('tab-content-history'),
    contentStats: document.getElementById('tab-content-stats'),
    contentMasters: document.getElementById('tab-content-masters'),
    settingsRestoreToggle: document.getElementById('settings-restore-toggle'),

    // Stats filters
    statsFilterPeriod: document.getElementById('stats-filter-period'),
    statsFilterDrink: document.getElementById('stats-filter-drink'),
    statsFilterTemp: document.getElementById('stats-filter-temp')
};

function getUserLogsRef(uid) {
    return collection(db, 'users', uid, 'coffeeLogs');
}

function getMastersDocRef(uid) {
    return doc(db, 'users', uid, 'settings', 'masters');
}

function getGrinderConfigByIdOrName(idOrName) {
    return state.masterData.grinders.find(g => g.id === idOrName || g.name === idOrName)
        || state.masterData.grinders[0]
        || DEFAULT_GRINDER;
}

async function persistMasterData() {
    if (!state.currentUser) return;
    try {
        await setDoc(getMastersDocRef(state.currentUser.uid), state.masterData);
    } catch (err) {
        console.error('Failed to save master data:', err);
        showToast('マスタ・設定の保存に失敗しました', true);
    }
}

// --- 豆選択時の自動反映（販売店・焙煎度合い） ---
function handleBeanNameAutofill(rawName) {
    const trimmed = (rawName || '').trim();
    if (!trimmed) {
        DOM.beanAutofillHint.classList.add('hidden');
        return;
    }
    const currentRoaster = DOM.logRoasterName.value.trim();
    const candidates = state.masterData.beans.filter(b => b.name === trimmed);
    if (candidates.length === 0) {
        DOM.beanAutofillHint.classList.add('hidden');
        return;
    }

    const matched = (currentRoaster && candidates.find(b => b.roasterName === currentRoaster)) || candidates[0];
    const appliedParts = [];

    if (matched.roasterName) {
        DOM.logRoasterName.value = matched.roasterName;
        appliedParts.push(`販売店: ${matched.roasterName}`);
    }
    if (matched.roastLevel) {
        DOM.logRoast.value = matched.roastLevel;
        appliedParts.push(`焙煎度: ${matched.roastLevel}`);
    }

    if (appliedParts.length > 0) {
        DOM.beanAutofillHint.textContent = `豆マスタから自動反映 (${appliedParts.join(' / ')})`;
        DOM.beanAutofillHint.classList.remove('hidden');
    } else {
        DOM.beanAutofillHint.classList.add('hidden');
    }
}

DOM.logBeansName.addEventListener('change', (e) => handleBeanNameAutofill(e.target.value));
DOM.logBeansName.addEventListener('input', (e) => {
    // datalist選択時にも即反応するよう完全一致でチェック
    const val = e.target.value.trim();
    if (state.masterData.beans.some(b => b.name === val)) {
        handleBeanNameAutofill(val);
    } else {
        DOM.beanAutofillHint.classList.add('hidden');
    }
});

// --- リストボックス候補の整理モーダル（ここから直接削除・非表示） ---
let currentSuggestionCategory = 'roasters';

function getSuggestionItemsForCategory(category) {
    const hiddenSet = new Set(state.masterData.hiddenSuggestions?.[category] || []);
    const masterNames = state.masterData[category].map(item => item.name);
    const masterSet = new Set(masterNames);

    let logNames = [];
    if (category === 'roasters') {
        logNames = state.cloudLogs.map(l => (l.roasterName || '').trim()).filter(Boolean);
    } else if (category === 'beans') {
        logNames = state.cloudLogs.map(l => (l.beansName || '').trim()).filter(Boolean);
    } else if (category === 'brewers') {
        logNames = state.cloudLogs.map(l => (l.brewerName || '').trim()).filter(Boolean);
    }

    const allUnique = [...new Set([...masterNames, ...logNames])];
    const visible = allUnique
        .filter(name => !hiddenSet.has(name))
        .map(name => ({
            name,
            inMaster: masterSet.has(name)
        }));

    const hidden = [...hiddenSet];
    return { visible, hidden };
}

window.openSuggestionManager = function(category = 'roasters') {
    currentSuggestionCategory = category;
    const modal = document.getElementById('modal-suggestion-manager');
    const titleEl = document.getElementById('modal-suggestion-title');
    const bodyEl = document.getElementById('modal-suggestion-body');

    const labels = { roasters: '販売店', beans: '豆の名前', brewers: '抽出者' };
    titleEl.textContent = `入力候補の整理（${labels[category]}）`;

    ['roasters', 'beans', 'brewers'].forEach(cat => {
        const tabBtn = document.getElementById(`sug-tab-${cat}`);
        if (!tabBtn) return;
        tabBtn.className = cat === category
            ? 'px-3 py-1 text-xs rounded-lg font-semibold bg-slate-800 text-white'
            : 'px-3 py-1 text-xs rounded-lg font-semibold bg-white border border-gray-200 text-gray-600 hover:bg-gray-100';
    });

    const { visible, hidden } = getSuggestionItemsForCategory(category);

    let html = '';
    if (visible.length === 0) {
        html += `<p class="text-xs text-gray-400 py-6 text-center">現在リストボックスに表示される候補はありません。</p>`;
    } else {
        html += `<div class="space-y-1.5">` + visible.map(item => `
            <div class="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-lg border border-gray-200/80 text-xs gap-2">
                <div class="flex items-center gap-2 min-w-0">
                    <span class="font-semibold text-gray-800 truncate">${escapeHtml(item.name)}</span>
                    ${item.inMaster
                        ? '<span class="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-semibold shrink-0">マスタ</span>'
                        : '<span class="text-[10px] bg-gray-200 text-gray-600 px-1.5 py-0.5 rounded shrink-0">過去履歴のみ</span>'}
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    ${!item.inMaster ? `<button type="button" onclick="window.promoteSuggestionToMaster('${category}', '${escapeHtml(item.name)}')" class="px-2 py-1 text-[11px] bg-white border border-blue-200 text-blue-700 rounded hover:bg-blue-50">マスタ登録</button>` : ''}
                    <button type="button" onclick="window.removeSuggestionItem('${category}', '${escapeHtml(item.name)}')" class="px-2.5 py-1 text-[11px] bg-red-50 border border-red-200 text-red-600 font-semibold rounded hover:bg-red-100">削除</button>
                </div>
            </div>
        `).join('') + `</div>`;
    }

    if (hidden.length > 0) {
        html += `
            <div class="mt-4 pt-3 border-t border-gray-200">
                <p class="text-[11px] font-semibold text-gray-500 mb-2">リストから削除（非表示）済みの候補 (${hidden.length}件)</p>
                <div class="flex flex-wrap gap-1.5">
                    ${hidden.map(name => `
                        <button type="button" onclick="window.restoreSuggestionItem('${category}', '${escapeHtml(name)}')" class="inline-flex items-center gap-1 text-[11px] bg-gray-100 hover:bg-gray-200 text-gray-700 px-2.5 py-1 rounded-full transition-colors" title="クリックで候補に戻す">
                            <span>${escapeHtml(name)}</span>
                            <span class="text-blue-600 font-bold">+ 復元</span>
                        </button>
                    `).join('')}
                </div>
            </div>
        `;
    }

    bodyEl.innerHTML = html;
    modal.classList.remove('hidden');
};

window.removeSuggestionItem = async function(category, name) {
    // 1. マスタに存在すれば削除
    state.masterData[category] = state.masterData[category].filter(item => item.name !== name);

    // 2. 過去履歴由来で再出現しないよう非表示リストにも追加
    if (!state.masterData.hiddenSuggestions[category].includes(name)) {
        state.masterData.hiddenSuggestions[category].push(name);
    }

    // 3. デフォルト抽出者だった場合は解除
    if (category === 'brewers' && state.masterData.settings.defaultBrewer === name) {
        state.masterData.settings.defaultBrewerId = '';
        state.masterData.settings.defaultBrewer = '';
    }

    // 4. 記録画面の入力欄にその値が入っていたらクリア
    if (category === 'roasters' && DOM.logRoasterName.value.trim() === name) DOM.logRoasterName.value = '';
    if (category === 'beans' && DOM.logBeansName.value.trim() === name) {
        DOM.logBeansName.value = '';
        DOM.beanAutofillHint.classList.add('hidden');
    }
    if (category === 'brewers' && DOM.logBrewerName.value.trim() === name) DOM.logBrewerName.value = '';

    updateDatalistsAndFilters();
    renderMasterListsUI(state);
    window.openSuggestionManager(category);
    await persistMasterData();
    showToast(`「${name}」をリストから削除しました`);
};

window.promoteSuggestionToMaster = async function(category, name) {
    if (!state.masterData[category].some(item => item.name === name)) {
        if (category === 'beans') {
            state.masterData.beans.push({ id: generateUniqueId('bean'), name, roasterName: '', roastLevel: '' });
        } else if (category === 'roasters') {
            state.masterData.roasters.push({ id: generateUniqueId('roaster'), name });
        } else if (category === 'brewers') {
            state.masterData.brewers.push({ id: generateUniqueId('brewer'), name });
        }
    }
    state.masterData.hiddenSuggestions[category] = state.masterData.hiddenSuggestions[category].filter(x => x !== name);
    updateDatalistsAndFilters();
    renderMasterListsUI(state);
    window.openSuggestionManager(category);
    await persistMasterData();
    showToast(`「${name}」をマスタに登録しました`);
};

window.restoreSuggestionItem = async function(category, name) {
    state.masterData.hiddenSuggestions[category] = state.masterData.hiddenSuggestions[category].filter(x => x !== name);
    updateDatalistsAndFilters();
    window.openSuggestionManager(category);
    await persistMasterData();
    showToast(`「${name}」を候補に復元しました`);
};

// --- 前回入力内容のスナップショット保存・復元 ---
function getLastInputStorageKey() {
    return state.currentUser ? `brewlog_last_input_${state.currentUser.uid}` : 'brewlog_last_input_guest';
}

function captureCurrentFormSnapshot() {
    const ratings = {};
    RATING_KEYS.forEach(item => {
        const checked = document.querySelector(`input[name="new_${item.id}"]:checked`);
        ratings[item.id] = checked ? parseInt(checked.value, 10) : 3;
    });

    return {
        drinkType,
        inputMode,
        baseAmount: parseFloat(DOM.baseAmount.value) || 15,
        isIce: DOM.isIceToggle.checked,
        flavorMode,
        roasterName: DOM.logRoasterName.value.trim(),
        beansName: DOM.logBeansName.value.trim(),
        beanFormMode,
        roastLevel: DOM.logRoast.value,
        brewerName: DOM.logBrewerName.value.trim(),
        grinderId: state.selectedGrinderId,
        grinderName: state.selectedGrinderName,
        grind: DOM.logGrind.value.trim(),
        temp: DOM.logTemp.value.trim(),
        brewTime: DOM.logBrewTime.value.trim(),
        ratings,
        overallScore: DOM.logOverallScore.value.trim(),
        notes: DOM.logNotes.value,
        customPours: isScheduleManuallyEdited && currentRecipe ? currentRecipe.pours : null
    };
}

function saveLastInputSnapshot(snapshot) {
    try {
        localStorage.setItem(getLastInputStorageKey(), JSON.stringify(snapshot));
    } catch (e) {
        console.warn('localStorage save failed:', e);
    }
}

function loadLastInputSnapshot() {
    try {
        const raw = localStorage.getItem(getLastInputStorageKey());
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}

function applyFormSnapshot(snap) {
    if (!snap) return;
    drinkType = snap.drinkType || 'black';
    inputMode = snap.inputMode || 'beans';
    flavorMode = snap.flavorMode || 'normal';

    const activeDrink = "flex-1 px-3 py-2 text-xs sm:text-sm font-medium border bg-slate-800 text-white border-slate-800 focus:outline-none transition-colors";
    const inactiveDrink = "flex-1 px-3 py-2 text-xs sm:text-sm font-medium border bg-white text-gray-700 border-gray-300 hover:bg-gray-50 focus:outline-none transition-colors";
    DOM.btnDrinkBlack.className = (drinkType === 'black' ? activeDrink : inactiveDrink) + " rounded-l-lg";
    DOM.btnDrinkLatte.className = (drinkType === 'latte' ? activeDrink : inactiveDrink) + " rounded-r-lg";

    DOM.btnBeans.className = (inputMode === 'beans' ? activeDrink : inactiveDrink) + " rounded-l-lg";
    DOM.btnYield.className = (inputMode === 'yield' ? activeDrink : inactiveDrink) + " rounded-r-lg";
    DOM.inputLabel.textContent = inputMode === 'beans' ? '豆の量 (g)' : '総量 (ml)';

    DOM.baseAmount.value = snap.baseAmount ?? (inputMode === 'beans' ? 15 : 225);
    DOM.isIceToggle.checked = !!snap.isIce;

    const activeFlav = "flex-1 px-3 py-2 text-xs sm:text-sm font-medium border bg-slate-800 text-white border-slate-800 focus:outline-none transition-colors";
    const inactiveFlav = "flex-1 px-3 py-2 text-xs sm:text-sm font-medium border bg-white text-gray-700 border-gray-300 hover:bg-gray-50 focus:outline-none transition-colors";
    DOM.btnFlavorSweet.className = (flavorMode === 'sweet' ? activeFlav : inactiveFlav) + " rounded-l-lg";
    DOM.btnFlavorNormal.className = (flavorMode === 'normal' ? activeFlav : inactiveFlav);
    DOM.btnFlavorAcidic.className = (flavorMode === 'acidic' ? activeFlav : inactiveFlav) + " rounded-r-lg";

    DOM.logRoasterName.value = snap.roasterName || '';
    DOM.logBeansName.value = snap.beansName || '';
    DOM.logRoast.value = snap.roastLevel || '';
    DOM.logBrewerName.value = snap.brewerName || state.masterData.settings.defaultBrewer || '';
    DOM.logDatetime.value = '';
    DOM.beanAutofillHint.classList.add('hidden');

    if (snap.grinderId || snap.grinderName) {
        const gObj = getGrinderConfigByIdOrName(snap.grinderId || snap.grinderName);
        state.selectedGrinderId = gObj.id;
        state.selectedGrinderName = gObj.name;
    }
    updateBeanFormUI(snap.beanFormMode || 'beans');
    if (snap.grind !== undefined && snap.grind !== '') {
        DOM.logGrind.value = snap.grind;
    }
    DOM.logTemp.value = snap.temp || String(DEFAULT_TEMP);
    DOM.logBrewTime.value = snap.brewTime || '';
    DOM.logOverallScore.value = snap.overallScore || '';
    DOM.logNotes.value = snap.notes || '';

    DOM.ratingContainer.innerHTML = generateRatingUI('new', snap.ratings || {}, false);
    updateNewRatingSumDisplay();

    calculateRecipe(true);
    if (snap.customPours && Array.isArray(snap.customPours) && snap.customPours.length > 0) {
        isScheduleManuallyEdited = true;
        currentRecipe.pours = snap.customPours.map(p => ({ ...p }));
        recalculateFromCustomPours();
        renderRecipeUI();
    }
}

function resetFormToDefaults() {
    isScheduleManuallyEdited = false;
    DOM.logForm.reset();
    DOM.logRoasterName.value = '';
    DOM.logBeansName.value = '';
    DOM.beanAutofillHint.classList.add('hidden');
    // 標準抽出者（初期値）を反映
    DOM.logBrewerName.value = state.masterData.settings.defaultBrewer || '';
    DOM.logRoast.value = '';
    DOM.logDatetime.value = '';

    const defG = getGrinderConfigByIdOrName(state.masterData.settings.defaultGrinderId);
    state.selectedGrinderId = defG.id;
    state.selectedGrinderName = defG.name;

    updateBeanFormUI('beans');
    DOM.logGrind.value = String(DEFAULT_GRIND);
    DOM.logTemp.value = String(DEFAULT_TEMP);
    DOM.logBrewTime.value = '';
    DOM.logOverallScore.value = '';
    DOM.logNotes.value = '';

    DOM.ratingContainer.innerHTML = generateRatingUI('new', {}, false);
    updateNewRatingSumDisplay();

    inputMode = 'beans';
    DOM.inputLabel.textContent = '豆の量 (g)';
    DOM.baseAmount.value = 15;
    DOM.isIceToggle.checked = false;
    updateFlavorUI('normal');
    updateDrinkUI('black');
}

// --- 1ボックス・コンボボックス ＆ グラインダ切替 ---
function closeAllDropdowns() {
    document.querySelectorAll('.combo-dropdown').forEach(el => el.classList.add('hidden'));
}

function renderDropdownItems(dropdownEl, inputEl, items, onSelectCallback = null) {
    dropdownEl.innerHTML = items.map(item => `
        <button type="button" data-val="${escapeHtml(item.value)}" class="w-full text-left px-3.5 py-1.5 hover:bg-slate-100 text-gray-700 font-medium flex items-center justify-between transition-colors">
            <span>${escapeHtml(item.label)}</span>
        </button>
    `).join('');

    dropdownEl.querySelectorAll('button[data-val]').forEach(btn => {
        btn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            inputEl.value = btn.getAttribute('data-val');
            dropdownEl.classList.add('hidden');
            if (onSelectCallback) onSelectCallback(inputEl.value);
        });
    });
}

function setupSingleBoxCombo(inputEl, dropdownEl, getItemsFn, onBlurFormatFn = null) {
    const openMenu = () => {
        closeAllDropdowns();
        renderDropdownItems(dropdownEl, inputEl, getItemsFn(), onBlurFormatFn);
        dropdownEl.classList.remove('hidden');
    };
    inputEl.addEventListener('focus', openMenu);
    inputEl.addEventListener('click', openMenu);
    if (onBlurFormatFn) {
        inputEl.addEventListener('blur', () => onBlurFormatFn(inputEl.value));
    }
}

DOM.btnGrinderSelector.addEventListener('click', (e) => {
    e.stopPropagation();
    if (beanFormMode === 'powder') return;
    const isHidden = DOM.grinderSelectDropdown.classList.contains('hidden');
    closeAllDropdowns();
    if (isHidden) {
        DOM.grinderSelectDropdown.innerHTML = state.masterData.grinders.map(g => {
            const isSelected = g.id === state.selectedGrinderId;
            return `
                <button type="button" data-grinder-id="${escapeHtml(g.id)}" class="w-full text-left px-3 py-2 hover:bg-slate-100 flex items-center justify-between ${isSelected ? 'bg-blue-50 text-blue-700 font-bold' : 'text-gray-700'}">
                    <span>${escapeHtml(g.name)}</span>
                    <span class="text-[10px] text-gray-400">${g.minClick}〜${g.maxClick}</span>
                </button>
            `;
        }).join('');

        DOM.grinderSelectDropdown.querySelectorAll('button[data-grinder-id]').forEach(btn => {
            btn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                const gObj = getGrinderConfigByIdOrName(btn.getAttribute('data-grinder-id'));
                state.selectedGrinderId = gObj.id;
                state.selectedGrinderName = gObj.name;
                updateGrinderLabelUI();
                DOM.grinderSelectDropdown.classList.add('hidden');
                showToast(`グラインダを「${gObj.name}」に切り替えました`);
            });
        });
        DOM.grinderSelectDropdown.classList.remove('hidden');
    }
});

function updateGrinderLabelUI() {
    const gObj = getGrinderConfigByIdOrName(state.selectedGrinderId);
    state.selectedGrinderId = gObj.id;
    state.selectedGrinderName = gObj.name;

    if (beanFormMode === 'beans') {
        DOM.logGrindLabel.textContent = `挽目 (${gObj.name})`;
        DOM.grinderLabelChevron.classList.remove('hidden');
        DOM.btnGrinderSelector.classList.add('cursor-pointer', 'hover:text-blue-600');
    } else {
        DOM.logGrindLabel.textContent = '挽目 (粒度)';
        DOM.grinderLabelChevron.classList.add('hidden');
        DOM.btnGrinderSelector.classList.remove('cursor-pointer', 'hover:text-blue-600');
    }
}

document.querySelectorAll('[data-combo-toggle]').forEach(btn => {
    btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const targetId = btn.getAttribute('data-combo-toggle');
        const targetEl = document.getElementById(targetId);
        if (!targetEl) return;
        const isHidden = targetEl.classList.contains('hidden');
        closeAllDropdowns();
        if (isHidden) {
            const wrapper = btn.closest('.combo-box-wrapper');
            const inputEl = wrapper ? wrapper.querySelector('input') : null;
            if (inputEl) inputEl.focus();
        }
    });
});

document.addEventListener('click', (e) => {
    if (!e.target.closest('.combo-box-wrapper')) {
        closeAllDropdowns();
    }
});

setupSingleBoxCombo(DOM.logGrind, DOM.grindDropdown, () => {
    if (beanFormMode === 'powder') {
        return POWDER_GRIND_OPTIONS.map(opt => ({ value: opt, label: opt }));
    }
    const cfg = getGrinderConfigByIdOrName(state.selectedGrinderId);
    const min = Number(cfg.minClick) || 1;
    const max = Number(cfg.maxClick) || 40;
    const step = Number(cfg.step) || 1;
    const list = [];
    for (let v = min; v <= max + 0.0001; v += step) {
        const valStr = Number.isInteger(v) ? String(v) : v.toFixed(1);
        list.push({ value: valStr, label: `${valStr} click` });
    }
    return list;
});

setupSingleBoxCombo(DOM.logTemp, DOM.tempDropdown, () => {
    const list = [];
    for (let v = 75; v <= 96; v++) {
        list.push({ value: String(v), label: `${v}℃` });
    }
    return list;
});

setupSingleBoxCombo(
    DOM.logBrewTime,
    DOM.timeDropdown,
    () => BREW_TIME_PRESETS.map(t => ({ value: t, label: t })),
    (val) => {
        const sec = parseBrewTimeToSec(val);
        if (sec !== null) {
            DOM.logBrewTime.value = formatBrewTime(sec);
        }
    }
);

function updateBeanFormUI(mode) {
    beanFormMode = mode;
    const active = "flex-1 px-2.5 py-2 text-xs sm:text-sm font-medium border bg-slate-800 text-white border-slate-800 focus:outline-none transition-colors";
    const inactive = "flex-1 px-2.5 py-2 text-xs sm:text-sm font-medium border bg-white text-gray-700 border-gray-300 hover:bg-gray-50 focus:outline-none transition-colors";
    if (mode === 'beans') {
        DOM.btnFormBeans.className = active + " rounded-l-lg";
        DOM.btnFormPowder.className = inactive + " rounded-r-lg";
        DOM.logGrind.inputMode = 'decimal';
        DOM.logGrind.placeholder = '18';
        if (POWDER_GRIND_OPTIONS.includes(DOM.logGrind.value)) {
            DOM.logGrind.value = String(DEFAULT_GRIND);
        }
    } else {
        DOM.btnFormBeans.className = inactive + " rounded-l-lg";
        DOM.btnFormPowder.className = active + " rounded-r-lg";
        DOM.logGrind.inputMode = 'text';
        DOM.logGrind.placeholder = '中挽き';
        if (!POWDER_GRIND_OPTIONS.includes(DOM.logGrind.value)) {
            DOM.logGrind.value = DEFAULT_POWDER_GRIND;
        }
    }
    updateGrinderLabelUI();
}

DOM.btnFormBeans.addEventListener('click', () => updateBeanFormUI('beans'));
DOM.btnFormPowder.addEventListener('click', () => updateBeanFormUI('powder'));

// --- テンプレート & 前回復帰コントロール ---
function syncRestoreSettingUI() {
    const isEnabled = !!state.masterData.settings.restoreLastInput;
    DOM.chkRestoreLastInput.checked = isEnabled;
    DOM.settingsRestoreToggle.checked = isEnabled;
}

async function handleToggleRestoreSetting(newVal) {
    state.masterData.settings.restoreLastInput = newVal;
    syncRestoreSettingUI();
    if (newVal) {
        saveLastInputSnapshot(captureCurrentFormSnapshot());
    }
    await persistMasterData();
    showToast(`前回入力内容での復帰を${newVal ? 'ON' : 'OFF'}にしました`);
}

DOM.chkRestoreLastInput.addEventListener('change', (e) => handleToggleRestoreSetting(e.target.checked));
DOM.settingsRestoreToggle.addEventListener('change', (e) => handleToggleRestoreSetting(e.target.checked));
DOM.btnResetFormDefaults.addEventListener('click', () => {
    resetFormToDefaults();
    showToast('フォームを初期値に戻しました');
});

DOM.btnSaveTemplate.addEventListener('click', async () => {
    if (!state.currentUser) return;
    const defaultName = [DOM.logRoasterName.value.trim(), DOM.logBeansName.value.trim()].filter(Boolean).join(' ') || 'マイレシピ';
    const tplName = prompt('テンプレート名を入力してください:', defaultName);
    if (!tplName || !tplName.trim()) return;

    const snap = captureCurrentFormSnapshot();
    const newTpl = { id: generateUniqueId('tpl'), name: tplName.trim(), data: snap };
    state.masterData.templates = [...state.masterData.templates, newTpl];
    renderMasterListsUI(state);
    await persistMasterData();
    DOM.selectTemplateLoad.value = newTpl.id;
    showToast(`テンプレート「${newTpl.name}」を保存しました`);
});

DOM.btnApplyTemplate.addEventListener('click', () => {
    const tplId = DOM.selectTemplateLoad.value;
    if (!tplId) {
        showToast('読み込むテンプレートを選択してください', true);
        return;
    }
    const tpl = state.masterData.templates.find(t => t.id === tplId);
    if (!tpl) return;
    applyFormSnapshot(tpl.data);
    showToast(`テンプレート「${tpl.name}」を読み込みました`);
});

// --- Datalist & フィルタ候補の統合更新（非表示リストを除外） ---
function updateDatalistsAndFilters() {
    const hs = state.masterData.hiddenSuggestions || { roasters: [], beans: [], brewers: [] };

    const roasterOptions = getSuggestionItemsForCategory('roasters').visible.map(x => x.name);
    const roastersHtml = roasterOptions.map(name => `<option value="${escapeHtml(name)}"></option>`).join('');
    DOM.roastersList.innerHTML = roastersHtml;
    const modalRoastersDatalist = document.getElementById('modal-roasters-datalist');
    if (modalRoastersDatalist) modalRoastersDatalist.innerHTML = roastersHtml;

    // 履歴フィルタの販売店は過去の全履歴＋マスタを表示
    const allHistoryRoasters = [...new Set([
        ...state.masterData.roasters.map(r => r.name),
        ...state.cloudLogs.map(l => l.roasterName).filter(Boolean)
    ])];
    const currentFilterRoaster = DOM.filterRoaster.value;
    DOM.filterRoaster.innerHTML = `<option value="all">すべて</option>` +
        allHistoryRoasters.map(name => `<option value="${escapeHtml(name)}" ${name === currentFilterRoaster ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('');

    const beanOptions = getSuggestionItemsForCategory('beans').visible.map(x => x.name);
    const beansHtml = beanOptions.map(name => `<option value="${escapeHtml(name)}"></option>`).join('');
    DOM.beansList.innerHTML = beansHtml;
    const modalBeansDatalist = document.getElementById('modal-beans-datalist');
    if (modalBeansDatalist) modalBeansDatalist.innerHTML = beansHtml;

    const brewerOptions = getSuggestionItemsForCategory('brewers').visible.map(x => x.name);
    const brewersHtml = brewerOptions.map(name => `<option value="${escapeHtml(name)}"></option>`).join('');
    DOM.brewersList.innerHTML = brewersHtml;
    const modalBrewersDatalist = document.getElementById('modal-brewers-datalist');
    if (modalBrewersDatalist) modalBrewersDatalist.innerHTML = brewersHtml;
}

// --- 認証・Firestore同期 ---
async function handleLogin() {
    try {
        await signInWithPopup(auth, provider);
        showToast('ログインしました');
    } catch (error) {
        console.error('Login error:', error);
        showToast('ログインに失敗しました: ' + error.message, true);
    }
}

async function handleLogout() {
    try {
        await signOut(auth);
        showToast('ログアウトしました');
    } catch (error) {
        console.error('Logout error:', error);
        showToast('ログアウトに失敗しました', true);
    }
}

DOM.btnLoginGate.addEventListener('click', handleLogin);
DOM.btnLogout.addEventListener('click', handleLogout);

window.switchTab = function(tabId) {
    if (!state.currentUser) return;
    activeTab = tabId;

    const topActive = "border-b-2 border-blue-400 text-blue-400 px-3 h-full flex items-center text-sm font-medium transition-colors whitespace-nowrap";
    const topInactive = "border-b-2 border-transparent text-slate-400 hover:text-slate-300 px-3 h-full flex items-center text-sm font-medium transition-colors whitespace-nowrap";
    const bottomActive = "flex-1 flex flex-col items-center justify-center py-2 text-blue-600 transition-colors";
    const bottomInactive = "flex-1 flex flex-col items-center justify-center py-2 text-gray-400 hover:text-gray-600 transition-colors";

    DOM.tabBtnRecord.className = tabId === 'record' ? topActive : topInactive;
    DOM.tabBtnHistory.className = tabId === 'history' ? topActive : topInactive;
    DOM.tabBtnStats.className = tabId === 'stats' ? topActive : topInactive;
    DOM.tabBtnMasters.className = tabId === 'masters' ? topActive : topInactive;

    DOM.bottomTabBtnRecord.className = tabId === 'record' ? bottomActive : bottomInactive;
    DOM.bottomTabBtnHistory.className = tabId === 'history' ? bottomActive : bottomInactive;
    DOM.bottomTabBtnStats.className = tabId === 'stats' ? bottomActive : bottomInactive;
    DOM.bottomTabBtnMasters.className = tabId === 'masters' ? bottomActive : bottomInactive;

    DOM.contentRecord.classList.toggle('tab-hidden', tabId !== 'record');
    DOM.contentHistory.classList.toggle('tab-hidden', tabId !== 'history');
    DOM.contentStats.classList.toggle('tab-hidden', tabId !== 'stats');
    DOM.contentMasters.classList.toggle('tab-hidden', tabId !== 'masters');

    if (tabId === 'history') {
        applyFiltersAndSort(false);
    } else if (tabId === 'stats') {
        renderStatsDashboard(state);
    } else if (tabId === 'masters') {
        renderMasterListsUI(state);
    }
    window.scrollTo(0, 0);
};

onAuthStateChanged(auth, (user) => {
    if (unsubscribeLogs) { unsubscribeLogs(); unsubscribeLogs = null; }
    if (unsubscribeMasters) { unsubscribeMasters(); unsubscribeMasters = null; }

    state.currentUser = user;
    initialRestoreApplied = false;
    DOM.authLoadingScreen.classList.add('hidden');

    if (user) {
        DOM.loginGateScreen.classList.add('hidden');
        DOM.appMainContainer.classList.remove('hidden');
        DOM.desktopNav.classList.add('sm:flex');
        DOM.mobileBottomNav.classList.remove('hidden');
        DOM.mobileBottomNav.classList.add('flex', 'sm:hidden');
        DOM.headerAuthArea.classList.remove('hidden');
        DOM.headerAuthArea.classList.add('flex');

        DOM.userName.textContent = user.displayName || user.email || 'User';
        if (user.photoURL) {
            DOM.userAvatar.src = user.photoURL;
            DOM.userAvatar.classList.remove('hidden');
        } else {
            DOM.userAvatar.classList.add('hidden');
        }

        unsubscribeMasters = onSnapshot(getMastersDocRef(user.uid), (docSnap) => {
            if (docSnap.exists()) {
                state.masterData = normalizeMasterData(docSnap.data(), user.displayName || '');
            } else {
                state.masterData = normalizeMasterData({}, user.displayName || '');
            }

            syncRestoreSettingUI();
            renderMasterListsUI(state);
            updateDatalistsAndFilters();

            if (!initialRestoreApplied) {
                initialRestoreApplied = true;
                const defG = getGrinderConfigByIdOrName(state.masterData.settings.defaultGrinderId);
                state.selectedGrinderId = defG.id;
                state.selectedGrinderName = defG.name;
                updateGrinderLabelUI();

                if (state.masterData.settings.restoreLastInput) {
                    const savedSnap = loadLastInputSnapshot();
                    if (savedSnap) {
                        applyFormSnapshot(savedSnap);
                    } else if (state.masterData.settings.defaultBrewer) {
                        DOM.logBrewerName.value = state.masterData.settings.defaultBrewer;
                    }
                } else if (state.masterData.settings.defaultBrewer) {
                    DOM.logBrewerName.value = state.masterData.settings.defaultBrewer;
                }
            }
        });

        const q = query(getUserLogsRef(user.uid), orderBy("createdAt", "desc"));
        unsubscribeLogs = onSnapshot(q, (snapshot) => {
            state.cloudLogs = [];
            snapshot.forEach((docSnap) => {
                state.cloudLogs.push({ id: docSnap.id, ...docSnap.data() });
            });
            updateDatalistsAndFilters();
            if (activeTab === 'history') {
                applyFiltersAndSort(false);
            } else if (activeTab === 'stats') {
                renderStatsDashboard(state);
            }
        }, (error) => {
            console.error("Snapshot error:", error);
            showToast('データの同期に失敗しました', true);
        });

        if (window.location.hash === '#history') window.switchTab('history');
        else if (window.location.hash === '#stats') window.switchTab('stats');
        else if (window.location.hash === '#masters') window.switchTab('masters');
        else window.switchTab('record');
    } else {
        state.cloudLogs = [];
        filteredLogs = [];
        DOM.logsContainer.innerHTML = '';

        DOM.appMainContainer.classList.add('hidden');
        DOM.desktopNav.classList.remove('sm:flex');
        DOM.mobileBottomNav.classList.add('hidden');
        DOM.mobileBottomNav.classList.remove('flex', 'sm:hidden');
        DOM.headerAuthArea.classList.add('hidden');
        DOM.headerAuthArea.classList.remove('flex');
        DOM.loginGateScreen.classList.remove('hidden');
    }
});

// --- 4:6 Recipe Calculator & 抽出スケジュール ---
function calculateRecipe(forceAuto = true) {
    if (forceAuto) isScheduleManuallyEdited = false;

    const amount = parseFloat(DOM.baseAmount.value) || 0;
    const isIce = DOM.isIceToggle.checked;
    const beans = inputMode === 'beans' ? amount : amount / 15;
    let baseYield = inputMode === 'beans' ? amount * 15 : amount;

    let milkAmount = 0;
    if (drinkType === 'latte') {
        milkAmount = baseYield * 0.5;
        baseYield = baseYield * 0.5;
    }

    const iceAmount = isIce ? baseYield * 0.5 : 0;
    const hotWaterAmount = isIce ? baseYield * 0.5 : baseYield;
    const phase40 = hotWaterAmount * 0.4;
    const phase60 = hotWaterAmount * 0.6;

    let p1, p2;
    if (flavorMode === 'sweet') { p1 = phase40 * 0.4; p2 = phase40 * 0.6; }
    else if (flavorMode === 'acidic') { p1 = phase40 * 0.6; p2 = phase40 * 0.4; }
    else { p1 = phase40 * 0.5; p2 = phase40 * 0.5; }

    const p3 = phase60 / 3;
    const rawAmounts = [p1, p2, p3, p3, p3].map(v => Math.round(v));
    const types = ['蒸らし', '味調整', '濃度調整', '濃度調整', '濃度調整'];

    let runningAccum = 0;
    const pours = rawAmounts.map((amt, i) => {
        runningAccum += amt;
        return {
            id: i + 1,
            type: types[i],
            time: DEFAULT_POUR_TIMES[i] || '',
            amount: amt,
            accum: runningAccum
        };
    });

    currentRecipe = {
        drinkType,
        beans: Number(beans.toFixed(1)),
        totalYield: Number((baseYield + milkAmount).toFixed(0)),
        isIce,
        iceAmount: Number(iceAmount.toFixed(0)),
        hotWaterAmount: Number(runningAccum.toFixed(0)),
        milkAmount: Number(milkAmount.toFixed(0)),
        flavor: flavorMode,
        isCustomSchedule: false,
        pours
    };
    renderRecipeUI();
}

function recalculateFromCustomPours() {
    if (!currentRecipe || !Array.isArray(currentRecipe.pours)) return;
    let runningAccum = 0;
    currentRecipe.pours.forEach((pour, idx) => {
        pour.id = idx + 1;
        const amt = Math.max(0, Number(pour.amount) || 0);
        pour.amount = amt;
        runningAccum += amt;
        pour.accum = runningAccum;
    });

    currentRecipe.hotWaterAmount = runningAccum;
    currentRecipe.isCustomSchedule = isScheduleManuallyEdited;
    currentRecipe.totalYield = Math.round(runningAccum + (currentRecipe.iceAmount || 0) + (currentRecipe.milkAmount || 0));

    DOM.resWater.textContent = `${currentRecipe.totalYield}ml`;
    DOM.resHotWater.textContent = `お湯: ${currentRecipe.hotWaterAmount}ml`;
    DOM.scheduleEditedBadge.classList.toggle('hidden', !isScheduleManuallyEdited);

    const accumSpans = DOM.pourList.querySelectorAll('[data-pour-accum]');
    currentRecipe.pours.forEach((pour, idx) => {
        if (accumSpans[idx]) accumSpans[idx].textContent = `${pour.accum}ml`;
    });
}

function renderRecipeUI() {
    if (!currentRecipe) return;
    DOM.resBeans.textContent = `${currentRecipe.beans}g`;
    DOM.resWater.textContent = `${currentRecipe.totalYield}ml`;
    DOM.resHotWater.textContent = `お湯: ${currentRecipe.hotWaterAmount}ml`;
    DOM.scheduleEditedBadge.classList.toggle('hidden', !isScheduleManuallyEdited);

    if (currentRecipe.isIce) {
        DOM.iceSection.classList.remove('hidden');
        DOM.resIce.textContent = `${currentRecipe.iceAmount}g`;
    } else {
        DOM.iceSection.classList.add('hidden');
    }

    if (currentRecipe.drinkType === 'latte') {
        DOM.milkSection.classList.remove('hidden');
        DOM.resMilk.textContent = `${currentRecipe.milkAmount}ml`;
    } else {
        DOM.milkSection.classList.add('hidden');
    }

    DOM.pourList.innerHTML = currentRecipe.pours.map((pour, idx) => `
        <li class="grid grid-cols-12 gap-1 items-center py-1 border-b border-gray-200/60 last:border-0">
            <div class="col-span-1">
                <span class="text-gray-400 font-bold text-[11px]">${idx + 1}</span>
            </div>
            <div class="col-span-4">
                <input type="text" data-pour-idx="${idx}" data-pour-field="type" value="${escapeHtml(pour.type)}" class="w-full bg-white border border-gray-200 rounded px-1.5 py-0.5 text-xs text-gray-700 focus:border-blue-400 focus:outline-none">
            </div>
            <div class="col-span-2">
                <input type="text" data-pour-idx="${idx}" data-pour-field="time" value="${escapeHtml(pour.time || '')}" placeholder="0:00" class="w-full bg-white border border-gray-200 rounded px-1 py-0.5 text-[11px] text-center text-gray-600 focus:border-blue-400 focus:outline-none">
            </div>
            <div class="col-span-3 flex items-center justify-end">
                <input type="number" min="0" step="1" data-pour-idx="${idx}" data-pour-field="amount" value="${Math.round(pour.amount)}" class="w-14 bg-white border border-gray-200 rounded px-1.5 py-0.5 text-xs text-right font-semibold text-slate-800 focus:border-blue-400 focus:outline-none">
            </div>
            <div class="col-span-2 flex items-center justify-end gap-1">
                <span data-pour-accum="${idx}" class="font-semibold text-slate-700 text-[11px]">${Math.round(pour.accum)}ml</span>
                ${currentRecipe.pours.length > 1 ? `<button type="button" data-remove-pour="${idx}" class="text-gray-300 hover:text-red-500 text-xs leading-none" title="削除">×</button>` : ''}
            </div>
        </li>
    `).join('');
}

DOM.pourList.addEventListener('input', (e) => {
    const target = e.target;
    const idxStr = target.getAttribute('data-pour-idx');
    const field = target.getAttribute('data-pour-field');
    if (idxStr === null || !field || !currentRecipe) return;

    const idx = parseInt(idxStr, 10);
    if (!currentRecipe.pours[idx]) return;

    isScheduleManuallyEdited = true;
    if (field === 'amount') {
        currentRecipe.pours[idx].amount = parseFloat(target.value) || 0;
        recalculateFromCustomPours();
    } else {
        currentRecipe.pours[idx][field] = target.value;
        currentRecipe.isCustomSchedule = true;
        DOM.scheduleEditedBadge.classList.remove('hidden');
    }
});

DOM.pourList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-pour]');
    if (!btn || !currentRecipe || currentRecipe.pours.length <= 1) return;
    const idx = parseInt(btn.getAttribute('data-remove-pour'), 10);
    currentRecipe.pours.splice(idx, 1);
    isScheduleManuallyEdited = true;
    recalculateFromCustomPours();
    renderRecipeUI();
});

DOM.btnResetSchedule.addEventListener('click', () => {
    calculateRecipe(true);
    showToast('抽出スケジュールを自動計算値に戻しました');
});

DOM.btnAddPour.addEventListener('click', () => {
    if (!currentRecipe) return;
    const nextNum = currentRecipe.pours.length + 1;
    const lastAccum = currentRecipe.pours.length > 0 ? currentRecipe.pours[currentRecipe.pours.length - 1].accum : 0;
    currentRecipe.pours.push({ id: nextNum, type: '追加注湯', time: '', amount: 30, accum: lastAccum + 30 });
    isScheduleManuallyEdited = true;
    recalculateFromCustomPours();
    renderRecipeUI();
});

function updateDrinkUI(mode) {
    drinkType = mode;
    const active = "flex-1 px-3 py-2 text-xs sm:text-sm font-medium border bg-slate-800 text-white border-slate-800 focus:outline-none transition-colors";
    const inactive = "flex-1 px-3 py-2 text-xs sm:text-sm font-medium border bg-white text-gray-700 border-gray-300 hover:bg-gray-50 focus:outline-none transition-colors";
    DOM.btnDrinkBlack.className = (mode === 'black' ? active : inactive) + " rounded-l-lg";
    DOM.btnDrinkLatte.className = (mode === 'latte' ? active : inactive) + " rounded-r-lg";
    calculateRecipe(true);
}

DOM.btnDrinkBlack.addEventListener('click', () => updateDrinkUI('black'));
DOM.btnDrinkLatte.addEventListener('click', () => updateDrinkUI('latte'));
DOM.btnBeans.addEventListener('click', () => { inputMode = 'beans'; updateCalcUI(DOM.btnBeans, DOM.btnYield, '豆の量 (g)', 15); });
DOM.btnYield.addEventListener('click', () => { inputMode = 'yield'; updateCalcUI(DOM.btnYield, DOM.btnBeans, '総量 (ml)', 225); });

function updateCalcUI(activeBtn, inactiveBtn, labelText, defaultVal) {
    activeBtn.className = "flex-1 px-3 py-2 text-xs sm:text-sm font-medium border bg-slate-800 text-white border-slate-800 focus:outline-none transition-colors " + (activeBtn === DOM.btnBeans ? "rounded-l-lg" : "rounded-r-lg");
    inactiveBtn.className = "flex-1 px-3 py-2 text-xs sm:text-sm font-medium border bg-white text-gray-700 border-gray-300 hover:bg-gray-50 focus:outline-none transition-colors " + (inactiveBtn === DOM.btnBeans ? "rounded-l-lg" : "rounded-r-lg");
    DOM.inputLabel.textContent = labelText;
    DOM.baseAmount.value = defaultVal;
    calculateRecipe(true);
}

function updateFlavorUI(mode) {
    flavorMode = mode;
    const active = "flex-1 px-3 py-2 text-xs sm:text-sm font-medium border bg-slate-800 text-white border-slate-800 focus:outline-none transition-colors";
    const inactive = "flex-1 px-3 py-2 text-xs sm:text-sm font-medium border bg-white text-gray-700 border-gray-300 hover:bg-gray-50 focus:outline-none transition-colors";
    DOM.btnFlavorSweet.className = (mode === 'sweet' ? active : inactive) + " rounded-l-lg";
    DOM.btnFlavorNormal.className = mode === 'normal' ? active : inactive;
    DOM.btnFlavorAcidic.className = (mode === 'acidic' ? active : inactive) + " rounded-r-lg";
    calculateRecipe(true);
}

DOM.btnFlavorSweet.addEventListener('click', () => updateFlavorUI('sweet'));
DOM.btnFlavorNormal.addEventListener('click', () => updateFlavorUI('normal'));
DOM.btnFlavorAcidic.addEventListener('click', () => updateFlavorUI('acidic'));
DOM.baseAmount.addEventListener('input', () => calculateRecipe(true));
DOM.isIceToggle.addEventListener('change', () => calculateRecipe(true));

// --- 味わい評価UI ---
function updateNewRatingSumDisplay() {
    let sum = 0;
    RATING_KEYS.forEach(item => {
        const checked = document.querySelector(`input[name="new_${item.id}"]:checked`);
        if (checked) sum += parseInt(checked.value, 10);
    });
    DOM.newRatingSum.textContent = sum;
}

function generateRatingUI(prefix, defaultValues = {}, compact = false) {
    const btnSize = compact ? 'w-6 h-6 text-xs' : 'w-7 h-7 sm:w-8 sm:h-8 text-xs sm:text-sm';
    const labelClass = compact ? 'text-xs font-medium text-gray-600 w-11' : 'text-xs sm:text-sm font-medium text-gray-700 w-14';
    const gapClass = compact ? 'gap-1' : 'gap-1.5 sm:gap-2';
    return RATING_KEYS.map(item => {
        const val = defaultValues[item.id] || 3;
        const buttons = [1, 2, 3, 4, 5].map(num => `
            <label class="cursor-pointer">
                <input type="radio" name="${prefix}_${item.id}" value="${num}" class="peer sr-only" ${num === val ? 'checked' : ''}>
                <div class="${btnSize} rounded-full flex items-center justify-center border bg-white peer-checked:bg-yellow-400 peer-checked:text-white peer-checked:border-yellow-400 text-gray-500 hover:bg-gray-100 transition-colors font-semibold">${num}</div>
            </label>
        `).join('');
        return `<div class="flex items-center justify-between"><span class="${labelClass}">${item.label}</span><div class="flex ${gapClass}">${buttons}</div></div>`;
    }).join('');
}

DOM.ratingContainer.innerHTML = generateRatingUI('new', {}, false);
DOM.ratingContainer.addEventListener('change', updateNewRatingSumDisplay);
updateNewRatingSumDisplay();

// --- 新規記録保存（未登録マスタ自動登録 ＆ 前回入力復帰） ---
DOM.logForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.currentUser) {
        showToast('ログインしてから保存してください', true);
        return;
    }

    DOM.btnSubmit.disabled = true;
    DOM.btnSubmit.textContent = '保存中...';

    const ratings = {};
    RATING_KEYS.forEach(item => {
        ratings[item.id] = parseInt(document.querySelector(`input[name="new_${item.id}"]:checked`).value, 10);
    });
    const ratingSum = calcRatingSum(ratings);

    const rawOverall = DOM.logOverallScore.value.trim();
    const overallScore = rawOverall !== '' ? Number(rawOverall) : null;
    const brewTimeSec = parseBrewTimeToSec(DOM.logBrewTime.value);

    const roasterName = DOM.logRoasterName.value.trim();
    const beansName = DOM.logBeansName.value.trim();
    const brewerName = DOM.logBrewerName.value.trim();
    const grindValue = DOM.logGrind.value.trim() || (beanFormMode === 'powder' ? DEFAULT_POWDER_GRIND : String(DEFAULT_GRIND));
    const roastLevel = DOM.logRoast.value || '';

    const logDateObj = DOM.logDatetime.value ? new Date(DOM.logDatetime.value) : new Date();
    const firestoreTimestamp = Timestamp.fromDate(logDateObj);

    const gObj = getGrinderConfigByIdOrName(state.selectedGrinderId);
    const newLogData = {
        roasterName,
        beansName,
        brewerName,
        beanForm: beanFormMode,
        roastLevel,
        grinderId: beanFormMode === 'beans' ? gObj.id : '',
        grinderName: beanFormMode === 'beans' ? gObj.name : '',
        grind: grindValue,
        temp: DOM.logTemp.value.trim() || String(DEFAULT_TEMP),
        brewTimeSec,
        notes: DOM.logNotes.value,
        ratings,
        ratingSum,
        overallScore,
        recipe: currentRecipe,
        createdAt: firestoreTimestamp
    };

    try {
        await addDoc(getUserLogsRef(state.currentUser.uid), newLogData);

        let masterUpdated = false;
        if (roasterName && !state.masterData.roasters.some(r => r.name === roasterName) && !state.masterData.hiddenSuggestions.roasters.includes(roasterName)) {
            state.masterData.roasters.push({ id: generateUniqueId('roaster'), name: roasterName });
            masterUpdated = true;
        }
        if (beansName && !state.masterData.beans.some(b => b.name === beansName) && !state.masterData.hiddenSuggestions.beans.includes(beansName)) {
            state.masterData.beans.push({
                id: generateUniqueId('bean'),
                name: beansName,
                roasterName,
                roastLevel
            });
            masterUpdated = true;
        }
        if (brewerName && !state.masterData.brewers.some(br => br.name === brewerName) && !state.masterData.hiddenSuggestions.brewers.includes(brewerName)) {
            state.masterData.brewers.push({ id: generateUniqueId('brewer'), name: brewerName });
            masterUpdated = true;
        }
        if (masterUpdated) {
            await persistMasterData();
        }

        const snap = captureCurrentFormSnapshot();
        saveLastInputSnapshot(snap);

        showToast('クラウドに記録を保存しました！');

        if (state.masterData.settings.restoreLastInput) {
            DOM.logDatetime.value = '';
            applyFormSnapshot(snap);
        } else {
            resetFormToDefaults();
        }

        window.switchTab('history');
    } catch (error) {
        console.error("Error adding document: ", error);
        showToast('保存に失敗しました', true);
    } finally {
        DOM.btnSubmit.disabled = false;
        DOM.btnSubmit.textContent = 'クラウドに記録を保存する';
    }
});

// --- 履歴表示・検索・ソート・編集 ---
function updateViewControlsUI() {
    const activeBtn = "inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium bg-slate-800 text-white transition-colors";
    const inactiveBtn = "inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium text-gray-600 hover:bg-gray-100 transition-colors";
    if (viewMode === 'grid') {
        DOM.btnViewGrid.className = activeBtn;
        DOM.btnViewList.className = inactiveBtn;
        DOM.gridColsControl.classList.remove('hidden');
    } else {
        DOM.btnViewList.className = activeBtn;
        DOM.btnViewGrid.className = inactiveBtn;
        DOM.gridColsControl.classList.add('hidden');
    }
}

DOM.btnViewGrid.addEventListener('click', () => { viewMode = 'grid'; updateViewControlsUI(); renderLogs(); });
DOM.btnViewList.addEventListener('click', () => { viewMode = 'list'; updateViewControlsUI(); renderLogs(); });
DOM.selectGridCols.addEventListener('change', () => { gridCols = parseInt(DOM.selectGridCols.value, 10) || 3; renderLogs(); });
DOM.selectPageSize.addEventListener('change', () => { pageSize = parseInt(DOM.selectPageSize.value, 10) || 10; currentPage = 1; renderLogs(); });

DOM.btnSortOrder.addEventListener('click', () => {
    sortOrder = sortOrder === 'desc' ? 'asc' : 'desc';
    const labelText = sortOrder === 'desc' ? '降順 (新/高)' : '昇順 (古/低)';
    const iconSvg = sortOrder === 'desc'
        ? '<svg class="w-4 h-4 text-gray-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>'
        : '<svg class="w-4 h-4 text-gray-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 15l7-7 7 7"></path></svg>';
    DOM.btnSortOrder.innerHTML = `<span class="truncate">${labelText}</span>${iconSvg}`;
    applyFiltersAndSort(true);
});

function applyFiltersAndSort(resetPage = true) {
    if (!state.currentUser) return;
    const searchText = DOM.searchText.value.toLowerCase();
    const filterRoasterVal = DOM.filterRoaster.value;
    const filterDrinkVal = DOM.filterDrink.value;
    const filterTempVal = DOM.filterTemp.value;
    const filterRoastVal = DOM.filterRoast.value;
    const sortCriteriaVal = DOM.sortCriteria.value;

    filteredLogs = state.cloudLogs.filter(log => {
        const targetSearch = `${log.roasterName || ''} ${log.beansName || ''} ${log.brewerName || ''}`.toLowerCase();
        const matchText = targetSearch.includes(searchText);
        const matchRoaster = filterRoasterVal === 'all' || (log.roasterName || '') === filterRoasterVal;
        const logDrink = (log.recipe && log.recipe.drinkType) ? log.recipe.drinkType : 'black';
        const matchDrink = filterDrinkVal === 'all' || logDrink === filterDrinkVal;
        const isIce = log.recipe ? !!log.recipe.isIce : false;
        const matchTemp = filterTempVal === 'all' || (filterTempVal === 'hot' ? !isIce : isIce);
        const matchRoast = filterRoastVal === 'all' || (log.roastLevel || '') === filterRoastVal;
        return matchText && matchRoaster && matchDrink && matchTemp && matchRoast;
    });

    filteredLogs.sort((a, b) => {
        let valA, valB;
        if (sortCriteriaVal === 'date') {
            valA = a.createdAt ? a.createdAt.toMillis() : 0;
            valB = b.createdAt ? b.createdAt.toMillis() : 0;
        } else if (sortCriteriaVal === 'overallScore') {
            valA = (a.overallScore !== undefined && a.overallScore !== null && a.overallScore !== '') ? Number(a.overallScore) : -1;
            valB = (b.overallScore !== undefined && b.overallScore !== null && b.overallScore !== '') ? Number(b.overallScore) : -1;
        } else if (sortCriteriaVal === 'ratingSum') {
            valA = calcRatingSum(a.ratings);
            valB = calcRatingSum(b.ratings);
        } else if (sortCriteriaVal === 'brewTime') {
            valA = (a.brewTimeSec !== undefined && a.brewTimeSec !== null) ? Number(a.brewTimeSec) : -1;
            valB = (b.brewTimeSec !== undefined && b.brewTimeSec !== null) ? Number(b.brewTimeSec) : -1;
        } else {
            valA = (a.ratings && a.ratings[sortCriteriaVal]) || 0;
            valB = (b.ratings && b.ratings[sortCriteriaVal]) || 0;
        }
        return (valB - valA) * (sortOrder === 'desc' ? 1 : -1);
    });

    if (resetPage) currentPage = 1;
    DOM.logCountBadge.textContent = `${filteredLogs.length}件`;
    renderLogs();
}

DOM.searchText.addEventListener('input', debounce(() => applyFiltersAndSort(true), 160));
DOM.filterRoaster.addEventListener('change', () => applyFiltersAndSort(true));
DOM.filterDrink.addEventListener('change', () => applyFiltersAndSort(true));
DOM.filterTemp.addEventListener('change', () => applyFiltersAndSort(true));
DOM.filterRoast.addEventListener('change', () => applyFiltersAndSort(true));
DOM.sortCriteria.addEventListener('change', () => applyFiltersAndSort(true));

function formatDateForInput(timestamp) {
    if (!timestamp) return '';
    const d = timestamp.toDate();
    const pad = (n) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function buildGrindDatalistHtml(formMode, grinderIdOrName = 'C3') {
    if (formMode === 'powder') {
        return POWDER_GRIND_OPTIONS.map(opt => `<option value="${opt}"></option>`).join('');
    }
    const cfg = getGrinderConfigByIdOrName(grinderIdOrName);
    const min = Number(cfg.minClick) || 1;
    const max = Number(cfg.maxClick) || 40;
    const step = Number(cfg.step) || 1;
    let html = '';
    for (let v = min; v <= max + 0.0001; v += step) {
        const valStr = Number.isInteger(v) ? String(v) : v.toFixed(1);
        html += `<option value="${valStr}"></option>`;
    }
    return html;
}

window.toggleEditBeanForm = function(id, formMode) {
    const grindInput = document.getElementById(`edit-grind-${id}`);
    const grindList = document.getElementById(`edit-grind-list-${id}`);
    const grinderSelect = document.getElementById(`edit-grinder-${id}`);
    if (!grindInput || !grindList) return;
    const gIdOrName = grinderSelect ? grinderSelect.value : 'C3';
    grindList.innerHTML = buildGrindDatalistHtml(formMode, gIdOrName);
    if (formMode === 'powder') {
        grindInput.inputMode = 'text';
        if (!POWDER_GRIND_OPTIONS.includes(grindInput.value)) grindInput.value = DEFAULT_POWDER_GRIND;
    } else {
        grindInput.inputMode = 'decimal';
        if (POWDER_GRIND_OPTIONS.includes(grindInput.value)) grindInput.value = String(DEFAULT_GRIND);
    }
};

window.formatEditBrewTimeField = function(id) {
    const inputEl = document.getElementById(`edit-brewtime-${id}`);
    if (!inputEl) return;
    const sec = parseBrewTimeToSec(inputEl.value);
    if (sec !== null) inputEl.value = formatBrewTime(sec);
};

window.goToPage = function(page) {
    const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize));
    currentPage = Math.min(Math.max(1, page), totalPages);
    renderLogs();
    DOM.logsContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};

function renderPagination(totalItems, totalPages, startIdx, endIdx) {
    if (totalItems === 0) {
        DOM.paginationInfo.textContent = '0件中 0〜0件を表示';
        DOM.paginationButtons.innerHTML = '';
        return;
    }
    DOM.paginationInfo.textContent = `全 ${totalItems} 件中 ${startIdx + 1}〜${endIdx} 件を表示（${currentPage} / ${totalPages} ページ）`;
    if (totalPages <= 1) {
        DOM.paginationButtons.innerHTML = '';
        return;
    }

    const btns = [`<button type="button" onclick="window.goToPage(${currentPage - 1})" ${currentPage === 1 ? 'disabled' : ''} class="px-2.5 py-1.5 rounded border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:pointer-events-none font-medium">前へ</button>`];
    const pages = [];
    for (let p = 1; p <= totalPages; p++) {
        if (p === 1 || p === totalPages || (p >= currentPage - 1 && p <= currentPage + 1)) pages.push(p);
        else if (pages[pages.length - 1] !== '...') pages.push('...');
    }
    pages.forEach(p => {
        if (p === '...') {
            btns.push(`<span class="px-1.5 text-gray-400">…</span>`);
        } else {
            const cls = p === currentPage
                ? 'px-2.5 py-1.5 rounded bg-slate-800 text-white font-bold'
                : 'px-2.5 py-1.5 rounded border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 font-medium';
            btns.push(`<button type="button" onclick="window.goToPage(${p})" class="${cls}">${p}</button>`);
        }
    });
    btns.push(`<button type="button" onclick="window.goToPage(${currentPage + 1})" ${currentPage === totalPages ? 'disabled' : ''} class="px-2.5 py-1.5 rounded border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:pointer-events-none font-medium">次へ</button>`);
    DOM.paginationButtons.innerHTML = btns.join('');
}

function renderEditFormHtml(log) {
    const isPowder = log.beanForm === 'powder' || POWDER_GRIND_OPTIONS.includes(String(log.grind));
    const currentForm = isPowder ? 'powder' : 'beans';
    const currentGrinderObj = getGrinderConfigByIdOrName(log.grinderId || log.grinderName || 'C3');
    const hasOverall = log.overallScore !== undefined && log.overallScore !== null && log.overallScore !== '';
    const formattedTime = formatBrewTime(log.brewTimeSec) || '';

    const roastOpts = `<option value="">未選択</option>` + ROAST_LEVEL_OPTIONS.map(opt =>
        `<option value="${opt}" ${opt === (log.roastLevel || '') ? 'selected' : ''}>${opt}</option>`
    ).join('');

    const grinderOpts = state.masterData.grinders.map(g =>
        `<option value="${escapeHtml(g.id)}" ${g.id === currentGrinderObj.id ? 'selected' : ''}>${escapeHtml(g.name)}</option>`
    ).join('');

    let tempOpts = '';
    for (let v = 75; v <= 96; v++) tempOpts += `<option value="${v}"></option>`;
    const timeOpts = BREW_TIME_PRESETS.map(t => `<option value="${t}"></option>`).join('');

    return `
        <div id="edit-mode-${log.id}" class="hidden">
            <p class="text-sm font-bold text-gray-700 mb-3 border-b pb-2">記録を編集</p>
            <div class="space-y-3">
                <div class="grid grid-cols-2 gap-2">
                    <div>
                        <label class="block text-[10px] text-gray-500 mb-1">抽出日時</label>
                        <input type="datetime-local" id="edit-datetime-${log.id}" value="${formatDateForInput(log.createdAt)}" class="w-full text-xs rounded border-gray-300 px-2 py-1.5 border">
                    </div>
                    <div>
                        <label class="block text-[10px] text-gray-500 mb-1">抽出者</label>
                        <input type="text" id="edit-brewer-${log.id}" list="brewers-list" value="${escapeHtml(log.brewerName || '')}" class="w-full text-xs rounded border-gray-300 px-2 py-1.5 border">
                    </div>
                </div>
                <div class="grid grid-cols-2 gap-2">
                    <div>
                        <label class="block text-[10px] text-gray-500 mb-1">販売店</label>
                        <input type="text" id="edit-roaster-${log.id}" list="roasters-list" value="${escapeHtml(log.roasterName || '')}" class="w-full text-xs rounded border-gray-300 px-2 py-1.5 border">
                    </div>
                    <div>
                        <label class="block text-[10px] text-gray-500 mb-1">豆の名前</label>
                        <input type="text" id="edit-beans-${log.id}" list="beans-list" value="${escapeHtml(log.beansName)}" class="w-full text-xs rounded border-gray-300 px-2 py-1.5 border">
                    </div>
                </div>
                <div class="grid grid-cols-3 gap-1.5">
                    <div>
                        <label class="block text-[10px] text-gray-500 mb-1">状態</label>
                        <select id="edit-beanform-${log.id}" onchange="window.toggleEditBeanForm('${log.id}', this.value)" class="w-full text-xs rounded border-gray-300 px-2 py-1.5 border bg-white">
                            <option value="beans" ${currentForm === 'beans' ? 'selected' : ''}>豆</option>
                            <option value="powder" ${currentForm === 'powder' ? 'selected' : ''}>粉</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-[10px] text-gray-500 mb-1">グラインダ</label>
                        <select id="edit-grinder-${log.id}" onchange="window.toggleEditBeanForm('${log.id}', document.getElementById('edit-beanform-${log.id}').value)" class="w-full text-xs rounded border-gray-300 px-2 py-1.5 border bg-white">
                            ${grinderOpts}
                        </select>
                    </div>
                    <div>
                        <label class="block text-[10px] text-gray-500 mb-1">焙煎度合い</label>
                        <select id="edit-roast-${log.id}" class="w-full text-xs rounded border-gray-300 px-2 py-1.5 border bg-white">${roastOpts}</select>
                    </div>
                </div>
                <div class="grid grid-cols-3 gap-1.5">
                    <div>
                        <label class="block text-[10px] text-gray-500 mb-1">挽目</label>
                        <input type="text" id="edit-grind-${log.id}" list="edit-grind-list-${log.id}" value="${escapeHtml(log.grind)}" inputmode="${currentForm === 'powder' ? 'text' : 'decimal'}" class="w-full text-xs rounded border-gray-300 px-2 py-1.5 border">
                        <datalist id="edit-grind-list-${log.id}">${buildGrindDatalistHtml(currentForm, currentGrinderObj.id)}</datalist>
                    </div>
                    <div>
                        <label class="block text-[10px] text-gray-500 mb-1">湯温 (℃)</label>
                        <input type="text" id="edit-temp-${log.id}" list="edit-temp-list-${log.id}" value="${escapeHtml(log.temp)}" inputmode="decimal" class="w-full text-xs rounded border-gray-300 px-2 py-1.5 border">
                        <datalist id="edit-temp-list-${log.id}">${tempOpts}</datalist>
                    </div>
                    <div>
                        <label class="block text-[10px] text-gray-500 mb-1">抽出時間</label>
                        <input type="text" id="edit-brewtime-${log.id}" list="edit-time-list-${log.id}" value="${escapeHtml(formattedTime)}" onblur="window.formatEditBrewTimeField('${log.id}')" placeholder="2:30" inputmode="numeric" class="w-full text-xs rounded border-gray-300 px-2 py-1.5 border">
                        <datalist id="edit-time-list-${log.id}">${timeOpts}</datalist>
                    </div>
                </div>
                <div>
                    <label class="block text-[10px] text-gray-500 mb-1">総合点 (100点満点)</label>
                    <input type="number" id="edit-overall-${log.id}" value="${hasOverall ? log.overallScore : ''}" min="0" max="100" step="1" placeholder="未入力" class="w-full text-xs rounded border-gray-300 px-2 py-1.5 border">
                </div>
                <div>
                    <label class="block text-[10px] text-gray-500 mb-1">評価</label>
                    <div class="bg-gray-50 p-2 rounded-lg space-y-1">${generateRatingUI(`edit_${log.id}`, log.ratings, true)}</div>
                </div>
                <div>
                    <label class="block text-[10px] text-gray-500 mb-1">メモ</label>
                    <textarea id="edit-notes-${log.id}" rows="2" class="w-full text-xs rounded border-gray-300 px-2 py-1.5 border">${escapeHtml(log.notes || '')}</textarea>
                </div>
                <div class="flex justify-between items-center mt-4 pt-3 border-t border-gray-100">
                    <button onclick="window.deleteLog('${log.id}')" class="text-xs px-2.5 py-1.5 text-red-600 hover:bg-red-50 rounded transition-colors">削除</button>
                    <div class="flex gap-2">
                        <button onclick="window.toggleEditMode('${log.id}', false)" class="text-xs px-3 py-1.5 text-slate-600 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors">キャンセル</button>
                        <button onclick="window.saveEdit('${log.id}')" class="text-xs px-3 py-1.5 bg-slate-800 text-white rounded hover:bg-slate-700 transition-colors">更新して保存</button>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function renderScheduleSummaryHtml(recipe) {
    if (!recipe || !Array.isArray(recipe.pours) || recipe.pours.length === 0) return '';
    const itemsHtml = recipe.pours.map(p =>
        `<span class="inline-block bg-white border border-gray-200 rounded px-1.5 py-0.5 text-[10px] text-gray-600">${p.id}.${escapeHtml(p.type)} <strong>${Math.round(p.amount)}ml</strong>${p.time ? `(${escapeHtml(p.time)})` : ''}</span>`
    ).join(' ');
    return `
        <details class="mt-2 text-[11px] text-gray-600">
            <summary class="cursor-pointer text-gray-500 hover:text-gray-700 font-medium select-none">抽出スケジュール詳細 (${recipe.pours.length}投 / 計${recipe.hotWaterAmount || 0}ml)</summary>
            <div class="mt-1.5 flex flex-wrap gap-1 bg-slate-50 p-2 rounded border border-gray-100">${itemsHtml}</div>
        </details>
    `;
}

function renderLogs() {
    if (!state.currentUser) return;
    const totalItems = filteredLogs.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    if (currentPage > totalPages) currentPage = totalPages;

    if (totalItems === 0) {
        DOM.logsContainer.className = 'block';
        DOM.logsContainer.innerHTML = `<div class="text-center text-gray-500 py-10 border-2 border-dashed border-gray-200 rounded-xl">条件に一致する記録がありません。</div>`;
        renderPagination(0, 1, 0, 0);
        return;
    }

    const startIdx = (currentPage - 1) * pageSize;
    const endIdx = Math.min(startIdx + pageSize, totalItems);
    const pageLogs = filteredLogs.slice(startIdx, endIdx);

    if (viewMode === 'list') {
        DOM.logsContainer.className = 'flex flex-col gap-2.5';
        DOM.logsContainer.innerHTML = pageLogs.map(log => {
            const logDate = log.createdAt ? log.createdAt.toDate() : new Date();
            const dateStr = logDate.toLocaleDateString('ja-JP', { year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
            const recipe = log.recipe || { drinkType: 'black', beans: 0, isIce: false, flavor: 'normal', milkAmount: 0 };

            const tempBadge = recipe.isIce
                ? '<span class="bg-blue-100 text-blue-700 text-[10px] px-1.5 py-0.5 rounded font-semibold">Ice</span>'
                : '<span class="bg-orange-100 text-orange-700 text-[10px] px-1.5 py-0.5 rounded font-semibold">Hot</span>';
            const drinkBadge = recipe.drinkType === 'latte'
                ? '<span class="bg-stone-200 text-stone-700 text-[10px] px-1.5 py-0.5 rounded font-semibold">Latte</span>'
                : '<span class="bg-slate-200 text-slate-700 text-[10px] px-1.5 py-0.5 rounded font-semibold">Black</span>';
            const roastBadge = log.roastLevel ? `<span class="bg-amber-100/80 text-amber-800 text-[10px] px-1.5 py-0.5 rounded font-medium">${escapeHtml(log.roastLevel)}</span>` : '';
            const roasterTag = log.roasterName ? `<span class="text-xs font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">${escapeHtml(log.roasterName)}</span>` : '';

            const flavorLabels = { sweet: '甘味', normal: '通常', acidic: '酸味' };
            const flavorName = flavorLabels[recipe.flavor] || '通常';
            const brewTimeStr = formatBrewTime(log.brewTimeSec);
            const ratingSum = calcRatingSum(log.ratings);
            const hasOverall = log.overallScore !== undefined && log.overallScore !== null && log.overallScore !== '';

            return `
                <div class="log-card-item bg-white border border-gray-200/80 rounded-xl p-3 sm:px-4 shadow-sm">
                    <div id="display-mode-${log.id}" class="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                        <div class="min-w-0 flex-1">
                            <div class="flex flex-wrap items-center gap-1.5 mb-1">
                                ${roasterTag}
                                <h3 class="font-bold text-gray-800 text-sm truncate max-w-full">${escapeHtml(log.beansName)}</h3>
                                ${drinkBadge}${tempBadge}${roastBadge}
                                ${log.brewerName ? `<span class="text-[11px] text-gray-500">by ${escapeHtml(log.brewerName)}</span>` : ''}
                                <span class="text-[11px] text-gray-400 ml-auto lg:ml-1">${dateStr}</span>
                            </div>
                            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
                                <span>豆: <strong class="text-gray-800">${recipe.beans}g</strong></span>
                                <span>湯温: <strong class="text-gray-800">${escapeHtml(log.temp)}℃</strong></span>
                                <span>挽目: <strong class="text-gray-800">${escapeHtml(formatGrindDisplay(log))}</strong></span>
                                <span>傾向: <strong class="text-gray-800">${flavorName}</strong></span>
                                ${brewTimeStr ? `<span>時間: <strong class="text-gray-800">${brewTimeStr}</strong></span>` : ''}
                            </div>
                            ${log.notes ? `<p class="text-[11px] text-gray-500 mt-1 truncate">📝 ${escapeHtml(log.notes)}</p>` : ''}
                        </div>

                        <div class="flex items-center justify-between lg:justify-end gap-3 pt-2 lg:pt-0 border-t lg:border-t-0 border-gray-100 shrink-0">
                            <div class="flex items-center gap-2">
                                <div class="bg-slate-800 text-white rounded-lg px-2.5 py-1 text-center min-w-[68px]">
                                    <span class="block text-[9px] text-slate-300 leading-none mb-0.5">総合点</span>
                                    <span class="text-xs font-bold">${hasOverall ? `${log.overallScore}点` : '-'}</span>
                                </div>
                                <div class="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-2.5 py-1 text-center min-w-[68px]">
                                    <span class="block text-[9px] text-amber-700 leading-none mb-0.5">5項目</span>
                                    <span class="text-xs font-bold">${ratingSum}/25</span>
                                </div>
                            </div>
                            <button onclick="window.toggleEditMode('${log.id}', true)" class="text-xs px-2.5 py-1.5 text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap">
                                編集
                            </button>
                        </div>
                    </div>
                    ${renderEditFormHtml(log)}
                </div>
            `;
        }).join('');
    } else {
        DOM.logsContainer.className = GRID_COL_CLASSES[gridCols] || GRID_COL_CLASSES[3];
        const isDense = gridCols >= 4;
        const cardPadClass = isDense ? 'p-3' : 'p-4';
        const radarWidthClass = gridCols === 5 ? 'max-w-[145px]' : (gridCols === 4 ? 'max-w-[170px]' : 'max-w-[220px]');
        const titleSizeClass = isDense ? 'text-xs' : 'text-sm';

        DOM.logsContainer.innerHTML = pageLogs.map(log => {
            const logDate = log.createdAt ? log.createdAt.toDate() : new Date();
            const dateStr = logDate.toLocaleDateString('ja-JP', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
            const recipe = log.recipe || { drinkType: 'black', beans: 0, isIce: false, flavor: 'normal', milkAmount: 0 };

            const tempBadge = recipe.isIce
                ? '<span class="bg-blue-100 text-blue-700 text-[10px] px-1.5 py-0.5 rounded font-semibold">Ice</span>'
                : '<span class="bg-orange-100 text-orange-700 text-[10px] px-1.5 py-0.5 rounded font-semibold">Hot</span>';
            const isLatte = recipe.drinkType === 'latte';
            const drinkBadge = isLatte
                ? '<span class="bg-stone-200 text-stone-700 text-[10px] px-1.5 py-0.5 rounded font-semibold">Latte</span>'
                : '<span class="bg-slate-200 text-slate-700 text-[10px] px-1.5 py-0.5 rounded font-semibold">Black</span>';
            const roastBadge = log.roastLevel ? `<span class="bg-amber-100/80 text-amber-800 text-[10px] px-1.5 py-0.5 rounded font-medium">${escapeHtml(log.roastLevel)}</span>` : '';
            const roasterLine = log.roasterName ? `<span class="block text-[11px] font-semibold text-blue-700 truncate">${escapeHtml(log.roasterName)}</span>` : '';

            const flavorLabels = { sweet: '甘味', normal: '通常', acidic: '酸味' };
            const flavorName = recipe.flavor ? (flavorLabels[recipe.flavor] || '通常') : '通常';
            const brewTimeStr = formatBrewTime(log.brewTimeSec);

            const ratingSum = calcRatingSum(log.ratings);
            const hasOverall = log.overallScore !== undefined && log.overallScore !== null && log.overallScore !== '';
            const overallDisplay = hasOverall
                ? `${log.overallScore}<span class="${isDense ? 'text-[10px]' : 'text-xs'} font-normal text-slate-300"> / 100点</span>`
                : `<span class="text-xs font-normal text-slate-400">未入力</span>`;

            const radarSvg = renderPentagonRadarSVG(log.ratings, radarWidthClass);
            const notesHtml = log.notes ? `<div class="mt-2 p-2 bg-yellow-50 text-gray-700 text-[11px] rounded border border-yellow-100 leading-tight"><svg class="w-3 h-3 inline-block text-yellow-500 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>${escapeHtml(log.notes).replace(/\n/g, '<br>')}</div>` : '';
            const detailMilk = isLatte ? `<div><span class="block text-[10px] text-gray-400">ミルク</span>${recipe.milkAmount}ml</div>` : '';
            const detailTime = brewTimeStr ? `<div><span class="block text-[10px] text-gray-400">抽出時間</span>${brewTimeStr}</div>` : '';
            const detailBrewer = log.brewerName ? `<div><span class="block text-[10px] text-gray-400">抽出者</span>${escapeHtml(log.brewerName)}</div>` : '';

            return `
                <div class="log-card-item bg-white border border-gray-200/80 rounded-xl ${cardPadClass} shadow-sm h-fit relative">
                    <div id="display-mode-${log.id}">
                        <div class="flex flex-col gap-0.5 mb-2.5 pb-2 border-b border-gray-100">
                            ${roasterLine}
                            <h3 class="font-bold text-gray-800 ${titleSizeClass} leading-tight line-clamp-2">${escapeHtml(log.beansName)}</h3>
                            <div class="flex flex-wrap items-center justify-between gap-1 mt-1">
                                <div class="flex flex-wrap gap-1">${drinkBadge}${tempBadge}${roastBadge}</div>
                                <span class="text-[10px] text-gray-400">${dateStr}</span>
                            </div>
                        </div>

                        <div class="grid grid-cols-2 gap-1.5 mb-2.5">
                            <div class="bg-slate-800 text-white rounded-lg px-2 py-1.5 text-center">
                                <span class="block text-[9px] text-slate-300">総合点</span>
                                <span class="${isDense ? 'text-xs' : 'text-sm'} font-bold">${overallDisplay}</span>
                            </div>
                            <div class="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-2 py-1.5 text-center">
                                <span class="block text-[9px] text-amber-700">5項目合計</span>
                                <span class="${isDense ? 'text-xs' : 'text-sm'} font-bold">${ratingSum}<span class="text-[10px] font-normal text-amber-700"> / 25点</span></span>
                            </div>
                        </div>

                        <div class="grid grid-cols-2 gap-y-1.5 gap-x-2 text-[11px] text-gray-600 mb-2.5 bg-gray-50 p-2 rounded">
                            <div><span class="block text-[9px] text-gray-400">豆量</span>${recipe.beans}g</div>
                            <div><span class="block text-[9px] text-gray-400">傾向</span>${flavorName}</div>
                            <div><span class="block text-[9px] text-gray-400">湯温</span>${escapeHtml(log.temp)}℃</div>
                            <div><span class="block text-[9px] text-gray-400">挽目</span>${escapeHtml(formatGrindDisplay(log))}</div>
                            ${detailMilk}
                            ${detailTime}
                            ${detailBrewer}
                        </div>

                        <div class="bg-slate-50 rounded-xl py-1 px-1.5 border border-slate-100 mb-2">${radarSvg}</div>
                        ${renderScheduleSummaryHtml(recipe)}
                        ${notesHtml}
                        <div class="flex justify-end mt-2.5 border-t pt-2">
                            <button onclick="window.toggleEditMode('${log.id}', true)" class="text-[11px] px-2.5 py-1 text-slate-600 border border-slate-300 rounded hover:bg-slate-50 transition-colors">記録を編集する</button>
                        </div>
                    </div>
                    ${renderEditFormHtml(log)}
                </div>
            `;
        }).join('');
    }

    renderPagination(totalItems, totalPages, startIdx, endIdx);
}

window.toggleEditMode = function(id, isEdit) {
    if (!state.currentUser) return;
    const disp = document.getElementById(`display-mode-${id}`);
    const edit = document.getElementById(`edit-mode-${id}`);
    if (!disp || !edit) return;
    disp.classList.toggle('hidden', isEdit);
    edit.classList.toggle('hidden', !isEdit);
};

window.saveEdit = async function(id) {
    if (!state.currentUser) return;
    const targetLog = state.cloudLogs.find(log => log.id === id);
    if (!targetLog) return;

    const updatedRatings = {};
    RATING_KEYS.forEach(item => {
        const checked = document.querySelector(`input[name="edit_${id}_${item.id}"]:checked`);
        if (checked) updatedRatings[item.id] = parseInt(checked.value, 10);
    });

    const newDatetimeVal = document.getElementById(`edit-datetime-${id}`).value;
    const newTimestamp = newDatetimeVal ? Timestamp.fromDate(new Date(newDatetimeVal)) : targetLog.createdAt;
    const rawOverall = document.getElementById(`edit-overall-${id}`).value.trim();

    const editBeanForm = document.getElementById(`edit-beanform-${id}`).value;
    const editGrinderId = document.getElementById(`edit-grinder-${id}`).value;
    const editGrinderObj = getGrinderConfigByIdOrName(editGrinderId);
    const editGrindVal = document.getElementById(`edit-grind-${id}`).value.trim() || (editBeanForm === 'powder' ? DEFAULT_POWDER_GRIND : String(DEFAULT_GRIND));
    const editRoastVal = document.getElementById(`edit-roast-${id}`).value || '';
    const brewTimeSec = parseBrewTimeToSec(document.getElementById(`edit-brewtime-${id}`).value);

    const updatedData = {
        roasterName: document.getElementById(`edit-roaster-${id}`).value.trim(),
        beansName: document.getElementById(`edit-beans-${id}`).value.trim(),
        brewerName: document.getElementById(`edit-brewer-${id}`).value.trim(),
        beanForm: editBeanForm,
        grinderId: editBeanForm === 'beans' ? editGrinderObj.id : '',
        grinderName: editBeanForm === 'beans' ? editGrinderObj.name : '',
        roastLevel: editRoastVal,
        grind: editGrindVal,
        temp: document.getElementById(`edit-temp-${id}`).value.trim() || String(DEFAULT_TEMP),
        brewTimeSec,
        notes: document.getElementById(`edit-notes-${id}`).value,
        ratings: updatedRatings,
        ratingSum: calcRatingSum(updatedRatings),
        overallScore: rawOverall !== '' ? Number(rawOverall) : null,
        createdAt: newTimestamp
    };

    try {
        await updateDoc(doc(db, 'users', state.currentUser.uid, 'coffeeLogs', id), updatedData);
        showToast('記録を更新しました');
    } catch (error) {
        console.error("Error updating document: ", error);
        showToast('更新に失敗しました', true);
    }
};

window.deleteLog = async function(id) {
    if (!state.currentUser) return;
    if (!confirm('この抽出記録を削除しますか？')) return;
    try {
        await deleteDoc(doc(db, 'users', state.currentUser.uid, 'coffeeLogs', id));
        showToast('記録を削除しました');
    } catch (error) {
        console.error("Error deleting document: ", error);
        showToast('削除に失敗しました', true);
    }
};

// --- 統計フィルタ・外部モジュール初期化 ---
DOM.statsFilterPeriod.addEventListener('change', () => renderStatsDashboard(state));
DOM.statsFilterDrink.addEventListener('change', () => renderStatsDashboard(state));
DOM.statsFilterTemp.addEventListener('change', () => renderStatsDashboard(state));

initMastersHandlers(state, {
    persistMasterData,
    updateDatalistsAndFilters,
    onDefaultGrinderChanged: (newGrinderId) => {
        const gObj = getGrinderConfigByIdOrName(newGrinderId);
        state.selectedGrinderId = gObj.id;
        state.selectedGrinderName = gObj.name;
        updateGrinderLabelUI();
    },
    onDefaultBrewerChanged: (newBrewerName) => {
        if (!DOM.logBrewerName.value.trim()) {
            DOM.logBrewerName.value = newBrewerName || '';
        }
    },
    applyFormSnapshot,
    switchTab: window.switchTab
});

initCsvHandlers(state, db, getUserLogsRef);

// 初期計算実行
calculateRecipe(true);
