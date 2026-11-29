import {
    doc,
    writeBatch,
    getDocs,
    Timestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export const DEFAULT_GRINDER = { id: 'grinder_default_c3', name: 'C3', minClick: 8, maxClick: 30, step: 1 };
export const DEFAULT_GRIND = 18;
export const DEFAULT_POWDER_GRIND = '中挽き';
export const DEFAULT_TEMP = 83;

export const POWDER_GRIND_OPTIONS = ['粗挽き', '中粗挽き', '中挽き', '中細挽き', '細挽き', '極細挽き'];
export const ROAST_LEVEL_OPTIONS = ['極浅煎り', '浅煎り', '中煎り', '中深煎り', '深煎り', '極深煎り'];
export const BREW_TIME_PRESETS = ['1:30', '1:45', '2:00', '2:15', '2:30', '2:45', '3:00', '3:15', '3:30', '3:45', '4:00', '4:30'];
export const DEFAULT_POUR_TIMES = ['0:00', '0:45', '1:30', '2:10', '2:45'];

export const RATING_KEYS = [
    { id: 'acidity', label: '酸味' },
    { id: 'sweetness', label: '甘み' },
    { id: 'bitterness', label: '苦み' },
    { id: 'body', label: 'ボディ' },
    { id: 'aftertaste', label: '後味' }
];

export function generateUniqueId(prefix = 'id') {
    const rand = Math.random().toString(36).slice(2, 8);
    return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function normalizeMasterData(raw = {}, fallbackBrewerName = '') {
    const rawGrinders = (Array.isArray(raw.grinders) && raw.grinders.length > 0) ? raw.grinders : [DEFAULT_GRINDER];
    const grinders = rawGrinders.map((g, idx) => ({
        id: g.id || (idx === 0 && g.name === 'C3' ? DEFAULT_GRINDER.id : generateUniqueId('grinder')),
        name: String(g.name || 'C3'),
        minClick: Number(g.minClick) || 8,
        maxClick: Number(g.maxClick) || 30,
        step: Number(g.step) || 1
    }));

    const rawRoasters = Array.isArray(raw.roasters) ? raw.roasters : [];
    const roasters = rawRoasters.map((r, idx) => {
        if (typeof r === 'string') {
            return { id: `roaster_legacy_${idx}_${r}`, name: r };
        }
        return {
            id: r.id || generateUniqueId('roaster'),
            name: String(r.name || '')
        };
    }).filter(r => r.name);

    const rawBeans = Array.isArray(raw.beans) ? raw.beans : [];
    const beans = rawBeans.map((b, idx) => {
        if (typeof b === 'string') {
            return { id: `bean_legacy_${idx}_${b}`, name: b, roasterName: '', roastLevel: '' };
        }
        return {
            id: b.id || generateUniqueId('bean'),
            name: String(b.name || ''),
            roasterName: String(b.roasterName || ''),
            roastLevel: String(b.roastLevel || '')
        };
    }).filter(b => b.name);

    const rawBrewers = Array.isArray(raw.brewers) ? raw.brewers : (fallbackBrewerName ? [fallbackBrewerName] : []);
    const brewers = rawBrewers.map((br, idx) => {
        if (typeof br === 'string') {
            return { id: `brewer_legacy_${idx}_${br}`, name: br };
        }
        return {
            id: br.id || generateUniqueId('brewer'),
            name: String(br.name || '')
        };
    }).filter(br => br.name);

    const templates = Array.isArray(raw.templates) ? raw.templates.map(t => ({
        id: t.id || generateUniqueId('tpl'),
        name: String(t.name || 'テンプレート'),
        data: t.data || {}
    })) : [];

    const hs = raw.hiddenSuggestions || {};
    const hiddenSuggestions = {
        roasters: Array.isArray(hs.roasters) ? hs.roasters : [],
        beans: Array.isArray(hs.beans) ? hs.beans : [],
        brewers: Array.isArray(hs.brewers) ? hs.brewers : []
    };

    const rawSettings = raw.settings || {};
    let defaultGrinderId = rawSettings.defaultGrinderId || '';
    if (!defaultGrinderId && rawSettings.defaultGrinder) {
        const foundG = grinders.find(g => g.name === rawSettings.defaultGrinder);
        if (foundG) defaultGrinderId = foundG.id;
    }
    if (!defaultGrinderId || !grinders.some(g => g.id === defaultGrinderId)) {
        defaultGrinderId = grinders[0].id;
    }
    const defaultGrinderObj = grinders.find(g => g.id === defaultGrinderId) || grinders[0];

    let defaultBrewerId = rawSettings.defaultBrewerId || '';
    if (!defaultBrewerId && rawSettings.defaultBrewer) {
        const foundB = brewers.find(b => b.name === rawSettings.defaultBrewer);
        if (foundB) defaultBrewerId = foundB.id;
    }
    if (defaultBrewerId && !brewers.some(b => b.id === defaultBrewerId)) {
        defaultBrewerId = '';
    }
    const defaultBrewerObj = brewers.find(b => b.id === defaultBrewerId);

    return {
        roasters,
        beans,
        grinders,
        brewers,
        templates,
        hiddenSuggestions,
        settings: {
            restoreLastInput: !!rawSettings.restoreLastInput,
            defaultGrinderId: defaultGrinderObj.id,
            defaultGrinder: defaultGrinderObj.name,
            defaultBrewerId: defaultBrewerObj ? defaultBrewerObj.id : '',
            defaultBrewer: defaultBrewerObj ? defaultBrewerObj.name : ''
        }
    };
}

export function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function debounce(fn, delay = 160) {
    let timer = null;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
}

export function formatBrewTime(sec) {
    if (sec === null || sec === undefined || sec === '' || isNaN(Number(sec))) return null;
    const total = Math.max(0, Math.round(Number(sec)));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
}

export function parseBrewTimeToSec(raw) {
    if (raw === null || raw === undefined) return null;
    const str = String(raw).trim();
    if (!str) return null;

    if (str.includes(':')) {
        const parts = str.split(':');
        const m = parseInt(parts[0], 10);
        const s = parseInt(parts[1], 10);
        if (isNaN(m) && isNaN(s)) return null;
        return Math.max(0, (isNaN(m) ? 0 : m) * 60 + (isNaN(s) ? 0 : s));
    }

    const digitsOnly = str.replace(/[^\d]/g, '');
    if (!digitsOnly) return null;
    if (digitsOnly.length >= 3) {
        const secPart = parseInt(digitsOnly.slice(-2), 10);
        const minPart = parseInt(digitsOnly.slice(0, -2), 10);
        return minPart * 60 + secPart;
    }
    return parseInt(digitsOnly, 10);
}

export function formatGrindDisplay(log) {
    const isPowder = log.beanForm === 'powder' || POWDER_GRIND_OPTIONS.includes(String(log.grind));
    if (isPowder) {
        return `粉(${log.grind || '中挽き'})`;
    }
    const gPrefix = log.grinderName ? `${log.grinderName} ` : '';
    return `${gPrefix}${log.grind} click`;
}

export function calcRatingSum(ratingsObj) {
    if (!ratingsObj) return 0;
    return RATING_KEYS.reduce((acc, item) => acc + (Number(ratingsObj[item.id]) || 0), 0);
}

export function showToast(message, isError = false) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    const bgColor = isError ? 'bg-red-600' : 'bg-slate-800';
    const iconColor = isError ? 'text-white' : 'text-green-400';
    toast.className = `toast-enter ${bgColor} text-white px-4 py-2 rounded-lg shadow-lg text-sm font-medium flex items-center gap-2`;
    toast.innerHTML = `<svg class="w-4 h-4 ${iconColor}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg> ${escapeHtml(message)}`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.25s ease';
        setTimeout(() => toast.remove(), 250);
    }, 2800);
}

