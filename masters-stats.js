import {
    doc,
    writeBatch,
    getDocs,
    Timestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export const DEFAULT_GRINDER = { name: 'C3', minClick: 8, maxClick: 30, step: 1 };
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

// ==================== マスタ・設定UI描画＆イベント管理 ====================
export function renderMasterListsUI(state) {
    const { masterData } = state;
    const settingsDefaultGrinder = document.getElementById('settings-default-grinder');
    const selectTemplateLoad = document.getElementById('select-template-load');
    const masterGrindersList = document.getElementById('master-grinders-list');
    const masterRoastersList = document.getElementById('master-roasters-list');
    const masterBeansList = document.getElementById('master-beans-list');
    const masterBrewersList = document.getElementById('master-brewers-list');
    const masterTemplatesList = document.getElementById('master-templates-list');

    if (settingsDefaultGrinder) {
        const currentDef = masterData.settings.defaultGrinder || 'C3';
        settingsDefaultGrinder.innerHTML = masterData.grinders.map(g =>
            `<option value="${escapeHtml(g.name)}" ${g.name === currentDef ? 'selected' : ''}>${escapeHtml(g.name)} (${g.minClick}〜${g.maxClick})</option>`
        ).join('');
    }

    if (selectTemplateLoad) {
        const prevTplVal = selectTemplateLoad.value;
        selectTemplateLoad.innerHTML = `<option value="">-- テンプレートを選択 (${masterData.templates.length}件) --</option>` +
            masterData.templates.map(t => `<option value="${escapeHtml(t.id)}" ${t.id === prevTplVal ? 'selected' : ''}>${escapeHtml(t.name)}</option>`).join('');
    }

    if (masterGrindersList) {
        masterGrindersList.innerHTML = masterData.grinders.map((g, idx) => `
            <div class="bg-slate-50 border border-gray-200 rounded-xl p-3 flex items-center justify-between gap-2">
                <div>
                    <p class="text-sm font-bold text-slate-800">${escapeHtml(g.name)}</p>
                    <p class="text-xs text-gray-500">クリック範囲: ${g.minClick} 〜 ${g.maxClick}（${g.step || 1}刻み）</p>
                </div>
                <div class="flex items-center gap-1.5">
                    <button type="button" onclick="window.editMasterGrinder(${idx})" class="text-xs px-2 py-1 bg-white border border-gray-300 rounded hover:bg-gray-100 text-gray-700">編集</button>
                    ${masterData.grinders.length > 1 ? `<button type="button" onclick="window.deleteMasterGrinder(${idx})" class="text-xs px-2 py-1 text-red-600 hover:bg-red-50 rounded">削除</button>` : ''}
                </div>
            </div>
        `).join('');
    }

    const renderStringList = (el, list, key, emptyMsg) => {
        if (!el) return;
        el.innerHTML = list.length === 0
            ? `<p class="text-xs text-gray-400 py-4 text-center">${emptyMsg}</p>`
            : list.map((name, idx) => `
                <div class="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-lg border border-gray-200/80 text-xs">
                    <span class="font-medium text-gray-800 truncate pr-2">${escapeHtml(name)}</span>
                    <div class="flex items-center gap-1.5 shrink-0">
                        <button type="button" onclick="window.renameMasterString('${key}', ${idx})" class="text-gray-500 hover:text-blue-600">編集</button>
                        <button type="button" onclick="window.deleteMasterString('${key}', ${idx})" class="text-red-500 hover:text-red-700">削除</button>
                    </div>
                </div>
            `).join('');
    };

    renderStringList(masterRoastersList, masterData.roasters, 'roasters', '登録された販売店はありません');
    renderStringList(masterBeansList, masterData.beans, 'beans', '登録された豆の名前はありません');
    renderStringList(masterBrewersList, masterData.brewers, 'brewers', '登録された抽出者はいません');

    if (masterTemplatesList) {
        masterTemplatesList.innerHTML = masterData.templates.length === 0
            ? `<p class="col-span-full text-xs text-gray-400 py-4 text-center">保存されたテンプレートはありません</p>`
            : masterData.templates.map((tpl, idx) => {
                const d = tpl.data || {};
                const info = [
                    d.roasterName,
                    d.beansName,
                    d.baseAmount ? `${d.baseAmount}${d.inputMode === 'yield' ? 'ml' : 'g'}` : '',
                    d.grinderName ? `${d.grinderName} ${d.grind}` : '',
                    d.temp ? `${d.temp}℃` : ''
                ].filter(Boolean).join(' / ');
                return `
                    <div class="bg-slate-50 border border-gray-200 rounded-xl p-3 flex flex-col justify-between gap-2">
                        <div>
                            <p class="text-sm font-bold text-slate-800">${escapeHtml(tpl.name)}</p>
                            <p class="text-[11px] text-gray-500 mt-1 line-clamp-2">${escapeHtml(info || '設定データ')}</p>
                        </div>
                        <div class="flex justify-end gap-2 pt-2 border-t border-gray-200/70">
                            <button type="button" onclick="window.loadTemplateAndJump('${escapeHtml(tpl.id)}')" class="text-xs px-2.5 py-1 bg-slate-800 text-white rounded hover:bg-slate-700">読込</button>
                            <button type="button" onclick="window.deleteTemplate(${idx})" class="text-xs px-2 py-1 text-red-600 hover:bg-red-50 rounded">削除</button>
                        </div>
                    </div>
                `;
            }).join('');
    }
}

export function initMastersHandlers(state, callbacks) {
    const {
        persistMasterData,
        updateDatalistsAndFilters,
        onDefaultGrinderChanged,
        applyFormSnapshot,
        switchTab
    } = callbacks;

    document.getElementById('settings-default-grinder')?.addEventListener('change', async (e) => {
        state.masterData.settings.defaultGrinder = e.target.value;
        onDefaultGrinderChanged(e.target.value);
        await persistMasterData();
        showToast('標準グラインダを更新しました');
    });

    document.getElementById('btn-add-master-grinder')?.addEventListener('click', async () => {
        const nameEl = document.getElementById('master-grinder-name');
        const minEl = document.getElementById('master-grinder-min');
        const maxEl = document.getElementById('master-grinder-max');
        const stepEl = document.getElementById('master-grinder-step');

        const name = nameEl.value.trim();
        const minClick = parseFloat(minEl.value);
        const maxClick = parseFloat(maxEl.value);
        const step = parseFloat(stepEl.value) || 1;

        if (!name) {
            showToast('グラインダ名を入力してください', true);
            return;
        }
        if (isNaN(minClick) || isNaN(maxClick) || minClick >= maxClick) {
            showToast('最小クリック数は最大クリック数より小さく設定してください', true);
            return;
        }

        const existingIdx = state.masterData.grinders.findIndex(g => g.name === name);
        const item = { name, minClick, maxClick, step };
        if (existingIdx >= 0) {
            state.masterData.grinders[existingIdx] = item;
        } else {
            state.masterData.grinders.push(item);
        }

        nameEl.value = '';
        renderMasterListsUI(state);
        await persistMasterData();
        showToast(`グラインダ「${name}」を保存しました`);
    });

    window.editMasterGrinder = function(idx) {
        const g = state.masterData.grinders[idx];
        if (!g) return;
        const nameEl = document.getElementById('master-grinder-name');
        nameEl.value = g.name;
        document.getElementById('master-grinder-min').value = g.minClick;
        document.getElementById('master-grinder-max').value = g.maxClick;
        document.getElementById('master-grinder-step').value = String(g.step || 1);
        nameEl.focus();
    };

    window.deleteMasterGrinder = async function(idx) {
        if (state.masterData.grinders.length <= 1) return;
        const target = state.masterData.grinders[idx];
        if (!confirm(`グラインダ「${target.name}」を削除しますか？`)) return;
        state.masterData.grinders.splice(idx, 1);
        if (state.selectedGrinderName === target.name) {
            onDefaultGrinderChanged(state.masterData.grinders[0].name);
        }
        renderMasterListsUI(state);
        await persistMasterData();
        showToast('グラインダを削除しました');
    };

    async function addStringMasterItem(key, inputId, label) {
        const inputEl = document.getElementById(inputId);
        const val = inputEl.value.trim();
        if (!val) return;
        if (state.masterData[key].includes(val)) {
            showToast(`「${val}」は既に登録されています`, true);
            return;
        }
        state.masterData[key].push(val);
        inputEl.value = '';
        renderMasterListsUI(state);
        updateDatalistsAndFilters();
        await persistMasterData();
        showToast(`${label}「${val}」を追加しました`);
    }

    document.getElementById('btn-add-master-roaster')?.addEventListener('click', () => addStringMasterItem('roasters', 'master-roaster-input', '販売店'));
    document.getElementById('btn-add-master-bean')?.addEventListener('click', () => addStringMasterItem('beans', 'master-bean-input', '豆の名前'));
    document.getElementById('btn-add-master-brewer')?.addEventListener('click', () => addStringMasterItem('brewers', 'master-brewer-input', '抽出者'));

    window.renameMasterString = async function(key, idx) {
        const oldVal = state.masterData[key][idx];
        const newVal = prompt('新しい名称を入力してください:', oldVal);
        if (!newVal || !newVal.trim() || newVal.trim() === oldVal) return;
        state.masterData[key][idx] = newVal.trim();
        renderMasterListsUI(state);
        updateDatalistsAndFilters();
        await persistMasterData();
        showToast('名称を更新しました');
    };

    window.deleteMasterString = async function(key, idx) {
        const target = state.masterData[key][idx];
        if (!confirm(`「${target}」をマスタから削除しますか？`)) return;
        state.masterData[key].splice(idx, 1);
        renderMasterListsUI(state);
        updateDatalistsAndFilters();
        await persistMasterData();
        showToast('マスタから削除しました');
    };

    window.loadTemplateAndJump = function(tplId) {
        const tpl = state.masterData.templates.find(t => t.id === tplId);
        if (!tpl) return;
        applyFormSnapshot(tpl.data);
        const selectTpl = document.getElementById('select-template-load');
        if (selectTpl) selectTpl.value = tpl.id;
        switchTab('record');
        showToast(`テンプレート「${tpl.name}」を読み込みました`);
    };

    window.deleteTemplate = async function(idx) {
        const target = state.masterData.templates[idx];
        if (!confirm(`テンプレート「${target.name}」を削除しますか？`)) return;
        state.masterData.templates.splice(idx, 1);
        renderMasterListsUI(state);
        await persistMasterData();
        showToast('テンプレートを削除しました');
    };
}

// ==================== 統計ダッシュボード描画 ====================
export function renderStatsDashboard(state) {
    if (!state.currentUser) return;
    const periodVal = document.getElementById('stats-filter-period').value;
    const drinkVal = document.getElementById('stats-filter-drink').value;
    const tempVal = document.getElementById('stats-filter-temp').value;

    const targetCountEl = document.getElementById('stats-target-count');
    const kpiGridEl = document.getElementById('stats-kpi-grid');
    const trendChartEl = document.getElementById('stats-trend-chart');
    const radarChartEl = document.getElementById('stats-radar-chart');
    const avgSumLabelEl = document.getElementById('stats-avg-sum-label');
    const beansTableEl = document.getElementById('stats-beans-table');
    const roastBreakEl = document.getElementById('stats-roast-breakdown');
    const flavorBreakEl = document.getElementById('stats-flavor-breakdown');
    const tempBreakEl = document.getElementById('stats-temp-breakdown');
    const grindBreakEl = document.getElementById('stats-grind-breakdown');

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
        trendChartEl.innerHTML = '';
        radarChartEl.innerHTML = '';
        avgSumLabelEl.textContent = '平均 - / 25点';
        beansTableEl.innerHTML = '';
        roastBreakEl.innerHTML = '';
        flavorBreakEl.innerHTML = '';
        tempBreakEl.innerHTML = '';
        grindBreakEl.innerHTML = '';
        return;
    }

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

    const avgRatings = {};
    RATING_KEYS.forEach(k => {
        avgRatings[k.id] = targetLogs.reduce((acc, l) => acc + (Number(l.ratings?.[k.id]) || 0), 0) / totalCount;
    });
    avgSumLabelEl.textContent = `平均 ${avgRatingSum.toFixed(1)} / 25点`;
    radarChartEl.innerHTML = renderPentagonRadarSVG(avgRatings, 'max-w-[230px]');

    const trendLogs = [...targetLogs]
        .filter(l => l.overallScore !== undefined && l.overallScore !== null && l.overallScore !== '' && !isNaN(Number(l.overallScore)))
        .slice(0, 30)
        .reverse();

    if (trendLogs.length < 2) {
        trendChartEl.innerHTML = `<div class="h-44 flex items-center justify-center text-xs text-gray-400">推移グラフの表示には総合点が記録されたログが2件以上必要です。</div>`;
    } else {
        const W = 560, H = 190, padL = 34, padR = 16, padT = 18, padB = 28;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;

        const scores = trendLogs.map(l => Number(l.overallScore));
        const minS = Math.max(0, Math.floor((Math.min(...scores) - 5) / 5) * 5);
        const maxS = Math.min(100, Math.ceil((Math.max(...scores) + 5) / 5) * 5);
        const rangeS = Math.max(10, maxS - minS);

        const pts = trendLogs.map((l, idx) => {
            const x = padL + (idx / (trendLogs.length - 1)) * plotW;
            const y = padT + plotH - ((Number(l.overallScore) - minS) / rangeS) * plotH;
            const d = l.createdAt ? l.createdAt.toDate() : new Date();
            const label = `${d.getMonth() + 1}/${d.getDate()}`;
            return { x, y, score: Number(l.overallScore), label, name: l.beansName };
        });

        const polylinePts = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
        const areaPts = `${pts[0].x.toFixed(1)},${padT + plotH} ${polylinePts} ${pts[pts.length - 1].x.toFixed(1)},${padT + plotH}`;

        const gridLines = [0, 0.5, 1].map(ratio => {
            const val = Math.round(minS + rangeS * ratio);
            const y = padT + plotH - ratio * plotH;
            return `
                <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#E2E8F0" stroke-dasharray="3 3" />
                <text x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="#94A3B8">${val}</text>
            `;
        }).join('');

        const circles = pts.map((p, idx) => {
            const showX = idx === 0 || idx === pts.length - 1 || idx % Math.ceil(pts.length / 6) === 0;
            return `
                <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="#1E293B" stroke="#FFFFFF" stroke-width="1.5">
                    <title>${escapeHtml(p.label)} ${escapeHtml(p.name)}: ${p.score}点</title>
                </circle>
                ${showX ? `<text x="${p.x.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="9" fill="#64748B">${p.label}</text>` : ''}
            `;
        }).join('');

        trendChartEl.innerHTML = `
            <svg viewBox="0 0 ${W} ${H}" class="w-full min-w-[360px] h-auto select-none">
                ${gridLines}
                <polygon points="${areaPts}" fill="rgba(59, 130, 246, 0.10)" />
                <polyline points="${polylinePts}" fill="none" stroke="#3B82F6" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />
                ${circles}
            </svg>
        `;
    }

    const beanMap = new Map();
    targetLogs.forEach(l => {
        const roaster = (l.roasterName || '').trim();
        const bean = (l.beansName || '名称未設定').trim();
        const key = `${roaster}__${bean}`;
        if (!beanMap.has(key)) {
            beanMap.set(key, { roaster, name: bean, count: 0, overallList: [], sumList: [], temps: [], grinds: [] });
        }
        const item = beanMap.get(key);
        item.count++;
        if (l.overallScore !== undefined && l.overallScore !== null && l.overallScore !== '') {
            item.overallList.push(Number(l.overallScore));
        }
        item.sumList.push(calcRatingSum(l.ratings));
        if (l.temp) item.temps.push(`${l.temp}℃`);
        if (l.grind) item.grinds.push(formatGrindDisplay(l));
    });

    const getModeStr = (arr) => {
        if (!arr.length) return '-';
        const freq = {};
        arr.forEach(v => freq[v] = (freq[v] || 0) + 1);
        return Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0];
    };

    const beanStats = Array.from(beanMap.values())
        .map(b => ({
            ...b,
            avgOverall: b.overallList.length ? (b.overallList.reduce((a, c) => a + c, 0) / b.overallList.length) : null,
            avgSum: b.sumList.reduce((a, c) => a + c, 0) / b.count,
            modeTemp: getModeStr(b.temps),
            modeGrind: getModeStr(b.grinds)
        }))
        .sort((a, b) => (b.avgOverall ?? -1) - (a.avgOverall ?? -1) || b.count - a.count);

    beansTableEl.innerHTML = `
        <table class="w-full text-left border-collapse text-xs">
            <thead>
                <tr class="border-b border-gray-200 text-gray-500">
                    <th class="py-2 pr-2 font-semibold">販売店</th>
                    <th class="py-2 px-2 font-semibold">豆の名前</th>
                    <th class="py-2 px-2 font-semibold text-right">回数</th>
                    <th class="py-2 px-2 font-semibold text-right">平均総合点</th>
                    <th class="py-2 px-2 font-semibold text-right">5項目平均</th>
                    <th class="py-2 pl-3 font-semibold hidden sm:table-cell">最頻設定 (湯温 / 挽目)</th>
                </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
                ${beanStats.map(b => `
                    <tr class="hover:bg-slate-50">
                        <td class="py-2.5 pr-2 text-blue-700 font-medium max-w-[130px] truncate">${escapeHtml(b.roaster || '-')}</td>
                        <td class="py-2.5 px-2 font-semibold text-gray-800 max-w-[180px] truncate">${escapeHtml(b.name)}</td>
                        <td class="py-2.5 px-2 text-right text-gray-600">${b.count}回</td>
                        <td class="py-2.5 px-2 text-right font-bold text-slate-800">${b.avgOverall !== null ? `${b.avgOverall.toFixed(1)}点` : '-'}</td>
                        <td class="py-2.5 px-2 text-right text-amber-800 font-medium">${b.avgSum.toFixed(1)} / 25</td>
                        <td class="py-2.5 pl-3 text-gray-500 hidden sm:table-cell">${escapeHtml(b.modeTemp)} / ${escapeHtml(b.modeGrind)}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;

    function renderBreakdownBars(containerEl, groups) {
        if (groups.length === 0) {
            containerEl.innerHTML = `<p class="text-xs text-gray-400">データがありません。</p>`;
            return;
        }
        containerEl.innerHTML = groups.map(g => {
            const avgO = g.overallList.length ? (g.overallList.reduce((a, b) => a + b, 0) / g.overallList.length) : null;
            const avgS = g.sumList.reduce((a, b) => a + b, 0) / g.count;
            const barWidth = avgO !== null ? Math.min(100, Math.max(5, avgO)) : Math.min(100, Math.round((avgS / 25) * 100));
            return `
                <div>
                    <div class="flex justify-between items-center text-xs mb-1">
                        <span class="font-medium text-gray-700">${escapeHtml(g.label)} <span class="text-gray-400 font-normal">(${g.count}回)</span></span>
                        <span class="text-gray-600">
                            総合: <strong class="text-slate-800">${avgO !== null ? `${avgO.toFixed(1)}点` : '-'}</strong>
                            <span class="text-gray-400 mx-1">|</span>
                            5項目: <strong class="text-amber-800">${avgS.toFixed(1)}</strong>
                        </span>
                    </div>
                    <div class="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div class="h-full bg-slate-700 rounded-full" style="width: ${barWidth}%"></div>
                    </div>
                </div>
            `;
        }).join('');
    }

    function groupLogsBy(logs, keyFn, orderList = null) {
        const map = new Map();
        logs.forEach(l => {
            const label = keyFn(l);
            if (!map.has(label)) {
                map.set(label, { label, count: 0, overallList: [], sumList: [] });
            }
            const g = map.get(label);
            g.count++;
            if (l.overallScore !== undefined && l.overallScore !== null && l.overallScore !== '') {
                g.overallList.push(Number(l.overallScore));
            }
            g.sumList.push(calcRatingSum(l.ratings));
        });
        const arr = Array.from(map.values());
        if (orderList) {
            arr.sort((a, b) => {
                const ia = orderList.indexOf(a.label);
                const ib = orderList.indexOf(b.label);
                return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
            });
        } else {
            arr.sort((a, b) => b.count - a.count);
        }
        return arr;
    }

    renderBreakdownBars(roastBreakEl, groupLogsBy(targetLogs, l => l.roastLevel || '未選択', [...ROAST_LEVEL_OPTIONS, '未選択']));

    const flavorMapLabel = { sweet: '甘味重視 (1投目少なめ)', normal: '通常 (均等)', acidic: '酸味重視 (1投目多め)' };
    renderBreakdownBars(flavorBreakEl, groupLogsBy(targetLogs, l => flavorMapLabel[l.recipe?.flavor || 'normal'] || '通常 (均等)'));

    renderBreakdownBars(
        tempBreakEl,
        groupLogsBy(targetLogs, l => {
            const t = Number(l.temp);
            if (isNaN(t)) return '不明';
            if (t <= 80) return '〜80℃ (低温)';
            if (t <= 85) return '81〜85℃ (中低温)';
            if (t <= 90) return '86〜90℃ (中高温)';
            return '91℃〜 (高温)';
        }, ['〜80℃ (低温)', '81〜85℃ (中低温)', '86〜90℃ (中高温)', '91℃〜 (高温)', '不明'])
    );

    renderBreakdownBars(
        grindBreakEl,
        groupLogsBy(targetLogs, l => {
            const isPowder = l.beanForm === 'powder' || POWDER_GRIND_OPTIONS.includes(String(l.grind));
            if (isPowder) return `粉: ${l.grind || '中挽き'}`;
            const c = Number(l.grind);
            if (isNaN(c)) return `豆: ${l.grind}`;
            if (c <= 14) return '豆: 〜14 click (細かめ)';
            if (c <= 18) return '豆: 15〜18 click (標準)';
            if (c <= 22) return '豆: 19〜22 click (粗め)';
            return '豆: 23 click〜 (極粗)';
        })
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