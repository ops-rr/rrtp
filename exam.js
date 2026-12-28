/* RR AI Training Platform — V3 DMS 考題測驗：組卷發佈、講師看作答與足跡、給分、公布；專員的測驗卡片與入口
 * 測驗管理的列表在 app.js；這裡是新增測驗（newForm）、常用名單（rosters）
 * 單場：#/xsession/X001（講師）；專員作答：#/x/X001；專員的「我的測驗」在 app.js，資料用 x_mine
 * 作答畫面、足跡卡由 cases.js 提供（RRQP_CASES.take / footprint）；資料一律走 db.js 的 x_* 動作。
 */
(() => {
  'use strict';

  let X = null;
  const UI = window.RRQP_UI, { U, dt, dtFull, dtH, range, rangeH, keep } = UI;     // 日期、記住篩選、標題列這些共用的在 ui.js（2026-12-24）
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = UI.esc;
  const L = (n) => (n && typeof n === 'object' ? n.zh || n.en || '' : String(n || ''));
  const p2 = (n) => String(n).padStart(2, '0');
  const fmtDT = dtFull;      // 只給 CSV 用
  const toLocal = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const xLink = (id) => location.origin + location.pathname + '#/x/' + id;
  const REFRESH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>';   // 和 app.js 同一個圖示
  // 專員看得到的字跟右上角「中文／EN」切換（2026-11-21 BPO）；中文、英文寫在同一處：U(中文, 英文)
  // 清單項目（缺考原因）依語言顯示名稱：英文介面有填英文就用英文，沒填用中文（2026-12-15）
  const nmOf = (x) => (x ? (document.documentElement.lang === 'en' && x.en ? x.en : x.name) : '');
  const MODE = (s) => (s.mode === 'practice' ? (s.review === 'unified' ? U('練習・統一檢討', 'Practice · reviewed together') : U('練習・隨時檢討', 'Practice · instant review')) : U('考試', 'Exam'));
  const STATE_ZH = { scheduled: '尚未開始', open: '進行中', closed: '已結束', released: '成績已公布' };
  const STATE_EN = { scheduled: 'Not started', open: 'Open', closed: 'Closed', released: 'Results released' };
  const ATT_ZH = { not_started: '未開始', in_progress: '作答中', submitted: '已交卷', expired: '逾時未交' };
  const ATT_EN = { not_started: 'Not started', in_progress: 'In progress', submitted: 'Submitted', expired: 'Expired' };
  const stChip = (st) => `<span class="chip ${st === 'open' ? 'ok' : st === 'scheduled' ? 'info' : st === 'released' ? 'brand' : ''}">${U(STATE_ZH, STATE_EN)[st] || esc(st)}</span>`;
  const atChip = (a) => `<span class="chip ${a.status === 'submitted' ? 'ok' : a.status === 'in_progress' ? 'info' : a.status === 'expired' ? 'warn' : ''}">${U(ATT_ZH, ATT_EN)[a.status] || esc(a.status)}${a.autoSubmitted ? U('・自動交卷', ' · auto-submitted') : ''}</span>`;

  // ═════════════════════════════ BPO 標註的測驗管理（2026-12-22 Chris） ═════════════════════════════
  // 只列組別有 BPO、已公布成績的 DMS 考題測驗；點進去標缺考原因、錯誤註記
  async function tagSessions(ctx) {
    X = ctx;
    const main = X.shell('sessions', `<div class="row"><h1>${U('測驗管理', 'Quizzes')}</h1></div>
      <div class="small muted">${U('這裡只有組別有 BPO、已公布成績的測驗。點進去可以標註缺考原因和錯誤註記。', 'Only released quizzes in the BPO group are listed. Open one to mark absences and error notes.')}</div>
      <div class="card scroll-x" id="xList"><div class="empty-state"><span class="spin"></span></div></div>`);
    let d;
    try { d = await X.api('x_tagList'); } catch (e) { X.showError(e, $('#xList')); return; }
    const box = $('#xList');
    box.innerHTML = !d.sessions.length ? `<div class="empty-state">${U('還沒有可以標註的測驗', 'No quizzes to mark yet')}</div>` : `<table class="list"><thead><tr><th>${U('測驗', 'Quiz')}</th><th>${U('類型', 'Type')}</th><th>${U('開放時間', 'Open')}</th><th>${U('人數', 'Assigned')}</th><th>${U('狀態', 'Status')}</th></tr></thead><tbody>
      ${d.sessions.map((s) => `<tr class="click" data-x="${esc(s.sessionId)}"><td><b>${esc(s.sessionId)}</b> ${esc(s.title)}</td><td class="small">${MODE(s)}</td><td class="small">${rangeH(s.startAt, s.endAt)}</td><td class="small">${s.assigned}</td><td>${stChip(s.state)}</td></tr>`).join('')}</tbody></table>`;
    $$('[data-x]', box).forEach((tr) => tr.addEventListener('click', () => { location.hash = '#/xsession/' + tr.dataset.x; }));
    void main;
  }

  // ═════════════════════════════ 測驗管理：常用名單、新增測驗 ═════════════════════════════
  // 常用名單維護（2026-12-14）：測驗管理 →「常用名單」；名單＝名稱＋email（講師都能改）
  async function rosterAdmin(box) {
    box.innerHTML = '<div class="card pad"><span class="spin"></span></div>';
    let meta;
    try { meta = await X.api('x_meta'); } catch (e) { X.showError(e, box); return; }
    let list = meta.rosters, edit = null;      // edit：{ id, name, emails }，id 空白＝新增
    const draw = () => {
      box.innerHTML = `${UI.head({ back: ['#/sessions', '測驗管理'], title: '常用名單', acts: '<button class="btn brand" type="button" id="roNew">新增名單</button>', meta: '發佈測驗、加入專員時可以一鍵帶入。專員標註「離職」時會問要不要從名單移除。' })}
        ${list.length ? `<div class="card scroll-x"><table class="list"><thead><tr><th>名單</th><th>人數</th><th>最後修改</th><th></th></tr></thead><tbody>
          ${list.map((r) => `<tr><td><b>${esc(r.name)}</b></td><td>${r.emails.length} 人</td><td class="soft">${esc(String(r.updatedBy || '').split('@')[0])} ${dtH(r.updatedAt)}</td>
            <td class="acts-c"><button class="btn sm" data-roe="${esc(r.id)}">編輯</button> <button class="btn sm" data-rod="${esc(r.id)}">刪除</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="card empty-state">還沒有常用名單</div>'}
        ${edit ? `<div class="card panel" id="roEdit"><b>${edit.id ? '編輯名單' : '新增名單'}</b>
          <input type="text" class="f" id="roName" maxlength="40" value="${esc(edit.name)}" placeholder="例如：BPO 全體" aria-label="名單名稱" style="max-width:420px">
          <textarea class="f" id="roEm" rows="8" style="max-width:620px" aria-label="專員 email" placeholder="一行一個 email，或用逗號分隔">${esc(edit.emails.join('\n'))}</textarea>
          <div class="row"><span class="small soft"><span id="roCnt"></span>・一行一個 email，或用逗號分隔</span><span class="spacer"></span><button class="btn" type="button" id="roCancel">取消</button><button class="btn brand" type="button" id="roSave">儲存</button></div></div>` : ''}`;
      if (edit) $('#roEdit').scrollIntoView({ block: 'nearest' });
      $('#roNew').onclick = () => { edit = { id: '', name: '', emails: [] }; draw(); $('#roName').focus(); };
      $$('[data-roe]', box).forEach((b) => b.addEventListener('click', () => { const r = list.find((x) => x.id === b.dataset.roe); edit = { id: r.id, name: r.name, emails: r.emails.slice() }; draw(); }));
      $$('[data-rod]', box).forEach((b) => b.addEventListener('click', async () => {
        const r = list.find((x) => x.id === b.dataset.rod);
        if (!(await X.confirmBox(`刪除常用名單「${r.name}」？已發佈的測驗不受影響。`, '刪除', undefined, true))) return;
        try { list = (await X.api('r_delete', { id: r.id })).rosters; edit = null; X.toast('已刪除'); draw(); } catch (e) { X.toast(e.message, 5000); }
      }));
      if (!edit) return;
      const cnt = () => { $('#roCnt').textContent = `${new Set($('#roEm').value.split(/[\s,;，、]+/).map((x) => x.trim().toLowerCase()).filter(Boolean)).size} 人`; };
      $('#roEm').addEventListener('input', cnt); cnt();
      $('#roCancel').onclick = () => { edit = null; draw(); };
      $('#roSave').onclick = async () => {
        $('#roSave').disabled = true;
        try { list = (await X.api('r_save', { id: edit.id, name: $('#roName').value, emails: $('#roEm').value })).rosters; edit = null; X.toast('已儲存'); draw(); }
        catch (e) { X.toast(e.message, 6000); $('#roSave').disabled = false; }
      };
    };
    draw();
  }

  // 常用名單（2026-12-14）：選一份名單按「帶入」，email 加到下面的框（不重複）；名單在「測驗管理 → 常用名單」維護
  function rosterPick(rosters, id) {
    if (!rosters.length) return '<div class="small muted" style="margin-bottom:6px">還沒有常用名單，可以在「測驗管理 → 常用名單」建立。</div>';
    return `<div class="fbar" style="margin-bottom:6px"><select id="${id}" aria-label="常用名單"><option value="">選擇常用名單</option>${rosters.map((r) => `<option value="${esc(r.id)}">${esc(r.name)}（${r.emails.length} 人）</option>`).join('')}</select>
      <button type="button" class="btn" id="${id}_go">帶入</button></div>`;
  }
  function rosterBind(rosters, id, ta, after) {
    const b = $('#' + id + '_go');
    if (!b) return;
    b.onclick = () => {
      const r = rosters.find((x) => x.id === $('#' + id).value);
      if (!r) return X.toast('請先選一份名單');
      const have = ta.value.split(/[\s,;，、]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
      const add = r.emails.filter((e) => !have.includes(e));
      ta.value = have.concat(add).join('\n');
      X.toast(`已帶入 ${add.length} 位${r.emails.length - add.length ? `（${r.emails.length - add.length} 位已經在裡面）` : ''}`);
      if (after) after();
    };
  }

  // 打亂順序（2026-12-23）：新增測驗、單場頁共用的三個勾選
  const SHUFFLE_NAMES = [['opt', '選項', 'Options'], ['case', '案件順序', 'Case order'], ['mod', '考題順序', 'Question order']];
  const SHUFFLE_HINT = '每位專員看到的順序不同，成績和統計照原本的順序；公布成績（解答）後恢復原始順序。題目有「承上題」這種前後關係時，不要勾考題順序。';
  const shuffleBoxes = (name, v) => `<div class="opts">${SHUFFLE_NAMES.map(([k, zh, en]) => `<label><input type="checkbox" name="${name}" value="${k}" ${v && v[k] ? 'checked' : ''}> ${U(zh, en)}</label>`).join('')}</div>`;
  const shuffleRead = (name) => Object.fromEntries($$(`input[name=${name}]`).map((x) => [x.value, x.checked]));
  const shuffleTxt = (v) => SHUFFLE_NAMES.filter(([k]) => v && v[k]).map(([, zh, en]) => U(zh, en)).join(U('、', ', '));
  // copyId：複製測驗（2026-11-27）——沿用名稱、類型、作答時間、案件順序與分數；開放時間、專員由講師重填。案件用題庫現在的版本，下架或不能用的不放進來
  // srcRow：題目來源那一列（app.js 給的，DMS 考題／變化題），放在基本資料最上面
  async function createForm(box, copyId, srcRow) {
    box.innerHTML = '<div class="card pad"><span class="spin"></span></div>';
    let d, src = null, meta;
    try { [d, src, meta] = await Promise.all([X.api('c_list'), copyId ? X.api('x_get', { sessionId: copyId }) : null, X.api('x_meta')]); } catch (e) { X.showError(e, box); return; }
    const all = d.cases.filter((c) => c.status === 'approved');
    const gName = (id) => (d.groups.find((x) => x.id === id) || {}).name || id;
    const tpName = (id) => L((d.topics.find((x) => x.topicId === id) || {}).name) || id;
    const st = { picked: [], grps: [], seen: {}, f: { g: '', tp: '', q: '' }, w: {}, manual: false };   // w：案件分數；manual＝講師改過（之後增減案件不再自動均分）
    const start = Date.now(), end = start + 2 * 3600e3;
    box.innerHTML = `<form class="stack" id="xf" autocomplete="off"><div id="x_copy" style="display:contents"></div>
      <section class="card sec"><h2>基本資料</h2><div class="g2">${srcRow || ''}
        <label class="k" for="x_cat">類別</label><div class="inl"><select id="x_cat" style="width:240px"><option value="">選擇類別</option>${meta.cats.filter((c) => c.active).map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select><span class="small soft">必填。長期追蹤依類別統計，清單由管理員在「設定 → 測驗類別」維護</span></div>
        <label class="k" for="x_grp">組別</label><div class="inl"><span id="x_grps" class="inl"></span><select id="x_grp" style="width:170px"></select><span class="small soft">可以選多個</span></div>
        <label class="k" for="x_title">測驗名稱</label><input type="text" class="f" id="x_title" maxlength="80" placeholder="例如：11 月新人訓練・DMS 實戰練習" style="width:480px" required></div></section>
      <section class="card sec"><h2>作答方式</h2><div class="g2">
        <span class="k">類型</span><div class="opts"><label><input type="radio" name="x_mode" value="exam" checked> 考試<span class="small soft">　限時，講師批改後公布成績</span></label><label><input type="radio" name="x_mode" value="prac"> 練習<span class="small soft">　不計分，只看答對率</span></label></div>
        <span class="k" data-prac>看詳解</span><div class="opts" data-prac><label><input type="radio" name="x_rev" value="instant" checked> 隨時檢討：交卷後馬上看</label><label><input type="radio" name="x_rev" value="unified"> 統一檢討：講師公布後才看得到</label></div>
        <label class="k" for="x_s">開放時間</label><div class="inl"><input type="datetime-local" class="f" id="x_s" value="${toLocal(start)}"> – <input type="datetime-local" class="f" id="x_e" aria-label="結束時間" value="${toLocal(end)}"></div>
        <label class="k" for="x_min">作答時間</label><div class="inl"><input type="number" class="f" id="x_min" min="1" max="600" value="30"> 分鐘<span class="small soft">從專員按「開始作答」起算，開放時間結束也會截止</span></div>
        <span class="k">打亂順序</span><div style="padding-top:4px"><div class="inl"><span id="x_shufT"></span><button class="btn sm" type="button" id="x_shufB">調整</button></div><div id="x_shufBox" hidden>${shuffleBoxes('x_shuf', null)}<div class="small soft" style="margin-top:4px">${SHUFFLE_HINT}</div></div></div></div></section>
      <section class="card sec"><h2>指派專員</h2><div class="g2">
        <span class="k">常用名單</span><div>${rosterPick(meta.rosters, 'x_ro')}</div>
        <label class="k" for="x_em">專員</label><div><textarea class="f" id="x_em" rows="4" style="width:480px;max-width:100%" placeholder="一行一個 email，或用逗號分隔"></textarea>
          <div class="small soft">給 BPO 專員作答，請選「TW＋BPO」而且英文已翻好的案件；「TW」的案件只有中文。</div></div></div></section>
      <section class="card sec"><h2>案件</h2><div class="two">
        <div><div class="fbar"><b>可用的案件</b><select id="x_g" aria-label="組別"><option value="">全部組別</option>${d.groups.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('')}</select>
            <select id="x_tp" aria-label="主題"><option value="">全部主題</option>${d.topics.map((x) => `<option value="${esc(x.topicId)}">${esc(L(x.name))}</option>`).join('')}</select>
            <input type="search" id="x_q" placeholder="搜尋" aria-label="搜尋案件" style="min-width:110px;width:130px"><span class="small soft" id="x_cnt"></span></div><div class="poolbox" id="x_pool"></div></div>
        <div><div class="row"><b>這場的案件</b><span class="spacer"></span><span class="small soft" id="x_sum"></span><button type="button" class="btn sm" id="x_even">平均分配</button></div><div id="x_sel" style="margin-top:6px"></div>
          <div class="small soft" style="margin-top:8px">順序就是作答順序。每個案件的分數可以改，合計要 100 分；練習不計分，不用設定。</div></div></div></section>
      <section class="card sec" id="x_nt" hidden></section>
      <div class="savebar"><b id="x_tot"></b><span id="x_err" class="bad-t" role="alert" hidden></span><span class="spacer"></span><a class="btn" href="#/sessions">取消</a><button class="btn brand" type="submit" id="x_go">發佈測驗</button></div></form>`;
    const modeOf = () => (($('input[name=x_mode]:checked') || {}).value === 'prac' ? $('input[name=x_rev]:checked').value : 'exam');
    const drawMode = () => $$('[data-prac]', box).forEach((el) => { el.hidden = modeOf() === 'exam'; });
    // 組別：選了變成標籤，點標籤移除
    const drawGrps = () => {
      const act = meta.groups.filter((g) => g.active || st.grps.includes(g.id));
      $('#x_grps').innerHTML = st.grps.map((id) => `<button type="button" class="btn sm" data-rmg="${esc(id)}">${esc((act.find((g) => g.id === id) || {}).name || id)}<span class="soft">移除</span></button>`).join('');
      $('#x_grp').innerHTML = `<option value="">加入組別</option>${act.filter((g) => !st.grps.includes(g.id)).map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('')}`;
      $$('[data-rmg]').forEach((b) => b.addEventListener('click', () => { st.grps = st.grps.filter((x) => x !== b.dataset.rmg); drawGrps(); }));
    };
    $('#x_grp').onchange = (e) => { if (e.target.value) st.grps.push(e.target.value); drawGrps(); };
    drawGrps(); drawMode();
    const drawTot = () => { const n = emails().length, qn = st.picked.reduce((t, id) => t + ((all.find((c) => c.caseId === id) || {}).questions || 0), 0); $('#x_tot').textContent = `${n} 位專員・${st.picked.length} 個案件・${qn} 題`; };
    // 打亂順序的預設：考試跟著類別、練習不打亂；講師自己勾過就不再改
    let shufTouched = false;
    const shufTxt = () => { $('#x_shufT').innerHTML = `${esc(shuffleTxt(shuffleRead('x_shuf')) || '不打亂')} <span class="small soft">${shufTouched ? '' : modeOf() === 'exam' ? '（依類別預設）' : '（練習預設不打亂）'}</span>`; };
    const setShuffle = (v) => { $$('input[name=x_shuf]').forEach((x) => { x.checked = !!(v && v[x.value]); }); shufTxt(); };
    $('#x_shufB').onclick = () => { const b = $('#x_shufBox'); b.hidden = !b.hidden; $('#x_shufB').textContent = b.hidden ? '調整' : '收起'; };
    const defShuffle = () => {
      if (shufTouched) return;
      const cat = meta.cats.find((c) => c.id === $('#x_cat').value);
      setShuffle(modeOf() === 'exam' && cat ? cat.shuffle : null);
    };
    $$('input[name=x_shuf]').forEach((x) => x.addEventListener('change', () => { shufTouched = true; shufTxt(); }));
    $$('#x_cat, input[name=x_mode]').forEach((x) => x.addEventListener('change', defShuffle));
    defShuffle(); shufTxt();
    rosterBind(meta.rosters, 'x_ro', $('#x_em'), () => $('#x_em').dispatchEvent(new Event('change')));
    const drawPool = () => {
      const exam = modeOf() === 'exam', q = st.f.q.trim().toLowerCase();
      const list = all.filter((c) => (!st.f.g || (c.groups || []).includes(st.f.g)) && (!st.f.tp || (c.topics || []).includes(st.f.tp))
        && (!q || [c.caseId, c.title].join(' ').toLowerCase().includes(q)));
      $('#x_cnt').textContent = `${list.length} 個`;
      $('#x_pool').innerHTML = list.length ? list.map((c) => {
        const no = exam && c.usage !== 'exam', on = st.picked.includes(c.caseId);
        return `<label class="pk ${no ? 'off' : ''}"><input type="checkbox" data-c="${esc(c.caseId)}" ${on ? 'checked' : ''} ${no ? 'disabled' : ''}>
          <span class="m"><b>${esc(c.caseId)}</b> ${esc(c.title)}<div class="small soft">${(c.groups || []).map(gName).concat((c.topics || []).map(tpName)).map(esc).join('、')}・${c.questions} 題・${c.usage === 'exam' ? '考試用' : `練習用${no ? '，不能放進考試' : ''}`}${(c.sopStale || []).length ? '・<span style="color:var(--warn)">SOP 調整檢查</span>' : ''}</div></span>
          <span class="r">${window.RRQP_CASES.langChip(c)}${st.seen[c.caseId] ? `<span class="chip warn">${st.seen[c.caseId]} 人做過</span>` : ''}</span></label>`;
      }).join('') : '<div class="empty-state">沒有符合的已上架案件</div>';
      $$('#x_pool [data-c]').forEach((cb) => cb.addEventListener('change', () => {
        const id = cb.dataset.c;
        st.picked = cb.checked ? st.picked.concat(id) : st.picked.filter((x) => x !== id);
        drawSel();
      }));
    };
    // 平均分配成整數，總和剛好 100（尾數給前面的案件）
    const evenW = () => {
      const ids = st.picked.filter((id) => ((all.find((c) => c.caseId === id) || {}).questions || 0) > 0), n = ids.length;
      st.w = {}; ids.forEach((id, i) => { st.w[id] = Math.floor(100 / n) + (i < 100 % n ? 1 : 0); });
    };
    const wSum = () => Math.round(st.picked.reduce((t, id) => t + (Number(st.w[id]) || 0), 0) * 100) / 100;
    const drawSum = () => {
      const rows = st.picked.map((id) => all.find((c) => c.caseId === id)).filter(Boolean), sum = wSum(), ok = Math.abs(sum - 100) < 0.05;
      // 練習不計分（2026-11-21 Chris）：不用設定案件分數，背後照平均分配送出
      const exam = modeOf() === 'exam', qn = rows.reduce((n, c) => n + c.questions, 0);
      $('#x_even').hidden = !exam || !rows.length;
      $('#x_sum').innerHTML = `${rows.length} 個案件・${qn} 題${exam && rows.length ? `・合計 <b class="${ok ? '' : 'bad'}">${sum}</b> / 100 分` : ''}`;
      drawTot();
    };
    $('#x_even').onclick = () => { st.manual = false; evenW(); drawSel(); };
    const drawSel = () => {
      const rows = st.picked.map((id) => all.find((c) => c.caseId === id)).filter(Boolean), prac = modeOf() !== 'exam';
      if (prac) st.manual = false;
      if (!st.manual) evenW();
      st.picked.forEach((id) => { if (st.w[id] === undefined) st.w[id] = 0; });
      drawSum();
      $('#x_sel').innerHTML = rows.length ? rows.map((c, i) => `<div class="pk sel"><span class="soft">${i + 1}</span><span class="m"><b>${esc(c.caseId)}</b> ${esc(c.title)}</span>
        ${prac ? '' : c.questions ? `<span class="nowrap"><input type="number" class="sc" min="0" max="100" step="any" data-w="${esc(c.caseId)}" value="${st.w[c.caseId]}" aria-label="${esc(c.caseId)} 分數"> 分</span>` : '<span class="small soft">沒有作答題，0 分</span>'}
        <button type="button" class="btn sm" data-u="${i}" ${i ? '' : 'disabled'}>上移</button><button type="button" class="btn sm" data-d="${i}" ${i < rows.length - 1 ? '' : 'disabled'}>下移</button><button type="button" class="btn sm" data-x="${i}">移除</button></div>`).join('') : '<div class="empty-state small">從左邊勾選案件</div>';
      const mv = (i, dd) => { const a = st.picked.splice(i, 1)[0]; st.picked.splice(i + dd, 0, a); drawSel(); };
      $$('#x_sel [data-u]').forEach((b) => b.addEventListener('click', () => mv(+b.dataset.u, -1)));
      $$('#x_sel [data-d]').forEach((b) => b.addEventListener('click', () => mv(+b.dataset.d, 1)));
      $$('#x_sel [data-x]').forEach((b) => b.addEventListener('click', () => { st.picked.splice(+b.dataset.x, 1); drawSel(); drawPool(); }));
      $$('#x_sel [data-w]').forEach((inp) => inp.addEventListener('input', () => { st.manual = true; $('#x_err').hidden = true; st.w[inp.dataset.w] = Number(inp.value) || 0; drawSum(); }));
    };
    const emails = () => $('#x_em').value.split(/[\s,;，、]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    // 指派名單改了就查一次「做過幾人」（只提醒，不擋）
    $('#x_em').addEventListener('input', drawTot);
    $('#x_em').addEventListener('change', async () => {
      drawTot();
      try { st.seen = (await X.api('x_seen', { emails: emails() })).seen; drawPool(); } catch (_) { /* 查不到就不顯示 */ }
    });
    $$('input[name=x_mode]').forEach((r) => r.addEventListener('change', () => {
      drawMode();
      if (modeOf() === 'exam') st.picked = st.picked.filter((id) => (all.find((c) => c.caseId === id) || {}).usage === 'exam');
      $('#x_min').value = modeOf() === 'exam' ? 30 : 60;
      drawPool(); drawSel();
    }));
    $('#x_g').onchange = (e) => { st.f.g = e.target.value; drawPool(); };
    $('#x_tp').onchange = (e) => { st.f.tp = e.target.value; drawPool(); };
    $('#x_q').oninput = (e) => { st.f.q = e.target.value; drawPool(); };
    if (src) {
      const s = src.session, m = s.mode === 'exam' ? 'exam' : s.review === 'unified' ? 'unified' : 'instant', out = [];
      $('#x_title').value = (s.title + '（複製）').slice(0, 80);
      $$('input[name=x_mode]').forEach((x) => { x.checked = x.value === (m === 'exam' ? 'exam' : 'prac'); });
      if (m !== 'exam') $$('input[name=x_rev]').forEach((x) => { x.checked = x.value === m; });
      drawMode();
      $('#x_min').value = s.minutes;
      // 複製：類別、組別也帶入（2026-12-14）
      if (meta.cats.some((c) => c.active && c.id === s.cat)) $('#x_cat').value = s.cat;
      st.grps = (s.groups || []).filter((id) => meta.groups.some((g) => g.id === id && g.active)); drawGrps();
      // 打亂順序：原本設定過就沿用，舊測驗用類別的預設
      if (s.shuffle) { setShuffle(s.shuffle); shufTouched = true; } else defShuffle();
      (src.key.cases || []).forEach((k) => {
        const c = all.find((x) => x.caseId === k.caseId), any = d.cases.find((x) => x.caseId === k.caseId);
        if (!c) { out.push(`${k.caseId} ${k.title || ''}（${any ? '已下架' : '已刪除'}）`); return; }
        if (m === 'exam' && c.usage !== 'exam') { out.push(`${k.caseId} ${c.title}（改成練習用，不能放進考試）`); return; }
        st.picked.push(c.caseId); st.w[c.caseId] = k.weight;
      });
      st.manual = !out.length;   // 案件都在：沿用原本的分數；有少案件：重新平均分配，講師再調整
      $('#x_copy').innerHTML = `<div class="banner info">從 <b>${esc(s.sessionId)}</b> 複製：已帶入名稱、類型、作答時間、案件與分數，請改名稱、填開放時間和指派專員。案件用題庫現在的內容；發佈前都可以增減案件。</div>
        ${out.length ? `<div class="banner warn">這些案件不能用，沒有放進來，請從左邊另外挑選：<br>${out.map(esc).join('<br>')}${m === 'exam' ? '<br>案件分數已重新平均分配。' : ''}</div>` : ''}`;
    }
    drawPool(); drawSel();
    // SeaTalk 通知（2026-12-28）：依類別和組別帶入，講師可以改；管理員沒開放就不顯示
    const nt = window.RRQP_NT.compose($('#x_nt'), { kind: 'x', form: $('#xf'), toast: X.toast, quiz: () => window.RRTP_NT_CORE.quizOf('x', 'X___', { title: $('#x_title').value, startAt: new Date($('#x_s').value).getTime() || Date.now(), endAt: new Date($('#x_e').value).getTime() || Date.now(),
      minutes: Number($('#x_min').value) || 0, caseCount: st.picked.length, questionCount: st.picked.reduce((n, id) => n + ((all.find((c) => c.caseId === id) || {}).questions || 0), 0), points: 100, mode: modeOf() === 'exam' ? 'exam' : 'practice', cat: $('#x_cat').value, groups: st.grps.slice(), assignees: emails() }) });
    $('#xf').addEventListener('submit', async (e) => {
      e.preventDefault();
      // 類別必填（2026-12-14）：先檢查，不要讓講師按完英文提醒才發現
      const cat = $('#x_cat').value;
      if (!cat) { $('#x_err').textContent = '請選擇測驗類別'; $('#x_err').hidden = false; $('#x_cat').focus(); return; }
      // 沒有英文的案件：BPO 專員會看到中文；講師確認後才發佈（不擋，只給 TW 專員時本來就不需要英文）
      const noEn = st.picked.map((id) => all.find((c) => c.caseId === id)).filter((c) => c && !(c.twOnly === false && c.tx === 'done'));
      if (noEn.length && !(await X.confirmBox(`這些案件沒有完整的英文，BPO 專員會看到中文\n${noEn.map((c) => `${c.caseId} ${c.title || ''}（${c.twOnly !== false ? 'TW' : c.tx === 'partial' ? '有句子沒翻到' : '還沒翻好'}）`).join('\n')}\n\n只指派 TW 專員的話可以直接發佈。`, '繼續發佈'))) return;
      // 英文對照（2026-11-24）：講師寫的字還有機器翻譯沒人確認；發佈後再改英文要重新發佈，所以先提醒（不擋）
      const unEn = st.picked.map((id) => all.find((c) => c.caseId === id)).filter((c) => c && c.twOnly === false && c.tx === 'done' && Number(c.txUn) > 0);
      if (unEn.length && !(await X.confirmBox(`這些案件講師寫的字（題目、選項、詳解…）還有英文沒確認\n${unEn.map((c) => `${c.caseId} ${c.title || ''}（${c.txUn} 句）`).join('\n')}\n\n可以在案件的「更多 → 英文對照」確認或修改；發佈後再改要重新發佈。`, '繼續發佈'))) return;
      if (!(await nt.ok())) return;
      const btn = $('#x_go'); btn.disabled = true; $('#x_err').hidden = true;
      const m = modeOf();
      try {
        const r = await X.api('x_create', { title: $('#x_title').value, mode: m === 'exam' ? 'exam' : 'practice', review: m === 'exam' ? '' : m,
          startAt: new Date($('#x_s').value).getTime(), endAt: new Date($('#x_e').value).getTime(), minutes: Number($('#x_min').value), assignees: emails(), caseIds: st.picked,
          weights: Object.fromEntries(st.picked.map((id) => [id, Number(st.w[id]) || 0])), cat, groups: st.grps, shuffle: shuffleRead('x_shuf'), nt: nt.list() });
        X.toast(r.ntErr ? `已發佈 ${r.sessionId}，但通知沒有排入（${r.ntErr}），請到這場的「通知」重新新增` : '已發佈 ' + r.sessionId, r.ntErr ? 9000 : undefined);
        location.hash = '#/xsession/' + r.sessionId;
      } catch (err) { $('#x_err').textContent = err.message; $('#x_err').hidden = false; btn.disabled = false; }
    });
  }

  // ═════════════════════════════ 單場（講師） ═════════════════════════════
  // ── 標題列＋分頁（2026-12-24）：考題內容、作答進度、閱卷批改、成績與分析四頁同一組，按鈕位置固定；下一步要做的事才是橘色 ──
  // o：{ view, by, cats, groups, pend 還沒給分的人數, started 有沒有人開始, again 重新載入這一頁 }
  const nameIn = (list, id) => ((list || []).find((x) => x.id === id) || {}).name || id;
  function sessHead(s, o) {
    const tg = !!X.me.isTagger, ro = !!X.me.isTL || tg, exam = s.mode === 'exam', closed = s.state === 'closed';
    const href = (v, b) => `#/xsession/${esc(s.sessionId)}?view=${v}${b ? '&by=' + b : ''}`;
    const prim = ro ? '' : exam && closed ? `<button class="btn ${o.pend ? '' : 'brand'}" type="button" id="xRel">公布成績</button>`
      : !exam && s.review === 'unified' && !s.answersOpen && closed ? '<button class="btn brand" type="button" id="xOpen">公布解答</button>' : '';
    const menu = ro ? '' : `<a class="btn" href="#/sessions?copy=${esc(s.sessionId)}">複製成新測驗</a>
      ${s.state === 'open' || s.state === 'scheduled' ? '<button class="btn" type="button" id="xEnd">提前結束</button>' : ''}
      ${!exam && s.review === 'unified' && s.answersOpen ? '<button class="btn" type="button" id="xOpen">收回解答</button>' : ''}
      ${X.me.can && X.me.can.session ? '<button class="btn danger" type="button" id="xDel">刪除測驗</button>' : ''}`;
    const meta = [s.cat ? esc(nameIn(o.cats, s.cat)) : `<span class="chip warn">${U('未分類', 'Uncategorized')}</span>`, ...(o.groups ? (s.groups || []).map((g) => esc(nameIn(o.groups, g))) : []), MODE(s),
      ...(o.view === 'grade' || o.view === 'results' ? [rangeH(s.startAt, s.endAt)] : []), ...(shuffleTxt(s.shuffle) && o.view !== 'results' ? [U('打亂', 'Shuffled: ') + esc(shuffleTxt(s.shuffle))] : [])].join('・');
    const T = [['content', U('考題內容', 'Questions')], ['progress', U('作答進度', 'Progress')], ['grade', exam && (!ro || tg) ? U('閱卷批改', 'Grading') : U('查看作答', 'Answers')], ['results', U('成績與分析', 'Results & analysis')], ...(!ro && window.RRQP_NT.on('x') ? [['notify', U('通知', 'Notifications')]] : [])];
    UI.title(`${s.sessionId} ${T.find((t) => t[0] === o.view)[1]}`);
    return UI.head({ back: ro && !tg ? ['#/results', '歷史成績'] : ['#/sessions', U('測驗管理', 'Quizzes')], title: `${esc(s.sessionId)} ${esc(s.title)}`,
      chips: `${stChip(s.state)}${s.answersOpen ? `<span class="chip ok">${U('已公布解答', 'Answers shown')}</span>` : ''}${ro && !s.released && exam ? '<span class="chip warn">尚未公布，分數可能還會調整</span>' : ''}`,
      acts: `<button class="btn icon" id="xr" type="button" title="${U('重新整理', 'Refresh')}" aria-label="${U('重新整理', 'Refresh')}">${REFRESH_SVG}</button>${ro ? '' : `<button class="btn" type="button" id="xCopy">複製專員連結</button><button class="btn" type="button" id="xSet">測驗設定</button>${UI.more(menu)}${prim}`}`, meta })
      + (o.mid || '') + `<div class="tabs">${T.map(([k, n]) => `<a class="tab ${k === o.view ? 'on' : ''}" href="${k === 'results' ? `#/xresults/${esc(s.sessionId)}` : href(k, k === 'grade' ? keep.get('g:by', 1) || 'q' : '')}">${n}</a>`).join('')}</div>`;
  }
  function bindHead(s, o) {
    const act = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
    const run = async (action, extra) => { try { const r = await X.api(action, Object.assign({ sessionId: s.sessionId }, extra || {})), n = window.RRQP_NT.relTxt(r); X.toast('完成' + n, n ? 5000 : undefined); o.again(); } catch (e) { X.toast(e.message, 6000); } };
    act('#xr', o.again);
    act('#xCopy', () => navigator.clipboard.writeText(xLink(s.sessionId)).then(() => X.toast('已複製專員連結')).catch(() => UI.modal(`<h2>專員連結</h2><code style="word-break:break-all">${esc(xLink(s.sessionId))}</code>`)));
    act('#xSet', () => setDialog(s, o));
    act('#xEnd', async () => { if (await X.confirmBox(`提前結束 ${s.sessionId}？\n作答中的專員會自動交卷。`, '提前結束', undefined, true)) await run('x_end'); });
    act('#xOpen', () => run('x_openAnswers', { open: !s.answersOpen }));
    act('#xRel', async () => {
      if (await X.confirmBox(`公布 ${s.sessionId} 的成績？\n${o.pend ? `還有 ${o.pend} 位專員的簡答題沒給分，沒給分的以 0 分計。\n` : ''}公布後專員看得到分數、正解與詳解。`, '公布成績')) await run('x_release');
    });
    act('#xDel', async () => {
      if (!(await X.confirmBox(`刪除 ${s.sessionId}？\n作答、給分、成績都會刪除，不能復原。`, '刪除', undefined, true))) return;
      try { await X.api('x_delete', { sessionId: s.sessionId }); X.toast('已刪除'); location.hash = '#/sessions'; } catch (e) { X.toast(e.message, 5000); }
    });
  }
  /** 測驗設定（2026-12-24）：延長結束時間、延長作答時間、類別、組別、打亂順序原本是四顆按鈕，合成一個視窗；只送有改的 */
  async function setDialog(s, o) {
    let m = o.groups ? { cats: o.cats, groups: o.groups } : null;
    if (!m) { try { m = await X.api('x_meta'); } catch (e) { X.toast(e.message, 5000); return; } }
    const can = !s.released, shuf = can && s.state !== 'closed' && !o.started, end0 = toLocal(s.endAt);
    const ok = await UI.modal(`<h2>測驗設定</h2><form class="g2" id="sdF">
        ${can ? `<label class="k" for="sdEnd">結束時間</label><div><input type="datetime-local" class="f" id="sdEnd" value="${end0}"><div class="small soft">${s.state === 'closed' ? '測驗已結束，改成之後的時間會重新開放，還沒交卷的人可以繼續作答。' : '每個人的作答時間不變。'}</div></div>
          <label class="k" for="sdMin">作答時間</label><div><input type="number" class="f" id="sdMin" min="${s.minutes}" max="600" value="${s.minutes}"> 分鐘<div class="small soft">只能延長，整場一起適用。作答中的人一分鐘內更新倒數，已經交卷的人不會重新打開。</div></div>` : ''}
        <label class="k" for="sdCat">類別</label><select id="sdCat"><option value="">選擇類別</option>${m.cats.filter((c) => c.active || c.id === s.cat).map((c) => `<option value="${esc(c.id)}" ${c.id === s.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <span class="k">組別</span><div class="opts">${m.groups.filter((g) => g.active || (s.groups || []).includes(g.id)).map((g) => `<label><input type="checkbox" name="sd_grp" value="${esc(g.id)}" ${(s.groups || []).includes(g.id) ? 'checked' : ''}> ${esc(g.name)}</label>`).join('')}</div>
        ${shuf ? `<span class="k">打亂順序</span><div>${shuffleBoxes('sd_shuf', s.shuffle)}<div class="small soft">有人開始作答後就不能再改。</div></div>` : ''}</form>
      <div class="small soft">${can ? '' : '成績已公布，只能改分類。'}類別、組別只影響歷史成績的分類與長期追蹤，不影響考卷和成績。</div><div class="bad-t" id="sdErr" role="alert"></div>
      <div class="row modal-foot"><button class="btn" type="button" data-close="">取消</button><button class="btn brand" type="button" id="sdOk">儲存</button></div>`, { onMount: (el, close) => {
      $('#sdF', el).onsubmit = (e) => { e.preventDefault(); $('#sdOk', el).click(); };
      $('#sdOk', el).onclick = async () => {
        const btn = $('#sdOk', el), err = $('#sdErr', el), sid = s.sessionId, cat = $('#sdCat', el).value, grp = $$('input[name=sd_grp]:checked', el).map((y) => y.value);
        err.textContent = ''; btn.disabled = true;
        try {
          let over = false;
          if (can && $('#sdEnd', el).value !== end0) await X.api('x_extend', { sessionId: sid, endAt: new Date($('#sdEnd', el).value).getTime() });
          if (can && Number($('#sdMin', el).value) !== s.minutes) over = (await X.api('x_setMinutes', { sessionId: sid, minutes: Number($('#sdMin', el).value) })).overEnd;
          if (cat !== s.cat || grp.slice().sort().join() !== (s.groups || []).slice().sort().join()) {
            if (!cat) throw new Error('請選擇測驗類別');
            await X.api('x_setMeta', { sessionIds: [sid], cat, groups: grp });
          }
          if (shuf) { const v = Object.fromEntries($$('input[name=sd_shuf]', el).map((y) => [y.value, y.checked])); if (JSON.stringify(v) !== JSON.stringify(Object.assign({ opt: false, case: false, mod: false }, s.shuffle))) await X.api('x_setShuffle', { sessionId: sid, shuffle: v }); }
          X.toast(over ? '已儲存。注意：有人的作答時間會超過結束時間，超過的部分不算，需要的話請再延長結束時間' : '已儲存測驗設定', over ? 8000 : 2600); close('ok');
        } catch (e) { err.textContent = e.message; btn.disabled = false; }
      };
    } });
    if (ok) o.again();
  }

  async function session(id, ctx) {
    X = ctx;
    // TL（2026-11-25）：唯讀看作答明細（從成績頁進來），沒有任何操作按鈕、不能給分
    // BPO 標註（2026-12-22）：和 TL 一樣沒有操作按鈕、不能給分，但可以標缺考原因和錯誤註記；只進得來組別有 BPO、已公布成績的測驗
    const tg = !!X.me.isTagger, ro = !!X.me.isTL || tg;
    const main = X.shell(ro && !tg ? 'results' : 'sessions', '<div class="empty-state"><span class="spin"></span></div>');
    const qp = new URLSearchParams(location.hash.split('?')[1] || '');
    const want = qp.get('agent') || '';
    // 2026-11-24 Chris：分頁照測驗的階段排「考題內容｜作答進度｜閱卷批改｜成績與分析」；閱卷批改裡切換依題目／依專員
    //   沒指定分頁時跟著狀態：尚未開始→考題內容、進行中→作答進度、已結束／已公布→閱卷批改（成績與分析是另一頁，不自動跳）
    //   舊連結：?view=q＝依題目批改、?agent=…＝依專員看那位專員
    let view = qp.get('view') || '', by = qp.get('by') || '';
    if (view === 'q') { view = 'grade'; by = 'q'; }
    if (want && !view) view = 'grade';
    if (want) by = 'a';
    let d, meta;
    try { [d, meta] = await Promise.all([X.api('x_get', { sessionId: id }), X.api('x_meta'), X.me.isTeacher ? window.RRQP_NT.ready().catch(() => null) : null]); } catch (e) { X.showError(e, main); return; }
    const s = d.session, sub = d.roster.filter((r) => r.status === 'submitted').length, exam = s.mode === 'exam';
    // 錯誤註記（2026-12-22）：類別有開才有；講師、BPO 標註能改，TL 只看
    d.errReasons = meta.errReasons || [];
    d.noteOn = !!(meta.cats.find((c) => c.id === s.cat) || {}).note;
    d.canNote = d.noteOn && (!!X.me.isTeacher || tg);
    const closed = s.state === 'closed' || s.state === 'released';
    if (!['content', 'progress', 'grade'].concat(X.me.isTeacher && window.RRQP_NT.on('x') ? 'notify' : []).includes(view)) view = ro ? 'grade' : s.state === 'scheduled' ? 'content' : s.state === 'open' ? 'progress' : 'grade';
    if (by) { if (!want) keep.set('g:by', by, 1); } else by = keep.get('g:by', 1);
    if (by !== 'a') by = 'q';
    const again = () => session(id, ctx), leftT = s.endAt - Date.now();
    const o = { view, by, cats: meta.cats, groups: meta.groups, started: d.roster.some((r) => r.status !== 'not_started'), pend: d.roster.filter((r) => r.result && r.result.pending).length, again,
      mid: view === 'grade' ? '' : UI.strip([[U('開放時間', 'Open'), rangeH(s.startAt, s.endAt) + (s.state === 'open' ? `（剩 ${((n) => (n >= 60 ? `${Math.floor(n / 60)} 小時${n % 60 ? ` ${n % 60} 分` : ''}` : `${n} 分`))(Math.max(1, Math.ceil(leftT / 60000)))}）` : '')],
        [U('作答時間', 'Time limit'), U(`${s.minutes} 分`, `${s.minutes} min`)], [U('考題', 'Content'), U(`${s.caseCount} 個案件・${s.questionCount} 題`, `${s.caseCount} cases · ${s.questionCount} questions`)], [U('交卷', 'Submitted'), `${sub} / ${d.roster.length}`]]) };
    main.innerHTML = `${sessHead(s, o)}<div id="xBody" class="stack"></div>`;
    bindHead(s, o);
    const body = $('#xBody');
    if (view === 'content') { body.innerHTML = `<div id="xcBox">${contentPanel(d)}</div>`; return bindContent(d); }
    if (view === 'notify') { try { const p = await window.RRQP_NT.session(body, s.sessionId, { toast: X.toast }); X.setLeaveGuard(() => !(p && p.dirty()) || { title: U('有一則通知還沒儲存', 'A notification is not saved') }); } catch (e) { X.showError(e, body); } return undefined; }
    if (view === 'progress') return progressPanel(body, d, meta, { ro, tg, closed, again });
    return gradePanel(body, d, { by, want, canGrade: exam && !s.released && !ro, onSaved: () => {      // 存完給分：右上角「公布成績」跟著變
      o.pend = d.roster.filter((r) => r.result && r.result.pending).length;
      const b = $('#xRel'); if (b) b.classList.toggle('brand', !o.pend);
    } });
  }

  // ═════════════════════════════ 單場：作答進度（2026-12-24 從 session 拆出來） ═════════════════════════════
  function progressPanel(body, d, meta, { ro, tg, closed, again }) {
    const s = d.session, exam = s.mode === 'exam', sh = (e) => String(e).split('@')[0];
    const rsName = (rid) => nmOf(meta.reasons.find((x) => x.id === rid)) || rid;
    const stOf = (r) => (r.status === 'not_started' && closed ? 'expired' : r.status), n = (k) => d.roster.filter((r) => stOf(r) === k).length;
    const exc = d.roster.filter((r) => r.status !== 'submitted' && r.absence).length;
    const sum = closed ? U(`已交卷 ${n('submitted')}・缺考 ${n('expired') + n('in_progress') - exc}・免考 ${exc}`, `Submitted ${n('submitted')} · Absent ${n('expired') + n('in_progress') - exc} · Excused ${exc}`)
      : `已交卷 ${n('submitted')}・作答中 ${n('in_progress')}${n('expired') ? `・逾時未交 ${n('expired')}` : ''}・未開始 ${n('not_started')}`;
    const absCell = (r) => {
      if (r.status === 'submitted' || !closed) return '';
      const a = r.absence, tip = a ? `${a.by} ${dtFull(a.at)}${a.note ? '：' + a.note : ''}` : '';
      if ((ro && !tg) || (tg && r.email === X.me.email)) return a ? `<span class="chip info" title="${esc(tip)}">${esc(rsName(a.r))}</span>` : `<span class="chip err">${U('缺考', 'Absent')}</span>`;
      return `<select class="xn-sel" data-abs="${esc(r.email)}" title="${esc(tip)}" aria-label="${esc(sh(r.email))} ${U('缺考標註', 'Absence')}"><option value="">${U('缺考（未標註）', 'Absent (not marked)')}</option>
        ${meta.reasons.filter((x) => x.active || (a && a.r === x.id)).map((x) => `<option value="${esc(x.id)}" ${a && a.r === x.id ? 'selected' : ''}>${esc(nmOf(x))}</option>`).join('')}</select>${a && a.note ? `<div class="small soft">Remark：${esc(a.note)}</div>` : ''}`;
    };
    const acts = (r) => (ro || s.released ? '' : `${(r.status === 'in_progress' || r.status === 'expired') && r.startedAt ? `<button class="btn sm" data-add="${esc(r.email)}">加時</button> ` : ''}${r.status === 'not_started' ? `<button class="btn sm" data-rm="${esc(r.email)}">移除</button>` : ''}${
      exam && X.me.can && X.me.can.retake && (r.status === 'submitted' || r.status === 'expired') ? `<button class="btn sm" data-ret="${esc(r.email)}">退回重考</button>` : ''}`);
    body.innerHTML = `<div class="fbar"><span>${sum}</span><span class="spacer"></span><input type="search" id="pgQ" placeholder="${U('搜尋專員', 'Search agent')}" style="min-width:0;width:200px">${ro || s.released ? '' : '<button class="btn" type="button" id="xAdd">加入專員</button>'}</div><div id="xPanel"></div>
      <div class="card scroll-x"><table class="list"><thead><tr><th>${U('專員', 'Agent')}</th><th>${U('狀態', 'Status')}</th><th>${U('開始', 'Started')}</th><th>${U('交卷', 'Submitted')}</th><th>${U('離開頁面', 'Left page')}</th>${closed ? `<th style="width:220px">${U('缺考標註', 'Absence')}</th>` : ''}<th></th></tr></thead><tbody>
        ${d.roster.map((r) => `<tr data-em="${esc(r.email)}"><td title="${esc(r.email)}">${esc(sh(r.email))} ${retakeChip(r.retakes)}</td><td>${atChip(Object.assign({}, r, { status: stOf(r) }))}</td>
          <td>${dtH(r.startedAt)}</td><td>${dtH(r.submittedAt)}</td><td>${r.track ? esc(window.RRQP_CASES.leaveSummary(r.track).replace('離開頁面 ', '')) : '—'}</td>${closed ? `<td>${absCell(r)}</td>` : ''}
          <td class="acts-c">${r.extraMin ? `<span class="chip">加時 ${r.extraMin} 分</span> ` : ''}${acts(r)}</td></tr>`).join('')}</tbody></table></div>
      <div class="small soft">${closed ? U('有標註的算免考，不算缺考。選「離職」會問要不要從常用名單移除。滑過標註可以看誰、什麼時候標的。', 'Marked agents count as excused, not absent. Hover a mark to see who set it and when.') : '滑過專員可以看完整 email；滑過「退回重考」標籤可以看誰、什麼時候、為什麼退回。'}</div>`;
    $('#pgQ').oninput = (e) => { const q = e.target.value.trim().toLowerCase(); $$('tr[data-em]', body).forEach((tr) => { tr.hidden = !!q && !tr.dataset.em.includes(q); }); };
    // 加入專員、加時、退回重考：在名單上方展開小表單；從名單下面按時要捲上去，不然看起來像沒反應（2026-11-26 Chris 回報）
    //   同一顆按鈕再按一次＝收起來；按別顆＝換成新的表單
    const panel = (html, okTxt, onOk) => {
      const p = $('#xPanel');
      if (p.innerHTML && p.dataset.html === html) { p.innerHTML = ''; p.dataset.html = ''; return; }
      p.dataset.html = html;
      p.innerHTML = `<div class="card panel">${html}<div class="row"><span class="bad-t" id="xpErr" role="alert"></span><span class="spacer"></span><button class="btn" type="button" id="xpNo">取消</button><button class="btn brand" type="button" id="xpOk">${okTxt}</button></div></div>`;
      p.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const first = p.querySelector('input, textarea');
      if (first) setTimeout(() => first.focus({ preventScroll: true }), 300);
      $('#xpNo').onclick = () => { p.innerHTML = ''; p.dataset.html = ''; };
      $('#xpOk').onclick = async () => { $('#xpOk').disabled = true; $('#xpErr').textContent = ''; try { await onOk(); } catch (e) { $('#xpErr').textContent = e.message; $('#xpOk').disabled = false; } };
    };
    const ad = $('#xAdd');
    if (ad) ad.onclick = () => {
      panel(`<b>加入專員</b>${rosterPick(meta.rosters, 'xpRo')}<textarea class="f" id="xpEm" rows="3" style="max-width:520px" placeholder="一行一個 email，或用逗號分隔"></textarea>
        <div class="small soft">照原本的開放時間（到 ${dt(s.endAt)}）和作答時間 ${s.minutes} 分鐘作答；需要更多時間請到「測驗設定」延長結束時間。</div>`, '加入', async () => {
        // 常用名單帶入時會包含已經在名單裡的人：先拿掉，只送新的（2026-12-14）
        const em = $('#xpEm').value.split(/[\s,;，、]+/).map((x) => x.trim().toLowerCase()).filter(Boolean).filter((e) => !(s.assignees || []).includes(e));
        if (!em.length) throw new Error('這些專員都已經在名單裡');
        const r = await X.api('x_addAssignees', { sessionId: s.sessionId, emails: em });
        X.toast(`已加入 ${r.added.length} 位`); again();
      });
      if ($('#xpEm')) rosterBind(meta.rosters, 'xpRo', $('#xpEm'));
    };
    $$('[data-add]', body).forEach((b) => b.addEventListener('click', () => panel(`<b>個別加時：${esc(sh(b.dataset.add))}</b><div>多給 <input type="number" class="f" id="xpAdd" min="1" max="120" value="10"> 分鐘</div>
      <div class="small soft">例如當機、斷線。只加在這位專員身上，畫面一分鐘內更新倒數。已經被自動交卷的人沒辦法再加時。</div>`, '確定', async () => {
      const r = await X.api('x_addTime', { sessionId: s.sessionId, email: b.dataset.add, minutes: Number($('#xpAdd').value) });
      X.toast(`已加時，這位專員累計多 ${r.extraMin} 分鐘${r.overEnd ? '。注意：會超過整場結束時間，超過的部分不算，需要的話請再延長結束時間' : ''}`, r.overEnd ? 8000 : 3000); again();
    })));
    // 退回重考（2026-11-26）：例如被誤交卷；原本的作答搬到 returned 保存
    $$('[data-ret]', body).forEach((b) => b.addEventListener('click', () => panel(`<b>退回重考：${esc(sh(b.dataset.ret))}</b>
      <input type="text" class="f" id="xpRet" maxlength="200" aria-label="原因" placeholder="原因（必填），例如：電腦時鐘不準被自動交卷" style="max-width:520px">
      <div class="small soft">原本的作答、足跡和分數另外保存，不再計分；專員從頭作答，重新計 ${s.minutes} 分鐘。測驗已結束的話，要先延長結束時間。</div>`, '退回', async () => {
      const reason = $('#xpRet').value.trim();
      if (!reason) throw new Error('請填退回原因');
      const r = await X.api('x_returnAttempt', { sessionId: s.sessionId, email: b.dataset.ret, reason });
      X.toast('已退回，專員可以重新作答' + (r.hint ? '。' + r.hint : ''), r.hint ? 8000 : 3000); again();
    })));
    $$('[data-rm]', body).forEach((b) => b.addEventListener('click', async () => {
      if (!(await X.confirmBox(`把 ${b.dataset.rm} 從這場測驗移除？`, '移除', undefined, true))) return;
      try { await X.api('x_removeAssignee', { sessionId: s.sessionId, email: b.dataset.rm }); X.toast('已移除'); again(); } catch (e) { X.toast(e.message, 5000); }
    }));
    // 缺考標註（2026-12-14）：選「其他」要填 Remark；標「離職」會問要不要從常用名單移除
    $$('[data-abs]', body).forEach((sel) => sel.addEventListener('change', async () => {
      const email = sel.dataset.abs, r = sel.value, prev = ((d.roster.find((x) => x.email === email) || {}).absence || {}).r || '';
      const save = async (note) => {
        await X.api('x_setAbsence', { sessionId: s.sessionId, email, reason: r, note: note || '' });
        X.toast(r ? `${U('已標註', 'Marked')}: ${rsName(r)}` : U('已取消標註', 'Mark removed'));
        const inRo = tg ? [] : meta.rosters.filter((x) => (x.emails || []).includes(email));     // BPO 標註不能改常用名單
        if (r === 'quit' && inRo.length && (await X.confirmBox(`${email} 標為離職，要從常用名單移除嗎？\n${inRo.map((x) => x.name).join('、')}`, '移除'))) {
          const rr = await X.api('r_removeEmail', { email });
          X.toast(`已從 ${rr.removed.join('、')} 移除`);
        }
        again();
      };
      if (r === 'other') {      // 在同一格展開 Remark（2026-12-14b）
        const td = sel.parentElement;
        td.innerHTML = `<div class="stack" style="gap:6px"><b>${U('其他', 'Other')}</b><input type="text" class="f" maxlength="200" aria-label="Remark" placeholder="${U('Remark（必填），例如系統問題無法登入', 'Remark (required), e.g. could not sign in')}" style="width:100%">
          <div class="inl"><button class="btn sm" type="button" data-ok>${U('儲存', 'Save')}</button><button class="btn sm" type="button" data-no>${U('取消', 'Cancel')}</button></div></div>`;
        const inp = $('input', td), ok = $('[data-ok]', td);
        inp.focus();
        $('[data-no]', td).onclick = again;
        const go = async () => {
          const note = inp.value.trim();
          if (!note) { X.toast(U('選「其他」要填 Remark', 'Remark is required for Other')); inp.focus(); return; }
          ok.disabled = true;
          try { await save(note); } catch (e) { X.toast(e.message, 6000); ok.disabled = false; }
        };
        ok.onclick = go;
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); if (e.key === 'Escape') again(); });
        return;
      }
      sel.disabled = true;
      try { await save(''); } catch (e) { X.toast(e.message, 6000); sel.value = prev; sel.disabled = false; }
    }));
  }
  // 退回重考紀錄（2026-11-26）：講師、TL 都看得到；滑過去看誰、何時、原因
  function retakeChip(list) {
    if (!list || !list.length) return '';
    return `<span class="chip warn" title="${esc(list.map((x) => `${dtFull(x.at)}　${x.by}：${x.reason || '-'}`).join('\n'))}">退回重考 ${list.length} 次</span>`;
  }
  // ═════════════════════════════ 單場：考題內容（2026-11-24 Chris） ═════════════════════════════
  // 發佈後看這份考卷用了哪些題目：一題一列；同一案件有多題時，案件只寫在第一題。
  // 正解預設不顯示（避免投影、分享螢幕時洩題），勾「顯示正解」才出現。答對率和「成績與分析」同一個算法（db.js xResultsOf）：
  // 每位交卷專員這題的得分 ÷ 配分 的平均，沒給分的簡答不算；練習（配分 0）的選擇題用答對人數。
  const SHOW_ANS = {};
  const LET10 = 'ABCDEFGHIJ';
  function sopInfo(m, d) {
    let sp = {};
    try { sp = JSON.parse(m.sop || '{}'); } catch (_) { /* 舊資料 */ }
    const node = ((d.sops[sp.taskbot] || {}).nodes || {})[sp.start] || (sp.snap || {})[sp.start] || null;
    const name = node ? node.name || node.q || '' : '';
    return { sp, start: name ? `${name}（${sp.start}）` : sp.start || '-', steps: (sp.route || []).length, acts: (sp.acts || []).length };
  }
  function qRate(d, i, m) {
    const done = d.roster.filter((r) => r.status === 'submitted' && r.result);
    if (!done.length) return { txt: '—' };
    if (m.type === 'mc' && !(m.points > 0)) {
      const ok = done.filter((r) => MC().mcOk(m, (((r.answers || {})[i] || {}).mc || {})[m.id])).length;
      return { v: ok / done.length };
    }
    const got = done.map((r) => r.result.detail[i + ':' + m.id]).filter((v) => v !== null && v !== undefined);
    if (!got.length) return { txt: m.type === 'mc' ? '—' : '批改中' };
    if (!(m.points > 0)) return { txt: '—' };
    return { v: got.reduce((n, v) => n + v / m.points, 0) / got.length, wait: done.length - got.length };
  }
  function contentPanel(d) {
    const s = d.session, exam = s.mode === 'exam', show = !!SHOW_ANS[s.sessionId];
    const cases = d.key.cases || [];
    let no = 0;
    const rows = cases.map((kc, i) => kc.mods.map((m, qi) => {
      no++;
      const rt = qRate(d, i, m);
      const rate = rt.v === undefined ? `<span class="soft">${rt.txt}</span>`
        : `<span style="${rt.v < 0.5 ? 'color:var(--link);font-weight:700' : ''}">${Math.round(rt.v * 100)}%</span>${rt.wait ? `<div class="small soft" style="white-space:nowrap">${rt.wait} 人待給分</div>` : ''}`;
      let q = '', ans = '';
      if (m.type === 'sop') {
        const si = sopInfo(m, d);
        q = `SOP 路徑：從 ${esc(si.start)} 開始`;
        ans = `標準路線 ${si.steps} 步${si.acts ? `・操作 ${si.acts} 個` : ''}`;
      } else if (m.type === 'mc') {
        q = esc(qTxt(d, i, m));
        ans = `正解 ${MC().mcKey(m).map((x) => `${LET10[x]}. ${esc(optsOf(d, i, m)[x] || '')}`).join('、') || '（沒有設定）'}`;
      } else {
        q = esc(qTxt(d, i, m));
        ans = m.standard ? `<div class="xc-std">${esc(m.standard)}</div>` : '標準答案：（沒有填）';
      }
      // 2026-11-24 Chris：案件編號、案件標題各一欄，同一案件的題目合併成一格；題號用「案件-題」（和依題目批改、成績與分析一致）
      const n = kc.mods.length, caseCells = qi > 0 ? '' : `<td rowspan="${n}" class="xc-cid">${X.me.isTL || X.me.isTagger ? `<b class="mono">${esc(kc.caseId)}</b>` : `<a href="#/case/${esc(kc.caseId)}" target="_blank" rel="noopener" title="在新分頁打開案件的「答案與詳解」（顯示的是案件目前的內容）"><b class="mono">${esc(kc.caseId)}</b></a>`}</td>
        <td rowspan="${n}" class="xc-case">${esc(kc.title || '')}<div class="small soft">${exam && kc.weight !== undefined ? `案件 ${kc.weight} 分・` : ''}${n} 題</div></td>`;
      return `<tr class="${qi === 0 && i > 0 ? 'xc-first' : ''}">${caseCells}<td class="xc-no">${i + 1}-${qi + 1}</td>
        <td><span class="chip">${QTYPE(m.type)}${MC().mcMulti(m) && m.type === 'mc' ? '・複選' : ''}</span></td>
        <td class="xc-q">${q}${show ? `<div class="small xc-ans">${ans}</div>` : ''}</td>
        ${exam ? `<td style="text-align:right">${m.points}</td>` : ''}<td style="text-align:right">${rate}</td>${d.noteOn ? `<td class="small">${topNotes(d, i, m)}</td>` : ''}</tr>`;
    }).join('')).join('');
    return `<div class="row" style="margin-bottom:8px"><span class="small soft">${cases.length} 個案件・${no} 題${exam ? '・滿分 100 分' : ''}</span><span class="spacer"></span>
        <label class="small" style="display:inline-flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="xcAns" ${show ? 'checked' : ''}> 顯示正解</label></div>
      <div class="card scroll-x"><table class="list xc-t"><thead><tr><th style="width:84px">案件編號</th><th style="width:20%">案件標題</th><th style="width:56px">題號</th><th style="width:96px">題型</th><th>題目</th>${exam ? '<th style="width:60px;text-align:right">配分</th>' : ''}<th style="width:96px;text-align:right">答對率</th>${d.noteOn ? `<th style="width:170px">${U('最多的錯誤主因', 'Top error causes')}</th>` : ''}</tr></thead>
        <tbody>${rows}</tbody></table></div>
      <div class="small soft" style="margin-top:8px">點案件編號在新分頁打開「答案與詳解」（顯示案件目前的內容；發佈後案件若有修改，考卷仍是發佈當下的版本）。答對率在有人交卷後顯示，低於 50% 標橘色；簡答以已給分的人計算。</div>`;
  }
  // 考題內容：這題次數最多的兩個錯誤主因（只算已儲存、現在還沒拿滿分的註記）（2026-12-22）
  function topNotes(d, i, m) {
    const k = i + ':' + m.id, cnt = {};
    const need = d.roster.filter((r) => r.status === 'submitted' && r.result && noteable(m, r.result.detail[k], (r.answers || {})[i]));
    need.forEach((r) => { const n = (r.notes || {})[k]; if (n && n.r) cnt[n.r] = (cnt[n.r] || 0) + 1; });
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 2), done = Object.values(cnt).reduce((a, b) => a + b, 0);
    if (!need.length) return '<span class="soft">—</span>';
    return `${top.map(([r, c]) => `${esc(errNm(d, r))} <b>${c}</b>`).join('<br>')}<div class="soft">${U('已註記', 'Noted')} ${done} / ${need.length}</div>`;
  }
  function bindContent(d) {
    const cb = $('#xcAns');
    if (cb) cb.onchange = () => { SHOW_ANS[d.session.sessionId] = cb.checked; $('#xcBox').innerHTML = contentPanel(d); bindContent(d); };     // 只重畫這一塊，不重新讀資料
  }

  // SOP 路徑題（2026-11-21 第 3 步）：比對規則在 db.js sopGrade（路線不完整走在標準路線上就全錯；動作逐節點比對）
  //   自動判定（路線錯＝0、全對＝滿分）的不用給分；有文字要確認或操作有錯的才要講師給分
  const sopG = (m, a) => (window.RRQP_DB && window.RRQP_DB.sopGrade ? window.RRQP_DB.sopGrade(m.sop, ((a && a.sop) || {})[m.id]) : null);
  const QTYPE = (t) => (t === 'mc' ? '選擇題' : t === 'sop' ? 'SOP 路徑' : '簡答');
  // 選擇題（2026-11-23）：單選或複選；LET 字母、選項文字
  const MC = () => window.RRQP_DB;
  const mcTxt = (m, p, LET, opts) => MC().mcKey({ answer: p }).map((x) => `${LET[x]}. ${esc((opts || m.options)[x] || '')}`).join('、');
  // 切到 EN 時，題目和選項用試卷裡的英文：題目範本的 qEn、optionsEn 優先，再來是案件的英文對照（i18n.tx），都沒有就留中文（2026-12-22 Chris）
  function enOf(d, i) {
    d._en = d._en || {};
    if (!d._en[i]) {
      let b = {};
      try { b = JSON.parse(((d.paper && d.paper.cases) || [])[i] && d.paper.cases[i].body || '{}'); } catch (e) { b = {}; }
      d._en[i] = { tx: (b.i18n || {}).tx || {}, mods: Object.fromEntries((b.modules || []).map((x) => [x.id, x])) };
    }
    return d._en[i];
  }
  const qTxt = (d, i, m) => {
    if (document.documentElement.lang !== 'en') return m.q || '';
    const e = enOf(d, i), md = e.mods[m.id] || {};
    return md.qEn || e.tx[m.q] || m.q || '';
  };
  const optsOf = (d, i, m) => {
    if (document.documentElement.lang !== 'en') return m.options;
    const e = enOf(d, i), md = e.mods[m.id] || {};
    return (m.options || []).map((o, k) => (md.optionsEn || [])[k] || e.tx[o] || o);
  };
  // 練習的「答對」：逐題判定，所有題型共用（db.js qRight）；還沒判定的（例如簡答）另外列
  const mcRight = (key, r) => {
    const x = window.RRQP_DB.xRight(key, r, null);
    return `${x.n ? `答對 ${x.ok} / ${x.n} 題` : '-'}${x.wait ? `<div class="soft">${x.wait} 題沒有自動判定</div>` : ''}`;
  };

  // ═════════════════════════════ 錯誤註記（2026-12-22 Chris） ═════════════════════════════
  // 類別勾了「錯誤註記」的測驗：沒拿滿分的題目（部分給分也算；練習＝選擇題答錯）可以選錯誤主因、寫 Remark
  //   講師、BPO 標註能改（公布成績後也能改，不影響分數），TL 只看，專員看不到
  //   d.noteOn（類別有開）、d.canNote（這個人能改）、d.errReasons（原因清單）由 session() 放進 d
  function noteable(m, got, ans) { return m.points > 0 ? got !== null && got !== undefined && got < m.points - 1e-9 : m.type === 'mc' && !MC().mcOk(m, ((ans || {}).mc || {})[m.id]); }
  const errNm = (d, id) => nmOf((d.errReasons || []).find((x) => x.id === id)) || id;
  /** 註記欄位：能改＝下拉＋Remark；不能改＝文字。line＝true 時排成一行（簡答、SOP、依專員用） */
  function noteHtml(d, email, k, n, line) {
    n = n || { r: '', t: '' };
    if (!d.canNote || (X.me.isTagger && email === X.me.email)) {     // BPO 標註不能標自己的（2026-12-22g）
      const txt = n.r ? `<b>${esc(errNm(d, n.r))}</b>${n.t ? `<span class="soft">　${esc(n.t)}</span>` : ''}` : `<span class="soft">${U('未註記', 'Not noted')}</span>`;
      return line ? `<div class="small" style="margin-top:6px"><span class="soft">${U('錯誤主因', 'Error cause')}　</span>${txt}</div>` : txt;
    }
    const sel = `<select class="xn-sel" data-nr="${esc(email)}" data-k="${esc(k)}" aria-label="${U('錯誤主因', 'Error cause')}"><option value="">${U('選擇錯誤主因', 'Choose a cause')}</option>${(d.errReasons || []).filter((x) => x.active || x.id === n.r)
      .map((x) => `<option value="${esc(x.id)}" ${x.id === n.r ? 'selected' : ''}>${esc(nmOf(x))}</option>`).join('')}</select>`;
    const inp = `<input class="xn-in ${n.r === 'other' && !String(n.t || '').trim() ? 'miss' : ''}" data-nt="${esc(email)}" data-k="${esc(k)}" maxlength="200" value="${esc(n.t || '')}" aria-label="Remark" placeholder="${n.r === 'other' ? U('選「其他」要寫 Remark', 'Remark is required for Other') : U('Remark（選填）', 'Remark (optional)')}">`;
    return line ? `<div class="noteline">${sel}${inp}</div>` : { sel, inp };
  }
  /** 綁定註記欄位：nd＝還沒儲存的註記 { email: { k: { r, t } } }；cur(email, k)＝目前的註記；redraw＝選了原因後重畫 */
  function bindNotes(box, nd, cur, redraw, onDirty) {
    const put = (e, k, patch) => { const v = Object.assign({ r: '', t: '' }, cur(e, k), patch); (nd[e] || (nd[e] = {}))[k] = v; if (onDirty) onDirty(); };
    $$('select[data-nr]', box).forEach((x) => x.addEventListener('change', () => { put(x.dataset.nr, x.dataset.k, { r: x.value }); redraw(); }));
    $$('input[data-nt]', box).forEach((x) => x.addEventListener('input', () => { put(x.dataset.nt, x.dataset.k, { t: x.value }); x.classList.toggle('miss', (cur(x.dataset.nt, x.dataset.k) || {}).r === 'other' && !x.value.trim()); }));
  }
  /** 存註記：選「其他」沒寫 Remark 就擋；roster 的 notes 一起更新 */
  async function saveNotes(d, nd) {
    const out = {};
    let bad = 0;
    Object.entries(nd).forEach(([e, m]) => Object.entries(m).forEach(([k, v]) => {
      if (v.r === 'other' && !String(v.t || '').trim()) bad++;
      (out[e] || (out[e] = {}))[k] = v.r ? { r: v.r, t: String(v.t || '').trim() } : null;
    }));
    if (bad) throw new Error(U(`有 ${bad} 筆選了「其他」但沒寫 Remark`, `${bad} note(s) chose Other without a Remark`));
    if (!Object.keys(out).length) return 0;
    await X.api('x_noteMany', { sessionId: d.session.sessionId, notes: out });
    Object.entries(out).forEach(([e, m]) => { const r = d.roster.find((x) => x.email === e); if (!r) return; r.notes = Object.assign({}, r.notes); Object.entries(m).forEach(([k, v]) => { if (v) r.notes[k] = v; else delete r.notes[k]; }); delete nd[e]; });
    return Object.keys(out).length;
  }

  // ═════════════════════════════ 閱卷發佈、歷史成績 ═════════════════════════════
  // DMS 考試滿分固定 100（發佈時各案件配分合計 100），所以分數直接寫「分」（2026-11-27 原本寫 %，和名單的「64 / 100」看起來像兩種東西）
  const pctTxt = (v) => (v === null || v === undefined ? '—' : `${Math.round(v * 10) / 10} 分`);
  const numTxt = (v) => (v === null || v === undefined ? '-' : String(Math.round(v * 10) / 10));
  const rateTxt = (v) => (v === null || v === undefined ? '-' : `${Math.round(v * 100)}%`);
  const durTxt = (s) => `${Math.floor((s || 0) / 60)}:${String((s || 0) % 60).padStart(2, '0')}`;

  /** 單場成績與分析：小卡、每題表現、錯誤主因統計、名單、匯出 CSV；和單場頁同一組標題與分頁（2026-12-24） */
  async function results(id, ctx) {
    X = ctx;
    const main = X.shell(X.me.isTL ? 'results' : 'sessions', '<div class="empty-state"><span class="spin"></span></div>');
    let d;
    try { [d] = await Promise.all([X.api('x_results', { sessionId: id }), X.me.isTeacher ? window.RRQP_NT.ready().catch(() => null) : null]); } catch (e) { X.showError(e, main); return; }
    const s = d.session, st = d.stats, practice = s.mode === 'practice', again = () => results(id, X), sh = (e) => String(e).split('@')[0];
    setReasons(d.reasons); setErrs(d.errReasons);
    // 分數低到高；沒有分數的（免考、缺考、逾時未交）排最後
    const val = (r) => (practice ? r.mcRate : r.pct), none = (r) => (r.status === 'submitted' ? 0 : r.absence ? 1 : 2);
    const rows = d.rows.slice().sort((a, b) => none(a) - none(b) || (val(a) ?? 999) - (val(b) ?? 999) || a.email.localeCompare(b.email));
    const o = { view: 'results', cats: d.cats, started: d.rows.some((r) => r.status !== 'not_started'), pend: d.rows.filter((r) => r.pending).length, again };
    const nm = (k) => nmOf((d.errReasons || []).find((y) => y.id === k)) || k;
    const topOf = (q) => { const t = Object.entries(q.reasons || {}).sort((a, b) => b[1] - a[1])[0]; return t ? `${esc(nm(t[0]))}（${t[1]}）` : '—'; };
    main.innerHTML = `${sessHead(s, o)}
      ${!practice && !s.released && !X.me.isTL ? `<div class="banner warn">成績還沒公布，專員看不到。<a href="#/xsession/${esc(s.sessionId)}?view=grade">前往批改</a></div>` : ''}
      ${UI.kpis([practice ? ['平均答對率', rateTxt(st.mcRate), ''] : [U('平均', 'Average'), pctTxt(st.avg), `${U('中位數', 'Median')} ${pctTxt(st.median)}`],
        practice ? null : [U('最高／最低', 'High / low'), st.max === null ? '—' : `${numTxt(st.max)} / ${numTxt(st.min)}`, ''],
        [U('交卷／發出', 'Submitted / assigned'), `${st.submitted} / ${st.assigned}`, s.state !== 'open' ? `${U('缺考', 'Absent')} ${st.missed || 0}，${U('免考', 'Excused')} ${st.excused || 0}` : ''],
        practice ? null : [U(`低於 ${d.coachLine} 分`, `Below ${d.coachLine}`), U(`${st.coaching} 人`, String(st.coaching)), U('需輔導', 'Needs coaching'), st.coaching > 0],
        [U('需要留意', 'Flagged'), U(`${st.flagged} 人`, String(st.flagged)), '']])}
      <h2>${U('每題表現', 'By question')}</h2>
      <div class="card scroll-x"><table class="list"><thead><tr><th>${U('題號', 'No.')}</th><th>${U('題型', 'Type')}</th><th>${U('題目', 'Question')}</th><th>${U('答對率', 'Correct rate')}</th>${d.noteOn ? `<th>${U('沒拿滿分', 'Not full')}</th><th>${U('已註記', 'Noted')}</th><th>${U('最多的原因', 'Top cause')}</th>` : ''}</tr></thead><tbody>
        ${d.questions.map((q) => `<tr><td class="nowrap">${q.caseNo}-${q.no}</td><td class="nowrap">${QTYPE(q.type)}</td><td>${q.type === 'sop' ? 'SOP 路徑題' : esc(q.q || '')}</td><td>${UI.rateBar(q.rate)}</td>${d.noteOn ? `<td>${q.need || 0}</td><td>${q.noted || 0}</td><td>${topOf(q)}</td>` : ''}</tr>`).join('')}</tbody></table></div>
      <div class="small soft">${U('簡答以已給分的人計算平均得分率。', 'Short answers use the average of graded answers.')}</div>
      ${d.noteOn ? errStats(d) : ''}
      <div class="row"><h2>${U('每位專員', 'Agents')}</h2><span class="small soft">${U('分數低到高，免考和缺考排最後', 'Low to high; excused and absent last')}</span><span class="spacer"></span><button class="btn" type="button" id="xCsv">${U('匯出 CSV', 'Export CSV')}</button></div>
      <div class="card scroll-x"><table class="list"><thead><tr><th>${U('專員', 'Agent')}</th><th>${practice ? U('答對率', 'Correct rate') : U('分數', 'Score')}</th><th>${U('錯在哪', 'Missed')}</th><th>${U('作答時間', 'Time used')}</th><th>${U('離開頁面', 'Left page')}</th><th>${U('需要留意', 'Flagged')}</th><th></th></tr></thead><tbody>
        ${rows.map((r) => { const sub = r.status === 'submitted', low = r.coaching ? ` <span class="chip warn">${U('需輔導', 'Coaching')}</span>` : '';
          return `<tr><td title="${esc(r.email)}">${esc(sh(r.email))}${r.extraMin ? ` <span class="chip">加時 ${r.extraMin} 分</span>` : ''} ${retakeChip(r.retakes)}</td>
          <td>${!sub ? (r.absence ? `<span class="chip info" title="${esc(r.absence.note || '')}">${U('免考', 'Excused')}・${esc(absTxt(r.absence))}</span>` : atChip(r.status === 'not_started' && s.state !== 'open' && s.state !== 'scheduled' ? { status: 'expired' } : r)) : practice ? `<b>${rateTxt(r.mcRate)}</b>` : `<b>${r.score}</b> / ${r.total}${low}${r.raw !== r.score || r.pending ? `<div class="small soft">原始 ${r.raw} / ${r.rawTotal}${r.pending ? `・${r.pending} 題待給分` : ''}</div>` : ''}`}</td>
          <td>${wrongTxt(r.wrong) || (sub ? '—' : '')}</td><td>${sub ? durTxt(r.secs) : ''}</td><td>${sub ? (r.leaves ? `${r.leaves} 次，${durTxt(r.leaveSecs)}` : '0') : ''}</td>
          <td>${r.flags.length ? `<span class="chip warn" title="${esc(r.flags.join('\n'))}">${r.flags.length} 項</span>` : ''}</td>
          <td class="acts-c">${sub ? `<a class="btn sm" href="#/xsession/${esc(s.sessionId)}?view=grade&by=a&agent=${encodeURIComponent(r.email)}">${U('查看作答', 'View answers')}</a>` : ''}</td></tr>`; }).join('')}</tbody></table></div>
      <div class="small soft">滑過「需要留意」看是哪幾項。</div>`;
    bindHead(s, o);
    $('#xCsv').onclick = () => X.downloadCsv(`${s.sessionId}_results.csv`, [CSV_HEAD].concat(rows.map((r) => csvRow(Object.assign({ sessionId: s.sessionId, title: s.title, mode: s.mode, startAt: s.startAt }, r)))));
  }
  /** 錯在哪：1-1、2-2（部分） */
  const wrongTxt = (l) => (l || []).map((w) => esc(w.c ? `${w.c}-${w.q}` : w.label) + (w.pending ? '（待給分）' : w.partial ? '（部分）' : '')).join('、');

  // 錯誤主因統計（2026-12-22）：只算已儲存、現在還沒拿滿分的註記
  function errStats(d) {
    const tot = {};
    d.questions.forEach((q) => Object.entries(q.reasons || {}).forEach(([r, c]) => { tot[r] = (tot[r] || 0) + c; }));
    const by = Object.entries(tot).sort((a, b) => b[1] - a[1]), max = Math.max(1, ...by.map((x) => x[1]));
    const need = d.questions.reduce((n, q) => n + (q.need || 0), 0), noted = d.questions.reduce((n, q) => n + (q.noted || 0), 0);
    const nm = (id) => nmOf((d.errReasons || []).find((x) => x.id === id)) || id;
    return `<div class="card pad"><div class="row"><h2>${U('錯誤主因統計', 'Error causes')}</h2><span class="small soft">${U(`沒拿滿分 ${need} 筆，已註記 ${noted} 筆`, `Not full marks: ${need} · Noted: ${noted}`)}</span></div>
      ${by.length ? `<div class="xe-bars" style="margin-top:10px;max-width:760px">${by.map(([r, c]) => `<div class="xe-bar"><span>${esc(nm(r))}</span><span class="xe-tr"><i style="width:${Math.round((c / max) * 100)}%"></i></span><b>${c}</b></div>`).join('')}</div>` : `<div class="small soft">${U('還沒有註記', 'No notes yet')}</div>`}</div>`;
  }
  // 錯誤主因的名稱（2026-12-22）：匯出 CSV 用
  let ERRS = [];
  const setErrs = (list) => { if (Array.isArray(list)) ERRS = list; };
  // 缺考原因的名稱（2026-12-14）：x_results、x_resultsIndex 帶回來的清單；匯出 CSV 也用
  let REASONS = [];
  const setReasons = (list) => { if (Array.isArray(list)) REASONS = list; };
  const absTxt = (a) => (a ? nmOf(REASONS.find((x) => x.id === a.r)) || a.r : '');
  // 專員維度匯出（和 app.js 的變化題列合併）：一列＝某位專員的某一場
  const CSV_HEAD = ['專員', '測驗編號', '測驗名稱', '類型', '練習／考試', '開放時間', '狀態', '分數', '滿分', '百分比', '原始得分', '原始總分', '答對率', '需輔導', '錯在哪', '作答時間', '離開頁面次數', '離開總秒數', '需要留意', '交卷時間', '錯誤主因', '錯誤註記 Remark'];
  function csvRow(r) {
    const sub = r.status === 'submitted';
    return [r.email, r.sessionId, r.title, 'DMS 考題', r.mode === 'practice' ? '練習' : '考試', fmtDT(r.startAt), r.absence && !sub ? '免考：' + absTxt(r.absence) : ATT_ZH[r.status] || r.status,
      sub && r.score !== null ? r.score : '', sub && r.total !== null ? r.total : '', sub && r.pct !== null ? r.pct : '', sub && r.raw != null ? r.raw : '', sub && r.rawTotal != null ? r.rawTotal : '', sub && r.mcRate !== null ? Math.round(r.mcRate * 100) + '%' : '',
      r.coaching ? 'Y' : '', r.wrong.map((w) => w.label + (w.pending ? '（待給分）' : w.partial ? '（部分）' : '')).join('、'),
      sub ? durTxt(r.secs) : '', sub ? r.leaves : '', sub ? r.leaveSecs : '', r.flags.join('；'), sub ? fmtDT(r.submittedAt) : '',
      // 錯誤註記（2026-12-22）：「案件1 第2題：原因」，Remark 另一欄
      (r.notes || []).map((n) => `${n.label}：${nmOf(ERRS.find((x) => x.id === n.r)) || n.r}`).join('；'), (r.notes || []).filter((n) => n.t).map((n) => `${n.label}：${n.t}`).join('；')];
  }

  /** AI 建議分數（批改 X001 寫進 grades.ai）；講師按「採用」才填進給分欄 */
  function aiTip(ai, max, canGrade) {
    if (!ai) return '';
    const low = Number(ai.confidence) < 0.7;
    return `<div class="aibox ${low ? 'low' : ''}"><b>${ai.score} / ${max}</b>　信心度 ${Math.round(Number(ai.confidence) * 100)}%${low ? '，偏低請細看' : ''}<div class="small">${esc(ai.reason || '')}</div>
      ${canGrade ? `<button class="btn sm aiUse" type="button" data-v="${esc(ai.score)}">採用</button>` : ''}</div>`;
  }
  const cntDot = (cls, n, tip) => (n ? `<span class="cnt ${cls}" title="${tip}">${n}</span>` : '');
  const STD_OPEN = {};      // 標準答案展開的題目（換題、換專員再回來維持）
  /** 標準答案：太長先顯示三行，按「展開全部」看完整 */
  const stdHtml = (key, txt) => (!txt ? '<div class="stdbox"><b>標準答案</b> <span class="soft">（沒有填）</span></div>'
    : `<div class="stdbox"><div class="row"><b>標準答案</b><span class="spacer"></span><button class="btn sm" type="button" data-std="${esc(key)}" hidden>${STD_OPEN[key] ? '收合' : '展開全部'}</button></div><div class="std ${STD_OPEN[key] ? '' : 'cut'}">${esc(txt)}</div></div>`);
  function bindStd(box) {
    $$('[data-std]', box).forEach((b) => {
      const s = b.closest('.stdbox').querySelector('.std'), k = b.dataset.std;
      if (!STD_OPEN[k] && s.scrollHeight <= s.clientHeight + 4) { s.classList.remove('cut'); return; }      // 短的不用收合
      b.hidden = false;
      b.onclick = () => { STD_OPEN[k] = !STD_OPEN[k]; s.classList.toggle('cut', !STD_OPEN[k]); b.textContent = STD_OPEN[k] ? '收合' : '展開全部'; };
    });
  }

  /**
   * 閱卷批改（2026-12-24 改版）：左邊清單（題目或專員）＋右邊內容，「依題目／依專員」在同一頁切換，不重新讀資料。
   * 給分先記在 draft、錯誤註記記在 nd，換題目、換專員、切換依題目／依專員都不會不見；按儲存一次存。沒存就離開會提醒。
   */
  let qTab = {}, nFilter = {};
  function gradePanel(box, d, { by, want, canGrade, onSaved }) {
    const LET = LET10, s = d.session, sid = s.sessionId, rel = !!s.released, prac = s.mode === 'practice', sh = (e) => String(e).split('@')[0];
    const done = d.roster.filter((r) => r.status === 'submitted');
    if (!done.length) { box.innerHTML = `<div class="card empty-state">${U('還沒有人交卷', 'No one has submitted yet')}</div>`; return; }
    const qs = (d.key.cases || []).flatMap((kc, i) => kc.mods.map((m, qi) => ({ k: i + ':' + m.id, i, qi, m, kc })));
    const qOf = (i, id) => qs.find((q) => q.i === i && q.m.id === id);
    const draft = {}, nd = {}, noteOn = !!d.noteOn, canN = noteOn && d.canNote;     // draft＝{ email: { k: 分數 } }、nd＝{ email: { k: { r, t } } }，都是還沒儲存的
    const blank = (v) => v === undefined || v === null || v === '';
    const scoreOf = (r, k) => { const v = (draft[r.email] || {})[k]; return v !== undefined ? v : (r.scores || {})[k]; };
    const nCur = (e, k) => ((nd[e] || {})[k] !== undefined ? nd[e][k] : ((done.find((x) => x.email === e) || {}).notes || {})[k] || null);
    const isAuto = (r, q) => q.m.type === 'sop' && (sopG(q.m, r.answers[q.i]) || {}).auto != null;     // SOP 自動判定（路線錯＝0、全對＝滿分）不用給分
    const gotOf = (r, q) => {      // 目前的得分（改了給分還沒存的用改過的）
      if (q.m.type === 'mc') return r.result ? r.result.detail[q.k] : null;
      const v = scoreOf(r, q.k);
      if (!blank(v)) return Number(v);
      return isAuto(r, q) ? sopG(q.m, r.answers[q.i]).auto * q.m.points : null;
    };
    const need = (r, q) => noteOn && noteable(q.m, gotOf(r, q), r.answers[q.i]);
    const nWait = (r, q) => need(r, q) && !(nCur(r.email, q.k) || {}).r;
    const gWait = (r, q) => !rel && !prac && q.m.type !== 'mc' && blank(scoreOf(r, q.k)) && !isAuto(r, q);
    const lowAi = (r, q) => { const a = (r.ai || {})[q.k]; return a && Number(a.confidence) < 0.7; };
    const hasText = qs.some((q) => q.m.type !== 'mc');
    const nDirty = () => Object.values(draft).reduce((n, m) => n + Object.keys(m).length, 0) + Object.values(nd).reduce((n, m) => n + Object.keys(m).length, 0);
    const pickOf = (r, i, id) => ((r.answers[i] || {}).mc || {})[id];
    const pickTxt = (q, pick) => (pick === undefined || pick === null || !MC().mcKey({ answer: pick }).length ? `<span class="soft">${U('沒作答', 'No answer')}</span>` : `<b class="${MC().mcOk(q.m, pick) ? 'okc' : 'errc'}">${mcTxt(q.m, pick, LET, optsOf(d, q.i, q.m))}</b>`);
    const lab = (q) => `${q.i + 1}-${q.qi + 1}`;
    let curA = done.some((r) => r.email === want) || d.roster.some((r) => r.email === want) ? want : done[0].email, search = '';
    if (!qTab[sid]) qTab[sid] = keep.get('g:q:' + sid);
    const legend = (ks) => (ks.length ? `<div class="side-hr"></div><div class="side-g">${ks.map(([c, t]) => `<div class="inl"><span class="cnt ${c}"></span>${t}</div>`).join('')}</div>` : '');
    const LG = { g: ['g', '待給分'], o: ['o', 'AI 信心低'], b: ['b', U('未註記', 'Not noted')] };
    // 給分欄
    const scIn = (r, q) => { const v = scoreOf(r, q.k); return `<span class="nowrap"><input class="sc" type="number" min="0" max="${q.m.points}" step="any" data-e="${esc(r.email)}" data-k="${q.k}" value="${blank(v) ? '' : v}" aria-label="${esc(sh(r.email))} ${lab(q)} 給分"> / ${q.m.points}</span>`; };
    const scTxt = (r, q) => { const g = gotOf(r, q); return g === null || g === undefined ? '<span class="soft">—</span>' : `<b>${Math.round(g * 100) / 100}</b> / ${q.m.points}`; };
    const ansTxt = (r, q) => { const v = ((r.answers[q.i] || {}).short || {})[q.m.id] || '', zh = ((r.ai || {})[q.k] || {}).zh; return `${v ? esc(v) : `<span class="soft">（${U('沒作答', 'No answer')}）</span>`}${zh ? `<div class="soft small">中文（AI 翻譯）：${esc(zh)}</div>` : ''}`; };

    // ── 依題目 ──
    function sideQ(cur) {
      const all = { g: 0, o: 0, b: 0 };
      const items = qs.map((q) => {
        const g = done.filter((r) => gWait(r, q)), o = g.filter((r) => lowAi(r, q)).length, b = done.filter((r) => nWait(r, q)).length;
        all.g += g.length; all.o += o; all.b += b;
        const fin = !g.length && !b ? (q.m.type !== 'mc' && !rel && !prac ? '已給完' : noteOn && done.some((r) => need(r, q)) ? U('已註記', 'Noted') : '') : '';
        return `<button type="button" class="side-i ${q.k === cur.k ? 'on' : ''}" data-q="${q.k}"><span>${lab(q)}　${QTYPE(q.m.type)}</span>${cntDot('g', g.length, `待給分 ${g.length} 人`)}${cntDot('o', o, `AI 信心低 ${o} 人`)}${cntDot('b', b, U(`未註記 ${b} 人`, `${b} not noted`))}${fin ? `<span class="done-t">${fin}</span>` : ''}</button>`;
      }).join('');
      return `<nav aria-label="${U('題目', 'Questions')}">${items}${legend(['g', 'o', 'b'].filter((k) => all[k]).map((k) => LG[k]))}</nav>`;
    }
    function mcView(q, shown) {
      const picked = (r) => MC().mcKey({ answer: pickOf(r, q.i, q.m.id) });
      const right = done.filter((r) => MC().mcOk(q.m, pickOf(r, q.i, q.m.id))).length, none = done.filter((r) => !picked(r).length).length;
      return [`<div style="margin-top:8px">${U('正解', 'Answer')} ${mcTxt(q.m, q.m.answer, LET, optsOf(d, q.i, q.m)) || U('（沒有設定）', '(not set)')}</div>
          <div class="small soft">${U('答對', 'Correct')} ${right} ${U('人', '')}・${q.m.options.map((_, oi) => `${LET[oi]} ${done.filter((r) => picked(r).includes(oi)).length} ${U('人', '')}`).join('・')}・${U('沒作答', 'No answer')} ${none} ${U('人', '')}</div>`,
        `<div class="card scroll-x"><table class="list"><thead><tr><th>${U('專員', 'Agent')}</th><th>${U('選了', 'Picked')}</th>${noteOn ? `<th style="width:26%">${U('錯誤主因', 'Error cause')}</th><th style="width:34%">Remark</th>` : ''}</tr></thead><tbody>
        ${shown.map((r) => { const nh = need(r, q) ? noteHtml(d, r.email, q.k, nCur(r.email, q.k), false) : null;
          return `<tr><td title="${esc(r.email)}">${esc(sh(r.email))}</td><td>${pickTxt(q, pickOf(r, q.i, q.m.id))}</td>${!noteOn ? '' : !nh ? `<td class="small soft" colspan="2">${MC().mcOk(q.m, pickOf(r, q.i, q.m.id)) ? U('答對，不用註記', 'Correct, no note needed') : ''}</td>` : typeof nh === 'string' ? `<td colspan="2">${nh}</td>` : `<td>${nh.sel}</td><td>${nh.inp}</td>`}</tr>`; }).join('')}</tbody></table></div>`];
    }
    function shortView(q, shown) {
      const bound = q.m.bindTo ? qOf(q.i, q.m.bindTo) : null;
      return [stdHtml(sid + q.k, q.m.standard), `<div class="card scroll-x"><table class="list"><thead><tr><th style="width:12%">${U('專員', 'Agent')}</th>${bound ? `<th style="width:15%">${lab(bound)} ${U('選了', 'picked')}</th>` : ''}<th>${U('答案', 'Answer')}</th><th style="width:27%">AI 建議</th><th style="width:130px">給分</th></tr></thead><tbody>
        ${shown.map((r) => { const nt = need(r, q); return `<tr class="${nt ? 'has-n' : ''}" style="vertical-align:top"><td title="${esc(r.email)}">${esc(sh(r.email))}</td>${bound ? `<td>${pickTxt(bound, pickOf(r, q.i, bound.m.id))}</td>` : ''}
          <td style="white-space:pre-wrap;overflow-wrap:anywhere">${ansTxt(r, q)}</td><td>${aiTip((r.ai || {})[q.k], q.m.points, canGrade) || '<span class="soft">—</span>'}</td><td>${canGrade ? scIn(r, q) : scTxt(r, q)}</td></tr>
          ${nt ? `<tr class="xq-n"><td></td><td colspan="${bound ? 4 : 3}">${noteHtml(d, r.email, q.k, nCur(r.email, q.k), true)}</td></tr>` : ''}`; }).join('')}</tbody></table></div>`];
    }
    const sopTags = (g) => `${g.routeOk ? '<span class="chip ok">路線正確</span>' : `<span class="chip err">第 ${(g.diverge || 0) + 1} 步開始不同</span>`}${!g.acts || (!g.acts.length && !(g.outside || []).length) ? '' : g.actsOk === true ? '<span class="chip ok">操作正確</span>' : g.actsOk === false ? '<span class="chip err">操作有錯</span>' : '<span class="chip warn">操作需確認</span>'}${g.changes ? `<span class="chip">改過答案 ${g.changes} 次</span>` : ''}`;
    const autoTxt = (r, q) => { const g = sopG(q.m, r.answers[q.i]) || {}; return g.auto != null ? `自動 ${Math.round(g.auto * q.m.points * 100) / 100} 分` : g.suggest != null ? `建議 ${Math.round(g.suggest * q.m.points * 100) / 100} 分` : ''; };
    function sopView(q, shown) {
      const ok = done.filter((r) => (sopG(q.m, r.answers[q.i]) || {}).routeOk).length;
      return [`<div class="small soft" style="margin-top:4px">路線正確 ${ok} / ${done.length} 人。${prac ? '練習不計分，只看比對。' : '路線錯誤＝0 分，路線與操作全對＝滿分，都是自動判定，給分欄留空即可；其他要講師給分。'}</div>`,
        shown.map((r) => { const g = sopG(q.m, r.answers[q.i]) || {};
          return `<div class="card panel"><div class="row" style="gap:8px"><b title="${esc(r.email)}">${esc(sh(r.email))}</b>${sopTags(g)}<span class="spacer"></span>${prac ? '' : `${canGrade ? '給分 ' + scIn(r, q) : scTxt(r, q)}<span class="small soft">${autoTxt(r, q)}</span>`}</div>
            <details ${shown.length === 1 ? 'open' : ''}><summary class="btn sm">看比對</summary>${window.RRQP_CASES.sopReview(q.m.sop, ((r.answers[q.i] || {}).sop || {})[q.m.id], d.sops, (d.key || {}).finals)}</details>
            ${need(r, q) ? noteHtml(d, r.email, q.k, nCur(r.email, q.k), true) : ''}</div>`; }).join('')];
    }
    function viewQ() {
      const cur = qs.find((q) => q.k === qTab[sid]) || qs.find((q) => q.m.type === 'short') || qs[0];
      qTab[sid] = cur.k; keep.set('g:q:' + sid, cur.k);
      // 錯誤註記的篩選（2026-12-22）：全部｜只看沒拿滿分｜還沒註記
      const nf = noteOn ? nFilter[sid] || 'all' : 'all', needN = done.filter((r) => need(r, cur)), left = needN.filter((r) => nWait(r, cur)).length;
      const shown = nf === 'all' ? done : needN.filter((r) => nf === 'need' || nWait(r, cur));
      const bound = cur.m.bindTo && cur.m.type === 'short' ? qOf(cur.i, cur.m.bindTo) : null;
      const [head, list] = cur.m.type === 'mc' ? mcView(cur, shown) : cur.m.type === 'sop' ? sopView(cur, shown) : shortView(cur, shown);
      return [sideQ(cur), `<div class="card pad"><div class="small soft">${U('案件', 'Case')} ${cur.i + 1}・${esc(cur.kc.caseId)}${prac ? '' : `・${cur.m.points} ${U('分', 'pts')}`}${cur.m.type === 'mc' && MC().mcMulti(cur.m) ? U('・複選', ' · multiple') : ''}${bound ? `・說明 ${lab(bound)} 的選擇（正解 ${MC().mcKey(bound.m).map((n) => LET[n]).join('、')}）` : ''}</div>
          <div class="qttl">${cur.m.type === 'sop' ? `SOP 路徑：從 ${esc(sopInfo(cur.m, d).start)} 開始` : esc(qTxt(d, cur.i, cur.m))}</div>${head}</div>
        ${noteOn ? `<div class="row"><span class="xs-seg">${[['all', U('全部', 'All')], ['need', cur.m.type === 'mc' ? U('只看答錯', 'Wrong only') : U('只看沒拿滿分', 'Not full marks')], ['left', U('還沒註記', 'Not noted yet')]].map(([k, n]) => `<a href="#" class="${nf === k ? 'on' : ''}" data-nf="${k}">${n}</a>`).join('')}</span><span class="small soft">${U(`要註記 ${needN.length} 人，已註記 ${needN.length - left} 人`, `To note: ${needN.length} · Noted: ${needN.length - left}`)}</span></div>` : ''}
        ${shown.length ? list : `<div class="card empty-state">${U('沒有符合的專員', 'No matching agents')}</div>`}`];
    }
    // ── 依專員 ──
    const total = (r) => (!r.result ? '' : prac ? (() => { const v = window.RRQP_DB.xRight(d.key, r, null); return v.n ? `${v.ok}/${v.n}` : '—'; })() : r.result.score);
    function sideA() {
      const all = { g: 0, b: 0 };
      const list = d.roster.slice().sort((a, b) => (a.status === 'submitted' ? 0 : 1) - (b.status === 'submitted' ? 0 : 1));
      const items = list.map((r) => {
        const sub = r.status === 'submitted', g = sub ? qs.filter((q) => gWait(r, q)).length : 0, b = sub ? qs.filter((q) => nWait(r, q)).length : 0;
        all.g += g; all.b += b;
        return `<button type="button" class="side-i ${r.email === curA ? 'on' : ''}" data-ag="${esc(r.email)}" title="${esc(r.email)}" ${search && !r.email.includes(search) ? 'hidden' : ''}><span>${esc(sh(r.email))}</span>${cntDot('g', g, `待給分 ${g} 題`)}${cntDot('b', b, U(`未註記 ${b} 題`, `${b} not noted`))}<span class="${sub ? '' : 'small soft'}">${sub ? total(r) : r.absence ? U('免考', 'Excused') : r.status === 'in_progress' ? U('作答中', 'In progress') : s.state === 'open' || s.state === 'scheduled' ? U('未開始', 'Not started') : U('逾時未交', 'Expired')}</span></button>`;
      }).join('');
      return `<nav aria-label="${U('專員', 'Agents')}"><div class="side"  style="border:0;padding:0;position:static;max-height:none"><input type="search" class="f" id="agQ" placeholder="${U('搜尋專員', 'Search agent')}" value="${esc(search)}"></div>${items}${legend(['g', 'b'].filter((k) => all[k]).map((k) => LG[k]))}</nav>`;
    }
    function viewA() {
      const r = d.roster.find((x) => x.email === curA), sub = r.status === 'submitted', order = done.map((x) => x.email), at = order.indexOf(curA);
      const note = (q) => (need(r, q) ? noteHtml(d, r.email, q.k, nCur(r.email, q.k), true) : '');
      const meta = !sub ? '' : [`${dt(r.submittedAt)} ${U('交卷', 'submitted')}`, esc(window.RRQP_CASES.leaveSummary(r.track)), prac ? mcRight(d.key, r).replace(/<[^>]*>/g, ' ') : `目前 ${r.result.score} / ${r.result.total} 分（原始 ${r.result.raw} / ${r.result.rawTotal}）${r.result.pending ? `・${r.result.pending} 題待給分` : ''}`].join('・');
      return [sideA(), `<div class="card pad"><div class="row"><h2 title="${esc(r.email)}">${esc(sh(r.email))}</h2>${atChip(r.status === 'not_started' && s.state !== 'open' && s.state !== 'scheduled' ? { status: 'expired' } : r)}${retakeChip(r.retakes)}<span class="spacer"></span>
          <button class="btn sm" type="button" data-go="${esc(order[at - 1] || '')}" ${at > 0 ? '' : 'disabled'}>${U('上一位', 'Previous')}</button><button class="btn sm" type="button" data-go="${esc(order[at + 1] || '')}" ${at >= 0 && at < order.length - 1 ? '' : 'disabled'}>${U('下一位', 'Next')}</button></div>${meta ? `<div class="small soft">${meta}</div>` : ''}</div>
        ${!sub ? `<div class="card empty-state">${U('這位專員沒有交卷', 'This agent did not submit')}</div>` : (d.key.cases || []).map((kc, i) => {
          const a = r.answers[i] || {}, paper = JSON.parse((d.paper.cases[i] || {}).body || '{}');
          return `<b>${U('案件', 'Case')} ${i + 1}・${esc(kc.caseId)} ${esc(kc.title || '')}</b><div class="agcase"><div class="card" style="padding:6px 18px 14px">${kc.weight !== undefined && !prac ? `<div class="small soft" style="padding-top:8px">本案件 ${kc.weight} 分</div>` : ''}${kc.mods.map((m, qi) => {
            const q = qs.find((y) => y.i === i && y.m.id === m.id);
            const b = m.type === 'mc' ? `${U('專員：', 'Agent: ')}${pickTxt(q, (a.mc || {})[m.id])}${MC().mcOk(m, (a.mc || {})[m.id]) ? '' : `　${U('正解', 'Answer')} ${mcTxt(m, m.answer, LET, optsOf(d, i, m))}`}`
              : m.type === 'sop' ? `<div class="inl" style="margin-top:4px">${sopTags(sopG(m, a) || {})}</div>${window.RRQP_CASES.sopReview(m.sop, (a.sop || {})[m.id], d.sops, (d.key || {}).finals)}`
              : `<div class="reply">${ansTxt(r, q)}</div>${stdHtml(sid + q.k, m.standard)}`;
            return `<div class="qa"><div class="h"><span class="n">${lab(q)}</span><span>${m.type === 'sop' ? `SOP 路徑：從 ${esc(sopInfo(m, d).start)} 開始` : esc(qTxt(d, i, m))}</span>${prac ? '' : `<span class="nowrap">${m.type === 'mc' || !canGrade ? scTxt(r, q) : ''}</span>`}</div>
              <div class="b">${b}${m.type === 'mc' ? '' : `<div style="margin-top:8px">${aiTip((r.ai || {})[q.k], m.points, canGrade)}</div>${canGrade && !prac ? `<div style="margin-top:8px">給分 ${scIn(r, q)} <span class="small soft">${m.type === 'sop' ? autoTxt(r, q) : ''}</span></div>` : ''}`}${note(q)}</div></div>`;
          }).join('')}</div>${window.RRQP_CASES.footprint(paper, r.track, i, a, kc)}</div>`; }).join('')}`];
    }

    // ── 儲存 ──
    async function saveAll() {
      const emails = Object.keys(draft).filter((e) => Object.keys(draft[e]).length);
      if (emails.length) {
        const scores = {};
        emails.forEach((e) => { const r = done.find((x) => x.email === e); scores[e] = Object.assign({}, r.scores || {}, draft[e]); });
        await X.api('x_gradeMany', { sessionId: sid, scores });
        emails.forEach((e) => { const r = done.find((x) => x.email === e); r.scores = scores[e]; r.result = MC().xScore(d.key, { answers: r.answers }, { scores: r.scores }); delete draft[e]; });
        // 給分改成滿分的題目，還沒存的註記不送（2026-12-22）
        Object.entries(nd).forEach(([e, m]) => { const r = done.find((x) => x.email === e); Object.keys(m).forEach((k) => { const q = qs.find((y) => y.k === k); if (r && q && !need(r, q)) delete m[k]; }); });
      }
      const n = await saveNotes(d, nd);
      if (onSaved) onSaved();
      X.toast(emails.length ? `已儲存 ${emails.length} 位專員的給分${n ? `、${n} 位的註記` : ''}` : n ? U(`已儲存 ${n} 位專員的註記`, `Notes saved for ${n} agent(s)`) : U('沒有要儲存的內容', 'Nothing to save'));
    }
    const bar = () => {
      if (!canGrade && !canN) return '';
      const n = nDirty(), nm = canGrade ? (canN ? '儲存給分與註記' : '儲存給分') : U('儲存註記', 'Save notes');
      const next = by === 'a' ? done[done.findIndex((r) => r.email === curA) + 1] : null;
      return `<div class="savebar"><b id="gvN">${n ? U(`${n} 筆還沒儲存`, `${n} not saved`) : U('沒有未儲存的內容', 'Everything is saved')}</b><span class="small soft">${by === 'q' ? U('切換題目不會不見', 'Switching questions keeps them') : U('切換專員不會不見', 'Switching agents keeps them')}</span><span class="spacer"></span>
        <button class="btn ${next ? '' : 'brand'}" type="button" data-sv>${nm}</button>${next ? `<button class="btn brand" type="button" data-sv="${esc(next.email)}">${U('儲存並看下一位', 'Save and next')}</button>` : ''}</div>`;
    };
    const mark = () => { const n = nDirty(), b = $('#gvN', box); if (b) b.textContent = n ? U(`${n} 筆還沒儲存`, `${n} not saved`) : U('沒有未儲存的內容', 'Everything is saved'); };
    function render() {
      const g = done.reduce((n, r) => n + qs.filter((q) => gWait(r, q)).length, 0), nn = done.reduce((n, r) => n + qs.filter((q) => nWait(r, q)).length, 0), top = $('.split > nav', box) ? $('.split > nav', box).scrollTop : 0;
      const [side, main] = by === 'q' ? viewQ() : viewA();
      box.innerHTML = `<div class="fbar"><span class="xs-seg"><a href="#" class="${by === 'q' ? 'on' : ''}" data-by="q">${U('依題目', 'By question')}</a><a href="#" class="${by === 'a' ? 'on' : ''}" data-by="a">${U('依專員', 'By agent')}</a></span>
          <span class="soft">${[`${done.length} / ${d.roster.length} ${U('人交卷', 'submitted')}`, !canGrade && !g ? '' : g ? `待給分 ${g} 份` : hasText ? '都給分了' : '', nn ? U(`未註記 ${nn} 份`, `${nn} not noted`) : ''].filter(Boolean).join('・')}</span><span class="spacer"></span>
          ${canGrade && hasText ? '<label class="small">AI 信心度達 <input id="xTh" type="number" class="f" min="0" max="1" step="0.05" value="0.85" style="width:76px"></label><button class="btn" type="button" id="xUseAll">採用 AI 分數</button><button class="btn" type="button" id="xCmd">複製批改指令</button>' : ''}</div>
        ${canGrade && hasText ? '<div class="small soft">「採用 AI 分數」套用到所有題目，已經有分數的不會被覆蓋；採用後要按「儲存給分」才算數。批改指令貼到 SeaTalk 的 @RRTP Assistant。</div>' : ''}
        ${noteOn && !X.me.isTL ? `<div class="small soft">${U('這個類別有開錯誤註記：沒拿滿分的人（部分給分也算）可以選錯誤主因、寫 Remark。公布成績後也能改，不影響分數，專員看不到。', 'Error notes are on for this category: for anyone without full marks (partial credit included), choose an error cause and add a Remark. Notes can be changed after results are released, do not affect scores, and agents cannot see them.')}</div>` : ''}
        <div class="split ${by === 'a' ? 'w' : ''}">${side}<div>${main}${bar()}</div></div>`;
      const nav = $('.split > nav', box); nav.scrollTop = top;
      bind();
    }
    const url = () => history.replaceState(null, '', `#/xsession/${sid}?view=grade&by=${by}${by === 'a' ? '&agent=' + encodeURIComponent(curA) : ''}`);
    function bind() {
      $$('[data-by]', box).forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); by = b.dataset.by; keep.set('g:by', by, 1); url(); render(); }));
      $$('[data-q]', box).forEach((b) => b.addEventListener('click', () => { qTab[sid] = b.dataset.q; render(); }));
      const goA = (em) => { curA = em; url(); render(); window.scrollTo({ top: 0 }); };
      $$('[data-ag], [data-go]', box).forEach((b) => b.addEventListener('click', () => goA(b.dataset.ag || b.dataset.go)));
      const aq = $('#agQ', box); if (aq) aq.oninput = () => { search = aq.value.trim().toLowerCase(); $$('[data-ag]', box).forEach((b) => { b.hidden = !!search && !b.dataset.ag.includes(search); }); };
      $$('[data-nf]', box).forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); nFilter[sid] = b.dataset.nf; render(); }));
      const put = (x) => { const m = draft[x.dataset.e] || (draft[x.dataset.e] = {}); m[x.dataset.k] = x.value === '' ? null : Number(x.value); mark(); };
      $$('input.sc', box).forEach((x) => { x.addEventListener('input', () => put(x)); x.addEventListener('change', () => { if (noteOn) setTimeout(render); }); });     // 給分改了，註記欄跟著出現或消失
      bindNotes(box, nd, nCur, render, mark);
      bindStd(box);
      $$('.aiUse', box).forEach((b) => b.addEventListener('click', () => {
        const inp = $('input.sc', b.closest('.qa') || b.closest('tr'));
        if (inp) { inp.value = b.dataset.v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); }
      }));
      const cmd = $('#xCmd', box);
      if (cmd) cmd.onclick = async () => { const txt = '批改 ' + sid; try { await navigator.clipboard.writeText(txt); X.toast(`已複製「${txt}」，貼到 SeaTalk 的 @RRTP Assistant`); } catch (e) { X.toast(txt); } };
      const all = $('#xUseAll', box);
      if (all) all.onclick = () => {
        const th = Number($('#xTh', box).value) || 0;
        let n = 0;
        done.forEach((r) => Object.entries(r.ai || {}).forEach(([k, a]) => { if (blank(scoreOf(r, k)) && Number(a.confidence) >= th) { (draft[r.email] || (draft[r.email] = {}))[k] = Number(a.score); n++; } }));
        render();
        X.toast(n ? `已填入 ${n} 筆 AI 分數，確認後按「儲存給分」` : '沒有符合的 AI 分數（已有分數的不會覆蓋）');
      };
      $$('[data-sv]', box).forEach((b) => b.addEventListener('click', async () => {
        b.disabled = true;
        try { if (nDirty()) await saveAll(); else if (!b.dataset.sv) X.toast(U('沒有要儲存的內容', 'Nothing to save')); if (b.dataset.sv) goA(b.dataset.sv); else render(); }
        catch (e) { X.toast(e.message, 5000); b.disabled = false; }
      }));
    }
    render();
    X.setLeaveGuard(() => {
      const n = nDirty(), who = [...new Set(Object.keys(draft).filter((e) => Object.keys(draft[e]).length).concat(Object.keys(nd).filter((e) => Object.keys(nd[e]).length)))].map(sh);
      return !n || { title: U(`還有 ${n} 筆給分或註記沒儲存`, `${n} score(s) or note(s) not saved`), body: who.slice(0, 8).join('、') + (who.length > 8 ? '…' : ''),
        save: async () => { try { await saveAll(); return true; } catch (e) { X.toast(e.message, 5000); return false; } } };
    });
  }

  // ═════════════════════════════ 專員：入口（開始作答前） ═════════════════════════════
  async function entry(id, ctx) {
    X = ctx;
    const main = X.shell('', '<div class="empty-state"><span class="spin"></span></div>');
    let d;
    try { d = await X.api('x_open', { sessionId: id }); } catch (e) { X.showError(e, main); return; }
    const s = d.session, a = d.attempt;
    UI.title(s.title);
    if (a.status === 'in_progress') return window.RRQP_CASES.take(main, d, X);
    if (a.status === 'submitted') {
      try { return window.RRQP_CASES.take(main, await X.api('x_result', { sessionId: id }), X, { result: true, review: /[?&]review=1/.test(location.hash) }); } catch (e) { X.showError(e, main); return; }
    }
    const msg = a.status === 'expired' ? U('作答時間已過，沒有交卷。', 'Time ran out before you submitted.') : s.state === 'scheduled' ? U(`測驗尚未開始，開放時間：${dt(s.startAt)}`, `This quiz has not started yet. Opens: ${dt(s.startAt)}`) : s.state !== 'open' ? U('測驗已結束。', 'This quiz has ended.') : '';
    main.innerHTML = `<div class="stack" style="max-width:800px;margin:0 auto;width:100%;gap:14px">
      ${UI.head({ back: [X.me.isTeacher ? '#/mine' : '#/', U('我的測驗', 'My quizzes')], title: esc(s.title), chips: stChip(s.state), meta: `${U('DMS 考題', 'DMS quiz')}・${MODE(s)}` })}
      ${UI.strip([[U('開放時間', 'Open'), rangeH(s.startAt, s.endAt)], [U('作答時間', 'Time limit'), U(`${s.minutes} 分鐘`, `${s.minutes} min`)], [U('內容', 'Content'), U(`${s.caseCount} 個案件・${s.questionCount} 題`, `${s.caseCount} cases · ${s.questionCount} questions`)]])}
      <div class="card pad"><b>${U('開始前請注意', 'Before you start')}</b><ul class="rules">${[U('畫面和 DMS 一樣：在右側「考題」分頁作答，上方可以切換案件。', 'The screen works like DMS: answer in the Questions tab on the right, and switch cases at the top.'),
        U('作答會自動儲存。', 'Answers are saved automatically.'), U('作答過程會記錄（瀏覽的區塊、開啟的照片與影片、離開考試頁面的時間），講師看得到。', 'Your activity (sections viewed, photos and videos opened, time away from the page) is recorded and visible to the trainer.'),
        shuffleTxt(s.shuffle) ? U(`每位專員看到的順序不同（${shuffleTxt(s.shuffle)}）。`, `The order is different for each person (${shuffleTxt(s.shuffle).toLowerCase()}).`) : ''].filter(Boolean).map((v) => `<li>${v}</li>`).join('')}</ul></div>
      ${msg ? `<div class="banner warn">${esc(msg)}</div>` : `<div class="row"><span class="soft">${U(`按「開始作答」後 ${s.minutes} 分鐘計時立即開始，無法暫停。`, `The ${s.minutes}-minute timer starts when you click Start and cannot be paused.`)}</span><span class="spacer"></span><button class="btn brand big" type="button" id="xGo">${U('開始作答', 'Start')}</button></div>`}</div>`;
    const go = $('#xGo');
    if (go) go.onclick = async () => {
      go.disabled = true;
      try { window.RRQP_CASES.take(main, await X.api('x_start', { sessionId: id }), X); } catch (e) { X.toast(e.message, 5000); go.disabled = false; }
    };
  }

  window.RRQP_EXAM = { session, entry, results, wrongTxt, durTxt, CSV_HEAD, csvRow, tagSessions, setErrs,
    modeTxt: MODE, pctTxt, rateTxt, newForm: (box, ctx, copyId, srcRow) => { X = ctx; return createForm(box, copyId, srcRow); },
    setReasons, absTxt, rosters: (box, ctx) => { X = ctx; return rosterAdmin(box); } };
})();