export function renderPentagonRadarSVG(ratings = {}, maxWidthClass = 'max-w-[220px]') {
    const cx = 115;
    const cy = 96;
    const maxR = 54;
    const levels = [1, 2, 3, 4, 5];

    const getCoords = (index, value) => {
        const angle = (-Math.PI / 2) + (index * 2 * Math.PI) / 5;
        const r = (value / 5) * maxR;
        return {
            x: cx + r * Math.cos(angle),
            y: cy + r * Math.sin(angle),
            angle
        };
    };

    const gridPolygons = levels.map(lvl => {
        const pts = RATING_KEYS.map((_, i) => {
            const c = getCoords(i, lvl);
            return `${c.x.toFixed(1)},${c.y.toFixed(1)}`;
        }).join(' ');
        return `<polygon points="${pts}" fill="none" stroke="${lvl === 5 ? '#CBD5E1' : '#E2E8F0'}" stroke-width="1" />`;
    }).join('');

    const axisLines = RATING_KEYS.map((_, i) => {
        const c = getCoords(i, 5);
        return `<line x1="${cx}" y1="${cy}" x2="${c.x.toFixed(1)}" y2="${c.y.toFixed(1)}" stroke="#E2E8F0" stroke-width="1" />`;
    }).join('');

    const dataCoords = RATING_KEYS.map((item, i) => {
        const val = Number(ratings[item.id]) || 0;
        return getCoords(i, val);
    });
    const dataPointsStr = dataCoords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

    const dataDots = dataCoords.map(c =>
        `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3" fill="#D97706" />`
    ).join('');

    const labels = RATING_KEYS.map((item, i) => {
        const val = Number(ratings[item.id]) || 0;
        const c = getCoords(i, 5);
        const labelR = maxR + 16;
        const lx = cx + labelR * Math.cos(c.angle);
        const ly = cy + labelR * Math.sin(c.angle);

        let anchor = 'middle';
        if (Math.cos(c.angle) > 0.25) anchor = 'start';
        else if (Math.cos(c.angle) < -0.25) anchor = 'end';

        const dy = Math.sin(c.angle) > 0.5 ? 8 : (Math.sin(c.angle) < -0.5 ? -2 : 3);
        return `<text x="${lx.toFixed(1)}" y="${(ly + dy).toFixed(1)}" text-anchor="${anchor}" font-size="10" font-weight="600" fill="#475569">${item.label}(${Number(val.toFixed(1))})</text>`;
    }).join('');

    return `
        <svg viewBox="0 0 230 192" class="w-full ${maxWidthClass} h-auto mx-auto select-none">
            ${gridPolygons}
            ${axisLines}
            <polygon points="${dataPointsStr}" fill="rgba(245, 158, 11, 0.25)" stroke="#F59E0B" stroke-width="2" stroke-linejoin="round" />
            ${dataDots}
            ${labels}
        </svg>
    `;
}

// ==================== マスタ・設定UI描画 ====================
export function renderMasterListsUI(state) {
    const { masterData } = state;
    const settingsDefaultGrinder = document.getElementById('settings-default-grinder');
    const settingsDefaultBrewer = document.getElementById('settings-default-brewer');
    const selectTemplateLoad = document.getElementById('select-template-load');
    const masterGrindersList = document.getElementById('master-grinders-list');
    const masterRoastersList = document.getElementById('master-roasters-list');
    const masterBeansList = document.getElementById('master-beans-list');
    const masterBrewersList = document.getElementById('master-brewers-list');
    const masterTemplatesList = document.getElementById('master-templates-list');

    if (settingsDefaultGrinder) {
        const currentDefId = masterData.settings.defaultGrinderId;
        settingsDefaultGrinder.innerHTML = masterData.grinders.map(g =>
            `<option value="${escapeHtml(g.id)}" ${g.id === currentDefId ? 'selected' : ''}>${escapeHtml(g.name)} (${g.minClick}〜${g.maxClick})</option>`
        ).join('');
    }

    if (settingsDefaultBrewer) {
        const currentDefBrewerId = masterData.settings.defaultBrewerId || '';
        settingsDefaultBrewer.innerHTML = `<option value="">（未設定）</option>` +
            masterData.brewers.map(b =>
                `<option value="${escapeHtml(b.id)}" ${b.id === currentDefBrewerId ? 'selected' : ''}>${escapeHtml(b.name)}</option>`
            ).join('');
    }

    if (selectTemplateLoad) {
        const prevTplVal = selectTemplateLoad.value;
        selectTemplateLoad.innerHTML = `<option value="">-- テンプレートを選択 (${masterData.templates.length}件) --</option>` +
            masterData.templates.map(t => `<option value="${escapeHtml(t.id)}" ${t.id === prevTplVal ? 'selected' : ''}>${escapeHtml(t.name)}</option>`).join('');
    }

    // グラインダマスタ一覧（ID管理）
    if (masterGrindersList) {
        masterGrindersList.innerHTML = masterData.grinders.map((g) => {
            const isDef = g.id === masterData.settings.defaultGrinderId;
            return `
                <div class="bg-slate-50 border border-gray-200 rounded-xl p-3 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                        <div class="flex items-center gap-1.5">
                            <p class="text-sm font-bold text-slate-800 truncate">${escapeHtml(g.name)}</p>
                            ${isDef ? '<span class="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-semibold shrink-0">標準</span>' : ''}
                        </div>
                        <p class="text-xs text-gray-500 mt-0.5">範囲: ${g.minClick} 〜 ${g.maxClick}（${g.step || 1}刻み）</p>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                        <button type="button" onclick="window.openGrinderModal('${escapeHtml(g.id)}')" class="text-xs px-2.5 py-1 bg-white border border-gray-300 rounded hover:bg-gray-100 text-gray-700">編集</button>
                        ${masterData.grinders.length > 1 ? `<button type="button" onclick="window.deleteMasterGrinder('${escapeHtml(g.id)}')" class="text-xs px-2 py-1 text-red-600 hover:bg-red-50 rounded">削除</button>` : ''}
                    </div>
                </div>
            `;
        }).join('');
    }

    // 販売店マスタ一覧
    if (masterRoastersList) {
        masterRoastersList.innerHTML = masterData.roasters.length === 0
            ? `<p class="text-xs text-gray-400 py-4 text-center">登録された販売店はありません</p>`
            : masterData.roasters.map((r) => `
                <div class="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-lg border border-gray-200/80 text-xs">
                    <span class="font-medium text-gray-800 truncate pr-2">${escapeHtml(r.name)}</span>
                    <div class="flex items-center gap-1.5 shrink-0">
                        <button type="button" onclick="window.openRoasterModal('${escapeHtml(r.id)}')" class="text-gray-500 hover:text-blue-600">編集</button>
                        <button type="button" onclick="window.deleteMasterRoaster('${escapeHtml(r.id)}')" class="text-red-500 hover:text-red-700">削除</button>
                    </div>
                </div>
            `).join('');
    }

    // 豆マスタ一覧（販売店・焙煎度合いバッジ付き）
    if (masterBeansList) {
        masterBeansList.innerHTML = masterData.beans.length === 0
            ? `<p class="text-xs text-gray-400 py-4 text-center">登録された豆はありません</p>`
            : masterData.beans.map((b) => `
                <div class="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-lg border border-gray-200/80 text-xs gap-2">
                    <div class="min-w-0">
                        <p class="font-semibold text-gray-800 truncate">${escapeHtml(b.name)}</p>
                        <div class="flex flex-wrap items-center gap-1 mt-0.5">
                            ${b.roasterName ? `<span class="text-[10px] text-blue-700 bg-blue-50 px-1.5 py-0.2 rounded">${escapeHtml(b.roasterName)}</span>` : ''}
                            ${b.roastLevel ? `<span class="text-[10px] text-amber-800 bg-amber-100/80 px-1.5 py-0.2 rounded">${escapeHtml(b.roastLevel)}</span>` : ''}
                            ${!b.roasterName && !b.roastLevel ? `<span class="text-[10px] text-gray-400">販売店・焙煎度未設定</span>` : ''}
                        </div>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                        <button type="button" onclick="window.openBeanModal('${escapeHtml(b.id)}')" class="text-gray-500 hover:text-blue-600">編集</button>
                        <button type="button" onclick="window.deleteMasterBean('${escapeHtml(b.id)}')" class="text-red-500 hover:text-red-700">削除</button>
                    </div>
                </div>
            `).join('');
    }

    // 抽出者マスタ一覧（初期値バッジ付き）
    if (masterBrewersList) {
        const defBrewerId = masterData.settings.defaultBrewerId;
        masterBrewersList.innerHTML = masterData.brewers.length === 0
            ? `<p class="text-xs text-gray-400 py-4 text-center">登録された抽出者はいません</p>`
            : masterData.brewers.map((br) => {
                const isDef = br.id === defBrewerId;
                return `
                    <div class="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-lg border border-gray-200/80 text-xs">
                        <div class="flex items-center gap-1.5 min-w-0 pr-2">
                            <span class="font-medium text-gray-800 truncate">${escapeHtml(br.name)}</span>
                            ${isDef ? '<span class="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-semibold shrink-0">初期値</span>' : ''}
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <button type="button" onclick="window.openBrewerModal('${escapeHtml(br.id)}')" class="text-gray-500 hover:text-blue-600">編集</button>
                            <button type="button" onclick="window.deleteMasterBrewer('${escapeHtml(br.id)}')" class="text-red-500 hover:text-red-700">削除</button>
                        </div>
                    </div>
                `;
            }).join('');
    }

    // テンプレート一覧（編集ボタン追加）
    if (masterTemplatesList) {
        masterTemplatesList.innerHTML = masterData.templates.length === 0
            ? `<p class="col-span-full text-xs text-gray-400 py-4 text-center">保存されたテンプレートはありません。「+ マスタからテンプレート作成」から作成できます。</p>`
            : masterData.templates.map((tpl) => {
                const d = tpl.data || {};
                const info = [
                    d.roasterName,
                    d.beansName,
                    d.roastLevel,
                    d.baseAmount ? `${d.baseAmount}${d.inputMode === 'yield' ? 'ml' : 'g'}` : '',
                    d.grinderName ? `${d.grinderName} ${d.grind}` : '',
                    d.temp ? `${d.temp}℃` : ''
                ].filter(Boolean).join(' / ');
                return `
                    <div class="bg-slate-50 border border-gray-200 rounded-xl p-3.5 flex flex-col justify-between gap-2">
                        <div>
                            <p class="text-sm font-bold text-slate-800">${escapeHtml(tpl.name)}</p>
                            <p class="text-[11px] text-gray-500 mt-1 line-clamp-2">${escapeHtml(info || '設定データ')}</p>
                        </div>
                        <div class="flex justify-end gap-1.5 pt-2 border-t border-gray-200/70">
                            <button type="button" onclick="window.loadTemplateAndJump('${escapeHtml(tpl.id)}')" class="text-xs px-2.5 py-1 bg-slate-800 text-white rounded hover:bg-slate-700">読込</button>
                            <button type="button" onclick="window.openTemplateModal('${escapeHtml(tpl.id)}')" class="text-xs px-2.5 py-1 bg-white border border-gray-300 text-gray-700 rounded hover:bg-gray-100">編集</button>
                            <button type="button" onclick="window.deleteTemplate('${escapeHtml(tpl.id)}')" class="text-xs px-2 py-1 text-red-600 hover:bg-red-50 rounded">削除</button>
                        </div>
                    </div>
                `;
            }).join('');
    }
}

