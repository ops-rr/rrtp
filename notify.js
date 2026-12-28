/* RR AI Training Platform — SeaTalk 通知的畫面（2026-12-28）
 * 新增測驗的「SeaTalk 通知」、單場的「通知」分頁、設定頁的「通知範本」「通知預設」。規則在 ntcore.js，讀寫在 db.js 的 nt_*。
 */
(() => {
  'use strict';
  const NT = window.RRTP_NT_CORE, { esc, U, confirmBox } = window.RRQP_UI;
  const $ = (s, el) => (el || document).querySelector(s), $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const api = (a, p) => window.RRQP_DB.api(a, p), L = (x) => U(x[0], x[1]);
  let META = null, metaAt = 0, seq = 1;
  /** 範本、群組、單位：一分鐘內不重讀 */
  async function ready(force) { if (force || !META || Date.now() - metaAt > 60000) { META = await api('nt_meta'); metaAt = Date.now(); } return META; }
  const on = (kind) => !!(META && META.on[kind]);
  const setMeta = (m) => { META = m; metaAt = Date.now(); };

  const HOW = () => [['hook', U('系統帳號（webhook）發到群組', 'Webhook to a group')], ['bot', U('Bot 發到群組，可以 @ 人', 'Bot to a group (can mention)')], ['dm', U('Bot 私訊（限 TW）', 'Bot direct message (TW only)')]];
  const WHO = () => [['none', U('不 @ 人', 'No mention')], ['all', U('應考專員', 'Assigned agents')], ['sub', U('有交卷的專員', 'Agents who submitted')], ['abs', U('缺考的專員', 'Absent agents')], ['unit', U('RRACT 的單位', 'RRACT unit')], ['custom', U('指定的人', 'Specific people')]];
  const nm = (l, k) => (l.find((x) => x[0] === k) || [])[1] || k;
  const gName = (c) => (META.groups.find((g) => g.code === c) || {}).name || c;
  const unitOf = (c) => META.units.find((u) => u.code === c);
  const p2 = (n) => String(n).padStart(2, '0');
  const fmt = (ms) => { const x = NT.tw(ms); return `${x.m + 1}/${x.d}${U(`（${'日一二三四五六'[x.w]}）`, ' ')}${p2(x.h)}:${p2(x.i)}`; };
  const opts = (l, v, off) => l.map(([k, n]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''} ${off && off(k) ? 'disabled' : ''}>${esc(n)}</option>`).join('');
  const whenTxt = (n) => (n.when === 'before' ? U(`開始前 ${n.min} 分鐘`, `${n.min} min before start`) : Number(n.min) ? U(`公布成績後 ${n.min} 分鐘`, `${n.min} min after release`) : U('公布成績時', 'On release'));
  const howTxt = (n) => { const w = n.who === 'unit' ? (unitOf(n.unit) || {}).name || U('未選單位', 'no unit') : nm(WHO(), n.who); return n.how === 'dm' ? `${U('Bot 私訊', 'Direct message')}・${w}` : `${n.how === 'hook' ? U('系統帳號', 'Webhook') : 'Bot'} → ${n.grp ? gName(n.grp) : U('未選群組', 'no group')}・${n.who === 'none' ? w : '@ ' + w}${n.how === 'bot' && n.thr === false ? U('・單獨發', ' · separate') : ''}`; };
  /** 訊息裡 @ 的樣子（畫面用）：單位、指定的人列出每一位，其他寫人數 */
  function atText(n, q) {
    if (n.who === 'unit') return ((unitOf(n.unit) || {}).mem || []).map((x) => '@' + x.n).join(' ') || '@—';
    if (n.who === 'custom') return NT.mails(n.mails).map((x) => '@' + x.split('@')[0]).join(' ') || '@—';
    return `@${nm(WHO(), n.who)}${n.who === 'all' || q.res ? U(`（${NT.people(n, q).length} 人）`, ` (${NT.people(n, q).length})`) : ''}`;
  }
  function planTxt(n, q, now) {
    const s = NT.schedule(n, q, 0, now || Date.now());
    if (s.st === 'wait') return U('公布成績後發送', 'Sent after release');
    if (s.st === 'skip') return n.when === 'after' ? U('練習沒有公布成績，這則不會發', 'Practice has no release: will not be sent') : U('測驗已開始，這則不會發', 'Already started: will not be sent');
    return s.at <= Date.now() + 1000 ? U('已過提醒時間，存好後馬上發送', 'Past the reminder time: sent right after saving') : U(`預計 ${fmt(s.at)} 發送`, `Scheduled ${fmt(s.at)}`);
  }
  const preview = (n, q, body) => `<div class="nt-st"><div class="who"><span class="av">${n.how === 'hook' ? 'SYS' : 'BOT'}</span>${n.how === 'dm' ? esc(U('私訊給 TW 收件人', 'Direct message to TW recipients')) : esc(n.grp ? gName(n.grp) : U('未選群組', 'No group'))}</div><div class="bub">${body || NT.render(n, q, `<span class="at">${esc(atText(n, q))}</span>`, { text: esc, bad: (s) => `<span class="bad">${esc(s)}</span>` }).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`)}</div></div>`;

  // ───────── 一則通知的編輯區（範本、測驗共用） ─────────
  function form(n, q, tpl) {
    const el = (k, body) => `<span class="k">${k}</span><div>${body}</div>`, u = unitOf(n.unit), gs = META.groups.filter((g) => g.via === n.how).map((g) => [g.code, g.name]);
    if (n.grp && !gs.some((g) => g[0] === n.grp)) gs.push([n.grp, gName(n.grp) + U('（不能用）', ' (unavailable)')]);
    const toks = NT.TOKENS.filter((x) => tpl || q.kind === 'x' || x[1] !== 'cases').concat(n.when === 'after' ? NT.TOK_REL : []), en = U('', '1');
    return `<div class="nt-body"><div class="nt-f">
      ${tpl ? el('範本名稱', `<input type="text" data-k="name" value="${esc(n.name)}" maxlength="60" style="width:420px" aria-label="範本名稱">`) : ''}
      ${el(U('發送時機', 'When'), `<div class="inl"><select data-k="when" aria-label="${U('發送時機', 'When')}">${opts([['before', U('測驗開始前', 'Before start')], ['after', U('公布成績後', 'After release')]], n.when, (k) => k === 'after' && !tpl && q.mode !== 'exam')}</select><input type="number" data-k="min" min="0" max="10080" value="${esc(n.min)}" aria-label="${U('分鐘', 'Minutes')}"> ${U('分鐘', 'min')}${n.when === 'after' ? `<span class="small soft">${U('0＝按下公布成績就發', '0 = right after release')}</span>` : ''}</div>`)}
      ${el(U('通知方式', 'Send by'), `<div class="inl"><select data-k="how" aria-label="${U('通知方式', 'Send by')}">${opts(HOW(), n.how)}</select>${n.how === 'dm' ? '' : `<select data-k="grp" aria-label="${U('群組', 'Group')}"><option value="">${U('選擇群組', 'Choose a group')}</option>${opts(gs, n.grp)}</select>`}</div>${n.how !== 'dm' && !gs.length ? `<div class="small soft">${U('沒有可用的群組。請管理員到 RRACT 的「設定 → SeaTalk 群組」勾「開放給 RRTP 使用」', 'No group available. An admin can open one to RRTP in RRACT Settings → SeaTalk groups')}</div>` : ''}`)}
      ${n.how === 'bot' ? el(U('討論串', 'Thread'), `<label class="nt-ck"><input type="checkbox" data-thr ${n.thr === false ? '' : 'checked'}> ${U('接在同一場的討論串', 'Post in this quiz\'s thread')}</label><div class="small soft">${U('同一場測驗發到同一個群組的通知收在同一串，第一則是主訊息。討論串裡的訊息比較不顯眼，要人處理的建議 @ 人；想單獨跳出來就取消勾選', 'Notifications for the same quiz and group stay in one thread. Thread replies are easy to miss, so mention people when action is needed, or untick to post separately')}</div>`) : ''}
      ${el(n.how === 'dm' ? U('發給誰', 'To') : U('@ 誰', 'Mention'), `<div class="inl"><select data-k="who" aria-label="${U('收件人', 'Recipients')}">${opts(WHO().filter(([k]) => (n.how !== 'dm' || k !== 'none') && (n.when === 'after' || (k !== 'sub' && k !== 'abs'))), n.who)}</select>${n.who === 'unit' ? `<select data-k="unit" aria-label="${U('單位', 'Unit')}"><option value="">${U('選擇單位', 'Choose a unit')}</option>${opts(META.units.map((x) => [x.code, x.name]), n.unit)}</select>` : ''}</div>
        ${n.who === 'unit' && u ? `<div class="small soft" style="margin-top:6px">${U(`目前 ${u.mem.length} 位：`, `${u.mem.length} now: `)}${esc(u.mem.map((x) => x.n).join('、'))}${U('。成員在 RRACT 的使用者名單維護，發送時用最新的', '. Managed in RRACT; the latest list is used when sending')}</div>` : ''}
        ${n.who === 'custom' ? `<textarea class="mail" data-k="mails" placeholder="${U('一行一個 email', 'One email per line')}" aria-label="${U('指定的人', 'Specific people')}">${esc(Array.isArray(n.mails) ? n.mails.join('\n') : n.mails || '')}</textarea>` : ''}`)}
      ${el(U('日期語言', 'Date language'), `<div class="seg"><button type="button" data-l="zh" class="${n.lang === 'en' ? '' : 'on'}">中文</button><button type="button" data-l="en" class="${n.lang === 'en' ? 'on' : ''}">English</button></div>`)}
      ${el(U('內容', 'Message'), `<div class="small soft" style="margin:4px 0 6px">${U('點參數插入到游標位置，發送時換成這場測驗的資料。沒放「@對象」時，@ 會放在第一行', 'Click a field to insert it at the cursor. Without @who, mentions go on the first line')}</div>
        <div class="nt-toks">${n.how === 'dm' || n.who === 'none' ? '' : `<button type="button" data-tok="${en ? '@who' : '@對象'}" class="at1">${en ? '@who' : '@對象'}</button>`}${toks.map((x) => `<button type="button" data-tok="${en ? x[1] : x[0]}" title="{${en ? x[0] : x[1]}}">${en ? x[1] : x[0]}</button>`).join('')}</div><textarea data-k="text" aria-label="${U('通知內容', 'Message')}">${esc(n.text)}</textarea>`)}
    </div><div class="nt-pv" data-pv></div></div>`;
  }
  function drawPv(box, n, q, tpl, o) {
    const c = NT.check(n, tpl ? null : q, META);
    $('[data-pv]', box).innerHTML = `<div class="row" style="margin-bottom:8px"><b>${U('預覽', 'Preview')}</b><span class="small soft">${tpl ? '用示範資料' : esc(planTxt(n, q))}</span></div>${preview(n, q)}
      ${c.err.map((x) => `<div class="banner err">${esc(L(x))}</div>`).join('')}${c.warn.map((x) => `<div class="banner warn">${esc(L(x))}</div>`).join('')}
      <div class="row" style="margin-top:12px"><button class="btn sm" type="button" data-test ${META.test ? '' : 'disabled'}>${META.test ? U(`試發到「${esc(gName(META.test))}」`, `Test to "${esc(gName(META.test))}"`) : U('試發（還沒設定試發群組）', 'Test (no test group set)')}</button><span class="small soft" data-tmsg>${META.test ? U('有 @ 的話只會 @ 你自己', 'Only you will be mentioned') : ''}</span></div>`;
    $('[data-test]', box).onclick = async (e) => {
      const b = e.currentTarget, m = $('[data-tmsg]', box);
      b.disabled = true; m.textContent = U('已送出，等 SeaTalk 發送（一分鐘左右）', 'Queued, about a minute');
      try {
        const { id } = await api('nt_test', { text: NT.render(n, q, '@@ME@@') });
        for (let i = 0; i < 30 && m.isConnected; i++) {
          await new Promise((r) => setTimeout(r, 5000));
          const s = await api('nt_state', { id });
          if (s.st !== 'plan') { m.textContent = s.st === 'sent' ? U('已發送，請看群組', 'Sent, check the group') : U('發送失敗：', 'Failed: ') + s.err; break; }
          if (i === 29) m.textContent = U('等了 2 分半還沒發，請管理員看 Apps Script 有沒有在執行', 'Not sent after 2.5 min: ask an admin to check Apps Script');
        }
      } catch (err) { m.textContent = err.message; }
      if (b.isConnected) b.disabled = false;
    };
    if (o && o.onCheck) o.onCheck(c);
  }
  /** n 直接改；again＝要重畫整區（換了選項）；o.touch＝有改過 */
  function bindForm(box, n, q, tpl, again, o) {
    const touch = (o && o.touch) || (() => {}), pv = () => drawPv(box, n, q, tpl, o);
    pv();
    $$('[data-k]', box).forEach((e) => { const k = e.dataset.k, sel = e.tagName === 'SELECT'; e.addEventListener(sel ? 'change' : 'input', () => {
      n[k] = k === 'min' ? Math.max(0, Math.round(Number(e.value) || 0)) : e.value; touch();
      if (k === 'how') { n.grp = ''; if (n.how === 'dm' && n.who === 'none') n.who = 'all'; }
      if (k === 'when' && n.when === 'before' && (n.who === 'sub' || n.who === 'abs')) n.who = 'all';
      if (sel) again(k); else pv();
    }); });
    const thr = $('[data-thr]', box); if (thr) thr.onchange = () => { n.thr = thr.checked; touch(); pv(); };
    $$('[data-l]', box).forEach((b) => { b.onclick = () => { n.lang = b.dataset.l; touch(); $$('[data-l]', box).forEach((x) => x.classList.toggle('on', x === b)); pv(); }; });
    $$('[data-tok]', box).forEach((b) => { b.onclick = () => { const t = $('textarea[data-k=text]', box); t.setRangeText(`{${b.dataset.tok}}`, t.selectionStart, t.selectionEnd, 'end'); n.text = t.value; touch(); t.focus(); pv(); }; });
  }
  const adder = () => `<div class="row nt-add"><select data-pick aria-label="${U('選擇範本', 'Choose a template')}"><option value="">${U('選擇範本', 'Choose a template')}</option>${META.tpl.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select><button class="btn" type="button" data-use>${U('加入', 'Add')}</button><button class="btn" type="button" data-blank>${U('自己寫一則', 'Write my own')}</button></div>`;
  const copyOf = (x) => Object.assign({}, x, { id: '', key: 'k' + (seq++), mails: (x.mails || []).slice() });
  const blank = (q, after) => ({ id: '', key: 'k' + (seq++), name: U('自訂', 'Custom'), when: after ? 'after' : 'before', min: after ? 0 : 10, lang: q.groups.includes('bpo') || U('', '1') ? 'en' : 'zh', how: 'bot', grp: '', who: 'none', unit: '', mails: [], text: '' });
  function bindAdder(box, q, after, add, toast) {
    $('[data-use]', box).onclick = () => { const x = META.tpl.find((y) => y.id === $('[data-pick]', box).value); if (!x) { toast(U('請先選範本', 'Choose a template first')); return; } add(copyOf(x)); };
    $('[data-blank]', box).onclick = () => add(blank(q, after));
  }

  // ───────── 新增測驗 ─────────
  /**
   * 放在新增測驗的表單裡。o＝{ kind, form 整張表單, quiz() 目前填的內容, toast }；沒開放就不顯示。
   * 回傳 { ok() 發佈前檢查並確認，回 false＝先不要發佈, list() 要送出的通知 }
   */
  function compose(box, o) {
    let list = [], open = '', touched = false, key = '', timer = null;
    const q = () => o.quiz(), keyOf = (v) => [v.cat, v.groups.join(), v.mode].join('|');
    const load = (v) => { const old = list; list = NT.defaults(META, o.kind, v.cat, v.groups, v.mode).map((x) => old.find((y) => y.from === x.id) || Object.assign(copyOf(x), { from: x.id })); key = keyOf(v); if (!list.some((n) => n.key === open)) open = ''; };
    function draw() {
      const v = q(); if (!touched && key !== keyOf(v)) load(v);
      box.innerHTML = `<div class="row"><div><h2>${U('SeaTalk 通知', 'SeaTalk notifications')}</h2><div class="small soft">${touched ? U('已改成這一場自己的設定，換類別或組別不會再自動帶入', 'Edited for this quiz: changing the category no longer reloads the defaults') : U(o.kind === 'x' ? '依類別和組別自動帶入，可以修改，只影響這一場' : '自動帶入預設的通知，可以修改，只影響這一場', 'Loaded from the defaults. Edits only affect this quiz')}</div></div><span class="spacer"></span>${touched ? `<button class="btn sm" type="button" data-reset>${U('改回預設', 'Reset')}</button>` : ''}</div>
        <div class="nt-l">${list.map((n) => { const e = NT.check(n, v, META); return `<div class="nt-c ${open === n.key ? 'open' : ''}" data-key="${n.key}"><div class="nt-h"><div class="m"><b data-w>${esc(whenTxt(n))}</b> <span class="small soft">${esc(n.name)}</span><div class="small soft">${esc(howTxt(n))}・${esc(planTxt(n, v))}</div></div>
          ${e.err.length ? `<span class="chip err">${U(`${e.err.length} 項要修正`, `${e.err.length} to fix`)}</span>` : e.warn.length ? `<span class="chip warn">${U('有提醒', 'Note')}</span>` : ''}<button class="btn sm" type="button" data-open>${open === n.key ? U('收合', 'Close') : U('編輯', 'Edit')}</button><button class="btn sm" type="button" data-del>${U('移除', 'Remove')}</button></div>${open === n.key ? form(n, v, false) : ''}</div>`; }).join('') || `<div class="empty-state small">${U('還沒有通知。不加也可以，這場就不會發。', 'No notifications. You can publish without any.')}</div>`}</div>${adder()}`;
      const rs = $('[data-reset]', box); if (rs) rs.onclick = () => { touched = false; list = []; key = ''; open = ''; draw(); };
      $$('.nt-c', box).forEach((c) => {
        const n = list.find((x) => x.key === c.dataset.key);
        $('[data-open]', c).onclick = () => { open = open === n.key ? '' : n.key; draw(); };
        $('[data-del]', c).onclick = () => { list = list.filter((x) => x !== n); touched = true; draw(); };
        if (open === n.key) bindForm(c, n, v, false, (k) => { draw(); const f = $(`[data-key="${n.key}"] [data-k="${k}"]`, box); if (f) f.focus(); }, { touch: () => { touched = true; } });
      });
      bindAdder(box, v, false, (n) => { touched = true; list.push(n); open = n.key; draw(); }, o.toast);
    }
    // 表單其他欄位改了（名稱、時間、組別、名單…）：預覽和預設跟著變
    const later = (e) => { if (box.contains(e.target) || !box.isConnected) return; clearTimeout(timer); timer = setTimeout(() => { if (box.isConnected && !box.hidden) draw(); }, 200); };
    ['input', 'change', 'click'].forEach((ev) => o.form.addEventListener(ev, later));
    ready().then(() => { if (!on(o.kind)) return; box.hidden = false; draw(); }).catch((e) => { console.warn('notify', e); });
    return {
      list: () => (box.hidden ? [] : list),
      ok: async () => {
        if (box.hidden || !list.length) return true;
        const v = q(); if (!touched && key !== keyOf(v)) load(v);
        const bad = list.find((n) => NT.check(n, v, META).err.length);
        if (bad) { open = bad.key; draw(); $(`[data-key="${bad.key}"]`, box).scrollIntoView({ block: 'start', behavior: 'smooth' }); o.toast(U('有通知還沒設定好，請看紅色的項目', 'A notification needs fixing: see the items in red'), 5000); return false; }
        draw();
        return confirmBox(`${U('發佈測驗？', 'Publish this quiz?')}\n${U(`會排入 ${list.length} 則 SeaTalk 通知：`, `${list.length} SeaTalk notifications:`)}\n${list.map((n) => `${whenTxt(n)}（${planTxt(n, v)}）：${howTxt(n)}`).join('\n')}`, U('發佈', 'Publish'));
      },
    };
  }

  // ───────── 單場的「通知」分頁 ─────────
  const ST = { sent: ['ok', '已發送', 'Sent'], wait: ['', '等公布成績', 'Waiting for release'], plan: ['info', '等待發送', 'Scheduled'], off: ['', '已取消', 'Cancelled'], skip: ['warn', '沒有發送', 'Not sent'], fail: ['err', '發送失敗', 'Failed'] };
  async function session(box, sid, o) {
    let d, draft = null, open = '';
    const load = async () => { d = await api('nt_list', { sessionId: sid }); setMeta(d.meta); };
    await load(); if (!box.isConnected) return;
    const kind = d.quiz.kind, timeOf = (n) => (n.st === 'sent' ? fmt(n.sentAt || n.doneAt || n.made) : n.st === 'plan' ? U(`預計 ${fmt(n.at)}`, `Scheduled ${fmt(n.at)}`) : n.st === 'wait' ? '' : n.doneAt ? fmt(n.doneAt) : '');
    function draw() {
      const able = d.meta.on[kind], q = d.quiz, l = draft && !draft.id ? d.list.concat(draft) : d.list;
      box.innerHTML = `<section class="card sec"><h2>${U('SeaTalk 通知', 'SeaTalk notifications')}</h2><div class="small soft">${U('每分鐘檢查一次，可能差 1～2 分鐘。發送前會再確認：測驗被刪除、提前結束或取消公布，就不會發。', 'Checked every minute. Nothing is sent if the quiz was deleted, ended early, or its results were withdrawn.')}</div>
        ${able ? '' : `<div class="banner info">${U('管理員已關閉這種測驗的通知，還沒發的不會發送。', 'Notifications are off for this quiz type. Pending ones will not be sent.')}</div>`}
        <div class="nt-l">${l.map((n) => { const ed = draft && (n === draft || draft.id === n.id), x = ed ? draft : n, s = ST[n.st] || ST.plan, isNew = n === draft, end = ['sent', 'off'].includes(n.st), id = n.id || 'new', q1 = n.res ? Object.assign({}, q, { res: n.res }) : q;
          return `<div class="nt-c ${ed || open === id ? 'open' : ''}" data-id="${esc(id)}"><div class="nt-h"><div class="m"><b>${esc(whenTxt(x))}</b> <span class="small soft">${esc(x.name || '')}${n.force ? U('（再發一次）', ' (resent)') : ''}</span><div class="small soft">${esc([howTxt(x), isNew ? '' : timeOf(n)].filter(Boolean).join('・'))}</div>${n.err && n.st !== 'plan' ? `<div class="small bad-t">${esc(n.err)}</div>` : n.err ? `<div class="small soft">${U('上次沒有成功，會再試：', 'Retrying: ')}${esc(n.err)}</div>` : ''}</div>
            ${isNew ? `<span class="chip">${U('還沒儲存', 'Not saved')}</span>` : `<span class="chip ${s[0]}">${U(s[1], s[2])}</span>`}
            ${ed ? '' : `<button class="btn sm" type="button" data-see>${open === id ? U('收合', 'Close') : U('看內容', 'View')}</button>${able && !end ? `<button class="btn sm" type="button" data-edit>${U('編輯', 'Edit')}</button>` : ''}${['wait', 'plan'].includes(n.st) ? `<button class="btn sm" type="button" data-off>${U('取消', 'Cancel')}</button>` : ''}${able && n.st === 'sent' ? `<button class="btn sm" type="button" data-again>${U('再發一次', 'Send again')}</button>` : ''}`}</div>
            ${ed ? `${form(x, q, false)}<div class="row nt-foot"><span class="bad-t" data-err role="alert"></span><span class="spacer"></span><button class="btn" type="button" data-no>${U('不改了', 'Discard')}</button><button class="btn brand" type="button" data-save>${U('儲存', 'Save')}</button></div>` : open === id ? `<div class="nt-see">${preview(n, q1)}</div>` : ''}</div>`; }).join('') || `<div class="empty-state small">${U('這一場沒有通知。', 'No notifications for this quiz.')}</div>`}</div>${able && !draft ? adder() : ''}</section>`;
      const act = async (fn, msg) => { try { await fn(); o.toast(msg); await load(); draft = null; draw(); } catch (e) { o.toast(e.message, 6000); } };
      $$('.nt-c', box).forEach((c) => {
        const n = l.find((x) => (x.id || 'new') === c.dataset.id), onc = (s, f) => { const b = $(s, c); if (b) b.onclick = f; };
        onc('[data-see]', () => { open = open === n.id ? '' : n.id; draw(); });
        onc('[data-edit]', async () => { if (draft && !(await confirmBox(U('放棄還沒儲存的那一則？', 'Discard the unsaved one?')))) return; draft = Object.assign({}, n, { mails: (n.mails || []).slice() }); draw(); });
        onc('[data-off]', async () => { if (await confirmBox(U(`取消這則通知？\n${whenTxt(n)}・${howTxt(n)}`, `Cancel this notification?\n${whenTxt(n)}`), U('取消通知', 'Cancel it'), U('不取消', 'Keep'))) act(() => api('nt_cancel', { id: n.id }), U('已取消', 'Cancelled')); });
        onc('[data-again]', async () => { if (await confirmBox(U(`再發一次？\n照原本的內容和對象再發：${howTxt(n)}`, `Send again?\n${howTxt(n)}`), U('發送', 'Send'))) act(() => api('nt_again', { id: n.id }), U('已排入，一兩分鐘內會發出', 'Queued, sent within 1–2 minutes')); });
        onc('[data-no]', () => { draft = null; draw(); });
        onc('[data-save]', async (e) => {
          const b = e.currentTarget, er = NT.check(draft, d.quiz, META).err;
          if (er.length) { $('[data-err]', c).textContent = L(er[0]); return; }
          b.disabled = true;
          try { const r = await api('nt_save', { sessionId: sid, n: draft }); draft = null; o.toast(r.st === 'wait' ? U('已儲存，公布成績後發送', 'Saved: sent after release') : U(`已儲存，預計 ${fmt(r.at)} 發送`, `Saved: scheduled ${fmt(r.at)}`)); await load(); draw(); } catch (x) { const el = $('[data-err]', c); if (el) el.textContent = x.message; b.disabled = false; }
        });
        if (draft && $('[data-pv]', c)) bindForm(c, draft, d.quiz, false, (k) => { draw(); const f = $(`[data-save]`, box); const y = f && $(`[data-k="${k}"]`, f.closest('.nt-c')); if (y) y.focus(); });
      });
      if (able && !draft) bindAdder(box, d.quiz, Date.now() > d.quiz.start, (n) => { draft = n; draw(); }, o.toast);
    }
    draw();
    return { dirty: () => !!draft };
  }

  // ───────── 設定（只有管理員） ─────────
  const DEMO = () => { const t = Date.now(), a = new Date(t + 86400000); a.setHours(9, 15, 0, 0); return NT.quizOf('x', 'X001', { title: 'Morning Test', startAt: a.getTime(), endAt: a.getTime() + 900000, minutes: 15, caseCount: 2, questionCount: 4, points: 100, mode: 'exam', assignees: Array.from({ length: 42 }, (_, i) => `a${i}@shopee.com`) }, { sub: Array.from({ length: 40 }, (_, i) => `a${i}@shopee.com`), abs: ['a40@shopee.com', 'a41@shopee.com'], avg: 82.5 }); };
  const syncTxt = () => (META.syncAt ? `群組和單位上次從 RRACT 更新：${fmt(META.syncAt)}` : '<span class="bad-t">還沒有從 RRACT 帶入群組和單位，請先設定 Apps Script（RRTP_Notify）</span>');
  async function tplTab(box, o) {
    await ready(true);
    let cur = null;      // 正在編輯的（複本，存了才算）
    const q = DEMO();
    const save = async (tpl, checkId) => { setMeta(await api('ad_ntSave', { conf: { tpl }, checkId })); };
    function draw() {
      const l = cur && !META.tpl.some((x) => x.id === cur.id) ? META.tpl.concat(cur) : META.tpl;
      box.innerHTML = `<div class="stack"><div class="row"><div class="small soft" style="flex:1">建立測驗時可以選用。修改範本不影響已經發佈的測驗。群組在 <a href="https://ops-rr.github.io/rract/" target="_blank" rel="noopener">RRACT</a> 的「設定 → SeaTalk 群組」維護，有勾「開放給 RRTP 使用」的才會出現。<br>${syncTxt()}</div>${cur ? '' : '<button class="btn brand" type="button" data-new>新增範本</button>'}</div>
        <div class="nt-l">${l.map((x) => { const ed = cur && cur.id === x.id, y = ed ? cur : x, e = ed ? [] : NT.check(x, null, META).err; return `<div class="nt-c ${ed ? 'open' : ''}" data-id="${esc(x.id)}"><div class="nt-h"><div class="m"><b>${esc(y.name || '（未命名）')}</b><div class="small soft">${esc(whenTxt(y))}・${esc(howTxt(y))}</div>${e.length ? `<div class="small bad-t">${esc(e[0][0])}</div>` : ''}</div>${ed ? '' : '<button class="btn sm" type="button" data-edit>編輯</button><button class="btn sm" type="button" data-copy>複製</button><button class="btn sm danger" type="button" data-del>刪除</button>'}</div>
          ${ed ? `${form(cur, q, true)}<div class="row nt-foot"><span class="bad-t" data-err role="alert"></span><span class="spacer"></span><button class="btn" type="button" data-no>取消</button><button class="btn brand" type="button" data-save>儲存</button></div>` : ''}</div>`; }).join('') || '<div class="empty-state small">還沒有範本</div>'}</div></div>`;
      const edit = async (x) => { if (cur && !(await confirmBox('放棄還沒儲存的修改？'))) return; cur = x; o.guard(() => cur && { title: '範本還沒儲存' }); draw(); $('.nt-c.open', box).scrollIntoView({ block: 'nearest' }); };
      const nid = () => 't' + Date.now().toString(36) + (seq++), nb = $('[data-new]', box);
      if (nb) nb.onclick = () => edit(Object.assign(blank(q), { id: nid(), name: '', text: '{測驗名稱}\n{日期} {時段}\n{測驗連結}' }));
      $$('.nt-c', box).forEach((c) => {
        const x = l.find((y) => y.id === c.dataset.id), onc = (s, f) => { const b = $(s, c); if (b) b.onclick = f; }, cp = (y) => Object.assign({}, y, { mails: (y.mails || []).slice() });
        onc('[data-edit]', () => edit(cp(x)));
        onc('[data-copy]', () => edit(Object.assign(cp(x), { id: nid(), name: (x.name + '（複製）').slice(0, 60) })));
        onc('[data-del]', async () => {
          const n = META.def.filter((d) => d.tpl.includes(x.id)).length + (META.defQ.includes(x.id) ? 1 : 0);
          if (!(await confirmBox(`刪除「${x.name}」？\n${n ? `有 ${n} 組通知預設用到它，會一起移除。` : ''}已經發佈的測驗不受影響。`, '刪除', undefined, true))) return;
          try { await save(META.tpl.filter((y) => y.id !== x.id)); o.toast('已刪除'); draw(); } catch (e) { o.toast(e.message, 5000); }
        });
        onc('[data-no]', () => { cur = null; draw(); });
        onc('[data-save]', async (e) => {
          const b = e.currentTarget; b.disabled = true;
          try { const has = META.tpl.some((y) => y.id === cur.id); await save(has ? META.tpl.map((y) => (y.id === cur.id ? cur : y)) : META.tpl.concat(cur), cur.id); cur = null; o.toast('已儲存範本'); draw(); }
          catch (er) { $('[data-err]', c).textContent = er.message; b.disabled = false; }
        });
        if (cur && cur.id === x.id) bindForm(c, cur, q, true, (k) => { draw(); const f = $(`.nt-c.open [data-k="${k}"]`, box); if (f) f.focus(); });
      });
    }
    draw();
  }
  async function defTab(box, o) {
    const [, xm] = await Promise.all([ready(true), api('x_meta')]);
    const c = { on: Object.assign({}, META.on), test: META.test, def: META.def.map((d) => Object.assign({}, d, { tpl: d.tpl.slice() })), defQ: META.defQ.slice() };
    let dirty = false;
    const boxes = (key, l) => META.tpl.map((x) => `<label class="nt-ck"><input type="checkbox" data-t="${key}" value="${esc(x.id)}" ${l.includes(x.id) ? 'checked' : ''}> ${esc(x.name)}</label>`).join('') || '<span class="soft">還沒有範本，先到「通知範本」新增</span>';
    const save = async () => { try { setMeta(await api('ad_ntSave', { conf: c })); dirty = false; o.toast('已儲存通知預設'); if (box.isConnected) draw(); return true; } catch (e) { o.toast(e.message, 5000); return false; } };
    o.guard(() => dirty && { title: '通知預設還沒儲存', save });
    function draw() {
      const cats = xm.cats.filter((x) => x.active || c.def.some((d) => d.cat === x.id)).map((x) => [x.id, x.name]), grps = xm.groups.filter((x) => x.active || c.def.some((d) => d.grp === x.id)).map((x) => [x.id, x.name]);
      box.innerHTML = `<div class="stack"><section class="card sec"><h2>哪些測驗可以用通知</h2><label class="nt-ck"><input type="checkbox" data-on="x" ${c.on.x ? 'checked' : ''}> DMS 考題</label><label class="nt-ck"><input type="checkbox" data-on="q" ${c.on.q ? 'checked' : ''}> 變化題</label><div class="small soft">關掉之後不能新增，已經排好、還沒發的也不會發。</div>
          <div class="row" style="margin-top:16px"><label for="ntTest">試發群組</label><select id="ntTest"><option value="">選擇群組</option>${opts(META.groups.map((g) => [g.code, `${g.name}（${g.via === 'bot' ? 'Bot' : '系統帳號'}）`]), c.test)}</select><span class="small soft">按「試發」時發到這裡，不會發到正式群組</span></div><div class="small soft" style="margin-top:8px">${syncTxt()}</div></section>
        <section class="card sec"><div class="row"><div style="flex:1"><h2>DMS 考題：自動帶入的範本</h2><div class="small soft">建立測驗時，選好類別和組別就帶入勾選的範本，講師可以增減。符合好幾列時合在一起，同一個範本只帶一次。</div></div><button class="btn" type="button" data-add>新增一列</button></div>
          ${c.def.length ? `<div class="scroll-x" style="margin-top:12px"><table class="list nt-t"><thead><tr><th>類別</th><th>組別</th><th>範本</th><th></th></tr></thead><tbody>${c.def.map((d, i) => `<tr data-i="${i}"><td><select data-c aria-label="類別"><option value="">選擇類別</option>${opts(cats, d.cat)}</select></td><td><select data-g aria-label="組別"><option value="">不分組別</option>${opts(grps, d.grp)}</select></td><td>${boxes(i, d.tpl)}</td><td class="acts-c"><button class="btn sm" type="button" data-x>移除</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty-state small">還沒有設定，建立測驗時不會自動帶入</div>'}</section>
        ${c.on.q ? `<section class="card sec"><h2>變化題：自動帶入的範本</h2><div class="small soft">變化題沒有類別和組別，每一場都帶入這些。</div>${boxes('q', c.defQ)}</section>` : ''}
        <div class="savebar"><span class="spacer"></span><button class="btn brand" type="button" data-save ${dirty ? '' : 'disabled'}>儲存</button></div></div>`;
      const touch = () => { dirty = true; $('[data-save]', box).disabled = false; };
      $$('[data-on]', box).forEach((x) => { x.onchange = () => { c.on[x.dataset.on] = x.checked; touch(); draw(); }; });
      $('#ntTest', box).onchange = (e) => { c.test = e.target.value; touch(); };
      $$('[data-t]', box).forEach((x) => { x.onchange = () => { const k = x.dataset.t, l = k === 'q' ? c.defQ : c.def[k].tpl, n = x.checked ? l.concat(x.value) : l.filter((y) => y !== x.value); if (k === 'q') c.defQ = n; else c.def[k].tpl = n; touch(); }; });
      $$('[data-i]', box).forEach((tr) => { const d = c.def[+tr.dataset.i]; $('[data-c]', tr).onchange = (e) => { d.cat = e.target.value; touch(); }; $('[data-g]', tr).onchange = (e) => { d.grp = e.target.value; touch(); }; $('[data-x]', tr).onclick = () => { c.def.splice(+tr.dataset.i, 1); touch(); draw(); }; });
      $('[data-add]', box).onclick = () => { c.def.push({ cat: '', grp: '', tpl: [] }); touch(); draw(); };
      $('[data-save]', box).onclick = async (e) => { if (c.def.some((d) => !d.cat)) { o.toast('有一列還沒選類別'); return; } e.currentTarget.disabled = true; if (!(await save())) $('[data-save]', box).disabled = false; };
    }
    draw();
  }

  /** 公布成績後的提示：排入幾則、有沒有出錯 */
  const relTxt = (r) => (r && r.nt ? (r.nt.err ? U('。通知沒有排入：', '. Notifications not queued: ') + r.nt.err : r.nt.n ? U(`，已排入 ${r.nt.n} 則通知`, `, ${r.nt.n} notifications queued`) : '') : '');
  window.RRQP_NT = { ready, on, compose, session, tplTab, defTab, relTxt };
})();
