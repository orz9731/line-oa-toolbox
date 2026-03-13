// ==UserScript==
// @name         LINE OA 快捷工具箱 (V5.4)
// @namespace    http://tampermonkey.net/
// @version      5.4
// @description  快捷連結 + 春季報名 + 試上報名 + 請假 + 補課
// @author       Gemini + Claude
// @match        https://chat.line.biz/*
// @grant        GM_setClipboard
// ==/UserScript==

(function() {
    'use strict';

    const GAS_URL = 'https://script.google.com/macros/s/AKfycbyilY70y9fZ1qbvvqdJH06Jb4ej5sSh9nKRc8iaL-lUSiZsKWXbwz2MFb2dntyPNGye/exec';

    const TRACK_STATUSES = [
        '已報名', '已報名（別班）', '試上取消', '不續上',
        '已追蹤，等待回應', '待追蹤', '尚未試上 / 改期', '活動體驗無須繳費'
    ];

    const ATTENDANCE_STATUSES = ['P', 'A(I)', 'A(V)', 'T', 'S', '-', 'M'];
    const BRANCH_OPTIONS = ['天母分校', '林口分校', '新竹分校'];

    const linkData = [
        { title: "公開團班報名 2026 Spring", url: "https://forms.gle/WpXPDJdbnVDhf5hd8" },
        { title: "trial 2026 Spring", url: "https://forms.gle/p5njMPaJVY4iMeLa8" },
        { title: "寒假課程報名表", url: "https://forms.gle/dvw2xmTQuyM5tSJU6" },
        { title: "trial 2025 Fall", url: "https://tinyurl.com/ascentfall2025trial" },
        { title: "林口分校試上", url: "https://forms.gle/sugWtj6EbTV3SihGA" },
        { title: "新竹分校試上", url: "https://forms.gle/tGKMUFLNDNrfLBrV7" },
        { title: "思躍介紹手冊", url: "https://drive.google.com/file/d/1i4Cxp7B2tjpR1-RJsuUvY4vzdghLaUOi/view?usp=sharing" },
        { title: "Elite 介紹", url: "https://drive.google.com/file/d/1LIYaKCAkCrqj9qqTW3gZQx0bxVcg_Fro/view?usp=drive_link" },
        { title: "課表", url: "https://drive.google.com/file/d/1_m__kDUk96lUwjsiOfIzyP8nku9H2Gqg/view?usp=drive_link" },
        { title: "Google 地圖", url: "https://share.google/bhn3e1qE8k0TagE0h" },
        { title: "Line 好友", url: "https://lin.ee/YZRvBRN" }
    ];

    const S = {
        input: 'width:100%; box-sizing:border-box; padding:6px 8px; font-size:14px; border:1px solid #ddd; border-radius:5px; margin-bottom:6px;',
        label: 'font-size:11px; color:#777; display:block; margin-bottom:2px;',
        btn: (color) => `width:100%; padding:8px; background:${color}; color:white; border:none; border-radius:6px; cursor:pointer; font-size:14px; margin-bottom:6px;`,
        select: 'width:100%; box-sizing:border-box; padding:6px; font-size:14px; border:1px solid #ddd; border-radius:5px; margin-bottom:6px;',
        hr: 'border:none; border-top:1px solid #eee; margin:8px 0;'
    };

    function formatDate(raw) {
        if (!raw) return '';
        const d = new Date(raw);
        if (isNaN(d)) return String(raw);
        return `${d.getFullYear()}/${String(d.getMonth()+1).padStart(2,'0')}/${String(d.getDate()).padStart(2,'0')}`;
    }

    function getDeepElement(selector) {
        let el = document.querySelector(selector);
        if (!el) {
            const all = document.querySelectorAll('*');
            for (let i = 0; i < all.length; i++) {
                if (all[i].shadowRoot) { el = all[i].shadowRoot.querySelector(selector); if (el) return el; }
            }
        }
        return el;
    }

    function insertToLine(text) {
        const textarea = getDeepElement('textarea[part="input"]') || document.querySelector('textarea.input');
        if (textarea) {
            textarea.focus();
            document.execCommand('insertText', false, text);
            textarea.dispatchEvent(new Event('input', { bubbles: true }));
        }
    }

    async function copyToClipboard(text) {
        try { await navigator.clipboard.writeText(text); }
        catch(e) {
            const ta = document.createElement('textarea');
            ta.value = text; document.body.appendChild(ta); ta.select();
            document.execCommand('copy'); document.body.removeChild(ta);
        }
    }

    async function gasGet(params) {
        const qs = Object.entries(params).map(([k,v]) => `${k}=${encodeURIComponent(v)}`).join('&');
        const res = await fetch(`${GAS_URL}?${qs}`, { method: 'GET', redirect: 'follow' });
        return res.json();
    }

    async function gasPost(body) {
        const res = await fetch(GAS_URL, { method: 'POST', redirect: 'follow', body: JSON.stringify(body) });
        return res.json();
    }

    // =============================================
    // 建立 panel（可調整大小）
    // =============================================
    const panel = document.createElement('div');
    panel.style.cssText = `
        position: fixed;
        top: 60px;
        right: 20px;
        z-index: 9999;
        width: 260px;
        min-width: 220px;
        max-width: 480px;
        min-height: 120px;
        background: white;
        border: 2px solid #00B900;
        border-radius: 12px;
        box-shadow: 0 4px 15px rgba(0,0,0,0.2);
        font-family: sans-serif;
        user-select: none;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        resize: both;
    `;

    const header = document.createElement('div');
    header.style.cssText = `
        background: #00B900;
        color: white;
        padding: 8px 10px;
        cursor: move;
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-radius: 9px 9px 0 0;
        flex-shrink: 0;
    `;
    header.innerHTML = '<span style="font-size:15px; font-weight:bold;">🔗 快捷工具箱</span>';

    const btnGroup = document.createElement('div');
    btnGroup.style.cssText = 'display:flex; gap:4px; align-items:center;';

    const opacityBtn = document.createElement('span');
    opacityBtn.innerText = '👁'; opacityBtn.title = '調整透明度';
    opacityBtn.style.cssText = 'cursor:pointer; padding:0 4px; font-size:13px;';
    let opacityLevel = 1;
    opacityBtn.onclick = (e) => {
        e.stopPropagation();
        const levels = [1, 0.85, 0.6, 0.35];
        opacityLevel = levels[(levels.indexOf(opacityLevel) + 1) % levels.length];
        panel.style.opacity = opacityLevel;
    };
    btnGroup.appendChild(opacityBtn);

    const linkToggleBtn = document.createElement('span');
    linkToggleBtn.innerText = '🔗'; linkToggleBtn.title = '展開/收合連結';
    linkToggleBtn.style.cssText = 'cursor:pointer; padding:0 4px; font-size:13px;';
    let linkCollapsed = false;
    linkToggleBtn.onclick = (e) => {
        e.stopPropagation();
        linkCollapsed = !linkCollapsed;
        contentBody.style.display = linkCollapsed ? 'none' : 'block';
        linkToggleBtn.style.opacity = linkCollapsed ? '0.4' : '1';
    };
    btnGroup.appendChild(linkToggleBtn);

    const toggleBtn = document.createElement('span');
    toggleBtn.innerText = '−';
    toggleBtn.style.cssText = 'cursor: pointer; padding: 0 5px; font-weight: bold; font-size:15px;';
    btnGroup.appendChild(toggleBtn);

    header.appendChild(btnGroup);
    panel.appendChild(header);

    const scrollWrap = document.createElement('div');
    scrollWrap.style.cssText = `
        flex: 1;
        overflow-y: auto;
        overflow-x: hidden;
        min-height: 0;
    `;

    const contentBody = document.createElement('div');
    contentBody.style.cssText = 'padding: 10px;';
    linkData.forEach(item => {
        const btn = document.createElement('div');
        btn.innerText = item.title;
        btn.style.cssText = 'margin-bottom: 6px; padding: 8px; background: #f9f9f9; border: 1px solid #ddd; border-radius: 6px; cursor: pointer; font-size: 14px;';
        btn.onmouseover = () => btn.style.background = '#e8f5e9';
        btn.onmouseout = () => btn.style.background = '#f9f9f9';
        btn.onclick = () => insertToLine(`${item.title} 🔗 ${item.url}`);
        contentBody.appendChild(btn);
    });
    scrollWrap.appendChild(contentBody);

    const mainArea = document.createElement('div');
    mainArea.style.cssText = 'border-top: 2px solid #00B900;';
    scrollWrap.appendChild(mainArea);

    panel.appendChild(scrollWrap);
    document.body.appendChild(panel);

    // =============================================
    // 狀態變數
    // =============================================
    let currentForm = null;
    let selectedStudent = null;
    let trialCourseOptions = [];

    function renderMain(html) { mainArea.innerHTML = html; }

    function showFeedback(msg, color='green') {
        const fb = mainArea.querySelector('#tm-feedback');
        if (!fb) return;
        fb.style.color = color;
        fb.textContent = msg;
        fb.style.display = 'block';
        setTimeout(() => fb.style.display = 'none', 2500);
    }

    // =============================================
    // 畫面1：表單選擇
    // =============================================
    function renderFormSelect() {
        renderMain(`
            <div style="padding:12px;">
                <div style="font-size:14px; font-weight:bold; color:#00B900; margin-bottom:10px;">📋 選擇表單</div>
                <button id="tm-btn-spring" style="${S.btn('#00B900')}">🌸 春季報名表單</button>
                <button id="tm-btn-trial" style="${S.btn('#1a73e8')}">🧪 試上報名表單</button>
            </div>
        `);
        mainArea.querySelector('#tm-btn-spring').onclick = () => { currentForm='spring'; renderSearchPage(); };
        mainArea.querySelector('#tm-btn-trial').onclick = () => { currentForm='trial'; renderSearchPage(); };
    }

    // =============================================
    // 畫面2：搜尋頁
    // =============================================
    function renderSearchPage() {
        const label = currentForm === 'spring' ? '🌸 春季報名' : '🧪 試上報名';
        const color = currentForm === 'spring' ? '#00B900' : '#1a73e8';
        renderMain(`
            <div style="padding:10px;">
                <div style="display:flex; align-items:center; gap:6px; margin-bottom:10px;">
                    <button id="tm-back" style="background:none; border:1px solid #ccc; border-radius:5px; cursor:pointer; font-size:13px; padding:3px 8px; color:#555;">← 返回</button>
                    <span style="font-size:14px; font-weight:bold; color:${color};">${label}</span>
                </div>
                <div style="position:relative;">
                    <input id="tm-search-name" type="text" placeholder="輸入學生姓名..." autocomplete="off" style="${S.input}"/>
                    <div id="tm-dropdown" style="display:none; position:absolute; top:100%; left:0; right:0; background:white; border:1px solid #ccc; border-radius:0 0 6px 6px; box-shadow:0 4px 8px rgba(0,0,0,0.15); z-index:10001; max-height:200px; overflow-y:auto;"></div>
                </div>
                <div id="tm-student-area"></div>
            </div>
        `);

        mainArea.querySelector('#tm-back').onclick = renderFormSelect;

        let searchTimer = null;
        const searchInput = mainArea.querySelector('#tm-search-name');
        const dropdown = mainArea.querySelector('#tm-dropdown');

        searchInput.addEventListener('input', () => {
            clearTimeout(searchTimer);
            const name = searchInput.value.trim();
            if (!name) { dropdown.style.display='none'; return; }
            searchTimer = setTimeout(async () => {
                dropdown.innerHTML = `<div style="padding:10px; font-size:13px; color:#999; text-align:center;">⏳ 搜尋中...</div>`;
                dropdown.style.display = 'block';
                try {
                    const results = await gasGet({ action:'search', formType:currentForm, name });
                    renderDropdown(results, dropdown, searchInput);
                } catch(e) {
                    dropdown.innerHTML = `<div style="padding:8px; font-size:13px; color:red;">搜尋失敗：${e.message}</div>`;
                }
            }, 300);
        });

        function handleOutsideClick(e) {
            const dd = document.getElementById('tm-dropdown');
            if (!dd) { document.removeEventListener('click', handleOutsideClick); return; }
            if (!panel.contains(e.target)) dd.style.display = 'none';
        }
        document.removeEventListener('click', handleOutsideClick);
        document.addEventListener('click', handleOutsideClick);
    }

    function renderDropdown(students, dropdown, searchInput) {
        if (!Array.isArray(students) || !students.length) {
            dropdown.innerHTML = `<div style="padding:8px; font-size:13px; color:#999;">找不到學生</div>`;
            dropdown.style.display = 'block';
            return;
        }
        dropdown.innerHTML = students.map((s, idx) => `
            <div data-idx="${idx}" style="padding:8px 10px; cursor:pointer; font-size:13px; border-bottom:1px solid #f0f0f0; background:white;">
                <div style="font-weight:bold;">${s.name}</div>
                <div style="color:${s.paid ? '#2e7d32' : '#999'}; font-size:12px;">
                    ${s.paid ? '✅ 已繳費' : '⏳ 未繳費'}
                    ${s.last5 ? ` ｜ 後五碼: ${s.last5}` : ''}
                    ${currentForm==='trial' && s.trackStatus ? ` ｜ ${s.trackStatus}` : ''}
                </div>
            </div>
        `).join('');
        dropdown.querySelectorAll('[data-idx]').forEach(div => {
            div.onmouseover = () => div.style.background = '#f1f8f1';
            div.onmouseout = () => div.style.background = 'white';
            div.onclick = () => {
                selectedStudent = students[parseInt(div.getAttribute('data-idx'))];
                searchInput.value = selectedStudent.name;
                dropdown.style.display = 'none';
                currentForm === 'spring' ? renderSpringCard() : renderTrialCard();
            };
        });
        dropdown.style.display = 'block';
    }

    // =============================================
    // Spring 學生卡
    // =============================================
    function renderSpringCard() {
        const s = selectedStudent;
        const area = mainArea.querySelector('#tm-student-area');
        area.innerHTML = `
            <div style="background:#f0fff0; border:1px solid #00B900; border-radius:6px 6px 0 0; padding:8px; font-size:13px;">
                <div style="font-weight:bold; font-size:15px;">👤 ${s.name}</div>
                <div style="color:${s.paid?'#2e7d32':'#888'};">
                    ${s.paid?'✅ 已繳費':'⏳ 未繳費'}
                    ${s.last5?` ｜ 後五碼：${s.last5}`:''}
                    ${s.payDate?`<br>📅 ${formatDate(s.payDate)}`:''}
                </div>
            </div>
            <div style="border:1px solid #00B900; border-top:none; border-radius:0 0 6px 6px; padding:8px; margin-bottom:8px;">
                <label style="${S.label}">後五碼</label>
                <input id="tm-last5" type="text" maxlength="5" placeholder="12345" value="${s.last5||''}" style="${S.input}"/>
                <label style="${S.label}">匯款日期</label>
                <input id="tm-pay-date" type="date" style="${S.input}"/>
                <button id="tm-submit-pay" style="${S.btn('#1a73e8')}">✅ 確認繳費</button>
                <button id="tm-copy-slip" style="${S.btn('#ff9800')}">📋 複製繳費單</button>
                <hr style="${S.hr}"/>
                <button id="tm-btn-absence" style="${S.btn('#e53935')}">🙋 學生請假</button>
                <button id="tm-btn-makeup" style="${S.btn('#7b1fa2')}">📚 補課登錄</button>
                <div id="tm-feedback" style="font-size:13px; text-align:center; margin-top:4px; display:none;"></div>
            </div>
        `;
        area.querySelector('#tm-pay-date').valueAsDate = new Date();
        area.querySelector('#tm-submit-pay').onclick = () => submitSpringPayment();
        area.querySelector('#tm-copy-slip').onclick = () => {
            if (!s.paymentSlip) { showFeedback('無繳費單資料','red'); return; }
            copyToClipboard(s.paymentSlip); showFeedback('📋 已複製！');
        };
        area.querySelector('#tm-btn-absence').onclick = () => renderAbsenceForm();
        area.querySelector('#tm-btn-makeup').onclick = () => renderMakeupForm();
    }

    async function submitSpringPayment() {
        const last5 = mainArea.querySelector('#tm-last5').value.trim();
        const payDate = mainArea.querySelector('#tm-pay-date').value;
        const btn = mainArea.querySelector('#tm-submit-pay');
        if (last5.length!==5) { alert('請輸入正確的後五碼（5位數）'); return; }
        btn.innerText='⏳ 更新中...'; btn.disabled=true;
        try {
            const r = await gasPost({ action:'update', formType:'spring', field:'payment', row:selectedStudent.row, paid:true, last5, payDate });
            if (r.success) { btn.innerText='✅ 已更新！'; showFeedback('✅ 繳費資料已同步'); }
            else { alert('更新失敗'); btn.innerText='✅ 確認繳費'; btn.disabled=false; }
        } catch(e) { alert('更新失敗: ' + e.message); btn.innerText='✅ 確認繳費'; btn.disabled=false; }
    }

    // =============================================
    // 請假功能（課程 = 學生自己的報名課程）
    // =============================================
    async function renderAbsenceForm() {
        const area = mainArea.querySelector('#tm-student-area');
        area.innerHTML = `<div style="padding:10px; font-size:13px; color:#999; text-align:center;">⏳ 載入課程清單...</div>`;

        let studentCourses = [];
        try {
            studentCourses = await gasGet({ action:'getStudentCourses', studentName: selectedStudent.name });
        } catch(e) {
            area.innerHTML = `<div style="color:red; font-size:13px; padding:8px;">載入失敗：${e.message}</div>`; return;
        }

        if (!Array.isArray(studentCourses) || !studentCourses.length) {
            area.innerHTML = `
                <div style="color:orange; font-size:13px; padding:8px;">找不到此學生的報名課程</div>
                <div style="padding:0 8px 8px;"><button id="tm-abs-back-empty" style="${S.btn('#888')}">← 返回</button></div>`;
            area.querySelector('#tm-abs-back-empty').onclick = renderSpringCard;
            return;
        }

        const courseOptions = studentCourses.map(c => `<option value="${c}">${c}</option>`).join('');
        const statusOptions = ATTENDANCE_STATUSES.map(s => `<option value="${s}">${s}</option>`).join('');

        area.innerHTML = `
            <div style="border:1px solid #e53935; border-radius:6px; padding:8px; margin-bottom:6px;">
                <div style="font-size:15px; font-weight:bold; color:#e53935; margin-bottom:8px;">🙋 ${selectedStudent.name} - 請假</div>
                <label style="${S.label}">請假課程</label>
                <select id="tm-abs-course" style="${S.select}">
                    <option value="">-- 選擇課程 --</option>
                    ${courseOptions}
                </select>
                <label style="${S.label}">請假日期</label>
                <select id="tm-abs-date" style="${S.select}">
                    <option value="">-- 先選課程 --</option>
                </select>
                <label style="${S.label}">出席狀態</label>
                <select id="tm-abs-status" style="${S.select}">${statusOptions}</select>
                <div style="display:flex; gap:6px;">
                    <button id="tm-abs-submit" style="${S.btn('#e53935')}">✅ 送出</button>
                    <button id="tm-abs-back" style="flex:1; padding:8px; background:#f5f5f5; border:1px solid #ccc; border-radius:6px; cursor:pointer; font-size:14px; margin-bottom:6px;">返回</button>
                </div>
                <div id="tm-feedback" style="font-size:13px; text-align:center; margin-top:4px; display:none;"></div>
            </div>
        `;

        area.querySelector('#tm-abs-course').onchange = async function() {
            const dateSelect = area.querySelector('#tm-abs-date');
            if (!this.value) { dateSelect.innerHTML = `<option value="">-- 先選課程 --</option>`; return; }
            dateSelect.innerHTML = `<option>⏳ 載入中...</option>`;
            try {
                const dates = await gasGet({ action:'getCourseDates', courseId: this.value });
                if (!Array.isArray(dates) || !dates.length) {
                    dateSelect.innerHTML = `<option value="">找不到日期資料</option>`; return;
                }
                dateSelect.innerHTML = `<option value="">-- 選擇日期 --</option>` +
                    dates.map(d => `<option value="${d.display}">${d.display}</option>`).join('');
            } catch(e) { dateSelect.innerHTML = `<option>載入失敗</option>`; }
        };

        area.querySelector('#tm-abs-submit').onclick = async () => {
            const courseId = area.querySelector('#tm-abs-course').value;
            const dateStr = area.querySelector('#tm-abs-date').value;
            const status = area.querySelector('#tm-abs-status').value;
            if (!courseId || !dateStr) { alert('請選擇課程和日期'); return; }
            const btn = area.querySelector('#tm-abs-submit');
            btn.innerText='⏳ 更新中...'; btn.disabled=true;
            try {
                const r = await gasPost({ action:'updateAttendance', courseId, studentName:selectedStudent.name, dateStr, status });
                if (r.success) { showFeedback(`✅ 已更新為 ${status}`); btn.innerText='✅ 已送出'; }
                else { showFeedback('❌ ' + (r.error||'找不到資料'), 'red'); btn.innerText='✅ 送出'; btn.disabled=false; }
            } catch(e) { alert('送出失敗: ' + e.message); btn.innerText='✅ 送出'; btn.disabled=false; }
        };

        area.querySelector('#tm-abs-back').onclick = renderSpringCard;
    }

    // =============================================
    // 補課功能
    // 請假課程 = 學生自己的報名課程
    // 補課課程 = 全部課程清單（Course Info C46:C71）
    // =============================================
    async function renderMakeupForm() {
        const area = mainArea.querySelector('#tm-student-area');
        area.innerHTML = `<div style="padding:10px; font-size:13px; color:#999; text-align:center;">⏳ 載入課程清單...</div>`;

        let studentCourses = [];
        let allCourses = [];
        try {
            [studentCourses, allCourses] = await Promise.all([
                gasGet({ action:'getStudentCourses', studentName: selectedStudent.name }),
                gasGet({ action:'getAllCourses' })
            ]);
        } catch(e) {
            area.innerHTML = `<div style="color:red; font-size:13px; padding:8px;">載入失敗：${e.message}</div>`; return;
        }

        if (!Array.isArray(studentCourses)) studentCourses = [];
        if (!Array.isArray(allCourses)) allCourses = [];

        // 請假課程：學生自己的課程
        const absCourseOptions = studentCourses.length
            ? studentCourses.map(c => `<option value="${c}">${c}</option>`).join('') : '';

        // 補課課程：全部課程清單
        const makeupCourseOptions = allCourses.length
            ? allCourses.map(c => `<option value="${c}">${c}</option>`).join('') : '';

        const branchOptions = BRANCH_OPTIONS.map(b => `<option value="${b}">${b}</option>`).join('');

        area.innerHTML = `
            <div style="border:1px solid #7b1fa2; border-radius:6px; padding:8px; margin-bottom:6px;">
                <div style="font-size:15px; font-weight:bold; color:#7b1fa2; margin-bottom:8px;">📚 ${selectedStudent.name} - 補課</div>

                <div style="font-size:12px; color:#888; background:#f9f0ff; padding:6px; border-radius:4px; margin-bottom:8px;">選填：有請假記錄可一併更新狀態為 M</div>

                <label style="${S.label}">原分校（選填）</label>
                <select id="tm-mu-branch" style="${S.select}">
                    <option value="">-- 略過 --</option>
                    ${branchOptions}
                </select>

                <label style="${S.label}">請假課程（選填）</label>
                <select id="tm-mu-abs-course" style="${S.select}">
                    <option value="">-- 略過 --</option>
                    ${absCourseOptions}
                </select>

                <label style="${S.label}">請假日期（選填）</label>
                <select id="tm-mu-abs-date" style="${S.select}">
                    <option value="">-- 先選請假課程 --</option>
                </select>

                <hr style="${S.hr}"/>
                <div style="font-size:12px; color:#888; background:#f3e5f5; padding:6px; border-radius:4px; margin-bottom:8px;">必填</div>

                <label style="${S.label}">補課課程 *</label>
                <select id="tm-mu-makeup-course" style="${S.select}">
                    <option value="">-- 選擇補課課程 --</option>
                    ${makeupCourseOptions}
                </select>

                <label style="${S.label}">補課日期 *</label>
                <select id="tm-mu-makeup-date" style="${S.select}">
                    <option value="">-- 先選補課課程 --</option>
                </select>

                <div style="display:flex; gap:6px;">
                    <button id="tm-mu-submit" style="${S.btn('#7b1fa2')}">✅ 送出</button>
                    <button id="tm-mu-back" style="flex:1; padding:8px; background:#f5f5f5; border:1px solid #ccc; border-radius:6px; cursor:pointer; font-size:14px; margin-bottom:6px;">返回</button>
                </div>
                <div id="tm-feedback" style="font-size:13px; text-align:center; margin-top:4px; display:none;"></div>
            </div>
        `;

        area.querySelector('#tm-mu-abs-course').onchange = async function() {
            if (!this.value) { area.querySelector('#tm-mu-abs-date').innerHTML = `<option value="">-- 先選請假課程 --</option>`; return; }
            const dateSelect = area.querySelector('#tm-mu-abs-date');
            dateSelect.innerHTML = `<option>⏳ 載入中...</option>`;
            const dates = await gasGet({ action:'getCourseDates', courseId: this.value });
            dateSelect.innerHTML = `<option value="">-- 選擇日期 --</option>` +
                (Array.isArray(dates) ? dates.map(d => `<option value="${d.display}">${d.display}</option>`).join('') : '');
        };

        area.querySelector('#tm-mu-makeup-course').onchange = async function() {
            if (!this.value) { area.querySelector('#tm-mu-makeup-date').innerHTML = `<option value="">-- 先選補課課程 --</option>`; return; }
            const dateSelect = area.querySelector('#tm-mu-makeup-date');
            dateSelect.innerHTML = `<option>⏳ 載入中...</option>`;
            const dates = await gasGet({ action:'getCourseDates', courseId: this.value });
            dateSelect.innerHTML = `<option value="">-- 選擇日期 --</option>` +
                (Array.isArray(dates) ? dates.map(d => `<option value="${d.display}">${d.display}</option>`).join('') : '');
        };

        area.querySelector('#tm-mu-submit').onclick = async () => {
            const homeBranch = area.querySelector('#tm-mu-branch').value;
            const absenceCourse = area.querySelector('#tm-mu-abs-course').value;
            const absenceDate = area.querySelector('#tm-mu-abs-date').value;
            const makeupCourse = area.querySelector('#tm-mu-makeup-course').value;
            const makeupDate = area.querySelector('#tm-mu-makeup-date').value;
            if (!makeupCourse || !makeupDate) { alert('請填寫補課課程和補課日期'); return; }
            const btn = area.querySelector('#tm-mu-submit');
            btn.innerText='⏳ 送出中...'; btn.disabled=true;
            try {
                const r = await gasPost({ action:'addMakeup', studentName:selectedStudent.name, homeBranch, absenceCourse, absenceDate, makeupCourse, makeupDate });
                if (r.success) { btn.innerText='✅ 已送出！'; showFeedback(`✅ 補課記錄已新增（第 ${r.row} 列）`); }
                else { showFeedback('❌ ' + (r.error||'送出失敗'), 'red'); btn.innerText='✅ 送出'; btn.disabled=false; }
            } catch(e) { alert('送出失敗: ' + e.message); btn.innerText='✅ 送出'; btn.disabled=false; }
        };

        area.querySelector('#tm-mu-back').onclick = renderSpringCard;
    }

    // =============================================
    // Trial 學生卡
    // =============================================
    async function renderTrialCard() {
        const s = selectedStudent;
        const area = mainArea.querySelector('#tm-student-area');
        area.innerHTML = `<div style="padding:10px; font-size:13px; color:#999; text-align:center;">⏳ 載入課程選項...</div>`;

        try { trialCourseOptions = await gasGet({ action:'getTrialCourseOptions' }); }
        catch(e) { trialCourseOptions = []; }
        if (!Array.isArray(trialCourseOptions)) trialCourseOptions = [];

        const courseOpts = (currentVal) => {
            const opts = ['<option value="">-- 略過 --</option>'];
            trialCourseOptions.forEach(c => {
                opts.push(`<option value="${c}" ${c===currentVal?'selected':''}>${c}</option>`);
            });
            if (currentVal && !trialCourseOptions.includes(currentVal)) {
                opts.push(`<option value="${currentVal}" selected>${currentVal}</option>`);
            }
            return opts.join('');
        };

        const statusOpts = TRACK_STATUSES.map(st =>
            `<option value="${st}" ${s.trackStatus===st?'selected':''}>${st}</option>`
        ).join('');

        const dateVal = (raw) => {
            if (!raw) return '';
            try { const d = new Date(raw); if (isNaN(d)) return ''; return d.toISOString().split('T')[0]; }
            catch(e) { return ''; }
        };

        area.innerHTML = `
            <div style="background:#f0f4ff; border:1px solid #1a73e8; border-radius:6px 6px 0 0; padding:8px; font-size:13px;">
                <div style="font-weight:bold; font-size:15px;">👤 ${s.name}</div>
                <div style="color:${s.paid?'#2e7d32':'#888'};">
                    ${s.paid?'✅ 已繳費':'⏳ 未繳費'}
                    ${s.last5?` ｜ 後五碼：${s.last5}`:''}
                    ${s.payDate?`<br>📅 ${formatDate(s.payDate)}`:''}
                    ${s.trackStatus?`<br>📌 ${s.trackStatus}`:''}
                </div>
            </div>
            <div style="border:1px solid #1a73e8; border-top:none; border-radius:0 0 6px 6px; padding:8px; margin-bottom:6px;">

                <label style="${S.label}">後五碼</label>
                <input id="tm-last5" type="text" maxlength="5" value="${s.last5||''}" placeholder="12345" style="${S.input}"/>
                <label style="${S.label}">匯款日期</label>
                <input id="tm-pay-date" type="date" style="${S.input}"/>
                <button id="tm-submit-pay" style="${S.btn('#1a73e8')}">✅ 確認繳費</button>

                <hr style="${S.hr}"/>

                <label style="${S.label}">試上日期 1（AC）</label>
                <input id="tm-trial-date1" type="date" value="${dateVal(s.trialDate1)}" style="${S.input}"/>
                <label style="${S.label}">邏輯辯論課程 1（AD）</label>
                <select id="tm-course-ad" style="${S.select}">${courseOpts(s.courseLogicDebate)}</select>
                <label style="${S.label}">寫作課程 1（AE）</label>
                <select id="tm-course-ae" style="${S.select}">${courseOpts(s.courseWriting)}</select>

                <label style="${S.label}">試上日期 2（AF）</label>
                <input id="tm-trial-date2" type="date" value="${dateVal(s.trialDate2)}" style="${S.input}"/>
                <label style="${S.label}">邏輯辯論課程 2（AG）</label>
                <select id="tm-course-ag" style="${S.select}">${courseOpts(s.courseLogicDebate2)}</select>
                <label style="${S.label}">寫作課程 2（AH）</label>
                <select id="tm-course-ah" style="${S.select}">${courseOpts(s.courseWriting2)}</select>

                <button id="tm-save-trial-info" style="${S.btn('#0d47a1')}">💾 儲存試上資訊</button>

                <hr style="${S.hr}"/>

                <label style="${S.label}">📌 追蹤狀態</label>
                <select id="tm-track-status" style="${S.select}">
                    <option value="">-- 選擇狀態 --</option>
                    ${statusOpts}
                </select>
                <button id="tm-save-status" style="${S.btn('#9c27b0')}">💾 儲存追蹤狀態</button>

                <hr style="${S.hr}"/>

                <button id="tm-copy-slip" style="${S.btn('#ff9800')}">📋 複製繳費單訊息</button>
                <button id="tm-copy-feedback-msg" style="${S.btn('#00897b')}">💬 複製回饋訊息</button>
                <div id="tm-feedback" style="font-size:13px; text-align:center; margin-top:4px; display:none;"></div>
            </div>
        `;

        area.querySelector('#tm-pay-date').valueAsDate = new Date();

        area.querySelector('#tm-submit-pay').onclick = async () => {
            const last5 = area.querySelector('#tm-last5').value.trim();
            const payDate = area.querySelector('#tm-pay-date').value;
            const btn = area.querySelector('#tm-submit-pay');
            if (last5.length!==5) { alert('請輸入正確的後五碼（5位數）'); return; }
            btn.innerText='⏳ 更新中...'; btn.disabled=true;
            try {
                const r = await gasPost({ action:'update', formType:'trial', field:'payment', row:s.row, paid:true, last5, payDate });
                if (r.success) { btn.innerText='✅ 已更新！'; showFeedback('✅ 繳費資料已同步'); }
                else { alert('更新失敗'); btn.innerText='✅ 確認繳費'; btn.disabled=false; }
            } catch(e) { alert('更新失敗: ' + e.message); btn.innerText='✅ 確認繳費'; btn.disabled=false; }
        };

        area.querySelector('#tm-save-trial-info').onclick = async () => {
            const btn = area.querySelector('#tm-save-trial-info');
            btn.innerText='⏳ 儲存中...'; btn.disabled=true;
            try {
                const r = await gasPost({
                    action:'update', formType:'trial', field:'trialInfo', row:s.row,
                    trialDate1: area.querySelector('#tm-trial-date1').value,
                    trialDate2: area.querySelector('#tm-trial-date2').value,
                    courseLogicDebate: area.querySelector('#tm-course-ad').value,
                    courseWriting: area.querySelector('#tm-course-ae').value,
                    courseLogicDebate2: area.querySelector('#tm-course-ag').value,
                    courseWriting2: area.querySelector('#tm-course-ah').value
                });
                if (r.success) { btn.innerText='✅ 已儲存！'; showFeedback('✅ 試上資訊已更新'); }
                else { alert('儲存失敗'); btn.innerText='💾 儲存試上資訊'; btn.disabled=false; }
            } catch(e) { alert('儲存失敗: ' + e.message); btn.innerText='💾 儲存試上資訊'; btn.disabled=false; }
        };

        area.querySelector('#tm-save-status').onclick = async () => {
            const status = area.querySelector('#tm-track-status').value;
            if (!status) { alert('請選擇追蹤狀態'); return; }
            const btn = area.querySelector('#tm-save-status');
            btn.innerText='⏳ 儲存中...'; btn.disabled=true;
            try {
                const r = await gasPost({ action:'update', formType:'trial', field:'trackStatus', row:s.row, status });
                if (r.success) { btn.innerText='💾 已儲存！'; showFeedback(`📌 狀態：${status}`); }
                else { alert('儲存失敗'); btn.innerText='💾 儲存追蹤狀態'; btn.disabled=false; }
            } catch(e) { alert('儲存失敗: ' + e.message); btn.innerText='💾 儲存追蹤狀態'; btn.disabled=false; }
        };

        area.querySelector('#tm-copy-slip').onclick = async () => {
            if (!s.paymentSlip) { alert('BB欄無繳費單資料'); return; }
            await copyToClipboard(s.paymentSlip);
            showFeedback('📋 已複製！');
            const confirmed = confirm('是否已通知家長繳費？\n（確定 → BC欄打勾）');
            if (confirmed) {
                await gasPost({ action:'update', formType:'trial', field:'notified', row:s.row });
                showFeedback('📋 已複製 ＋ BC欄已打勾');
            }
        };

        area.querySelector('#tm-copy-feedback-msg').onclick = async () => {
            if (!s.feedbackMsg) { alert('BJ欄無回饋訊息資料'); return; }
            await copyToClipboard(s.feedbackMsg);
            showFeedback('💬 回饋訊息已複製！');
        };
    }

    // =============================================
    // 折疊
    // =============================================
    let isCollapsed = false;
    toggleBtn.onclick = (e) => {
        e.stopPropagation();
        isCollapsed = !isCollapsed;
        scrollWrap.style.display = isCollapsed ? 'none' : 'flex';
        toggleBtn.innerText = isCollapsed ? '+' : '−';
        if (isCollapsed) {
            panel.style.resize = 'none';
            panel.style.width = '160px';
        } else {
            panel.style.resize = 'both';
            panel.style.width = '260px';
        }
    };

    // =============================================
    // 拖曳
    // =============================================
    let isDragging = false;
    let dragOffset = { x: 0, y: 0 };

    header.addEventListener('mousedown', (e) => {
        if (btnGroup.contains(e.target)) return;
        isDragging = true;
        dragOffset.x = e.clientX - panel.getBoundingClientRect().left;
        dragOffset.y = e.clientY - panel.getBoundingClientRect().top;
        header.style.background = '#008e00';
        e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        panel.style.left = (e.clientX - dragOffset.x) + 'px';
        panel.style.top = (e.clientY - dragOffset.y) + 'px';
        panel.style.right = 'auto';
    });

    document.addEventListener('mouseup', () => {
        isDragging = false;
        header.style.background = '#00B900';
    });

    // 初始化
    renderFormSelect();

})();