// ==================== モーダル制御＆マスタイベント ====================
export function initMastersHandlers(state, callbacks) {
    const {
        persistMasterData,
        updateDatalistsAndFilters,
        onDefaultGrinderChanged,
        onDefaultBrewerChanged,
        applyFormSnapshot,
        switchTab
    } = callbacks;

    window.closeModal = function(modalId) {
        const el = document.getElementById(modalId);
        if (el) el.classList.add('hidden');
    };

    // 背景クリックでモーダルを閉じる
    document.querySelectorAll('[id^="modal-"]').forEach(modalEl => {
        if (!modalEl.classList.contains('fixed')) return;
        modalEl.addEventListener('click', (e) => {
            if (e.target === modalEl) {
                modalEl.classList.add('hidden');
            }
        });
    });

    // デフォルトグラインダ変更
    document.getElementById('settings-default-grinder')?.addEventListener('change', async (e) => {
        const g = state.masterData.grinders.find(item => item.id === e.target.value);
        if (!g) return;
        state.masterData.settings.defaultGrinderId = g.id;
        state.masterData.settings.defaultGrinder = g.name;
        onDefaultGrinderChanged(g.id);
        renderMasterListsUI(state);
        await persistMasterData();
        showToast(`標準グラインダを「${g.name}」に設定しました`);
    });

    // デフォルト抽出者変更
    document.getElementById('settings-default-brewer')?.addEventListener('change', async (e) => {
        const brId = e.target.value;
        const br = state.masterData.brewers.find(item => item.id === brId);
        state.masterData.settings.defaultBrewerId = br ? br.id : '';
        state.masterData.settings.defaultBrewer = br ? br.name : '';
        if (onDefaultBrewerChanged) onDefaultBrewerChanged(state.masterData.settings.defaultBrewer);
        renderMasterListsUI(state);
        await persistMasterData();
        showToast(br ? `標準抽出者を「${br.name}」に設定しました` : '標準抽出者を未設定にしました');
    });

    // --- グラインダ追加・編集モーダル（一意IDで更新） ---
    window.openGrinderModal = function(grinderId = null) {
        const modal = document.getElementById('modal-master-grinder');
        const titleEl = document.getElementById('modal-grinder-title');
        const idEl = document.getElementById('modal-grinder-id');
        const nameEl = document.getElementById('modal-grinder-name');
        const minEl = document.getElementById('modal-grinder-min');
        const maxEl = document.getElementById('modal-grinder-max');
        const stepEl = document.getElementById('modal-grinder-step');

        if (grinderId) {
            const target = state.masterData.grinders.find(g => g.id === grinderId);
            if (!target) return;
            titleEl.textContent = 'グラインダの編集';
            idEl.value = target.id;
            nameEl.value = target.name;
            minEl.value = target.minClick;
            maxEl.value = target.maxClick;
            stepEl.value = String(target.step || 1);
        } else {
            titleEl.textContent = 'グラインダの新規追加';
            idEl.value = '';
            nameEl.value = '';
            minEl.value = 8;
            maxEl.value = 30;
            stepEl.value = '1';
        }
        modal.classList.remove('hidden');
        setTimeout(() => nameEl.focus(), 50);
    };

    document.getElementById('form-modal-grinder')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('modal-grinder-id').value.trim();
        const name = document.getElementById('modal-grinder-name').value.trim();
        const minClick = parseFloat(document.getElementById('modal-grinder-min').value);
        const maxClick = parseFloat(document.getElementById('modal-grinder-max').value);
        const step = parseFloat(document.getElementById('modal-grinder-step').value) || 1;

        if (!name) {
            showToast('グラインダ名を入力してください', true);
            return;
        }
        if (isNaN(minClick) || isNaN(maxClick) || minClick >= maxClick) {
            showToast('最小クリック数は最大クリック数より小さく設定してください', true);
            return;
        }

        if (id) {
            const idx = state.masterData.grinders.findIndex(g => g.id === id);
            if (idx >= 0) {
                state.masterData.grinders[idx] = { id, name, minClick, maxClick, step };
                if (state.masterData.settings.defaultGrinderId === id) {
                    state.masterData.settings.defaultGrinder = name;
                }
                if (state.selectedGrinderId === id) {
                    onDefaultGrinderChanged(id);
                }
            }
        } else {
            const newGrinder = { id: generateUniqueId('grinder'), name, minClick, maxClick, step };
            state.masterData.grinders.push(newGrinder);
        }

        window.closeModal('modal-master-grinder');
        renderMasterListsUI(state);
        await persistMasterData();
        showToast(`グラインダ「${name}」を保存しました`);
    });

    window.deleteMasterGrinder = async function(grinderId) {
        if (state.masterData.grinders.length <= 1) return;
        const idx = state.masterData.grinders.findIndex(g => g.id === grinderId);
        if (idx < 0) return;
        const target = state.masterData.grinders[idx];
        if (!confirm(`グラインダ「${target.name}」を削除しますか？`)) return;

        state.masterData.grinders.splice(idx, 1);
        const fallback = state.masterData.grinders[0];
        if (state.masterData.settings.defaultGrinderId === grinderId) {
            state.masterData.settings.defaultGrinderId = fallback.id;
            state.masterData.settings.defaultGrinder = fallback.name;
        }
        if (state.selectedGrinderId === grinderId) {
            onDefaultGrinderChanged(fallback.id);
        }

        renderMasterListsUI(state);
        await persistMasterData();
        showToast('グラインダを削除しました');
    };

    // --- 販売店追加・編集モーダル ---
    window.openRoasterModal = function(roasterId = null) {
        const modal = document.getElementById('modal-master-roaster');
        const titleEl = document.getElementById('modal-roaster-title');
        const idEl = document.getElementById('modal-roaster-id');
        const nameEl = document.getElementById('modal-roaster-name');

        if (roasterId) {
            const target = state.masterData.roasters.find(r => r.id === roasterId);
            if (!target) return;
            titleEl.textContent = '販売店の編集';
            idEl.value = target.id;
            nameEl.value = target.name;
        } else {
            titleEl.textContent = '販売店の新規追加';
            idEl.value = '';
            nameEl.value = '';
        }
        modal.classList.remove('hidden');
        setTimeout(() => nameEl.focus(), 50);
    };

    document.getElementById('form-modal-roaster')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('modal-roaster-id').value.trim();
        const name = document.getElementById('modal-roaster-name').value.trim();
        if (!name) return;

        if (id) {
            const idx = state.masterData.roasters.findIndex(r => r.id === id);
            if (idx >= 0) state.masterData.roasters[idx].name = name;
        } else {
            if (state.masterData.roasters.some(r => r.name === name)) {
                showToast(`「${name}」は既に登録されています`, true);
                return;
            }
            state.masterData.roasters.push({ id: generateUniqueId('roaster'), name });
        }

        // 非表示リストに入っていた場合は解除
        state.masterData.hiddenSuggestions.roasters = state.masterData.hiddenSuggestions.roasters.filter(x => x !== name);

        window.closeModal('modal-master-roaster');
        renderMasterListsUI(state);
        updateDatalistsAndFilters();
        await persistMasterData();
        showToast(`販売店「${name}」を保存しました`);
    });

    window.deleteMasterRoaster = async function(roasterId) {
        const idx = state.masterData.roasters.findIndex(r => r.id === roasterId);
        if (idx < 0) return;
        const target = state.masterData.roasters[idx];
        if (!confirm(`販売店「${target.name}」をマスタから削除しますか？`)) return;
        state.masterData.roasters.splice(idx, 1);
        renderMasterListsUI(state);
        updateDatalistsAndFilters();
        await persistMasterData();
        showToast('販売店を削除しました');
    };

    // --- 豆マスタ追加・編集モーダル（販売店・焙煎度合い含む） ---
    window.openBeanModal = function(beanId = null) {
        const modal = document.getElementById('modal-master-bean');
        const titleEl = document.getElementById('modal-bean-title');
        const idEl = document.getElementById('modal-bean-id');
        const nameEl = document.getElementById('modal-bean-name');
        const roasterEl = document.getElementById('modal-bean-roaster');
        const roastEl = document.getElementById('modal-bean-roast');

        if (beanId) {
            const target = state.masterData.beans.find(b => b.id === beanId);
            if (!target) return;
            titleEl.textContent = '豆マスタの編集';
            idEl.value = target.id;
            nameEl.value = target.name;
            roasterEl.value = target.roasterName || '';
            roastEl.value = target.roastLevel || '';
        } else {
            titleEl.textContent = '豆マスタの新規追加';
            idEl.value = '';
            nameEl.value = '';
            roasterEl.value = '';
            roastEl.value = '';
        }
        modal.classList.remove('hidden');
        setTimeout(() => nameEl.focus(), 50);
    };

    document.getElementById('form-modal-bean')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('modal-bean-id').value.trim();
        const name = document.getElementById('modal-bean-name').value.trim();
        const roasterName = document.getElementById('modal-bean-roaster').value.trim();
        const roastLevel = document.getElementById('modal-bean-roast').value;
        if (!name) return;

        if (id) {
            const idx = state.masterData.beans.findIndex(b => b.id === id);
            if (idx >= 0) {
                state.masterData.beans[idx] = { id, name, roasterName, roastLevel };
            }
        } else {
            state.masterData.beans.push({
                id: generateUniqueId('bean'),
                name,
                roasterName,
                roastLevel
            });
        }

        // 販売店名が入力されていて未登録なら販売店マスタにも自動追加
        if (roasterName && !state.masterData.roasters.some(r => r.name === roasterName)) {
            state.masterData.roasters.push({ id: generateUniqueId('roaster'), name: roasterName });
        }

        state.masterData.hiddenSuggestions.beans = state.masterData.hiddenSuggestions.beans.filter(x => x !== name);

        window.closeModal('modal-master-bean');
        renderMasterListsUI(state);
        updateDatalistsAndFilters();
        await persistMasterData();
        showToast(`豆「${name}」を保存しました`);
    });

    window.deleteMasterBean = async function(beanId) {
        const idx = state.masterData.beans.findIndex(b => b.id === beanId);
        if (idx < 0) return;
        const target = state.masterData.beans[idx];
        if (!confirm(`豆「${target.name}」をマスタから削除しますか？`)) return;
        state.masterData.beans.splice(idx, 1);
        renderMasterListsUI(state);
        updateDatalistsAndFilters();
        await persistMasterData();
        showToast('豆マスタから削除しました');
    };

    // --- 抽出者追加・編集モーダル（初期値設定含む） ---
    window.openBrewerModal = function(brewerId = null) {
        const modal = document.getElementById('modal-master-brewer');
        const titleEl = document.getElementById('modal-brewer-title');
        const idEl = document.getElementById('modal-brewer-id');
        const nameEl = document.getElementById('modal-brewer-name');
        const defChk = document.getElementById('modal-brewer-is-default');

        if (brewerId) {
            const target = state.masterData.brewers.find(b => b.id === brewerId);
            if (!target) return;
            titleEl.textContent = '抽出者の編集';
            idEl.value = target.id;
            nameEl.value = target.name;
            defChk.checked = state.masterData.settings.defaultBrewerId === target.id;
        } else {
            titleEl.textContent = '抽出者の新規追加';
            idEl.value = '';
            nameEl.value = '';
            defChk.checked = state.masterData.brewers.length === 0;
        }
        modal.classList.remove('hidden');
        setTimeout(() => nameEl.focus(), 50);
    };

    document.getElementById('form-modal-brewer')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('modal-brewer-id').value.trim();
        const name = document.getElementById('modal-brewer-name').value.trim();
        const isDefault = document.getElementById('modal-brewer-is-default').checked;
        if (!name) return;

        let targetId = id;
        if (id) {
            const idx = state.masterData.brewers.findIndex(b => b.id === id);
            if (idx >= 0) state.masterData.brewers[idx].name = name;
        } else {
            const existing = state.masterData.brewers.find(b => b.name === name);
            if (existing) {
                targetId = existing.id;
            } else {
                targetId = generateUniqueId('brewer');
                state.masterData.brewers.push({ id: targetId, name });
            }
        }

        if (isDefault) {
            state.masterData.settings.defaultBrewerId = targetId;
            state.masterData.settings.defaultBrewer = name;
            if (onDefaultBrewerChanged) onDefaultBrewerChanged(name);
        } else if (state.masterData.settings.defaultBrewerId === targetId) {
            state.masterData.settings.defaultBrewerId = '';
            state.masterData.settings.defaultBrewer = '';
            if (onDefaultBrewerChanged) onDefaultBrewerChanged('');
        }

        state.masterData.hiddenSuggestions.brewers = state.masterData.hiddenSuggestions.brewers.filter(x => x !== name);

        window.closeModal('modal-master-brewer');
        renderMasterListsUI(state);
        updateDatalistsAndFilters();
        await persistMasterData();
        showToast(`抽出者「${name}」を保存しました`);
    });

    window.deleteMasterBrewer = async function(brewerId) {
        const idx = state.masterData.brewers.findIndex(b => b.id === brewerId);
        if (idx < 0) return;
        const target = state.masterData.brewers[idx];
        if (!confirm(`抽出者「${target.name}」をマスタから削除しますか？`)) return;
        state.masterData.brewers.splice(idx, 1);

        if (state.masterData.settings.defaultBrewerId === brewerId) {
            state.masterData.settings.defaultBrewerId = '';
            state.masterData.settings.defaultBrewer = '';
            if (onDefaultBrewerChanged) onDefaultBrewerChanged('');
        }

        renderMasterListsUI(state);
        updateDatalistsAndFilters();
        await persistMasterData();
        showToast('抽出者を削除しました');
    };

    // --- マスタデータからテンプレート作成・編集モーダル ---
    window.openTemplateModal = function(tplId = null) {
        const modal = document.getElementById('modal-master-template');
        const titleEl = document.getElementById('modal-template-title');
        const beanSelectEl = document.getElementById('modal-tpl-bean-master-select');
        const grinderSelectEl = document.getElementById('modal-tpl-grinder');

        // 豆マスタ選択肢を反映
        beanSelectEl.innerHTML = `<option value="">-- 豆マスタから選択して自動入力 (${state.masterData.beans.length}件) --</option>` +
            state.masterData.beans.map(b => {
                const sub = [b.roasterName, b.roastLevel].filter(Boolean).join(' / ');
                return `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)}${sub ? ` (${escapeHtml(sub)})` : ''}</option>`;
            }).join('');

        // グラインダマスタ選択肢を反映
        grinderSelectEl.innerHTML = state.masterData.grinders.map(g =>
            `<option value="${escapeHtml(g.id)}">${escapeHtml(g.name)} (${g.minClick}〜${g.maxClick})</option>`
        ).join('');

        if (tplId) {
            const tpl = state.masterData.templates.find(t => t.id === tplId);
            if (!tpl) return;
            const d = tpl.data || {};
            titleEl.textContent = 'テンプレートの編集';
            document.getElementById('modal-tpl-id').value = tpl.id;
            document.getElementById('modal-tpl-name').value = tpl.name;
            document.getElementById('modal-tpl-roaster').value = d.roasterName || '';
            document.getElementById('modal-tpl-bean').value = d.beansName || '';
            document.getElementById('modal-tpl-roast').value = d.roastLevel || '';
            document.getElementById('modal-tpl-brewer').value = d.brewerName || '';
            document.getElementById('modal-tpl-drink').value = d.drinkType || 'black';
            document.getElementById('modal-tpl-ice').value = d.isIce ? 'true' : 'false';
            document.getElementById('modal-tpl-flavor').value = d.flavorMode || 'normal';
            document.getElementById('modal-tpl-amount').value = d.baseAmount ?? 15;
            document.getElementById('modal-tpl-beanform').value = d.beanFormMode || 'beans';

            const foundG = state.masterData.grinders.find(g => g.id === d.grinderId || g.name === d.grinderName);
            grinderSelectEl.value = foundG ? foundG.id : state.masterData.settings.defaultGrinderId;
            document.getElementById('modal-tpl-grind').value = d.grind || String(DEFAULT_GRIND);
            document.getElementById('modal-tpl-temp').value = d.temp || String(DEFAULT_TEMP);
            document.getElementById('modal-tpl-notes').value = d.notes || '';
        } else {
            titleEl.textContent = 'マスタからテンプレート作成';
            document.getElementById('modal-tpl-id').value = '';
            document.getElementById('modal-tpl-name').value = '';
            document.getElementById('modal-tpl-roaster').value = '';
            document.getElementById('modal-tpl-bean').value = '';
            document.getElementById('modal-tpl-roast').value = '';
            document.getElementById('modal-tpl-brewer').value = state.masterData.settings.defaultBrewer || '';
            document.getElementById('modal-tpl-drink').value = 'black';
            document.getElementById('modal-tpl-ice').value = 'false';
            document.getElementById('modal-tpl-flavor').value = 'normal';
            document.getElementById('modal-tpl-amount').value = 15;
            document.getElementById('modal-tpl-beanform').value = 'beans';
            grinderSelectEl.value = state.masterData.settings.defaultGrinderId;
            document.getElementById('modal-tpl-grind').value = String(DEFAULT_GRIND);
            document.getElementById('modal-tpl-temp').value = String(DEFAULT_TEMP);
            document.getElementById('modal-tpl-notes').value = '';
        }

        modal.classList.remove('hidden');
        setTimeout(() => document.getElementById('modal-tpl-name').focus(), 50);
    };

    // テンプレートモーダル内の「豆マスタから引用」連動
    document.getElementById('modal-tpl-bean-master-select')?.addEventListener('change', (e) => {
        const bId = e.target.value;
        if (!bId) return;
        const beanObj = state.masterData.beans.find(b => b.id === bId);
        if (!beanObj) return;
        document.getElementById('modal-tpl-bean').value = beanObj.name;
        if (beanObj.roasterName) document.getElementById('modal-tpl-roaster').value = beanObj.roasterName;
        if (beanObj.roastLevel) document.getElementById('modal-tpl-roast').value = beanObj.roastLevel;

        const nameInput = document.getElementById('modal-tpl-name');
        if (!nameInput.value.trim()) {
            nameInput.value = [beanObj.roasterName, beanObj.name].filter(Boolean).join(' ');
        }
    });

    document.getElementById('form-modal-template')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('modal-tpl-id').value.trim();
        const name = document.getElementById('modal-tpl-name').value.trim();
        if (!name) return;

        const gId = document.getElementById('modal-tpl-grinder').value;
        const gObj = state.masterData.grinders.find(g => g.id === gId) || state.masterData.grinders[0];

        const data = {
            drinkType: document.getElementById('modal-tpl-drink').value,
            inputMode: 'beans',
            baseAmount: parseFloat(document.getElementById('modal-tpl-amount').value) || 15,
            isIce: document.getElementById('modal-tpl-ice').value === 'true',
            flavorMode: document.getElementById('modal-tpl-flavor').value,
            roasterName: document.getElementById('modal-tpl-roaster').value.trim(),
            beansName: document.getElementById('modal-tpl-bean').value.trim(),
            beanFormMode: document.getElementById('modal-tpl-beanform').value,
            roastLevel: document.getElementById('modal-tpl-roast').value,
            brewerName: document.getElementById('modal-tpl-brewer').value.trim(),
            grinderId: gObj.id,
            grinderName: gObj.name,
            grind: document.getElementById('modal-tpl-grind').value.trim() || String(DEFAULT_GRIND),
            temp: document.getElementById('modal-tpl-temp').value.trim() || String(DEFAULT_TEMP),
            notes: document.getElementById('modal-tpl-notes').value.trim()
        };

        if (id) {
            const idx = state.masterData.templates.findIndex(t => t.id === id);
            if (idx >= 0) {
                state.masterData.templates[idx] = { id, name, data };
            }
        } else {
            state.masterData.templates.push({
                id: generateUniqueId('tpl'),
                name,
                data
            });
        }

        window.closeModal('modal-master-template');
        renderMasterListsUI(state);
        await persistMasterData();
        showToast(`テンプレート「${name}」を保存しました`);
    });

    window.loadTemplateAndJump = function(tplId) {
        const tpl = state.masterData.templates.find(t => t.id === tplId);
        if (!tpl) return;
        applyFormSnapshot(tpl.data);
        const selectTpl = document.getElementById('select-template-load');
        if (selectTpl) selectTpl.value = tpl.id;
        switchTab('record');
        showToast(`テンプレート「${tpl.name}」を読み込みました`);
    };

    window.deleteTemplate = async function(tplId) {
        const idx = state.masterData.templates.findIndex(t => t.id === tplId);
        if (idx < 0) return;
        const target = state.masterData.templates[idx];
        if (!confirm(`テンプレート「${target.name}」を削除しますか？`)) return;
        state.masterData.templates.splice(idx, 1);
        renderMasterListsUI(state);
        await persistMasterData();
        showToast('テンプレートを削除しました');
    };
}

// ==================== 統計ダッシュボード描画（上位ランキング特化） ====================
export function renderStatsDashboard(state) {
    if (!state.currentUser) return;
    const periodVal = document.getElementById('stats-filter-period').value;
    const drinkVal = document.getElementById('stats-filter-drink').value;
    const tempVal = document.getElementById('stats-filter-temp').value;

    const targetCountEl = document.getElementById('stats-target-count');
    const kpiGridEl = document.getElementById('stats-kpi-grid');
    const radarChartEl = document.getElementById('stats-radar-chart');
    const avgSumLabelEl = document.getElementById('stats-avg-sum-label');

    const rankCountEl = document.getElementById('stats-rank-count');
    const rankOverallEl = document.getElementById('stats-rank-overall');
    const rankRatingSumEl = document.getElementById('stats-rank-rating-sum');
    const rankRoastersEl = document.getElementById('stats-rank-roasters');
    const rankConditionsEl = document.getElementById('stats-rank-conditions');

    const nowMs = Date.now();
    const cutoffMs = periodVal === 'all' ? 0 : nowMs - Number(periodVal) * 24 * 60 * 60 * 1000;

    const targetLogs = state.cloudLogs.filter(log => {
        const logMs = log.createdAt ? log.createdAt.toMillis() : 0;
        if (cutoffMs > 0 && logMs < cutoffMs) return false;
        const r = log.recipe || {};
        if (drinkVal !== 'all' && (r.drinkType || 'black') !== drinkVal) return false;
        if (tempVal === 'hot' && r.isIce) return false;
        if (tempVal === 'ice' && !r.isIce) return false;
        return true;
    });

    targetCountEl.textContent = `対象: ${targetLogs.length}件`;

    if (targetLogs.length === 0) {
        kpiGridEl.innerHTML = `<div class="col-span-full bg-white rounded-xl p-6 text-center text-sm text-gray-500 border border-gray-100">条件に一致する統計データがありません。</div>`;
        radarChartEl.innerHTML = '';
        avgSumLabelEl.textContent = '平均 - / 25点';
        [rankCountEl, rankOverallEl, rankRatingSumEl, rankRoastersEl, rankConditionsEl].forEach(el => {
            if (el) el.innerHTML = `<p class="text-xs text-gray-400 py-4 text-center">データなし</p>`;
        });
        return;
    }

    // 上から2行のアイテムカード（維持）
    const totalCount = targetLogs.length;
    const blackCount = targetLogs.filter(l => (l.recipe?.drinkType || 'black') === 'black').length;
    const latteCount = totalCount - blackCount;
    const hotCount = targetLogs.filter(l => !l.recipe?.isIce).length;
    const iceCount = totalCount - hotCount;

    const totalBeansG = targetLogs.reduce((acc, l) => acc + (Number(l.recipe?.beans) || 0), 0);
    const avgBeansG = totalBeansG / totalCount;

    const overallScores = targetLogs
        .map(l => l.overallScore)
        .filter(v => v !== undefined && v !== null && v !== '' && !isNaN(Number(v)))
        .map(Number);
    const avgOverall = overallScores.length > 0 ? (overallScores.reduce((a, b) => a + b, 0) / overallScores.length) : null;
    const maxOverall = overallScores.length > 0 ? Math.max(...overallScores) : null;

    const avgRatingSum = targetLogs.reduce((acc, l) => acc + calcRatingSum(l.ratings), 0) / totalCount;

    const brewTimes = targetLogs
        .map(l => l.brewTimeSec)
        .filter(v => v !== undefined && v !== null && v !== '' && !isNaN(Number(v)))
        .map(Number);
    const avgBrewSec = brewTimes.length > 0 ? (brewTimes.reduce((a, b) => a + b, 0) / brewTimes.length) : null;

    const kpiCards = [
        { label: '総抽出回数', value: `${totalCount}回`, sub: `Black ${blackCount} / Latte ${latteCount}` },
        { label: 'Hot / Ice 比率', value: `${Math.round((hotCount / totalCount) * 100)}% : ${Math.round((iceCount / totalCount) * 100)}%`, sub: `Hot ${hotCount}回 / Ice ${iceCount}回` },
        { label: '累計消費豆量', value: `${totalBeansG.toFixed(0)}g`, sub: `平均 ${avgBeansG.toFixed(1)}g / 回` },
        { label: '平均総合点', value: avgOverall !== null ? `${avgOverall.toFixed(1)}点` : '-', sub: maxOverall !== null ? `最高 ${maxOverall}点 (${overallScores.length}件)` : 'スコア未記録' },
        { label: '平均5項目合計', value: `${avgRatingSum.toFixed(1)}点`, sub: '25点満点中' },
        { label: '平均抽出時間', value: avgBrewSec !== null ? formatBrewTime(avgBrewSec) : '-', sub: brewTimes.length > 0 ? `記録済み ${brewTimes.length}件` : '時間未記録' }
    ];

    kpiGridEl.innerHTML = kpiCards.map(k => `
        <div class="glass-panel rounded-xl p-3.5 border border-gray-200/80 shadow-sm">
            <span class="block text-[11px] text-gray-500 font-medium mb-1">${k.label}</span>
            <span class="block text-lg font-bold text-slate-800">${k.value}</span>
            <span class="block text-[10px] text-gray-400 mt-0.5">${k.sub}</span>
        </div>
    `).join('');

    // 味わいプロファイル（残す）
    const avgRatings = {};
    RATING_KEYS.forEach(k => {
        avgRatings[k.id] = targetLogs.reduce((acc, l) => acc + (Number(l.ratings?.[k.id]) || 0), 0) / totalCount;
    });
    avgSumLabelEl.textContent = `平均 ${avgRatingSum.toFixed(1)} / 25点`;
    radarChartEl.innerHTML = renderPentagonRadarSVG(avgRatings, 'max-w-[230px]');

    // 豆別集計
    const beanMap = new Map();
    targetLogs.forEach(l => {
        const roaster = (l.roasterName || '').trim();
        const bean = (l.beansName || '名称未設定').trim();
        const key = `${roaster}__${bean}`;
        if (!beanMap.has(key)) {
            beanMap.set(key, { roaster, name: bean, count: 0, overallList: [], sumList: [] });
        }
        const item = beanMap.get(key);
        item.count++;
        if (l.overallScore !== undefined && l.overallScore !== null && l.overallScore !== '' && !isNaN(Number(l.overallScore))) {
            item.overallList.push(Number(l.overallScore));
        }
        item.sumList.push(calcRatingSum(l.ratings));
    });

    const beanStats = Array.from(beanMap.values()).map(b => ({
        ...b,
        avgOverall: b.overallList.length ? (b.overallList.reduce((a, c) => a + c, 0) / b.overallList.length) : null,
        maxOverall: b.overallList.length ? Math.max(...b.overallList) : null,
        avgSum: b.sumList.reduce((a, c) => a + c, 0) / b.count
    }));

    const getRankBadge = (idx) => {
        if (idx === 0) return 'bg-amber-400 text-white';
        if (idx === 1) return 'bg-slate-400 text-white';
        if (idx === 2) return 'bg-amber-700/80 text-white';
        return 'bg-slate-100 text-slate-600';
    };

    const renderRankList = (el, items, renderRightFn, getBarPctFn, emptyMsg = 'データなし') => {
        if (!el) return;
        if (!items.length) {
            el.innerHTML = `<p class="text-xs text-gray-400 py-4 text-center">${emptyMsg}</p>`;
            return;
        }
        el.innerHTML = items.map((item, idx) => {
            const pct = Math.min(100, Math.max(6, Math.round(getBarPctFn(item))));
            return `
                <div class="space-y-1">
                    <div class="flex items-center justify-between gap-2 text-xs">
                        <div class="flex items-center gap-2 min-w-0">
                            <span class="w-5 h-5 rounded-full ${getRankBadge(idx)} text-[10px] font-bold flex items-center justify-center shrink-0">${idx + 1}</span>
                            <div class="min-w-0">
                                <p class="font-bold text-gray-800 truncate">${escapeHtml(item.title)}</p>
                                ${item.sub ? `<p class="text-[10px] text-gray-400 truncate">${escapeHtml(item.sub)}</p>` : ''}
                            </div>
                        </div>
                        <div class="text-right shrink-0">${renderRightFn(item)}</div>
                    </div>
                    <div class="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div class="h-full ${item.barColor || 'bg-slate-700'} rounded-full" style="width: ${pct}%"></div>
                    </div>
                </div>
            `;
        }).join('');
    };

    // 1. 淹れた回数 上位 (Top 5)
    const topByCount = [...beanStats]
        .sort((a, b) => b.count - a.count || (b.avgOverall ?? -1) - (a.avgOverall ?? -1))
        .slice(0, 5)
        .map(b => ({
            title: b.name,
            sub: b.roaster || '販売店未設定',
            count: b.count,
            avgOverall: b.avgOverall,
            barColor: 'bg-blue-500'
        }));
    const maxBeanCount = topByCount[0]?.count || 1;
    renderRankList(
        rankCountEl,
        topByCount,
        (it) => `<span class="font-bold text-slate-800">${it.count}回</span><span class="block text-[10px] text-gray-400">${it.avgOverall !== null ? `平均 ${it.avgOverall.toFixed(1)}点` : `${Math.round((it.count / totalCount) * 100)}%`}</span>`,
        (it) => (it.count / maxBeanCount) * 100
    );

    // 2. 総合点 上位 (Top 5)
    const topByOverall = beanStats
        .filter(b => b.avgOverall !== null)
        .sort((a, b) => b.avgOverall - a.avgOverall || b.count - a.count)
        .slice(0, 5)
        .map(b => ({
            title: b.name,
            sub: `${b.roaster || '販売店未設定'} ・ ${b.count}回抽出`,
            avgOverall: b.avgOverall,
            maxOverall: b.maxOverall,
            barColor: 'bg-amber-500'
        }));
    renderRankList(
        rankOverallEl,
        topByOverall,
        (it) => `<span class="font-bold text-amber-700">${it.avgOverall.toFixed(1)}点</span><span class="block text-[10px] text-gray-400">最高 ${it.maxOverall}点</span>`,
        (it) => it.avgOverall,
        '総合点が記録されたデータがありません'
    );

    // 3. 5項目合計点 上位 (Top 5)
    const topBySum = [...beanStats]
        .sort((a, b) => b.avgSum - a.avgSum || b.count - a.count)
        .slice(0, 5)
        .map(b => ({
            title: b.name,
            sub: `${b.roaster || '販売店未設定'} ・ ${b.count}回抽出`,
            avgSum: b.avgSum,
            barColor: 'bg-emerald-500'
        }));
    renderRankList(
        rankRatingSumEl,
        topBySum,
        (it) => `<span class="font-bold text-emerald-700">${it.avgSum.toFixed(1)}</span><span class="text-[10px] text-gray-400"> / 25点</span>`,
        (it) => (it.avgSum / 25) * 100
    );

    // 4. 販売店 上位 (Top 5)
    const roasterMap = new Map();
    targetLogs.forEach(l => {
        const rName = (l.roasterName || '').trim() || '未設定';
        if (!roasterMap.has(rName)) roasterMap.set(rName, { name: rName, count: 0, overallList: [], sumList: [] });
        const item = roasterMap.get(rName);
        item.count++;
        if (l.overallScore !== undefined && l.overallScore !== null && l.overallScore !== '' && !isNaN(Number(l.overallScore))) {
            item.overallList.push(Number(l.overallScore));
        }
        item.sumList.push(calcRatingSum(l.ratings));
    });
    const topRoasters = Array.from(roasterMap.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 5)
        .map(r => {
            const avgO = r.overallList.length ? (r.overallList.reduce((a, c) => a + c, 0) / r.overallList.length) : null;
            const avgS = r.sumList.reduce((a, c) => a + c, 0) / r.count;
            return {
                title: r.name,
                sub: avgO !== null ? `平均総合 ${avgO.toFixed(1)}点 / 5項目 ${avgS.toFixed(1)}` : `5項目平均 ${avgS.toFixed(1)} / 25点`,
                count: r.count,
                barColor: 'bg-indigo-500'
            };
        });
    const maxRoasterCount = topRoasters[0]?.count || 1;
    renderRankList(
        rankRoastersEl,
        topRoasters,
        (it) => `<span class="font-bold text-slate-800">${it.count}回</span><span class="block text-[10px] text-gray-400">${Math.round((it.count / totalCount) * 100)}%</span>`,
        (it) => (it.count / maxRoasterCount) * 100
    );

    // 5. 焙煎度・味調整別 高評価上位 (Top 5)
    const flavorMapLabel = { sweet: '甘味重視', normal: '通常(均等)', acidic: '酸味重視' };
    const condMap = new Map();
    targetLogs.forEach(l => {
        const roast = l.roastLevel || '焙煎度未設定';
        const flav = flavorMapLabel[l.recipe?.flavor || 'normal'] || '通常(均等)';
        const label = `${roast} × ${flav}`;
        if (!condMap.has(label)) condMap.set(label, { label, count: 0, overallList: [], sumList: [] });
        const item = condMap.get(label);
        item.count++;
        if (l.overallScore !== undefined && l.overallScore !== null && l.overallScore !== '' && !isNaN(Number(l.overallScore))) {
            item.overallList.push(Number(l.overallScore));
        }
        item.sumList.push(calcRatingSum(l.ratings));
    });
    const topConds = Array.from(condMap.values())
        .map(c => ({
            title: c.label,
            count: c.count,
            avgOverall: c.overallList.length ? (c.overallList.reduce((a, b) => a + b, 0) / c.overallList.length) : null,
            avgSum: c.sumList.reduce((a, b) => a + b, 0) / c.count
        }))
        .sort((a, b) => (b.avgOverall ?? b.avgSum * 4) - (a.avgOverall ?? a.avgSum * 4) || b.count - a.count)
        .slice(0, 5)
        .map(c => ({
            ...c,
            sub: `${c.count}回抽出 ・ 5項目平均 ${c.avgSum.toFixed(1)}点`,
            barColor: 'bg-rose-500'
        }));
    renderRankList(
        rankConditionsEl,
        topConds,
        (it) => it.avgOverall !== null
            ? `<span class="font-bold text-rose-700">${it.avgOverall.toFixed(1)}点</span><span class="block text-[10px] text-gray-400">総合平均</span>`
            : `<span class="font-bold text-slate-700">${it.avgSum.toFixed(1)}/25</span><span class="block text-[10px] text-gray-400">5項目平均</span>`,
        (it) => it.avgOverall !== null ? it.avgOverall : (it.avgSum / 25) * 100
    );
}

// ==================== CSV エクスポート & インポート ====================
function escapeCsvField(val) {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

function parseCsvText(text) {
    const cleanText = text.replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < cleanText.length; i++) {
        const char = cleanText[i];
        const nextChar = cleanText[i + 1];

        if (inQuotes) {
            if (char === '"' && nextChar === '"') {
                field += '"';
                i++;
            } else if (char === '"') {
                inQuotes = false;
            } else {
                field += char;
            }
        } else {
            if (char === '"') {
                inQuotes = true;
            } else if (char === ',') {
                row.push(field);
                field = '';
            } else if (char === '\r' && nextChar === '\n') {
                row.push(field);
                rows.push(row);
                row = [];
                field = '';
                i++;
            } else if (char === '\n' || char === '\r') {
                row.push(field);
                rows.push(row);
                row = [];
                field = '';
            } else {
                field += char;
            }
        }
    }
    if (field !== '' || row.length > 0) {
        row.push(field);
        rows.push(row);
    }
    return rows.filter(r => r.some(cell => cell.trim() !== ''));
}

export function initCsvHandlers(state, db, getUserLogsRef) {
    const btnExportCsv = document.getElementById('btn-export-csv');
    const btnImportCsv = document.getElementById('btn-import-csv');
    const csvFileInput = document.getElementById('csv-file-input');

    btnExportCsv?.addEventListener('click', () => {
        if (!state.currentUser) return;
        if (state.cloudLogs.length === 0) {
            showToast('エクスポートするデータがありません', true);
            return;
        }

        const headers = [
            '抽出日時', '豆の名前', 'ドリンク種類', 'アイス', '味調整',
            '豆量_g', '総量_ml', 'お湯_ml', 'ミルク_ml', '氷_g',
            '挽目', '湯温', '酸味', '甘み', '苦み', 'ボディ', '後味',
            '5項目合計', '総合点_100点満点', 'メモ',
            '状態_豆or粉', '焙煎度合い', '抽出時間_秒',
            '販売店', 'グラインダ', '抽出者', '抽出スケジュールJSON'
        ];

        const rows = state.cloudLogs.map(log => {
            const dt = log.createdAt ? log.createdAt.toDate().toISOString() : '';
            const r = log.recipe || {};
            const rt = log.ratings || {};
            const isPowder = log.beanForm === 'powder' || POWDER_GRIND_OPTIONS.includes(String(log.grind));
            return [
                dt,
                log.beansName || '',
                r.drinkType || 'black',
                r.isIce ? 'true' : 'false',
                r.flavor || 'normal',
                r.beans ?? '',
                r.totalYield ?? '',
                r.hotWaterAmount ?? '',
                r.milkAmount ?? 0,
                r.iceAmount ?? 0,
                log.grind ?? '',
                log.temp ?? '',
                rt.acidity ?? 3,
                rt.sweetness ?? 3,
                rt.bitterness ?? 3,
                rt.body ?? 3,
                rt.aftertaste ?? 3,
                calcRatingSum(rt),
                log.overallScore ?? '',
                log.notes || '',
                isPowder ? 'powder' : 'beans',
                log.roastLevel || '',
                log.brewTimeSec ?? '',
                log.roasterName || '',
                log.grinderName || '',
                log.brewerName || '',
                Array.isArray(r.pours) ? JSON.stringify(r.pours) : ''
            ].map(escapeCsvField).join(',');
        });

        const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const todayStr = new Date().toISOString().slice(0, 10);
        a.href = url;
        a.download = `coffee-drip-log_${todayStr}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast(`${state.cloudLogs.length}件のCSVをエクスポートしました`);
    });

    btnImportCsv?.addEventListener('click', () => {
        if (!state.currentUser) return;
        csvFileInput.value = '';
        csvFileInput.click();
    });

    csvFileInput?.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file || !state.currentUser) return;

        const mode = document.querySelector('input[name="csv-import-mode"]:checked').value;

        try {
            const text = await file.text();
            const parsedRows = parseCsvText(text);
            if (parsedRows.length < 2) {
                showToast('CSVにデータ行がありません', true);
                return;
            }

            const header = parsedRows[0].map(h => h.trim());
            const dataRows = parsedRows.slice(1);
            const idx = (name, fallbackIdx) => {
                const found = header.indexOf(name);
                return found !== -1 ? found : fallbackIdx;
            };

            const recordsToImport = dataRows.map(cols => {
                const dtStr = cols[idx('抽出日時', 0)];
                const parsedDate = dtStr ? new Date(dtStr) : new Date();
                const validDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

                const ratings = {
                    acidity: Number(cols[idx('酸味', 12)]) || 3,
                    sweetness: Number(cols[idx('甘み', 13)]) || 3,
                    bitterness: Number(cols[idx('苦み', 14)]) || 3,
                    body: Number(cols[idx('ボディ', 15)]) || 3,
                    aftertaste: Number(cols[idx('後味', 16)]) || 3
                };

                const rawOverall = (cols[idx('総合点_100点満点', 18)] ?? '').trim();
                const overallScore = rawOverall !== '' && !isNaN(Number(rawOverall)) ? Number(rawOverall) : null;

                const grindVal = cols[idx('挽目', 10)] || String(DEFAULT_GRIND);
                const rawForm = (cols[idx('状態_豆or粉', 20)] ?? '').trim();
                const beanForm = (rawForm === 'powder' || POWDER_GRIND_OPTIONS.includes(grindVal)) ? 'powder' : 'beans';
                const roastLevel = (cols[idx('焙煎度合い', 21)] ?? '').trim();
                const rawBrewSec = (cols[idx('抽出時間_秒', 22)] ?? '').trim();
                const brewTimeSec = rawBrewSec !== '' ? parseBrewTimeToSec(rawBrewSec) : null;

                const roasterName = (cols[idx('販売店', 23)] ?? '').trim();
                const grinderName = (cols[idx('グラインダ', 24)] ?? '').trim() || (beanForm === 'beans' ? 'C3' : '');
                const brewerName = (cols[idx('抽出者', 25)] ?? '').trim();
                const rawPours = (cols[idx('抽出スケジュールJSON', 26)] ?? '').trim();
                let pours = [];
                if (rawPours) {
                    try { pours = JSON.parse(rawPours); } catch (_) { pours = []; }
                }

                return {
                    roasterName: roasterName,
                    beansName: cols[idx('豆の名前', 1)] || '名称未設定',
                    brewerName: brewerName,
                    beanForm: beanForm,
                    grinderName: grinderName,
                    roastLevel: roastLevel,
                    grind: grindVal,
                    temp: cols[idx('湯温', 11)] || String(DEFAULT_TEMP),
                    brewTimeSec: brewTimeSec,
                    notes: cols[idx('メモ', 19)] || '',
                    ratings: ratings,
                    ratingSum: calcRatingSum(ratings),
                    overallScore: overallScore,
                    recipe: {
                        drinkType: cols[idx('ドリンク種類', 2)] || 'black',
                        isIce: String(cols[idx('アイス', 3)]).toLowerCase() === 'true',
                        flavor: cols[idx('味調整', 4)] || 'normal',
                        beans: Number(cols[idx('豆量_g', 5)]) || 15,
                        totalYield: Number(cols[idx('総量_ml', 6)]) || 225,
                        hotWaterAmount: Number(cols[idx('お湯_ml', 7)]) || 225,
                        milkAmount: Number(cols[idx('ミルク_ml', 8)]) || 0,
                        iceAmount: Number(cols[idx('氷_g', 9)]) || 0,
                        pours: pours
                    },
                    createdAt: Timestamp.fromDate(validDate)
                };
            });

            if (mode === 'overwrite') {
                const ok = confirm(`【上書き変更の確認】\n現在保存されている履歴をすべて削除し、CSVの ${recordsToImport.length} 件で置き換えます。よろしいですか？`);
                if (!ok) return;

                const existingSnap = await getDocs(getUserLogsRef(state.currentUser.uid));
                const existingDocs = existingSnap.docs;
                for (let i = 0; i < existingDocs.length; i += 450) {
                    const batch = writeBatch(db);
                    existingDocs.slice(i, i + 450).forEach(d => batch.delete(d.ref));
                    await batch.commit();
                }
            }

            const userLogsRef = getUserLogsRef(state.currentUser.uid);
            for (let i = 0; i < recordsToImport.length; i += 450) {
                const batch = writeBatch(db);
                recordsToImport.slice(i, i + 450).forEach(rec => {
                    const newDocRef = doc(userLogsRef);
                    batch.set(newDocRef, rec);
                });
                await batch.commit();
            }

            showToast(`${recordsToImport.length}件を${mode === 'overwrite' ? '上書き' : '追記'}インポートしました`);
        } catch (error) {
            console.error('CSV import error:', error);
            showToast('CSVのインポートに失敗しました', true);
        }
    });
}
