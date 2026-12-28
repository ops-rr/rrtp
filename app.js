/* RR AI Training Platform V2 — 前端（資料直接讀寫 Firestore，見 db.js） */
(() => {
  'use strict';
  const CFG = window.RRQP_CONFIG || {};
  const PREVIEW = /[?&]preview=1/.test(location.search);
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* 無法儲存時忽略 */ } },
  };
  const sess = {
    get(k) { try { return sessionStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (_) { /* */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch (_) { /* */ } },
  };

  // ───────── i18n ─────────
  let lang = store.get('rrqp2:lang') === 'en' ? 'en' : 'zh';
  const I18N = {
    zh: {
      appSub: 'RR 部門線上測驗平台', signIn: '請使用公司 Google 帳號登入', signInGoogle: '使用 Google 帳號登入', navSettings: '設定', navAdmin: '管理', navSop: 'SOP 路徑圖', signOut: '登出', teacherPortal: '講師後台',
      reLogin: '登入已失效，請重新登入', noConfig: '尚未設定 config.js（firebase）', loading: '載入中…',
      guide: '使用說明', navLibrary: '案件匯入', navDrafts: '題庫生成', navSessions: '測驗管理', navResults: '歷史成績', soon: '即將推出',
      drafts: '題庫生成', newDraft: '建立草稿', name: '草稿名稱', topic: '主題', tags: '重點標籤', tagsHint: '不選代表涵蓋全部', target: '題數',
      mix: '題型配比', typeA: 'A 選擇', typeB: 'B 選擇＋原因', typeC: 'C 文字', typeG: 'G 題組', mixSum: '合計 {n} 題', create: '建立', cancel: '取消',
      created: '草稿 {id} 已建立', cmdHint: '複製下面的指令，到 SeaTalk @RRTP Assistant 貼上，Agent 會開始生成題目。',
      copy: '複製', copied: '已複製', copySessTip: '用同樣的題目與設定建立新的測驗', copyFrom: '從 {id} 複製：已帶入名稱、題目與作答時間，請改名稱、填受測者和開放時間。發佈前都可以增減題目。', copyMissing: '這些題目已停用或刪除，沒有放進來，請另外加題：', open: '開啟', copyCmd: '複製指令', refresh: '重新整理',
      colDraft: '草稿', colTopic: '主題', colProgress: '進度', colStatus: '狀態', colBy: '建立者', colUpdated: '更新時間',
      st_generating: '生成中', st_draft: '待校對', st_ready: '可發佈', generated: '已生成 {a} / {b}', reviewedN: '已校對 {a} / {b}',
      noDrafts: '還沒有草稿。按「建立草稿」開始。', back: '← 草稿',
      genBanner: 'Agent 正在生成題目（{a} / {b}）。若尚未開始，請到 SeaTalk @RRTP Assistant 貼上：',
      genAuto: '此頁每 15 秒自動更新。', markReady: '標記為可發佈', unready: '退回校對', readyDone: '草稿已標記為可發佈',
      readyNeed: '還有 {n} 題未校對', prev: '上一題', next: '下一題', save: '儲存', saved: '已儲存', saving: '儲存中…',
      markReviewed: '確認並標記已校對', unmarkReviewed: '取消已校對', reviewedTag: '已校對', notReviewed: '未校對',
      noChat: '（買賣雙方沒有聊聊）', editJson: '編輯 JSON', apply: '套用', jsonBad: 'JSON 格式錯誤：', del: '刪除', delRefill: '刪除並請 Agent 補一題', delOnly: '刪除，題數減 1',
      delConfirm: '確定刪除 {id}？', delRefillDone: '已刪除。請到 SeaTalk 再傳一次「{cmd}」補題。', delDone: '已刪除',
      unsaved: '這題有未儲存的修改，要放棄嗎？', trAll: '全部送翻譯（{n}）', trAllDone: '已送翻譯 {n} 題，排程下次執行時翻好', revAll: '全部確認（{n}）', revAllHint: '把可以確認的題目一次標記為已校對（略過格式錯誤、正解未設定、英文待翻譯的題目）', revAllConfirm: '將 {n} 題標記為已校對？{s} 題因格式錯誤、正解未設定或英文待翻譯而略過。建議先抽看幾題。', revAllDone: '已確認 {n} 題', dStCheck: '檢查內容', dStLocks: '有 {n} 處來自範例鎖定區域（底色標示），請確認意思沒變', dStRead: '讀一遍案件，確認內容合理', dStKey: '正解與判斷重點', dStNoKey: '正解未設定', dStKeySeed: '沿用範例 {id}', dStKeyAi: 'AI 判斷（請確認）', dStRev: '確認校對', dStConfirm: '確認', dStFixFirst: '先修正格式錯誤或設定正解', dStEnLater: '英文翻好後才能加入題庫', dStNext: '確認後自動跳到下一題', more: '更多', stKey: '正解與判斷重點', stKeyOk: '已填好', stKeyHow: '在下方題組點選正解、在範例資訊填判斷重點', stLock: '鎖定判斷依據', stLockNone: '尚未鎖定', stLockHow: '在下方案件內容點「鎖定」', stCheck: '審核前確認', stCheckNone: '沒有需要確認的事項', stTr: '英文翻譯', stTrN: '{n} 個欄位待翻譯', stTrOk: '英文已完成', stTrWait: '翻譯中，排程下次執行時完成', stTrAfter: '先完成第 1 步', stTrWhich: '哪些欄位', trSendShort: '送翻譯', stAppr: '核准', stApproved: '已核准', stApprReady: '可以核准', stApprNoLock: '可以核准；但沒有鎖定的範例不能拿來出題', stApprSave: '先儲存修改', stApprWait: '完成第 1、3、4 步後才能核准', unsavedDropped: '剛才未儲存的修改已放棄', saveHintOn: '有未儲存的修改', saveHintOff: '沒有需要儲存的修改', discard: '放棄修改', keep: '繼續編輯', sfTitle: '變化設定', sfHint: 'AI 改寫時用的設定：範例 → 這一題。數量、金額改了，聊聊和照片區塊要跟著對上', sfCol: '項目', sfS: '範例', sfV: '這一題', sfK_order: '訂單商品', sfK_request: '申退商品', sfK_scope: '申退範圍', sfK_deduction: '折抵', sfK_amount: '申請金額', sfRefs: 'AI 的標註（範例中哪些字、照片和設定有關）', sfNoRefs: '沒有標註',
      answerHint: '點選項可改正解', correct: '正解', setAnswer: '設為正解',
      prompt: '題目', buyer: '買家', seller: '賣家', chat: '聊聊', drc: 'DRC', drcBuyer: '買家 → 蝦皮', drcSeller: '賣家 → 蝦皮',
      request: '退貨退款申請', deduction: '折抵（折價券 / 蝦幣）', solution: '方案', amount: '金額', reason: '原因', remark: '備註', reqItems: '申退商品', orderItems: '訂單商品',
      item: '商品', variation: '規格', qty: '數量', price: '單價', subtotal: '小計', payment: '付款', method: '方式', status: '狀態', logistics: '物流',
      options: '選項', point: '判斷重點', explanation: '解析', modelAnswer: '參考答案', rubric: '評分標準', warnings: '系統提醒',
      agentHome: '目前沒有指派給你的測驗', agentHomeSub: '講師發佈測驗後，你會在這裡看到測驗連結。', none: '—',
      errTitle: '發生錯誤', sticker: '貼圖', criteria: '判斷標準',
    },
    en: {
      appSub: 'RR online quiz platform', signIn: 'Sign in with your company Google account', signInGoogle: 'Sign in with Google', navSettings: 'Settings', navAdmin: 'Admin', navSop: 'SOP Map', signOut: 'Sign out', teacherPortal: 'Trainer Console',
      reLogin: 'Your session expired. Please sign in again.', noConfig: 'config.js is not set (firebase)', loading: 'Loading…',
      guide: 'Guide', navLibrary: 'Case import', navDrafts: 'Generate', navSessions: 'Quizzes', navResults: 'History', soon: 'Coming soon',
      drafts: 'Question Builder', newDraft: 'New draft', name: 'Draft name', topic: 'Topic', tags: 'Focus tags', tagsHint: 'Leave empty to cover all', target: 'Questions',
      mix: 'Type mix', typeA: 'A Choice', typeB: 'B Choice + reason', typeC: 'C Written', typeG: 'G Question set', mixSum: 'Total {n}', create: 'Create', cancel: 'Cancel',
      created: 'Draft {id} created', cmdHint: 'Copy this command and send it to @RRTP Assistant in SeaTalk to start generating.',
      copy: 'Copy', copied: 'Copied', copySessTip: 'Create a new quiz with the same questions and settings', copyFrom: 'Copied from {id}: title, questions and duration are filled in. Rename it, add assignees and set the window. You can still add or remove questions before publishing.', copyMissing: 'These questions are retired or deleted and were left out. Add others instead:', open: 'Open', copyCmd: 'Copy command', refresh: 'Refresh',
      colDraft: 'Draft', colTopic: 'Topic', colProgress: 'Progress', colStatus: 'Status', colBy: 'Created by', colUpdated: 'Updated',
      st_generating: 'Generating', st_draft: 'In review', st_ready: 'Ready', generated: 'Generated {a} / {b}', reviewedN: 'Reviewed {a} / {b}',
      noDrafts: 'No drafts yet. Click "New draft" to start.', back: '← Drafts',
      genBanner: 'The agent is generating questions ({a} / {b}). If it has not started, send this to @RRTP Assistant in SeaTalk:',
      genAuto: 'This page refreshes every 15 seconds.', markReady: 'Mark as ready', unready: 'Back to review', readyDone: 'Draft marked as ready',
      readyNeed: '{n} question(s) not reviewed', prev: 'Previous', next: 'Next', save: 'Save', saved: 'Saved', saving: 'Saving…',
      markReviewed: 'Confirm & mark reviewed', unmarkReviewed: 'Unmark reviewed', reviewedTag: 'Reviewed', notReviewed: 'Not reviewed',
      noChat: '(No chat between buyer and seller)', editJson: 'Edit JSON', apply: 'Apply', jsonBad: 'Invalid JSON: ', del: 'Delete', delRefill: 'Delete and let the agent add one', delOnly: 'Delete, reduce count by 1',
      delConfirm: 'Delete {id}?', delRefillDone: 'Deleted. Send "{cmd}" in SeaTalk again to add a replacement.', delDone: 'Deleted',
      unsaved: 'This question has unsaved changes. Discard them?', trAll: 'Translate all ({n})', trAllDone: '{n} question(s) sent for translation', revAll: 'Confirm all ({n})', revAllHint: 'Mark every question that can be confirmed as reviewed (skips format errors, missing answers and English pending)', revAllConfirm: 'Mark {n} question(s) as reviewed? {s} skipped because of format errors, missing answers or English pending. Spot-check a few first.', revAllDone: '{n} question(s) confirmed', dStCheck: 'Check content', dStLocks: '{n} part(s) come from the sample’s locked areas (highlighted); check their meaning', dStRead: 'Read the case and check it makes sense', dStKey: 'Answer & key point', dStNoKey: 'No answer set', dStKeySeed: 'Copied from sample {id}', dStKeyAi: 'Judged by AI (please check)', dStRev: 'Confirm', dStConfirm: 'Confirm', dStFixFirst: 'Fix format errors or set the answer first', dStEnLater: 'Can be added to the bank once English is done', dStNext: 'Moves to the next question after confirming', more: 'More', stKey: 'Answer & key point', stKeyOk: 'Done', stKeyHow: 'Pick the answers in the question set below and fill in the key point', stLock: 'Lock the evidence', stLockNone: 'Nothing locked yet', stLockHow: 'Click Lock in the case below', stCheck: 'Check before approving', stCheckNone: 'Nothing to check', stTr: 'English', stTrN: '{n} field(s) to translate', stTrOk: 'English done', stTrWait: 'Translating on the next scheduler run', stTrAfter: 'Finish step 1 first', stTrWhich: 'Which fields', trSendShort: 'Translate', stAppr: 'Approve', stApproved: 'Approved', stApprReady: 'Ready to approve', stApprNoLock: 'Ready; but samples without locks cannot be used to generate questions', stApprSave: 'Save your changes first', stApprWait: 'Finish steps 1, 3 and 4 first', unsavedDropped: 'Your unsaved changes were discarded', saveHintOn: 'You have unsaved changes', saveHintOff: 'Nothing to save', discard: 'Discard', keep: 'Keep editing', sfTitle: 'Variation settings', sfHint: 'What the AI changed: sample → this question. When quantities or amounts change, the chat and photo blocks must match', sfCol: 'Item', sfS: 'Sample', sfV: 'This question', sfK_order: 'Order items', sfK_request: 'Return items', sfK_scope: 'Return scope', sfK_deduction: 'Deduction', sfK_amount: 'Request amount', sfRefs: 'AI annotations (words and photos in the sample linked to the settings)', sfNoRefs: 'No annotations',
      answerHint: 'Click an option to change the answer', correct: 'Answer', setAnswer: 'Set as answer',
      prompt: 'Question', buyer: 'Buyer', seller: 'Seller', chat: 'Chat', drc: 'DRC', drcBuyer: 'Buyer → Shopee', drcSeller: 'Seller → Shopee',
      request: 'Return / refund request', deduction: 'Deduction (voucher / coins)', solution: 'Solution', amount: 'Amount', reason: 'Reason', remark: 'Remark', reqItems: 'Requested items', orderItems: 'Order items',
      item: 'Item', variation: 'Variation', qty: 'Qty', price: 'Price', subtotal: 'Subtotal', payment: 'Payment', method: 'Method', status: 'Status', logistics: 'Logistics',
      options: 'Options', point: 'Key point', explanation: 'Explanation', modelAnswer: 'Model answer', rubric: 'Rubric', warnings: 'System notes',
      agentHome: 'No quiz assigned to you yet', agentHomeSub: 'When your trainer publishes a quiz, the link will appear here.', none: '—',
      errTitle: 'Something went wrong', sticker: 'Sticker', criteria: 'Criteria',
    },
  };
  const t = (k, vars) => String((I18N[lang][k] ?? I18N.zh[k] ?? k)).replace(/\{(\w+)\}/g, (_, v) => (vars && vars[v] !== undefined ? vars[v] : ''));
  const L = (v) => (v == null ? '' : typeof v === 'object' ? (v[lang] ?? v.zh ?? v.en ?? '') : String(v));
  function setLang(l) {
    // DMS 考題作答中：只重畫 DMS 畫面，不重新載入（避免最後幾秒的作答還沒存就被蓋掉）
    if (window.RRQP_CASES && window.RRQP_CASES.examActive && window.RRQP_CASES.examActive()) {
      lang = l; store.set('rrqp2:lang', l); document.documentElement.lang = l === 'zh' ? 'zh-Hant' : 'en';
      $$('[data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === l));
      window.RRQP_CASES.relang();
      return;
    }
    const go = () => { leaveGuard = null; lang = l; store.set('rrqp2:lang', l); document.documentElement.lang = l === 'zh' ? 'zh-Hant' : 'en'; route(); };
    const g = guardNow();
    if (g) UI.leaveBox(g).then((ok) => { if (ok) { if (g.onLeave) g.onLeave(); go(); } }); else go();
  }

  // ───────── toast & modal ─────────
  let toastTimer;
  function toast(msg, ms = 2600) {
    const el = $('#toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, ms);
  }
  // 視窗、日期、記住篩選都在 ui.js（2026-12-24）
  const UI = window.RRQP_UI, { modal, confirmBox, dt, dtFull, dtH, rangeH, keep } = UI;
  async function copyText(s) {
    try { await navigator.clipboard.writeText(s); } catch (_) {
      const ta = document.createElement('textarea'); ta.value = s; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (__) { /* */ } ta.remove();
    }
    toast(t('copied') + '：' + s);
  }

  // ───────── auth（Firebase Google 登入） ─────────
  let auth = null, me = null, authKnown = false;
  const DB = () => window.RRQP_DB;
  function signOut() {
    me = null; auth = null;
    try { DB() && DB().signOut && DB().signOut(); } catch (_) { /* */ }
    location.hash = ''; renderLogin();
  }
  function expired() { me = null; renderLogin(t('reLogin')); }

  // ───────── API（db.js） ─────────
  async function api(action, payload = {}) {
    if (!DB() || !DB().api) throw new Error((DB() && DB().error) || 'Firebase not ready');
    try { return await DB().api(action, payload); }
    catch (e) { if (/Not signed in/.test(e.message || '')) expired(); throw e; }
  }

  Object.assign(I18N.zh, { libAddTag: '新增標籤' });
  Object.assign(I18N.en, { libAddTag: 'Add tag' });
  Object.assign(I18N.zh, { unsavedTitle: '還有修改沒儲存', notSavedYet: '還沒儲存', leaveTitle: '還沒交卷', leaveGo: '離開，稍後再繼續', sessListNote: '點整列開啟：進行中的進到作答進度，待批改的直接進到閱卷批改。「待批改」＝考試已結束、還沒公布成績。' });
  Object.assign(I18N.en, { unsavedTitle: 'You have unsaved changes', notSavedYet: 'Not saved yet', leaveTitle: 'Not submitted yet', leaveGo: 'Leave and continue later', sessListNote: 'Click a row to open it. "To grade" means the exam has ended and the results are not released yet.' });

  // ───────── layout ─────────
  const app = () => $('#app');
  function langSeg() {
    return `<span class="langsw" role="group" aria-label="Language"><button type="button" data-lang="zh" class="${lang === 'zh' ? 'on' : ''}">中文</button>／<button type="button" data-lang="en" class="${lang === 'en' ? 'on' : ''}">EN</button></span>`;
  }
  function bindCommon(root) {
    $$('[data-lang]', root).forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
    const so = $('[data-signout]', root); if (so) so.addEventListener('click', signOut);
  }
  // 瀏覽器分頁名稱：列表頁＝頁面名稱；單場、案件這些頁面載入後再用 UI.title 換成「X041 閱卷批改」（2026-12-24）
  const PAGE_NAME = { library: 'navLibrary', drafts: 'navDrafts', bank: 'navBank', sessions: 'navSessions', results: 'navResults', settings: 'navSettings', sop: 'navSop', mine: 'myQuizzes' };
  function shell(active, inner) {
    UI.title(PAGE_NAME[active] ? t(PAGE_NAME[active]) : '');
    const teacher = me && me.isTeacher;
    // TL（2026-11-25）：只有「歷史成績」；SOP 路徑圖（2026-11-30）大家都有。專員的選單＝我的測驗＋SOP 路徑圖，只在這兩頁出現（測驗頁維持沒有選單）
    // 2026-12-02：SOP 路徑圖看權限設定（教學場景、SOP 全圖有一個勾就有選單）；QA 只有 SOP 路徑圖
    const sopNav = me && (me.can.sopTeach || me.can.sopFull) ? `<a href="#/sop" class="${active === 'sop' ? 'on' : ''}">${esc(t('navSop'))}</a>` : '';
    // BPO 標註（2026-12-22）：只有測驗管理（只列組別有 BPO、已公布成績的測驗）
    const nav = me && me.isQA ? `<nav class="nav" aria-label="${esc(t('teacherPortal'))}">${sopNav}</nav>` : me && me.isTagger ? `<nav class="nav" aria-label="${esc(t('teacherPortal'))}"><a href="#/sessions" class="${active === 'sessions' ? 'on' : ''}">${esc(t('navSessions'))}</a>${sopNav}</nav>` : me && me.isTL ? `<nav class="nav" aria-label="${esc(t('teacherPortal'))}"><a href="#/results" class="${active === 'results' ? 'on' : ''}">${esc(t('navResults'))}</a>${sopNav}</nav>` : teacher ? `<nav class="nav" aria-label="${esc(t('teacherPortal'))}">
        ${me.role === 'tw' ? `<a href="#/library" class="${active === 'library' ? 'on' : ''}">${esc(t('navLibrary'))}</a>` : ''}
        <a href="#/drafts" class="${active === 'drafts' ? 'on' : ''}">${esc(t('navDrafts'))}</a>
        <a href="#/bank" class="${active === 'bank' ? 'on' : ''}">${esc(t('navBank'))}</a>
        <a href="#/sessions" class="${active === 'sessions' ? 'on' : ''}">${esc(t('navSessions'))}</a>
        <a href="#/results" class="${active === 'results' ? 'on' : ''}">${esc(t('navResults'))}</a>${sopNav}${me.role === 'tw' || me.isAdmin ? `<a href="#/settings" class="${active === 'settings' ? 'on' : ''}">${esc(t('navSettings'))}</a>` : ''}</nav>`
      : me && sopNav && (active === 'mine' || active === 'sop') ? `<nav class="nav"><a href="#/mine" class="${active === 'mine' ? 'on' : ''}">${esc(t('myQuizzes'))}</a>${sopNav}</nav>` : '';
    app().innerHTML = `<header class="top">
        <div class="brandmark">RR AI Training Platform</div>
        ${nav}
        <div class="right">${me ? `<a href="guide.html#${teacher || (me && (me.isTL || me.isQA)) ? 'trainer' : 'agent'}-${lang}" target="_blank" rel="noopener">${esc(t('guide'))}</a>` : ''}${langSeg()}<button class="out" type="button" data-signout title="${esc(me ? me.email : '')}">${esc(t('signOut'))}</button></div>
      </header><main id="main">${inner}</main>`;
    bindCommon(app());
    return $('#main');
  }
  function showError(e, where) {
    const el = where || $('#main') || app();
    el.innerHTML = `<div class="banner err failbox"><div><b>${esc(t('errTitle'))}</b><div>${esc(e.message || e)}</div></div><button class="btn" type="button" data-rl>${lang === 'zh' ? '重新載入' : 'Reload'}</button></div>`;
    $('[data-rl]', el).onclick = () => route();
  }

  /** 資料沒讀到：清楚說不是沒有資料，附重新載入（2026-12-24） */
  function loadError(e, el, again) {
    if (!el) return;
    el.innerHTML = UI.loadFail(lang === 'zh' ? '資料載入失敗' : 'Could not load the data', `${lang === 'zh' ? '可能是網路不穩，請重新載入。' : 'This is likely a network problem. Please reload.'}${e && e.message ? `（${e.message}）` : ''}`, 'lfAgain');
    $('#lfAgain', el).onclick = () => { el.innerHTML = '<div class="empty-state"><span class="spin"></span></div>'; again(); };
  }

  // ───────── login ─────────
  function renderLogin(msg) {
    app().innerHTML = `<div class="login"><div class="card">
        <span class="logo" aria-hidden="true">S</span>
        <h1>RR AI Training Platform</h1>
        <div class="muted">${esc(t('appSub'))}</div>
        ${msg ? `<div class="banner warn" style="width:100%">${esc(msg)}</div>` : ''}
        <div class="small muted" style="margin-top:8px">${esc(t('signIn'))}</div>
        <button class="btn brand" id="gbtn" type="button">${esc(t('signInGoogle'))}</button>
        <div id="loginErr" class="banner err" hidden></div>
        <div style="margin-top:8px">${langSeg()}</div>
      </div></div>`;
    bindCommon(app());
    const err = (m) => { const e = $('#loginErr'); e.textContent = m; e.hidden = false; };
    if (!DB() || DB().error) { err((DB() && DB().error) || t('noConfig')); $('#gbtn').disabled = true; return; }
    $('#gbtn').onclick = async () => {
      $('#gbtn').disabled = true;
      try { await DB().signIn(); } catch (e) { err(e.message); $('#gbtn').disabled = false; }
    };
  }

  async function boot() {
    app().innerHTML = `<div class="login"><div class="muted"><span class="spin"></span> ${esc(t('loading'))}</div></div>`;
    try {
      me = await api('me');
      if (!me.isReader && !me.isTagger && !store.get('rrqp2:lang')) { lang = 'en'; document.documentElement.lang = 'en'; } // 專員預設英文（BPO 標註和講師一樣預設中文，2026-12-22）
      if (me.isTeacher && (!location.hash || location.hash === '#/')) location.hash = '#/drafts';
      // TL、BPO 標註也可能被指派考試：作答連結（#/x、#/s）不能導走（2026-12-22g）
      if (me.isTL && !/^#\/(results|xresults|agent|xsession|sop|x|s)\b/.test(location.hash)) location.hash = '#/results';
      if (me.isQA && !/^#\/sop\b/.test(location.hash)) location.hash = '#/sop';
      if (me.isTagger && !/^#\/(sessions|xsession|xresults|sop|x|s)\b/.test(location.hash)) location.hash = '#/sessions';
      route();
    } catch (e) {
      if (!auth) return;
      renderLogin(e.message);
    }
  }

  // ───────── router ─────────
  /** 給 cases.js 用的共用工具（V3 DMS 考題的畫面在另一個檔案） */
  const caseCtx = () => ({ me, api, shell, toast, confirmBox, DB, downloadCsv, showError: (e, el) => showError(e, el),
    setLeaveGuard: (fn) => { leaveGuard = fn; }, setLive: (off) => { if (liveOff) liveOff(); liveOff = off; }, title: (s) => UI.title(s), route });
  let pollTimer = null;
  let liveOff = null;   // 即時監聽的取消函式（換頁時取消）
  // 回傳 true 表示可以離開；還有東西沒存＝{ title, body, save, onLeave }，站內換頁跳 ui.js 的 leaveBox，F5、關分頁跳瀏覽器自己的提醒（2026-12-24）
  let leaveGuard = null;
  const guardNow = () => { const g = leaveGuard && leaveGuard(); return g && g !== true ? g : null; };
  window.addEventListener('beforeunload', (e) => { if (guardNow()) { e.preventDefault(); e.returnValue = ''; } });
  function route() {
    clearInterval(pollTimer); pollTimer = null;
    if (liveOff) { liveOff(); liveOff = null; }
    if (!authKnown) { app().innerHTML = `<div class="login"><div class="muted"><span class="spin"></span> ${esc(t('loading'))}</div></div>`; return; }
    if (!auth) { renderLogin(); return; }
    if (!me) { boot(); return; }
    leaveGuard = null;
    const h = location.hash.replace(/^#\/?/, '').split('?')[0];
    const [page, arg] = h.split('/');
    if (page === 's' && arg) return viewQuizEntry(decodeURIComponent(arg));
    // V3 DMS 考題測驗（exam.js）：專員作答 #/x/X001、講師單場 #/xsession/X001
    if (page === 'x' && arg && window.RRQP_EXAM) return window.RRQP_EXAM.entry(decodeURIComponent(arg), caseCtx());
    // SOP 路徑圖（2026-11-30，sopmap.js）：誰能看由「管理 → 權限設定 → 頁面權限」決定（2026-12-02）；#/sop/場景?n=節點
    if (page === 'sop' && !me.can.sopTeach && !me.can.sopFull) return viewNoAccess();
    if (page === 'sop' && window.RRQP_SOPMAP) return window.RRQP_SOPMAP.route(h.split('/').slice(1).join('/') + (location.hash.includes('?') ? '?' + location.hash.split('?')[1] : ''), caseCtx());
    if (me.isQA) { if (me.can.sopTeach || me.can.sopFull) location.hash = '#/sop'; else viewNoAccess(); return; }
    if (me.isReader && page === 'xsession' && arg && window.RRQP_EXAM) return window.RRQP_EXAM.session(decodeURIComponent(arg), caseCtx());
    // BPO 標註（2026-12-22）：測驗管理（只列組別有 BPO、已公布成績的）、單場頁（標缺考、錯誤註記）、單場成績；其他頁一律回測驗管理
    if (me.isTagger && window.RRQP_EXAM) {
      if (page === 'xsession' && arg) return window.RRQP_EXAM.session(decodeURIComponent(arg), caseCtx());
      if (page === 'xresults' && arg) return window.RRQP_EXAM.results(decodeURIComponent(arg), caseCtx());
      return window.RRQP_EXAM.tagSessions(caseCtx());
    }
    if (me.isTL) {
      if (page === 'xresults' && arg && window.RRQP_EXAM) return window.RRQP_EXAM.results(decodeURIComponent(arg), caseCtx());
      if (page === 'results' && arg) return viewSessionResults(decodeURIComponent(arg));
      if (page === 'agent' && arg) return viewAgentHistory(decodeURIComponent(arg));
      if (page !== 'x' && page !== 's') return viewResults();
    }
    if (me.isTeacher && page === 'draft' && arg) return viewDraft(decodeURIComponent(arg));
    // V3 DMS 考題（cases.js）：未上架在「案件匯入 → 未上架 DMS 考題」、上架後在「可用題庫 → DMS 考題」；編輯頁 #/case/Cxxx
    if (me.isTeacher && page === 'case' && arg && window.RRQP_CASES) return window.RRQP_CASES.route('case', decodeURIComponent(arg), caseCtx());
    if (me.isTeacher && page === 'cases') { location.replace(/tab=approved/.test(location.hash) || me.role !== 'tw' ? '#/bank?tab=cases' : '#/library?tab=cases'); return; }
    if (me.isTeacher && page === 'sessions') return viewSessions();
    if (me.isTeacher && page === 'session' && arg) return viewSession(decodeURIComponent(arg));
    if (me.isTeacher && page === 'preview' && arg) return viewPreview(decodeURIComponent(arg));
    if (me.isTeacher && page === 'mine') return viewMyQuizzes();
    if (me.isTeacher && page === 'library' && arg) return viewSample(decodeURIComponent(arg));
    if (me.isTeacher && page === 'library') return viewLibrary();
    if (me.isTeacher && page === 'bank' && arg) return viewBankItem(decodeURIComponent(arg));
    if (me.isTeacher && page === 'bank') return viewBank();
    if (me.isTeacher && page === 'grading' && arg) return viewGrading(decodeURIComponent(arg));
    if (me.isTeacher && page === 'grading') { location.replace('#/sessions?st=todo'); return; }      // 閱卷發佈併入測驗管理（2026-12-24），舊連結導到「待批改」
    if (me.isTeacher && page === 'xresults' && arg && window.RRQP_EXAM) return window.RRQP_EXAM.results(decodeURIComponent(arg), caseCtx());   // V3 DMS 考題測驗的成績
    if (me.isTeacher && page === 'results' && arg) return viewSessionResults(decodeURIComponent(arg));
    if (me.isTeacher && page === 'results') return viewResults();
    if (me.isTeacher && page === 'agent' && arg) return viewAgentHistory(decodeURIComponent(arg));
    if (me.isAdmin && page === 'admin') { location.replace('#/settings' + (location.hash.includes('?') ? '?' + location.hash.split('?')[1] : '?tab=roles')); return; }   // 管理併入設定（2026-12-24）
    if ((me.role === 'tw' || me.isAdmin) && page === 'settings') return viewSettings();
    if (me.isTeacher && (page === 'drafts' || page === '')) return viewDrafts();
    return viewMyQuizzes();
  }
  // 沒有開放的頁面（QA 還沒勾任何頁面、或 SOP 路徑圖沒勾這個身分）
  function viewNoAccess() {
    shell('', `<div class="card empty-state">${esc(t('noAccess'))}</div>`);
  }
  let lastHash = location.hash;
  window.addEventListener('hashchange', () => {
    const g = guardNow();
    if (g) {
      const to = location.hash;
      history.replaceState(null, '', lastHash || '#/');   // 先留在原頁：網址改回來，否則下次點同一個連結不會觸發
      setTimeout(() => UI.leaveBox(g).then((ok) => { if (!ok) return; if (g.onLeave) g.onLeave(); leaveGuard = null; if (location.hash === to) route(); else location.hash = to; }));
      return;
    }
    lastHash = location.hash; leaveGuard = null; route();
  });

  // ───────── 草稿列表 ─────────
  let topicsCache = null;
  async function getTopics() { if (!topicsCache) { topicsCache = await api('t_topics'); dmsRules = topicsCache.dms || dmsRules; } return topicsCache; }
  const statusChip = (s) => `<span class="chip ${s === 'ready' || s === 'banked' ? 'ok' : s === 'generating' ? 'info' : 'warn'}">${s === 'generating' ? '<span class="spin" style="width:10px;height:10px;border-width:1.5px"></span> ' : ''}${esc(t('st_' + s))}</span>`;
  function progressCell(d) {
    if (d.status === 'generating') {
      const pct = d.target ? Math.round((d.imported / d.target) * 100) : 0;
      return `<div class="bar"><i style="width:${pct}%"></i></div><div class="small muted">${esc(t('generated', { a: d.imported, b: d.target }))}</div>`;
    }
    const pct = d.imported ? Math.round((d.reviewed / d.imported) * 100) : 0;
    return `<div class="bar ok"><i style="width:${pct}%"></i></div><div class="small muted">${esc(t('reviewedN', { a: d.reviewed, b: d.imported }))}</div>`;
  }

  async function viewDrafts(createdCmd) {
    const main = shell('drafts', `<div class="row"><h1>${esc(t('drafts'))}</h1><span class="spacer"></span>
        ${refreshBtn('refresh')}<button class="btn brand" id="newBtn">${esc(t('newDraft'))}</button></div>
      <div id="createBox"></div><div id="cmdBox"></div>
      <div class="card scroll-x" id="listBox"><div class="empty-state"><span class="spin"></span> ${esc(t('loading'))}</div></div>`);
    $('#newBtn').onclick = () => openCreate();
    $('#refresh').onclick = () => loadList();
    if (createdCmd) showCmd(createdCmd);
    let topics;
    let lastJ = '';
    async function loadList(silent) {
      try {
        const [{ drafts }, tp] = await Promise.all([api('t_listDrafts'), getTopics()]);
        topics = tp; render(drafts);
        if (!liveOff) liveOff = DB().live.drafts((rows) => { const j = JSON.stringify(rows); if (j !== lastJ && $('#listBox')) render(rows); });
      } catch (e) { if (!silent) showError(e, $('#listBox')); }
    }
    function render(drafts) {
      lastJ = JSON.stringify(drafts);
      {
        const topicName = (id) => L((topics.topics.find((x) => x.topicId === id) || {}).name) || id;
        const box = $('#listBox'); if (!box) return;
        if (!drafts.length) { box.innerHTML = `<div class="empty-state">${esc(t('noDrafts'))}</div>`; return; }
        box.innerHTML = `<table class="list"><thead><tr><th>${esc(t('colDraft'))}</th><th>${esc(t('colTopic'))}</th><th>${esc(t('colProgress'))}</th><th>${esc(t('colStatus'))}</th><th class="hide-sm">${esc(t('colBy'))}</th><th class="hide-sm">${esc(t('colUpdated'))}</th><th></th></tr></thead><tbody>${
          drafts.map((d) => `<tr class="click" data-open="${esc(d.draftId)}">
            <td><b>${esc(d.draftId)}</b> ${esc(d.name)}<div class="small soft">${d.tags.map(esc).join(' · ')}</div></td>
            <td>${esc(topicName(d.topicId))}</td><td>${progressCell(d)}</td><td>${statusChip(d.status)}</td>
            <td class="hide-sm small muted">${esc(d.createdBy)}</td><td class="hide-sm small muted">${dtH(d.updatedAt)}</td>
            <td style="text-align:right;white-space:nowrap">${d.status === 'generating' ? `<button class="btn sm" data-copy="生成考題 ${esc(d.draftId)}">${esc(t('copyCmd'))}</button>` : `<button class="btn sm">${esc(t('open'))}</button>`}
              ${me.can.draft ? `<button class="btn sm ghost danger" data-del="${esc(d.draftId)}" data-banked="${d.status === 'banked' ? 1 : 0}" title="${esc(t('delDraft'))}">${esc(t('del'))}</button>` : ''}</td></tr>`).join('')
        }</tbody></table>`;
        $$('[data-copy]', box).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); copyText(b.dataset.copy); }));
        $$('[data-open]', box).forEach((r) => r.addEventListener('click', () => { location.hash = '#/draft/' + r.dataset.open; }));
        $$('[data-del]', box).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); deleteDraft(b.dataset.del, b.dataset.banked === '1' ? 0 : null, loadList); }));
      }
    }
    function showCmd(cmd) {
      const id = cmd.replace('生成考題 ', '');
      $('#cmdBox').innerHTML = `<div class="card pad" style="display:flex;flex-direction:column;gap:10px">
        <div><b>${esc(t('created', { id }))}</b> <span class="muted">${esc(t('cmdHint'))}</span></div>
        <div class="cmd"><code>${esc(cmd)}</code><span class="spacer"></span><button class="btn sm" id="cpy">${esc(t('copy'))}</button></div></div>`;
      $('#cpy').onclick = () => copyText(cmd);
    }
    async function openCreate() {
      const tp = topics || await getTopics();
      const box = $('#createBox');
      if (box.innerHTML) { box.innerHTML = ''; return; }
      const seedMode = me.role === 'tw';   // V2.3：TW 講師改成「選範例出題」（BPO 講師看不到範例，維持選標籤）
      let seedRows = [];
      const topicOpts = tp.topics.filter((x) => x.active && x.usage.includes('sample')).map((x) => `<option value="${esc(x.topicId)}">${esc(L(x.name))}</option>`).join('');
      box.innerHTML = `<form class="card pad" id="cform" style="display:flex;flex-direction:column;gap:16px">
        <h2>${esc(t('newDraft'))}</h2>
        <div class="form">
          <label class="k" for="f_name">${esc(t('name'))}</label><input type="text" id="f_name" required maxlength="60" placeholder="${lang === 'zh' ? '例：寄錯商品-第1梯' : 'e.g. Wrong item - Batch 1'}">
          <label class="k" for="f_topic">${esc(t('topic'))}</label><select id="f_topic">${topicOpts}</select>
          ${seedMode ? `<span class="k">${esc(t('spPick'))}</span><div><div id="f_seeds"></div><div class="small soft" style="margin-top:4px">${esc(t('spHint'))}</div><div class="small" id="f_seedSum" style="margin-top:4px"></div></div>` : ''}
          <span class="k" ${seedMode ? 'hidden' : ''}>${esc(t('tags'))}</span><div ${seedMode ? 'hidden' : ''}><div class="tags" id="f_tags"></div><div class="small soft" style="margin-top:4px">${esc(t('tagsHint'))}</div></div>
          <label class="k" for="f_target" ${seedMode ? 'hidden' : ''}>${esc(t('target'))}</label><div class="row" ${seedMode ? 'hidden' : ''}><input type="number" id="f_target" min="1" max="50" value="10"></div>
          <span class="k" ${seedMode ? 'hidden' : ''}>${esc(t('mix'))}</span><div ${seedMode ? 'hidden' : ''}><div class="small" id="f_grp" hidden></div><div class="row" id="f_mix">
            <label class="small">${esc(t('typeA'))} <input type="number" id="f_A" min="0" max="50" value="3"></label>
            <label class="small">${esc(t('typeB'))} <input type="number" id="f_B" min="0" max="50" value="5"></label>
            <label class="small">${esc(t('typeC'))} <input type="number" id="f_C" min="0" max="50" value="2"></label>
            <span class="small" id="f_sum"></span></div></div>
        </div>
        <div id="f_err" class="banner err" hidden></div>
        <div class="row"><button type="submit" class="btn brand" id="f_go">${esc(t('create'))}</button><button type="button" class="btn" id="f_cancel">${esc(t('cancel'))}</button></div>
      </form>`;
      const drawTags = () => {
        const tid = $('#f_topic').value;
        $('#f_tags').innerHTML = tp.tags.filter((x) => x.topicId === tid).map((x) => `<label class="tag-opt"><input type="checkbox" value="${esc(x.tagId)}"> ${esc(L(x.name))}</label>`).join('');
        $$('#f_tags input').forEach((c) => c.addEventListener('change', () => c.parentElement.classList.toggle('on', c.checked)));
      };
      const grpOf = () => { const x = tp.topics.find((y) => y.topicId === $('#f_topic').value); return (x && x.group) || null; };
      const drawSeeds = async () => {
        if (!seedMode) return;
        $('#f_seeds').innerHTML = `<span class="spin"></span>`;
        try { seedRows = (await api('tw_seedOptions', { topicId: $('#f_topic').value })).samples; } catch (e) { $('#f_seeds').textContent = e.message; return; }
        $('#f_seeds').innerHTML = seedRows.length ? `<table class="list"><thead><tr><th></th><th>${esc(t('colSample'))}</th><th>${esc(t('point'))}</th><th>${esc(t('answer'))}</th><th>${lang === 'zh' ? '鎖定' : 'Locked'}</th><th>${esc(t('spBanked'))}</th><th>${esc(t('spCount'))}</th></tr></thead><tbody>${
          seedRows.map((x) => `<tr ${x.locks ? '' : `title="${esc(t('spNoLock'))}" style="opacity:.5"`}><td><input type="checkbox" data-seed="${esc(x.sampleId)}" ${x.locks ? '' : 'disabled'}></td>
            <td><b>${esc(x.sampleId)}</b>${x.fromSample ? ` <span class="chip">${lang === 'zh' ? '複製自' : 'From'} ${esc(x.fromSample)}</span>` : ''}</td><td class="small">${esc(x.pointZh)}</td><td class="small">${esc(x.answer)}</td>
            <td class="small">${x.locks || `<span class="chip warn">${esc(t('spNoLockShort'))}</span>`}</td><td class="small">${x.banked}</td>
            <td><input type="number" data-seedn="${esc(x.sampleId)}" min="1" max="20" value="5" style="width:64px" ${x.locks ? '' : 'disabled'}></td></tr>`).join('')}</tbody></table>` : `<div class="empty-state small">${esc(t('spNone'))}</div>`;
        $$('#f_seeds input').forEach((c) => c.addEventListener('input', sum));
        sum();
      };
      const pickedSeeds = () => $$('#f_seeds [data-seed]:checked').map((c) => ({ sampleId: c.dataset.seed, count: +($(`[data-seedn="${c.dataset.seed}"]`).value) || 0 }));
      const sum = () => {
        if (seedMode) {
          const p = pickedSeeds(), n = p.reduce((a, x) => a + x.count, 0), ok = p.length && n >= 1 && n <= 50 && p.every((x) => x.count >= 1 && x.count <= 20);
          $('#f_seedSum').innerHTML = p.length ? `<span class="chip ${ok ? 'ok' : 'warn'}">${esc(t('spSum', { s: p.length, n }))}</span>` : '';
          $('#f_go').disabled = !ok; return;
        }
        const g = grpOf();
        $('#f_grp').hidden = !g; $('#f_mix').hidden = !!g;
        if (g) { $('#f_grp').innerHTML = `<span class="chip info">${esc(t('grpTopicOnly', { n: g.length }))}</span>`; const n0 = +$('#f_target').value || 0; $('#f_go').disabled = n0 < 1 || n0 > 50; return; }
        const n = +$('#f_target').value || 0, s = (+$('#f_A').value || 0) + (+$('#f_B').value || 0) + (+$('#f_C').value || 0);
        $('#f_sum').innerHTML = s === n ? `<span class="chip ok">${esc(t('mixSum', { n: s }))}</span>` : `<span class="chip warn">${esc(t('mixSum', { n: s }))} ≠ ${n}</span>`;
        $('#f_go').disabled = s !== n || n < 1 || n > 50;
      };
      $('#f_target').addEventListener('input', () => { // 題數改變時自動調整 B
        const n = +$('#f_target').value || 0; const a = +$('#f_A').value || 0, c = +$('#f_C').value || 0;
        $('#f_B').value = Math.max(0, n - a - c); sum();
      });
      ['#f_A', '#f_B', '#f_C'].forEach((s) => $(s).addEventListener('input', sum));
      $('#f_topic').addEventListener('change', () => { drawTags(); drawSeeds(); sum(); });
      $('#f_cancel').onclick = () => { box.innerHTML = ''; };
      drawTags(); drawSeeds(); sum(); $('#f_name').focus();
      $('#cform').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = $('#f_go'); btn.disabled = true; $('#f_err').hidden = true;
        try {
          const seeds = seedMode ? pickedSeeds() : null;
          const r = await api('t_createDraft', seeds ? { name: $('#f_name').value.trim(), topicId: $('#f_topic').value, target: seeds.reduce((a, x) => a + x.count, 0), seeds } : {
            name: $('#f_name').value.trim(), topicId: $('#f_topic').value, target: +$('#f_target').value,
            tags: $$('#f_tags input:checked').map((c) => c.value),
            mix: grpOf() ? { G: +$('#f_target').value } : { A: +$('#f_A').value || 0, B: +$('#f_B').value || 0, C: +$('#f_C').value || 0 },
          });
          box.innerHTML = ''; showCmd(r.command); loadList();
        } catch (err) { $('#f_err').textContent = err.message; $('#f_err').hidden = false; btn.disabled = false; }
      });
    }
    loadList();
  }

  // ───────── 題目呈現 ─────────
  // V2.3：照搬 DMS 版面，照片／影片不載入，只留區塊（講師可填描述）；貼圖用公開貼圖包圖片
  Object.assign(I18N.zh, { phPhoto: '照片', phVideo: '影片', phNoDesc: '（尚未描述）', phCard: '[商品卡片]', phOther: '[系統訊息]',
    phOtherHint: 'DMS 類型 {n}：請對照 DMS 確認，可在「編輯題目」刪除或改成其他類型', phDescPh: '描述（講師填寫，例如：外箱破損、內容物完好）',
    reqMedia: '買家附件（{n}）', itemPhoto: '商品照', sysInfo: 'System Info：申請 {s} ${a}', shopeeBy: '蝦皮', stickerFail: '[貼圖]', stickerDescPh: '貼圖說明（選填，例如：道歉）' });
  Object.assign(I18N.en, { phPhoto: 'Photo', phVideo: 'Video', phNoDesc: '(no description yet)', phCard: '[Product card]', phOther: '[System message]',
    phOtherHint: 'DMS type {n}: check it in DMS; delete it or change its type in “Edit question”', phDescPh: 'Description (filled in by the trainer)',
    reqMedia: 'Buyer attachments ({n})', itemPhoto: 'Product photo', sysInfo: 'System Info: requested {s} ${a}', shopeeBy: 'Shopee', stickerFail: '[Sticker]', stickerDescPh: 'Sticker meaning (optional, e.g. Sorry)' });
  /** 照片／影片區塊；lk === 'edit' 時顯示描述輸入框（data-desc = 題目內路徑） */
  function mediaPh(x, path, lk) {
    const d = L(x.desc), zh = (x.desc && x.desc.zh) || '';
    return `<div class="ph"><span class="ph-k">${esc(t(x.kind === 'video' ? 'phVideo' : 'phPhoto'))}</span>${lk === 'edit' ? '' : `<div class="ph-d ${d ? '' : 'empty'}">${d ? esc(d) : esc(t('phNoDesc'))}</div>`}
      ${lk === 'edit' ? `<textarea class="ph-in" data-desc="${esc(path)}" placeholder="${esc(t('phDescPh'))}">${esc(zh)}</textarea>` : ''}</div>`;
  }
  /** 鎖定區域的鎖頭（V2.3）：lk = 'edit' 講師可點選；'show' 只標出已鎖定；其他不顯示 */
  function lockBtn(lk, key, on) {
    if (lk === 'edit') return `<button type="button" class="lockbtn ${on ? 'on' : ''}" data-lock="${esc(key)}" title="${esc(t(on ? 'lkOn' : 'lkOff'))}" aria-pressed="${on}">${on ? (lang === 'zh' ? '已鎖定' : 'Locked') : lang === 'zh' ? '鎖定' : 'Lock'}</button>`;
    return lk === 'show' && on ? `<span class="lockbtn on" title="${esc(t('lkOn'))}">${lang === 'zh' ? '已鎖定' : 'Locked'}</span>` : '';
  }
  function itemTable(items, lk, pre) {
    if (!items || !items.length) return `<div class="soft">${t('none')}</div>`;
    const total = items.reduce((s, it) => s + (+it.qty || 0) * (+it.price || 0), 0);
    return `<table class="items"><tr><th style="width:64px"></th><th>${esc(t('item'))}</th><th>${esc(t('variation'))}</th><th>${esc(t('qty'))}</th><th>${esc(t('price'))}</th></tr>${
      items.map((it, i) => `<tr class="${it.lock && lk ? 'locked' : ''}"><td><span class="ph-thumb">${esc(t('itemPhoto'))}</span></td><td>${lockBtn(lk, pre + '.' + i, !!it.lock)}${esc(L(it.name))}</td><td>${esc(L(it.variation)) || t('none')}</td><td>${esc(it.qty)}</td><td>$${esc(it.price)}</td></tr>`).join('')
    }<tr><td colspan="4" style="text-align:right" class="soft">${esc(t('subtotal'))}</td><td><b>$${total}</b></td></tr></table>`;
  }
  function chatMsg(m, i, lk) {
    let inner;
    const url = m.type === 'sticker' && DB() && DB().stickerUrl ? DB().stickerUrl(m) : '';
    if (m.type === 'sticker' && url) {
      const sd = L(m.desc), sz = (m.desc && m.desc.zh) || '';
      inner = `<img class="stk" src="${esc(url)}" alt="${esc(t('stickerFail'))}" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'stk-fail',textContent:this.alt}))">`
        + (lk === 'edit' ? `<input class="ph-in" data-desc="chat.${i}.desc" placeholder="${esc(t('stickerDescPh'))}" value="${esc(sz)}">` : sd ? `<div class="stk-d">${esc(sd)}</div>` : '');
    }
    else if (m.type === 'sticker') inner = `<span class="sticker" title="${esc(t('sticker'))}: ${esc(m.sticker)}">${m.sticker === 'thanks' ? '🙏' : '👌'}</span>`;
    else if (m.type === 'media' || m.type === 'image') inner = mediaPh(m, `chat.${i}.desc`, lk);
    else if (m.type === 'card') inner = `<div class="ph"><span class="ph-k">${m.kind === 'card' ? esc(t('phCard')) : esc(t('phOther'))}</span>${lk && m.kind !== 'card' ? `<div class="ph-d">${esc(t('phOtherHint', { n: m.code ?? '?' }))}</div>` : ''}</div>`;
    else inner = esc(L(m.text));
    const who = m.from === 'seller' ? 'seller' : 'buyer';
    return `<div class="msg ${who} ${m.lock && lk ? 'locked' : ''}"><div class="t">${lk ? lockBtn(lk, 'chat.' + i, !!m.lock) : ''}${esc(t(who))} · ${esc(m.t)}</div>${inner}</div>`;
  }
  /** DRC：照 DMS 顯示，買家第一筆提案顯示成 System Info；蝦皮（退貨退款小組）訊息另外標示（V2.3） */
  function drcItems(arr, skipFirstOffer, lk, side, r) {
    const rows = (arr || []).map((d, i) => [d, i]);
    if (!rows.length) return `<div class="soft small">${t('none')}</div>`;
    return rows.map(([d, i]) => `<div class="item ${d.lock && lk ? 'locked' : ''}">${d.type !== 'offer' ? lockBtn(lk, 'drc.' + side + '.' + i, !!d.lock) : ''}<span class="soft">${esc(d.t || '')}</span> ${d.type === 'offer'
      ? (side === 'buyer' && i === 0 ? `<div class="sysinfo">${sysInfoHtml(r, d)}</div>` : `<div class="sysinfo">${esc(t('ceOffer'))}: ${esc(d.solution)} $${esc(fmtAmt(d.amount))}</div>`)
      : d.by === 'shopee' ? `<div class="shopee"><b>${esc(t('shopeeBy'))}</b>　${esc(L(d.text))}</div>` : esc(L(d.text))}</div>`).join('');
  }
  /** DMS 申退原因：中文介面顯示「中文（English）」；講師端用設定頁的 DMS 規則，專員端用內建表 */
  let dmsRules = null;                       // 由 t_topics 載入（getTopics / getLibMeta）
  const dmsNow = () => dmsRules || (DB() && DB().dms ? DB().dms.defaults : { reasons: [] });
  const findReason = (r) => (DB() && DB().dms ? DB().dms.find(dmsNow(), r) : null);
  const reasonLabel = (r) => { const e = findReason(r); const en = e ? e.en : r; return lang === 'zh' && e ? `${e.zh}（${en}）` : en || ''; };
  /** 題目情境（左欄 + 右欄的申請資訊）；講師與專員共用 */
  function caseHtml(q, lk) {
    const r = q.request || {};
    const left = `${q.cutoff ? `<div class="cutoff">${esc(t('cutoffBanner', { t: q.cutoff }))}</div>` : ''}<div class="prompt">${esc(L(q.prompt))}</div>
      <div class="parties">${esc(t('buyer'))} ${esc(q.buyer?.username)} (${esc(q.buyer?.id)}) · ${esc(t('seller'))} ${esc(q.seller?.username)} (${esc(q.seller?.id)})</div>
      ${q.order ? `<h4>${esc(t('orderItems'))}</h4>${itemTable(q.order.items, lk, 'order.items')}` : ''}
      ${q.payment ? `<h4>${lockBtn(lk, 'payment', !!q.payment.lock)}${esc(t('payment'))}</h4><div class="box kv ${q.payment.lock && lk ? 'locked' : ''}"><span>${esc(t('method'))}</span><span>${esc(L(q.payment.method))}</span><span>${esc(t('status'))}</span><span>${esc(L(q.payment.status))}</span></div>` : ''}
      ${q.logistics ? `<h4>${esc(t('logistics'))} · ${lockBtn(lk, 'logistics.carrier', !!q.logistics.carrierLock)}<span class="${q.logistics.carrierLock && lk ? 'locked' : ''}">${esc(L(q.logistics.carrier))}</span></h4><div class="box">${(q.logistics.events || []).map((e, i) => `<div class="${e.lock && lk ? 'locked' : ''}">${lockBtn(lk, 'logistics.events.' + i, !!e.lock)}<span class="soft">${esc(e.t)}</span> ${esc(L(e.status))}</div>`).join('')}</div>` : ''}
      <h4>${esc(t('chat'))}</h4><div class="chat">${(q.chat || []).length ? q.chat.map((m, i) => chatMsg(m, i, lk)).join('') : `<div class="small soft">${esc(t('noChat'))}</div>`}</div>
      <h4>${esc(t('drc'))}</h4><div class="drc"><div class="box"><b class="small">${esc(t('drcBuyer'))}</b>${drcItems(q.drc?.buyer, true, lk, 'buyer', r)}</div><div class="box"><b class="small">${esc(t('drcSeller'))}</b>${drcItems(q.drc?.seller, false, lk, 'seller', r)}</div></div>`;
    const req = `<h4>${esc(t('request'))}</h4>
      <div class="box kv"><span>${esc(t('solution'))}</span><span><b>${esc(r.solution)}</b></span><span>${esc(t('amount'))}</span><span><b>$${esc(r.amount)}</b></span>
      ${r.deduction ? `<span>${esc(t('deduction'))}</span><span>−$${esc(r.deduction)}</span>` : ''}
      <span>${esc(t('reason'))}</span><span>${esc(reasonLabel(r.reason))}</span><span>${lockBtn(lk, 'request.remark', !!r.remarkLock)}${esc(t('remark'))}</span><span class="${r.remarkLock && lk ? 'locked' : ''}">${L(r.remark) ? esc(L(r.remark)) : '<span class="soft">—</span>'}</span></div>
      ${lk === 'edit' ? `<div class="small soft" style="margin-top:4px">${esc(t('lkReqFixed'))}</div>` : ''}
      ${(r.media || []).length ? `<h4>${esc(t('reqMedia', { n: r.media.length }))}</h4><div class="phs">${r.media.map((x, i) => `<div class="${x.lock && lk ? 'locked' : ''}">${lockBtn(lk, 'request.media.' + i, !!x.lock)}${mediaPh(x, 'request.media.' + i + '.desc', lk)}</div>`).join('')}</div>` : ''}
      ${r.items ? `<h4>${esc(t('reqItems'))}</h4>${itemTable(r.items, lk, 'request.items')}` : ''}`;
    return { left, req };
  }

  // ───────── 題組（G 題）：一題多個小題，全對得滿分，否則每對一小題得 滿分 ÷（2 × 小題數） ─────────
  Object.assign(I18N.zh, {
    impNotesTitle: '審核前請確認', impInfo: '匯入細節（{n}）', todoFill: '待填', impErrs: '不符合格式規則，修正後才能核准：', todoTitle: '待講師填寫（填好才能送翻譯與核准）：', todoSub: '正解（{m} 小題中還差 {n} 題）', todoAns: '正解', todoPoint: '判斷重點', impMasked: '已自動遮蔽疑似真實資料：', impFreeO: '訂單商品第 {n} 項單價是 0，是否為贈品？', impFreeR: '申退商品第 {n} 項單價是 0，是否為贈品？',
    enFromDms: '聊聊／DRC／備註的英文有 {n} 欄來自 DMS 翻譯（和專員在 DMS 英文介面看到的相同）',
    grpConvert: '轉成題組', grpTitle: '題組（{n} 小題）', grpKeyHint: '點選每個小題的正解', grpNoAns: '未設定正解', grpScoring: '計分：全對得滿分，否則每答對一小題得 滿分 ÷（2 × {n}）',
    grpMine: '你的答案', grpKey: '正解', grpOkN: '答對 {a} / {b} 小題', grpTopicOnly: '這個主題使用題組：全部出 G 題（{n} 小題）', qeTypeG: 'G：題組',
    grpToG: '改成題組後，原本的選項、正解、參考答案與評分標準會移除，請重新點選每個小題的正解。', grpNone: '這個主題沒有題組範本',
    grpTopic: '題組範本', grpTopicHint: '可以直接修改每個小題的選項（中英文都要填），按下方「儲存」生效。選項代碼 a、b、c… 依順序重新編；判斷標準、出題規則、判斷關鍵裡提到選項的地方要一起改。已經出好的題目保留原本的選項，不受影響。', grpOptAdd: '新增選項', grpOptDel: '刪除這個選項',
    blindSubs: 'AI 沒看答案時，以下小題和正解不同：', tImportUpdate: '已經有主題「{n}」。要用檔案內容更新它嗎？判斷標準有改時版本號會 +1 並保留舊版；已有的標籤不會被修改。', tUpdated: '已更新主題 {n}',
  });
  Object.assign(I18N.en, {
    impNotesTitle: 'Check before approving', impInfo: 'Import details ({n})', todoFill: 'Required', impErrs: 'Does not meet the format rules; fix before approving:', todoTitle: 'To fill in by the trainer (needed before translation and approval): ', todoSub: 'answers ({n} of {m} sub-questions missing)', todoAns: 'answer', todoPoint: 'key point', impMasked: 'Possible real data was masked automatically:', impFreeO: 'Order item {n} has a unit price of 0 — a free gift?', impFreeR: 'Requested item {n} has a unit price of 0 — a free gift?',
    enFromDms: '{n} chat / DRC / remark field(s) use the DMS translation (same as agents see in DMS)',
    grpConvert: 'Convert to question set', grpTitle: 'Question set ({n} parts)', grpKeyHint: 'Pick the correct answer for each part', grpNoAns: 'No answer set', grpScoring: 'Scoring: all correct = full points; otherwise each correct part earns full ÷ (2 × {n})',
    grpMine: 'Your answer', grpKey: 'Correct', grpOkN: '{a} / {b} parts correct', grpTopicOnly: 'This topic uses question sets: all questions are type G ({n} parts)', qeTypeG: 'G: Question set',
    grpToG: 'Switching to a question set removes the options, answer, model answer and rubric. Pick the answer for each part again.', grpNone: 'This topic has no question set template',
    grpTopic: 'Question set template', grpTopicHint: 'Edit each sub-question’s options here (both languages), then Save. Option ids a, b, c… follow the order; update the criteria, generation rules and key factors that mention them. Existing questions keep their own options.', grpOptAdd: 'Add option', grpOptDel: 'Delete this option',
    blindSubs: 'Without seeing the key, the AI answered these parts differently: ', tImportUpdate: 'Topic "{n}" already exists. Update it with this file? If the criteria changed, the version goes up and the old version is kept. Existing tags are not changed.', tUpdated: 'Topic {n} updated',
  });
  const topicGroup = (meta, topicId) => { const x = ((meta && meta.topics) || []).find((y) => y.topicId === topicId); return (x && x.group) || null; };
  const grpOpt = (sub, id) => ((sub && sub.options) || []).find((o) => o.id === id);
  /** 正解摘要（列表用）：各小題答案以「／」串起來 */
  const grpSummary = (q) => (q && q.type === 'G' ? (q.group || []).map((x) => { const o = grpOpt(x, (q.subAnswers || {})[x.id]); return o ? L(o.text) : '?'; }).join('／') : '');
  /**
   * 題組畫面：mode = key（講師點正解）、view（唯讀顯示正解）、quiz（專員作答）、result（作答與正解對照）
   * picks = 作答 {s1: 'a'}（quiz / result）
   */
  function groupHtml(q, mode, picks = {}, disabled = false) {
    const g = q.group || [], key = q.subAnswers || {};
    return `<div class="grp">${g.map((x, i) => {
      const noAns = mode !== 'quiz' && mode !== 'result' && !key[x.id];   // 講師端：未設定正解的提醒放在題目後面
      const head = `<div class="grp-q"><span class="grp-n">${i + 1}</span><b>${esc(L(x.text))}</b>${noAns ? `<span class="tag-noans">${esc(t('grpNoAns'))}</span>` : ''}</div>`;
      if (mode === 'quiz') return `<div class="grp-sub">${head}<div class="grp-opts">${x.options.map((o) => `<label class="ropt ${picks[x.id] === o.id ? 'on' : ''} ${o.id === 'na' ? 'na' : ''}"><input type="radio" name="sub_${esc(x.id)}" data-sub="${esc(x.id)}" value="${esc(o.id)}" ${picks[x.id] === o.id ? 'checked' : ''}> ${esc(L(o.text))}</label>`).join('')}</div></div>`;
      if (mode === 'result') {
        const mine = grpOpt(x, picks[x.id]), right = grpOpt(x, key[x.id]), ok = !!mine && picks[x.id] === key[x.id];
        return `<div class="grp-sub">${head}<div class="rvgrid small"><span>${esc(t('grpMine'))}</span><span class="${ok ? 'okc' : 'errc'}">${mine ? esc(L(mine.text)) : esc(t('noChoice'))}</span>${ok ? '' : `<span>${esc(t('grpKey'))}</span><span class="okc"><b>${right ? esc(L(right.text)) : '—'}</b></span>`}</div></div>`;
      }
      return `<div class="grp-sub">${head}<div class="grp-opts">${x.options.map((o) => {
        const on = key[x.id] === o.id;
        return mode === 'key' ? `<button type="button" class="opt sm ${on ? 'correct' : ''}" data-subkey="${esc(x.id)}" data-val="${esc(o.id)}" ${disabled ? 'disabled' : ''}>${esc(L(o.text))}${on ? `<span class="hint">${esc(t('correct'))}</span>` : ''}</button>`
          : `<div class="opt sm ${on ? 'correct' : ''}">${esc(L(o.text))}${on ? `<span class="hint">${esc(t('correct'))}</span>` : ''}</div>`;
      }).join('')}</div></div>`;
    }).join('')}</div>`;
  }
  /** 講師點選正解：work.subAnswers 更新後呼叫 onChange */
  function bindGroupKey(root, work, onChange) {
    $$('[data-subkey]', root).forEach((b) => b.addEventListener('click', () => {
      work.subAnswers = Object.assign({}, work.subAnswers, { [b.dataset.subkey]: b.dataset.val }); onChange();
    }));
  }

  // ───────── 題目內容編輯器（表單，取代手動編輯 JSON） ─────────
  Object.assign(I18N.zh, {
    qeApplied: '已套用，記得按「儲存」', qeTitle: '編輯題目內容', qeOpen: '編輯題目內容', qeApply: '套用', qeCancel: '取消', qeJsonAdv: '進階：編輯 JSON',
    qeParties: '買家與賣家', qeBuyer: '買家帳號', qeSeller: '賣家帳號', qeId: 'ID',
    qeOrder: '訂單商品', qeName: '商品名稱', qeVar: '規格', qeQty: '數量', qePrice: '單價', qeAddItem: '新增商品',
    qePayment: '付款', qeMethod: '付款方式', qePayStatus: '付款狀態',
    qeLogistics: '物流', qeCarrier: '物流商', qeEvents: '物流時間軸', qeAddEvent: '新增物流紀錄', qeTime: '時間', qeEvStatus: '狀態',
    qeChat: '聊聊', qeAddMsg: '新增訊息', qeFrom: '誰說的', qeType: '類型', qeText: '文字', qeSticker: '貼圖', qeMedia: '照片 / 影片', qeKind: '種類', qeImage: '照片', qeVideo: '影片', qeDesc: '畫面描述',
    qeStickerOk: 'OK（同意）', qeStickerThanks: '謝謝',
    qeDrc: 'DRC', qeAddDrc: '新增', qeOffer: '提案', qeDrcText: '文字', qeDrcSync: '買家 DRC 第一筆固定是申請時的提案（System Info），方案與金額自動和下方申請一致；文字訊息提到的金額、原因也要和申請相同。',
    qeRequest: '退貨退款申請', qeSolution: '方案', qeReason: '退貨原因', qeRemark: '申請備註', qeDeduction: '折抵（折價券 / 蝦幣）', qeReqItems: '申退商品', qeAmount: '申請金額',
    qeAmountAuto: '依申退商品「單價 × 數量」加總，再扣掉折抵，自動計算；買家無法自行調整金額。',
    qeQuestion: '題目與解析', qePrompt: '題目問句', qeQType: '題型', qeTypeA: 'A：選擇', qeTypeB: 'B：選擇 + 原因', qeTypeC: 'C：文字作答', qeOptions: '選項（點圓圈設為正解）', qeAddOpt: '新增選項',
    qePoint: '判斷重點', qeModel: '參考答案', qeRubric: '評分標準', qeExpl: '解析',
    qeUp: '上移', qeDown: '下移', qeDel: '刪除', qeErrors: '還有以下問題需要修正：', qeOrderHint: '申退商品要從訂單商品中挑選，名稱與規格需完全相同、單價相同。',
    qeSolOnly: 'DMS 規則：此原因只能申請 {s}', ruleErrTitle: '不符合目前的規則', ruleErrHint: '（可能是規則加入前生成的題目）。請用「編輯題目內容」修正，修正前不能標記已校對或加入題庫。', qeCutoff: '判斷時點（資訊截至）', qeCutoffHint: '題目只呈現到這個時間；聊聊、DRC、物流都不能晚於此時間。空白表示不截斷。',
    cutoffBanner: '資訊截至 {t}（請依此時點判斷）',
  });
  Object.assign(I18N.en, {
    qeApplied: 'Applied. Remember to press Save.', qeTitle: 'Edit question content', qeOpen: 'Edit content', qeApply: 'Apply', qeCancel: 'Cancel', qeJsonAdv: 'Advanced: edit JSON',
    qeParties: 'Buyer & seller', qeBuyer: 'Buyer username', qeSeller: 'Seller username', qeId: 'ID',
    qeOrder: 'Order items', qeName: 'Item name', qeVar: 'Variation', qeQty: 'Qty', qePrice: 'Unit price', qeAddItem: 'Add item',
    qePayment: 'Payment', qeMethod: 'Method', qePayStatus: 'Status',
    qeLogistics: 'Logistics', qeCarrier: 'Carrier', qeEvents: 'Timeline', qeAddEvent: 'Add event', qeTime: 'Time', qeEvStatus: 'Status',
    qeChat: 'Chat', qeAddMsg: 'Add message', qeFrom: 'From', qeType: 'Type', qeText: 'Text', qeSticker: 'Sticker', qeMedia: 'Photo / video', qeKind: 'Kind', qeImage: 'Photo', qeVideo: 'Video', qeDesc: 'What it shows',
    qeStickerOk: 'OK (agree)', qeStickerThanks: 'Thanks',
    qeDrc: 'DRC', qeAddDrc: 'Add', qeOffer: 'Offer', qeDrcText: 'Text', qeDrcSync: "The buyer's first DRC entry is always the request offer (System Info); its solution and amount follow the request below. Amounts or reasons mentioned in messages should match the request too.",
    qeRequest: 'Return / refund request', qeSolution: 'Solution', qeReason: 'Reason', qeRemark: 'Remark', qeDeduction: 'Deduction (voucher / coins)', qeReqItems: 'Requested items', qeAmount: 'Amount',
    qeAmountAuto: 'Calculated from the requested items (price × qty) minus the deduction; buyers cannot edit the amount.',
    qeQuestion: 'Question & explanation', qePrompt: 'Prompt', qeQType: 'Type', qeTypeA: 'A: Choice', qeTypeB: 'B: Choice + reason', qeTypeC: 'C: Written', qeOptions: 'Options (click the circle to set the answer)', qeAddOpt: 'Add option',
    qePoint: 'Key point', qeModel: 'Model answer', qeRubric: 'Rubric', qeExpl: 'Explanation',
    qeUp: 'Up', qeDown: 'Down', qeDel: 'Delete', qeErrors: 'Please fix the following:', qeOrderHint: 'Requested items must come from the order items, with the same name, variation and unit price.',
    qeSolOnly: 'DMS rule: this reason only allows {s}', ruleErrTitle: 'Does not meet the current rules', ruleErrHint: ' (possibly generated before the rule existed). Fix it with Edit content; it cannot be marked reviewed or added to the bank until fixed.', qeCutoff: 'Information cutoff', qeCutoffHint: 'The case only shows information up to this time; chat, DRC and logistics cannot be later. Leave blank for no cutoff.',
    cutoffBanner: 'Information as of {t} (judge at this point)',
  });

  const getP = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[/^\d+$/.test(k) ? +k : k]), o);
  const setP = (o, path, v) => {
    const ks = path.split('.'); let a = o;
    ks.slice(0, -1).forEach((k, i) => { const kk = /^\d+$/.test(k) ? +k : k; if (a[kk] == null) a[kk] = /^\d+$/.test(ks[i + 1]) ? [] : {}; a = a[kk]; });
    const last = ks.at(-1); a[/^\d+$/.test(last) ? +last : last] = v;
  };

  /** 開啟題目內容編輯器；回傳修改後的題目，取消時回傳 null */
  // ───────── 原地編輯（V2.3）：按「編輯題目」後，案件畫面原地變成可編輯；範例頁、草稿頁、題庫頁共用 ─────────
  // 只改中文（英文欄位改過後列入待翻譯，按「送翻譯」由排程翻譯）；鎖定的部分唯讀，要先解鎖
  Object.assign(I18N.zh, {
    ceBar: '編輯中：直接修改下方內容。只改中文，改過的欄位英文會列入待翻譯。按「儲存」存檔並結束編輯，按「取消」全部還原。',
    ceBarLock: '已鎖定的部分唯讀，點「已鎖定」解鎖後才能修改。', ceLockedRO: '已鎖定：解鎖後才能修改', ceIns: '在這裡插入訊息', ceInsDrc: '新增 DRC 訊息',
    ceAddItem: '新增商品', ceAddReqItem: '新增申退商品', ceAddEv: '新增物流事件', ceAddPhoto: '照片', ceAddVideo: '影片', ceAddOpt: '新增選項',
    ceText: '文字', ceSticker: '貼圖（OK）', ceStickerTy: '貼圖（謝謝）', ceStk: '貼圖', ceImage: '照片', ceVideo: '影片', ceAmtAuto: '＝申退小計 − 折抵，自動計算',
    ceGrpNote: '題組的小題與選項來自主題設定，不在這裡改；正解請在結束編輯後點選。', ceErrs: '還有以下問題，修正後才能儲存：', ceEdit: '編輯題目',
    ceOffer: '提案', ceIdPh: 'ID', ceUserPh: '帳號', ceDesc: '描述（講師填寫）', ceStkDesc: '貼圖說明（選填）', ceOptPh: '選項文字',
  });
  Object.assign(I18N.en, {
    ceBar: 'Editing: change the content below. Edit Chinese only; changed fields are queued for English translation. Save to finish, Cancel to discard.',
    ceBarLock: 'Locked parts are read-only; click Locked to unlock first.', ceLockedRO: 'Locked: unlock to edit', ceIns: 'Insert message here', ceInsDrc: 'Add DRC message',
    ceAddItem: 'Add item', ceAddReqItem: 'Add requested item', ceAddEv: 'Add event', ceAddPhoto: 'Photo', ceAddVideo: 'Video', ceAddOpt: 'Add option',
    ceText: 'Text', ceSticker: 'Sticker (OK)', ceStickerTy: 'Sticker (Thanks)', ceStk: 'Sticker', ceImage: 'Photo', ceVideo: 'Video', ceAmtAuto: '= requested subtotal − deduction (auto)',
    ceGrpNote: 'Sub-questions and options come from the topic settings; pick the answers after you finish editing.', ceErrs: 'Please fix the following before saving:', ceEdit: 'Edit question',
    ceOffer: 'Offer', ceIdPh: 'ID', ceUserPh: 'Username', ceDesc: 'Description (trainer)', ceStkDesc: 'Sticker meaning (optional)', ceOptPh: 'Option text',
  });
  /**
   * host：放編輯器的元素；question：題目（會複製一份）
   * opts = { rules, locks（範例頁：顯示鎖頭、鎖定唯讀）, point（顯示判斷重點欄）, keyTodo（正解／判斷重點可留白）, onDirty }
   * 回傳 { get() → { question } 或 { errors } }
   */
  function caseEditor(host, question, opts = {}) {
    const rules = opts.rules || dmsNow();
    const q = clone(question);
    if (DB() && DB().dms) DB().dms.normalize(q, rules);
    q.order = q.order || { items: [] }; q.order.items = q.order.items || [];
    q.request = q.request || {}; q.request.items = q.request.items || [];
    q.payment = q.payment || { method: { zh: '', en: '' }, status: { zh: '', en: '' } };
    q.logistics = q.logistics || { carrier: { zh: '', en: '' }, events: [] }; q.logistics.events = q.logistics.events || [];
    q.chat = q.chat || []; q.drc = q.drc || { buyer: [], seller: [] }; q.drc.buyer = q.drc.buyer || []; q.drc.seller = q.drc.seller || [];
    q.buyer = q.buyer || {}; q.seller = q.seller || {};
    const touch = () => { if (opts.onDirty) opts.onDirty(); };
    const isL = (k) => !!(opts.locks && DB().locks && DB().locks.isLocked(q, k));
    const lk = (k) => (opts.locks ? lockBtn('edit', k, isL(k)) : '');
    const zv = (p) => { const v = getP(q, p); return v && typeof v === 'object' ? (v.zh || '') : ''; };
    // 中文欄位（data-z = 雙語欄位路徑）、一般值（data-p）、下拉（data-p）
    const fz = (p, ph, rows, ro) => rows
      ? `<textarea class="ce-in" data-z="${p}" rows="${rows}" placeholder="${esc(ph || '')}" ${ro ? 'disabled' : ''}>${esc(zv(p))}</textarea>`
      : `<input class="ce-in" data-z="${p}" value="${esc(zv(p))}" placeholder="${esc(ph || '')}" ${ro ? 'disabled' : ''}>`;
    const fv = (p, ph, w, num, ro) => `<input class="ce-in" data-p="${p}" ${num ? 'data-num="1" type="number" step="any" min="0"' : ''} value="${esc(getP(q, p) ?? '')}" placeholder="${esc(ph || '')}" style="${w ? 'width:' + w : ''}" ${ro ? 'disabled' : ''}>`;
    const fs = (p, list, ro) => `<select class="ce-in" data-p="${p}" ${ro ? 'disabled' : ''}>${list.map(([v, l]) => `<option value="${esc(v)}" ${String(getP(q, p) ?? '') === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    const tools = (arr, i, n, ro) => `<span class="ce-tools">${i > 0 ? `<button type="button" data-act="up" data-arr="${arr}" data-i="${i}" title="${esc(t('qeUp'))}">↑</button>` : ''}${i < n - 1 ? `<button type="button" data-act="down" data-arr="${arr}" data-i="${i}" title="${esc(t('qeDown'))}">↓</button>` : ''}${ro ? '' : `<button type="button" class="x" data-act="del" data-arr="${arr}" data-i="${i}" title="${esc(t('qeDel'))}">${esc(t('qeDel'))}</button>`}</span>`;
    const insBtn = (arr, i, label) => `<button type="button" class="ce-ins" data-act="ins" data-arr="${arr}" data-i="${i}">${esc(label)}</button>`;
    const roNote = (ro) => (ro ? `<div class="ce-ro">${esc(t('ceLockedRO'))}</div>` : '');
    const solOpts = [['Refund Only', 'Refund Only'], ['Return and Refund', 'Return and Refund']];
    const allowed = () => { const e = (rules.reasons || []).find((x) => x.en === q.request.reason); return e ? e.solutions : ['Return and Refund', 'Refund Only']; };
    const fitSolution = () => { const a = allowed(); if (a.length === 1 && q.request.solution !== a[0]) q.request.solution = a[0]; };
    const recalc = () => {
      const sum = q.request.items.reduce((a, it) => a + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
      const ded = Number(q.request.deduction) || 0;
      q.request.amount = Math.round((sum - ded) * 100) / 100;
      if (!q.request.deduction) delete q.request.deduction;
      if (!q.drc.buyer.length || q.drc.buyer[0].type !== 'offer') q.drc.buyer.unshift({ t: (q.drc.buyer[0] && q.drc.buyer[0].t) || (q.chat[0] && q.chat[0].t) || '', type: 'offer', solution: q.request.solution, amount: q.request.amount });
      q.drc.buyer[0].solution = q.request.solution; q.drc.buyer[0].amount = q.request.amount;
    };
    recalc();

    const itemsHtml = (arr, addKey) => {
      const list = getP(q, arr) || [];
      return `<table class="items ce-items"><tr><th style="width:56px"></th><th>${esc(t('item'))}</th><th>${esc(t('variation'))}</th><th style="width:70px">${esc(t('qty'))}</th><th style="width:90px">${esc(t('price'))}</th><th style="width:64px"></th></tr>${
        list.map((it, i) => { const ro = isL(arr + '.' + i); return `<tr class="${ro ? 'locked' : ''}"><td><span class="ph-thumb">${esc(t('itemPhoto'))}</span></td>
          <td>${lk(arr + '.' + i)}${fz(`${arr}.${i}.name`, '', 0, ro)}</td><td>${fz(`${arr}.${i}.variation`, '', 0, ro)}</td>
          <td>${fv(`${arr}.${i}.qty`, '', '', true, ro)}</td><td>${fv(`${arr}.${i}.price`, '', '', true, ro)}</td><td>${tools(arr, i, list.length, ro)}</td></tr>`; }).join('')}
        <tr><td colspan="6" style="text-align:center"><button type="button" class="ce-ins" data-act="add" data-arr="${arr}">${esc(t(addKey))}</button></td></tr></table>`;
    };
    const msgTypeOpts = (m) => [['text', t('ceText')], ['image', t('ceImage')], ['video', t('ceVideo')], ['ok', t('ceSticker')], ['thanks', t('ceStickerTy')]]
      .concat(m.type === 'sticker' && m.pack ? [['pack', t('ceStk')]] : []).concat(m.type === 'card' ? [['card', m.kind === 'card' ? t('phCard') : t('phOther')]] : []);
    const msgTypeOf = (m) => (m.type === 'media' ? (m.kind === 'video' ? 'video' : 'image') : m.type === 'sticker' ? (m.pack ? 'pack' : m.sticker === 'thanks' ? 'thanks' : 'ok') : m.type);
    const chatHtml = () => {
      const n = q.chat.length;
      return q.chat.map((m, i) => {
        const ro = isL('chat.' + i), who = m.from === 'seller' ? 'seller' : 'buyer';
        const head = ro ? `<div class="t">${lk('chat.' + i)}${esc(t(who))} · ${esc(m.t)}${tools('chat', i, n, true)}</div>`
          : `<div class="ce-mhead">${lk('chat.' + i)}${fs(`chat.${i}.from`, [['buyer', t('buyer')], ['seller', t('seller')]])}${fv(`chat.${i}.t`, 'YYYY-MM-DD HH:mm', '150px')}
            <select class="ce-in" data-type="chat.${i}">${msgTypeOpts(m).map(([v, l]) => `<option value="${v}" ${msgTypeOf(m) === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>${tools('chat', i, n, false)}</div>`;
        let body;
        if (ro) body = chatMsg(m, i, 'show').replace(/^[\s\S]*?<\/div>/, '').replace(/<\/div>$/, '');   // 鎖定：照原樣顯示
        else if (m.type === 'text') body = fz(`chat.${i}.text`, '', 3);
        else if (m.type === 'media') body = `<div class="ph"><span class="ph-k">${esc(t(m.kind === 'video' ? 'phVideo' : 'phPhoto'))}</span>${fz(`chat.${i}.desc`, t('phDescPh'), 2)}</div>`;
        else if (m.type === 'sticker' && m.pack) body = `<img class="stk" src="${esc(DB().stickerUrl(m))}" alt="${esc(t('stickerFail'))}" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'stk-fail',textContent:this.alt}))">${fz(`chat.${i}.desc`, t('stickerDescPh'))}`;
        else if (m.type === 'sticker') body = `<span class="sticker">${m.sticker === 'thanks' ? '🙏' : '👌'}</span>`;
        else body = `<div class="ph"><span class="ph-k">${m.kind === 'card' ? esc(t('phCard')) : esc(t('phOther'))}</span>${m.kind !== 'card' ? `<div class="ph-d">${esc(t('phOtherHint', { n: m.code ?? '?' }))}</div>` : ''}</div>`;
        return `${insBtn('chat', i, t('ceIns'))}<div class="msg ${who} ${ro ? 'locked' : ''} ce-msg">${head}${body}${roNote(ro)}</div>`;
      }).join('') + insBtn('chat', n, t('ceIns'));
    };
    const sysInfo = (d) => `<div class="sysinfo">${sysInfoHtml(q.request, d)}</div>`;
    const drcHtml = (side) => {
      const list = q.drc[side], n = list.length;
      return (list.map((d, i) => {
        if (side === 'buyer' && i === 0 && d.type === 'offer') return `<div class="item"><span class="soft">${fv('drc.buyer.0.t', 'YYYY-MM-DD HH:mm', '150px')}</span>${sysInfo(d)}</div>`;
        const key = 'drc.' + side + '.' + i, ro = d.type !== 'offer' && isL(key);
        const head = `<div class="ce-mhead">${d.type !== 'offer' ? lk(key) : ''}${fv(`drc.${side}.${i}.t`, 'YYYY-MM-DD HH:mm', '150px', false, ro)}${tools('drc.' + side, i, n, ro)}</div>`;
        const body = d.type === 'offer' ? `<div class="row" style="gap:6px"><span class="soft small">${esc(t('ceOffer'))}</span>${fs(`drc.${side}.${i}.solution`, solOpts)}${fv(`drc.${side}.${i}.amount`, '', '110px', true)}</div>`
          : d.by === 'shopee' ? `<div class="shopee"><b>${esc(t('shopeeBy'))}</b>${fz(`drc.${side}.${i}.text`, '', 3, ro)}</div>` : fz(`drc.${side}.${i}.text`, '', 2, ro);
        return `<div class="item ${ro ? 'locked' : ''}">${head}${body}${roNote(ro)}</div>`;
      }).join('') || `<div class="soft small">${t('none')}</div>`) + `<button type="button" class="ce-ins" data-act="add" data-arr="drc.${side}">${esc(t('ceInsDrc'))}</button>`;
    };
    const reasonList = () => { const rl = (rules.reasons || []).map((x) => x.en); return (rl.includes(q.request.reason) ? [] : [[q.request.reason || '', (q.request.reason || '—') + ' (?)']]).concat(rl.map((r) => [r, reasonLabel(r)])); };
    const mediaHtml = () => {
      const list = q.request.media || [];
      return `<h4>${esc(t('reqMedia', { n: list.length }))}</h4><div class="phs">${list.map((x, i) => { const ro = isL('request.media.' + i);
        return `<div class="${ro ? 'locked' : ''}"><div class="row" style="gap:4px">${lk('request.media.' + i)}${tools('request.media', i, list.length, ro)}</div><div class="ph"><span class="ph-k">${esc(t(x.kind === 'video' ? 'phVideo' : 'phPhoto'))}</span>${fz(`request.media.${i}.desc`, t('phDescPh'), 2, ro)}</div>${roNote(ro)}</div>`; }).join('')}</div>
        <div class="row" style="gap:6px;margin-top:4px"><button type="button" class="ce-ins" data-act="addmedia" data-kind="image">${esc(t('ceAddPhoto'))}</button><button type="button" class="ce-ins" data-act="addmedia" data-kind="video">${esc(t('ceAddVideo'))}</button></div>`;
    };
    const qPartHtml = () => {
      let h = '';
      if (q.type === 'A' || q.type === 'B') h += `<h4>${esc(t('options'))} <span class="soft">· ${esc(t('answerHint'))}</span></h4>${(q.options || []).map((o, i) => `<div class="row ce-opt"><input type="radio" name="ce_ans" data-ans="${esc(o.id)}" ${o.id === q.answer ? 'checked' : ''} title="${esc(t('correct'))}"><b class="mono">${esc(o.id)}.</b>${fz(`options.${i}.text`, t('ceOptPh'))}${(q.options || []).length > 2 ? tools('options', i, q.options.length, false) : ''}</div>`).join('')}
        ${(q.options || []).length < 10 ? `<button type="button" class="ce-ins" data-act="add" data-arr="options">${esc(t('ceAddOpt'))}</button>` : ''}`;
      if (q.type === 'G') h += `<div class="small muted" style="margin-top:10px">${esc(t('ceGrpNote'))}</div>`;
      if (opts.point) h += `<h4>${esc(t('point'))}</h4>${fz('point', '', 2)}`;
      if (q.type === 'B' || q.type === 'C') h += `<h4>${esc(t('modelAnswer'))}</h4>${fz('modelAnswer', '', 3)}<h4>${esc(t('rubric'))}</h4>${fz('rubric', '', 3)}`;
      return h + `<h4>${esc(t('explanation'))}</h4>${fz('explanation', '', 4)}`;
    };
    function html() {
      const r = q.request, a = allowed();
      const left = `<div class="cutoff">${esc(t('qeCutoff'))} ${fv('cutoff', 'YYYY-MM-DD HH:mm', '160px')}</div>
        <div class="prompt">${fz('prompt', '', 2)}</div>
        <div class="parties row" style="gap:6px;flex-wrap:wrap">${esc(t('buyer'))} ${fv('buyer.username', t('ceUserPh'), '140px')}${fv('buyer.id', t('ceIdPh'), '120px', true)} · ${esc(t('seller'))} ${fv('seller.username', t('ceUserPh'), '140px')}${fv('seller.id', t('ceIdPh'), '120px', true)}</div>
        <h4>${esc(t('orderItems'))}</h4>${itemsHtml('order.items', 'ceAddItem')}
        <h4>${lk('payment')}${esc(t('payment'))}</h4><div class="box ce-kv ${isL('payment') ? 'locked' : ''}"><span>${esc(t('method'))}</span>${fz('payment.method', '', 0, isL('payment'))}<span>${esc(t('status'))}</span>${fz('payment.status', '', 0, isL('payment'))}</div>${roNote(isL('payment'))}
        <h4>${esc(t('logistics'))} · ${lk('logistics.carrier')}<span style="display:inline-block;width:180px;vertical-align:middle">${fz('logistics.carrier', '', 0, isL('logistics.carrier'))}</span></h4>
        <div class="box">${q.logistics.events.map((e, i) => { const ro = isL('logistics.events.' + i); return `<div class="row ce-ev ${ro ? 'locked' : ''}">${lk('logistics.events.' + i)}${fv(`logistics.events.${i}.t`, 'YYYY-MM-DD HH:mm', '150px', false, ro)}<span style="flex:1">${fz(`logistics.events.${i}.status`, '', 0, ro)}</span>${tools('logistics.events', i, q.logistics.events.length, ro)}</div>`; }).join('')}
          <button type="button" class="ce-ins" data-act="add" data-arr="logistics.events">${esc(t('ceAddEv'))}</button></div>
        <h4>${esc(t('chat'))}</h4><div class="chat">${chatHtml()}</div>
        <h4>${esc(t('drc'))}</h4><div class="drc"><div class="box"><b class="small">${esc(t('drcBuyer'))}</b>${drcHtml('buyer')}</div><div class="box"><b class="small">${esc(t('drcSeller'))}</b>${drcHtml('seller')}</div></div>`;
      const right = `<h4>${esc(t('request'))}</h4>
        <div class="box ce-kv"><span>${esc(t('solution'))}</span>${fs('request.solution', solOpts.map(([v, l]) => [v, a.includes(v) ? l : `${l}（${lang === 'zh' ? '不能選' : 'not allowed'}）`]))}
          <span>${esc(t('amount'))}</span><span><b id="ce_amt">$${esc(fmtAmt(r.amount))}</b> <span class="small soft">（${esc(t('ceAmtAuto'))}）</span></span>
          <span>${esc(t('deduction'))}</span>${fv('request.deduction', '0', '120px', true)}
          <span>${esc(t('reason'))}</span>${fs('request.reason', reasonList())}
          <span>${lk('request.remark')}${esc(t('remark'))}</span><span>${fz('request.remark', '', 2, isL('request.remark'))}${roNote(isL('request.remark'))}</span></div>
        ${mediaHtml()}
        <h4>${esc(t('reqItems'))}</h4>${itemsHtml('request.items', 'ceAddReqItem')}
        ${qPartHtml()}`;
      return `<div class="ce-bar">${esc(t('ceBar'))}${opts.locks ? ' ' + esc(t('ceBarLock')) : ''}</div><div id="ce_err" class="banner err" hidden></div>
        <div class="card detail ce"><div class="qbody"><div>${left}</div><div>${right}</div></div></div>`;
    }
    const render = () => { host.innerHTML = html(); };
    render();
    host.addEventListener('input', (e) => {
      const el = e.target;
      if (el.dataset.z) {
        const p = el.dataset.z, cur = getP(q, p), v = Object.assign({ zh: '', en: '' }, cur && typeof cur === 'object' ? cur : {}, { zh: el.value });
        if (!el.value.trim()) v.en = '';
        setP(q, p, v); touch(); return;
      }
      const p = el.dataset.p; if (!p || el.tagName === 'SELECT') return;
      setP(q, p, el.dataset.num ? (el.value === '' ? '' : Number(el.value)) : el.value); touch();
      if (/^request\.(items|deduction)/.test(p)) { recalc(); const a = $('#ce_amt', host); if (a) a.textContent = '$' + fmtAmt(q.request.amount); }
    });
    host.addEventListener('change', (e) => {
      const el = e.target;
      if (el.dataset.ans) { q.answer = el.dataset.ans; touch(); return; }
      if (el.dataset.type) {   // 訊息類型：保留時間、說話者、鎖定
        const cur = getP(q, el.dataset.type), v = el.value, base = { t: cur.t, from: cur.from };
        if (cur.lock) base.lock = true;
        if (v === 'text') Object.assign(base, { type: 'text', text: { zh: '', en: '' } });
        else if (v === 'image' || v === 'video') Object.assign(base, { type: 'media', kind: v, desc: (cur.type === 'media' && cur.desc) || { zh: '', en: '' } });
        else if (v === 'ok' || v === 'thanks') Object.assign(base, { type: 'sticker', sticker: v });
        else return;
        setP(q, el.dataset.type, base); touch(); render(); return;
      }
      const p = el.dataset.p; if (!p) return;
      if (el.tagName === 'SELECT') { setP(q, p, el.value); touch(); }
      if (p === 'request.reason') fitSolution();
      if (/^request\.|^drc\./.test(p)) { recalc(); render(); }
    });
    host.addEventListener('click', (e) => {
      const lb = e.target.closest('[data-lock]');
      if (lb && opts.locks) { const k = lb.dataset.lock; DB().locks.set(q, k, !DB().locks.isLocked(q, k)); touch(); render(); return; }
      const b = e.target.closest('[data-act]'); if (!b) return;
      const act = b.dataset.act;
      if (act === 'addmedia') { q.request.media = (q.request.media || []).concat([{ kind: b.dataset.kind, desc: { zh: '', en: '' } }]); touch(); render(); return; }
      const arrP = b.dataset.arr, arr = getP(q, arrP) || [], i = +b.dataset.i;
      if (act === 'del') arr.splice(i, 1);
      else if (act === 'up') [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
      else if (act === 'down') [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
      else if (act === 'ins' && arrP === 'chat') {
        const prev = arr[i - 1], next = arr[i];
        arr.splice(i, 0, { t: (prev && prev.t) || (next && next.t) || '', from: prev && prev.from === 'buyer' ? 'seller' : 'buyer', type: 'text', text: { zh: '', en: '' } });
      } else if (act === 'add') {
        const last = arr.at(-1);
        if (/items$/.test(arrP)) arr.push(arrP.startsWith('request') && q.order.items[0] ? clone(Object.assign({}, q.order.items[0], { qty: 1, lock: undefined })) : { name: { zh: '', en: '' }, variation: { zh: '', en: '' }, qty: 1, price: 0 });
        else if (arrP.startsWith('drc')) arr.push({ t: (last && last.t) || '', type: 'text', text: { zh: '', en: '' } });
        else if (arrP === 'logistics.events') arr.push({ t: (last && last.t) || '', status: { zh: '', en: '' } });
        else if (arrP === 'options') arr.push({ id: '', text: { zh: '', en: '' } });
      }
      setP(q, arrP, arr);
      if (arrP === 'options') { const old = (q.options || []).findIndex((o) => o.id === q.answer); q.options.forEach((o, k) => { o.id = String.fromCharCode(97 + k); }); q.answer = old >= 0 && old < q.options.length ? q.options[old].id : ''; }
      arr.forEach((x) => { if (x && x.lock === undefined) delete x.lock; });
      recalc(); touch(); render();
    });
    return {
      get() {
        const out = clone(q);
        (out.order.items || []).concat(out.request.items || []).forEach((it) => { if (it.variation && !String(it.variation.zh || '').trim()) delete it.variation; });
        if (!String(out.cutoff || '').trim()) delete out.cutoff; else out.cutoff = String(out.cutoff).trim();
        if (out.request.media && !out.request.media.length) delete out.request.media;
        let errs = DB() && DB().check ? DB().check(out, rules, { allowEmptyEn: true }).errors : [];
        if (opts.keyTodo && DB().splitKeyTodo) errs = DB().splitKeyTodo(errs).errors;
        $$('.ce-bad', host).forEach((x) => x.classList.remove('ce-bad'));
        const box = $('#ce_err', host);
        if (errs.length) {
          errs.forEach((er) => {   // 錯誤標在欄位旁：chat[3].text.zh empty → chat.3.text
            const p = er.split(' ')[0].replace(/\[(\d+)\]/g, '.$1').replace(/\.(zh|en)$/, '');
            $$('[data-z],[data-p]', host).forEach((f) => { const fp = f.dataset.z || f.dataset.p; if (fp === p || fp.startsWith(p + '.') || p.startsWith(fp + '.')) f.classList.add('ce-bad'); });
          });
          box.innerHTML = `<b>${esc(t('ceErrs'))}</b><br>${errs.slice(0, 8).map(esc).join('<br>')}`; box.hidden = false; box.scrollIntoView({ block: 'center' });
          return { errors: errs };
        }
        box.hidden = true;
        return { question: out };
      },
    };
  }
  const fmtAmt = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : String(n ?? ''));
  /** System Info：買家 DRC 第一筆（照 DMS，欄位名稱一律英文；Remark 依介面語言） */
  function sysInfoHtml(r, d) {
    r = r || {}; d = d || {};
    return `<b>Request Return/Refund</b><br>Solution: ${esc(d.solution || r.solution || '')}<br>Refund Amount: $${esc(fmtAmt(d.amount ?? r.amount))}<br>Return Reason: ${esc(r.reason || '')}${L(r.remark) ? `<br>Remark: ${esc(L(r.remark))}` : ''}`;
  }

  // ───────── 處理狀態：英文待翻譯、AI 檢查、判斷標準缺口（草稿題目與範例共用） ─────────
  Object.assign(I18N.zh, {
    wkCmdTitle: '有修改需要處理', wkCmdHint: '複製指令，在 SeaTalk 傳給 @RRTP Assistant；完成後這裡會自動更新。',
    wkEnQ: '英文待翻譯 {n} 題', wkRvQ: '待 AI 檢查 {n} 題', wkEnF: '英文待翻譯 {n} 個欄位', wkRv1: '待 AI 檢查', wkGap1: '待分析判斷標準',
    enPendingTitle: '英文待翻譯', enPendingHint: '這些欄位的中文已更新，英文還沒跟上。請按「送翻譯」由排程翻譯（草稿也可以在 SeaTalk 傳「處理」指令）。',
    enPendingBlock: '英文翻譯完成前不能加入題庫', rvTitle: 'AI 檢查（前後矛盾＋盲答）', rvOk: '沒有發現問題', rvIssues: '發現 {n} 個問題', rvStale: '檢查之後又修改過，下次處理時會重新檢查',
    rvAsk: '要求 AI 檢查', rvAsked: '已排入 AI 檢查，請傳「{cmd}」', rvWanted: '已排入 AI 檢查',
    lv_must: '必改', lv_suggest: '建議', lv_note: '提醒', blindOk: '盲答與正解一致', blindDiff: '盲答與正解不同', blindPicked: 'AI 沒看答案時選了 {a}：', blindHint: '請確認正解，或題目內容是否足以支持正解。', mkEn: '譯', mkRv: 'AI',
    gk_missing: '判斷標準缺少條文', gk_ambiguous: '判斷標準條文模糊', gk_ai_misread: 'AI 讀錯（標準已足夠）', gapFromTrainer: '依你修改的判斷分析',
    pl_chat: '聊聊第 {n} 則', pl_chatDesc: '聊聊第 {n} 則（照片 / 影片描述）', pl_drcB: '買家 DRC 第 {n} 則', pl_drcS: '賣家 DRC 第 {n} 則', pl_remark: '申請備註',
    pl_oName: '訂單商品 {n} 名稱', pl_oVar: '訂單商品 {n} 規格', pl_rName: '申退商品 {n} 名稱', pl_rVar: '申退商品 {n} 規格', pl_payM: '付款方式', pl_payS: '付款狀態',
    pl_carrier: '物流商', pl_ev: '物流第 {n} 筆', pl_prompt: '題目問句', pl_point: '判斷重點', pl_expl: '解析', pl_model: '參考答案', pl_rubric: '評分標準', pl_opt: '選項 {n}',
  });
  Object.assign(I18N.en, {
    wkCmdTitle: 'Changes to process', wkCmdHint: 'Copy the command and send it to @RRTP Assistant on SeaTalk; this page updates automatically when done.',
    wkEnQ: 'English pending: {n} question(s)', wkRvQ: 'AI check pending: {n} question(s)', wkEnF: '{n} English field(s) pending', wkRv1: 'AI check pending', wkGap1: 'Criteria analysis pending',
    enPendingTitle: 'English pending', enPendingHint: 'The Chinese of these fields was updated but the English has not caught up. Press Translate to let the scheduler translate them (for drafts you can also send the Process command in SeaTalk).',
    enPendingBlock: 'Cannot add to the bank until the English is translated', rvTitle: 'AI check (consistency + blind answer)', rvOk: 'No problems found', rvIssues: '{n} issue(s) found', rvStale: 'Edited after the check; it will be checked again next time',
    rvAsk: 'Request AI check', rvAsked: 'AI check requested. Send "{cmd}"', rvWanted: 'AI check requested',
    lv_must: 'Must fix', lv_suggest: 'Suggestion', lv_note: 'Note', blindOk: 'Blind answer matches the key', blindDiff: 'Blind answer differs from the key', blindPicked: 'Without seeing the key, the AI chose {a}: ', blindHint: 'Check the key, or whether the case supports it.', mkEn: 'EN', mkRv: 'AI',
    gk_missing: 'Missing rule in the criteria', gk_ambiguous: 'Ambiguous rule in the criteria', gk_ai_misread: 'AI misread (criteria are sufficient)', gapFromTrainer: 'Based on your corrected judgement',
    pl_chat: 'Chat #{n}', pl_chatDesc: 'Chat #{n} (photo / video)', pl_drcB: 'Buyer DRC #{n}', pl_drcS: 'Seller DRC #{n}', pl_remark: 'Request remark',
    pl_oName: 'Order item {n} name', pl_oVar: 'Order item {n} variation', pl_rName: 'Requested item {n} name', pl_rVar: 'Requested item {n} variation', pl_payM: 'Payment method', pl_payS: 'Payment status',
    pl_carrier: 'Carrier', pl_ev: 'Logistics #{n}', pl_prompt: 'Prompt', pl_point: 'Key point', pl_expl: 'Explanation', pl_model: 'Model answer', pl_rubric: 'Rubric', pl_opt: 'Option {n}',
  });
  /** 欄位路徑 → 講師看得懂的位置 */
  function pathLabel(p) {
    const m = (re) => re.exec(p), n = (x) => Number(x) + 1; let r;
    if ((r = m(/^chat\.(\d+)\.text$/))) return t('pl_chat', { n: n(r[1]) });
    if ((r = m(/^chat\.(\d+)\.desc$/))) return t('pl_chatDesc', { n: n(r[1]) });
    if ((r = m(/^drc\.buyer\.(\d+)\.text$/))) return t('pl_drcB', { n: n(r[1]) });
    if ((r = m(/^drc\.seller\.(\d+)\.text$/))) return t('pl_drcS', { n: n(r[1]) });
    if ((r = m(/^(order|request)\.items\.(\d+)\.(name|variation)$/))) return t('pl_' + (r[1] === 'order' ? 'o' : 'r') + (r[3] === 'name' ? 'Name' : 'Var'), { n: n(r[2]) });
    if ((r = m(/^logistics\.events\.(\d+)\.status$/))) return t('pl_ev', { n: n(r[1]) });
    if ((r = m(/^options\.(\d+)\.text$/))) return t('pl_opt', { n: String.fromCharCode(97 + Number(r[1])) });
    return t({ 'request.remark': 'pl_remark', 'payment.method': 'pl_payM', 'payment.status': 'pl_payS', 'logistics.carrier': 'pl_carrier', prompt: 'pl_prompt', point: 'pl_point',
      explanation: 'pl_expl', modelAnswer: 'pl_model', rubric: 'pl_rubric' }[p] || p);
  }
  const metaOf = (x) => (x && x._m) || { enPending: [], rev: 0, review: null, reviewWanted: false };
  /** 下次「處理」會做什麼 */
  const needsReview = (m) => m.reviewWanted || (m.rev > 0 && m.rev > ((m.review && m.review.rev) || 0));
  const sampleNeedsGap = (smp) => {
    const sg = smp.suggest; if (!smp.judgedBy || !sg) return false;
    if (smp.question && smp.question.type === 'G' && !sg.subAnswers) return false;   // 單選題改成題組：舊的 AI 判斷不能比較
    const cur = { answer: smp.answer || '', pointZh: smp.pointZh || '' };
    if (cur.answer === (sg.answer || '') && cur.pointZh === (sg.pointZh || '')) return false;
    const b = smp.criteriaGap && smp.criteriaGap.basis; return !b || b.answer !== cur.answer || b.pointZh !== cur.pointZh;
  };
  function cmdBox(cmd, counts) {
    return `<div class="banner info wkbox"><div><b>${esc(t('wkCmdTitle'))}</b> <span class="small">${esc(counts)}</span><div class="small" style="margin-top:2px">${esc(t('wkCmdHint'))}</div></div>
      <span class="cmd" style="padding:6px 12px"><code style="font-size:15px">${esc(cmd)}</code><button class="btn sm" type="button" data-copycmd="${esc(cmd)}">${esc(t('copy'))}</button></span></div>`;
  }
  function enPendingHtml(m) {
    if (!m.enPending.length) return '';
    return `<div class="banner warn" style="border-radius:0;border-width:0 0 1px"><b>${esc(t('enPendingTitle'))}</b>：${m.enPending.length > 8 ? esc(t('enPendingN', { n: m.enPending.length })) : m.enPending.map((p) => esc(pathLabel(p))).join('、')}<div class="small" style="margin-top:2px">${esc(t('enPendingHint'))}</div></div>`;
  }
  /** 盲答：AI 沒看答案自己作答的結果（只顯示目前版本的） */
  function blindHtml(m, q) {
    const b = m.blind; if (!b || b.rev !== m.rev) return '';
    if (q && q.type === 'G') {   // 題組：列出和正解不同的小題
      const diff = (q.group || []).filter((x) => (b.subAnswers || {})[x.id] !== (q.subAnswers || {})[x.id]);
      return !diff.length ? `<div class="rvitem"><span class="chip ok">${esc(t('blindOk'))}</span><div class="small muted">${esc(b.reason || '')}</div></div>`
        : `<div class="rvitem"><span class="chip lv-must">${esc(t('blindDiff'))}</span><div class="small"><b>${esc(t('blindSubs'))}</b>${diff.map((x) => { const o = grpOpt(x, (b.subAnswers || {})[x.id]); return `<div>・${esc(L(x.text))} → ${esc(o ? L(o.text) : '—')}</div>`; }).join('')}<div>${esc(b.reason || '')}</div><div class="muted">${esc(t('blindHint'))}</div></div></div>`;
    }
    const opt = ((q && q.options) || []).find((o) => o.id === b.answer);
    return b.match ? `<div class="rvitem"><span class="chip ok">${esc(t('blindOk'))}</span><div class="small muted">${esc(b.reason || '')}</div></div>`
      : `<div class="rvitem"><span class="chip lv-must">${esc(t('blindDiff'))}</span><div class="small"><b>${esc(t('blindPicked', { a: b.answer + (opt ? '. ' + L(opt.text) : '') }))}</b> ${esc(b.reason || '')}<div class="muted">${esc(t('blindHint'))}</div></div></div>`;
  }
  function reviewHtml(m, canAsk, q) {
    const r = m.review, stale = r && m.rev > (r.rev || 0);
    const ask = canAsk ? (m.reviewWanted ? `<span class="chip info">${esc(t('rvWanted'))}</span>` : `<button class="btn sm ghost" type="button" id="rvAsk">${esc(t('rvAsk'))}</button>`) : '';
    if (!r) return ask ? `<div class="rvbox"><div class="row"><b>${esc(t('rvTitle'))}</b><span class="spacer"></span>${ask}</div></div>` : '';
    const bad = !stale && (r.verdict === 'issues' || (m.blind && m.blind.rev === m.rev && m.blind.match === false));
    return `<div class="rvbox ${bad ? 'bad' : ''}"><div class="row"><b>${esc(t('rvTitle'))}</b>
        <span class="chip ${r.verdict === 'ok' ? 'ok' : 'warn'}">${esc(r.verdict === 'ok' ? t('rvOk') : t('rvIssues', { n: (r.items || []).length }))}</span>
        <span class="small soft">${esc(dt(r.at))}</span>${stale ? `<span class="chip">${esc(t('rvStale'))}</span>` : ''}<span class="spacer"></span>${ask}</div>
      ${r.summary ? `<div class="small" style="margin-top:4px">${esc(r.summary)}</div>` : ''}
      ${blindHtml(m, q)}
      ${(r.items || []).map((x) => `<div class="rvitem"><span class="chip lv-${esc(x.level)}">${esc(t('lv_' + x.level))}</span><div><b class="small">${esc(x.where || '')}</b> <span class="small">${esc(x.issue)}</span>${x.fix ? `<div class="small muted">→ ${esc(x.fix)}</div>` : ''}</div></div>`).join('')}</div>`;
  }

  // ───────── 草稿校對 ─────────
  async function viewDraft(draftId) {
    const main = shell('drafts', `<div class="empty-state"><span class="spin"></span> ${esc(t('loading'))}</div>`);
    let data;
    try { [data] = await Promise.all([api('t_getDraft', { draftId }), getTopics().catch(() => null)]); } catch (e) { showError(e); return; }
    /** 依目前的 DMS 規則重新檢查（規則加入前生成的題目也會標出來） */
    const ruleErrs = (q) => { if (!DB() || !DB().check) return []; const x = clone(q); ['id', 'reviewed', 'criteriaVersion', 'warnings', 'bankedAs', '_m'].forEach((k) => delete x[k]); return DB().check(x, dmsNow(), { allowEmptyEn: true }).errors; };
    let { draft, questions } = data;
    const params = new URLSearchParams((location.hash.split('?')[1]) || '');
    let idx = Math.max(0, questions.findIndex((q) => q.id === params.get('q')));
    let work = null, dirty = false, saving = false, editing = false, ed = null;
    const cmd = '生成考題 ' + draft.draftId;
    leaveGuard = () => { if (isDirty()) toast(t('unsavedDropped'), 4000); return true; };   // 不跳提醒

    /** 有沒有真的改過（和目前存檔的題目比；改了又改回去不算） */
    const STRIPK = ['id', 'reviewed', 'criteriaVersion', 'warnings', 'bankedAs', '_m'];
    const canonQ = (q) => { const x = clone(q || {}); STRIPK.forEach((k) => delete x[k]); return JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((o, y) => { o[y] = v[y]; return o; }, {}) : v)); };
    const isDirty = () => editing || !!(work && questions[idx] && canonQ(work) !== canonQ(questions[idx]));
    const live = () => questions.filter((q) => !q.bankedAs);
    const trAllList = () => live().filter((q) => metaOf(q).enPending.length && !metaOf(q).translateWanted);
    const revAllList = () => live().filter((q) => !q.reviewed && !ruleErrs(q).length && !metaOf(q).enPending.length && !metaOf(q).translateWanted);
    function header() {
      const all = questions.length, rev = questions.filter((q) => q.reviewed).length;
      const toBank = questions.filter((q) => q.reviewed && !q.bankedAs).length, busy = draft.status === 'generating' || draft.status === 'deleted';
      const nTr = trAllList().length, nRev = revAllList().length, notRev = live().filter((q) => !q.reviewed).length;
      return `<div class="row"><a href="#/drafts">${esc(t('back'))}</a>
        <h1>${esc(draft.draftId)} ${esc(draft.name)}</h1>${statusChip(draft.status)}
        <span class="chip">${esc(t('reviewedN', { a: rev, b: all }))}</span>
        <span class="spacer"></span>
        ${refreshBtn('reload')}
        ${!busy && draft.status !== 'banked' ? `<button class="btn" id="trAll" ${nTr ? '' : 'disabled'} title="${esc(t('trHint2'))}">${esc(t('trAll', { n: nTr }))}</button>
        <button class="btn" id="revAll" ${nRev ? '' : 'disabled'} title="${esc(t('revAllHint'))}">${esc(t('revAll', { n: nRev }))}</button>
        <button class="btn ok" id="bankAdd" ${toBank ? '' : 'disabled'} title="${toBank ? '' : esc(t('readyNeed', { n: notRev }))}">${esc(t('addToBank', { n: toBank }))}</button>` : ''}
        ${draft.status === 'banked' ? `<a class="btn" href="#/bank?tab=q">${esc(t('goBank'))} →</a>` : ''}
        ${draft.status !== 'deleted' && me.can.draft ? `<details class="mmenu"><summary class="btn" >${esc(t('more'))}</summary><div class="mmenu-pop"><button class="btn ghost danger" id="delDraft">${esc(t('delDraft'))}</button></div></details>` : ''}
      </div>
      ${draft.status === 'deleted' ? `<div class="banner warn">${esc(t('deletedNote'))}</div>` : ''}
      ${draft.status === 'generating' ? `<div class="banner info row"><span>${esc(t('genBanner', { a: draft.imported, b: draft.target }))}</span>
        <span class="cmd" style="padding:6px 12px"><code style="font-size:15px">${esc(cmd)}</code><button class="btn sm" id="cpy2">${esc(t('copy'))}</button></span><span class="small">${esc(t('genAuto'))}</span></div>` : ''}`;
    }
    function listHtml() {
      return questions.map((q, i) => {
        const opt = (q.options || []).find((o) => o.id === q.answer);
        return `<div class="qitem ${i === idx ? 'on' : ''}" data-i="${i}" role="button" tabindex="0">
          <span class="dot ${q.reviewed ? 'on' : ''}" title="${esc(q.reviewed ? t('reviewedTag') : t('notReviewed'))}"></span>
          <span class="id">${esc(q.id.split('-').pop())}</span><span class="chip" style="padding:0 7px">${esc(q.type)}</span>
          <span class="ans">${esc(q.type === 'G' ? grpSummary(q) : opt ? L(opt.text) : L(q.point))}</span>${metaOf(q).enPending.length ? `<span class="chip warn mk" title="${esc(t('enPendingTitle'))}">${esc(t('mkEn'))}</span>` : ''}${(() => { const m = metaOf(q), r = m.review; if (!r || r.rev !== m.rev) return ''; const ok = r.verdict === 'ok' && !(m.blind && m.blind.rev === m.rev && m.blind.match === false); return `<span class="chip ${ok ? 'ok' : 'warn'} mk" title="${esc(t('rvTitle'))}">${esc(t('mkRv'))}</span>`; })()}${q.bankedAs ? `<span class="chip ok" style="padding:0 6px" title="${esc(t('bankedAs', { id: q.bankedAs }))}">${esc(q.bankedAs)}</span>` : ''}${ruleErrs(q).length ? `<span class="wmark" style="color:var(--err)" title="${esc(t('ruleErrTitle'))}">!</span>` : q.warnings && q.warnings.length ? '<span class="wmark" title="warnings">!</span>' : ''}</div>`;
      }).join('');
    }
    /** 判斷重點、參考答案、評分標準、解析：唯讀顯示，按「編輯題目」修改（V2.3：只改中文） */
    function biField(key, label) {
      const v = L(work[key]);
      return `<h4>${esc(label)}</h4><div class="box" style="white-space:pre-wrap">${v ? esc(v) : '<span class="soft">—</span>'}</div>`;
    }
    function seedFactsHtml(m0) {   // V2.5：變化設定表與 AI 標註
      const rows = m0.seedFacts || [];
      if (!rows.length) return '';
      const lab = (k) => k.startsWith('extra:') ? k.slice(6) : t('sfK_' + k);
      const refs = m0.seedRefs || [];
      return `<div class="sfacts"><details open><summary><b>${esc(t('sfTitle'))}</b> <span class="soft small">${esc(t('sfHint'))}</span></summary>
        <table class="sf-tb"><thead><tr><th>${esc(t('sfCol'))}</th><th>${esc(t('sfS'))}</th><th>${esc(t('sfV'))}</th></tr></thead><tbody>
        ${rows.map((r) => `<tr class="${r.s === r.v ? '' : 'chg'}"><th>${esc(lab(r.k || ''))}</th><td>${esc(r.s || '')}</td><td>${esc(r.v || '')}</td></tr>`).join('')}</tbody></table>
        <details class="sf-refs"><summary class="soft small">${esc(t('sfRefs'))}（${refs.length}）</summary>
        ${refs.length ? `<ul>${refs.map((x) => `<li><code>${esc(x.at || '')}</code> ${x.word ? `「${esc(x.word)}」` : ''} → <b>${esc(x.slot || '')}</b>${x.note ? ` <span class="soft">${esc(x.note)}</span>` : ''}</li>`).join('')}</ul>` : `<div class="soft small">${esc(t('sfNoRefs'))}</div>`}
        </details></details></div>`;
    }
    function detailHtml() {
      if (!questions.length) return `<div class="card empty-state">${draft.status === 'generating' ? '<span class="spin"></span> ' : ''}${esc(t('generated', { a: draft.imported, b: draft.target }))}</div>`;
      const q = work, src = questions[idx];
      if (editing) return `<div class="card detail"><div class="dhead"><span class="id">${esc(src.id)}</span><span class="chip">Type ${esc(q.type)}</span><span class="spacer"></span>
          <button class="btn sm" id="ceCancel">${esc(t('cancel'))}</button><button class="btn sm brand" id="ceSave">${esc(t('save'))}</button></div></div><div id="ce_host"></div>
          <div id="saveErr" class="banner err" hidden></div><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn" id="ceCancel2">${esc(t('cancel'))}</button><button class="btn brand" id="ceSave2">${esc(t('save'))}</button></div>`;
      const m0 = metaOf(src), trw = !!m0.translateWanted, nEn = m0.enPending.length;
      const qv = (() => {   // 標出來自範例鎖定區域的內容
        if (!(m0.seedLocks || []).length || !DB().locks) return q;
        const x = clone(q); m0.seedLocks.forEach((k) => DB().locks.set(x, k, true)); return x;
      })();
      const { left, req } = caseHtml(qv, (m0.seedLocks || []).length ? 'show' : undefined);
      const editable = draft.status !== 'generating' && draft.status !== 'deleted' && !src.bankedAs;
      const errs = ruleErrs(q), warns = src.warnings || [];
      const keyTxt = q.type === 'G' ? grpSummary(q) : (() => { const o = (q.options || []).find((x) => x.id === q.answer); return o ? o.id + '. ' + L(o.text) : ''; })();
      const noKey = q.type === 'G' ? (q.group || []).some((x) => !(q.subAnswers || {})[x.id]) : q.type !== 'C' && !q.answer;
      const step = (n, state, title, body, act) => `<div class="st ${state}"><div class="n"><i>${n}</i><span>${esc(title)}</span>${act ? `<span class="act">${act}</span>` : ''}</div><div class="d">${body}</div></div>`;
      const s1 = [(m0.seedLocks || []).length ? `${esc(t('dStLocks', { n: m0.seedLocks.length }))}` : esc(t('dStRead')),
        errs.length ? `<b>${esc(t('ruleErrTitle'))}</b><br>${errs.slice(0, 5).map(esc).join('<br>')}` : '',
        warns.length ? warns.slice(0, 4).map((w) => '・' + esc(w)).join('<br>') : ''].filter(Boolean).join('<br>');
      const s2 = noKey ? `<b>${esc(t('dStNoKey'))}</b><br>${esc(t('grpKeyHint'))}` : `${esc(keyTxt)}${L(q.point) ? `<br>${esc(t('point'))}：${esc(L(q.point))}` : ''}<br><span class="soft">${esc(m0.seedId ? t('dStKeySeed', { id: m0.seedId }) : t('dStKeyAi'))}</span>`;
      const a3 = trw ? `<button class="btn sm" id="trCancel">${esc(t('trCancel'))}</button>` : nEn && editable ? `<button class="btn sm primary" id="trSend" title="${esc(t('trHint2'))}">${esc(t('trSendShort'))}</button>` : '';
      const s3 = trw ? `<b>${esc(t('stTrWait'))}</b>`
        : nEn ? `<b>${esc(t('stTrN', { n: nEn }))}</b>${m0.translateNote ? `<br><span style="color:var(--err)">${esc(m0.translateNote)}</span>` : ''}
          <details class="soft"><summary style="cursor:pointer">${esc(t('stTrWhich'))}</summary>${m0.enPending.map((p) => esc(pathLabel(p))).join('、')}</details>`
        : esc(t('stTrOk'));
      const s4 = src.bankedAs ? `${esc(t('bankedNote', { id: src.bankedAs }))}<br><a href="#/bank/${esc(src.bankedAs)}">${esc(t('goBank'))} →</a>`
        : src.reviewed ? `${esc(t('reviewedTag'))}`
        : `<span class="soft">${esc(t(errs.length || noKey ? 'dStFixFirst' : nEn || trw ? 'dStEnLater' : 'dStNext'))}</span>`;
      const a4 = src.bankedAs ? '' : src.reviewed ? `<button class="btn sm" id="unrev" ${editable ? '' : 'disabled'}>${esc(t('unmarkReviewed'))}</button>`
        : `<button class="btn sm ok" id="rev" ${editable && !errs.length && !noKey ? '' : 'disabled'}>${esc(t('dStConfirm'))}</button>`;
      const g = m0.criteriaGap;
      return `<div class="card detail">
        <div class="dhead"><span class="id">${esc(src.id)}</span><span class="chip">Type ${esc(q.type)}</span>
          ${m0.seedId ? `<span class="chip">${esc(t('spFrom'))} ${me.role === 'tw' ? `<a href="#/library/${esc(m0.seedId)}">${esc(m0.seedId)}</a>` : esc(m0.seedId)}</span>` : ''}
          ${src.criteriaVersion ? `<span class="chip">${esc(t('criteria'))} ${esc(src.criteriaVersion)}</span>` : ''}
          <span class="spacer"></span>
          <button class="btn sm" id="prev" ${idx === 0 ? 'disabled' : ''}>${esc(t('prev'))}</button>
          <button class="btn sm" id="next" ${idx === questions.length - 1 ? 'disabled' : ''}>${esc(t('next'))}</button>
          ${me.can.draftQ && editable ? `<details class="mmenu"><summary class="btn sm" >${esc(t('more'))}</summary><div class="mmenu-pop"><button class="btn ghost danger" id="del">${esc(t('del'))}</button></div></details>` : ''}
          <button class="btn sm" id="qedit" ${editable && !trw ? '' : 'disabled'}>${esc(t('ceEdit'))}</button>
          <button class="btn sm ${dirty ? 'brand' : ''}" id="save" ${editable && dirty ? '' : 'disabled'} title="${esc(t(dirty ? 'saveHintOn' : 'saveHintOff'))}">${esc(t('save'))}</button></div>
        <div style="padding:12px 16px;border-bottom:1px solid var(--line)"><div class="steps steps4">
          ${step(1, errs.length ? 'todo' : warns.length ? 'warn' : '', t('dStCheck'), s1)}
          ${step(2, noKey ? 'todo' : 'done', t('dStKey'), s2)}
          ${step(3, !nEn && !trw ? 'done' : 'todo', t('stTr'), s3, a3)}
          ${step(4, src.reviewed || src.bankedAs ? 'done' : '', t('dStRev'), s4, a4)}
        </div></div>
        <div id="saveErr" class="banner err" style="border-radius:0" hidden></div>
        ${g ? `<div style="padding:10px 16px;border-bottom:1px solid var(--line)"><div class="gapcard card pad"><div class="row"><b>${esc(t(g.kind === 'ai_misread' ? 'gk_ai_misread' : 'dGapTitle'))}</b><span class="chip">${esc(t('gk_' + g.kind))}</span></div>
          <div class="small" style="margin-top:6px">${esc(g.situation)}</div>${g.suggestion ? `<pre class="gapsug">${esc(g.suggestion)}</pre>` : ''}</div></div>` : ''}
        ${seedFactsHtml(m0)}
        <div class="qbody"><div>${left}</div><div>${req}
          ${(q.options || []).length ? `<h4>${esc(t('options'))} <span class="soft">· ${esc(t('answerHint'))}</span></h4>${(q.options || []).map((o) => `<button type="button" class="opt ${o.id === q.answer ? 'correct' : ''}" data-ans="${esc(o.id)}" ${editable ? '' : 'disabled'}>
            <b>${esc(o.id)}.</b> ${esc(L(o.text))}<span class="hint">${o.id === q.answer ? esc(t('correct')) : esc(t('setAnswer'))}</span></button>`).join('')}` : ''}
          ${q.type === 'G' ? `<h4>${esc(t('grpTitle', { n: (q.group || []).length }))} <span class="soft">· ${esc(t('grpKeyHint'))}</span></h4>${groupHtml(q, 'key', {}, !editable)}` : ''}
          ${biField('point', t('point'))}
          ${q.type === 'B' || q.type === 'C' ? biField('modelAnswer', t('modelAnswer')) + biField('rubric', t('rubric')) : ''}
          ${biField('explanation', t('explanation'))}
        </div></div></div>`;
    }
    function draw() {
      dirty = isDirty();
      main.innerHTML = `${header()}<div class="review"><div class="card qlist" id="qlist">${listHtml()}</div><div id="detail">${detailHtml()}</div></div>`;
      bind();
    }
    function setDirty() { dirty = isDirty(); const b = $('#save'); if (b) { b.disabled = !dirty || saving; b.classList.toggle('brand', dirty); b.title = t(dirty ? 'saveHintOn' : 'saveHintOff'); } }
    function select(i) {
      if (i === idx) return;
      if (isDirty()) toast(t('unsavedDropped'), 4000);   // 不跳提醒：未儲存的修改直接放棄
      idx = i; work = clone(questions[idx]); dirty = false; editing = false; history.replaceState(null, '', '#/draft/' + draft.draftId + '?q=' + questions[idx].id); draw(); window.scrollTo({ top: 0 });
    }
    async function save(reviewed) {
      if (saving) return;
      saving = true; const err = $('#saveErr'); err.hidden = true;
      ['#save', '#rev', '#unrev'].forEach((s) => { const b = $(s); if (b) b.disabled = true; });
      try {
        let r;
        if (dirty) r = await api('t_updateQuestion', { draftId: draft.draftId, qid: questions[idx].id, question: work, reviewed });
        else r = await api('t_setReviewed', { draftId: draft.draftId, qid: questions[idx].id, reviewed: !!reviewed });
        if (r.question) questions[idx] = r.question; else questions[idx].reviewed = r.reviewed;
        draft = r.draft || draft;
        work = clone(questions[idx]); dirty = false; saving = false;
        toast(t('saved'));
        if (reviewed) { const nxt = questions.findIndex((q, i) => i > idx && !q.reviewed); if (nxt >= 0) { idx = nxt; work = clone(questions[idx]); } }
        history.replaceState(null, '', '#/draft/' + draft.draftId + '?q=' + questions[idx].id);
        draw(); if (pending) refetch();
      } catch (e) {
        saving = false;
        err.innerHTML = esc(e.message); err.hidden = false;
        ['#save', '#rev', '#unrev'].forEach((s) => { const b = $(s); if (b) b.disabled = false; }); setDirty(dirty);
      }
    }
    function bind() {
      $('#reload').onclick = () => {
        if (isDirty()) toast(t('unsavedDropped'), 4000);
        dirty = false; editing = false; clearInterval(pollTimer); viewDraft(draft.draftId);
      };
      // V2.3 批次：全部送翻譯、全部確認（略過格式錯誤、英文待翻譯、正解未設定的題目）
      const ta = $('#trAll'); if (ta) ta.onclick = async () => {
        if (isDirty()) toast(t('unsavedDropped'), 4000);
        const list = trAllList(); ta.disabled = true; let n = 0;
        for (const q of list) {
          try { await api('t_requestTranslate', { kind: 'draft', draftId: draft.draftId, qid: q.id }); q._m = Object.assign({}, metaOf(q), { translateWanted: true }); n++; } catch (e) { toast(q.id + '：' + e.message, 5000); }
        }
        editing = false; work = clone(questions[idx]); toast(t('trAllDone', { n }), 5000); draw();
      };
      const ra2 = $('#revAll'); if (ra2) ra2.onclick = async () => {
        const list = revAllList(), skip = live().filter((q) => !q.reviewed).length - list.length;
        if (!(await confirmBox(t('revAllConfirm', { n: list.length, s: skip }), t('revAll', { n: list.length }), t('cancel')))) return;
        if (isDirty()) toast(t('unsavedDropped'), 4000);
        ra2.disabled = true; let n = 0;
        for (const q of list) {
          try { const r = await api('t_setReviewed', { draftId: draft.draftId, qid: q.id, reviewed: true }); q.reviewed = r.reviewed !== undefined ? r.reviewed : true; if (r.draft) draft = r.draft; n++; } catch (e) { toast(q.id + '：' + e.message, 5000); }
        }
        editing = false; work = clone(questions[idx]); toast(t('revAllDone', { n }), 5000); draw();
      };
      const cp = $('#cpy2'); if (cp) cp.onclick = () => copyText(cmd);
      $$('[data-copycmd]').forEach((b) => { b.onclick = () => copyText(b.dataset.copycmd); });
      const ra = $('#rvAsk'); if (ra) ra.onclick = async () => {
        ra.disabled = true;
        try { await api('t_requestReview', { draftId: draft.draftId, qid: questions[idx].id }); questions[idx]._m = Object.assign({}, metaOf(questions[idx]), { reviewWanted: true }); if (!dirty) work = clone(questions[idx]); else work._m = questions[idx]._m; toast(t('rvAsked', { cmd: '處理 ' + draft.draftId }), 4000); draw(); }
        catch (e) { toast(e.message, 4000); ra.disabled = false; }
      };
      const dd = $('#delDraft'); if (dd) dd.onclick = () => deleteDraft(draft.draftId, questions.filter((q) => !q.bankedAs).length, () => { dirty = false; location.hash = '#/drafts'; });
      const ba = $('#bankAdd'); if (ba) ba.onclick = async () => {
        if (isDirty()) toast(t('unsavedDropped'), 4000);
        ba.disabled = true;
        try {
          const r = await api('t_bankAdd', { draftId: draft.draftId });
          draft = r.draft; r.added.forEach((a) => { const q = questions.find((x) => x.id === a.sourceQid); if (q) q.bankedAs = a.qid; });
          dirty = false; work = clone(questions[idx]);
          toast(t('bankAdded', { ids: r.added.map((a) => a.qid).join('、') }), 4000); draw();
        } catch (e) { toast(e.message, 4000); ba.disabled = false; }
      };
      $$('#qlist [data-i]').forEach((el) => {
        el.addEventListener('click', () => select(+el.dataset.i));
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(+el.dataset.i); } });
      });
      if (!questions.length) return;
      if (editing) {   // 原地編輯（V2.3）
        const tp = topicsCache, src = questions[idx];
        const raw = clone(work); ['id', 'reviewed', 'criteriaVersion', 'warnings', 'bankedAs', '_m'].forEach((k) => delete raw[k]);
        ed = caseEditor($('#ce_host'), raw, { rules: (tp && tp.dms) || dmsNow(), point: true, onDirty: () => setDirty(true) });
        const cancel = () => { editing = false; work = clone(questions[idx]); dirty = false; draw(); };
        const doSave = async () => {
          const r = ed.get(); if (r.errors) return;
          work = Object.assign(r.question, { id: src.id, reviewed: src.reviewed, criteriaVersion: src.criteriaVersion, warnings: src.warnings, bankedAs: src.bankedAs, _m: src._m });
          dirty = true; editing = false; await save(src.reviewed);
          if (dirty) editing = true;   // 存檔失敗：留在編輯畫面
        };
        $('#ceCancel').onclick = cancel; $('#ceCancel2').onclick = cancel; $('#ceSave').onclick = doSave; $('#ceSave2').onclick = doSave;
        return;
      }
      $('#prev').onclick = () => select(idx - 1);
      $('#next').onclick = () => select(idx + 1);
      bindGroupKey($('#detail'), work, () => { draw(); setDirty(true); });
      $$('[data-ans]').forEach((b) => b.addEventListener('click', () => {
        if (work.answer === b.dataset.ans) return;
        work.answer = b.dataset.ans; setDirty(true);
        $$('[data-ans]').forEach((x) => {
          const on = x.dataset.ans === work.answer; x.classList.toggle('correct', on);
          $('.hint', x).textContent = on ? t('correct') : t('setAnswer');
        });
      }));
      $$('textarea[data-f]').forEach((ta) => ta.addEventListener('input', () => {
        const f = ta.dataset.f; work[f] = Object.assign({}, work[f], { [ta.dataset.l]: ta.value });
        if (!dirty) { setDirty(true); const rv = $('#unrev'); if (rv) { rv.outerHTML = `<button class="btn ok" id="rev">${esc(t('markReviewed'))}</button>`; $('#rev').onclick = () => save(true); } }
      }));
      $('#save').onclick = () => save(questions[idx].reviewed);
      const rv = $('#rev'); if (rv) rv.onclick = () => save(true);
      const un = $('#unrev'); if (un) un.onclick = () => save(false);
      $('#qedit').onclick = async () => {
        if (dirty) { await save(questions[idx].reviewed); if (dirty) return; }
        await getTopics().catch(() => null);
        editing = true; draw();
      };
      const ts = $('#trSend'); if (ts) ts.onclick = async () => {
        if (dirty) { await save(questions[idx].reviewed); if (dirty) return; }
        ts.disabled = true;
        try { await api('t_requestTranslate', { kind: 'draft', draftId: draft.draftId, qid: questions[idx].id }); questions[idx]._m = Object.assign({}, metaOf(questions[idx]), { translateWanted: true }); work = clone(questions[idx]); toast(t('trSent'), 4500); draw(); }
        catch (e) { toast(e.message, 5000); ts.disabled = false; }
      };
      const tc = $('#trCancel'); if (tc) tc.onclick = async () => {
        try { await api('t_cancelTranslate', { kind: 'draft', draftId: draft.draftId, qid: questions[idx].id }); questions[idx]._m = Object.assign({}, metaOf(questions[idx]), { translateWanted: false }); work = clone(questions[idx]); draw(); }
        catch (e) { toast(e.message, 4000); }
      };
      if ($('#del')) $('#del').onclick = async () => {
        const id = questions[idx].id;
        const v = await modal(`<h2>${esc(t('delConfirm', { id }))}</h2>
          <div class="row" style="justify-content:flex-end;flex-wrap:wrap"><button class="btn" data-close="">${esc(t('cancel'))}</button>
          <button class="btn" data-close="only">${esc(t('delOnly'))}</button><button class="btn brand" data-close="refill">${esc(t('delRefill'))}</button></div>`);
        if (!v) return;
        try {
          const r = await api('t_deleteQuestion', { draftId: draft.draftId, qid: id, refill: v === 'refill' });
          draft = r.draft; questions.splice(idx, 1); idx = Math.min(idx, questions.length - 1); dirty = false;
          work = questions.length ? clone(questions[Math.max(0, idx)]) : null; idx = Math.max(0, idx);
          if (r.command) { copyText(r.command); toast(t('delRefillDone', { cmd: r.command }), 6000); } else toast(t('delDone'));
          draw();
        } catch (e) { toast(e.message, 4000); }
      };
    }
    /** 即時監聽這份草稿：Agent 寫入新題目或狀態改變時自動重新載入（正在編輯時先不打擾） */
    let pending = false;
    async function refetch() {
      if (dirty || saving) { pending = true; return; }
      pending = false;
      try {
        const r = await api('t_getDraft', { draftId: draft.draftId });
        const curId = questions[idx] && questions[idx].id;
        draft = r.draft; questions = r.questions;
        idx = Math.max(0, questions.findIndex((q) => q.id === curId));
        work = questions.length ? clone(questions[idx]) : null; draw();
      } catch (_) { /* 下次再試 */ }
    }
    if (liveOff) { liveOff(); liveOff = null; }
    liveOff = DB().live.draft(draft.draftId, (d) => {
      if (!d) return;
      if (d.imported !== draft.imported || d.status !== draft.status || d.target !== draft.target || d.version !== draft.version) refetch();
    });
    work = questions.length ? clone(questions[idx]) : null;
    draw();
  }

  // ═════════════════════════ M4：發佈與作答 ═════════════════════════
  Object.assign(I18N.zh, {
    sessions: '測驗管理', newSession: '發佈新測驗', pickDraft: '考題（只列出可發佈的草稿）', noReady: '目前沒有「可發佈」的草稿，請先完成校對。',
    titleZh: '名稱（中文）', titleEn: '名稱（英文）', startAt: '開始', endAt: '結束', minutes: '作答時間', tz: '時間以你的電腦時區為準（台北 / 馬尼拉皆為 UTC+8）',
    assignees: '受測者 Email（每行一個，可從 Excel 貼上）', validN: '{a} 個有效帳號 · {b} 個格式錯誤', publish: '發佈測驗', published: '測驗 {id} 已發佈',
    linkHint: '把連結傳給受測者；他們用公司 Google 帳號登入後就能作答。', copyLink: '複製專員連結', goSession: '查看進度', publishDraft: '發佈測驗',
    colSession: '測驗', colWindow: '開放時間', colMinutes: '時限', colSubmitted: '交卷', noSessions: '還沒有發佈的測驗。',
    colKind: '類型', typeVariant: '變化題', typeCases: 'DMS 考題', newSession2: '新增測驗', newWhich: '要用哪種題目？', newVariantHint: '從可用題庫的變化題組卷', newCasesHint: '挑已上架的 DMS 考題案件',
    s_scheduled: '尚未開始', s_open: '進行中', s_closed: '已結束', s_released: '成績已公布',
    a_not_started: '未開始', a_in_progress: '作答中', a_submitted: '已交卷', a_expired: '逾時未交', autoSub: '自動交卷',
    submittedN: '{a} / {b} 已交卷', archive: '封存', unarchive: '取消封存', archivedChip: '已封存', archivedDone: '已封存', unarchived: '已取消封存',
    archiveConfirm: '封存 {id}？測驗會從「測驗管理」列表隱藏（可用「顯示已封存」找回）；成績、歷史成績、專員的「我的測驗」都不受影響。',
    archShow: '顯示已封存的測驗（{n}）', archHide: '隱藏已封存的測驗（{n}）', sessDel: '刪除測驗', sessDelConfirm: '刪除 {id}「{t}」？場次、作答、分數、公布的成績都會刪除，專員的歷史成績也會消失，無法復原；題庫的使用次數與得分率會扣回。只用來清除測試測驗；正式測驗請用「封存」。', sessDelDone: '{id} 已刪除', remaining: '剩餘', previewAgent: '以專員畫面預覽', endNow: '提前結束測驗',
    endConfirm: '確定要提前結束 {id}？作答中的人會在 2 分鐘內由瀏覽器自動交卷。', ended: '測驗已結束', roster: '受測名單',
    colEmail: 'Email', colStarted: '開始作答', colSubmittedAt: '交卷時間', minUnit: '{n} 分鐘', qUnit: '{n} 題 · 100 分',
    myQuizzes: '我的測驗', window: '測驗期間', timeLimit: '作答時間', questionsLabel: '考題', startsWhen: '按下「開始作答」後開始計時',
    rulesTitle: '開始前請注意',
    rule1: '每題會顯示買賣家、聊聊、DRC、買家的申請內容與商品資訊。',
    rule2: 'DRC 是各方與蝦皮之間的溝通，不是買賣雙方的對話。',
    rule3: '交卷前可以回到任何一題修改答案。',
    rule4: '請使用同一台電腦與一般（非無痕）視窗，作答中不要關閉頁面。',
    rule5: '時間到會自動交卷。',
    startQuiz: '開始作答', startConfirm: '{n} 分鐘的計時會立即開始，且無法暫停。', continueQuiz: '繼續作答', viewQuiz: '查看',
    notOpenYet: '測驗尚未開始，開放時間：{t}', closedMsg: '這份測驗已結束。', expiredMsg: '作答時間已過，系統沒有收到你的答案。請聯絡講師。',
    answeredN: '已作答 {a} / {b}', left: '剩餘 {t}', finish: '交卷', question: '第 {n} 題', typeAName: '選擇', typeBName: '選擇 + 原因', typeCName: '文字作答', typeGName: '題組',
    pts: '{n} 分', yourReason: '你的判斷原因', yourAnswer: '你的答案', reasonPh: '說明你的判斷依據…', answerPh: '輸入你的答案…',
    submitTitle: '確定要交卷嗎？', unansweredN: '還有 {n} 題未作答。', allAnswered: '所有題目都已作答。', submitNote: '交卷後就不能再修改。', submitNow: '確定交卷',
    submitting: '交卷中…', doneTitle: '已交卷', doneMsg: '你的答案已送出（{t}）。成績公布後，可以在這裡查看分數與錯題。', autoDone: '時間到，系統已自動交卷。',
    backHome: '回到我的測驗', timeWarn5: '剩下 5 分鐘', timeWarn1: '剩下 1 分鐘', endedEarly: '講師已結束測驗，系統正在自動交卷。',
    retrying: '交卷失敗，15 秒後自動重試：', sandbox: '預覽模式：這是專員看到的畫面，作答不會送出。', sandboxDone: '預覽結束（未送出）。', leaveWarn: '作答尚未交卷，確定要離開嗎？',
    noQuiz: '目前沒有指派給你的測驗', opensAt: '開放時間', saveLocal: '答案會暫存在這台電腦的瀏覽器',
  });
  Object.assign(I18N.en, {
    sessions: 'Quiz Management', newSession: 'Publish a quiz', pickDraft: 'Questions (ready drafts only)', noReady: 'No ready drafts yet. Finish reviewing a draft first.',
    titleZh: 'Title (Chinese)', titleEn: 'Title (English)', startAt: 'Start', endAt: 'End', minutes: 'Time limit (minutes)', tz: 'Times use your computer’s time zone (Taipei / Manila are both UTC+8)',
    assignees: 'Emails (one per line, paste from Excel)', validN: '{a} valid · {b} invalid', publish: 'Publish quiz', published: 'Quiz {id} published',
    linkHint: 'Send this link to the assignees. They sign in with their company Google account to answer.', copyLink: 'Copy agent link', goSession: 'View progress', publishDraft: 'Publish quiz',
    colSession: 'Quiz', colWindow: 'Open', colMinutes: 'Limit', colSubmitted: 'Submitted', noSessions: 'No quizzes published yet.',
    colKind: 'Type', typeVariant: 'Variant', typeCases: 'DMS questions', newSession2: 'New quiz', newWhich: 'Which questions?', newVariantHint: 'Build from variant questions in the bank', newCasesHint: 'Pick listed DMS question cases',
    s_scheduled: 'Scheduled', s_open: 'Open now', s_closed: 'Closed', s_released: 'Results released',
    a_not_started: 'Not started', a_in_progress: 'In progress', a_submitted: 'Submitted', a_expired: 'Not submitted', autoSub: 'Auto-submitted',
    submittedN: '{a} / {b} submitted', archive: 'Archive', unarchive: 'Unarchive', archivedChip: 'Archived', archivedDone: 'Archived', unarchived: 'Unarchived',
    archiveConfirm: 'Archive {id}? It is hidden from the Quizzes list (use "Show archived" to find it). Results, history and agents\' My quizzes are not affected.',
    archShow: 'Show archived quizzes ({n})', archHide: 'Hide archived quizzes ({n})', sessDel: 'Delete quiz', sessDelConfirm: 'Delete {id} "{t}"? The quiz, attempts, scores and released results are deleted, agents lose it from their history, and this cannot be undone; bank usage and score rates are reverted. For test quizzes only; archive real quizzes instead.', sessDelDone: '{id} deleted', remaining: 'Remaining', previewAgent: 'Preview as agent', endNow: 'End quiz now',
    endConfirm: 'End {id} now? Anyone still answering will be auto-submitted by their browser within 2 minutes.', ended: 'Quiz ended', roster: 'Assignees',
    colEmail: 'Email', colStarted: 'Started', colSubmittedAt: 'Submitted at', minUnit: '{n} min', qUnit: '{n} questions · 100 points',
    myQuizzes: 'My quizzes', window: 'Exam window', timeLimit: 'Time limit', questionsLabel: 'Questions', startsWhen: 'Starts when you press Start',
    rulesTitle: 'Before you start',
    rule1: 'Each question shows the buyer and seller, the chat, DRC, the buyer’s request and the item details.',
    rule2: 'DRC is each party’s channel with Shopee, not a conversation between buyer and seller.',
    rule3: 'You can go back to any question and change your answer before you finish.',
    rule4: 'Use the same computer and a normal (not incognito) window. Do not close the page while answering.',
    rule5: 'When time runs out, your answers are submitted automatically.',
    startQuiz: 'Start exam', startConfirm: 'The {n}-minute timer starts now and cannot be paused.', continueQuiz: 'Continue', viewQuiz: 'View',
    notOpenYet: 'This quiz opens at {t}.', closedMsg: 'This quiz has closed.', expiredMsg: 'Time is up and no answers were received. Please contact your trainer.',
    answeredN: 'Answered {a} / {b}', left: '{t} left', finish: 'Finish exam', question: 'Question {n}', typeAName: 'Choice', typeBName: 'Choice + reason', typeCName: 'Written', typeGName: 'Question set',
    pts: '{n} points', yourReason: 'Your reason', yourAnswer: 'Your answer', reasonPh: 'Explain how you decided…', answerPh: 'Type your answer…',
    submitTitle: 'Submit your exam?', unansweredN: '{n} question(s) not answered.', allAnswered: 'All questions answered.', submitNote: 'You cannot change your answers after submitting.', submitNow: 'Submit',
    submitting: 'Submitting…', doneTitle: 'Submitted', doneMsg: 'Your answers were received ({t}). When results are released, your score and the questions you missed will appear here.', autoDone: 'Time ran out, so your answers were submitted automatically.',
    backHome: 'Back to my quizzes', timeWarn5: '5 minutes left', timeWarn1: '1 minute left', endedEarly: 'Your trainer ended the quiz. Submitting your answers…',
    retrying: 'Submit failed. Retrying in 15 seconds: ', sandbox: 'Preview mode: this is what agents see. Nothing will be submitted.', sandboxDone: 'Preview finished (nothing submitted).', leaveWarn: 'Your exam has not been submitted. Leave anyway?',
    noQuiz: 'No quiz assigned to you yet', opensAt: 'Opens at', saveLocal: 'Answers are saved in this browser',
  });
  const fmtDT = dtFull;      // CSV 用完整年月日；畫面用 dt、dtH、rangeH（ui.js）
  const fmtDur = (ms) => {
    if (ms <= 0) return '0:00';
    const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    if (h >= 24) return lang === 'zh' ? `${Math.floor(h / 24)} 天 ${h % 24} 小時` : `${Math.floor(h / 24)}d ${h % 24}h`;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
  };
  const toLocalInput = (ms) => { const d = new Date(ms), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  const sessChip = (st) => `<span class="chip ${st === 'open' ? 'ok' : st === 'scheduled' ? 'info' : st === 'released' ? 'brand' : ''}">${esc(t('s_' + st))}</span>`;
  const attChip = (a) => `<span class="chip ${a.status === 'submitted' ? 'ok' : a.status === 'in_progress' ? 'info' : a.status === 'expired' ? 'warn' : ''}">${esc(t('a_' + a.status))}${a.autoSubmitted ? ' · ' + esc(t('autoSub')) : ''}</span>`;
  const quizLink = (id) => location.origin + location.pathname + '#/s/' + id;
  const parseEmails = (txt) => {
    const parts = String(txt || '').split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    const uniq = [...new Set(parts)];
    return { ok: uniq.filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)), bad: uniq.filter((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) };
  };

  // ───────── 講師：測驗場次 ─────────
  // 2026-11-23 Chris：變化題測驗和 DMS 考題測驗合在同一張表，講師不用先分是哪一種；「類型」欄標出來
  async function allSessions(showArch) {
    const X3 = window.RRQP_EXAM;
    const [v, x] = await Promise.all([api('t_listSessions', { includeArchived: showArch }), X3 ? api('x_list') : { sessions: [] }]);
    const rows = v.sessions.map((s) => ({ kind: 'q', s, id: s.sessionId, title: L(s.title), startAt: s.startAt, state: s.state, href: '#/session/' + s.sessionId, gradeHref: '#/grading/' + s.sessionId,
        exam: true, type: t('typeVariant'), type2: lang === 'zh' ? '考試' : 'Exam', sub: esc(t('qUnit', { n: s.questionCount })) }))
      .concat(x.sessions.map((s) => ({ kind: 'x', s, id: s.sessionId, title: s.title, startAt: s.startAt, state: s.state, href: '#/xsession/' + s.sessionId, gradeHref: '#/xsession/' + s.sessionId + '?view=grade',
        exam: s.mode !== 'practice', type: t('typeCases'), type2: X3.modeTxt(s), sub: esc(lang === 'zh' ? `${s.caseCount} 個案件・${s.questionCount} 題` : `${s.caseCount} cases · ${s.questionCount} questions`) })));
    rows.sort((a, b) => (b.startAt || 0) - (a.startAt || 0) || String(b.id).localeCompare(String(a.id)));
    return { rows, archivedCount: v.archivedCount || 0 };
  }
  const rowChips = (r, noState) => (noState ? '' : sessChip(r.state)) + (r.s.archived ? ` <span class="chip">${esc(t('archivedChip'))}</span>` : '') + (r.s.answersOpen ? ` <span class="chip">${lang === 'zh' ? '已公布解答' : 'Answers shown'}</span>` : '');
  // 狀態分頁（2026-12-24）：待批改＝考試已結束、還沒公布成績；已完成＝考試已公布、練習已結束。用列表本來就有的資料算，不另外讀
  const stOf = (r) => (r.state === 'scheduled' ? 'wait' : r.state === 'open' ? 'open' : r.exam && r.state === 'closed' ? 'todo' : 'done');
  const ST_TABS = [['', '全部', 'All'], ['wait', '尚未開始', 'Scheduled'], ['open', '進行中', 'Open now'], ['todo', '待批改', 'To grade'], ['done', '已完成', 'Done']];
  const zhEn = (zh, en) => (lang === 'zh' ? zh : en);
  const back = (href, txt) => `<a class="back" href="${href}">← ${esc(txt)}</a>`;
  async function viewSessions() {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    // 子頁：?p=rosters 常用名單、?p=cats 批次設定類別、?p=new 新增測驗（舊連結 ?new=1、?copy=X001 也通）
    const p = params.get('copy') || params.get('new') ? 'new' : params.get('p') || '', X3 = window.RRQP_EXAM;
    if (p === 'rosters' && X3) { shell('sessions', '<div id="roBox" class="stack"></div>'); UI.title('常用名單'); return X3.rosters($('#roBox'), caseCtx()); }
    if (p === 'cats' && X3) return viewBatchCat();
    if (p === 'new') return viewNewSession(params);
    shell('sessions', `<div class="row"><h1>${esc(t('sessions'))}</h1><span class="spacer"></span>
        ${refreshBtn('refresh')}${X3 ? `<a class="btn" href="#/sessions?p=rosters">${zhEn('常用名單', 'Rosters')}</a><a class="btn" href="#/sessions?p=cats">${zhEn('批次設定類別', 'Set categories')}</a>` : ''}<a class="btn brand" href="#/sessions?p=new">${esc(t('newSession2'))}</a></div>
      <div class="tabs" id="stTabs"></div><div class="fbar" id="fb"></div>
      <div class="card scroll-x" id="listBox"><div class="empty-state"><span class="spin"></span> ${esc(t('loading'))}</div></div><div class="row" id="arch"></div>
      <div class="small soft">${esc(t('sessListNote'))}</div>`);
    // 記住篩選（2026-12-24）：類別、組別隔天也記得；狀態分頁、來源、搜尋關掉分頁就清掉。從舊的閱卷發佈連結進來＝待批改
    const f = { st: params.get('st') || keep.get('s:st'), cat: params.get('cat') || keep.get('s:cat', 1), grp: keep.get('s:grp', 1), src: keep.get('s:src'), q: keep.get('s:q') };
    const save = () => { keep.set('s:st', f.st); keep.set('s:cat', f.cat, 1); keep.set('s:grp', f.grp, 1); keep.set('s:src', f.src); keep.set('s:q', f.q); };
    if (params.get('st')) { save(); history.replaceState(null, '', '#/sessions'); lastHash = location.hash; }
    let showArch = params.get('archived') === '1', cats = [], groups = [], rows = [];
    const catName = (id) => (cats.find((c) => c.id === id) || {}).name || id;
    const inF = (r, skip) => (skip || !f.st || stOf(r) === f.st) && (!f.src || r.kind === f.src)
      && (!f.cat || (r.kind === 'x' && (f.cat === 'none' ? !r.s.cat : r.s.cat === f.cat))) && (!f.grp || (r.kind === 'x' && (r.s.groups || []).includes(f.grp)))
      && (!f.q || `${r.id} ${r.title}`.toLowerCase().includes(f.q.toLowerCase()));
    function drawTabs() {
      $('#stTabs').innerHTML = ST_TABS.map(([k, zh, en]) => `<button class="tab ${f.st === k ? 'on' : ''}" type="button" data-st="${k}">${zhEn(zh, en)} ${rows.filter((r) => inF(r, true) && (!k || stOf(r) === k)).length}</button>`).join('');
      $$('[data-st]').forEach((b) => b.addEventListener('click', () => { f.st = b.dataset.st; save(); draw(); }));
      const c = $('#fClr'); if (c) c.hidden = !(f.cat || f.grp || f.src || f.q);
    }
    function drawFilter() {
      const opt = (v, n, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(n)}</option>`, xs = rows.filter((r) => r.kind === 'x'), none = xs.filter((r) => !r.s.cat).length;
      if (f.cat && f.cat !== 'none' && !cats.some((c) => c.id === f.cat)) f.cat = '';      // 記住的類別已經不在：回到全部
      if (f.grp && !groups.some((g) => g.id === f.grp)) f.grp = '';
      $('#fb').innerHTML = `${X3 ? `<select id="fCat" aria-label="${zhEn('類別', 'Category')}">${opt('', zhEn('全部類別', 'All categories'), f.cat)}${cats.filter((c) => c.active || xs.some((r) => r.s.cat === c.id)).map((c) => opt(c.id, c.name, f.cat)).join('')}${none || f.cat === 'none' ? opt('none', zhEn(`未分類（${none}）`, `Uncategorized (${none})`), f.cat) : ''}</select>
        <select id="fGrp" aria-label="${zhEn('組別', 'Group')}">${opt('', zhEn('全部組別', 'All groups'), f.grp)}${groups.filter((g) => g.active || xs.some((r) => (r.s.groups || []).includes(g.id))).map((g) => opt(g.id, g.name, f.grp)).join('')}</select>
        <select id="fSrc" aria-label="${zhEn('題目來源', 'Source')}">${opt('', zhEn('全部來源', 'All sources'), f.src)}${opt('x', t('typeCases'), f.src)}${opt('q', t('typeVariant'), f.src)}</select>` : ''}
        <input type="search" id="fQ" placeholder="${zhEn('搜尋編號或名稱', 'Search ID or title')}" value="${esc(f.q)}"><button class="clr" id="fClr" type="button">${zhEn('清除篩選', 'Clear filters')}</button>`;
      [['#fCat', 'cat'], ['#fGrp', 'grp'], ['#fSrc', 'src']].forEach(([id, k]) => { const el = $(id); if (el) el.onchange = () => { f[k] = el.value; save(); draw(); }; });
      $('#fQ').oninput = (e) => { f.q = e.target.value.trim(); save(); draw(); };
      $('#fClr').onclick = () => { Object.assign(f, { cat: '', grp: '', src: '', q: '' }); save(); drawFilter(); draw(); };
    }
    function draw() {
      drawTabs();
      const box = $('#listBox'), list = rows.filter((r) => inF(r)), last = keep.get('s:last');
      if (!list.length) { box.innerHTML = `<div class="empty-state">${esc(rows.length ? zhEn('沒有符合的測驗', 'No matching quizzes') : t('noSessions'))}</div>`; return; }
      box.innerHTML = `<table class="list"><thead><tr><th>${esc(t('colSession'))}</th><th>${esc(t('colKind'))}</th><th>${esc(t('colWindow'))}</th><th class="hide-sm">${esc(t('colMinutes'))}</th><th>${esc(t('colSubmitted'))}</th><th>${esc(t('colStatus'))}</th></tr></thead><tbody>${
        list.map((r) => {
          const s = r.s, pct = s.assigned ? Math.round((s.submitted / s.assigned) * 100) : 0, st = stOf(r);
          const ct = r.kind !== 'x' ? '' : s.cat ? esc(catName(s.cat)) + '・' : `<span class="chip warn">${zhEn('未分類', 'Uncategorized')}</span>・`;
          const chip = st === 'todo' ? `<span class="chip warn">${zhEn('待批改', 'To grade')}</span>` + rowChips(r, true) : rowChips(r);
          return `<tr class="click ${r.id === last ? 'seen' : ''}" data-id="${esc(r.id)}" data-href="${esc(st === 'todo' ? r.gradeHref : r.href)}"><td><b>${esc(r.id)}</b> ${esc(r.title)}<div class="small soft">${ct}${r.sub}</div></td><td>${esc(r.type)}<div class="small soft">${esc(r.type2)}</div></td>
            <td>${rangeH(s.startAt, s.endAt)}</td><td class="hide-sm nowrap">${esc(t('minUnit', { n: s.minutes }))}</td>
            <td><div class="bar ok"><i style="width:${pct}%"></i></div><div class="small soft">${s.submitted} / ${s.assigned}</div></td><td>${chip}</td></tr>`;
        }).join('')}</tbody></table>`;
      $$('[data-href]', box).forEach((r) => r.addEventListener('click', () => { keep.set('s:last', r.dataset.id); location.hash = r.dataset.href; }));
    }
    async function loadList() {
      try {
        const [r, meta] = await Promise.all([allSessions(showArch), X3 ? api('x_meta') : { cats: [], groups: [] }]);
        rows = r.rows; cats = meta.cats; groups = meta.groups || [];
        if (!$('#listBox')) return;
        drawFilter(); draw();
        $('#arch').innerHTML = r.archivedCount ? `<span class="spacer"></span><button class="btn sm" type="button">${esc(t(showArch ? 'archHide' : 'archShow', { n: r.archivedCount }))}</button>` : '';
        const b = $('#arch .btn'); if (b) b.onclick = () => { showArch = !showArch; loadList(); };
      } catch (e) { loadError(e, $('#listBox'), loadList); }
    }
    $('#refresh').onclick = () => loadList();
    loadList();
  }

  // 新增測驗（2026-12-24 改成獨立一頁）：先選題目來源，再顯示對應的表單
  function viewNewSession(params) {
    const cp = String(params.get('copy') || '').toUpperCase(), X3 = window.RRQP_EXAM;      // 複製測驗（2026-11-27）
    let kind = cp ? (cp[0] === 'X' && X3 ? 'x' : 'q') : params.get('new') ? (params.get('tab') === 'cases' ? 'x' : 'q') : X3 ? 'x' : 'q';
    shell('sessions', `<div class="hd">${back('#/sessions', t('sessions'))}<h1>${cp ? zhEn('複製測驗', 'Copy quiz') : esc(t('newSession2'))}</h1></div>
      <div id="createForm" class="stack"></div>`);
    UI.title(t('newSession2'));
    const open = () => {
      const f = $('#createForm'); f.innerHTML = '';
      const srcRow = X3 && !cp ? `<span class="k">${zhEn('題目來源', 'Source')}</span><div class="opts"><label><input type="radio" name="nk" value="x" ${kind === 'x' ? 'checked' : ''}> ${esc(t('typeCases'))}</label><label><input type="radio" name="nk" value="q" ${kind === 'q' ? 'checked' : ''}> ${esc(t('typeVariant'))}</label></div>` : '';
      if (kind === 'x') return X3.newForm(f, caseCtx(), cp || undefined, srcRow);
      return composeForm(f, (r) => { toast(r.ntErr ? `${t('published', { id: r.sessionId })}${lang === 'zh' ? `。通知沒有排入（${r.ntErr}），請到這場的「通知」重新新增` : `. Notifications not queued: ${r.ntErr}`}` : t('published', { id: r.sessionId }), r.ntErr ? 9000 : undefined); location.hash = '#/session/' + r.sessionId; }, cp || undefined, srcRow);
    };
    $('#createForm').addEventListener('change', (e) => { if (e.target.name === 'nk') { kind = e.target.value; open(); } });
    open();
  }

  // 依名稱批次設定類別（2026-12-14）：補舊測驗用；預設只改未分類的
  async function viewBatchCat() {
    shell('sessions', `<div class="hd">${back('#/sessions', t('sessions'))}<h1>批次設定類別</h1><div class="small soft">只有 DMS 考題測驗有類別。名稱包含關鍵字的測驗，一次設成同一個類別。</div></div><div id="cb"><div class="empty-state"><span class="spin"></span></div></div>`);
    UI.title('批次設定類別');
    let rows, cats;
    try { const [r, meta] = await Promise.all([api('x_list'), api('x_meta')]); rows = r.sessions; cats = meta.cats; } catch (e) { loadError(e, $('#cb'), viewBatchCat); return; }
    const catName = (id) => (cats.find((c) => c.id === id) || {}).name || id;
    $('#cb').innerHTML = `<div class="card pad stack"><div class="fbar">名稱包含 <input type="text" id="cbKw" placeholder="例如：晨練">
        設成 <select id="cbCat"><option value="">選擇類別</option>${cats.filter((c) => c.active).map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>
        <label><input type="checkbox" id="cbOnly" checked> 只改未分類的</label></div><div id="cbList"></div>
      <div class="row"><span class="spacer"></span><a class="btn" href="#/sessions">取消</a><button class="btn brand" id="cbGo" type="button">套用</button></div></div>`;
    const pick = () => {
      const kw = $('#cbKw').value.trim().toLowerCase(), only = $('#cbOnly').checked;
      return kw ? rows.filter((s) => String(s.title).toLowerCase().includes(kw) && (!only || !s.cat)) : [];
    };
    const show = () => { const l = pick(); $('#cbList').innerHTML = l.length ? `<b>符合 ${l.length} 場</b>${l.map((s) => `<div>${esc(s.sessionId)} ${esc(s.title)}${s.cat ? `<span class="small soft">　目前：${esc(catName(s.cat))}</span>` : ''}</div>`).join('')}` : `<span class="soft">${$('#cbKw').value.trim() ? '沒有符合的測驗' : '輸入關鍵字後，這裡會列出符合的測驗'}</span>`; };
    $('#cbKw').oninput = show; $('#cbOnly').onchange = show; show(); $('#cbKw').focus();
    $('#cbGo').onclick = async () => {
      const l = pick(), cat = $('#cbCat').value;
      if (!cat) return toast('請選擇類別');
      if (!l.length) return toast('沒有符合的測驗');
      if (!(await confirmBox(`把 ${l.length} 場測驗設成「${catName(cat)}」？`, '套用'))) return;
      $('#cbGo').disabled = true;
      try { const r = await api('x_setMeta', { sessionIds: l.map((x) => x.sessionId), cat }); toast(`已設定 ${r.updated} 場`); location.hash = '#/sessions'; }
      catch (e) { toast(e.message, 6000); $('#cbGo').disabled = false; }
    };
  }

  // ── 變化題單場的標題列＋分頁（2026-12-24）：和 DMS 考題（exam.js sessHead）同一套位置；四頁共用 ──
  // o：{ view, again, prim 右邊的主要動作, menu 更多裡多的項目, mid }
  function varHead(s, o) {
    const sid = encodeURIComponent(s.sessionId), z = lang === 'zh';
    const T = [['content', t('tabContent'), `#/session/${sid}?view=content`], ['progress', t('tabProgress'), `#/session/${sid}?view=progress`], ['grade', t('tabGrade'), `#/grading/${sid}`], ['results', t('tabResults'), `#/results/${sid}`], ...(me.isTeacher && window.RRQP_NT.on('q') ? [['notify', z ? '通知' : 'Notifications', `#/session/${sid}?view=notify`]] : [])];
    UI.title(`${s.sessionId} ${T.find((y) => y[0] === o.view)[1]}`);
    const live = s.state === 'open' || s.state === 'scheduled';
    const menu = me.isTL ? '' : `<a class="btn" href="#/preview/${sid}">${esc(t('previewAgent'))}</a><a class="btn" href="#/sessions?copy=${sid}">${z ? '複製成新測驗' : 'Copy as new quiz'}</a>
      ${live ? `<button class="btn" type="button" id="endNow">${z ? '提前結束' : 'End now'}</button>` : ''}
      ${s.state === 'released' ? `<button class="btn" type="button" id="arch">${esc(t(s.archived ? 'unarchive' : 'archive'))}</button><button class="btn" type="button" id="unrel">${z ? '收回成績' : 'Withdraw results'}</button>` : ''}
      ${me.can.session ? `<button class="btn danger" type="button" id="sessDel">${esc(t('sessDel'))}</button>` : ''}`;
    const meta = [t('typeVariant'), ...(o.view === 'grade' || o.view === 'results' ? [rangeH(s.startAt, s.endAt), esc(t('minUnit', { n: s.minutes }))] : []), ...(s.parentSession ? [esc(t('makeupOf', { id: s.parentSession }))] : [])].join('・');
    return UI.head({ back: me.isTL ? ['#/results', t('results')] : ['#/sessions', t('sessions')], title: `${esc(s.sessionId)} ${esc(L(s.title))}`,
      chips: sessChip(s.state) + (s.archived ? `<span class="chip">${esc(t('archivedChip'))}</span>` : ''),
      acts: `${refreshBtn('reload')}${me.isTL ? '' : `<button class="btn" type="button" id="cpl">${esc(t('copyLink'))}</button>${s.state === 'released' ? '' : `<button class="btn" type="button" id="extend">${z ? '測驗設定' : 'Quiz settings'}</button>`}${UI.more(menu)}`}${o.prim || ''}`, meta })
      + (o.mid || '') + `<div class="tabs">${(me.isTL ? T.slice(3, 4) : T).map(([k, n, h]) => `<a class="tab ${k === o.view ? 'on' : ''}" href="${h}">${esc(n)}</a>`).join('')}</div>`;
  }
  function bindVarHead(s, o) {
    const act = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
    act('#reload', o.again); act('#cpl', () => copyText(quizLink(s.sessionId))); act('#extend', () => extendModal(s, o.again));
    act('#arch', async () => {
      if (!s.archived && !(await confirmBox(t('archiveConfirm', { id: s.sessionId }), t('archive')))) return;
      try { await api('t_setArchived', { sessionId: s.sessionId, archived: !s.archived }); toast(t(s.archived ? 'unarchived' : 'archivedDone')); o.again(); } catch (e) { toast(e.message, 4000); }
    });
    act('#unrel', async () => {
      if (!(await confirmBox(t('unreleaseConfirm'), t('unrelease'), t('cancel'), true))) return;
      try { await api('t_release', { sessionId: s.sessionId, release: false }); o.again(); } catch (e) { toast(e.message, 5000); }
    });
    act('#sessDel', async () => {
      if (!(await confirmBox(t('sessDelConfirm', { id: s.sessionId, t: L(s.title) }), t('sessDel'), t('cancel'), true))) return;
      try { await api('tw_deleteSession', { sessionId: s.sessionId }); toast(t('sessDelDone', { id: s.sessionId })); location.hash = '#/sessions'; } catch (e) { toast(e.message, 5000); }
    });
    act('#endNow', async () => {
      if (!(await confirmBox(t('endConfirm', { id: s.sessionId }), t('endNow'), t('cancel'), true))) return;
      try { await api('t_endSession', { sessionId: s.sessionId }); toast(t('ended')); o.again(); } catch (e) { toast(e.message, 4000); }
    });
  }
  async function viewSession(id) {
    const main = shell('sessions', `<div class="empty-state"><span class="spin"></span> ${esc(t('loading'))}</div>`);
    const want = new URLSearchParams(location.hash.split('?')[1] || '').get('view') || '';
    async function load() {
      let d;
      try { [d] = await Promise.all([api('t_getSession', { sessionId: id }), window.RRQP_NT.ready().catch(() => null)]); } catch (e) { showError(e); return; }
      const s = d.session, offset = d.serverNow - Date.now();
      // 沒指定分頁：尚未開始→考題內容、進行中→作答進度、已結束／已公布→閱卷批改（另一頁 #/grading/）
      const view = ['content', 'progress'].concat(window.RRQP_NT.on('q') ? 'notify' : []).includes(want) ? want : s.state === 'scheduled' ? 'content' : s.state === 'open' ? 'progress' : '';
      if (!view) { location.replace('#/grading/' + encodeURIComponent(s.sessionId)); return 'away'; }
      const sub = d.roster.filter((r) => r.status === 'submitted').length, inp = d.roster.filter((r) => r.status === 'in_progress').length, nst = d.roster.filter((r) => r.status === 'not_started').length;
      const o = { view, again: load, mid: UI.strip([[esc(t('colWindow')), rangeH(s.startAt, s.endAt) + (s.state === 'open' ? ` <span class="small soft">（${esc(t('remaining'))} ${esc(fmtDur(s.endAt - (Date.now() + offset)))}）</span>` : '')], [esc(t('timeLimit')), esc(t('minUnit', { n: s.minutes }))],
        [esc(t('questionsLabel')), esc(t('qUnit', { n: s.questionCount }))], [esc(t('colSubmitted')), `${sub} / ${d.roster.length}`]]) };
      main.innerHTML = `${varHead(s, o)}
        ${view === 'notify' ? '<div id="vnBox"></div>' : view === 'content' ? `<div id="vcBox">${vContent(d)}</div>` : `<div>${esc(t('a_submitted'))} ${sub}・${esc(t('a_in_progress'))} ${inp}・${esc(t('a_not_started'))} ${nst}</div>
        <div class="card scroll-x"><table class="list"><thead><tr><th>${esc(t('colAgent'))}</th><th>${esc(t('colStatus'))}</th><th>${esc(t('colStarted'))}</th><th>${esc(t('colSubmittedAt'))}</th><th></th></tr></thead><tbody>${
          d.roster.map((r) => `<tr><td title="${esc(r.email)}">${esc(r.email.split('@')[0])} ${retakeChip(r.retakes)}</td><td>${attChip(r.status === 'not_started' && s.state === 'closed' ? { status: 'expired' } : r)}</td><td>${dtH(r.startedAt)}</td><td>${dtH(r.submittedAt)}</td>
            <td class="acts-c">${me.can && me.can.retake && r.status !== 'not_started' && s.state !== 'released' ? `<button class="btn sm" data-ret="${esc(r.email)}">${esc(t('returnBtn'))}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`}`;
      if (view === 'content') vContentBind(d);
      bindVarHead(s, o);
      // 通知分頁自己讀寫資料，不要每 30 秒重畫，不然改到一半會不見
      if (view === 'notify') { try { const p = await window.RRQP_NT.session($('#vnBox'), s.sessionId, { toast }); leaveGuard = () => !(p && p.dirty()) || { title: lang === 'zh' ? '有一則通知還沒儲存' : 'A notification is not saved' }; } catch (e) { showError(e, $('#vnBox')); } return 'away'; }
      $$('[data-ret]').forEach((b) => b.addEventListener('click', () => returnModal(s, b.dataset.ret, load)));
    }
    if ((await load()) === 'away') return;
    pollTimer = setInterval(() => { if (!document.hidden && !document.querySelector('.modal-bg, .mmenu[open]') && !(document.activeElement && document.activeElement.id === 'vcAns')) load(); }, 30000);
  }

  // 考題內容：一題一列（題號、題型、題目、判斷重點、配分、答對率）；正解預設不顯示。答對率用成績頁同一份資料（t_results），測驗結束後才讀、只讀一次
  const V_SHOW = {}, V_RATE = {};
  function vContent(d) {
    const s = d.session, show = !!V_SHOW[s.sessionId], rate = V_RATE[s.sessionId];
    const rateOf = (q) => {
      if (s.state === 'scheduled' || s.state === 'open') return '<span class="soft">—</span>';
      if (!rate || rate === 'wait') return '<span class="soft">…</span>';
      // 文字作答（B、C）還沒公布成績前可能還沒批完，沒批的算 0 分會誤導，先不顯示
      if (!s.released && (q.type === 'B' || q.type === 'C')) return `<span class="soft">${esc(t('gradingNow'))}</span>`;
      const x = (rate.questions || []).find((y) => y.qid === q.qid);
      return !x || x.rate === null || x.rate === undefined ? '<span class="soft">—</span>' : `<span style="${x.rate < 0.5 ? 'color:var(--link);font-weight:700' : ''}">${Math.round(x.rate * 100)}%</span>`;
    };
    const ansOf = (q) => {
      if (q.type === 'G') return `${esc(t('correctAns'))}：${esc(grpSummary(q))}`;
      const o = (q.options || []).find((x) => x.id === q.answer);
      const a = o ? `${esc(t('correctAns'))}：${esc(String(o.id).toUpperCase())}. ${esc(L(o.text))}` : '';
      const m = L(q.modelAnswer) ? `<div class="xc-std">${esc(t('modelAnswer2'))}：${esc(L(q.modelAnswer))}</div>` : '';
      return a + m || '-';
    };
    const pts = (q) => r2(((q.points || {}).choice || 0) + ((q.points || {}).text || 0));
    return `<div class="row" style="margin-bottom:8px"><span class="small muted">${esc(t('qUnit', { n: d.questions.length }))}</span><span class="spacer"></span>
        <label class="small" style="display:inline-flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="vcAns" ${show ? 'checked' : ''}> ${esc(t('showAns'))}</label></div>
      <div class="card scroll-x"><table class="list xc-t"><thead><tr><th style="width:36px">#</th><th style="width:90px">${esc(t('colQid'))}</th><th style="width:120px">${esc(t('colType'))}</th><th>${esc(t('colQuestion'))}</th>
        <th style="width:60px;text-align:right">${esc(t('colPts'))}</th><th style="width:80px;text-align:right">${esc(t('colCorrect'))}</th></tr></thead><tbody>${
        d.questions.map((q) => `<tr><td class="soft">${q.seq}</td><td><a href="#/bank/${esc(q.qid)}" target="_blank" rel="noopener"><b class="mono">${esc(q.qid)}</b></a></td>
          <td><span class="chip">${esc(t('type' + q.type + 'Name'))}</span></td>
          <td class="xc-q">${esc(L(q.prompt))}${L(q.point) ? `<div class="small soft">${esc(t('colPoint'))}：${esc(L(q.point))}</div>` : ''}${show ? `<div class="small xc-ans">${ansOf(q)}</div>` : ''}</td>
          <td style="text-align:right">${pts(q)}</td><td style="text-align:right">${rateOf(q)}</td></tr>`).join('')}</tbody></table></div>
      <div class="small soft" style="margin-top:8px">${esc(t('contentNote'))}</div>`;
  }
  function vContentBind(d) {
    const s = d.session, cb = $('#vcAns'), redraw = () => { const b = $('#vcBox'); if (b) { b.innerHTML = vContent(d); vContentBind(d); } };
    if (cb) cb.onchange = () => { V_SHOW[s.sessionId] = cb.checked; redraw(); };
    if ((s.state === 'closed' || s.state === 'released') && !V_RATE[s.sessionId]) {
      V_RATE[s.sessionId] = 'wait';
      api('t_results', { sessionId: s.sessionId }).then((r) => { V_RATE[s.sessionId] = r; redraw(); }).catch(() => { V_RATE[s.sessionId] = { questions: [] }; redraw(); });
    }
  }
  Object.assign(I18N.zh, { tabContent: '考題內容', tabProgress: '作答進度', tabGrade: '閱卷批改', tabResults: '成績與分析', showAns: '顯示正解', colCorrect: '答對率', colPts: '配分', colQuestion: '題目',
    byQuestion: '依題目', byAgent: '依專員', gradingNow: '批改中', contentNote: '點題號在新分頁打開題庫的題目。答對率在測驗結束後顯示（文字作答在公布成績後），低於 50% 標橘色。' });
  Object.assign(I18N.en, { tabContent: 'Questions', tabProgress: 'Progress', tabGrade: 'Grading', tabResults: 'Results & analysis', showAns: 'Show answers', colCorrect: 'Correct rate', colPts: 'Points', colQuestion: 'Question',
    byQuestion: 'By question', byAgent: 'By agent', gradingNow: 'Grading', contentNote: 'Click an ID to open the bank question in a new tab. The correct rate shows after the quiz ends (written answers after results are released); below 50% is highlighted.' });

  // ───────── 專員：我的測驗 ─────────
  // 2026-12-24 改版：現在要做／即將開始／過去的測驗，和講師的測驗管理同一套狀態；變化題、DMS 考題合在一起
  //   要複習＝成績已公布、沒拿滿分；缺考原因不給專員看，只寫「未交卷」。讀不到資料時一定要寫「載入失敗」，不能顯示沒有測驗
  async function viewMyQuizzes() {
    const z = lang === 'zh', X3 = window.RRQP_EXAM;
    shell('mine', `<div class="row"><h1>${esc(t('myQuizzes'))}</h1><span class="spacer"></span>${refreshBtn()}</div><div id="qz" class="stack"><div class="empty-state"><span class="spin"></span> ${esc(t('loading'))}</div></div>`);
    const [qr, xr] = await Promise.all([api('s_list'), X3 ? api('x_mine') : { sessions: [] }].map((p) => Promise.resolve(p).then((v) => ({ v }), (e) => ({ e }))));
    const box = $('#qz'); if (!box) return;
    const redo = () => { const b = $('#lfMine', box); if (b) b.onclick = () => viewMyQuizzes(); };
    if (qr.e && xr.e) {
      box.innerHTML = UI.loadFail(z ? '測驗載入失敗' : 'Quizzes could not be loaded', z ? '可能是網路不穩，不代表今天沒有測驗。請重新載入；如果還是不行，請告訴講師。' : 'This is likely a network problem. It does not mean you have no quiz today. Reload the page, and tell your trainer if it still fails.', 'lfMine');
      return redo();
    }
    const part = qr.e || xr.e ? UI.loadFail(z ? `${qr.e ? '變化題' : 'DMS 考題'}載入失敗` : `${qr.e ? 'Variant quizzes' : 'DMS quizzes'} could not be loaded`, z ? '下面的清單可能少了今天的測驗。請重新載入；如果還是不行，請告訴講師。' : "The list below may be missing today's quiz. Reload the page, and tell your trainer if it still fails.", 'lfMine') : '';
    const rows = (qr.v ? qr.v.sessions : []).map((s) => ({ id: s.sessionId, href: '#/s/' + s.sessionId, title: L(s.title), s, a: s.attempt, kind: t('typeVariant'), exam: true, now: qr.v.serverNow,
        score: s.attempt.score, total: s.attempt.total || 100, wrong: s.attempt.wrong, sub: z ? `${s.questionCount} 題・${s.minutes} 分鐘` : `${s.questionCount} questions · ${s.minutes} min` }))
      .concat((xr.v ? xr.v.sessions : []).map((s) => ({ id: s.sessionId, href: '#/x/' + s.sessionId, title: s.title, s, a: s.attempt, kind: `${z ? 'DMS 考題' : 'DMS quiz'}${z ? '・' : ' · '}${X3.modeTxt(s)}`, exam: s.mode !== 'practice', now: xr.v.serverNow,
        score: s.score, total: s.total, wrong: s.wrong, sub: z ? `${s.caseCount} 個案件・${s.questionCount} 題・${s.minutes} 分鐘` : `${s.caseCount} cases · ${s.questionCount} questions · ${s.minutes} min` })));
    rows.forEach((r) => {
      const st = r.s.state, at = r.a.status, shown = r.exam ? r.s.released || st === 'released' : r.s.review === 'instant' || r.s.answersOpen;
      r.grp = at === 'in_progress' || (at === 'not_started' && st === 'open') ? 'now' : at === 'not_started' && st === 'scheduled' ? 'next' : 'past';
      r.st = at !== 'submitted' ? 'miss' : shown ? 'out' : 'wait';
      r.redo = r.exam && r.st === 'out' && r.score !== null && r.score !== undefined && r.score < r.total - 1e-9;
    });
    const nowL = rows.filter((r) => r.grp === 'now').sort((p, q) => p.s.endAt - q.s.endAt), next = rows.filter((r) => r.grp === 'next').sort((p, q) => p.s.startAt - q.s.startAt), past = rows.filter((r) => r.grp === 'past').sort((p, q) => q.s.startAt - p.s.startAt);
    if (!rows.length) { box.innerHTML = part || `<div class="card empty-state"><h2>${z ? '還沒有指派給你的測驗' : 'No quiz assigned to you yet'}</h2><p>${esc(t('agentHomeSub'))}</p></div>`; return redo(); }
    const leftTxt = (r) => { const ms = r.a.deadline - (r.now || Date.now()), v = `${Math.max(0, Math.floor(ms / 60000))}:${String(Math.max(0, Math.floor(ms / 1000)) % 60).padStart(2, '0')}`; return z ? `${v} 後自動交卷` : `Auto-submits in ${v}`; };
    const hm = (ms) => UI.dt(ms).split(' ').pop(), today = (ms) => new Date(ms).toDateString() === new Date().toDateString();
    const chipOf = (r) => (r.st === 'miss' ? `<span class="chip err">${z ? '未交卷' : 'Not submitted'}</span>` : r.st === 'out' ? `<span class="chip brand">${r.exam ? (z ? '成績已公布' : 'Results released') : z ? '已公布解答' : 'Answers shown'}</span>` : `<span class="chip">${r.exam ? (z ? '等待成績' : 'Awaiting results') : z ? '等待公布解答' : 'Waiting for answers'}</span>`);
    const TB = [['', z ? '全部' : 'All', () => true], ['redo', z ? '要複習' : 'To review', (r) => r.redo], ['wait', z ? '等待成績' : 'Awaiting results', (r) => r.st === 'wait'], ['out', z ? '成績已公布' : 'Results released', (r) => r.st === 'out' && r.exam], ['miss', z ? '未交卷' : 'Not submitted', (r) => r.st === 'miss']];
    let tab = keep.get('m:tab'); if (!TB.some((y) => y[0] === tab)) tab = '';
    const pastHtml = () => {
      const list = past.filter(TB.find((y) => y[0] === tab)[2]), rd = tab === 'redo', th = (n, c) => `<th${c ? ` class="${c}"` : ''}>${n}</th>`;
      return `<div class="tabs">${TB.map(([k, n, f]) => `<button class="tab ${k === tab ? 'on' : ''}" type="button" data-mt="${k}">${n} ${past.filter(f).length}</button>`).join('')}</div>
        ${!list.length ? `<div class="card empty-state">${rd ? (z ? '目前沒有要複習的測驗' : 'Nothing to review right now') : z ? '沒有測驗' : 'No quizzes'}</div>` : `<div class="card scroll-x"><table class="list"><thead><tr>${th(z ? '日期' : 'Date')}${th(z ? '測驗' : 'Quiz')}${th(z ? '類型' : 'Type', 'hide-sm')}${th(z ? '分數' : 'Score')}${th(rd ? (z ? '錯在哪' : 'Missed questions') : z ? '狀態' : 'Status')}<th></th></tr></thead><tbody>
          ${list.map((r) => `<tr><td class="nowrap" title="${dtFull(r.s.startAt)}">${UI.dd(r.s.startAt)}</td><td>${esc(r.title)}<div class="small soft">${esc(r.sub)}</div></td><td class="hide-sm">${esc(r.kind)}</td>
            <td class="nowrap">${r.score === null || r.score === undefined ? '—' : `<b>${r2(r.score)}</b> / ${r2(r.total)}`}</td><td>${rd ? (r.wrong && r.wrong.length ? esc(r.wrong.join(z ? '、' : ', ')) : '—') : chipOf(r)}</td>
            <td class="acts-c">${r.st === 'miss' ? '' : `<a class="btn sm" href="${esc(r.href)}${rd ? '?review=1' : ''}">${rd ? (z ? '複習錯題' : 'Review') : z ? '查看作答' : 'View answers'}</a>`}</td></tr>`).join('')}</tbody></table></div>`}
        <div class="small soft">${rd ? (z ? '成績已公布、沒拿滿分的測驗會列在這裡，部分給分也算。按「複習錯題」會直接停在第一題沒拿滿分的題目。' : 'Quizzes with released results where you lost points. Review opens your answers at the first question you missed.')
          : past.some((r) => !r.exam) ? (z ? '練習・隨時檢討：交卷後馬上可以看詳解。練習・統一檢討：講師公布後才看得到。' : 'Instant-review practice shows the answers right after you submit. Reviewed-together practice shows them after your trainer releases them.') : ''}</div>`;
    };
    box.innerHTML = `${part}<h2>${z ? '現在要做' : 'To do now'}</h2>
      ${nowL.length ? nowL.map((r) => `<div class="card todo"><div class="m"><div class="inl"><h2>${esc(r.title)}</h2><span class="chip ${r.a.status === 'in_progress' ? 'warn' : 'ok'}">${r.a.status === 'in_progress' ? esc(t('a_in_progress')) : z ? '進行中' : 'Open'}</span></div><div class="soft">${esc(r.kind)}${z ? '・' : ' · '}${esc(r.sub)}</div></div>
          <b class="nowrap">${r.a.status === 'in_progress' && r.a.deadline ? leftTxt(r) : z ? `${today(r.s.endAt) ? hm(r.s.endAt) : UI.dt(r.s.endAt)} 截止` : `Closes at ${today(r.s.endAt) ? hm(r.s.endAt) : UI.dt(r.s.endAt)}`}</b><a class="btn brand big" href="${esc(r.href)}">${esc(t(r.a.status === 'in_progress' ? 'continueQuiz' : 'startQuiz'))}</a></div>`).join('')
        : `<div class="card pad"><b>${z ? '現在沒有要作答的測驗' : 'Nothing to do right now'}</b>${next.length ? `<div class="soft">${z ? '下一場：' : 'Next: '}${UI.dt(next[0].s.startAt)}　${esc(next[0].title)}</div>` : ''}</div>`}
      ${next.length ? `<h2>${z ? '即將開始' : 'Coming up'}</h2><div class="card">${next.map((r) => `<div class="nextrow"><b>${rangeH(r.s.startAt, r.s.endAt)}</b><span>${esc(r.title)}</span><span class="soft">${esc(r.kind)}${z ? '・' : ' · '}${esc(r.sub)}</span></div>`).join('')}</div>` : ''}
      ${past.length ? `<h2>${z ? '過去的測驗' : 'Past quizzes'}</h2><div id="mPast" class="stack"></div>` : ''}`;
    redo();
    const drawPast = () => { const p = $('#mPast', box); if (!p) return; p.innerHTML = pastHtml(); $$('[data-mt]', p).forEach((b) => b.addEventListener('click', () => { tab = b.dataset.mt; keep.set('m:tab', tab); drawPast(); })); };
    drawPast();
  }

  // ───────── 專員：測驗入口 ─────────
  async function viewQuizEntry(id) {
    const main = shell('', `<div class="empty-state"><span class="spin"></span> ${esc(t('loading'))}</div>`);
    let d;
    if (/^S\d+$/i.test(id)) {   // V1 的測驗連結（#/s/S001）：搬到 V2 後編號改成 E###
      try {
        const l = await api('s_list'), hit = (l.sessions || []).find((x) => String(x.v1Id || '').toUpperCase() === id.toUpperCase());
        location.replace('#/' + (hit ? 's/' + hit.sessionId : '')); return;
      } catch (e) { showError(e); return; }
    }
    try { d = await api('s_get', { sessionId: id }); } catch (e) { showError(e); return; }
    const s = d.session, a = d.attempt, offset = d.serverNow - Date.now();
    if (a.status === 'in_progress') return runQuiz({ session: s, questions: d.questions, deadline: a.deadline, offset });
    if (a.status === 'submitted') return s.state === 'released' ? resultScreen(main, s.sessionId) : doneScreen(main, s, a, false, s.state === 'closed');
    UI.title(L(s.title));
    // 2026-12-24：開始前的畫面和 DMS 考題（exam.js entry）同一種排法
    const box = (inner) => { main.innerHTML = `<div class="stack" style="max-width:800px;margin:0 auto;width:100%;gap:14px">${UI.head({ back: [me.isTeacher ? '#/mine' : '#/', t('myQuizzes')], title: esc(L(s.title)), chips: sessChip(s.state), meta: lang === 'zh' ? '變化題・考試' : 'Variant · Exam' })}
      ${UI.strip([[esc(t('colWindow')), rangeH(s.startAt, s.endAt)], [esc(t('timeLimit')), esc(t('minUnit', { n: s.minutes }))], [esc(t('questionsLabel')), esc(t('qUnit', { n: s.questionCount }))]])}${inner}</div>`; };
    if (a.status === 'expired') return box(`<div class="banner warn">${esc(t('expiredMsg'))}</div>`);
    if (s.state === 'scheduled') return box(`<div class="banner info">${esc(t('notOpenYet', { t: dt(s.startAt) }))}</div>`);
    if (s.state !== 'open') return box(`<div class="banner warn">${esc(t('closedMsg'))}</div>`);
    box(`<div class="card pad"><b>${esc(t('rulesTitle'))}</b><ul class="rules">${[1, 2, 3, 4, 5].map((i) => `<li>${esc(t('rule' + i))}</li>`).join('')}<li>${esc(t('tz'))}</li></ul></div>
      <div class="row"><span class="soft">${esc(t('startConfirm', { n: s.minutes }))}</span><span class="spacer"></span><button class="btn brand big" type="button" id="go">${esc(t('startQuiz'))}</button></div>
      <div id="goErr" class="banner err" hidden></div>`);
    $('#go').onclick = async () => {
      $('#go').disabled = true;
      try {
        const r = await api('s_start', { sessionId: s.sessionId });
        if (r.attempt.status !== 'in_progress') return viewQuizEntry(id);
        runQuiz({ session: s, questions: r.questions, deadline: r.attempt.deadline, offset: r.serverNow - Date.now() });
      } catch (e) { $('#goErr').textContent = e.message; $('#goErr').hidden = false; $('#go').disabled = false; }
    };
  }
  function doneScreen(main, s, a, auto, closed) {
    main.innerHTML = `<div class="card pad intro" style="text-align:center;align-items:center">
      <h1>${esc(t('doneTitle'))}</h1><h2 class="muted" style="font-weight:500">${esc(L(s.title))}</h2>
      ${auto || a.autoSubmitted ? `<div class="banner info">${esc(t('autoDone'))}</div>` : ''}
      <p class="muted">${esc(t('doneMsg', { t: dt(a.submittedAt) }))}</p>${closed ? `<div class="banner info">${esc(t('notReleasedYet'))}</div>` : ''}
      <a class="btn" href="#/">${esc(t('backHome'))}</a></div>`;
  }

  // ───────── 講師：以專員畫面預覽 ─────────
  async function viewPreview(id) {
    shell('sessions', `<div class="empty-state"><span class="spin"></span> ${esc(t('loading'))}</div>`);
    try {
      const d = await api('t_getSession', { sessionId: id });
      const qs = d.questions.map((q) => { const o = {}; ['qid', 'seq', 'type', 'points', 'prompt', 'buyer', 'seller', 'order', 'payment', 'logistics', 'chat', 'drc', 'request', 'options', 'group', 'cutoff'].forEach((k) => { if (q[k] !== undefined) o[k] = q[k]; }); return o; });
      runQuiz({ session: d.session, questions: qs, deadline: Date.now() + d.session.minutes * 60000, offset: 0, sandbox: true });
    } catch (e) { showError(e); }
  }

  // ───────── 作答 ─────────
  function runQuiz({ session, questions, deadline, offset, sandbox }) {
    const s = session, N = questions.length;
    const key = 'rrqp2:p:' + s.sessionId + ':' + (me ? me.email : '') + (sandbox ? ':preview' : '');
    let st = { answers: {}, idx: 0 };
    try { const v = JSON.parse(store.get(key) || 'null'); if (v && v.answers) st = v; } catch (_) { /* */ }
    const save = () => store.set(key, JSON.stringify(st));
    let submitted = false, submitting = false, warned5 = false, warned1 = false, tick = null, poll = null, retry = null;
    const now = () => Date.now() + offset;
    const answered = (q) => { const a = st.answers[q.qid] || {}; return q.type === 'G' ? (q.group || []).every((x) => (a.subs || {})[x.id]) : q.type === 'A' ? !!a.choice : q.type === 'B' ? !!a.choice && !!String(a.text || '').trim() : !!String(a.text || '').trim(); };
    leaveGuard = () => (submitted || sandbox ? (cleanup(), true) : { title: t('leaveTitle'), body: t('leaveWarn'), dropLabel: t('leaveGo'), onLeave: cleanup });
    function cleanup() { clearInterval(tick); clearInterval(poll); clearTimeout(retry); }

    UI.title(L(s.title));
    app().innerHTML = `<header class="quizbar">
        <div class="brandmark"><span class="hide-sm">RR AI Training Platform</span></div>
        <div class="qtitle">${esc(L(s.title))}</div>
        <span class="chip" id="qa"></span><span class="timer" id="timer" aria-live="off"></span>
        <span class="spacer"></span>${langSeg()}<button class="btn brand" id="finish">${esc(t('finish'))}</button></header>
      ${sandbox ? `<div class="banner info" style="border-radius:0;text-align:center">${esc(t('sandbox'))} <a href="#/session/${esc(s.sessionId)}">← ${esc(t('sessions'))}</a></div>` : ''}
      <main><nav class="qnav" id="qnav" aria-label="questions"></nav><div id="qarea"></div></main>`;
    $$('[data-lang]', app()).forEach((b) => b.addEventListener('click', () => { lang = b.dataset.lang; store.set('rrqp2:lang', lang); document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en'; cleanup(); leaveGuard = null; runQuiz({ session, questions, deadline, offset, sandbox }); }));
    $('#finish').onclick = () => confirmSubmit();

    function drawNav() {
      $('#qnav').innerHTML = questions.map((q, i) => `<button type="button" class="qn ${answered(q) ? 'done' : ''} ${i === st.idx ? 'on' : ''}" data-go="${i}" aria-label="${esc(t('question', { n: i + 1 }))}">${i + 1}</button>`).join('');
      $$('#qnav [data-go]').forEach((b) => b.addEventListener('click', () => go(+b.dataset.go)));
      $('#qa').textContent = t('answeredN', { a: questions.filter(answered).length, b: N });
    }
    function drawQ() {
      const q = questions[st.idx], a = st.answers[q.qid] || {};
      const { left, req } = caseHtml(q);
      const pts = (q.points && ((q.points.choice || 0) + (q.points.text || 0))) || '';
      const typeName = t('type' + q.type + 'Name');
      const opts = (q.options || []).map((o) => `<label class="ropt ${a.choice === o.id ? 'on' : ''}"><input type="radio" name="ch" value="${esc(o.id)}" ${a.choice === o.id ? 'checked' : ''}><b>${esc(String(o.id).toUpperCase())}.</b> ${esc(L(o.text))}</label>`).join('');
      $('#qarea').innerHTML = `<div class="card">
        <div class="dhead"><span class="id">${esc(t('question', { n: st.idx + 1 }))}</span><span class="chip">${esc(typeName)}${pts ? ' · ' + esc(t('pts', { n: Math.round(pts * 100) / 100 })) : ''}</span></div>
        <div class="qbody"><div>${left}</div><div>${req}
          <div class="answerbox"><div class="prompt">${esc(L(q.prompt))}</div>
            ${opts}
            ${q.type === 'G' ? groupHtml(q, 'quiz', a.subs || {}) : ''}
            ${q.type === 'B' ? `<label class="lab2" for="txt">${esc(t('yourReason'))}</label><textarea id="txt" rows="5" placeholder="${esc(t('reasonPh'))}">${esc(a.text || '')}</textarea>` : ''}
            ${q.type === 'C' ? `<label class="lab2" for="txt">${esc(t('yourAnswer'))}</label><textarea id="txt" rows="7" placeholder="${esc(t('answerPh'))}">${esc(a.text || '')}</textarea>` : ''}
            <div class="small soft">${esc(t('saveLocal'))}</div></div>
        </div></div>
        <div class="dfoot"><button class="btn" id="pv" ${st.idx === 0 ? 'disabled' : ''}>← ${esc(t('prev'))}</button><span class="spacer"></span>
          ${st.idx < N - 1 ? `<button class="btn primary" id="nx">${esc(t('next'))} →</button>` : `<button class="btn brand" id="fin2">${esc(t('finish'))}</button>`}</div></div>`;
      $$('input[name=ch]').forEach((r) => r.addEventListener('change', () => {
        st.answers[q.qid] = Object.assign({}, st.answers[q.qid], { choice: r.value }); save();
        $$('.ropt').forEach((l) => l.classList.toggle('on', $('input', l).checked)); drawNav();
      }));
      $$('input[data-sub]').forEach((r) => r.addEventListener('change', () => {
        const cur = st.answers[q.qid] || {};
        st.answers[q.qid] = Object.assign({}, cur, { subs: Object.assign({}, cur.subs, { [r.dataset.sub]: r.value }) }); save();
        $$(`input[name="${r.name}"]`).forEach((x) => x.parentElement.classList.toggle('on', x.checked)); drawNav();
      }));
      const tx = $('#txt'); if (tx) tx.addEventListener('input', () => { st.answers[q.qid] = Object.assign({}, st.answers[q.qid], { text: tx.value }); save(); drawNav(); });
      $('#pv').onclick = () => go(st.idx - 1);
      const nx = $('#nx'); if (nx) nx.onclick = () => go(st.idx + 1);
      const f2 = $('#fin2'); if (f2) f2.onclick = () => confirmSubmit();
    }
    function go(i) { if (i < 0 || i >= N) return; st.idx = i; save(); drawNav(); drawQ(); window.scrollTo({ top: 0 }); }
    function updateTimer() {
      const left = deadline - now(), el = $('#timer');
      if (!el) return;
      el.textContent = t('left', { t: fmtDur(left) });
      el.classList.toggle('warn', left <= 5 * 60000); el.classList.toggle('danger', left <= 60000);
      if (!sandbox && left <= 5 * 60000 && !warned5 && left > 60000) { warned5 = true; toast(t('timeWarn5'), 4000); }
      if (!sandbox && left <= 60000 && !warned1 && left > 0) { warned1 = true; toast(t('timeWarn1'), 4000); }
      if (left <= 0 && !submitted) { if (sandbox) { finishSandbox(); } else doSubmit(true); }
    }
    async function confirmSubmit() {
      // 2026-12-24：列出沒作答的題目，可以直接跳過去（和 DMS 考題同一種）
      const un = questions.map((q, i) => (answered(q) ? -1 : i)).filter((i) => i >= 0), zh = lang === 'zh';
      const v = await UI.modal(`<h2>${un.length ? (zh ? `還有 ${un.length} 題沒作答` : `${un.length} question${un.length > 1 ? 's' : ''} not answered`) : esc(t('submitTitle'))}</h2>
        <div>${un.length ? `<div class="row" style="gap:6px;margin-bottom:10px">${un.map((i) => `<button class="btn sm" type="button" data-close="go:${i}">${esc(t('question', { n: i + 1 }))}</button>`).join('')}</div>` : `${esc(t('allAnswered'))} `}<span class="soft">${esc(t('submitNote'))}</span></div>
        <div class="row modal-foot">${un.length ? `<button class="btn" data-close="ok">${zh ? '仍要交卷' : 'Submit anyway'}</button><button class="btn brand" data-close="go:${un[0]}" data-focus>${zh ? '回去作答' : 'Keep answering'}</button>`
    : `<button class="btn" data-close="">${esc(t('cancel'))}</button><button class="btn brand" data-close="ok" data-focus>${esc(t('submitNow'))}</button>`}</div>`);
      if (v && v.startsWith('go:')) { go(Number(v.slice(3))); return; }
      const ok = v === 'ok' && !submitted && !submitting;
      if (ok) { if (sandbox) finishSandbox(); else doSubmit(false); }
    }
    function finishSandbox() { submitted = true; cleanup(); leaveGuard = null; app().querySelector('main').innerHTML = `<div class="card pad intro" style="text-align:center;align-items:center"><h1>${esc(t('sandboxDone'))}</h1><a class="btn" href="#/session/${esc(s.sessionId)}">← ${esc(t('sessions'))}</a></div>`; }
    async function doSubmit(auto) {
      if (submitting || submitted) return;
      if (auto) UI.closeModals();
      submitting = true; $('#finish').disabled = true; $('#finish').textContent = t('submitting');
      try {
        const r = await api('s_submit', { sessionId: s.sessionId, answers: st.answers, auto: !!auto });
        submitted = true; cleanup(); leaveGuard = null;
        try { localStorage.removeItem(key); } catch (_) { /* */ }
        shell('', ''); doneScreen($('#main'), s, r.attempt, auto);
      } catch (e) {
        submitting = false; $('#finish').disabled = false; $('#finish').textContent = t('finish');
        if (/window has closed|超過交卷時間|already/.test(e.message)) { toast(e.message, 6000); return; }
        toast(t('retrying') + e.message, 6000);
        if (auto) retry = setTimeout(() => doSubmit(true), 15000);
      }
    }
    async function checkStatus() {
      try {
        const r = await api('s_status', { sessionId: s.sessionId });
        offset = r.serverNow - Date.now();
        if (r.attempt.status === 'submitted') { submitted = true; cleanup(); leaveGuard = null; shell('', ''); doneScreen($('#main'), s, r.attempt); return; }
        if (r.attempt.deadline && r.attempt.deadline < deadline) { deadline = r.attempt.deadline; if (deadline <= now()) { toast(t('endedEarly'), 5000); doSubmit(true); } }
      } catch (_) { /* 網路問題：下次再檢查 */ }
    }
    drawNav(); drawQ(); updateTimer(); window.scrollTo({ top: 0 });
    tick = setInterval(updateTimer, 1000);
    if (!sandbox) poll = setInterval(checkStatus, 120000);
  }

  // ═════════════════════════ M5：批改與成績 ═════════════════════════
  Object.assign(I18N.zh, {
    grading: '閱卷發佈', goGrading: '前往批改', gradeList: '選擇要批改的測驗', noGradable: '還沒有已結束的測驗。測驗結束（或提前結束）後就能批改。',
    aiZh: '中文（AI 翻譯）：', gradeSummary: '{n} 人交卷 · B / C 題共 {t} 筆文字答案 · AI 已批改 {g} 筆', confirmedN: '已確認', copyGradeCmd: '複製批改指令',
    needAi: '還有 {n} 份沒有 AI 分數。把指令貼到 SeaTalk 的 @RRTP Assistant：', releaseBtn: '發佈成績', releaseLeft: '公布成績（還有 {n} 份未確認）',
    releaseConfirm: '發佈後專員就能看到分數與錯題。還有 {n} 筆未確認，會直接使用 AI 分數。確定發佈？', releaseConfirm0: '發佈後專員就能看到分數與錯題。確定發佈？',
    released: '成績已公布', unrelease: '取消公布', confirmedBy: '{who} · {t}',
    resetAi: '重新請 AI 批改', resetAiConfirm: '清除本題「還沒確認」的 AI 分數（已確認的不受影響），之後再傳一次批改指令，AI 會依目前的批改原則重新評分。確定嗎？', resetAiDone: '已清除 {n} 筆，指令已複製：{cmd}', unreleaseConfirm: '取消公布後專員就看不到成績，確定嗎？',
    overview: '總覽', lowN: '{n} 低信心', correctAns: '正解', ptsSplit: '選擇 {a} 分 + 原因 {b} 分', ptsText: '文字 {b} 分', modelAnswer2: '標準答案',
    colAgent: '專員', colChoice: '選擇', colReason: '原因', colAnswer: '答案', colAi: 'AI 判分', colTeacher: '講師確認',
    right: '對', wrong: '錯', noChoice: '未選', conf: '信心度 {n}%', lowConf: '低信心度 {n}%', notGraded: '尚未批改', accept: '接受', confirm: '確認',
    accepted: '已確認 · {n}', edit: '修改', unconfirm: '取消確認', addComment: '加 Remark', editComment: '改 Remark', commentPh: '給專員的 Remark（成績公布後專員看得到）',
    acceptRest: '其餘全部採用', acceptedN: '已接受 {n} 筆', thresholdNote: '低信心度門檻：{n}%（可在「設定 → 系統設定」調整）。標記不改變排列順序。',
    colChoicePts: '選擇', colTextPts: '文字', colTotal: '總分', colUnconfirmed: '未確認', notSubmitted: '未交卷',
    resultsOut: '成績已公布', yourScore: '你的分數', correctOf: '答對（選擇）', textPts: '原因與文字作答', timeUsed: '作答時間', minShort: '{n} 分鐘',
    toReview: '需要複習的題目（{n}）', allCorrect: '全部答對，做得好！', keyPoint: '判斷重點', yourAns: '你的選擇', yourReason2: '你的原因', yourText: '你的答案',
    correct2: '正解', trainerNote: '講師 Remark', explanation2: '解析', modelAnswer3: '參考答案', viewResult: '查看成績', notReleasedYet: '測驗已結束，成績尚未公布。公布後會顯示在這裡。',
  });
  Object.assign(I18N.en, {
    grading: 'Grading & Release', goGrading: 'Go to grading', gradeList: 'Choose a quiz to grade', noGradable: 'No closed quizzes yet. You can grade after a quiz ends (or is ended early).',
    aiZh: 'Chinese (AI translation): ', gradeSummary: '{n} submitted · {t} written answers (B / C) · AI graded {g}', confirmedN: 'Confirmed', copyGradeCmd: 'Copy grading command',
    needAi: '{n} written answer(s) have not been graded by AI yet. Send this to @RRTP Assistant in SeaTalk:', releaseBtn: 'Release results', releaseLeft: 'Release results ({n} unconfirmed)',
    releaseConfirm: 'Agents will see their scores and missed questions. {n} answer(s) are unconfirmed and will use the AI score. Release now?', releaseConfirm0: 'Agents will see their scores and missed questions. Release now?',
    released: 'Results released', unrelease: 'Withdraw results', confirmedBy: '{who} · {t}',
    resetAi: 'Re-grade unconfirmed scores in this question', resetAiConfirm: 'Clear the AI scores you have not confirmed in this question (confirmed ones stay). Send the grading command again and the AI will re-grade with the current grading principles. Continue?', resetAiDone: 'Cleared {n}. Command copied: {cmd}', unreleaseConfirm: 'Agents will no longer see their results. Continue?',
    overview: 'Overview', lowN: '{n} low', correctAns: 'Answer', ptsSplit: 'Choice {a} + reason {b} points', ptsText: 'Written {b} points', modelAnswer2: 'Model answer',
    colAgent: 'Agent', colChoice: 'Choice', colReason: 'Reason', colAnswer: 'Answer', colAi: 'AI score', colTeacher: 'Trainer',
    right: 'correct', wrong: 'wrong', noChoice: 'none', conf: 'confidence {n}%', lowConf: 'Low confidence {n}%', notGraded: 'Not graded', accept: 'Accept', confirm: 'Confirm',
    accepted: 'Confirmed · {n}', edit: 'Edit', unconfirm: 'Unconfirm', addComment: 'Add Remark', editComment: 'Edit Remark', commentPh: 'Remark for the agent (visible after results are released)',
    acceptRest: 'Accept all unflagged in this question', acceptedN: 'Accepted {n}', thresholdNote: 'Low-confidence threshold: {n}% (change it in Settings → System). Flags do not change the order.',
    colChoicePts: 'Choice', colTextPts: 'Written', colTotal: 'Total', colUnconfirmed: 'Unconfirmed', notSubmitted: 'Not submitted',
    resultsOut: 'Results released', yourScore: 'Your score', correctOf: 'Correct (choice)', textPts: 'Reasons & written', timeUsed: 'Time used', minShort: '{n} min',
    toReview: 'Questions to review ({n})', allCorrect: 'You got everything right. Well done!', keyPoint: 'Key point', yourAns: 'Your answer', yourReason2: 'Your reason', yourText: 'Your answer',
    correct2: 'Correct answer', trainerNote: 'Trainer Remark', explanation2: 'Explanation', modelAnswer3: 'Model answer', viewResult: 'View results', notReleasedYet: 'This quiz has ended. Results will appear here once your trainer releases them.',
  });
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const isText = (t) => t === 'B' || t === 'C';

  async function viewGrading(id) {
    const main = shell('sessions', `<div class="empty-state"><span class="spin"></span> ${esc(t('loading'))}</div>`);
    let d;
    try { [d] = await Promise.all([api('t_grading', { sessionId: id }), window.RRQP_NT.ready().catch(() => null)]); } catch (e) { showError(e); return; }
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const textQs = d.questions.filter((q) => isText(q.type));
    let tab = params.get('q') || (textQs[0] ? textQs[0].qid : 'overview');
    const th = d.threshold;
    const isLow = (a) => a.aiConfidence !== null && a.aiConfidence < th;
    const textAnswers = () => d.answers.filter((a) => { const q = d.questions.find((x) => x.qid === a.qid); return q && isText(q.type); });

    const z = lang === 'zh', qn2 = (q) => 'Q' + String(q.seq).padStart(2, '0');
    function header() {
      const all = textAnswers(), conf = all.filter((a) => a.teacherScore !== null).length, graded = all.filter((a) => a.aiScore !== null || a.teacherScore !== null).length;
      const missing = all.length - graded, unconf = all.length - conf, rel = d.session.released, q = d.questions.find((x) => x.qid === tab);
      const prim = rel ? '' : `<button class="btn ${unconf ? '' : 'brand'}" type="button" id="rel" ${missing ? 'disabled' : ''}>${esc(unconf ? t('releaseLeft', { n: unconf }) : t('releaseBtn'))}</button>`;
      return `${varHead(d.session, { view: 'grade', prim })}
        <div class="fbar"><span class="xs-seg"><a class="${tab !== 'overview' ? 'on' : ''}" href="#" data-tab="${esc(textQs[0] ? textQs[0].qid : 'overview')}">${esc(t('byQuestion'))}</a><a class="${tab === 'overview' ? 'on' : ''}" href="#" data-tab="overview">${esc(t('byAgent'))}</a></span>
          <span class="soft">${esc(t('confirmedN'))} ${conf} / ${all.length}</span><div class="bar ok"><i style="width:${all.length ? Math.round((conf / all.length) * 100) : 0}%"></i></div><span class="spacer"></span>
          ${q && d.session.state !== 'open' ? `<button class="btn" type="button" id="accAll" data-q="${esc(q.qid)}">${esc(t('acceptRest'))}</button>` : ''}${q && !rel ? `<button class="btn" type="button" id="resetAi" data-q="${esc(q.qid)}">${esc(t('resetAi'))}</button>` : ''}</div>
        ${missing ? `<div class="banner info row"><span>${esc(t('needAi', { n: missing }))} <b>${esc(d.command)}</b></span><button class="btn sm" type="button" id="cpg">${esc(t('copyCmd'))}</button></div>` : ''}`;
    }
    function sideQ() {
      let g = 0, l = 0;
      const items = textQs.map((q) => {
        const ans = d.answers.filter((a) => a.qid === q.qid), left = ans.filter((a) => a.teacherScore === null), low = left.filter(isLow).length;
        g += left.length; l += low;
        return `<button type="button" class="side-i ${tab === q.qid ? 'on' : ''}" data-tab="${esc(q.qid)}"><span>${qn2(q)}　${esc(q.type)}</span>${left.length ? `<span class="cnt g" title="${z ? '未確認' : 'Not confirmed'} ${left.length}">${left.length}</span>` : ''}${low ? `<span class="cnt o" title="${esc(t('lowN', { n: low }))}">${low}</span>` : ''}${ans.length && !left.length ? `<span class="done-t">${z ? '已確認' : 'Done'}</span>` : ''}</button>`;
      }).join('');
      return `<nav>${items}${g ? `<div class="side-hr"></div><div class="side-g"><div class="inl"><span class="cnt g"></span>${z ? '未確認' : 'Not confirmed'}</div>${l ? `<div class="inl"><span class="cnt o"></span>${z ? 'AI 信心低' : 'Low AI confidence'}</div>` : ''}</div>` : ''}</nav>`;
    }
    function qPanel(q) {
      const opt = (q.options || []).find((o) => o.id === q.answer), p = q.points || {};
      const rows = d.answers.filter((a) => a.qid === q.qid);
      return `<div class="split">${sideQ()}<div><div class="card pad"><div class="small soft">${qn2(q)}・${esc(q.type === 'B' ? t('ptsSplit', { a: r2(p.choice), b: r2(p.text) }) : t('ptsText', { b: r2(p.text) }))}</div>
          ${opt ? `<div style="margin-top:4px">${esc(t('correctAns'))} <b>${esc(String(opt.id).toUpperCase())} ${esc(L(opt.text))}</b></div>` : ''}
          <div class="two" style="gap:20px;margin-top:10px"><div><b>${esc(t('modelAnswer2'))}</b><div class="pre">${esc(L(q.modelAnswer)) || '—'}</div></div><div><b>${esc(t('rubric'))}</b><div class="pre">${esc(L(q.rubric)) || '—'}</div></div></div></div>
        <div class="card scroll-x"><table class="list gtable"><thead><tr><th>${esc(t('colAgent'))}</th>${q.type === 'B' ? `<th>${esc(t('colChoice'))}</th>` : ''}<th>${esc(q.type === 'B' ? t('colReason') : t('colAnswer'))}</th><th>${esc(t('colAi'))}</th><th>${esc(t('colTeacher'))}</th></tr></thead>
        <tbody>${rows.map((a) => rowHtml(q, a)).join('')}</tbody></table></div>
        <div class="small soft">${esc(t('thresholdNote', { n: Math.round(th * 100) }))}</div></div></div>`;
    }
    function rowHtml(q, a) {
      const max = r2((q.points || {}).text), low = isLow(a);
      const choiceCell = q.type === 'B' ? `<td class="nowrap">${a.choice ? `<b class="${a.choice === q.answer ? 'okc' : 'errc'}">${esc(String(a.choice).toUpperCase())} ${esc(a.choice === q.answer ? t('right') : t('wrong'))}</b>` : `<span class="soft">${esc(t('noChoice'))}</span>`}<div class="small soft">${r2(a.autoScore)} / ${r2((q.points || {}).choice)}</div></td>` : '';
      const ai = a.aiScore === null ? `<span class="soft">${esc(t('notGraded'))}</span>`
        : `<div class="aibox ${low ? 'low' : ''}"><b>${r2(a.aiScore)} / ${max}</b>　${esc(low ? t('lowConf', { n: Math.round(a.aiConfidence * 100) }) : t('conf', { n: Math.round((a.aiConfidence || 0) * 100) }))}<div class="small">${esc(a.aiReason || '')}</div></div>`;
      const cur = a.teacherScore !== null ? a.teacherScore : a.aiScore;
      const teacher = a.teacherScore !== null && !editing.has(a.aid)
        ? `<span class="chip ok">${esc(t('accepted', { n: r2(a.teacherScore) }))}</span> <button class="btn sm" data-edit="${esc(a.aid)}">${esc(t('edit'))}</button>${a.teacherBy ? `<div class="small soft">${esc(a.teacherBy.split('@')[0])} ${dtH(a.teacherAt)}</div>` : ''}`
        : `<div class="inl"><span class="nowrap"><input type="number" class="sc" data-sc="${esc(a.aid)}" min="0" max="${max}" step="0.5" value="${cur === null ? '' : r2(cur)}" aria-label="score"> / ${max}</span>
            <button class="btn sm" data-acc="${esc(a.aid)}">${esc(a.teacherScore !== null || a.aiScore === null ? t('confirm') : t('accept'))}</button>
            ${a.teacherScore !== null ? `<button class="btn sm" data-unc="${esc(a.aid)}">${esc(t('unconfirm'))}</button>` : ''}</div>`;
      return `<tr data-row="${esc(a.aid)}"><td title="${esc(a.email)}">${esc(a.email.split('@')[0])}</td>${choiceCell}
        <td class="ans">${a.text ? esc(a.text) : `<span class="soft">${esc(t('none'))}</span>`}${a.aiZh ? `<div class="soft small" style="margin-top:4px">${esc(t('aiZh'))}${esc(a.aiZh)}</div>` : ''}</td><td style="min-width:200px">${ai}</td>
        <td style="min-width:220px">${teacher}
          <div style="margin-top:6px">${a.teacherComment ? `<div class="small">Remark：${esc(a.teacherComment)}</div>` : ''}<button class="btn sm" data-cm="${esc(a.aid)}">${esc(a.teacherComment ? t('editComment') : t('addComment'))}</button></div>
          <div class="cmbox" data-cmbox="${esc(a.aid)}" hidden><textarea rows="2" placeholder="${esc(t('commentPh'))}">${esc(a.teacherComment || '')}</textarea><div><button class="btn sm" data-cms="${esc(a.aid)}">${esc(t('save'))}</button></div></div></td></tr>`;
    }
    function overview() {
      const emails = [...new Set(d.attempts.map((a) => a.email))];
      return `<div class="card scroll-x"><table class="list"><thead><tr><th>${esc(t('colAgent'))}</th><th>${esc(t('colStatus'))}</th><th>${esc(t('colChoicePts'))}</th><th>${esc(t('colTextPts'))}</th><th>${esc(t('colTotal'))}</th><th>${esc(t('colUnconfirmed'))}</th></tr></thead><tbody>${
        emails.map((e) => {
          const at = d.attempts.find((a) => a.email === e), mine = d.answers.filter((a) => a.email === e);
          if (!at.submittedAt) return `<tr><td title="${esc(e)}">${esc(e.split('@')[0])}</td><td><span class="chip warn">${esc(t('notSubmitted'))}</span></td><td></td><td></td><td></td><td></td></tr>`;
          const ch = mine.reduce((s, a) => s + (a.autoScore || 0), 0), tx = mine.reduce((s, a) => s + (a.teacherScore !== null ? a.teacherScore : (a.aiScore || 0)), 0);
          const un = mine.filter((a) => { const q = d.questions.find((x) => x.qid === a.qid); return q && isText(q.type) && a.teacherScore === null; }).length;
          return `<tr><td title="${esc(e)}">${esc(e.split('@')[0])}</td><td><span class="chip ok">${esc(t('a_submitted'))}${at.autoSubmitted ? ' · ' + esc(t('autoSub')) : ''}</span></td><td>${r2(ch)}</td><td>${r2(tx)}</td><td><b>${r2(ch + tx)}</b> / 100</td><td>${un || ''}</td></tr>`;
        }).join('')}</tbody></table></div>`;
    }
    const editing = new Set();
    function draw() {
      const q = d.questions.find((x) => x.qid === tab);
      main.innerHTML = header() + (q ? qPanel(q) : overview());
      bind();
    }
    function patchAnswer(ans) { const i = d.answers.findIndex((a) => a.aid === ans.aid); if (i >= 0) d.answers[i] = ans; }
    async function setScore(aid, score, comment) {
      try {
        const payload = { sessionId: d.session.sessionId, aid };
        if (score !== undefined) payload.score = score;
        if (comment !== undefined) payload.comment = comment;
        const r = await api('t_setScore', payload);
        patchAnswer(r.answer); editing.delete(aid); draw();
      } catch (e) { toast(e.message, 4000); }
    }
    function bind() {
      bindVarHead(d.session, { again: () => viewGrading(d.session.sessionId) });
      const cp = $('#cpg'); if (cp) cp.onclick = () => copyText(d.command);
      $$('[data-tab]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); tab = b.dataset.tab; history.replaceState(null, '', '#/grading/' + d.session.sessionId + '?q=' + tab); draw(); }));
      const rel = $('#rel'); if (rel) rel.onclick = async () => {
        const un = textAnswers().filter((a) => a.teacherScore === null).length;
        if (!(await confirmBox(un ? t('releaseConfirm', { n: un }) : t('releaseConfirm0'), t('releaseBtn')))) return;
        try { const r = await api('t_release', { sessionId: d.session.sessionId }), n = window.RRQP_NT.relTxt(r); toast(t('released') + n, n ? 5000 : undefined); viewGrading(d.session.sessionId); } catch (e) { toast(e.message, 5000); }
      };
      $$('[data-acc]').forEach((b) => b.addEventListener('click', () => {
        const inp = $(`[data-sc="${b.dataset.acc}"]`), v = inp.value.trim();
        if (v === '' || isNaN(+v)) { inp.focus(); return; }
        setScore(b.dataset.acc, +v);
      }));
      $$('input.sc').forEach((inp) => inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $(`[data-acc="${inp.dataset.sc}"]`).click(); } }));
      $$('[data-unc]').forEach((b) => b.addEventListener('click', () => setScore(b.dataset.unc, null)));
      $$('[data-edit]').forEach((b) => b.addEventListener('click', () => { editing.add(b.dataset.edit); draw(); }));
      $$('[data-cm]').forEach((b) => b.addEventListener('click', () => { const box = $(`[data-cmbox="${b.dataset.cm}"]`); box.hidden = !box.hidden; if (!box.hidden) $('textarea', box).focus(); }));
      $$('[data-cms]').forEach((b) => b.addEventListener('click', () => setScore(b.dataset.cms, undefined, $('textarea', b.parentElement).value)));
      const ra = $('#resetAi'); if (ra) ra.onclick = async () => {
        if (!(await confirmBox(t('resetAiConfirm'), t('resetAi')))) return;
        try { const r = await api('t_resetAi', { sessionId: d.session.sessionId, qid: ra.dataset.q }); copyText(r.command); toast(t('resetAiDone', { n: r.cleared, cmd: r.command }), 6000); viewGrading(d.session.sessionId); } catch (e) { toast(e.message, 4000); }
      };
      const aa = $('#accAll'); if (aa) aa.onclick = async () => {
        try { const r = await api('t_acceptAll', { sessionId: d.session.sessionId, qid: aa.dataset.q }); r.answers.forEach(patchAnswer); toast(t('acceptedN', { n: r.accepted })); draw(); } catch (e) { toast(e.message, 4000); }
      };
    }
    draw();
    // 多位講師同時閱卷：其他人確認的分數即時更新（自己正在輸入時先不打擾，停手後再更新）
    if (DB().live && DB().live.grades) {
      let first = true, pend = false, timer = null;
      const refresh = async () => {
        if (editing.size || (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) { pend = true; clearTimeout(timer); timer = setTimeout(refresh, 3000); return; }
        pend = false;
        try { d = await api('t_grading', { sessionId: d.session.sessionId }); if (location.hash.startsWith('#/grading/')) draw(); } catch (_) { /* 下次再試 */ }
      };
      liveOff = DB().live.grades(d.session.sessionId, () => { if (first) { first = false; return; } clearTimeout(timer); timer = setTimeout(refresh, 600); });
    }
  }

  // ───────── 專員：成績 ─────────
  async function resultScreen(main, id) {
    main.innerHTML = `<div class="empty-state"><span class="spin"></span></div>`;
    let r;
    try { r = await api('s_result', { sessionId: id }); } catch (e) { showError(e); return; }
    const bi = (v) => esc(L(v));
    main.innerHTML = `<div class="result">
      <div class="card pad"><div class="row"><span class="chip brand">${esc(t('resultsOut'))}</span></div>
        <h1 style="margin-top:8px">${esc(L(r.session.title))}</h1>
        <div class="scorebox"><div><div class="small soft">${esc(t('yourScore'))}</div><div class="score"><b>${r2(r.score)}</b><span> / ${r2(r.total)}</span></div></div>
          <div><div class="small soft">${esc(t('correctOf'))}</div><div class="big">${r.choiceOk} / ${r.choiceN}</div></div>
          <div><div class="small soft">${esc(t('textPts'))}</div><div class="big">${r2(r.textGot)} / ${r2(r.textMax)}</div></div>
          <div><div class="small soft">${esc(t('timeUsed'))}</div><div class="big">${esc(t('minShort', { n: Math.max(1, Math.round(r.timeUsed / 60000)) }))}</div></div></div>
        <div class="qdots">${r.all.map((x) => `<span class="qd ${x.got >= x.max - 1e-9 ? 'full' : x.got > 0 ? 'part' : 'zero'}" title="Q${x.seq}: ${r2(x.got)} / ${r2(x.max)}">${x.seq}</span>`).join('')}</div></div>
      <h2>${esc(r.review.length ? t('toReview', { n: r.review.length }) : t('allCorrect'))}</h2>
      ${r.review.map((x) => `<div class="card pad rv">
        <div class="row"><h2>${esc(t('question', { n: x.seq }))}</h2><span class="chip ${x.got > 0 ? 'warn' : ''}">${r2(x.got)} / ${r2(x.max)}</span>${x.point ? `<span class="soft small">${esc(t('keyPoint'))}：${bi(x.point)}</span>` : ''}</div>
        ${x.subs ? `<div class="small muted" style="margin:4px 0">${esc(t('grpOkN', { a: x.subOk, b: x.subN }))}</div><div class="grp">${x.subs.map((u, i) => `<div class="grp-sub"><div class="grp-q"><span class="grp-n">${i + 1}</span><b>${bi(u.text)}</b></div>
          <div class="rvgrid small"><span>${esc(t('grpMine'))}</span><span class="${u.ok ? 'okc' : 'errc'}">${u.mine ? bi(u.mine) : esc(t('noChoice'))}</span>${u.ok ? '' : `<span>${esc(t('grpKey'))}</span><span class="okc"><b>${u.correct ? bi(u.correct) : '—'}</b></span>`}</div></div>`).join('')}</div>` : ''}
        <div class="rvgrid">
          ${x.type !== 'C' && x.type !== 'G' ? `<span>${esc(t('yourAns'))}</span><span class="${x.choiceOk ? 'okc' : 'errc'}">${x.myChoice ? bi(x.myChoice) : esc(t('noChoice'))}</span>` : ''}
          ${x.type === 'B' ? `<span>${esc(t('yourReason2'))}</span><span>${esc(x.myText) || t('none')}</span>` : ''}
          ${x.type === 'C' ? `<span>${esc(t('yourText'))}</span><span>${esc(x.myText) || t('none')}</span>` : ''}
          ${x.correct ? `<span>${esc(t('correct2'))}</span><span class="okc"><b>${bi(x.correct)}</b></span>` : ''}
          ${x.modelAnswer ? `<span>${esc(t('modelAnswer3'))}</span><span>${bi(x.modelAnswer)}</span>` : ''}
          ${x.comment ? `<span>${esc(t('trainerNote'))}</span><span class="note">${esc(x.comment)}</span>` : ''}
          <span>${esc(t('explanation2'))}</span><span>${bi(x.explanation)}</span></div></div>`).join('')}
      <div><a href="#/">← ${esc(t('backHome'))}</a></div></div>`;
    if (/[?&]review=1/.test(location.hash) && $('.rv')) $('.rv').scrollIntoView({ block: 'start' });
  }

  // ═════════════════════════ M6：成績、退回、補考 ═════════════════════════
  Object.assign(I18N.zh, {
    results: '歷史成績', bySession: '依測驗場次', byAgent: '依專員', avgScore: '平均分數', median: '中位數', highLow: '最高 / 最低', belowLine: '低於 {n} 分',
    autoN: '自動交卷', peopleN: '{n} 人', qRates: '各題得分率', qRatesNote: 'A 題以答對率、B / C 題以得分率計算；低於 60% 以紅色標示。',
    colScore: '分數', colWrong: '錯題', needCoach: '需輔導', detail: '查看作答', exportCsv: '匯出 CSV', makeupForChecked: '為勾選者建立補考',
    showingN: '共 {n} 人 · 依分數由低到高', noResults: '還沒有已結束的測驗。', partial: '部分', makeupOf: '補考自 {id}',
    colTaken: '測驗次數', colAvg: '平均', colFlag: '需要留意', coachTip: '變化題低於 {a} 分、DMS 考題低於 {b} 分', colCoach: '需輔導次數', colLast: '最近一次', noAgents: '還沒有交卷紀錄。', history: '歷次成績',
    wrongPoints: '錯誤重點', notReleasedChip: '成績未公布',
    makeupTitle: '建立補考', makeupNote: '補考沿用原測驗的題目與配分，會建立一個新的測驗場次與連結。', create2: '建立補考', makeupDone: '補考 {id} 已建立',
    returnBtn: '退回重考', returnTitle: '退回 {email} 的作答？', returnNote: '原本的作答會另外保存但不再計分，專員可以在測驗開放期間重新作答。退回紀錄（誰、何時、原因）講師和 TL 都看得到。', returnReason: '原因（必填，例如網路中斷）', returnDone: '已退回',
    extend: '延長結束時間', extendTitle: '延長 {id} 的結束時間', newEnd: '新的結束時間', extendDone: '已延長', noneSel: '請先勾選專員',
    attemptDetail: '作答明細', choiceLabel: '選擇', textLabel: '文字', aiLabel: 'AI', teacherLabel: '講師', notAnswered: '未作答',
  });
  Object.assign(I18N.en, {
    results: 'Results History', bySession: 'By quiz', byAgent: 'By agent', avgScore: 'Average', median: 'Median', highLow: 'High / Low', belowLine: 'Below {n}',
    autoN: 'Auto-submitted', peopleN: '{n}', qRates: 'Score rate by question', qRatesNote: 'A: correct rate. B / C: share of points earned. Below 60% is shown in red.',
    colScore: 'Score', colWrong: 'Missed', needCoach: 'Needs coaching', detail: 'View answers', exportCsv: 'Export CSV', makeupForChecked: 'Makeup for selected',
    showingN: '{n} people · lowest score first', noResults: 'No closed quizzes yet.', partial: 'partial', makeupOf: 'Makeup of {id}',
    colTaken: 'Quizzes', colAvg: 'Average', colFlag: 'Needs attention', coachTip: 'Variant below {a} points; DMS questions below {b} points', colCoach: 'Needs coaching', colLast: 'Latest', noAgents: 'No submissions yet.', history: 'History',
    wrongPoints: 'Missed points', notReleasedChip: 'Not released',
    makeupTitle: 'Create a makeup quiz', makeupNote: 'The makeup reuses the original questions and points, with a new session and link.', create2: 'Create makeup', makeupDone: 'Makeup {id} created',
    returnBtn: 'Return for retake', returnTitle: 'Return the attempt of {email}?', returnNote: 'The original answers are kept on file but no longer count. The agent can answer again while the quiz is open. Trainers and TLs can see who returned it, when and why.', returnReason: 'Reason (required, e.g. connection lost)', returnDone: 'Returned',
    extend: 'Extend end time', extendTitle: 'Extend {id}', newEnd: 'New end time', extendDone: 'Extended', noneSel: 'Select agents first',
    attemptDetail: 'Answer details', choiceLabel: 'Choice', textLabel: 'Written', aiLabel: 'AI', teacherLabel: 'Trainer', notAnswered: 'Not answered',
  });
  const rateColor = (r) => (r === null ? 'var(--line2)' : r < 0.6 ? 'var(--err)' : r < 0.8 ? '#D97706' : 'var(--ok)');
  const wrongText = (w) => w.map((x) => 'Q' + String(x.seq).padStart(2, '0') + (x.partial ? `（${t('partial')}）` : '')).join('、');
  // 重新整理圖示按鈕（全站統一）：id="rfx" 的按鈕點了就重新載入目前這一頁；其他 id 由各頁自己處理
  const REFRESH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>';
  function refreshBtn(id) { return `<button class="btn icon" id="${id || 'rfx'}" type="button" title="${esc(t('refresh'))}" aria-label="${esc(t('refresh'))}">${REFRESH_SVG}</button>`; }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.btn.icon');
    if (!b) return;
    b.classList.add('busy'); setTimeout(() => b.classList.remove('busy'), 800);     // 載入中轉一下
    if (b.id === 'rfx') route();
  });
  function downloadCsv(name, rows) {
    const csv = '﻿' + rows.map((r) => r.map((v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }

  async function viewResults() {
    const params = new URLSearchParams(location.hash.split('?')[1] || ''), z = lang === 'zh', X3 = window.RRQP_EXAM;
    // 2026-12-14：多一個「長期追蹤」（DMS 考題，依類別、組別、日期看多場）。2026-12-24：停在哪個分頁隔天也記得
    let tab = params.get('tab') || keep.get('r:tab', 1) || 'session';
    if (!['session', 'agent'].concat(X3 ? ['track'] : []).includes(tab)) tab = 'session';
    keep.set('r:tab', tab, 1);
    const TB = [['session', t('bySession')], ['agent', t('byAgent')]].concat(X3 ? [['track', z ? '長期追蹤' : 'Long-term']] : []);
    shell('results', `<div class="row"><h1>${esc(t('results'))}</h1><span class="spacer"></span>${refreshBtn()}<span id="rAct" class="inl"></span></div>
      <div class="tabs">${TB.map(([k, n]) => `<a class="tab ${tab === k ? 'on' : ''}" href="#/results?tab=${k}">${esc(n)}</a>`).join('')}</div>${me.isTL ? `<div class="small soft">${esc(t('tlListNote'))}</div>` : ''}
      <div id="rl" class="stack"><div class="card empty-state"><span class="spin"></span></div></div>`);
    UI.title(TB.find((y) => y[0] === tab)[1]);
    let d, x;
    try { [d, x] = await Promise.all([tab === 'track' ? { sessions: [], agents: [], rows: [] } : api('t_resultsIndex'), X3 ? api('x_resultsIndex') : { sessions: [], rows: [] }]); } catch (e) { loadError(e, $('#rl'), viewResults); return; }
    const box = $('#rl'); if (!box) return;
    if (X3) { X3.setReasons(x.reasons); X3.setErrs(x.errReasons); }
    if (tab === 'track') return trackView(box, x);
    const dash = '<span class="soft">—</span>', f = { cat: keep.get('r:cat', 1), q: keep.get('r:q') };
    if (tab === 'session') {
      const xCat = (id) => ((x.cats || []).find((c) => c.id === id) || {}).name || id;
      const ppl = (n, sub) => (n ? `<b class="bad">${n}</b>${z ? ' 人' : ''}` : sub ? '0' : dash);
      const rows = d.sessions.map((s) => ({ s, cat: '', href: '#/results/' + s.sessionId, type: esc(t('typeVariant')), start: s.startAt, title: L(s.title), sub: s.parentSession ? esc(t('makeupOf', { id: s.parentSession })) : '',
          avg: s.avg === null ? dash : `${r2(s.avg)} ${z ? '分' : 'pts'}`, coach: ppl(s.coaching, s.submitted), flag: dash }))
        .concat(x.sessions.map((s) => ({ s, cat: s.cat || 'none', href: '#/xresults/' + s.sessionId, type: `${esc(t('typeCases'))}・${X3.modeTxt(s)}`, start: s.startAt, title: s.title, sub: s.cat ? esc(xCat(s.cat)) : z ? '未分類' : 'Uncategorized',
          avg: s.mode === 'practice' ? `${z ? '答對率' : 'Correct'} ${X3.rateTxt(s.mcRate)}` : X3.pctTxt(s.avg), coach: s.mode === 'practice' ? dash : ppl(s.coaching, s.submitted), flag: ppl(s.flagged, s.submitted) })))
        .sort((p, q) => (q.start || 0) - (p.start || 0));
      if (!rows.length) { box.innerHTML = `<div class="card empty-state">${esc(t('noResults'))}</div>`; return; }
      const cats = (x.cats || []).filter((c) => x.sessions.some((s) => s.cat === c.id)), hasNone = x.sessions.some((s) => !s.cat);
      if (f.cat && !(f.cat === 'none' ? hasNone : cats.some((c) => c.id === f.cat))) f.cat = '';
      box.innerHTML = `<div class="fbar">${X3 ? `<select id="rC" aria-label="${z ? '類別' : 'Category'}"><option value="">${z ? '全部類別' : 'All categories'}</option>${cats.map((c) => `<option value="${esc(c.id)}" ${f.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}${hasNone ? `<option value="none" ${f.cat === 'none' ? 'selected' : ''}>${z ? '未分類' : 'Uncategorized'}</option>` : ''}</select>` : ''}
        <input type="search" id="rQ" placeholder="${z ? '搜尋編號或名稱' : 'Search ID or title'}" value="${esc(f.q)}"></div><div id="rT"></div><div class="small soft">${z ? `點整列開啟成績與分析。需輔導：${esc(t('coachTip', { a: d.coachLine, b: x.coachLine }))}。` : esc(t('coachTip', { a: d.coachLine, b: x.coachLine }))}</div>`;
      const draw = () => {
        const list = rows.filter((r) => (!f.cat || r.cat === f.cat) && (!f.q || `${r.s.sessionId} ${r.title}`.toLowerCase().includes(f.q.toLowerCase()))), last = keep.get('r:last');
        $('#rT').innerHTML = !list.length ? `<div class="card empty-state">${z ? '沒有符合的測驗' : 'No matching quizzes'}</div>` : `<div class="card scroll-x"><table class="list"><thead><tr><th>${esc(t('colSession'))}</th><th>${esc(t('colKind'))}</th><th>${esc(t('colStatus'))}</th><th>${esc(t('colSubmitted'))}</th><th>${z ? '平均' : 'Average'}</th><th>${esc(t('needCoach'))}</th><th>${esc(t('colFlag'))}</th></tr></thead><tbody>${
          list.map((r) => `<tr class="click ${r.s.sessionId === last ? 'seen' : ''}" data-id="${esc(r.s.sessionId)}" data-href="${esc(r.href)}"><td><b>${esc(r.s.sessionId)}</b> ${esc(r.title)}<div class="small soft">${r.sub ? r.sub + '・' : ''}${rangeH(r.s.startAt, r.s.endAt)}</div></td>
            <td>${r.type}</td><td>${sessChip(r.s.state)}</td><td class="nowrap">${r.s.submitted} / ${r.s.assigned}</td><td class="nowrap"><b>${r.avg}</b></td><td class="nowrap">${r.coach}</td><td class="nowrap">${r.flag}</td></tr>`).join('')}</tbody></table></div>`;
        $$('[data-href]', box).forEach((r) => r.addEventListener('click', () => { keep.set('r:last', r.dataset.id); location.hash = r.dataset.href; }));
      };
      if ($('#rC')) $('#rC').onchange = (e) => { f.cat = e.target.value; keep.set('r:cat', f.cat, 1); draw(); };
      $('#rQ').oninput = (e) => { f.q = e.target.value.trim(); keep.set('r:q', f.q); draw(); };
      return draw();
    }
    // 依專員：變化題＋DMS 考題（考試看百分比、練習看單選答對率）
    const xa = {};
    x.rows.filter((r) => r.status === 'submitted').forEach((r) => {
      const o = xa[r.email] || (xa[r.email] = { exam: [], prac: [], coaching: 0 });
      if (r.mode === 'practice') { if (r.mcRate !== null) o.prac.push(r.mcRate); } else if (r.pct !== null) { o.exam.push(r.pct); if (r.coaching) o.coaching++; }
    });
    const emails = [...new Set(d.agents.map((a) => a.email).concat(Object.keys(xa)))];
    const avg = (l) => (l.length ? l.reduce((n, v) => n + v, 0) / l.length : null);
    const list = emails.map((email) => ({ email, v2: d.agents.find((a) => a.email === email), x: xa[email] || { exam: [], prac: [], coaching: 0 } }))
      .sort((a, b) => (a.v2 ? a.v2.avg : 999) - (b.v2 ? b.v2.avg : 999) || (avg(a.x.exam) ?? 999) - (avg(b.x.exam) ?? 999));
    if (!list.length) { box.innerHTML = `<div class="card empty-state">${esc(t('noAgents'))}</div>`; return; }
    const times = (n) => (z ? `${n} 次・` : `${n}× · `), low = `<span class="chip warn">${esc(t('needCoach'))}</span>`;
    $('#rAct').innerHTML = `<button class="btn" type="button" id="aCsv">${z ? '匯出全部專員 CSV' : 'Export all agents (CSV)'}</button>`;
    box.innerHTML = `<div class="fbar"><input type="search" id="aQ" placeholder="${z ? '搜尋專員' : 'Search agent'}"><span class="small soft">${z ? 'CSV 每位專員每一場一列，可以作為訪談依據' : 'CSV: one row per agent per quiz'}</span></div>
      <div class="card scroll-x"><table class="list"><thead><tr><th>${esc(t('colAgent'))}</th><th>${esc(t('typeVariant'))}<br>${z ? '次數・平均' : 'count · average'}</th><th>${esc(t('typeCases'))}<br>${z ? '次數・平均' : 'count · average'}</th><th>${z ? 'DMS 練習<br>次數・答對率' : 'DMS practice<br>count · correct'}</th><th>${z ? '需輔導次數' : 'Needs coaching'}</th><th>${z ? '最近一次變化題' : 'Latest variant quiz'}</th></tr></thead><tbody>${
      list.map(({ email, v2: a, x: o }) => { const xe = avg(o.exam), xp = avg(o.prac); return `<tr class="click" data-email="${esc(email)}"><td title="${esc(email)}">${esc(email.split('@')[0])}</td>
        <td>${a ? `${times(a.taken)}<b>${r2(a.avg)}</b> ${a.avg < d.coachLine ? low : ''}` : dash}</td><td>${o.exam.length ? `${times(o.exam.length)}<b>${Math.round(xe * 10) / 10}</b> ${xe < x.coachLine ? low : ''}` : dash}</td>
        <td>${o.prac.length ? `${times(o.prac.length)}<b>${Math.round(xp * 100)}%</b>` : dash}</td><td>${((a && a.coaching) || 0) + o.coaching}</td><td>${a && a.last ? `${esc(L(a.last.title))}　<b>${r2(a.last.score)}</b>` : dash}</td></tr>`; }).join('')}</tbody></table></div>
      <div class="small soft">${z ? '點整列看這位專員的歷次成績。' : "Click a row to see the agent's history."}</div>`;
    $$('[data-email]', box).forEach((r) => r.addEventListener('click', () => { location.hash = '#/agent/' + encodeURIComponent(r.dataset.email); }));
    $('#aQ').oninput = (e) => { const q = e.target.value.trim().toLowerCase(); $$('[data-email]', box).forEach((r) => { r.hidden = !!q && !r.dataset.email.includes(q); }); };
    $('#aCsv').onclick = () => downloadCsv(`agents_results_${new Date().toISOString().slice(0, 10)}.csv`, agentCsv(d.rows, x.rows));
  }

  /**
   * 歷史成績・長期追蹤（2026-12-14 Chris）：DMS 考題測驗依類別、組別、日期範圍看多場——給講師、TL 每天看。
   * 只算已結束的測驗；考試看百分比分數、練習看答對率。缺考＝結束後沒交卷也沒標註；免考＝講師標註原因（請假、排休、離職…），不算進應考。
   * 2026-12-14b 改版：最新一場的指標卡（和前一場比）、交卷與缺考／到考率與平均兩張趨勢圖、每位專員的走勢小折線圖（最近 10 場）、
   *   近 3 次平均（最近 3 場有成績的測驗；未滿 3 次的不判斷高低，12-24b）、預設由低到高排、連續缺考、熱圖上色（100 綠、50–99 黃、低於 50 紅、免考藍）。
   * 2026-12-14c：類別有「固定題目」（例如晨練 Q1 真實退貨原因判斷、Q2 協議判斷）時，多各題正確率的指標卡、趨勢圖、每場欄位、每人「Qn 近 3 次」；
   *   依整份考卷的題目順序對應，題數和設定不一樣的那場標「題數不符」、不列入。
   * 資料來自 x_resultsIndex（公布成績、練習結束後的摘要），不另外讀。
   */
  function trackView(box, x) {
    const E = window.RRQP_EXAM, today = new Date(), LINE = x.coachLine;
    const ended = x.sessions.filter((s) => s.state !== 'open' && s.state !== 'scheduled');
    const used = (x.cats || []).filter((c) => ended.some((s) => s.cat === c.id));
    const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    // 記住篩選（2026-12-24）：類別、組別、排序隔天也記得；日期只在這個分頁記得（記住「到 12/23」隔天就看不到新的晨練）
    const kc = keep.get('t:cat', 1), okC = (id) => id === 'all' || (id === 'none' ? ended.some((s) => !s.cat) : used.some((c) => c.id === id));
    const F = { cat: okC(kc) ? (kc === 'all' ? '' : kc) : used.length ? used[0].id : '', grp: (x.groups || []).some((g) => g.id === keep.get('t:grp', 1)) ? keep.get('t:grp', 1) : '',
      from: keep.get('t:from') || ymd(new Date(today.getFullYear(), today.getMonth() - 2, 1)), to: keep.get('t:to'), sort: keep.get('t:sort', 1) || 'r3', desc: keep.get('t:desc', 1) === '1' };
    const saveF = () => { keep.set('t:cat', F.cat || 'all', 1); keep.set('t:grp', F.grp, 1); keep.set('t:sort', F.sort, 1); keep.set('t:desc', F.desc ? '1' : '', 1); keep.set('t:from', F.from); keep.set('t:to', F.to); };
    const day = (v, end) => (v ? new Date(v + (end ? 'T23:59:59' : 'T00:00:00')).getTime() : 0);
    const r1 = (n) => Math.round(n * 10) / 10;
    // 一格的分數：考試＝百分比分數、練習＝答對率（0–100）
    //   2026-12-24b：還沒公布、還有題目待批改的作答不算有成績（待批改的題目會先當 0 分，平均會偏低）
    const waitG = (s, r) => s.mode !== 'practice' && !s.released && r.status === 'submitted' && r.pending > 0;
    const cell = (s, r) => (s.mode === 'practice' ? (r.mcRate === null ? null : Math.round(r.mcRate * 100)) : r.pct === null || waitG(s, r) ? null : r1(r.pct));
    const waitN = {}, okPct = {};
    x.sessions.forEach((s) => { waitN[s.sessionId] = 0; okPct[s.sessionId] = []; });
    const sesOf = Object.fromEntries(x.sessions.map((s) => [s.sessionId, s]));
    x.rows.forEach((r) => { const s = sesOf[r.sessionId]; if (!s || r.status !== 'submitted') return; if (waitG(s, r)) waitN[s.sessionId]++; else if (r.pct !== null) okPct[s.sessionId].push(r.pct); });
    const sesVal = (s) => {
      if (s.mode === 'practice') return s.mcRate === null ? null : Math.round(s.mcRate * 100);
      if (!waitN[s.sessionId]) return s.avg === null ? null : r1(s.avg);
      const v = okPct[s.sessionId];
      return v.length ? r1(v.reduce((n, y) => n + y, 0) / v.length) : null;
    };
    const due = (s) => s.assigned - (s.excused || 0);
    const rateOf = (s) => (due(s) ? Math.round((s.submitted / due(s)) * 100) : null);
    const md = (ms) => { const d = new Date(ms); return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`; };
    const short = (e) => String(e).replace(/@.*/, '');
    const heat = (v) => (v === null ? '' : v >= 100 ? 'tk-g' : v >= 50 ? 'tk-y' : 'tk-r');
    // 錯誤註記（2026-12-22）：rows 的 notes＝[{ k, label, r, t }]；errTop＝原因依次數排序
    const errNm = (id) => { const it = (x.errReasons || []).find((y) => y.id === id); return it ? (lang === 'en' && it.en ? it.en : it.name) : id; };
    const errTop = (rows) => { const c = {}; rows.forEach((r) => (r && r.notes || []).forEach((n) => { c[n.r] = (c[n.r] || 0) + 1; })); return Object.entries(c).sort((a, b) => b[1] - a[1]); };
    // 建議立案（2026-12-18；12-23d 起類別看 RRACT 路徑設定，不只晨練）：講師才有；名單用這裡的成績即時算，排除 RRACT 進行中的人
    const LTS = { data: null, err: '', busy: false, open: false, cur: '', mode: '', checked: new Set() };
    const ltLoad = async () => {
      LTS.busy = true; LTS.err = '';
      try { LTS.data = await api('x_ltLoad'); } catch (e) { LTS.err = e.message; }
      LTS.busy = false;
      if (box.isConnected) { draw(); ltDrawer(); }
    };

    // 小折線圖：values 裡 null（缺考、免考、沒指派）斷開，不連過去
    function spark(vals, color) {
      const W = 64, H = 18, n = vals.length;
      if (!vals.some((v) => v !== null)) return '<span class="soft">-</span>';
      const px = (i) => (n === 1 ? W / 2 : 2 + (i * (W - 4)) / (n - 1)), py = (v) => H - 2 - (Math.max(0, Math.min(100, v)) / 100) * (H - 4);
      const segs = [];
      let cur = [];
      vals.forEach((v, i) => { if (v === null) { if (cur.length) segs.push(cur); cur = []; } else cur.push(`${px(i).toFixed(1)},${py(v).toFixed(1)}`); });
      if (cur.length) segs.push(cur);
      return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="vertical-align:middle">${segs.map((sg) => sg.length === 1
        ? `<circle cx="${sg[0].split(',')[0]}" cy="${sg[0].split(',')[1]}" r="1.6" fill="${color}"/>` : `<polyline points="${sg.join(' ')}" fill="none" stroke="${color}" stroke-width="1.5"/>`).join('')}</svg>`;
    }
    // 趨勢圖：交卷＋缺考的堆疊長條；到考率、平均兩條線（0–100）
    function barChart(ss) {
      const W = 640, H = 110, n = ss.length, top = Math.max(1, ...ss.map((s) => s.submitted + (s.missed || 0)));
      const bw = Math.max(4, Math.min(28, (W - 20) / n - 4)), step = (W - 20) / n;
      return `<svg viewBox="0 0 ${W} ${H + 16}" width="100%" class="tk-chart">${ss.map((s, i) => {
        const x0 = 10 + i * step + (step - bw) / 2, hs = (s.submitted / top) * H, hm = ((s.missed || 0) / top) * H;
        return `<g><title>${esc(md(s.startAt))} ${esc(s.sessionId)}：交卷 ${s.submitted}、缺考 ${s.missed || 0}</title><rect x="${x0}" y="${H - hs}" width="${bw}" height="${hs}" fill="#85B7EB"/>
          <rect x="${x0}" y="${H - hs - hm}" width="${bw}" height="${hm}" fill="#EF9F27"/></g>`;
      }).join('')}<text x="10" y="${H + 13}" class="tk-ax">${md(ss[0].startAt)}</text><text x="${W - 10}" y="${H + 13}" class="tk-ax" text-anchor="end">${md(ss[n - 1].startAt)}</text></svg>`;
    }
    function lineChart(ss, series) {
      const W = 640, H = 110, n = ss.length;
      const px = (i) => (n === 1 ? W / 2 : 14 + (i * (W - 50)) / (n - 1)), py = (v) => 14 + (1 - v / 100) * (H - 20);
      const line = (vals, color) => {
        const pts = vals.map((v, i) => (v === null ? null : `${px(i).toFixed(1)},${py(v).toFixed(1)}`)).filter(Boolean);
        return pts.length > 1 ? `<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="2"/>` : pts.map((p) => `<circle cx="${p.split(',')[0]}" cy="${p.split(',')[1]}" r="3" fill="${color}"/>`).join('');
      };
      const grid = [50, 100].map((v) => `<line x1="10" x2="${W - 10}" y1="${py(v)}" y2="${py(v)}" stroke="var(--line)" stroke-dasharray="3 3"/><text x="${W - 10}" y="${py(v) - 3}" class="tk-ax" text-anchor="end">${v}</text>`).join('');
      return `<svg viewBox="0 0 ${W} ${H + 16}" width="100%" class="tk-chart">${grid}${series.map((x) => line(x.vals, x.color)).join('')}
        <text x="10" y="${H + 13}" class="tk-ax">${md(ss[0].startAt)}</text><text x="${W - 10}" y="${H + 13}" class="tk-ax" text-anchor="end">${md(ss[n - 1].startAt)}</text></svg>`;
    }

    /**
     * 建議立案名單（2026-12-18，Kevin 定案版）：近 n 次有效考試平均 < 達標分數、沒有進行中的測驗改善單（2026-12-23b：22e 改成每次都未達標，講師確認後改回看平均）
     *   有效＝交卷且有分數、沒被排除；n 和達標分數讀 RRACT 路線設定（12-23d：依專員的單位和這個類別，各自用自己的路徑；沒有適用路徑的人列在 none）
     *   重新評估：RRACT 已改善／轉處置結案 → 結案日之後累積 n 次新的；不立案、RRACT 終止 → 之後有一次新考試就重新評估
     *   不看上方的組別、日期篩選（用這個類別所有已結束的測驗）
     */
    function ltCalc(cat) {
      const D = LTS.data;
      if (!D || !D.linked) return null;
      const R = Object.fromEntries((D.routes || []).map((r) => [r.key, r]));
      if (!Object.values(R).some((r) => DB().catHit(r, cat.id, cat.name))) return null;
      const all = ended.filter((s) => s.cat === cat.id).sort((a, b) => a.startAt - b.startAt);
      const ids = new Set(all.map((s) => s.sessionId)), byS = {};
      x.rows.filter((r) => ids.has(r.sessionId)).forEach((r) => { (byS[r.sessionId] = byS[r.sessionId] || {})[r.email] = r; });
      const QS = cat.qs || [];
      const openBy = {}, closedAt = {}, cancelAt = {}, pendBy = {};
      (D.cases || []).forEach((c) => (c.members || []).forEach((e) => {
        if (c.status === 'open') openBy[e] = c.id;
        else if (LT_RET[c.result]) closedAt[e] = Math.max(closedAt[e] || 0, c.closedAt || 0);
        else cancelAt[e] = Math.max(cancelAt[e] || 0, c.closedAt || 0);
      }));
      (D.pending || []).forEach((i) => { (pendBy[i.email] = pendBy[i.email] || []).push(i); });
      const emails = [...new Set(x.rows.filter((r) => ids.has(r.sessionId)).map((r) => r.email))];
      const out = { rules: [], openBy, todo: [], pending: [], open: [], none: [] };
      emails.forEach((email) => {
        const rt = R[DB().quizRoute(R, (D.units || {})[email] || '', cat.id, cat.name)];
        if (!rt) { out.none.push(email); return; }
        if (!out.rules.includes(rt)) out.rules.push(rt);
        const n = rt.n || 3, target = rt.target;
        const log = (D.decisions || {})[email] || [];
        const excl = new Set(log.filter((d) => d.act === 'exclude').flatMap((d) => d.sessions || []));
        const rejAt = Math.max(0, cancelAt[email] || 0, ...log.filter((d) => d.act === 'reject').map((d) => d.at));
        const since = closedAt[email] || 0;
        const hist = all.filter((s) => s.startAt > since).map((s) => {
          const r = (byS[s.sessionId] || {})[email];
          if (!r) return null;
          if (r.status !== 'submitted') return { s, kind: r.absence ? 'abs' : 'miss', r };
          const v = cell(s, r);
          if (v === null) return null;
          const q = QS.length && (s.qrates || []).length === QS.length ? QS.map((_, k) => { const y = (r.qv || [])[k]; return y === null || y === undefined ? null : Math.round(y * 100); }) : [];
          return { s, kind: excl.has(s.sessionId) ? 'ex' : 'v', v, q, r };
        }).filter(Boolean);
        const valid = hist.filter((h) => h.kind === 'v');
        if (valid.length < n) return;
        if (rejAt && !valid.some((h) => h.s.startAt > rejAt)) return;
        const lastN = valid.slice(-n), mean = lastN.reduce((a, h) => a + h.v, 0) / n, avg = r1(mean);   // mean 判斷用、avg 顯示和排序用（四捨五入）
        if (mean >= target) return;
        const qavg = QS.map((_, k) => { const v = lastN.map((h) => h.q[k]).filter((y) => y !== null && y !== undefined); return v.length ? Math.round(v.reduce((a, y) => a + y, 0) / v.length) : null; });
        const from = lastN[0].s.startAt;
        const item = { email, n, target, avg, lastN, qavg, recent: hist.filter((h) => h.s.startAt >= from || h.kind === 'ex').slice(-(n + 4)).reverse(), log };
        if (openBy[email]) out.open.push(Object.assign(item, { caseId: openBy[email] }));
        else if (pendBy[email]) out.pending.push(Object.assign(item, { intakes: pendBy[email] }));
        else out.todo.push(item);
      });
      const byAvg = (a, b) => a.avg - b.avg || a.email.localeCompare(b.email);
      out.todo.sort(byAvg); out.pending.sort(byAvg);
      return out;
    }
    const LT_REJ = [['coached', '已在其他管道輔導'], ['moved', '專員離職或調職'], ['data', '成績有問題（系統或題目）'], ['other', '其他']];
    const LT_EXC = [['sys', '系統或題目問題'], ['state', '專員當天狀況（例如中途斷線）'], ['notfor', '不該發給這位專員'], ['other', '其他']];
    const LT_NAME = Object.fromEntries(LT_REJ.concat(LT_EXC));
    const ltUrl = (sid, email) => `${location.origin}${location.pathname}#/xsession/${encodeURIComponent(sid)}?view=grade&by=a&agent=${encodeURIComponent(email)}`;
    // 近 3 次低於門檻的名單（2026-12-24b）：跟著上面的類別、組別、日期篩選；未滿 3 次的另外列、不判斷高低
    const LOW = { open: false, list: [] };
    function lowDrawer() {
      let el = document.getElementById('lowDrawer');
      if (!LOW.open || !box.isConnected) { if (el) el.remove(); return; }
      if (!el) { el = document.createElement('aside'); el.id = 'lowDrawer'; el.className = 'lt-drawer'; document.body.appendChild(el); }
      const low = LOW.list.filter((p) => p.n >= 3 && p.r3 < LINE), few = LOW.list.filter((p) => p.n < 3);
      const item = (p, red) => `<div class="lt-item"><div class="lt-top" style="cursor:default"><a href="#/agent/${encodeURIComponent(p.email)}" class="lt-who">${esc(short(p.email))}</a>
          <span class="spacer"></span><span class="small soft">${p.n ? '平均' : '還沒有成績'}</span>${p.n ? `<b class="${red ? 'bad' : ''}">${p.r3}</b>` : ''}</div>
        ${p.last3.length ? `<div class="small soft">${p.last3.slice().reverse().map((c) => `${esc(md(c.s.startAt))} <a href="#/xresults/${esc(c.s.sessionId)}" title="${esc(c.s.sessionId + ' ' + c.s.title)}">${c.v}</a>`).join('　')}</div>` : ''}</div>`;
      el.innerHTML = `<div class="lt-head"><h2>近 3 次低於 ${LINE}</h2><span class="chip">${low.length} 人</span><span class="spacer"></span><button class="btn sm" type="button" data-lowc>關閉</button></div>
        <div class="small soft" style="padding:0 16px 8px">最近 3 場有成績的測驗平均低於 ${LINE}。缺考、免考、待批改的不算；依上方篩選的類別、組別和日期。</div>
        <div class="lt-body">${low.length ? low.map((p) => item(p, true)).join('') : '<div class="empty-state small">目前沒有低於門檻的專員</div>'}
          ${few.length ? `<div class="small muted" style="margin:16px 0 6px">未滿 3 次，先不計入 ${few.length} 人</div>${few.map((p) => item(p)).join('')}` : ''}</div>`;
      el.querySelector('[data-lowc]').onclick = () => { LOW.open = false; lowDrawer(); };
    }
    // 右邊滑出的面板：名單和決定（不擋住下面的表格，可以邊看邊決定）
    function ltDrawer() {
      let el = document.getElementById('ltDrawer');
      if (!LTS.open || !box.isConnected) { if (el) el.remove(); return; }
      const cat = (x.cats || []).find((c) => c.id === F.cat);
      const lt = cat ? ltCalc(cat) : null;
      if (!lt) { LTS.open = false; if (el) el.remove(); return; }
      if (!el) { el = document.createElement('aside'); el.id = 'ltDrawer'; el.className = 'lt-drawer'; document.body.appendChild(el); }
      const QS = cat.qs || [];
      const histRow = (p, h, pick) => {
        const d = md(h.s.startAt);
        if (h.kind === 'abs') return `<div class="lt-h soft"><span class="lt-cb"></span><span class="lt-d">${esc(d)}</span><span>—</span><span>免考：${esc(window.RRQP_EXAM ? window.RRQP_EXAM.absTxt(h.r.absence) : '')}</span></div>`;
        if (h.kind === 'miss') return `<div class="lt-h soft"><span class="lt-cb"></span><span class="lt-d">${esc(d)}</span><span>—</span><span style="color:var(--err)">缺考</span></div>`;
        const qt = h.q.map((v, k) => (v === null ? '' : `Q${k + 1} ${v}%`)).filter(Boolean).join(' · ');
        return `<div class="lt-h ${h.kind === 'ex' ? 'lt-ex' : ''}">${pick && h.kind === 'v' ? `<input type="checkbox" data-ltx="${esc(h.s.sessionId)}" ${LTS.checked.has(h.s.sessionId) ? 'checked' : ''}>` : '<span class="lt-cb"></span>'}
          <span class="lt-d">${esc(d)}</span><b>${h.v}</b><span class="small soft">${esc(qt)}${qt ? ' · ' : ''}<a href="${esc(ltUrl(h.s.sessionId, p.email))}" target="_blank" rel="noopener">查看作答</a>${h.kind === 'ex' ? ' · 已排除' : ''}${cat.note && (h.r.notes || []).length ? `<br><span style="color:var(--info)">${h.r.notes.map((n) => esc(errNm(n.r))).join('、')}</span>` : ''}</span></div>`;
      };
      // 錯誤註記（2026-12-22）：近 n 次的錯誤主因合計
      const ltErr = (p) => { if (!cat.note) return ''; const e = errTop(p.lastN.map((h) => h.r)); return `<div class="lt-err small"><b>近 ${p.lastN.length} 次錯誤主因</b>　${e.length ? e.map(([r, c]) => `${esc(errNm(r))} ${c} 次`).join('、') : '<span class="soft">講師還沒註記</span>'}</div>`; };
      const lastDec = (p) => { const d = p.log.filter((y) => y.act !== 'apply').slice(-1)[0]; return d ? `<div class="small soft">上次：${esc(md(d.at))} ${esc(short(d.by))} ${d.act === 'reject' ? '不立案' : '排除'}（${esc(LT_NAME[d.reason] || d.reason)}${d.remark ? '：' + esc(d.remark) : ''}）</div>` : ''; };
      const form = (p, pend) => {
        if (LTS.cur !== p.email) return '';
        const reasons = LTS.mode === 'reject' ? LT_REJ : LTS.mode === 'exclude' ? LT_EXC : null;
        return `<div class="lt-act">
          <div class="opts" style="padding:0">${[['apply', '確認立案'], ['reject', '不立案']].concat(pend ? [] : [['exclude', '排除勾選的考試並重算']]).map(([k, n]) => `<label><input type="radio" name="ltm" value="${k}" ${LTS.mode === k ? 'checked' : ''}> ${n}</label>`).join('')}</div>
          ${reasons ? `<div class="lt-form"><select class="ed-in" id="ltR" aria-label="原因"><option value="">選原因</option>${reasons.map(([k, nm]) => `<option value="${k}">${esc(nm)}</option>`).join('')}</select>
            <input class="ed-in" id="ltRm" placeholder="Remark（原因選「其他」必填）" maxlength="500">${LTS.mode === 'exclude' ? '<div class="small soft">在上面勾選要排除的考試</div>' : ''}${pend && LTS.mode === 'reject' ? '<div class="small soft">已送出的申請會一起失效，RRACT 那邊就不能建立</div>' : ''}</div>` : ''}
          ${LTS.mode ? `<div class="row" style="justify-content:flex-end;gap:6px"><span class="small" id="ltErr" style="color:var(--err)"></span><button class="btn sm brand" data-ltgo type="button">確認</button></div>` : ''}</div>`;
      };
      const card = (p, pend) => `<div class="lt-item ${LTS.cur === p.email ? 'on' : ''}">
        <div class="lt-top" data-ltp="${esc(p.email)}"><a href="#/agent/${encodeURIComponent(p.email)}" class="lt-who">${esc(short(p.email))}</a>
          <span class="small soft">${p.lastN.map((h) => h.v).join('、')}</span><span class="spacer"></span><span class="small soft">平均</span><b style="color:var(--err)">${p.avg}</b></div>
        ${pend ? `<div class="small">已送出申請，還沒開單（按「確認立案」直接開單，或到 RRACT ${p.intakes.map((i) => `<a href="${esc(LTS.data.url)}#/intake/${esc(i.id)}" target="_blank" rel="noopener">確認畫面</a>`).join('、')}按「建立」）</div>` : ''}
        ${LTS.cur === p.email ? `<div class="lt-hist">${p.recent.map((h) => histRow(p, h, LTS.mode === 'exclude')).join('')}</div>${ltErr(p)}${lastDec(p)}` : ''}
        ${form(p, pend)}</div>`;
      el.innerHTML = `<div class="lt-head"><h2>建議立案</h2><span class="chip">待決定 ${lt.todo.length}</span><span class="spacer"></span><button class="btn sm" type="button" data-ltc>關閉</button></div>
        <div class="small soft" style="padding:0 16px 8px">${lt.rules.map((r) => `${esc(L(r.name))}：近 ${r.n} 次有效考試平均 &lt; ${r.target}`).join('；') || '這個類別目前沒有適用的專員'}。已排除有進行中改善單的人。點專員看作答紀錄並決定。</div>
        <div class="lt-body">${lt.todo.length ? lt.todo.map((p) => card(p, false)).join('') : '<div class="empty-state small">目前沒有待決定的專員</div>'}
          ${lt.pending.length ? `<div class="small muted" style="margin:12px 0 6px">已送出申請、還沒開單 ${lt.pending.length} 人</div>${lt.pending.map((p) => card(p, true)).join('')}` : ''}
          ${lt.open.length ? `<div class="small soft" style="margin-top:12px">不列入：進行中 ${lt.open.length} 人（${lt.open.map((p) => `${esc(short(p.email))} <a href="${esc(LTS.data.url)}#/case/${esc(p.caseId)}" target="_blank" rel="noopener">${esc(p.caseId)}</a>`).join('、')}）</div>` : ''}
          ${lt.none.length ? `<div class="small soft" style="margin-top:12px">沒有適用的 RRACT 路徑 ${lt.none.length} 人（${lt.none.map((e) => `${esc(short(e))}${(LTS.data.units || {})[e] === undefined ? ' 不在 RRACT 名單' : ''}`).join('、')}）。請到 RRACT 檢查使用者名單，或路徑設定的「適用單位」「測驗類別」。</div>` : ''}</div>`;
      el.querySelector('[data-ltc]').onclick = () => { LTS.open = false; ltDrawer(); };
      el.querySelectorAll('[data-ltp]').forEach((h) => h.addEventListener('click', (e) => {
        if (e.target.closest('a')) return;
        const em = h.dataset.ltp; LTS.cur = LTS.cur === em ? '' : em; LTS.mode = ''; LTS.checked = new Set(); ltDrawer();
      }));
      el.querySelectorAll('input[name=ltm]').forEach((b) => b.addEventListener('change', () => { LTS.mode = b.value; ltDrawer(); }));
      el.querySelectorAll('[data-ltx]').forEach((c) => c.addEventListener('change', () => { if (c.checked) LTS.checked.add(c.dataset.ltx); else LTS.checked.delete(c.dataset.ltx); }));
      const go = el.querySelector('[data-ltgo]');
      if (go) go.onclick = async () => {
        const p = lt.todo.concat(lt.pending).find((y) => y.email === LTS.cur);
        if (!p) return;
        const pend = !!p.intakes, err = el.querySelector('#ltErr');
        const reason = (el.querySelector('#ltR') || {}).value || '', remark = ((el.querySelector('#ltRm') || {}).value || '').trim();
        if (LTS.mode !== 'apply' && !reason) { err.textContent = '請選原因'; return; }
        if (LTS.mode !== 'apply' && reason === 'other' && !remark) { err.textContent = '原因選「其他」要寫 Remark'; return; }
        if (LTS.mode === 'exclude' && !LTS.checked.size) { err.textContent = '請勾選要排除的考試'; return; }
        if (LTS.mode === 'apply') {
          const ok = await modal(`<h2>在 RRACT 開測驗改善單</h2><div><b>${esc(short(p.email))}</b> · 近 ${p.n} 次平均未達標（${p.lastN.map((h) => h.v).join('、')}），平均 ${p.avg}</div>
            <div class="small muted">按「確認立案」就直接在 RRACT 開單，你是啟案人，單會直接進第 2 站。開單前會再檢查這位專員有沒有進行中的單、在不在 RRACT 名單、每一站找不找得到處理人，有問題會在這裡顯示原因，不會開單。</div>
            <div class="row" style="justify-content:flex-end"><button class="btn" data-close="">取消</button><button class="btn primary" data-close="ok">確認立案</button></div>`);
          if (ok !== 'ok') return;
        }
        go.disabled = true;
        try {
          const r = await api('x_ltDecide', { email: p.email, act: LTS.mode, reason, remark, sessions: [...LTS.checked],
            voidIntakes: pend ? p.intakes.map((i) => i.id) : [],
            intake: LTS.mode === 'apply' ? { cat: cat.id, catName: cat.name, target: p.target, n: p.n, avg: p.avg, qavg: p.qavg,
              scores: p.lastN.map((h) => ({ sid: h.s.sessionId, at: h.s.startAt, v: h.v, url: ltUrl(h.s.sessionId, p.email) })) } : null });
          toast(LTS.mode === 'apply' ? `已在 RRACT 開單 ${r.caseId}${r.next && r.next.length ? '，第 2 站：' + r.next.join('、') : ''}` : LTS.mode === 'reject' ? '已記錄不立案' : '已排除並重算');
          LTS.cur = ''; LTS.mode = ''; LTS.checked = new Set();
          await ltLoad();
        } catch (e) { err.textContent = e.message; go.disabled = false; }
      };
    }
    const LT_RET = { improved: 1, disposed: 1 };
    window.addEventListener('hashchange', () => { ['ltDrawer', 'lowDrawer'].forEach((k) => { const d = document.getElementById(k); if (d) d.remove(); }); }, { once: true });

    const draw = () => {
      const ss = ended.filter((s) => (F.cat === 'none' ? !s.cat : !F.cat || s.cat === F.cat) && (!F.grp || (s.groups || []).includes(F.grp))
        && (!F.from || s.startAt >= day(F.from)) && (!F.to || s.startAt <= day(F.to, true))).sort((a, b) => a.startAt - b.startAt);
      const ids = new Set(ss.map((s) => s.sessionId)), byS = {};
      x.rows.filter((r) => ids.has(r.sessionId)).forEach((r) => { (byS[r.sessionId] = byS[r.sessionId] || {})[r.email] = r; });
      const emails = [...new Set(x.rows.filter((r) => ids.has(r.sessionId)).map((r) => r.email))];
      // 固定題目（2026-12-14c，例如晨練的 Q1 真實退貨原因判斷、Q2 協議判斷）：依題目順序對應；題數和設定不一樣的那場不算
      const catObj = (x.cats || []).find((c) => c.id === F.cat), QS = catObj && catObj.qs && catObj.qs.length ? catObj.qs : [];
      const qOk = (s) => QS.length > 0 && (s.qrates || []).length === QS.length;
      const errOn = !!(catObj && catObj.note);
      const qPct = (v) => (v === null || v === undefined ? null : Math.round(v * 100));
      const QC = ['#7F77DD', '#1D9E75', '#D4537E', '#BA7517'];
      // 每位專員：每場的格子＋近 3 次、平均、到考率、缺考、連續缺考
      const people = emails.map((email) => {
        const cells = ss.map((s) => { const r = (byS[s.sessionId] || {})[email]; return { s, r, v: r && r.status === 'submitted' ? cell(s, r) : null }; });
        const asg = cells.filter((c) => c.r), exc = asg.filter((c) => c.r.status !== 'submitted' && c.r.absence), sub = asg.filter((c) => c.r.status === 'submitted');
        const missed = asg.filter((c) => c.r.status !== 'submitted' && !c.r.absence);
        const vals = sub.map((c) => c.v).filter((v) => v !== null), last3 = vals.slice(-3), dueN = asg.length - exc.length;
        // 連續缺考：從最新一場往回數；免考、沒指派的跳過（不算也不中斷）
        let streak = 0;
        for (let i = cells.length - 1; i >= 0; i--) {
          const c = cells[i];
          if (!c.r || (c.r.status !== 'submitted' && c.r.absence)) continue;
          if (c.r.status === 'submitted') break;
          streak++;
        }
        return { email, cells, last3: sub.filter((c) => c.v !== null).slice(-3), r3: last3.length ? r1(last3.reduce((n, v) => n + v, 0) / last3.length) : null,
          avg: vals.length ? r1(vals.reduce((n, v) => n + v, 0) / vals.length) : null, n: vals.length, due: dueN, sub: sub.length,
          rate: dueN ? Math.round((sub.length / dueN) * 100) : null, miss: missed.length, streak, line: cells.slice(-10).map((c) => c.v),
          errs: errTop(sub.map((c) => c.r)),      // 錯誤註記（2026-12-22）：這段期間次數最多的原因
          // 各固定題目的近 3 次（有交卷、題數相符的場次）
          q3: QS.map((_, k) => { const v = sub.filter((c) => qOk(c.s)).map((c) => (c.r.qv || [])[k]).filter((n) => n !== null && n !== undefined).slice(-3);
            return v.length ? Math.round((v.reduce((n, y) => n + y, 0) / v.length) * 100) : null; }) };
      });
      const key = { r3: (p) => p.r3 ?? 999, avg: (p) => p.avg ?? 999, rate: (p) => p.rate ?? 999, miss: (p) => p.miss, streak: (p) => p.streak };
      QS.forEach((_, k) => { key['q' + k] = (p) => p.q3[k] ?? 999; });
      if (!key[F.sort]) F.sort = 'r3';
      people.sort((a, b) => (key[F.sort](a) - key[F.sort](b)) * (F.desc ? -1 : 1) || a.email.localeCompare(b.email));
      // 最新一場的指標，和前一場比
      const last = ss[ss.length - 1], prev = ss[ss.length - 2];
      const delta = (p, q, u = '') => (p === null || q === null || q === undefined ? '' : p === q ? '和前一場一樣' : `<span class="${p - q > 0 ? 'up' : 'bad'}">比前一場 ${p - q > 0 ? '+' : ''}${r1(p - q)}${u}</span>`);
      // 近 3 次：有成績的要滿 3 次才判斷高低
      const isLow = (p) => p.n >= 3 && p.r3 < LINE, low = people.filter(isLow).length;
      LOW.list = people.slice().sort((p, q) => (p.r3 ?? 999) - (q.r3 ?? 999) || p.email.localeCompare(q.email));
      const ltMay = !!(me && me.isTeacher && catObj);
      if (ltMay && !LTS.data && !LTS.busy && !LTS.err) ltLoad();
      // 晨練一定有；其他類別要有 RRACT 路徑用到才出現
      const ltOn = ltMay && (/晨練/.test(catObj.name || '') || !!(LTS.data && LTS.data.linked && (LTS.data.routes || []).some((r) => DB().catHit(r, catObj.id, catObj.name))));
      const lt = ltOn ? ltCalc(catObj) : null;
      const ltCard = !ltOn ? null : LTS.busy || (!LTS.data && !LTS.err) ? ['建議立案', '…', '讀取 RRACT 中']
        : LTS.err ? ['建議立案', '—', `<a href="#" data-lt="reload" title="${esc(LTS.err)}">讀取失敗，重新讀取</a>`]
        : !LTS.data.linked ? ['建議立案', '—', `<a href="#" data-lt="login" title="${esc(LTS.data.err || '第一次使用要登入 RRACT（同一個公司帳號）')}">登入 RRACT</a>`]
        : !lt ? ['建議立案', '—', '<span title="RRACT 沒有適用這個類別的測驗改善路徑">RRACT 沒有適用的路徑</span>']
        : ['建議立案', `${lt.todo.length} 人`, `<a href="#" data-lt="open" title="${lt.rules.length === 1 ? `近 ${lt.rules[0].n} 次平均低於 ${lt.rules[0].target}` : `${lt.rules.length} 條路徑`}">${lt.todo.length ? '查看並決定' : '查看名單'}</a>`, lt.todo.length > 0];
      const ltOpenOf = lt ? lt.openBy : {};
      // 12-24b：卡片分兩組——最新一場（和前一場比）、專員狀況；區間標題讓人看得出哪些是單場、哪些是整段期間
      const dY = (ms) => { const d = new Date(ms); return `${d.getFullYear()}/${md(ms)}`; };
      const spanTxt = !last ? '' : `${dY(ss[0].startAt)}${ss.length > 1 ? ` – ${dY(last.startAt)}` : ''}，共 ${ss.length} 場`;
      const secH = (t, d) => `<div class="tk-sec"><h2>${t}</h2><span class="small soft">${d}</span></div>`;
      const cards1 = !last ? [] : [['交卷／應考', `${last.submitted} / ${due(last)}`, `缺考 ${last.missed ? `<b class="bad">${last.missed}</b>` : 0}${prev ? `，前一場 ${prev.missed || 0}` : ''}`],
        ['到考率', rateOf(last) === null ? '—' : rateOf(last) + '%', prev ? delta(rateOf(last), rateOf(prev), '%') : ''], ['平均', sesVal(last) === null ? '—' : sesVal(last), waitN[last.sessionId] ? `${waitN[last.sessionId]} 份待批改，未計入` : prev ? delta(sesVal(last), sesVal(prev)) : ''],
        ...QS.map((q, k) => { const qs = ss.filter(qOk), a = qs[qs.length - 1], bq = qs[qs.length - 2], va = a ? qPct(a.qrates[k]) : null, vb = bq ? qPct(bq.qrates[k]) : null;
          return [`Q${k + 1} ${esc(q)}`, va === null ? '—' : va + '%', a && a !== last ? '最新一場題數不符，這是之前的' : bq ? delta(va, vb, '%') : '']; })];
      const cards2 = [[`近 3 次低於 ${LINE}`, `${low} 人`, '<a href="#" data-low>查看名單</a>', low > 0], ltCard].filter(Boolean);
      const kpi = !last ? '' : `<div class="tk-two" style="--cols:minmax(0,${cards1.length}fr) minmax(0,${cards2.length}fr)">
        <div>${secH('最新一場', `${dt(last.startAt)}　<a href="#/xresults/${esc(last.sessionId)}">${esc(last.sessionId)} ${esc(last.title)}</a>${prev ? `　和前一場 ${md(prev.startAt)} ${esc(prev.sessionId)} 比較` : ''}`)}${UI.kpis(cards1)}</div>
        <div>${secH('需要留意的專員', '')}${UI.kpis(cards2)}</div></div>`;
      const th = (k, n) => `<th class="click nowrap" data-sort="${k}">${n}${F.sort === k ? (F.desc ? ' ↓' : ' ↑') : ''}</th>`;
      const cellHtml = (c) => {
        if (!c.r) return '<td class="soft s" title="沒有指派">·</td>';
        if (c.r.status === 'submitted') return `<td class="s ${heat(c.v)}" title="${esc(c.s.sessionId + ' ' + c.s.title)}">${c.v === null ? (waitG(c.s, c.r) ? '<span class="small soft">待批改</span>' : '-') : c.v}${c.s.mode !== 'practice' && !c.s.released ? '*' : ''}</td>`;
        if (c.r.absence) return `<td class="s tk-l" title="${esc(c.r.absence.note || '')}">${esc(E.absTxt(c.r.absence))}</td>`;
        return '<td class="s tk-m">缺考</td>';
      };
      const w3 = (p) => (ltOpenOf[p.email] ? `<a class="chip info" href="${esc(LTS.data.url)}#/case/${esc(ltOpenOf[p.email])}" target="_blank" rel="noopener" title="${esc(ltOpenOf[p.email])}">改善中</a>` : p.n < 3 ? '<span class="small soft">未滿 3 次</span>' : '');
      const num = (p, v, u) => (v === null ? '—' : p.n >= 3 && v < LINE ? `<b class="bad">${v}${u || ''}</b>` : v + (u || ''));
      const sw = (c, n) => `<span class="inl" style="gap:4px"><span class="tk-dot ${c}" style="margin:0"></span>${n}</span>`;
      box.innerHTML = `<div class="fbar"><select id="tkC" aria-label="類別">${used.map((c) => `<option value="${esc(c.id)}" ${F.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}${ended.some((s) => !s.cat) ? `<option value="none" ${F.cat === 'none' ? 'selected' : ''}>未分類</option>` : ''}<option value="" ${F.cat ? '' : 'selected'}>全部類別</option></select>
          <select id="tkG" aria-label="組別"><option value="">全部組別</option>${(x.groups || []).map((g) => `<option value="${esc(g.id)}" ${F.grp === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
          <span class="small soft" title="依測驗的開放時間篩選；趨勢圖、每位專員、每一場都只看這段期間">查詢區間</span><input type="date" id="tkF" aria-label="開始日期" value="${esc(F.from)}"><span>到</span><input type="date" id="tkT" aria-label="結束日期" value="${esc(F.to)}">${last ? `<span class="small soft">共 ${ss.length} 場</span>` : ''}</div>
        ${!ss.length ? '<div class="card empty-state">這個範圍沒有已結束的測驗</div>' : `${kpi}
        ${secH('區間趨勢', `${spanTxt}，圖上一個點是一場`)}
        <div class="tk-charts">
          <div class="card pad"><b>交卷與缺考</b>${barChart(ss)}<div class="small soft"><span class="tk-dot" style="background:#85B7EB"></span>交卷　<span class="tk-dot" style="background:#EF9F27"></span>缺考（免考不算）</div></div>
          <div class="card pad"><b>到考率與平均</b>${lineChart(ss, [{ vals: ss.map(rateOf), color: '#378ADD' }, { vals: ss.map(sesVal), color: '#C2410C' }])}<div class="small soft"><span class="tk-dot" style="background:#378ADD"></span>到考率　<span class="tk-dot" style="background:#C2410C"></span>平均</div></div>
          ${QS.length ? `<div class="card pad"><b>${QS.map((_, k) => 'Q' + (k + 1)).join('／')} 正確率</b>${lineChart(ss, QS.map((_, k) => ({ vals: ss.map((s) => (qOk(s) ? qPct(s.qrates[k]) : null)), color: QC[k % QC.length] })))}
            <div class="small soft">${QS.map((q, k) => `<span class="tk-dot" style="background:${QC[k % QC.length]}"></span>Q${k + 1} ${esc(q)}`).join('　')}</div></div>` : ''}
        </div>
        <div class="row"><h2>每位專員</h2><span class="small soft">區間內 ${ss.length} 場</span><span class="spacer"></span><span class="small soft inl" style="gap:14px">${sw('tk-g', '100')}${sw('tk-y', '50–99')}${sw('tk-r', '低於 50')}${sw('tk-l', '免考')}<span><b class="bad">缺考</b></span><span>· 沒有指派</span><span>* 尚未公布</span></span></div>
        <div class="small soft">預設依近 3 次由低到高，點欄位標題可以換排序。走勢是最近 10 場，缺考和免考會斷開。往右捲動看更多場次時，專員欄固定在左邊。</div>
        <div class="card scroll-x" id="tkHeat"><table class="list tk-heat"><thead><tr><th class="l fix">專員</th><th>走勢</th>${th('r3', '近 3 次')}<th></th>${QS.map((_, k) => th('q' + k, `Q${k + 1}<br>近 3 次`)).join('')}${errOn ? '<th class="l" style="min-width:150px">常見錯誤主因</th>' : ''}${th('avg', '平均')}${th('rate', '到考率')}${th('miss', '缺考')}${th('streak', '連續<br>缺考')}
          ${ss.slice().reverse().map((s) => `<th class="s" title="${esc(s.sessionId + ' ' + s.title)}">${md(s.startAt)}<br>${esc(s.sessionId)}</th>`).join('')}</tr></thead><tbody>
          ${people.map((p) => `<tr><td class="l fix" title="${esc(p.email)}"><a href="#/agent/${encodeURIComponent(p.email)}">${esc(short(p.email))}</a></td><td>${spark(p.line, isLow(p) ? '#B91C1C' : '#639922')}</td>
            <td>${num(p, p.r3)}</td><td class="l">${w3(p)}</td>${p.q3.map((v) => `<td>${num(p, v, '%')}</td>`).join('')}${errOn ? `<td class="l small" title="${esc(p.errs.map(([r, c]) => `${errNm(r)} ${c}`).join('、'))}">${p.errs.length ? p.errs.slice(0, 2).map(([r, c]) => `${esc(errNm(r))} <b>${c}</b>`).join('<br>') : '<span class="soft">—</span>'}</td>` : ''}<td>${p.avg === null ? '—' : p.avg}</td><td>${p.rate === null ? '—' : p.rate + '%'}</td>
            <td>${p.miss ? `<b class="bad">${p.miss}</b>` : 0}</td><td>${p.streak ? `<b class="bad">${p.streak}</b>` : 0}</td>${p.cells.slice().reverse().map(cellHtml).join('')}</tr>`).join('')}</tbody></table></div>
        ${secH('每一場', `區間內 ${ss.length} 場`)}<div class="card scroll-x"><table class="list"><thead><tr><th>開放時間</th><th>測驗</th><th>應考</th><th>交卷</th><th>缺考</th><th>免考</th><th>到考率</th><th>平均</th>${QS.map((q, k) => `<th title="${esc(q)}">Q${k + 1}</th>`).join('')}</tr></thead><tbody>
          ${ss.slice().reverse().map((s) => `<tr class="click" data-xr="${esc(s.sessionId)}"><td>${dtH(s.startAt)}</td><td><b>${esc(s.sessionId)}</b> ${esc(s.title)}<div class="small soft">${esc(E.modeTxt(s))}</div></td>
            <td>${due(s)}</td><td>${s.submitted}</td><td>${s.missed ? `<b class="bad">${s.missed}</b>` : 0}</td><td>${s.excused || 0}</td><td>${rateOf(s) === null ? '—' : rateOf(s) + '%'}</td><td><b>${sesVal(s) === null ? '—' : sesVal(s)}</b></td>
            ${QS.map((_, k) => `<td>${!qOk(s) ? `<span class="small soft" title="${s.qmix ? '每個案件的題數不一樣' : `每個案件 ${s.qn || 0} 題`}，設定是每個案件 ${QS.length} 題">題數不符</span>` : qPct(s.qrates[k]) === null ? '—' : qPct(s.qrates[k]) + '%'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}`;
      const act = $('#rAct'); if (act) act.innerHTML = `<button class="btn" type="button" id="tkCsv" ${ss.length ? '' : 'disabled'}>匯出 CSV</button>`;
      saveF();
      $('#tkC').onchange = (e) => { F.cat = e.target.value; draw(); };
      $('#tkG').onchange = (e) => { F.grp = e.target.value; draw(); };
      $('#tkF').onchange = (e) => { F.from = e.target.value; draw(); };
      $('#tkT').onchange = (e) => { F.to = e.target.value; draw(); };
      $$('[data-sort]', box).forEach((h) => h.addEventListener('click', () => { if (F.sort === h.dataset.sort) F.desc = !F.desc; else { F.sort = h.dataset.sort; F.desc = ['miss', 'streak'].includes(h.dataset.sort); } draw(); }));
      $$('[data-xr]', box).forEach((r) => r.addEventListener('click', () => { location.hash = '#/xresults/' + r.dataset.xr; }));
      $$('[data-lt]', box).forEach((el) => el.addEventListener('click', async (e) => {
        e.preventDefault();
        const k = el.dataset.lt;
        if (k === 'open') { LOW.open = false; lowDrawer(); LTS.open = true; ltDrawer(); }
        else if (k === 'reload') { LTS.data = null; LTS.err = ''; ltLoad(); draw(); }
        else if (k === 'login') {
          el.disabled = true;
          try { await api('x_ltSignIn'); LTS.data = null; ltLoad(); draw(); } catch (er) { toast(er.message, 5000); el.disabled = false; }
        }
      }));
      const lowA = $('[data-low]', box);
      if (lowA) lowA.onclick = (e) => { e.preventDefault(); LTS.open = false; ltDrawer(); LOW.open = true; lowDrawer(); };
      if (LTS.open) ltDrawer();
      lowDrawer();
      $('#tkCsv').onclick = () => downloadCsv(`長期追蹤_${new Date().toISOString().slice(0, 10)}.csv`, [['專員', '近 3 次', '有成績場次'].concat(QS.map((q, k) => `Q${k + 1} ${q} 近 3 次`), ['平均', '應考', '交卷', '到考率', '缺考', '連續缺考'], ss.map((s) => `${s.sessionId} ${md(s.startAt)}`))]
        .concat(people.map((p) => [p.email, p.r3 === null ? '' : p.r3, p.n].concat(p.q3.map((v) => (v === null ? '' : v + '%')), [p.avg === null ? '' : p.avg, p.due, p.sub, p.rate === null ? '' : p.rate + '%', p.miss, p.streak])
          .concat(p.cells.map((c) => (!c.r ? '' : c.r.status === 'submitted' ? (c.v === null ? '' : c.v) : c.r.absence ? E.absTxt(c.r.absence) : '缺考'))))));
    };
    draw();
  }

  // 專員維度匯出：一列＝某位專員的某一場（變化題＋DMS 考題，依專員、時間排序）
  const ATT_TXT = { not_started: '未開始', in_progress: '作答中', submitted: '已交卷', expired: '逾時未交' };
  function v2CsvRow(r) {
    const sub = r.status === 'submitted';
    return [r.email, r.sessionId, L(r.title), '變化題', '考試', fmtDT(r.startAt), ATT_TXT[r.status === 'not_started' && r.state && r.state !== 'open' ? 'expired' : r.status] || r.status, sub ? r.score : '', sub ? r.total : '',
      sub && r.total ? r2((r.score / r.total) * 100) : '', sub ? r.score : '', sub ? r.total : '', '', r.coaching ? 'Y' : '',
      r.wrong.map((w) => 'Q' + String(w.seq).padStart(2, '0') + (w.partial ? '（部分）' : '') + (w.point ? ' ' + L(w.point) : '')).join('、'), '', '', '', '', sub ? fmtDT(r.submittedAt) : ''];
  }
  function agentCsv(v2rows, xrows) {
    const E = window.RRQP_EXAM;
    const all = (v2rows || []).map((r) => ({ email: r.email, at: r.startAt, row: v2CsvRow(r) })).concat((E ? xrows || [] : []).map((r) => ({ email: r.email, at: r.startAt, row: E.csvRow(r) })));
    all.sort((a, b) => a.email.localeCompare(b.email) || a.at - b.at);
    return [E ? E.CSV_HEAD : ['專員', '測驗編號', '測驗名稱', '類型', '練習／考試', '開放時間', '狀態', '分數', '滿分', '百分比', '原始得分', '原始總分', '單選答對率', '需輔導', '錯在哪', '作答時間', '離開頁面次數', '離開總秒數', '需要留意', '交卷時間']].concat(all.map((x) => x.row));
  }

  async function viewSessionResults(id) {
    const main = shell(me.isTL ? 'results' : 'sessions', `<div class="empty-state"><span class="spin"></span></div>`);
    let d;
    try { [d] = await Promise.all([api('t_results', { sessionId: id }), me.isTeacher ? window.RRQP_NT.ready().catch(() => null) : null]); } catch (e) { showError(e); return; }
    const s = d.session, st = d.stats;
    const rows = d.rows.slice().sort((a, b) => (a.score ?? 999) - (b.score ?? 999) || a.email.localeCompare(b.email)), z = lang === 'zh';
    const o = { view: 'results', again: () => viewSessionResults(id) }, ppl = (n) => esc(t('peopleN', { n }));
    main.innerHTML = `${varHead(s, o)}
      ${s.released ? '' : me.isTL ? `<div class="banner warn">${esc(t('tlNotReleased'))}</div>` : `<div class="banner warn">${esc(t('notReleasedChip'))}　<a href="#/grading/${esc(s.sessionId)}">${esc(t('goGrading'))}</a></div>`}
      ${UI.kpis([[z ? '平均' : 'Average', st.avg === null ? '—' : r2(st.avg), st.median === null ? '' : `${esc(t('median'))} ${r2(st.median)}`], [z ? '最高／最低' : 'High / low', st.max === null ? '—' : `${r2(st.max)} / ${r2(st.min)}`, ''],
        [z ? '交卷／發出' : 'Submitted / assigned', `${st.submitted} / ${st.assigned}`, ''], [esc(t('belowLine', { n: d.coachLine })), ppl(st.coaching), esc(t('needCoach')), st.coaching > 0], [esc(t('autoN')), ppl(st.auto), '']])}
      <h2>${z ? '每題表現' : 'By question'}</h2>
      <div class="card scroll-x"><table class="list"><thead><tr><th>${esc(t('colQid')) && (z ? '題號' : 'No.')}</th><th>${esc(t('colType'))}</th><th>${esc(t('colPoint'))}</th><th>${z ? '得分率' : 'Score rate'}</th></tr></thead><tbody>${d.questions.map((q) => `<tr><td>Q${String(q.seq).padStart(2, '0')}</td><td>${esc(q.type)}</td><td>${esc(L(q.point)) || '—'}</td><td>${UI.rateBar(q.rate)}</td></tr>`).join('')}</tbody></table></div>
      <div class="small soft">${esc(t('qRatesNote'))}</div>
      <div class="row"><h2>${z ? '每位專員' : 'Agents'}</h2><span class="spacer"></span><button class="btn" type="button" id="csv">${esc(t('exportCsv'))}</button>${me.isTL ? '' : `<button class="btn" type="button" id="mk"></button>`}</div>
      <div class="card scroll-x"><table class="list"><thead><tr>${me.isTL ? '' : '<th style="width:36px"><input type="checkbox" id="all" aria-label="select all"></th>'}<th>${esc(t('colAgent'))}</th><th>${esc(t('colScore'))}</th><th>${esc(t('colWrong'))}</th><th>${esc(t('colSubmittedAt'))}</th><th></th></tr></thead><tbody>${
        rows.map((r) => `<tr>${me.isTL ? '' : `<td><input type="checkbox" class="pick" value="${esc(r.email)}" aria-label="${esc(r.email)}" ${r.status !== 'submitted' ? 'checked' : ''}></td>`}<td title="${esc(r.email)}">${esc(r.email.split('@')[0])} ${retakeChip(r.retakes)}</td>
          <td>${r.score === null ? attChip(r.status === 'not_started' && s.state !== 'open' ? { status: 'expired' } : r) : `<b>${r2(r.score)}</b>${r.coaching ? ` <span class="chip warn">${esc(t('needCoach'))}</span>` : ''}`}</td>
          <td>${esc(wrongText(r.wrong)) || (r.score !== null ? '—' : '')}</td><td>${r.submittedAt ? dtH(r.submittedAt) : ''}${r.autoSubmitted ? `・${esc(t('autoSub'))}` : ''}</td>
          <td class="acts-c">${r.score !== null ? `<button class="btn sm" type="button" data-det="${esc(r.email)}">${esc(t('detail'))}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
    bindVarHead(s, o);
    const mkTxt = () => { const n = $$('.pick:checked').length, b = $('#mk'); if (b) { b.textContent = z ? `為勾選的 ${n} 人建立補考` : `Create a makeup for ${n}`; b.disabled = !n; } };
    mkTxt(); $$('.pick').forEach((c) => c.addEventListener('change', mkTxt));
    if ($('#all')) $('#all').addEventListener('change', (e) => { $$('.pick').forEach((c) => { c.checked = e.target.checked; }); mkTxt(); });
    $$('[data-det]').forEach((b) => b.addEventListener('click', () => attemptModal(s.sessionId, b.dataset.det)));
    $('#csv').onclick = () => downloadCsv(`${s.sessionId}_results.csv`, [
      ['Email', 'Status', 'Score', 'Needs coaching', 'Missed', 'Started', 'Submitted', 'Auto-submitted'],
      ...rows.map((r) => [r.email, r.status, r.score ?? '', r.coaching ? 'Y' : '', wrongText(r.wrong), fmtDT(r.startedAt), fmtDT(r.submittedAt), r.autoSubmitted ? 'Y' : '']),
    ]);
    if ($('#mk')) $('#mk').onclick = () => {
      const emails = $$('.pick:checked').map((c) => c.value);
      if (!emails.length) { toast(t('noneSel')); return; }
      makeupModal(s, emails);
    };
  }

  async function viewAgentHistory(email) {
    const main = shell('results', `<div class="empty-state"><span class="spin"></span></div>`);
    let d;
    let xh = { items: [] };
    try { [d, xh] = await Promise.all([api('t_agentHistory', { email }), window.RRQP_EXAM ? api('x_agentHistory', { email }) : xh]); } catch (e) { showError(e); return; }
    const all = d.items.map((it) => Object.assign({ at: it.session.startAt }, it)).concat(xh.items.map((it) => ({ at: it.session.startAt, x: true, session: it.session, row: it.row }))).sort((a, b) => a.at - b.at);
    const z = lang === 'zh', X3 = window.RRQP_EXAM;
    if (X3 && xh.reasons) X3.setReasons(xh.reasons);
    // 2026-12-24 改成表格；有標缺考原因的顯示「免考・原因」（原本一律寫逾時未交）
    const noScore = (r, s) => (r && r.absence && r.status !== 'submitted' ? `<span class="chip info">${z ? '免考' : 'Excused'}・${esc(X3 ? X3.absTxt(r.absence) : '')}</span>` : (!r || r.status !== 'submitted') && (s.state === 'closed' || s.state === 'released') ? `<span class="chip err">${z ? '缺考' : 'Absent'}</span>` : attChip(r || { status: 'not_started' }));
    const row = (it) => {
      const s = it.session, r = it.row, sub = r && r.status === 'submitted', prac = s.mode === 'practice', pend = !prac && !(s.released || s.state === 'released');
      let sc = noScore(r, s), wrong = '—', act = '';
      if (it.x && sub) {
        sc = prac ? `<b class="${r.mcRate !== null && r.mcRate * 100 < (xh.coachLine || 70) ? 'bad' : ''}">${X3.rateTxt(r.mcRate)}</b> ${z ? '答對率' : 'correct'}` : `<b class="${r.coaching ? 'bad' : ''}">${r.score}</b> / ${r.total}`;
        wrong = (X3.wrongTxt(r.wrong) || '—') + (r.flags.length ? `<div class="small" style="color:var(--warn)">${z ? '需要留意' : 'Flagged'}：${r.flags.map(esc).join('；')}</div>` : '');
        act = `<a class="btn sm" href="#/xsession/${esc(s.sessionId)}?view=grade&by=a&agent=${encodeURIComponent(d.email)}">${esc(t('detail'))}</a>`;
      } else if (!it.x && r && r.score !== null && r.score !== undefined) {
        sc = `<b class="${r.coaching ? 'bad' : ''}">${r2(r.score)}</b>`;
        wrong = esc([...new Set((r.wrong || []).map((w) => L(w.point)).filter(Boolean))].join('、')) || '—';
        act = `<button class="btn sm" type="button" data-det="${esc(s.sessionId)}">${esc(t('detail'))}</button>`;
      }
      return `<tr><td>${dtH(s.startAt)}</td><td><a href="#/${it.x ? 'xresults' : 'results'}/${esc(s.sessionId)}"><b>${esc(s.sessionId)}</b></a> ${esc(L(s.title))} ${retakeChip(r && r.retakes)}${s.parentSession ? `<div class="small soft">${esc(t('makeupOf', { id: s.parentSession }))}</div>` : ''}</td>
        <td>${it.x ? `${esc(t('typeCases'))}・${X3.modeTxt(s)}` : esc(t('typeVariant'))}</td><td>${sc}${sub && pend ? `<div class="small soft">${z ? '尚未公布' : 'Not released'}</div>` : ''}</td><td>${wrong}</td><td class="acts-c">${act}</td></tr>`;
    };
    UI.title(`${d.email.split('@')[0]} ${z ? '歷次成績' : 'history'}`);
    main.innerHTML = `${UI.head({ back: ['#/results?tab=agent', t('byAgent')], title: esc(d.email.split('@')[0]), chips: `<span class="soft" style="padding-top:8px">${esc(d.email)}</span>`, acts: `${refreshBtn()}<button class="btn" type="button" id="hCsv">${z ? '匯出 CSV' : 'Export CSV'}</button>` })}
      ${all.length ? `<div class="card scroll-x"><table class="list"><thead><tr><th>${z ? '日期' : 'Date'}</th><th>${esc(t('colSession'))}</th><th>${esc(t('colKind'))}</th><th>${esc(t('colScore'))}</th><th>${z ? '錯在哪' : 'Missed'}</th><th></th></tr></thead><tbody>${all.slice().reverse().map(row).join('')}</tbody></table></div>` : `<div class="card empty-state">${esc(t('noAgents'))}</div>`}
      <div class="small soft">${z ? '點測驗編號看整場的成績與分析。' : 'Click an ID to see the whole quiz.'}</div>`;
    $$('[data-det]').forEach((b) => b.addEventListener('click', () => attemptModal(b.dataset.det, d.email)));
    $('#hCsv').onclick = () => downloadCsv(`${d.email.split('@')[0]}_history.csv`, agentCsv(
      d.items.filter((it) => it.row).map((it) => Object.assign({ sessionId: it.session.sessionId, title: it.session.title, startAt: it.session.startAt, state: it.session.state }, it.row)),
      xh.items.filter((it) => it.row).map((it) => Object.assign({ sessionId: it.session.sessionId, title: it.session.title, mode: it.session.mode, startAt: it.session.startAt }, it.row))));
  }

  async function attemptModal(sid, email) {
    let d;
    try { d = await api('t_attemptDetail', { sessionId: sid, email }); } catch (e) { toast(e.message, 4000); return; }
    const body = d.questions.map((q) => {
      const a = d.answers.find((x) => x.qid === q.qid) || {};
      const p = q.points || {}, max = r2((p.choice || 0) + (p.text || 0));
      const ts = a.teacherScore != null ? a.teacherScore : a.aiScore;
      const got = r2((a.autoScore || 0) + (ts || 0));
      const opt = (id) => { const o = (q.options || []).find((x) => x.id === id); return o ? String(o.id).toUpperCase() + '. ' + L(o.text) : ''; };
      return `<div class="adq"><div class="row"><b>Q${String(q.seq).padStart(2, '0')} ${esc(q.type)}</b><span class="chip ${got >= max - 1e-9 ? 'ok' : got > 0 ? 'warn' : ''}">${got} / ${max}</span><span class="small soft">${esc(L(q.point))}</span></div>
        ${q.type === 'G' ? `<div class="small muted">${esc(t('grpOkN', { a: a.subOk || 0, b: a.subN || (q.group || []).length }))}</div>${groupHtml(q, 'result', a.subs || {})}` : ''}
        <div class="rvgrid small">
          ${q.type !== 'C' && q.type !== 'G' ? `<span>${esc(t('choiceLabel'))}</span><span class="${a.choice === q.answer ? 'okc' : 'errc'}">${esc(opt(a.choice) || t('notAnswered'))}${a.choice !== q.answer ? ` → ${esc(opt(q.answer))}` : ''}</span>` : ''}
          ${isText(q.type) ? `<span>${esc(t('textLabel'))}</span><span>${esc(a.text || t('notAnswered'))}</span>` : ''}
          ${isText(q.type) && a.aiScore != null ? `<span>${esc(t('aiLabel'))}</span><span>${r2(a.aiScore)} · ${esc(a.aiReason || '')}</span>` : ''}
          ${a.teacherScore != null || a.teacherComment ? `<span>${esc(t('teacherLabel'))}</span><span>${a.teacherScore != null ? r2(a.teacherScore) : ''} ${a.teacherComment ? '· ' + esc(a.teacherComment) : ''}</span>` : ''}
        </div></div>`;
    }).join('');
    await modal(`<div class="row"><h2>${esc(t('attemptDetail'))}</h2><span class="soft small">${esc(d.email)} · ${esc(L(d.session.title))}</span><span class="spacer"></span><button class="btn sm" type="button" data-close="">${lang === 'zh' ? '關閉' : 'Close'}</button></div>${body}`, { wide: true });
  }

  function makeupModal(s, emails, done) {
    const start = new Date(); start.setMinutes(Math.ceil(start.getMinutes() / 5) * 5, 0, 0);
    const end = new Date(start.getTime() + 2 * 86400000); end.setHours(18, 0, 0, 0);
    return modal(`<h2>${esc(t('makeupTitle'))} · ${esc(s.sessionId)}</h2><div class="small muted">${esc(t('makeupNote'))}</div>
      <div class="form" style="grid-template-columns:120px 1fr">
        <label class="k">${esc(t('startAt'))}</label><input type="datetime-local" id="mk_s" value="${toLocalInput(start)}">
        <label class="k">${esc(t('endAt'))}</label><input type="datetime-local" id="mk_e" value="${toLocalInput(end)}">
        <label class="k">${esc(t('minutes'))}</label><input type="number" id="mk_m" min="1" max="300" value="${esc(s.minutes)}">
        <label class="k">${esc(t('assignees'))}</label><textarea id="mk_list" rows="5" style="width:100%;border:1px solid var(--line2);border-radius:8px;padding:8px">${esc(emails.join('\n'))}</textarea>
      </div><div id="mk_err" class="banner err" hidden></div>
      <div class="row" style="justify-content:flex-end"><button class="btn" data-close="">${esc(t('cancel'))}</button><button class="btn brand" id="mk_go">${esc(t('create2'))}</button></div>`,
    { onMount: (el, close) => {
      $('#mk_go', el).onclick = async () => {
        $('#mk_go', el).disabled = true;
        try {
          const r = await api('t_createMakeup', { sessionId: s.sessionId, assignees: parseEmails($('#mk_list', el).value).ok,
            startAt: new Date($('#mk_s', el).value).getTime(), endAt: new Date($('#mk_e', el).value).getTime(), minutes: +$('#mk_m', el).value });
          close('ok'); toast(t('makeupDone', { id: r.sessionId })); location.hash = '#/session/' + r.sessionId;
        } catch (e) { const er = $('#mk_err', el); er.textContent = e.message; er.hidden = false; $('#mk_go', el).disabled = false; }
      };
    } });
  }
  function extendModal(s, done) {
    const def = new Date(Math.max(Date.now(), s.endAt) + 86400000);
    return modal(`<h2>${esc(t('extendTitle', { id: s.sessionId }))}</h2>
      <div class="form" style="grid-template-columns:140px 1fr"><label class="k">${esc(t('newEnd'))}</label><input type="datetime-local" id="ex_e" value="${toLocalInput(def)}"></div>
      <div id="ex_err" class="banner err" hidden></div>
      <div class="row" style="justify-content:flex-end"><button class="btn" data-close="">${esc(t('cancel'))}</button><button class="btn primary" id="ex_go">${esc(t('extend'))}</button></div>`,
    { onMount: (el, close) => {
      $('#ex_go', el).onclick = async () => {
        try { await api('t_extendSession', { sessionId: s.sessionId, endAt: new Date($('#ex_e', el).value).getTime() }); close('ok'); toast(t('extendDone')); done && done(); }
        catch (e) { const er = $('#ex_err', el); er.textContent = e.message; er.hidden = false; }
      };
    } });
  }
  // 退回重考紀錄（2026-11-26）：講師、TL 都看得到；滑過去看誰、何時、原因
  function retakeChip(list) {
    if (!list || !list.length) return '';
    const tip = list.map((x) => `${dt(x.at)}　${x.by}：${x.reason || '-'}`).join('\n');
    return `<span class="chip warn" title="${esc(tip)}">${esc(t('retakeN', { n: list.length }))}</span>`;
  }
  Object.assign(I18N.zh, { retakeN: '退回重考 {n} 次' });
  Object.assign(I18N.en, { retakeN: 'Returned {n}×' });
  function returnModal(s, email, done) {
    return modal(`<h2>${esc(t('returnTitle', { email }))}</h2><div class="small muted">${esc(t('returnNote'))}</div>
      <input type="text" id="rt_r" placeholder="${esc(t('returnReason'))}" style="height:38px;border:1px solid var(--line2);border-radius:8px;padding:0 10px">
      <div class="row" style="justify-content:flex-end"><button class="btn" data-close="">${esc(t('cancel'))}</button><button class="btn brand" id="rt_go">${esc(t('returnBtn'))}</button></div>`,
    { onMount: (el, close) => {
      $('#rt_go', el).onclick = async () => {
        if (!$('#rt_r', el).value.trim()) { toast(t('returnReason')); return; }
        try { const r = await api('t_returnAttempt', { sessionId: s.sessionId, email, reason: $('#rt_r', el).value }); close('ok'); toast(t('returnDone') + (r.hint ? '：' + r.hint : ''), r.hint ? 7000 : 2600); done && done(); }
        catch (e) { toast(e.message, 4000); }
      };
    } });
  }

  // ═════════════════════════ 題庫 ═════════════════════════
  Object.assign(I18N.zh, {
    navBank: '可用題庫', bank: '可用題庫', delDraft: '刪除草稿', st_deleted: '已刪除', delDraftDone: '草稿 {id} 已刪除',
    delDraftAll: '刪除草稿 {id}？題目都已入庫，題庫與已發佈的測驗不受影響。', delDraftSome: '刪除草稿 {id}？還有 {n} 題尚未入庫，會一併移除（草稿紀錄仍保留）。',
    deletedNote: '這份草稿已刪除，只能檢視。', st_banked: '已入庫', addToBank: '加入題庫（{n} 題）', bankedAs: '已入庫為 {id}', bankAdded: '已加入題庫：{ids}',
    bankedNote: '這題已入庫為 {id}，之後請到題庫修改（草稿不再影響題庫）。', goBank: '前往題庫',
    bankEmpty: '題庫還沒有題目。到草稿頁校對完成後按「加入題庫」。', allTypes: '全部題型', allTags: '全部標籤', allStatus: '全部狀態', active: '啟用中', retired: '已停用',
    onlyOutdated: '只看需重新確認', searchPh: '搜尋題號、判斷重點…', colQid: '題號', colType: '題型', colPoint: '判斷重點', colTags: '標籤', colCriteria: '標準', colUsed: '使用', colRate: '平均得分率', colSource: '來源',
    usedN: '{n} 次', outdated: '需重新確認', bankTotal: '啟用中 {n} 題 · A {a} · B {b} · C {c}', retire: '停用', activate: '重新啟用', retiredDone: '已停用', activatedDone: '已啟用',
    bankStats: '使用 {u} 次 · 作答 {n} 筆 · 平均得分率 {r} · {s} 人做過', usedIn: '用過的測驗', version: '版本 v{n}', outdatedNote: '判斷標準已更新為 {v}，請確認這題是否仍正確；儲存後會標記為符合 {v}。',
    // 組卷
    compose: '組卷', composeHint: '先填受測者，再依題型配比自動抽題，可以換題、移除或手動加題。', prefTags: '優先標籤', avoidSeen: '避開受測者做過的題目',
    autoPick: '自動組卷', manualAdd: '手動加題', pickedN: '已選 {n} 題 · A {a} · B {b} · C {c}', pickedNG: '已選 {n} 題（題組 {g}）', swap: '換一題', remove: '移除', seenByN: '{n} 人做過',
    shortageMsg: '題庫中符合條件的 {type} 題不夠，少 {n} 題（可用 {fresh} 題，含做過的共 {total} 題）。可以取消「避開做過的題目」，或建立新草稿補題。',
    bankDel: '刪除', bankDelSel: '刪除選取的 {n} 題', bankDelConfirm: '刪除 {ids}？刪除後無法復原。{used}',
    bankDelUsed: '其中 {n} 題用在已發佈的測驗：測驗的試卷與成績不受影響（試卷是發佈當下的副本）。', bankDelDone: '已刪除 {n} 題',
    noPick: '請先抽題或手動加題', addSelected: '加入選取的題目', noMore: '沒有可替換的題目', recheckSeen: '名單已變更，已重新計算做過的人數。',
  });
  Object.assign(I18N.en, {
    navBank: 'Bank', bank: 'Question Bank', delDraft: 'Delete draft', st_deleted: 'Deleted', delDraftDone: 'Draft {id} deleted',
    delDraftAll: 'Delete draft {id}? All questions are in the bank; the bank and published quizzes are not affected.', delDraftSome: 'Delete draft {id}? {n} question(s) are not in the bank and will be removed (the draft record is kept).',
    deletedNote: 'This draft was deleted and is read-only.', st_banked: 'In bank', addToBank: 'Add to bank ({n})', bankedAs: 'In bank as {id}', bankAdded: 'Added to bank: {ids}',
    bankedNote: 'This question is in the bank as {id}. Edit it in the bank from now on (the draft no longer affects it).', goBank: 'Open in bank',
    bankEmpty: 'The bank is empty. Review a draft and click "Add to bank".', allTypes: 'All types', allTags: 'All tags', allStatus: 'All statuses', active: 'Active', retired: 'Retired',
    onlyOutdated: 'Needs re-check only', searchPh: 'Search ID or key point…', colQid: 'ID', colType: 'Type', colPoint: 'Key point', colTags: 'Tags', colCriteria: 'Criteria', colUsed: 'Used', colRate: 'Avg rate', colSource: 'Source',
    usedN: '{n}×', outdated: 'Re-check', bankTotal: '{n} active · A {a} · B {b} · C {c}', retire: 'Retire', activate: 'Activate', retiredDone: 'Retired', activatedDone: 'Activated',
    bankStats: 'Used {u}× · {n} answers · avg rate {r} · taken by {s}', usedIn: 'Used in', version: 'v{n}', outdatedNote: 'The criteria are now {v}. Check this question still holds; saving marks it as {v}.',
    compose: 'Build the quiz', composeHint: 'Enter the assignees, then auto-pick by type mix. Swap, remove or add questions by hand.', prefTags: 'Preferred tags', avoidSeen: 'Avoid questions assignees have taken',
    autoPick: 'Auto-pick', manualAdd: 'Add from bank', pickedN: '{n} picked · A {a} · B {b} · C {c}', pickedNG: '{n} picked (question sets {g})', swap: 'Swap', remove: 'Remove', seenByN: 'taken by {n}',
    shortageMsg: 'Not enough type {type} questions: {n} short ({fresh} available, {total} including taken). Turn off "avoid taken" or create a new draft.',
    bankDel: 'Delete', bankDelSel: 'Delete {n} selected', bankDelConfirm: 'Delete {ids}? This cannot be undone. {used}',
    bankDelUsed: '{n} of them were used in published quizzes; those quizzes and results are not affected (each quiz keeps its own copy).', bankDelDone: '{n} deleted',
    noPick: 'Pick or add questions first', addSelected: 'Add selected', noMore: 'No other question available', recheckSeen: 'Assignees changed; recalculated who has taken each question.',
  });
  const rateTxt = (r) => (r === null || r === undefined ? '—' : Math.round(r * 100) + '%');
  const rateChip = (r) => (r === null || r === undefined ? '<span class="soft">—</span>' : `<span style="color:${rateColor(r)};font-weight:700">${rateTxt(r)}</span>`);

  async function viewBank() {
    // 2026-11-23 Chris：現在主要用 DMS 考題，可用題庫預設開 DMS 考題；變化題用 #/bank?tab=q
    const bankTab = window.RRQP_CASES && new URLSearchParams(location.hash.split('?')[1] || '').get('tab') !== 'q' ? 'cases' : 'q';
    const bankTabs = window.RRQP_CASES ? `<div class="tabs"><a class="tab ${bankTab === 'cases' ? 'on' : ''}" href="#/bank?tab=cases">${esc(t('bankTabCases'))} <span id="cqNA"></span></a><a class="tab ${bankTab === 'q' ? 'on' : ''}" href="#/bank?tab=q">${esc(t('bankTabQ'))}</a></div>` : '';
    if (bankTab === 'cases') {
      shell('bank', `<div class="row"><h1>${esc(t('bank'))}</h1><span class="spacer"></span>${refreshBtn()}</div>${bankTabs}<div id="cqBank"><div class="empty-state"><span class="spin"></span></div></div>`);
      return window.RRQP_CASES.list($('#cqBank'), 'approved', caseCtx());
    }
    const main = shell('bank', `<div class="row"><h1>${esc(t('bank'))}</h1><span class="spacer"></span><span class="small muted" id="bt"></span>${refreshBtn()}${me.can.bankQ ? `<button class="btn danger" id="bdel" hidden></button>` : ''}</div>
      ${bankTabs}<div class="fbar" id="bf"></div><div class="card scroll-x" id="bl"><div class="empty-state"><span class="spin"></span></div></div>`);
    let d;
    try { d = await api('t_bankList', {}); } catch (e) { showError(e, $('#bl')); return; }
    const act = d.questions.filter((q) => q.status === 'active');
    $('#bt').textContent = t('bankTotal', { n: act.length, a: act.filter((q) => q.type === 'A').length, b: act.filter((q) => q.type === 'B').length, c: act.filter((q) => q.type === 'C').length });
    const f = { type: keep.get('b:type', 1), tag: keep.get('b:tag'), status: keep.get('b:st', 1) || 'active', outdated: false, q: keep.get('b:q') };
    $('#bf').innerHTML = `<select id="f_type"><option value="">${esc(t('allTypes'))}</option><option>A</option><option>B</option><option>C</option></select>
      <select id="f_tag"><option value="">${esc(t('allTags'))}</option>${d.tags.map((x) => `<option value="${esc(x.tagId)}">${esc(L(x.name))}</option>`).join('')}</select>
      <select id="f_status"><option value="active">${esc(t('active'))}</option><option value="retired">${esc(t('retired'))}</option><option value="">${esc(t('allStatus'))}</option></select>
      <label class="small"><input type="checkbox" id="f_out"> ${esc(t('onlyOutdated'))}</label>
      <input type="search" id="f_q" placeholder="${esc(t('searchPh'))}">`;
    const tagName = (id) => L((d.tags.concat(d.inactiveTags || []).find((x) => x.tagId === id) || {}).name) || id;
    if (f.status === 'all') f.status = '';
    $('#f_type').value = f.type; $('#f_tag').value = f.tag; $('#f_status').value = f.status; $('#f_q').value = f.q;
    if ($('#f_tag').selectedIndex < 0) { f.tag = ''; $('#f_tag').value = ''; }
    function draw() {
      keep.set('b:type', f.type, 1); keep.set('b:tag', f.tag); keep.set('b:st', f.status || 'all', 1); keep.set('b:q', f.q);
      const q = f.q.toLowerCase();
      const list = d.questions.filter((x) => (!f.type || x.type === f.type) && (!f.tag || x.tags.includes(f.tag)) && (!f.status || x.status === f.status) && (!f.outdated || x.outdated)
        && (!q || x.qid.toLowerCase().includes(q) || (L(x.point) || '').toLowerCase().includes(q) || (x.point && (x.point.zh || '').includes(f.q))));
      if (!d.questions.length) { $('#bl').innerHTML = `<div class="empty-state">${esc(t('bankEmpty'))}</div>`; return; }
      const canDel = !!me.can.bankQ;
      $('#bl').innerHTML = `<table class="list"><thead><tr>${canDel ? `<th style="width:28px"><input type="checkbox" id="ball"></th>` : ''}<th>${esc(t('colQid'))}</th><th>${esc(t('colType'))}</th><th>${esc(t('correctAns'))}</th><th>${esc(t('colPoint'))}</th><th class="hide-sm">${esc(t('colTags'))}</th><th>${esc(t('colCriteria'))}</th><th>${esc(t('colUsed'))}</th><th>${esc(t('colRate'))}</th><th class="hide-sm">${esc(t('colSource'))}</th></tr></thead><tbody>${
        list.map((x) => `<tr class="click ${x.status === 'retired' ? 'dim' : ''}" data-q="${esc(x.qid)}">${canDel ? `<td data-nc><input type="checkbox" data-sel="${esc(x.qid)}" ${sel.has(x.qid) ? 'checked' : ''}></td>` : ''}<td><b>${esc(x.qid)}</b>${x.status === 'retired' ? ` <span class="chip">${esc(t('retired'))}</span>` : ''}</td><td><span class="chip">${esc(x.type)}</span></td>
          <td class="small">${x.answer ? esc(L(x.answer)) : '<span class="soft">—</span>'}</td><td>${esc(L(x.point))}</td>
          <td class="hide-sm small soft">${x.tags.map((g) => esc(tagName(g))).join('、')}</td>
          <td class="small">${esc(x.criteriaVersion)}${x.outdated ? ` <span class="chip warn">${esc(t('outdated'))}</span>` : ''}${x.enPending || x.translateWanted ? ` <span class="chip warn" title="${esc(t('bankEnBlock'))}">${esc(t('mkEn'))}</span>` : ''}</td>
          <td class="small">${esc(t('usedN', { n: x.used }))}</td><td>${rateChip(x.avgRate)}</td><td class="hide-sm small soft">${esc(x.sourceQid || '')}</td></tr>`).join('')}</tbody></table>`;
      $$('[data-q]', $('#bl')).forEach((r) => r.addEventListener('click', (e) => { if (e.target.closest('[data-nc]')) return; location.hash = '#/bank/' + r.dataset.q; }));
      $$('[data-sel]', $('#bl')).forEach((c) => c.addEventListener('change', () => { if (c.checked) sel.add(c.dataset.sel); else sel.delete(c.dataset.sel); delBtn(); }));
      const all = $('#ball'); if (all) { all.checked = list.length > 0 && list.every((x) => sel.has(x.qid)); all.onchange = () => { list.forEach((x) => (all.checked ? sel.add(x.qid) : sel.delete(x.qid))); draw(); delBtn(); }; }
    }
    const sel = new Set();
    const delBtn = () => { const b = $('#bdel'); if (!b) return; b.hidden = !sel.size; b.textContent = t('bankDelSel', { n: sel.size }); };
    const bd = $('#bdel'); if (bd) bd.onclick = async () => {
      const ids = [...sel].sort(), used = ids.filter((q) => (d.questions.find((x) => x.qid === q) || {}).used).length;
      if (!(await confirmBox(t('bankDelConfirm', { ids: ids.join('、'), used: used ? t('bankDelUsed', { n: used }) : '' }), t('bankDel'), t('cancel'), true))) return;
      try { await api('tw_bankDelete', { qids: ids }); toast(t('bankDelDone', { n: ids.length })); viewBank(); } catch (e) { toast(e.message, 5000); }
    };
    $('#f_type').onchange = (e) => { f.type = e.target.value; draw(); };
    $('#f_tag').onchange = (e) => { f.tag = e.target.value; draw(); };
    $('#f_status').onchange = (e) => { f.status = e.target.value; draw(); };
    $('#f_out').onchange = (e) => { f.outdated = e.target.checked; draw(); };
    $('#f_q').oninput = (e) => { f.q = e.target.value.trim(); draw(); };
    draw();
  }

  async function viewBankItem(qid) {
    const main = shell('bank', `<div class="empty-state"><span class="spin"></span></div>`);
    let d;
    try { d = await api('t_bankGet', { qid }); } catch (e) { showError(e); return; }
    let work = clone(d.question), dirty = false, editing = false, ed = null;
    leaveGuard = () => !dirty || { title: t('unsavedTitle'), save: editing ? null : () => saveQ(work) };
    /** 判斷重點、參考答案、評分標準、解析：唯讀顯示，按「編輯題目」修改（V2.3：只改中文，英文送翻譯） */
    function bi(key, label) {
      const v = L(work[key]);
      return `<h4>${esc(label)}</h4><div class="box" style="white-space:pre-wrap">${v ? esc(v) : '<span class="soft">—</span>'}</div>`;
    }
    async function saveQ(q) {
      try { d = await api('t_bankUpdate', { qid: d.info.qid, question: q }); work = clone(d.question); dirty = false; toast(t('saved')); return true; }
      catch (e) { const er = $('#saveErr'); if (er) { er.textContent = e.message; er.hidden = false; } toast(e.message, 6000); return false; }
    }
    function draw() {
      if (editing) {
        main.innerHTML = `<div class="row"><span class="soft">← ${esc(t('bank'))}</span><h1>${esc(d.info.qid)}</h1><span class="chip">Type ${esc(d.info.type)}</span><span class="spacer"></span>
          <button class="btn" id="ceCancel">${esc(t('cancel'))}</button><button class="btn brand" id="ceSave">${esc(t('save'))}</button></div>
          ${d.info.used ? `<div class="banner info">${esc(t('bankEditUsed'))}</div>` : ''}<div id="ce_host"></div><div id="saveErr" class="banner err" hidden></div>`;
        const raw = clone(work); delete raw.id;
        ed = caseEditor($('#ce_host'), raw, { rules: dmsNow(), point: true, onDirty: () => { dirty = true; } });
        $('#ceCancel').onclick = () => { editing = false; dirty = false; work = clone(d.question); draw(); };
        $('#ceSave').onclick = async () => { const r = ed.get(); if (r.errors) return; if (await saveQ(r.question)) { editing = false; draw(); window.scrollTo({ top: 0 }); } };
        return;
      }
      UI.title(`${d.info.qid} ${L(work.point) || ''}`);
      const i = d.info, q = work, { left, req } = caseHtml(q), tr = d.tr || { enPending: [] }, trw = !!tr.translateWanted;
      const opts = (q.options || []).map((o) => `<button type="button" class="opt ${o.id === q.answer ? 'correct' : ''}" data-ans="${esc(o.id)}"><b>${esc(o.id)}.</b> ${esc(L(o.text))}<span class="hint">${o.id === q.answer ? esc(t('correct')) : esc(t('setAnswer'))}</span></button>`).join('');
      main.innerHTML = `<div class="row"><a href="#/bank?tab=q">← ${esc(t('bank'))}</a><h1>${esc(i.qid)}</h1><span class="chip">Type ${esc(i.type)}</span>
          ${i.status === 'retired' ? `<span class="chip">${esc(t('retired'))}</span>` : `<span class="chip ok">${esc(t('active'))}</span>`}<span class="chip">${esc(t('version', { n: i.version }))} · ${esc(i.criteriaVersion)}</span>
          <span class="spacer"></span>${me.can.bankQ ? `<button class="btn ghost danger" id="bdel1">${esc(t('bankDel'))}</button>` : ''}<button class="btn" id="st">${esc(i.status === 'retired' ? t('activate') : t('retire'))}</button></div>
        <div class="small muted">${esc(t('bankStats', { u: i.used, n: i.answered, r: rateTxt(i.avgRate), s: i.seenTotal }))}${i.sourceQid ? ` · ${esc(t('colSource'))} <a href="#/draft/${esc(i.sourceDraft)}?q=${esc(i.sourceQid)}">${esc(i.sourceQid)}</a>` : ''}
          ${d.sessions.length ? ` · ${esc(t('usedIn'))}：${d.sessions.map((s) => `<a href="#/results/${esc(s.sessionId)}">${esc(s.sessionId)}</a>`).join('、')}` : ''}</div>
        ${i.outdated ? `<div class="banner warn">${esc(t('outdatedNote', { v: (d.currentVersion || '') }))}</div>` : ''}
        ${trw ? `<div class="banner info row"><span>${esc(t('trWaiting'))}</span><span class="spacer"></span><button class="btn sm" id="trCancel">${esc(t('trCancel'))}</button></div>` : ''}
        ${tr.translateNote && !trw ? `<div class="banner warn">${esc(tr.translateNote)}</div>` : ''}
        ${tr.enPending.length && !trw ? `<div class="banner warn row"><span>${esc(t('bankEnPending', { n: tr.enPending.length }))}</span><span class="spacer"></span><button class="btn sm primary" id="trSend">${esc(t('trSend', { n: tr.enPending.length }))}</button></div>` : ''}
        <div class="card detail">
          <div class="qbody"><div>${left}</div><div>${req}
            ${opts ? `<h4>${esc(t('options'))} <span class="soft">· ${esc(t('answerHint'))}</span></h4>${opts}` : ''}
            ${q.type === 'G' ? `<h4>${esc(t('grpTitle', { n: (q.group || []).length }))} <span class="soft">· ${esc(t('grpKeyHint'))}</span></h4>${groupHtml(q, 'key')}` : ''}
            ${bi('point', t('point'))}${q.type === 'B' || q.type === 'C' ? bi('modelAnswer', t('modelAnswer')) + bi('rubric', t('rubric')) : ''}${bi('explanation', t('explanation'))}
          </div></div>
          <div id="saveErr" class="banner err" style="border-radius:0" hidden></div>
          <div class="dfoot"><button class="btn sm primary" id="qedit" ${trw ? 'disabled' : ''}>${esc(t('ceEdit'))}</button><span class="spacer"></span><span class="small soft" id="dm">${dirty ? esc(t('notSavedYet')) : ''}</span>
            <button class="btn primary" id="save" ${dirty ? '' : 'disabled'}>${esc(t('save'))}</button></div></div>`;
      bind();
    }
    function setDirty() { dirty = true; $('#save').disabled = false; $('#dm').textContent = t('notSavedYet'); }
    function bind() {
      $$('[data-ans]').forEach((b) => b.addEventListener('click', () => { work.answer = b.dataset.ans; dirty = true; draw(); }));
      bindGroupKey(main, work, () => { dirty = true; draw(); });
      $$('textarea[data-f]').forEach((ta) => ta.addEventListener('input', () => { work[ta.dataset.f] = Object.assign({}, work[ta.dataset.f], { [ta.dataset.l]: ta.value }); setDirty(); }));
      $('#save').onclick = async () => { $('#save').disabled = true; $('#saveErr').hidden = true; if (await saveQ(work)) draw(); else $('#save').disabled = false; };
      $('#qedit').onclick = async () => { if (dirty && !(await saveQ(work))) return; editing = true; draw(); };
      const ts = $('#trSend'); if (ts) ts.onclick = async () => {
        ts.disabled = true;
        try { await api('t_requestTranslate', { kind: 'bank', qid: d.info.qid }); d = await api('t_bankGet', { qid: d.info.qid }); toast(t('trSent'), 4500); draw(); }
        catch (e) { toast(e.message, 5000); ts.disabled = false; }
      };
      const tc = $('#trCancel'); if (tc) tc.onclick = async () => {
        try { await api('t_cancelTranslate', { kind: 'bank', qid: d.info.qid }); d = await api('t_bankGet', { qid: d.info.qid }); draw(); } catch (e) { toast(e.message, 4000); }
      };
      const b1 = $('#bdel1'); if (b1) b1.onclick = async () => {
        if (!(await confirmBox(t('bankDelConfirm', { ids: d.info.qid, used: d.info.used ? t('bankDelUsed', { n: 1 }) : '' }), t('bankDel'), t('cancel'), true))) return;
        try { await api('tw_bankDelete', { qids: [d.info.qid] }); dirty = false; leaveGuard = null; toast(t('bankDelDone', { n: 1 })); location.hash = '#/bank?tab=q'; } catch (e) { toast(e.message, 5000); }
      };
      $('#st').onclick = async () => {
        const to = d.info.status === 'retired' ? 'active' : 'retired';
        try { await api('t_bankSetStatus', { qid: d.info.qid, status: to }); d.info.status = to; toast(to === 'retired' ? t('retiredDone') : t('activatedDone')); draw(); } catch (e) { toast(e.message, 4000); }
      };
    }
    draw();
  }

  /** 發佈測驗：從題庫組卷 */
  async function composeForm(box, onDone, copyId, srcRow) {
    box.innerHTML = `<div class="card pad"><span class="spin"></span></div>`;
    let meta, src = null;
    try { [meta, src] = await Promise.all([api('t_bankList', {}), copyId ? api('t_getSession', { sessionId: copyId }) : null]); } catch (e) { showError(e, box); return; }
    if (!meta.questions.some((q) => q.status === 'active')) { box.innerHTML = `<div class="banner warn">${esc(t('bankEmpty'))}</div>`; return; }
    let picked = [], lastPick = null;
    const start = new Date(); start.setMinutes(Math.ceil(start.getMinutes() / 5) * 5, 0, 0);
    const end = new Date(start.getTime() + 2 * 86400000); end.setHours(18, 0, 0, 0);
    const zh = lang === 'zh';
    box.innerHTML = `<form class="stack" id="sform"><div id="s_copy" style="display:contents"></div>
      <section class="card sec"><h2>${zh ? '基本資料' : 'Basics'}</h2><div class="g2">${srcRow || ''}
        <label class="k" for="s_tzh">${esc(t('titleZh'))}</label><input type="text" class="f" id="s_tzh" maxlength="80" style="width:480px" required>
        <label class="k" for="s_ten">${esc(t('titleEn'))}</label><input type="text" class="f" id="s_ten" maxlength="80" style="width:480px" required placeholder="e.g. Agreement Check — Wrong Item Sent">
        <label class="k" for="s_start">${esc(t('colWindow'))}</label><div class="inl"><input type="datetime-local" class="f" id="s_start" value="${toLocalInput(start)}" required> – <input type="datetime-local" class="f" id="s_end" aria-label="${esc(t('endAt'))}" value="${toLocalInput(end)}" required><span class="small soft">${esc(t('tz'))}</span></div>
        <label class="k" for="s_min">${esc(t('minutes'))}</label><div class="inl"><input type="number" class="f" id="s_min" min="1" max="300" value="30" required>${lang === 'zh' ? ' 分鐘' : ''}</div></div></section>
      <section class="card sec"><h2>${esc(zh ? '指派專員' : 'Assignees')}</h2><textarea class="f" id="s_emails" rows="4" style="width:min(520px,100%)" aria-label="email" placeholder="${zh ? '一行一個 email，或用逗號分隔' : 'One email per line, or separated by commas'}"></textarea><div id="s_cnt" style="margin-top:6px"></div></section>
      <section class="card sec"><h2>${esc(t('compose'))}</h2><div class="g2">
          <label class="k" for="c_topic">${esc(t('topic'))}</label><select id="c_topic" style="width:240px">${meta.topics.filter((x) => x.usage.includes('sample')).map((x) => `<option value="${esc(x.topicId)}">${esc(L(x.name))}</option>`).join('')}</select>
          <span class="k">${esc(t('prefTags'))}</span><div class="opts" id="c_tags"></div>
          <span class="k">${esc(zh ? '題數' : 'Questions')}</span><div class="inl">
            <span class="inl" id="c_abc"><label>${esc(t('typeA'))} <input type="number" class="f" id="c_A" min="0" max="50" value="3"></label>
            <label>${esc(t('typeB'))} <input type="number" class="f" id="c_B" min="0" max="50" value="5"></label>
            <label>${esc(t('typeC'))} <input type="number" class="f" id="c_C" min="0" max="50" value="2"></label></span>
            <label id="c_Gl" hidden>${esc(t('typeG'))} <input type="number" class="f" id="c_G" min="0" max="50" value="10"></label>
            <label><input type="checkbox" id="c_avoid" checked> ${esc(t('avoidSeen'))}</label></div></div>
        <div class="row" style="margin:14px 0"><button type="button" class="btn" id="c_pick">${esc(t('autoPick'))}</button><button type="button" class="btn" id="c_add">${esc(t('manualAdd'))}</button><span id="c_sum"></span></div>
        <div id="c_short"></div><div id="c_list"></div></section>
      <section class="card sec" id="s_nt" hidden></section>
      <div class="savebar"><b id="s_tot"></b><span id="s_err" class="bad-t" role="alert" hidden></span><span class="spacer"></span><a class="btn" href="#/sessions">${esc(t('cancel'))}</a><button type="submit" class="btn brand" id="s_go">${esc(t('publish'))}</button></div></form>`;
    const drawTot = () => { $('#s_tot').textContent = zh ? `${emails().ok.length} 位專員・${picked.length} 題` : `${emails().ok.length} agents · ${picked.length} questions`; };
    const tagName = (id) => L((meta.tags.concat(meta.inactiveTags || []).find((x) => x.tagId === id) || {}).name) || id;
    const drawTags = () => { const tid = $('#c_topic').value; $('#c_tags').innerHTML = meta.tags.filter((x) => x.topicId === tid).map((x) => `<label><input type="checkbox" value="${esc(x.tagId)}"> ${esc(L(x.name))}</label>`).join('') || '<span class="soft">—</span>'; };
    const cGroup = () => { const x = meta.topics.find((y) => y.topicId === $('#c_topic').value); return !!(x && x.group); };
    const drawMix = () => { const g = cGroup(); $('#c_abc').hidden = g; $('#c_Gl').hidden = !g; };
    drawTags(); drawMix(); $('#c_topic').onchange = () => { drawTags(); drawMix(); };
    const emails = () => parseEmails($('#s_emails').value);
    const opts = (extra) => Object.assign({ topicId: $('#c_topic').value, tags: $$('#c_tags input:checked').map((c) => c.value), assignees: emails().ok, avoidSeen: $('#c_avoid').checked }, extra);
    function drawList() {
      drawTot();
      const cnt = { A: 0, B: 0, C: 0, G: 0 }; picked.forEach((q) => { cnt[q.type] = (cnt[q.type] || 0) + 1; });
      $('#c_sum').innerHTML = picked.length ? `<span class="chip ok">${esc(cnt.G ? t('pickedNG', { n: picked.length, g: cnt.G }) : t('pickedN', { n: picked.length, a: cnt.A, b: cnt.B, c: cnt.C }))}</span>` : '';
      $('#c_list').innerHTML = picked.length ? `<div class="scroll-x"><table class="list"><thead><tr><th>#</th><th>${esc(t('colQid'))}</th><th>${esc(t('colType'))}</th><th>${esc(t('colPoint'))}</th><th class="hide-sm">${esc(t('colTags'))}</th><th>${esc(t('colUsed'))}</th><th>${esc(t('colRate'))}</th><th></th></tr></thead><tbody>${
        picked.map((q, i) => `<tr><td class="soft">${i + 1}</td><td><a href="#/bank/${esc(q.qid)}" target="_blank" rel="noopener"><b>${esc(q.qid)}</b></a></td><td><span class="chip">${esc(q.type)}</span></td><td>${esc(L(q.point))}${q.seenBy ? ` <span class="chip warn">${esc(t('seenByN', { n: q.seenBy }))}</span>` : ''}</td>
          <td class="hide-sm small soft">${q.tags.map((g) => esc(tagName(g))).join('、')}</td><td class="small">${esc(t('usedN', { n: q.used }))}</td><td>${rateChip(q.avgRate)}</td>
          <td style="text-align:right;white-space:nowrap"><button type="button" class="btn sm" data-swap="${i}">${esc(t('swap'))}</button> <button type="button" class="btn sm" data-rm="${i}">${esc(t('remove'))}</button></td></tr>`).join('')}</tbody></table></div>` : '';
      $$('[data-rm]').forEach((b) => b.addEventListener('click', () => { picked.splice(+b.dataset.rm, 1); drawList(); }));
      $$('[data-swap]').forEach((b) => b.addEventListener('click', async () => {
        const i = +b.dataset.swap, q = picked[i];
        try {
          const r = await api('t_bankPick', opts({ mix: { [q.type]: 1 }, exclude: picked.map((x) => x.qid) }));
          if (!r.picked.length) { toast(t('noMore')); return; }
          picked[i] = r.picked[0]; drawList();
        } catch (e) { toast(e.message, 4000); }
      }));
    }
    function shortageHtml(r) {
      return Object.keys(r.shortage || {}).map((k) => `<div class="banner warn">${esc(t('shortageMsg', { type: k, n: r.shortage[k], fresh: r.available[k].fresh, total: r.available[k].total }))}</div>`).join('');
    }
    $('#c_pick').onclick = async () => {
      const mix = cGroup() ? { G: +$('#c_G').value || 0 } : { A: +$('#c_A').value || 0, B: +$('#c_B').value || 0, C: +$('#c_C').value || 0 };
      try { const r = await api('t_bankPick', opts({ mix })); lastPick = r; picked = r.picked; $('#c_short').innerHTML = shortageHtml(r); drawList(); } catch (e) { toast(e.message, 4000); }
    };
    $('#c_add').onclick = async () => {
      let all;
      try { all = (await api('t_bankList', { assignees: emails().ok })).questions.filter((q) => q.status === 'active' && q.topicId === $('#c_topic').value && !picked.some((p) => p.qid === q.qid)); } catch (e) { toast(e.message, 4000); return; }
      modal(`<h2>${esc(t('manualAdd'))}</h2><div class="scroll-x" style="max-height:60vh;overflow:auto"><table class="list"><thead><tr><th></th><th>${esc(t('colQid'))}</th><th>${esc(t('colType'))}</th><th>${esc(t('colPoint'))}</th><th>${esc(t('colUsed'))}</th><th>${esc(t('colRate'))}</th></tr></thead><tbody>${
        all.map((q) => `<tr><td><input type="checkbox" value="${esc(q.qid)}"></td><td><b>${esc(q.qid)}</b></td><td><span class="chip">${esc(q.type)}</span></td><td>${esc(L(q.point))}${q.outdated ? ` <span class="chip warn">${esc(t('outdated'))}</span>` : ''}${q.seenBy ? ` <span class="chip warn">${esc(t('seenByN', { n: q.seenBy }))}</span>` : ''}</td><td class="small">${esc(t('usedN', { n: q.used }))}</td><td>${rateChip(q.avgRate)}</td></tr>`).join('')}</tbody></table></div>
        <div class="row" style="justify-content:flex-end"><button class="btn" data-close="">${esc(t('cancel'))}</button><button class="btn primary" id="m_add">${esc(t('addSelected'))}</button></div>`,
      { wide: true, onMount: (el, close) => { $('#m_add', el).onclick = () => { const ids = $$('input:checked', el).map((c) => c.value); picked = picked.concat(all.filter((q) => ids.includes(q.qid))); close('ok'); drawList(); }; } });
    };
    let recheck;
    const cnt = () => {
      const r = emails(); drawTot();
      $('#s_cnt').innerHTML = `<span class="chip ${r.bad.length ? 'warn' : r.ok.length ? 'ok' : ''}">${esc(t('validN', { a: r.ok.length, b: r.bad.length }))}</span>${r.bad.length ? ' <span class="small" style="color:var(--err)">' + r.bad.slice(0, 5).map(esc).join(', ') + '</span>' : ''}`;
      clearTimeout(recheck);
      if (picked.length) recheck = setTimeout(async () => {
        try { const L2 = (await api('t_bankList', { assignees: r.ok })).questions; picked = picked.map((p) => L2.find((x) => x.qid === p.qid) || p); drawList(); toast(t('recheckSeen')); } catch (_) { /* */ }
      }, 900);
    };
    // 複製測驗：帶入名稱、作答時間、題目（照原本順序）；停用或刪除的題目不放進來
    if (src) {
      const s = src.session, out = [];
      const ti = s.title && typeof s.title === 'object' ? s.title : { zh: String(s.title || ''), en: String(s.title || '') };
      $('#s_tzh').value = ((ti.zh || ti.en || '') + '（複製）').slice(0, 80);
      $('#s_ten').value = ((ti.en || ti.zh || '') + ' (copy)').slice(0, 80);
      $('#s_min').value = s.minutes;
      (s.qids || []).forEach((qid) => { const q = meta.questions.find((x) => x.qid === qid); if (q && q.status === 'active') picked.push(q); else out.push(qid + (q ? '（' + t('retired') + '）' : '')); });
      const tp = s.topicId || (picked[0] && picked[0].topicId);
      if (tp && $(`#c_topic option[value="${tp}"]`)) { $('#c_topic').value = tp; drawTags(); drawMix(); }
      $('#s_copy').innerHTML = `<div class="banner info">${esc(t('copyFrom', { id: s.sessionId }))}</div>${out.length ? `<div class="banner warn">${esc(t('copyMissing'))} ${out.map(esc).join('、')}</div>` : ''}`;
      drawList();
    }
    $('#s_emails').addEventListener('input', cnt); cnt();
    // SeaTalk 通知（2026-12-28）：管理員有開放變化題才顯示
    const nt = window.RRQP_NT.compose($('#s_nt'), { kind: 'q', form: $('#sform'), toast, quiz: () => window.RRTP_NT_CORE.quizOf('q', 'E___', { title: { zh: $('#s_tzh').value, en: $('#s_ten').value }, startAt: new Date($('#s_start').value).getTime() || Date.now(), endAt: new Date($('#s_end').value).getTime() || Date.now(),
      minutes: +$('#s_min').value || 0, questionCount: picked.length, assignees: emails().ok }) });
    $('#sform').addEventListener('submit', async (e) => {
      e.preventDefault();
      const er = $('#s_err'); er.hidden = true;
      const r = emails();
      if (!picked.length) { er.textContent = t('noPick'); er.hidden = false; return; }
      if (!r.ok.length || r.bad.length) { er.textContent = t('validN', { a: r.ok.length, b: r.bad.length }); er.hidden = false; return; }
      if (!(await nt.ok())) return;
      const btn = $('#s_go'); btn.disabled = true;
      try {
        const res = await api('t_createSession', { qids: picked.map((q) => q.qid), titleZh: $('#s_tzh').value.trim(), titleEn: $('#s_ten').value.trim(),
          startAt: new Date($('#s_start').value).getTime(), endAt: new Date($('#s_end').value).getTime(), minutes: +$('#s_min').value, assignees: r.ok, nt: nt.list() });
        onDone(res);
      } catch (err) { er.textContent = err.message; er.hidden = false; btn.disabled = false; }
    });
  }

  /** 刪除草稿；unbanked=null 時先查詢還有幾題未入庫 */
  async function deleteDraft(id, unbanked, after) {
    let n = unbanked;
    if (n === null) { try { n = (await api('t_getDraft', { draftId: id })).questions.filter((q) => !q.bankedAs).length; } catch (e) { toast(e.message, 4000); return; } }
    if (!(await confirmBox(n ? t('delDraftSome', { id, n }) : t('delDraftAll', { id }), t('delDraft'), t('cancel'), true))) return;
    try { await api('t_deleteDraft', { draftId: id }); toast(t('delDraftDone', { id })); after && after(); } catch (e) { toast(e.message, 4000); }
  }

  // ═════════════════════════ 範例庫（M2，僅 TW 講師） ═════════════════════════
  Object.assign(I18N.zh, {
    library: '案件匯入', libPending: '待審 DMS 範例', libCases: '未上架 DMS 考題', bankTabQ: '變化題', bankTabCases: 'DMS 考題', sessTabQ: '變化題測驗', sessTabCases: 'DMS 考題測驗', libActive: '範例庫', libRequests: '申請匯入', reqTitle: '申請匯入 DMS 案件', reqHint: '貼上 DMS 的 Return ID，排程會自動讀取 DMS 資料。DMS 考題：整個案件直接當考題，完成後到「未上架 DMS 考題」出題、上架，上架後就能考。DMS 範例：去識別化後到「待審 DMS 範例」初審，再到「題庫生成」做變化題（一次最多 30 筆）。兩個都勾，同一筆會兩種都做。',
    reqUsage: '用途', reqUseCase: 'DMS 考題（原案件直接考）', reqUseSample: 'DMS 範例（AI 出變化題）', reqPickUsage: '請至少勾選一種用途', reqNoIds: '請輸入 Return ID',
    reqCaseOneHint: '勾選 DMS 考題時，一次申請一筆。', reqCaseOne: '勾選 DMS 考題時一次只能申請一筆 Return ID', reqPrevIds: '前幾次申退（選填）', reqPrevShort: '前幾次申退',
    reqPrevHint: '同一筆訂單之前申退的 Return ID，逗號分隔，最多 5 筆。專員作答時可以切換查看前一次申退的完整頁面。', reqCaseAdded: '已送出 DMS 考題申請 {id}',
    reqSmpFailed: 'DMS 範例申請失敗：', reqKindCase: 'DMS 考題', reqKindSample: 'DMS 範例', colResult: '結果',
    cutoffHelp: '每行一筆：Return ID，後面接判斷時點（台北時間，例如 2026-10-20 14:30，通常是案件判決前）。只保留這個時間「以前」的聊聊、DRC、物流，該分鐘內的訊息也會移除；同一分鐘內要保留較早的訊息時，可以填到秒（例如 14:30:20）。',
    noCutoff: '沒有填時間的案件不截斷（使用完整資料）', noCutoffShort: '不截斷', cutoffAtLabel: '判斷時點 {t} 以前', cutoffCount: '{n} 筆，{c} 筆有判斷時點', cutoffMissing: '{n} 筆沒有時間', cutoffBad: '無法解析的行',
    returnIds: 'Return ID', wantedTags: '預期分類（選填）', reqNote: '說明（選填）', reqNotePh: '例如：賣家只回 OK 貼圖', submitReq: '送出申請', reqAdded: '已送出 {n} 筆申請', reqDup: '已申請過而略過：{ids}',
    r_queued: '等待中', r_processing: '處理中', r_done: '已完成', r_failed: '失敗', r_cancelled: '已取消', r_deleted: '範例已刪除', retry: '重試',
    delSample: '刪除範例', delSampleNote: '刪除後無法復原。範例和它的申請紀錄會一起刪除，之後同一個 Return ID 可以重新申請。',
    delRequeue: '刪除後重新申請', delRequeueHint: '會用同樣的主題、預期分類與說明建立新申請，排程下次執行時重新抓取。', delNoRid: '這個範例沒有對應的申請（例如初始資料），刪除後無法自動重新申請。',
    delNeedCut: '請填判斷時點，或勾選「不截斷」', delDone: '已刪除 {id}', delRequeued: '已刪除 {id}，並建立新申請 {r}', colReq: '申請', colRid: 'Return ID', colBy: '申請人', colSample: '範例',
    libTopicTags: '主題與標籤', libTag: '標籤', libAll: '全部範例', libAllInTopic: '全部', libUntagged: '未分類', libSearchPh: '搜尋範例代碼、判斷重點、標籤…', libCount: '{n} / {all} 筆', libNoMatch: '沒有符合條件的範例。',
    addTagTitle: '新增標籤', tagNameZh: '中文名稱', tagNameZhPh: '例如：賣家反悔', tagNameEn: '英文名稱', tagNameEnPh: 'e.g. Seller changed mind', tagDesc: '說明（選填）', tagDescPh: '給 AI 參考的判斷說明，例如：賣家先同意後又改口', tagHint: '新標籤會立即出現在申請、範例審核與草稿的標籤選項中，AI 出題與分類也會參考。', add: '新增', tagNeedNames: '請填寫中文與英文名稱', tagAdded: '已新增標籤「{name}」',
    editTagTitle: '編輯標籤', editTagHint: '修改名稱或說明不會影響已使用這個標籤的範例與題目，所有地方會直接顯示新名稱。', tagSaved: '已儲存標籤「{name}」', tagInactive: '已停用',
    tagDisable: '停用標籤', tagEnable: '重新啟用', tagDisableConfirm: '停用「{name}」？停用後不會出現在申請、審核、草稿與抽題的標籤選項中，AI 也不會再使用；已標記的範例與題目會保留這個標籤，之後可以重新啟用。', tagDisabled: '已停用「{name}」', tagEnabled: '已重新啟用「{name}」',
    stuckHint: '處理中超過 15 分鐘，可能是排程中斷，按重試重新排入', reqDelHint: '已完成的申請連著範例，要移除請到範例頁「刪除範例」。', reqDelAll: '刪除所有失敗、已取消、範例已刪除的申請（{n} 筆）', reqDelConfirm: '刪除申請紀錄 {ids}？刪除後無法復原，同一個 Return ID 之後可以重新申請。', reqDelDone: '已刪除 {n} 筆申請',
    ridCleared: '（已清除）', noReq: '還沒有申請紀錄。', noPending: '目前沒有待審範例。', noActive: '範例庫還沒有範例。',
    sm_pending: '待審', sm_active: '已核准', sm_rejected: '已退回', sm_inactive: '已停用', colSampleId: '範例', colAnswer2: '正解', colStatus2: '狀態',
    aiSuggest: 'AI 建議', yourExpect: '申請時的預期', diffWarn: 'AI 建議的分類與申請時的預期不同，請特別確認。', applyAi: '套用 AI 建議',
    answer: '正解', agreedYes: '已達成協議', agreedNo: '未達成協議', changeHint: '變化提示（給 AI 出題時參考）', changeHintPh: '例如：可以換商品與數量，但保留賣家只用貼圖回應的關鍵',
    approve: '核准', reject: '退回', deactivate: '停用', reactivate: '重新啟用', rejectReason: '原因（選填）', approved: '已核准，AI 出題時會使用這個範例', rejected: '已退回', deactivated: '已停用',
    tagsNeeded: '請至少選一個標籤', reviewOnlyTw: '範例庫僅開放 TW 講師',
    noteTitle: '情境備註（為什麼導入這個範例）', optional: '（選填）', enPendingN: '{n} 個欄位',
    lkTitle: '鎖定區域', lkCount: '已鎖定 {n} 處', lkOn: '已鎖定：AI 出變化題時不能改（點一下解鎖）', lkOff: '點一下鎖定：AI 出變化題時不能改',
    lkHint: '在下方案件內容點「鎖定」鎖定判斷依據（聊聊、DRC、物流、商品、付款、申退備註、照片都可以鎖）。AI 出變化題時，鎖定的內容只會換句話說，意思和數字不變；要改內容請先解鎖、改完再鎖定。',
    copySample: '複製範例', copyHint: '複製成新的待審範例，自己改出變化版（例如有協議／沒協議）', copyConfirm: '複製 {id} 成新的待審範例？鎖定區域會一起複製。', copyDone: '已複製為 {id}',
    lkWaitHint: '英文翻譯中，翻譯完成後才能修改。', lkReqFixed: '申請的方案、金額、原因、折抵與 DRC 提案，AI 出題時一律不會改，不用鎖；講師可以在「編輯題目」直接修改',
    qeLockedNote: '有 {n} 處已鎖定，鎖定的欄位不能修改。要修改請先關閉編輯器、在範例頁點「已鎖定」 解鎖，改完再鎖定。',
    trSend: '送翻譯（{n} 欄）', trHint: '確認正解、判斷重點與內容後再送翻譯；排程下次執行時翻好英文（聊聊、DRC、申退備註用 DMS 翻譯）',
    bankEnPending: '有 {n} 個欄位的英文待翻譯：翻譯完成前，這題不能放進新的試卷（已發佈的試卷不受影響）。', bankEnBlock: '英文待翻譯，翻好前不能放進新試卷', bankEditUsed: '這題已用在已發佈的試卷；修改只影響之後的新試卷，已發佈的不會變。',
    spPick: '選範例', spHint: '勾選要出變化題的範例並填題數（預設 5 題）。只能選已核准、標好鎖定區域的範例；每批只看一個範例出題。',
    spBanked: '題庫已有', spCount: '題數', spNoLock: '還沒標鎖定區域，請先到範例頁鎖定判斷依據', spNoLockShort: '未鎖定', spNone: '這個主題還沒有已核准的範例', spSum: '{s} 個範例，共 {n} 題',
    spFrom: '來自範例', spLockedNote: '底色標示的是來自範例鎖定區域的內容（意思應與範例相同），請特別留意。',
    trHint2: '排程下次執行時翻好英文（聊聊、DRC、申退備註用 DMS 翻譯，其他用 LLM）', trSent: '已送翻譯，排程下次執行時會翻好英文並通知', trWaiting: '已送翻譯，等待排程翻譯英文；翻譯完成前不能修改內容。', trCancel: '取消送翻譯',
  });
  Object.assign(I18N.en, {
    library: 'Case import', libPending: 'Pending DMS samples', libCases: 'Unlisted DMS questions', bankTabQ: 'Variants', bankTabCases: 'DMS questions', sessTabQ: 'Variant quizzes', sessTabCases: 'DMS quizzes', libActive: 'Library', libRequests: 'Import requests', reqTitle: 'Import DMS cases', reqHint: 'Paste DMS Return IDs; the scheduler reads the DMS data. DMS question: the whole case is asked as is; write questions and approve it under "Pending DMS questions", then it is ready to use. DMS sample: de-identified for review under "Pending DMS samples", then turned into variants in Generate (up to 30). Tick both to do both.',
    reqUsage: 'Use', reqUseCase: 'DMS question (asked as is)', reqUseSample: 'DMS sample (AI variants)', reqPickUsage: 'Choose at least one use', reqNoIds: 'Enter a Return ID',
    reqCaseOneHint: 'DMS questions are requested one at a time.', reqCaseOne: 'Only one Return ID at a time for a DMS question', reqPrevIds: 'Previous returns (optional)', reqPrevShort: 'Previous',
    reqPrevHint: 'Earlier Return IDs of the same order, comma separated, up to 5. Agents can switch to view each previous return in full.', reqCaseAdded: 'DMS question request {id} submitted',
    reqSmpFailed: 'DMS sample request failed: ', reqKindCase: 'DMS question', reqKindSample: 'DMS sample', colResult: 'Result',
    cutoffHelp: 'One per line: Return ID followed by the cutoff (Taipei time, e.g. 2026-10-20 14:30, usually just before the case was judged). Only chat, DRC and logistics before this time are kept, so messages within that minute are removed too; add seconds (e.g. 14:30:20) to keep earlier messages in the same minute.',
    noCutoff: 'Use the full data for lines without a time (no cutoff)', noCutoffShort: 'No cutoff', cutoffAtLabel: 'Up to {t}', cutoffCount: '{n} case(s), {c} with a cutoff', cutoffMissing: '{n} without a time', cutoffBad: 'Could not read',
    returnIds: 'Return IDs', wantedTags: 'Expected tags (optional)', reqNote: 'Note (optional)', reqNotePh: 'e.g. the seller only replied with an OK sticker', submitReq: 'Submit', reqAdded: '{n} request(s) submitted', reqDup: 'Skipped (already requested): {ids}',
    r_queued: 'Queued', r_processing: 'Processing', r_done: 'Done', r_failed: 'Failed', r_cancelled: 'Cancelled', r_deleted: 'Sample deleted', retry: 'Retry',
    delSample: 'Delete sample', delSampleNote: 'This cannot be undone. The sample and its request record are both removed, so the same Return ID can be requested again.',
    delRequeue: 'Request again after deleting', delRequeueHint: 'Creates a new request with the same topic, expected tags and note; the scheduler fetches it again on its next run.', delNoRid: 'This sample has no request (e.g. seed data), so it cannot be requested again automatically.',
    delNeedCut: 'Enter a cutoff or choose No cutoff', delDone: '{id} deleted', delRequeued: '{id} deleted; new request {r} created', colReq: 'Request', colRid: 'Return ID', colBy: 'Requested by', colSample: 'Sample',
    libTopicTags: 'Topics & tags', libTag: 'Tag', libAll: 'All samples', libAllInTopic: 'All', libUntagged: 'Untagged', libSearchPh: 'Search sample ID, key point, tag…', libCount: '{n} / {all}', libNoMatch: 'No matching samples.',
    addTagTitle: 'Add tag', tagNameZh: 'Chinese name', tagNameZhPh: '例如：賣家反悔', tagNameEn: 'English name', tagNameEnPh: 'e.g. Seller changed mind', tagDesc: 'Description (optional)', tagDescPh: 'Guidance for the AI, e.g. the seller agreed and then changed their mind', tagHint: 'The new tag appears right away in requests, sample review and drafts, and the AI uses it when generating and classifying.', add: 'Add', tagNeedNames: 'Enter both the Chinese and English names', tagAdded: 'Tag "{name}" added',
    editTagTitle: 'Edit tag', editTagHint: 'Renaming or changing the description does not affect samples or questions that use this tag; the new name shows everywhere.', tagSaved: 'Tag "{name}" saved', tagInactive: 'Disabled',
    tagDisable: 'Disable tag', tagEnable: 'Enable again', tagDisableConfirm: 'Disable "{name}"? It will no longer appear in tag options for requests, review, drafts or quiz picking, and the AI will stop using it. Samples and questions keep the tag, and you can enable it again later.', tagDisabled: '"{name}" disabled', tagEnabled: '"{name}" enabled again',
    stuckHint: 'Processing for over 15 minutes; the scheduler may have stopped. Retry to queue it again.', reqDelHint: 'Done requests are linked to a sample; delete the sample to remove them.', reqDelAll: 'Delete all failed, cancelled and sample-deleted ({n})', reqDelConfirm: 'Delete request record(s) {ids}? This cannot be undone; the Return ID can be requested again later.', reqDelDone: '{n} request(s) deleted',
    ridCleared: '(cleared)', noReq: 'No requests yet.', noPending: 'Nothing to review.', noActive: 'The library is empty.',
    sm_pending: 'Pending', sm_active: 'Approved', sm_rejected: 'Rejected', sm_inactive: 'Inactive', colSampleId: 'Sample', colAnswer2: 'Answer', colStatus2: 'Status',
    aiSuggest: 'AI suggestion', yourExpect: 'Expected at request', diffWarn: 'The AI suggestion differs from what was expected. Please check carefully.', applyAi: 'Apply AI suggestion',
    answer: 'Answer', agreedYes: 'Agreement reached', agreedNo: 'No agreement', changeHint: 'Variation hint (for AI question generation)', changeHintPh: 'e.g. change the product and quantity, but keep the seller replying only with a sticker',
    approve: 'Approve', reject: 'Reject', deactivate: 'Deactivate', reactivate: 'Reactivate', rejectReason: 'Reason (optional)', approved: 'Approved; AI generation will use this sample', rejected: 'Rejected', deactivated: 'Deactivated',
    tagsNeeded: 'Pick at least one tag', reviewOnlyTw: 'Only TW trainers can use the sample library',
    noteTitle: 'Scenario note (why this sample was imported)', optional: '(optional)', enPendingN: '{n} field(s)',
    lkTitle: 'Locked areas', lkCount: '{n} locked', lkOn: 'Locked: the AI cannot change this when writing variations (click to unlock)', lkOff: 'Click to lock: the AI cannot change this when writing variations',
    lkHint: 'Click Lock in the case below to lock the evidence for the judgement (chat, DRC, logistics, items, payment, remark, photos). When generating variants the AI may only reword locked content, keeping its meaning and numbers; to edit it, unlock, edit, then lock again.',
    copySample: 'Copy sample', copyHint: 'Copy into a new pending sample and edit it into a variant', copyConfirm: 'Copy {id} into a new pending sample? Locks are copied too.', copyDone: 'Copied as {id}',
    lkWaitHint: 'English is being translated; editing is available after translation.', lkReqFixed: 'The AI never changes the request solution, amount, reason, deduction or DRC offers, so no need to lock them; trainers can edit them in “Edit question”',
    qeLockedNote: '{n} area(s) are locked and cannot be edited. To edit, close the editor, click Locked on the sample page to unlock, edit, then lock again.',
    trSend: 'Translate ({n} fields)', trHint: 'Check the answer, key point and content first; the scheduler translates the English on its next run (chat, DRC and remark via DMS translation)',
    bankEnPending: '{n} field(s) need English translation; this question cannot be added to new quizzes until translated (published quizzes are not affected).', bankEnBlock: 'English pending; cannot be added to new quizzes', bankEditUsed: 'This question is used in published quizzes; edits only affect new quizzes.',
    spPick: 'Samples', spHint: 'Tick the samples to vary and enter how many questions each (default 5). Only approved samples with locked areas can be used; each batch uses one sample.',
    spBanked: 'In bank', spCount: 'Count', spNoLock: 'No locked areas yet; lock the evidence on the sample page first', spNoLockShort: 'not locked', spNone: 'No approved samples for this topic yet', spSum: '{s} sample(s), {n} question(s)',
    spFrom: 'From sample', spLockedNote: 'Highlighted parts come from the sample’s locked areas (meaning should match the sample); check them carefully.',
    trHint2: 'The scheduler translates on its next run (chat, DRC and remark via DMS, the rest via LLM)', trSent: 'Sent for translation. The scheduler will translate on its next run and notify the group.', trWaiting: 'Waiting for the scheduler to translate the English; content cannot be edited until then.', trCancel: 'Cancel translation',
  });
  const reqChip = (s) => `<span class="chip ${s === 'done' ? 'ok' : s === 'failed' ? 'warn' : s === 'processing' || s === 'queued' ? 'info' : ''}">${esc(t('r_' + s))}</span>`;
  const smChip = (s) => `<span class="chip ${s === 'active' ? 'ok' : s === 'pending' ? 'info' : 'warn'}">${esc(t('sm_' + s))}</span>`;
  let libMeta = null;
  async function getLibMeta() { if (!libMeta) { libMeta = await api('t_topics'); dmsRules = libMeta.dms || dmsRules; } return libMeta; }
  const libFilter = { topic: '', tag: '', q: '' };
  /** 新增標籤（TW 講師）：回傳新標籤或 null */
  function addTagDialog(meta, topicId, tag) {
    const edit = !!tag, inactive = edit && !!tag.inactive;
    return modal(`<h2>${esc(t(edit ? 'editTagTitle' : 'addTagTitle'))}${inactive ? ` <span class="chip warn">${esc(t('tagInactive'))}</span>` : ''}</h2>
      <form id="tf" class="form" style="margin-top:12px">
        <label class="k" for="tg_topic">${esc(t('topic'))}</label><select id="tg_topic" ${edit ? 'disabled' : ''}>${meta.topics.map((x) => `<option value="${esc(x.topicId)}" ${x.topicId === (edit ? tag.topicId : topicId) ? 'selected' : ''}>${esc(L(x.name))}</option>`).join('')}</select>
        <label class="k" for="tg_zh">${esc(t('tagNameZh'))}</label><input id="tg_zh" maxlength="20" required placeholder="${esc(t('tagNameZhPh'))}" value="${edit ? esc(tag.name.zh) : ''}">
        <label class="k" for="tg_en">${esc(t('tagNameEn'))}</label><input id="tg_en" maxlength="40" required placeholder="${esc(t('tagNameEnPh'))}" value="${edit ? esc(tag.name.en) : ''}">
        <label class="k" for="tg_desc">${esc(t('tagDesc'))}</label><textarea id="tg_desc" rows="2" maxlength="200" placeholder="${esc(t('tagDescPh'))}" style="border:1px solid var(--line2);border-radius:8px;padding:8px">${edit ? esc(tag.desc || '') : ''}</textarea>
      </form>
      <div class="small muted" style="margin-top:8px">${esc(t(edit ? 'editTagHint' : 'tagHint'))}</div>
      <div class="row" style="margin-top:12px">${edit ? `<button class="btn ${inactive ? '' : 'danger'}" id="tg_act" type="button">${esc(t(inactive ? 'tagEnable' : 'tagDisable'))}</button>` : ''}<span class="spacer"></span><button class="btn" data-close="">${esc(t('cancel'))}</button><button class="btn brand" id="tg_ok" type="button">${esc(t(edit ? 'save' : 'add'))}</button></div>`,
    { onMount: (el, close) => {
      $('#tg_zh', el).focus();
      const go = async () => {
        const zh = $('#tg_zh', el).value.trim(), en = $('#tg_en', el).value.trim();
        if (!zh || !en) { toast(t('tagNeedNames'), 3000); return; }
        const btn = $('#tg_ok', el); btn.disabled = true;
        try {
          const r = edit ? await api('tw_updateTag', { tagId: tag.tagId, nameZh: zh, nameEn: en, descZh: $('#tg_desc', el).value.trim() })
            : await api('tw_addTag', { topicId: $('#tg_topic', el).value, nameZh: zh, nameEn: en, descZh: $('#tg_desc', el).value.trim() });
          toast(t(edit ? 'tagSaved' : 'tagAdded', { name: zh })); close(r.tag);
        } catch (e) { toast(e.message, 4000); btn.disabled = false; }
      };
      $('#tg_ok', el).onclick = go;
      if (edit) $('#tg_act', el).onclick = async () => {
        if (!inactive && !(await confirmBox(t('tagDisableConfirm', { name: tag.name.zh }), t('tagDisable'), t('cancel'), true))) return;
        try { const r = await api('tw_updateTag', { tagId: tag.tagId, active: inactive }); toast(t(inactive ? 'tagEnabled' : 'tagDisabled', { name: tag.name.zh })); close(r.tag); }
        catch (e) { toast(e.message, 4000); }
      };
      $('#tf', el).addEventListener('submit', (e) => { e.preventDefault(); go(); });
    } });
  }

  async function viewLibrary() {
    if (me.role !== 'tw') { shell('library', `<div class="banner warn">${esc(t('reviewOnlyTw'))}</div>`); return; }
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const hasCases = !!window.RRQP_CASES;
    const tab = ['pending', 'active', 'requests'].concat(hasCases ? ['cases'] : []).includes(params.get('tab')) ? params.get('tab') : (hasCases ? 'cases' : 'pending');
    const main = shell('library', `<div class="row"><h1>${esc(t('library'))}</h1><span class="spacer"></span>${refreshBtn('reload')}</div>
      <div class="tabs">${hasCases ? `<a class="tab ${tab === 'cases' ? 'on' : ''}" href="#/library?tab=cases">${esc(t('libCases'))} <span id="cqNP"></span></a>` : ''}<a class="tab ${tab === 'pending' ? 'on' : ''}" href="#/library?tab=pending">${esc(t('libPending'))} <span id="pn"></span></a><a class="tab ${tab === 'active' ? 'on' : ''}" href="#/library?tab=active">${esc(t('libActive'))}</a><a class="tab ${tab === 'requests' ? 'on' : ''}" href="#/library?tab=requests">${esc(t('libRequests'))}</a></div>
      <div id="lb"><div class="empty-state"><span class="spin"></span></div></div>`);
    $('#reload').onclick = () => viewLibrary();
    if (liveOff) { liveOff(); liveOff = null; }
    if (tab === 'cases') return window.RRQP_CASES.list($('#lb'), 'pending', caseCtx());
    let meta, d;
    try { [meta, d] = await Promise.all([getLibMeta(), tab === 'requests' ? api('tw_listRequests') : api('tw_listSamples')]); } catch (e) { showError(e, $('#lb')); return; }
    const tagName = (id) => L((meta.tags.concat(meta.inactiveTags || []).find((x) => x.tagId === id) || {}).name) || id;
    if (tab !== 'requests') {
      const pend = d.samples.filter((s) => s.status === 'pending');
      $('#pn').innerHTML = pend.length ? `<span class="cnt g" title="待審 ${pend.length}">${pend.length}</span>` : '';
      const all = tab === 'pending' ? pend : d.samples.filter((s) => s.status !== 'pending');
      // 範例索引有變動（例如排程送來新的待審範例）就自動重新整理；正在搜尋輸入時不打斷
      const liveSamples = (cur) => {
        if (!DB() || !DB().live) return;
        let last = JSON.stringify(cur);
        liveOff = DB().live.sampleIndex((rows) => {
          const j = JSON.stringify(rows); if (j === last) return; last = j;
          if (!/^#\/library(\?|$)/.test(location.hash)) return;
          if (document.activeElement && document.activeElement.id === 'lq') return;
          viewLibrary();
        });
      };
      if (!all.length) { $('#lb').innerHTML = `<div class="card empty-state">${esc(t(tab === 'pending' ? 'noPending' : 'noActive'))}</div>`; liveSamples(d.samples); return; }
      const f = libFilter;                        // 篩選條件在切換分頁 / 重新整理時保留
      $('#lb').innerHTML = `<div class="lib-grid"><aside class="card lib-side" id="ls"></aside>
        <div class="lib-main"><div class="lib-search"><input id="lq" type="search" placeholder="${esc(t('libSearchPh'))}" value="${esc(f.q)}" aria-label="${esc(t('libSearchPh'))}"><span class="small muted" id="lc"></span></div><div id="ll"></div></div></div>`;
      const inScope = (s) => !f.topic || s.topicId === f.topic;
      const drawSide = () => {
        $('#ls').innerHTML = `<div class="lib-side-hd"><b>${esc(t('libTopicTags'))}</b><button class="btn sm" id="addTag" type="button">${esc(t('libAddTag'))}</button></div>
          <button type="button" class="lib-row ${!f.topic ? 'on' : ''}" data-topic="" data-tag=""><span>${esc(t('libAll'))}</span><span class="n">${all.length}</span></button>
          ${meta.topics.filter((tp) => tp.usage.includes('sample') || all.some((s) => (s.topicId || 'agreement') === tp.topicId)).map((tp) => {
            const mine = all.filter((s) => (s.topicId || 'agreement') === tp.topicId);
            const tags = meta.tags.filter((x) => x.topicId === tp.topicId);
            const untagged = mine.filter((s) => !s.tags.length).length;
            const off = (meta.inactiveTags || []).filter((x) => x.topicId === tp.topicId);
            const row = (tag, label, n, editable, dim) => `<div class="lib-item ${dim ? 'off' : ''}"><button type="button" class="lib-row ${f.topic === tp.topicId && f.tag === tag ? 'on' : ''}" data-topic="${esc(tp.topicId)}" data-tag="${esc(tag)}"><span>${esc(label)}</span><span class="n">${n}</span></button>${editable ? `<button type="button" class="lib-edit" data-edit="${esc(tag)}" title="${esc(t('editTagTitle'))}" aria-label="${esc(t('editTagTitle'))}：${esc(label)}">${lang === 'zh' ? '編輯' : 'Edit'}</button>` : ''}</div>`;
            return `<div class="lib-grp">${esc(L(tp.name))}</div>${row('', t('libAllInTopic'), mine.length)}
              ${tags.map((x) => row(x.tagId, L(x.name), mine.filter((s) => s.tags.includes(x.tagId)).length, true)).join('')}
              ${untagged ? row('-', t('libUntagged'), untagged) : ''}
              ${off.length ? `<div class="lib-sub">${esc(t('tagInactive'))}</div>` + off.map((x) => row(x.tagId, L(x.name), mine.filter((s) => s.tags.includes(x.tagId)).length, true, true)).join('') : ''}`;
          }).join('')}`;
        $$('#ls [data-topic]').forEach((b) => b.addEventListener('click', () => { f.topic = b.dataset.topic; f.tag = b.dataset.tag; drawSide(); drawList(); }));
        $$('#ls [data-edit]').forEach((b) => b.addEventListener('click', () => {
          const tg = meta.tags.find((x) => x.tagId === b.dataset.edit) || Object.assign({ inactive: true }, (meta.inactiveTags || []).find((x) => x.tagId === b.dataset.edit));
          addTagDialog(meta, tg.topicId, tg).then((r) => { if (r) { libMeta = null; topicsCache = null; viewLibrary(); } });
        }));
        $('#addTag').onclick = () => addTagDialog(meta, f.topic || (meta.topics[0] || {}).topicId).then((tg) => { if (tg) { libMeta = null; topicsCache = null; f.topic = tg.topicId; f.tag = tg.tagId; viewLibrary(); } });
      };
      const drawList = () => {
        const q = f.q.trim().toLowerCase();
        const list = all.filter((s) => inScope(s)
          && (!f.tag || (f.tag === '-' ? !s.tags.length : s.tags.includes(f.tag)))
          && (!q || [s.sampleId, s.pointZh, s.answer, s.changeHint, s.requestedBy, s.approvedBy, ...s.tags.map(tagName)].join(' ').toLowerCase().includes(q)));
        $('#lc').textContent = t('libCount', { n: list.length, all: all.length });
        if (!list.length) { $('#ll').innerHTML = `<div class="card empty-state">${esc(t('libNoMatch'))}</div>`; return; }
        $('#ll').innerHTML = `<div class="card scroll-x"><table class="list"><thead><tr><th>${esc(t('colSampleId'))}</th><th>${esc(t('colPoint'))}</th><th>${esc(t('colAnswer2'))}</th><th>${esc(t('colTags'))}</th>${tab === 'pending' ? `<th>${esc(t('yourExpect'))}</th>` : ''}<th>${esc(t('colStatus2'))}</th><th class="hide-sm">${esc(t('colBy'))}</th></tr></thead><tbody>${
          list.map((s) => {
            const diff = tab === 'pending' && s.wantedTags && s.wantedTags.length && !s.wantedTags.every((x) => s.tags.includes(x));
            return `<tr class="click" data-s="${esc(s.sampleId)}"><td><b>${esc(s.sampleId)}</b>${s.source === 'seed' ? ' <span class="chip">seed</span>' : ''}${s.fromSample ? ` <span class="chip" title="${esc(t('copySample'))}">${lang === 'zh' ? '複製自' : 'From'} ${esc(s.fromSample)}</span>` : ''}${s.importNotes ? ` <span class="chip warn" title="${esc(t('impNotesTitle'))}">! ${s.importNotes}</span>` : ''}</td><td>${esc(s.pointZh)}</td><td class="small">${esc(s.answer)}</td>
              <td class="small">${s.tags.map((x) => `<span class="chip" style="margin:1px">${esc(tagName(x))}</span>`).join('')}</td>
              ${tab === 'pending' ? `<td class="small">${(s.wantedTags || []).map((x) => esc(tagName(x))).join('、')}${diff ? ' <span class="chip warn">≠</span>' : ''}</td>` : ''}
              <td>${smChip(s.status)}</td><td class="hide-sm small muted">${esc(s.requestedBy || s.approvedBy || '')}</td></tr>`;
          }).join('')}</tbody></table></div>`;
        $$('#ll [data-s]').forEach((r) => r.addEventListener('click', () => { location.hash = '#/library/' + r.dataset.s; }));
      };
      $('#lq').addEventListener('input', (e) => { f.q = e.target.value; drawList(); });
      drawSide(); drawList();
      liveSamples(d.samples);
      return;
    }
    // 申請匯入（V3）：同一張表單申請「DMS 考題」與「DMS 範例」，預設 DMS 考題；送出時分別寫進兩邊的申請
    const topicOpts = meta.topics.filter((x) => x.active && x.usage.includes('sample')).map((x) => `<option value="${esc(x.topicId)}">${esc(L(x.name))}</option>`).join('');
    $('#lb').innerHTML = `<form class="card pad" id="rf" style="display:flex;flex-direction:column;gap:14px"><h2>${esc(t('reqTitle'))}</h2><div class="small muted">${esc(t('reqHint'))}</div>
        <div class="form">
          <span class="k">${esc(t('reqUsage'))}</span><div class="tags">
            <label class="tag-opt on"><input type="checkbox" id="r_case" checked> ${esc(t('reqUseCase'))}</label>
            <label class="tag-opt"><input type="checkbox" id="r_smp"> ${esc(t('reqUseSample'))}</label></div>
          <label class="k" for="r_ids">${esc(t('returnIds'))}</label><div><textarea id="r_ids" rows="5" class="mono" style="width:min(520px,100%);border:1px solid var(--line2);border-radius:8px;padding:8px" placeholder="246771802264043  2026-10-20 14:30&#10;2510150001234567  2026-10-18 09:05"></textarea>
            <div class="small muted" style="margin-top:4px;max-width:520px">${esc(t('cutoffHelp'))}</div>
            <div class="small" id="r_one" style="margin-top:4px;color:var(--warn)">${esc(t('reqCaseOneHint'))}</div>
            <label class="small" style="display:flex;gap:6px;align-items:center;margin-top:6px"><input type="checkbox" id="r_nocut"> ${esc(t('noCutoff'))}</label>
            <div id="r_prev" class="small" style="margin-top:6px"></div></div>
          <label class="k" for="r_prevIds" data-for="case">${esc(t('reqPrevIds'))}</label><div data-for="case"><input type="text" id="r_prevIds" class="mono" style="width:min(520px,100%)" placeholder="246771802264043, 246771802264044">
            <div class="small muted" style="margin-top:4px;max-width:520px">${esc(t('reqPrevHint'))}</div></div>
          <label class="k" for="r_topic" data-for="smp">${esc(t('topic'))}</label><select id="r_topic" data-for="smp">${topicOpts}</select>
          <span class="k" data-for="smp">${esc(t('wantedTags'))}</span><div class="tags" id="r_tags" data-for="smp"></div>
          <label class="k" for="r_note">${esc(t('reqNote'))}</label><input type="text" id="r_note" maxlength="200" placeholder="${esc(t('reqNotePh'))}">
        </div><div id="r_err" class="banner err" hidden></div>
        <div class="row"><button class="btn brand" type="submit" id="r_go">${esc(t('submitReq'))}</button></div></form>
      <div class="card scroll-x" id="rl"></div>`;
    const drawTags = () => { $('#r_tags').innerHTML = meta.tags.filter((x) => x.topicId === $('#r_topic').value).map((x) => `<label class="tag-opt"><input type="checkbox" value="${esc(x.tagId)}"> ${esc(L(x.name))}</label>`).join('');
      $$('#r_tags input').forEach((c) => c.addEventListener('change', () => c.parentElement.classList.toggle('on', c.checked))); };
    drawTags(); $('#r_topic').onchange = drawTags;
    // 用途：勾了 DMS 考題才顯示「前幾次申退」，勾了範例才顯示主題與預期分類
    const drawUsage = () => {
      const wc = $('#r_case').checked, ws = $('#r_smp').checked;
      $('#r_case').parentElement.classList.toggle('on', wc); $('#r_smp').parentElement.classList.toggle('on', ws);
      $$('#rf [data-for="case"]').forEach((el) => { el.hidden = !wc; });
      $$('#rf [data-for="smp"]').forEach((el) => { el.hidden = !ws; });
      $('#r_one').hidden = !wc;
    };
    $('#r_case').onchange = drawUsage; $('#r_smp').onchange = drawUsage; drawUsage();
    /** 解析申請清單：每行「Return ID [日期 時間]」，時間為台北時間 */
    const parseReq = (txt) => {
      const items = [], bad = [];
      String(txt || '').split(/\n/).map((x) => x.trim()).filter(Boolean).forEach((line) => {
        const m = /^(\d{6,20})(?:[\s,;\t]+(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?\s*$/.exec(line);
        if (!m) { bad.push(line); return; }
        let at = null;
        if (m[2]) {
          const p2 = (n) => String(n).padStart(2, '0');
          at = Date.parse(`${m[2]}-${p2(m[3])}-${p2(m[4])}T${p2(m[5])}:${m[6]}:${m[7] || '00'}+08:00`);
          if (!Number.isFinite(at)) { bad.push(line); return; }
        }
        items.push({ returnId: m[1], cutoffAt: at });
      });
      return { items, bad };
    };
    const fmtTW = (ms) => { const x = new Date(ms + 8 * 3600e3).toISOString().replace('T', ' '); return x.slice(17, 19) === '00' ? x.slice(0, 16) : x.slice(0, 19); };
    const preview = () => {
      const { items, bad } = parseReq($('#r_ids').value);
      const noT = items.filter((x) => x.cutoffAt === null).length;
      $('#r_prev').innerHTML = !items.length && !bad.length ? '' : `${items.length ? `<span class="chip">${esc(t('cutoffCount', { n: items.length, c: items.length - noT }))}</span>` : ''}
        ${noT ? ` <span class="chip ${$('#r_nocut').checked ? '' : 'warn'}">${esc(t('cutoffMissing', { n: noT }))}</span>` : ''}${bad.length ? `<div style="color:var(--err);margin-top:4px">${esc(t('cutoffBad'))}：${bad.map(esc).join('、')}</div>` : ''}`;
    };
    $('#r_ids').addEventListener('input', preview); $('#r_nocut').addEventListener('change', preview);
    // 申請紀錄：範例（Rxxxx）與DMS 考題（CRxxxx）合併成一張表，依申請時間排序
    const caseCut = (r) => (r.cutoffAt ? esc(t('cutoffAtLabel', { t: fmtTW(r.cutoffAt) })) : r.noCutoff ? esc(t('noCutoffShort')) : '');
    const merge = (sr, cr) => sr.map((r) => Object.assign({ kind: 'sample' }, r)).concat(cr.map((r) => Object.assign({ kind: 'case' }, r)))
      .sort((a, b) => (b.requestedAt || 0) - (a.requestedAt || 0));
    let sReqs = d.requests, cReqs = [];
    try { cReqs = (await api('c_listRequests')).requests; } catch (_) { /* DMS 考題申請讀不到時只顯示範例 */ }
    const reload = async () => { [sReqs, cReqs] = await Promise.all([api('tw_listRequests').then((x) => x.requests), api('c_listRequests').then((x) => x.requests).catch(() => cReqs)]); drawReqs(merge(sReqs, cReqs)); };
    const canRetry = (r) => r.returnId && (r.status === 'failed' || (r.kind === 'case' && r.status === 'cancelled')
      || (r.status === 'processing' && Date.now() - (r.updatedAt || 0) > (r.kind === 'case' ? 60 : 15) * 60000));
    const canDel = (r) => me.can.request && (r.kind === 'case' ? ['queued', 'failed', 'cancelled'] : ['queued', 'failed', 'cancelled', 'deleted']).includes(r.status);
    function drawReqs(reqs) {
      if (!reqs.length) { $('#rl').innerHTML = `<div class="empty-state">${esc(t('noReq'))}</div>`; return; }
      $('#rl').innerHTML = `<table class="list"><thead><tr><th>${esc(t('colReq'))}</th><th>${esc(t('reqUsage'))}</th><th>${esc(t('colRid'))}</th><th>${esc(t('colStatus2'))}</th><th>${esc(t('colWantedNote'))}</th><th class="hide-sm">${esc(t('colBy'))}</th><th>${esc(t('colResult'))}</th><th></th></tr></thead><tbody>${
        reqs.map((r) => `<tr><td><b>${esc(r.requestId)}</b><div class="small soft">${esc(dt(r.requestedAt))}</div></td>
          <td><span class="chip ${r.kind === 'case' ? 'brand' : ''}">${esc(t(r.kind === 'case' ? 'reqKindCase' : 'reqKindSample'))}</span></td>
          <td class="mono small">${r.returnId ? esc(r.returnId) : `<span class="soft">${esc(t('ridCleared'))}</span>`}<div class="soft" style="font-family:inherit">${r.kind === 'case' ? caseCut(r) : r.cutoffAt ? esc(t('cutoffAtLabel', { t: fmtTW(r.cutoffAt) })) : r.noCutoff ? esc(t('noCutoffShort')) : ''}</div></td>
          <td>${reqChip(r.status)}${r.reason ? `<div class="small" style="color:var(--err)">${esc(r.reason)}</div>` : ''}</td>
          <td class="small">${r.kind === 'case' ? (r.prevIds.length ? `${esc(t('reqPrevShort'))}：<span class="mono">${esc(r.prevIds.join(', '))}</span>` : '') : r.wantedTags.map((x) => esc(tagName(x))).join('、')}${r.note ? `<div class="soft">${esc(r.note)}</div>` : ''}</td>
          <td class="hide-sm small muted">${esc(r.requestedBy)}</td>
          <td>${r.kind === 'case' ? (r.caseId ? `<a href="#/case/${esc(r.caseId)}">${esc(r.caseId)}</a>` : '') : r.sampleId ? `<a href="#/library/${esc(r.sampleId)}">${esc(r.sampleId)}</a>` : ''}</td>
          <td style="text-align:right;white-space:nowrap">${canRetry(r) ? `<button class="btn sm" data-retry="${esc(r.requestId)}" data-kind="${r.kind}" ${r.status === 'processing' ? `title="${esc(t('stuckHint'))}"` : ''}>${esc(t('retry'))}</button> ` : ''}${r.status === 'queued' || r.status === 'failed' ? `<button class="btn sm ghost danger" data-cancel="${esc(r.requestId)}" data-kind="${r.kind}">${esc(t('cancel'))}</button>` : ''}${canDel(r) ? ` <button class="btn sm ghost danger" data-rdel="${esc(r.requestId)}">${esc(t('del'))}</button>` : ''}</td></tr>`).join('')}</tbody></table>
        ${reqs.some((r) => canDel(r) && r.status !== 'queued') ? `<div class="row" style="padding:10px 14px"><span class="small muted">${esc(t('reqDelHint'))}</span><span class="spacer"></span><button class="btn sm ghost danger" id="rdelAll">${esc(t('reqDelAll', { n: reqs.filter((r) => canDel(r) && r.status !== 'queued').length }))}</button></div>` : ''}`;
      $$('[data-retry]').forEach((b) => b.addEventListener('click', async () => { try { await api(b.dataset.kind === 'case' ? 'c_retryRequest' : 'tw_retryRequest', { requestId: b.dataset.retry }); await reload(); } catch (e) { toast(e.message, 4000); } }));
      $$('[data-cancel]').forEach((b) => b.addEventListener('click', async () => { try { await api(b.dataset.kind === 'case' ? 'c_cancelRequest' : 'tw_cancelRequest', { requestId: b.dataset.cancel }); await reload(); } catch (e) { toast(e.message, 4000); } }));
      // 刪除：範例申請一次刪多筆；DMS 考題申請逐筆刪
      const delReqs = async (ids) => {
        if (!(await confirmBox(t('reqDelConfirm', { ids: ids.join('、') }), t('del'), t('cancel'), true))) return;
        try {
          const cs = ids.filter((x) => /^CR/.test(x)), ss = ids.filter((x) => !/^CR/.test(x));
          if (ss.length) await api('tw_deleteRequests', { requestIds: ss });
          for (const id of cs) await api('c_deleteRequest', { requestId: id });
          toast(t('reqDelDone', { n: ids.length })); await reload();
        } catch (e) { toast(e.message, 5000); }
      };
      $$('[data-rdel]').forEach((b) => b.addEventListener('click', () => delReqs([b.dataset.rdel])));
      const ra = $('#rdelAll'); if (ra) ra.onclick = () => delReqs(reqs.filter((r) => canDel(r) && r.status !== 'queued').map((r) => r.requestId));
    }
    drawReqs(merge(sReqs, cReqs));
    // 申請狀態有變動（排程處理中、完成、失敗）就自動更新列表
    if (DB() && DB().live) {
      let lastS = JSON.stringify(sReqs), lastC = JSON.stringify(cReqs);
      const offS = DB().live.requests((rows) => { const j = JSON.stringify(rows); if (j === lastS) return; lastS = j; sReqs = rows; if ($('#rl')) drawReqs(merge(sReqs, cReqs)); });
      const offC = DB().live.caseRequests ? DB().live.caseRequests((rows) => { const j = JSON.stringify(rows); if (j === lastC) return; lastC = j; cReqs = rows; if ($('#rl')) drawReqs(merge(sReqs, cReqs)); }) : null;
      liveOff = () => { offS && offS(); offC && offC(); };
    }
    $('#rf').addEventListener('submit', async (e) => {
      e.preventDefault(); $('#r_go').disabled = true; $('#r_err').hidden = true;
      const wantCase = $('#r_case').checked, wantSmp = $('#r_smp').checked;
      const msgs = [];
      try {
        if (!wantCase && !wantSmp) throw new Error(t('reqPickUsage'));
        const pr = parseReq($('#r_ids').value);
        if (pr.bad.length) throw new Error(t('cutoffBad') + '：' + pr.bad.join('、'));
        if (!pr.items.length) throw new Error(t('reqNoIds'));
        if (wantCase && pr.items.length > 1) throw new Error(t('reqCaseOne'));
        const note = $('#r_note').value.trim();
        if (wantCase) {
          const x = pr.items[0];
          const r = await api('c_request', { returnId: x.returnId, cutoffAt: x.cutoffAt, noCutoff: $('#r_nocut').checked, prevIds: $('#r_prevIds').value, note });
          msgs.push(t('reqCaseAdded', { id: r.requestId }));
        }
        if (wantSmp) {
          try {
            const r = await api('tw_requestSamples', { items: pr.items, noCutoff: $('#r_nocut').checked, topicId: $('#r_topic').value,
              wantedTags: $$('#r_tags input:checked').map((c) => c.value), note });
            msgs.push(t('reqAdded', { n: r.added }) + (r.duplicates.length ? '；' + t('reqDup', { ids: r.duplicates.join(', ') }) : ''));
          } catch (err) { if (msgs.length) throw new Error(msgs.join('；') + '。' + t('reqSmpFailed') + err.message); throw err; }
        }
        toast(msgs.join('；'), 5000);
        $('#r_ids').value = ''; $('#r_note').value = ''; $('#r_prevIds').value = ''; $('#r_nocut').checked = false; preview(); $('#r_go').disabled = false;
        await reload();
      } catch (err) {
        $('#r_err').textContent = err.message; $('#r_err').hidden = false; $('#r_go').disabled = false;
        if (msgs.length) { $('#r_ids').value = ''; preview(); reload().catch(() => {}); }
      }
    });
  }

  async function viewSample(id) {
    if (me.role !== 'tw') { shell('library', `<div class="banner warn">${esc(t('reviewOnlyTw'))}</div>`); return; }
    const main = shell('library', `<div class="empty-state"><span class="spin"></span></div>`);
    let meta, s;
    try { [meta, { sample: s }] = await Promise.all([getLibMeta(), api('tw_getSample', { sampleId: id })]); } catch (e) { showError(e); return; }
    let work = { tags: s.tags.slice(), changeHint: s.changeHint, question: clone(s.question) }, dirty = false, qDirty = false, editing = false, ed = null;
    /** 有沒有真的改過：和目前存檔的內容比（改了又改回去就不算）；不跳提醒，「儲存」按鈕亮起表示有未儲存的修改 */
    const canon = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((a, x) => { a[x] = v[x]; return a; }, {}) : v));
    const snapOf = (x) => canon({ tags: (x.tags || []).slice().sort(), hint: x.changeHint || '', q: x.question });
    const isDirty = () => editing || snapOf(work) !== snapOf(s);
    leaveGuard = () => { if (isDirty()) toast(t('unsavedDropped'), 4000); return true; };
    const tagName = (x) => L((meta.tags.concat(meta.inactiveTags || []).find((y) => y.tagId === x) || {}).name) || x;
    /** 判斷重點與正解只存在題目內：表單直接改 work.question */
    const qPointZh = () => String((work.question.point && work.question.point.zh) || '');
    const qOptions = () => (work.question.options || []);
    function draw() {
      dirty = isDirty();
      if (editing) {   // 原地編輯（V2.3）：只留標題列與編輯器
        main.innerHTML = `<div class="row"><span class="soft">← ${esc(t('library'))}</span><h1>${esc(s.sampleId)}</h1>${smChip(s.status)}<span class="spacer"></span>
          <button class="btn" id="ceCancel">${esc(t('cancel'))}</button><button class="btn brand" id="ceSave">${esc(t('save'))}</button></div><div id="ce_host"></div>`;
        ed = caseEditor($('#ce_host'), work.question, { rules: meta.dms, locks: true, keyTodo: true, onDirty: () => { dirty = true; } });
        $('#ceCancel').onclick = () => { editing = false; dirty = false; work.question = clone(s.question); draw(); window.scrollTo({ top: 0 }); };
        $('#ceSave').onclick = async () => {
          const r = ed.get(); if (r.errors) return;
          work.question = r.question; qDirty = true; dirty = true; editing = false;
          if (!(await save())) { editing = true; return; }
          window.scrollTo({ top: 0 });
        };
        return;
      }
      const sg = s.suggest, q = work.question, trw = !!s.translateWanted, { left, req } = caseHtml(q, trw ? 'show' : 'edit'), grp = topicGroup(meta, s.topicId);
      const nLock = DB().locks ? DB().locks.count(q) : 0, nEn = metaOf(s).enPending.length;
      const diff = s.wantedTags && s.wantedTags.length && sg && !s.wantedTags.every((x) => (sg.tags || []).includes(x));
      const opts = (q.options || []).map((o) => `<div class="opt ${o.id === q.answer ? 'correct' : ''}"><b>${esc(o.id)}.</b> ${esc(L(o.text))}${o.id === q.answer ? `<span class="hint">${esc(t('correct'))}</span>` : ''}</div>`).join('');
      // ── 審核進度（V2.3）：把要處理的事照順序排成 5 步 ──
      const all = DB() && DB().check ? DB().check(q, meta.dms || dmsNow(), { allowEmptyEn: true }).errors : [];
      const { errors: errs, todo } = DB() && DB().splitKeyTodo ? DB().splitKeyTodo(all) : { errors: all, todo: [] };
      const pending = s.status === 'pending';
      const masks = pending ? (s.importNotes || []).filter((n) => n.level === 'mask') : [];
      const warnAll = pending ? (s.importNotes || []).filter((n) => n.level === 'warn') : [];
      const INFO_RE = /^(（核對用）|申請金額 .*與申退品項小計|買家在申請中附了照片|買家申請附了 .*已留下區塊|聊聊有 \d+ 則照片|已略過 \d+ 則|判斷時點 [\d\- :]+：(已移除|之後沒有))/;
      const warns = warnAll.filter((n) => !INFO_RE.test(n.text)), info = warnAll.filter((n) => INFO_RE.test(n.text));
      const freeTxt = (n) => { const m = /^(order|request)\.items\[(\d+)\]\.price is 0/.exec(n.text); return m ? t(m[1] === 'order' ? 'impFreeO' : 'impFreeR', { n: Number(m[2]) + 1 }) : n.text; };
      const nSub = todo.filter((e) => /^subAnswers\./.test(e)).length, noAns = todo.some((e) => /^answer /.test(e)), noPoint = todo.some((e) => /^point/.test(e));
      const ok1 = !todo.length, ok2 = nLock > 0, ok4 = !nEn && !trw;
      const canAppr = ok1 && ok4 && !errs.length && !dirty;
      const step = (n, state, title, body, act) => `<div class="st ${state}"><div class="n"><i>${n}</i><span>${esc(title)}</span>${act ? `<span class="act">${act}</span>` : ''}</div><div class="d">${body}</div></div>`;
      const s1 = ok1 ? esc(t('stKeyOk')) : `<b>${esc([nSub && t('todoSub', { n: nSub, m: (q.group || []).length }), noAns && t('todoAns'), noPoint && t('todoPoint')].filter(Boolean).join('、'))}</b><br>${esc(t('stKeyHow'))}`;
      const s2 = ok2 ? esc(t('lkCount', { n: nLock })) : `<b>${esc(t('stLockNone'))}</b><br>${esc(t('stLockHow'))}`;
      const s3 = [errs.length ? `<b>${esc(t('impErrs'))}</b><br>${errs.slice(0, 6).map(esc).join('<br>')}` : '',
        masks.length ? `<b>${esc(t('impMasked'))}</b><br>${masks.map((n) => '・' + esc(pathLabel(n.path)) + '：' + esc(n.text)).join('<br>')}` : '',
        warns.length ? warns.map((n) => '・' + esc(freeTxt(n))).join('<br>') : '',
        !errs.length && !masks.length && !warns.length ? esc(t('stCheckNone')) : '',
        info.length ? `<details class="soft"><summary style="cursor:pointer">${esc(t('impInfo', { n: info.length }))}</summary>${info.map((n) => '・' + esc(n.text)).join('<br>')}</details>` : ''].filter(Boolean).join('<br>');
      const s4 = trw ? `<b>${esc(t('stTrWait'))}</b>`
        : nEn ? `<b>${esc(t('stTrN', { n: nEn }))}</b>${s.translateNote ? `<br><span style="color:var(--err)">${esc(s.translateNote)}</span>` : ''}${ok1 ? '' : `<br><span class="soft">${esc(t('stTrAfter'))}</span>`}
          <details class="soft"><summary style="cursor:pointer">${esc(t('stTrWhich'))}</summary>${metaOf(s).enPending.map((p) => esc(pathLabel(p))).join('、')}</details>`
        : esc(t('stTrOk'));
      const a4 = trw ? `<button class="btn sm" id="trCancel">${esc(t('trCancel'))}</button>` : nEn ? `<button class="btn sm primary" id="trSend" ${ok1 ? '' : 'disabled'} title="${esc(t('trHint'))}">${esc(t('trSendShort'))}</button>` : '';
      const s5 = s.status === 'active' ? `${esc(t('stApproved'))}${s.approvedBy ? `<br><span class="soft">${esc(s.approvedBy)}</span>` : ''}`
        : `<span class="soft">${esc(t(canAppr ? (ok2 ? 'stApprReady' : 'stApprNoLock') : dirty ? 'stApprSave' : 'stApprWait'))}</span>`;
      const a5 = s.status === 'active' ? '' : `<button class="btn sm ok" id="appr" ${canAppr ? '' : 'disabled'}>${esc(s.status === 'pending' ? t('approve') : t('reactivate'))}</button>`;
      main.innerHTML = `<div class="row"><a href="#/library${s.status === 'pending' ? '?tab=pending' : '?tab=active'}">← ${esc(t('library'))}</a><h1>${esc(s.sampleId)}</h1>${smChip(s.status)}${s.source ? `<span class="chip">${esc(s.source)}</span>` : ''}${s.fromSample ? `<span class="chip">${lang === 'zh' ? '複製自' : 'From'} ${esc(s.fromSample)}</span>` : ''}
          <span class="spacer"></span>${grp && q.type !== 'G' ? `<button class="btn brand" id="toG" ${trw ? 'disabled' : ''}>${esc(t('grpConvert'))}</button>` : ''}<button class="btn" id="copyS" title="${esc(t('copyHint'))}">${esc(t('copySample'))}</button><button class="btn" id="qedit" ${trw ? 'disabled' : ''}>${esc(t('ceEdit'))}</button>
          ${me.can.sample || s.status === 'active' || pending ? `<details class="mmenu"><summary class="btn" >${esc(t('more'))}</summary><div class="mmenu-pop">
            ${pending ? `<button class="btn ghost danger" id="rej">${esc(t('reject'))}</button>` : s.status === 'active' ? `<button class="btn ghost danger" id="rej">${esc(t('deactivate'))}</button>` : ''}
            ${me.can.sample ? `<button class="btn ghost danger" id="delS">${esc(t('delSample'))}</button>` : ''}</div></details>` : ''}
          <button class="btn ${dirty && !trw ? 'brand' : ''}" id="save" ${dirty && !trw ? '' : 'disabled'} title="${esc(t(dirty ? 'saveHintOn' : 'saveHintOff'))}">${esc(t('save'))}</button></div>
        ${s.reviewNote ? `<div class="banner warn">${esc(s.reviewNote)}</div>` : ''}
        <div class="steps">
          ${step(1, ok1 ? 'done' : 'todo', t('stKey'), s1)}
          ${step(2, ok2 ? 'done' : 'todo', t('stLock'), s2)}
          ${step(3, errs.length ? 'todo' : (masks.length || warns.length) ? 'warn' : 'done', t('stCheck'), s3)}
          ${step(4, ok4 ? 'done' : 'todo', t('stTr'), s4, a4)}
          ${step(5, s.status === 'active' ? 'done' : '', t('stAppr'), s5, a5)}
        </div>
        ${diff ? `<div class="banner warn">${esc(t('diffWarn'))}</div>` : ''}
        ${s.criteriaGap ? `<div class="card pad gapcard"><div class="row"><b>${esc(t(s.criteriaGap.kind === 'ai_misread' ? 'gk_ai_misread' : 'gapTitle2'))}</b><span class="chip">${esc(t('gk_' + s.criteriaGap.kind))}</span><span class="small soft">${esc(t('gapFromTrainer'))}</span>
            ${s.criteriaGap.kind !== 'ai_misread' ? (s.gapState ? `<span class="chip ${s.gapState === 'added' ? 'ok' : ''}">${esc(t('gap_' + s.gapState))}</span><span class="spacer"></span><button class="btn sm ghost" id="gapReset">${esc(t('gapReset'))}</button>` : `<span class="spacer"></span><button class="btn sm ghost" id="gapIgnore">${esc(t('gapIgnore'))}</button><a class="btn sm brand" style="display:inline-flex;align-items:center;text-decoration:none" href="#/settings?tab=topic&topic=${esc(s.topicId)}&gap=${esc(s.sampleId)}">${esc(t('gapAdd'))}</a>`) : ''}</div>
          <div class="small" style="margin-top:6px">${esc(s.criteriaGap.situation)}</div>${s.criteriaGap.suggestion ? `<pre class="gapsug">${esc(s.criteriaGap.suggestion)}</pre>` : ''}</div>` : ''}
        ${sg && sg.criteriaGap && !(s.criteriaGap && s.criteriaGap.kind !== 'ai_misread') ? `<div class="card pad gapcard"><div class="row"><b>${esc(t('gapTitle'))}</b>${s.gapState ? `<span class="chip ${s.gapState === 'added' ? 'ok' : ''}">${esc(t('gap_' + s.gapState))}</span>` : ''}<span class="spacer"></span>
            ${s.gapState ? `<button class="btn sm ghost" id="gapReset">${esc(t('gapReset'))}</button>` : `<button class="btn sm ghost" id="gapIgnore">${esc(t('gapIgnore'))}</button><a class="btn sm brand" style="display:inline-flex;align-items:center;text-decoration:none" href="#/settings?tab=topic&topic=${esc(s.topicId)}&gap=${esc(s.sampleId)}">${esc(t('gapAdd'))}</a>`}</div>
          <div class="small" style="margin-top:6px">${esc(sg.criteriaGap.situation)}</div>${sg.criteriaGap.suggestion ? `<pre class="gapsug">${esc(sg.criteriaGap.suggestion)}</pre>` : ''}</div>` : ''}
        <div class="card pad libedit">
          <div class="form">
            <span class="k">${esc(t('noteTitle'))}</span><div>${s.note ? `<div style="white-space:pre-wrap">${esc(s.note)}</div>` : '<span class="soft">—</span>'}${s.requestedBy ? `<div class="small soft">${esc(s.requestedBy)}</div>` : ''}</div>
            <span class="k">${esc(t('colTags'))} <span class="soft">${esc(t('optional'))}</span></span><div class="tags" id="e_tags">${meta.tags.filter((x) => x.topicId === s.topicId).concat((meta.inactiveTags || []).filter((x) => work.tags.includes(x.tagId)).map((x) => Object.assign({}, x, { name: { zh: x.name.zh + '（' + t('tagInactive') + '）', en: x.name.en + ' (' + t('tagInactive') + ')' } }))).map((x) => `<label class="tag-opt ${work.tags.includes(x.tagId) ? 'on' : ''}"><input type="checkbox" value="${esc(x.tagId)}" ${work.tags.includes(x.tagId) ? 'checked' : ''}> ${esc(L(x.name))}</label>`).join('')}</div>
            <label class="k" for="e_point">${esc(t('point'))}${qPointZh().trim() ? '' : `<span class="tag-noans">${esc(t('todoFill'))}</span>`}</label><input type="text" id="e_point" value="${esc(qPointZh())}" maxlength="100">
            ${qOptions().length ? `<label class="k" for="e_ans">${esc(t('answer'))}${work.question.answer ? '' : `<span class="tag-noans">${esc(t('todoFill'))}</span>`}</label><select id="e_ans"><option value=""></option>${qOptions().map((o) => `<option value="${esc(o.id)}" ${work.question.answer === o.id ? 'selected' : ''}>${esc(o.id + '. ' + L(o.text))}</option>`).join('')}</select>` : ''}
            ${work.changeHint ? `<label class="k" for="e_hint">${esc(t('changeHint'))}</label><textarea id="e_hint" rows="2" style="width:100%;border:1px solid var(--line2);border-radius:8px;padding:8px" placeholder="${esc(t('changeHintPh'))}">${esc(work.changeHint)}</textarea>` : ''}
          </div><div id="e_err" class="banner err" hidden></div></div>
        ${sg ? `<div class="card pad"><h4>${esc(t('aiSuggest'))}</h4>${(sg.tags || []).map((x) => `<span class="chip info" style="margin:2px">${esc(tagName(x))}</span>`).join('')}
            <div style="margin-top:6px"><b>${esc(sg.answer || '')}</b> · ${esc(sg.pointZh || '')}</div><div class="small muted">${esc(sg.reason || '')}</div>
            <button class="btn sm" id="applyAi" style="margin-top:8px">${esc(t('applyAi'))}</button></div>` : ''}
        <div class="small soft" style="margin:-2px 2px 0">${esc(t(trw ? 'lkWaitHint' : 'lkHint'))}</div>
        <div class="card detail"><div class="qbody"><div>${left}</div><div>${req}${opts ? `<h4>${esc(t('options'))}</h4>${opts}` : ''}
          ${q.type === 'G' ? `<h4>${esc(t('grpTitle', { n: (q.group || []).length }))} <span class="soft">· ${esc(t('grpKeyHint'))}</span></h4>${groupHtml(q, 'key')}` : ''}
          ${[['point', 'qPointIn'], ['modelAnswer', 'modelAnswer'], ['rubric', 'rubric'], ['explanation', 'explanation']].map(([k, lab]) => (q[k] && L(q[k]) ? `<h4>${esc(t(lab))}</h4><div class="box" style="white-space:pre-wrap">${esc(L(q[k]))}</div>` : '')).join('')}</div></div></div>`;
      bind();
    }
    function mark() { dirty = isDirty(); const b = $('#save'); if (b) { b.disabled = !dirty; b.classList.toggle('brand', dirty); b.title = t(dirty ? 'saveHintOn' : 'saveHintOff'); } }
    function bind() {
      $$('#e_tags input').forEach((c) => c.addEventListener('change', () => { c.parentElement.classList.toggle('on', c.checked); work.tags = $$('#e_tags input:checked').map((x) => x.value); mark(); }));
      $('#e_point').oninput = (e) => { work.question.point = Object.assign({ en: '' }, work.question.point, { zh: e.target.value }); qDirty = true; mark(); };
      const ea = $('#e_ans'); if (ea) ea.onchange = (e) => { work.question.answer = e.target.value; qDirty = true; mark(); };
      bindGroupKey(main, work.question, () => { qDirty = true; dirty = true; draw(); });
      const tg = $('#toG'); if (tg) tg.onclick = () => {
        const q = work.question, tpx = meta.topics.find((y) => y.topicId === s.topicId) || {};
        q.type = 'G'; q.group = clone(topicGroup(meta, s.topicId)); q.subAnswers = {};
        if (tpx.prompt && tpx.prompt.zh) q.prompt = clone(tpx.prompt);      // 問句改成主題的問句（題組用）
        ['options', 'answer', 'modelAnswer', 'rubric'].forEach((k) => delete q[k]);
        qDirty = true; dirty = true; draw(); toast(t('grpToG'), 5000);
      };
      const eh = $('#e_hint'); if (eh) eh.oninput = (e) => { work.changeHint = e.target.value; mark(); };
      $$('[data-desc]', main).forEach((el) => el.addEventListener('input', () => {   // 照片／影片／貼圖描述（只改中文，英文送翻譯）
        const ps = el.dataset.desc.split('.'), k = ps.pop(), host = ps.reduce((a, x) => (a == null ? a : a[/^\d+$/.test(x) ? +x : x]), work.question);
        if (!host) return;
        host[k] = Object.assign({ zh: '', en: '' }, host[k], { zh: el.value });
        if (!el.value.trim()) host[k].en = '';
        qDirty = true; mark();
      }));
      $$('[data-lock]', main).forEach((b) => b.addEventListener('click', () => {
        const k = b.dataset.lock; DB().locks.set(work.question, k, !DB().locks.isLocked(work.question, k)); qDirty = true; dirty = true; draw();
      }));
      const ts = $('#trSend'); if (ts) ts.onclick = async () => {
        if (dirty && !(await save())) return;
        ts.disabled = true;
        try { await api('tw_requestTranslate', { sampleId: s.sampleId }); toast(t('trSent'), 4500); viewSample(s.sampleId); } catch (e) { toast(e.message, 5000); ts.disabled = false; }
      };
      const tc = $('#trCancel'); if (tc) tc.onclick = async () => {
        try { await api('tw_cancelTranslate', { sampleId: s.sampleId }); viewSample(s.sampleId); } catch (e) { toast(e.message, 4000); }
      };
      const ap = $('#applyAi'); if (ap) ap.onclick = () => {
        const sg = s.suggest; work.tags = (sg.tags || []).slice();
        if (sg.pointZh) work.question.point = Object.assign({ en: '' }, work.question.point, { zh: sg.pointZh });
        const o = qOptions().find((x) => x.text && x.text.zh === sg.answer); if (o) work.question.answer = o.id;
        if (work.question.type === 'G' && sg.subAnswers) work.question.subAnswers = Object.assign({}, sg.subAnswers);
        qDirty = true; dirty = true; draw();
      };
      $('#save').onclick = () => save();
      $('#qedit').onclick = async () => {   // 原地編輯；其他欄位有未儲存的修改時先存
        if (dirty && !(await save())) return;
        editing = true; draw();
      };
      $('#copyS').onclick = async () => {
        if (dirty && !(await save())) return;
        if (!(await confirmBox(t('copyConfirm', { id: s.sampleId }), t('copySample'), t('cancel')))) return;
        try { const r = await api('tw_copySample', { sampleId: s.sampleId }); libMeta = null; toast(t('copyDone', { id: r.sampleId }), 4000); location.hash = '#/library/' + r.sampleId; }
        catch (e) { toast(e.message, 5000); }
      };
      const appr = $('#appr'); if (appr) appr.onclick = async () => {
        if (dirty && !(await save())) return;
        try { await api('tw_approveSample', { sampleId: s.sampleId }); toast(t('approved'), 4000); viewSample(s.sampleId); } catch (e) { toast(e.message, 4000); }
      };
      const dS = $('#delS'); if (dS) dS.onclick = () => deleteSampleDialog();
      $$('[data-copycmd]').forEach((b) => { b.onclick = () => copyText(b.dataset.copycmd); });
      const ra = $('#rvAsk'); if (ra) ra.onclick = async () => {
        ra.disabled = true;
        try { await api('t_requestReview', { sampleId: s.sampleId }); s._m = Object.assign({}, metaOf(s), { reviewWanted: true }); toast(t('rvAsked', { cmd: '處理 ' + s.sampleId }), 4000); draw(); }
        catch (e) { toast(e.message, 4000); ra.disabled = false; }
      };
      const gi = $('#gapIgnore'); if (gi) gi.onclick = async () => { try { await api('tw_setGap', { sampleId: s.sampleId, state: 'dismissed' }); s.gapState = 'dismissed'; draw(); } catch (e) { toast(e.message, 4000); } };
      const gr = $('#gapReset'); if (gr) gr.onclick = async () => { try { await api('tw_setGap', { sampleId: s.sampleId, state: '' }); s.gapState = ''; draw(); } catch (e) { toast(e.message, 4000); } };
      const rj = $('#rej'); if (rj) rj.onclick = () => modal(`<h2>${esc(s.status === 'active' ? t('deactivate') : t('reject'))} ${esc(s.sampleId)}</h2>
          <input type="text" id="rj_r" placeholder="${esc(t('rejectReason'))}" style="height:38px;border:1px solid var(--line2);border-radius:8px;padding:0 10px">
          <div class="row" style="justify-content:flex-end"><button class="btn" data-close="">${esc(t('cancel'))}</button><button class="btn brand" id="rj_go">${esc(s.status === 'active' ? t('deactivate') : t('reject'))}</button></div>`,
        { onMount: (el, close) => { $('#rj_go', el).onclick = async () => { try { await api('tw_rejectSample', { sampleId: s.sampleId, reason: $('#rj_r', el).value }); close('ok'); dirty = false; toast(s.status === 'active' ? t('deactivated') : t('rejected')); viewSample(s.sampleId); } catch (e) { toast(e.message, 4000); } }; } });
    }
    /** 刪除範例；可勾選用新的判斷時點重新申請同一個 Return ID */
    function deleteSampleDialog() {
      const p2 = (n) => String(n).padStart(2, '0');
      const old = s.cutoffAt ? (() => { const x = new Date(s.cutoffAt + 8 * 3600e3).toISOString().replace('T', ' '); return x.slice(17, 19) === '00' ? x.slice(0, 16) : x.slice(0, 19); })() : '';
      const fld = 'height:36px;border:1px solid var(--line2);border-radius:8px;padding:0 10px';
      return modal(`<h2>${esc(t('delSample'))} ${esc(s.sampleId)}</h2>
        <div class="small" style="margin-top:8px">${esc(t('delSampleNote'))}</div>
        ${s.returnId ? `<label class="row" style="margin-top:14px;gap:8px"><input type="checkbox" id="ds_re" checked> <b>${esc(t('delRequeue'))}</b> <span class="mono small">${esc(s.returnId)}</span></label>
        <div id="ds_box" style="margin:8px 0 0 26px;display:flex;flex-direction:column;gap:6px">
          <div class="row" style="gap:8px"><span class="small">${esc(t('qeCutoff'))}</span><input id="ds_cut" class="mono" value="${esc(old)}" placeholder="2026-10-20 14:30" style="${fld};width:180px"></div>
          <label class="small row" style="gap:6px"><input type="checkbox" id="ds_none"> ${esc(t('noCutoffShort'))}</label>
          <div class="small muted">${esc(t('delRequeueHint'))}</div></div>` : `<div class="small muted" style="margin-top:10px">${esc(t('delNoRid'))}</div>`}
        <div id="ds_err" class="banner err" hidden style="margin-top:10px"></div>
        <div class="row" style="margin-top:16px"><span class="spacer"></span><button class="btn" data-close="">${esc(t('cancel'))}</button><button class="btn danger" id="ds_go">${esc(t('delSample'))}</button></div>`,
      { onMount: (el, close) => {
        const re = $('#ds_re', el); if (re) re.onchange = () => { $('#ds_box', el).style.display = re.checked ? 'flex' : 'none'; };
        $('#ds_go', el).onclick = async () => {
          const er = $('#ds_err', el); er.hidden = true;
          let requeue = null;
          if (re && re.checked) {
            const v = $('#ds_cut', el).value.trim(), none = $('#ds_none', el).checked;
            const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(v);
            if (v && !m) { er.textContent = t('cutoffBad') + '：' + v; er.hidden = false; return; }
            const at = m ? Date.parse(`${m[1]}-${p2(m[2])}-${p2(m[3])}T${p2(m[4])}:${m[5]}:${m[6] || '00'}+08:00`) : null;
            if (!at && !none) { er.textContent = t('delNeedCut'); er.hidden = false; return; }
            requeue = { cutoffAt: at, noCutoff: !at };
          }
          $('#ds_go', el).disabled = true;
          try {
            const r = await api('tw_deleteSample', { sampleId: s.sampleId, requeue });
            dirty = false; leaveGuard = null; close('ok');
            toast(r.requestId ? t('delRequeued', { id: s.sampleId, r: r.requestId }) : t('delDone', { id: s.sampleId }), 4500);
            location.hash = r.requestId ? '#/library?tab=requests' : '#/library?tab=pending';
          } catch (e) { er.textContent = e.message; er.hidden = false; $('#ds_go', el).disabled = false; }
        };
      } });
    }
    async function save() {
      const ee = $('#e_err'); if (ee) ee.hidden = true;
      try {
        const payload = { sampleId: s.sampleId, tags: work.tags, changeHint: work.changeHint };
        if (qDirty || canon(work.question) !== canon(s.question)) payload.question = work.question;
        const r = await api('tw_updateSample', payload);
        s = r.sample; work = { tags: s.tags.slice(), changeHint: s.changeHint, question: clone(s.question) }; dirty = false; qDirty = false;
        toast(t('saved')); draw(); return true;
      } catch (e) { const er = $('#e_err'); if (er) { er.textContent = e.message; er.hidden = false; } toast(e.message, 6000); return false; }
    }
    draw();
    if (liveOff) { liveOff(); liveOff = null; }
    if (DB().live && DB().live.sample) {
      let lastWork = s.workAt || 0;
      liveOff = DB().live.sample(s.sampleId, (d) => {
        if (!d || (d.workAt || 0) === lastWork) return;
        lastWork = d.workAt || 0;
        if (dirty || location.hash !== '#/library/' + s.sampleId) return;
        api('tw_getSample', { sampleId: s.sampleId }).then((r) => { s = r.sample; work = { tags: s.tags.slice(), changeHint: s.changeHint, question: clone(s.question) }; draw(); }).catch(() => null);
      });
    }
  }

  // ───────── 主題設定（TW 講師） ─────────
  Object.assign(I18N.zh, {
    colWantedNote: '預期分類 / 說明', settings: '設定', setTopic: '主題與判斷標準', setTags: '標籤', setOptions: '選項範本', setRoles: '使用者', setSystem: '系統設定', setEdits: '改動紀錄',
    seedTitle: '建立初始資料', seedHint: '第一次使用 V2 時，請選擇初始資料檔（rrqp_seed.json，放在 RR Quiz Platform\\firebase 資料夾，不在 GitHub 上）。會建立「協議判斷」主題、判斷標準、標籤、選項範本與系統設定，並把你加入使用者名單。',
    seedPick: '選擇初始資料檔', seedRun: '建立初始資料', seedDone: '已建立：主題 {t} 個、標籤 {g} 個、選項範本 {o} 組', seedBad: '檔案不是有效的初始資料（JSON）',
    seedPreview: '主題 {t} 個、標籤 {g} 個、選項範本 {o} 組、系統設定 {s} 項',
    tName: '主題名稱', tPrompt: '題目問句', tDefaultSet: '預設選項範本', tCriteria: '判斷標準', tKeyFactors: '判斷關鍵（每行一個）', tRules: '出題規則（給 AI）', 
    tCriteriaNote: '修改判斷標準並儲存後，版本號會自動 +1；題庫中依舊版本出的題目會標示「需重新確認」。', tHistory: '舊版判斷標準', tNoHistory: '還沒有舊版本。',
    tSave: '儲存主題', tSaved: '主題已儲存', tBumped: '判斷標準已升為 {v}', tBumpConfirm: '判斷標準有修改，儲存後會從 {a} 升為 {b}，題庫中依 {a} 出的題目會標示「需重新確認」。確定儲存？',
    tUntil: '使用到 {t}', zhL: '中文', enL: 'English', none: '（無）', unsavedLeave: '有未儲存的修改，確定要離開嗎？',
    tagCol: '標籤', descCol: '說明', stateCol: '狀態', enabled: '啟用', editBtn: '編輯', addTagBtn: '新增標籤', noTags: '這個主題還沒有標籤。',
    optAdd: '新增選項範本', optEdit: '編輯選項範本', optName: '範本名稱', optItems: '選項', optAddRow: '新增選項', optDel: '刪除範本', optDelConfirm: '刪除選項範本「{n}」？已經使用這組選項的題目不受影響。', optSaved: '選項範本已儲存', optDeleted: '選項範本已刪除', optIsDefault: '預設',
    roleEmail: 'Email', roleRole: '身分', roleBy: '加入者', roleAdd: '新增使用者', roleAdmin: '管理員', roleAdminHint: '管理員：TW 講師的全部功能，加上「設定」裡的系統管理（使用者、權限設定、組別、系統設定），而且一律可以刪除。', roleTw: 'TW 講師', roleBpo: 'BPO 講師', roleOwner: '擁有者（固定是管理員，寫在權限規則裡）', roleRemove: '移除', roleRemoveConfirm: '把 {e} 從使用者名單移除？之後他登入只會看到專員畫面。', roleAdded: '已加入 {e}', roleRemoved: '已移除 {e}', roleNotCompany: '非公司帳號，登入後讀不到任何資料，請移除',
    roleHint: '不在名單上的人用 Google 登入後都是專員，只看得到指派給自己的測驗。', sysKey: '項目', sysNote: '說明', sysValue: '數值', sysSaved: '已儲存', save: '儲存',
    setPerms: '權限設定', setV1: 'V1 資料搬移', setReset: '重置資料',
    setGroups: '組別', grpHint: '整個系統共用的組別（例如 C2C、Mall、CB），講師用來分類 DMS 考題。停用的組別不能再選，已經選了的案件保留。', grpName: '組別名稱', grpActive: '啟用', grpAdd: '新增組別', grpSaved: '已儲存組別',
    tUsage: '用途', tUsage_sample: '範例出題（AI）', tUsage_case: 'DMS 考題', tUsageHint: '只勾「DMS 考題」的主題不需要判斷標準，也不會出現在範例申請、題庫生成的主題選單。',
    resetTitle: '重置資料（清除測試資料、編號從頭開始）', resetWarn: '會永久刪除下列所有資料，無法復原。編號（D、Q、E、S、R）全部從 001 重新開始，V1 資料搬移也可以重新執行。正式上線、匯入 V1 之前使用；上線後請勿使用。',
    resetResults: '公布的成績', resetSamples: '範例', resetRequests: '範例申請紀錄', resetKeep: '會保留：主題與判斷標準、標籤、選項範本、DMS 規則、系統設定、權限設定、使用者名單。',
    resetBtn: '重置資料', resetConfirm: '確定要刪除所有草稿、題庫、測驗、成績、範例與申請紀錄？無法復原。', resetRunning: '重置中…', resetDone: '已重置，編號從頭開始', adminHint: '只有管理員看得到這一頁',
    permPage: '頁面', permAction: '項目', permAdminAlways: '管理員一律可以', permTwOnly: '這個頁面只有 TW 講師能進', permSaved: '權限已儲存',
    permHint: '勾選的身分會在該頁面看到按鈕；沒勾的看不到，也無法透過其他方式操作（由 Firebase 權限規則把關）。', permLast: '最後修改：{by}（{at}）',
    perm_bankQ: '刪除題庫題目', permd_bankQ: '已發佈的測驗保留試卷副本，成績不受影響；題目的統計會消失',
    perm_case: '刪除 DMS 考題', permd_case: '未上架、已上架都適用；連同補充圖片與申請紀錄，同一個 Return ID 之後可以重新申請；已發佈的測驗保留試卷副本，成績不受影響', permPageCase: 'DMS 考題',
    perm_draft: '刪除草稿', permd_draft: '題庫與已發佈的測驗不受影響；未入庫的題目一併移除',
    perm_draftQ: '校對時刪除單題', permd_draftQ: '含「刪除並請 Agent 補一題」，屬於日常校對',
    perm_session: '刪除測驗', permd_session: '作答、分數、公布的成績一起刪除，專員的歷史成績也會消失；正式測驗請用「封存」',
    perm_sample: '刪除範例', permd_sample: '連同申請紀錄；同一個 Return ID 之後可以重新申請',
    perm_request: '刪除範例申請紀錄', permd_request: '只限等待中、失敗、已取消、範例已刪除的申請',
    perm_retake: '退回重考', permd_retake: '原本的作答另外保存、不再計分，專員從頭重考；退回紀錄（誰、何時、原因）講師和 TL 都看得到。預設只有管理員',
    v1Title: '從 V1 搬移資料', v1Hint: '在 V1 的 Apps Script 執行 exportForV2，把產生的 JSON 檔選進來。會先顯示預計匯入的內容，確認後才寫入。編號會重新配發（題庫 Q、範例 S、測驗 E），舊的 V1 測驗連結會自動導到新編號。只能匯入一次。',
    v1Pick: '選擇 V1 匯出檔', v1Plan: '預計匯入：題庫 {b} 題、範例 {s} 筆、測驗 {e} 場（作答 {a} 份，已公布成績 {r} 場）、新標籤 {g} 個',
    v1Done: '匯入完成：題庫 {b} 題、範例 {s} 筆、測驗 {e} 場（作答 {a} 份，已公布成績 {r} 場）、新標籤 {g} 個',
    v1Outdated: '{n} 題題庫的判斷標準版本和目前不同，題庫會標示「需重新確認」，自動抽題預設不會抽到，可在題庫逐題檢查後儲存。',
    v1Open: '這些測驗還沒結束：{list}。建議等 V1 測驗結束後再匯出、匯入。', v1Warn: '{n} 項需要注意（仍會匯入，之後到題庫或範例頁處理）',
    v1Map: '新舊編號對照', v1Run: '開始匯入', v1Running: '匯入中…', v1Confirm: '確定要把這些 V1 資料寫入 V2 嗎？只能匯入一次。', v1Toast: 'V1 資料已匯入',
    qPointIn: '判斷重點（題目內）', gapTitle: '判斷標準可能有缺口（AI 匯入時回報）', gapTitle2: '判斷標準可能有缺口', gapAdd: '加到判斷標準', gapIgnore: '忽略', gapReset: '改回待處理', gap_added: '已加入判斷標準', gap_dismissed: '已忽略',
    gapListTitle: '判斷標準建議（{n}）', gapListHint: 'AI 在匯入範例、講師改了範例判斷、草稿校對（講師改了出題正解，或盲答與正解不同但維持正解）時，發現以下情境在判斷標準中沒有明確條文或可以有不同解讀。同一件事會合併計次。按「加入」會把建議條文接到判斷標準最後，請修改後再儲存。',
    gapCount: '出現 {n} 次', gapAlso: '同樣的情況也出現在：', gw_trainer_changed: '講師改了出題正解', gw_blind_kept: '盲答不同、講師維持正解',
    wkGapQ: '待分析判斷標準 {n} 題', dGapTitle: '判斷標準可能有缺口（依這題的校對分析）', dGapPending: '下次「處理」時，AI 會分析為什麼出題或盲答的答案和正解不同',
    gapAppend: '加入', gapAppended: '已加入，記得儲存', gapIgnored: '已忽略這條建議',
    tGrading: '批改原則（給 AI 批改用）', tGradingHint: 'AI 批改文字答案時優先依這裡的原則，其次才是每題的評分標準。例如：點出判斷關鍵就給滿分、不要求引用條文。',
    tImport: '匯入主題', tImportConfirm: '匯入主題「{n}」：標籤 {g} 個、選項範本 {o} 組。已經有這個主題時，下一步會問你要不要更新；已有的標籤不會被修改。確定匯入？', tImported: '已匯入主題 {n}',
    tAdd: '新增主題', tCopyFrom: '複製設定自', tAddHint: '會複製該主題的出題規則、判斷關鍵、題目問句與預設選項；判斷標準請在建立後填寫。標籤不會複製。', tAdded: '已新增主題「{n}」',
    tDisable: '停用主題', tEnable: '重新啟用', tDisableConfirm: '停用「{n}」？停用後不能用它建立草稿或申請範例；已有的範例、草稿與題目不受影響。', tDisabled: '主題已停用', tEnabled: '主題已啟用',
    tInactiveNote: '這個主題已停用：不能用它建立草稿或申請範例。', tReasonsMoved: '申退原因與允許的申請方案是 DMS 系統規則，所有主題共用，請到',
    setDms: 'DMS 規則', dmsReasons: '申退原因 × 允許的申請方案', dmsReasonsHint: '題目編輯器、AI 出題與範例匯入都會檢查：申請方案（與買家第一筆 DRC 提案）必須是該原因允許的方案。之後 DRC 協商的提案不受限制。',
    dmsZh: '中文（DMS 顯示）', dmsEn: '英文（DMS 顯示，題目使用這個）', dmsAliases: '舊名稱（以 ; 分隔）', dmsAliasPh: '例：Damaged Item', dmsAdd: '新增原因',
    dmsNotes: '其他 DMS 系統規則（文字，給 AI 出題與檢查參考）', dmsNotesHint: '無法用表格表示的規則，一行一條，例如「某情況下 DRC 不會出現某種選項」。', dmsSaved: 'DMS 規則已儲存',
    dmsDefault: '目前使用內建的預設規則（2025-Dec）。確認內容後按「儲存」，之後就以這裡為準。',
  });
  Object.assign(I18N.en, {
    colWantedNote: 'Expected tags / note', settings: 'Settings', setTopic: 'Topic & criteria', setTags: 'Tags', setOptions: 'Option sets', setRoles: 'Users', setSystem: 'System', setEdits: 'Edit log',
    seedTitle: 'Initialize data', seedHint: 'The first time you use V2, choose the seed file (rrqp_seed.json, in the RR Quiz Platform\\firebase folder, not on GitHub). It creates the Agreement Check topic, criteria, tags, option sets and system settings, and adds you as a trainer.',
    seedPick: 'Choose seed file', seedRun: 'Initialize', seedDone: 'Created {t} topic(s), {g} tags, {o} option sets', seedBad: 'This is not a valid seed file (JSON)',
    seedPreview: '{t} topic(s), {g} tags, {o} option sets, {s} settings',
    tName: 'Topic name', tPrompt: 'Question prompt', tDefaultSet: 'Default option set', tCriteria: 'Judgment criteria', tKeyFactors: 'Deciding factors (one per line)', tRules: 'Generation rules (for the AI)', 
    tCriteriaNote: 'Saving a change to the criteria bumps the version; bank questions written for the old version are marked Re-check.', tHistory: 'Previous criteria', tNoHistory: 'No previous versions yet.',
    tSave: 'Save topic', tSaved: 'Topic saved', tBumped: 'Criteria updated to {v}', tBumpConfirm: 'The criteria changed. Saving moves them from {a} to {b}, and bank questions written for {a} will be marked Re-check. Save?',
    tUntil: 'used until {t}', zhL: '中文', enL: 'English', none: '(none)', unsavedLeave: 'You have unsaved changes. Leave anyway?',
    tagCol: 'Tag', descCol: 'Description', stateCol: 'Status', enabled: 'Enabled', editBtn: 'Edit', addTagBtn: 'Add tag', noTags: 'This topic has no tags yet.',
    optAdd: 'Add option set', optEdit: 'Edit option set', optName: 'Name', optItems: 'Options', optAddRow: 'Add option', optDel: 'Delete set', optDelConfirm: 'Delete option set "{n}"? Questions that already use it are not affected.', optSaved: 'Option set saved', optDeleted: 'Option set deleted', optIsDefault: 'Default',
    roleEmail: 'Email', roleRole: 'Role', roleBy: 'Added by', roleAdd: 'Add user', roleAdmin: 'Admin', roleAdminHint: 'Admin: everything a TW trainer can do, plus this Admin page (users, permissions, groups, system settings), and can always delete.', roleTw: 'TW trainer', roleBpo: 'BPO trainer', roleOwner: 'Owner (always admin, set in the rules)', roleRemove: 'Remove', roleRemoveConfirm: 'Remove {e} from users? They will only see the agent view.', roleAdded: '{e} added', roleRemoved: '{e} removed', roleNotCompany: 'Not a company account: cannot read anything. Please remove.',
    roleHint: 'Anyone not on this list who signs in with Google is an agent and only sees quizzes assigned to them.', sysKey: 'Item', sysNote: 'Description', sysValue: 'Value', sysSaved: 'Saved', save: 'Save',
    setPerms: 'Permissions', setV1: 'V1 migration', setReset: 'Reset data',
    setGroups: 'Groups', grpHint: 'Groups shared across the system (e.g. C2C, Mall, CB), used to classify DMS questions. Inactive groups cannot be picked; cases that already use them keep them.', grpName: 'Group name', grpActive: 'Active', grpAdd: 'Add group', grpSaved: 'Groups saved',
    tUsage: 'Use', tUsage_sample: 'Samples (AI)', tUsage_case: 'DMS questions', tUsageHint: 'Topics used only for DMS questions need no criteria and are hidden from sample requests and question generation.',
    resetTitle: 'Reset data (remove test data, restart IDs)', resetWarn: 'Permanently deletes everything listed below. IDs (D, Q, E, S, R) restart from 001 and the V1 migration can run again. Use before going live and before importing V1; do not use after go-live.',
    resetResults: 'Released results', resetSamples: 'Samples', resetRequests: 'Sample requests', resetKeep: 'Kept: topics and criteria, tags, option sets, DMS rules, system settings, permissions, users.',
    resetBtn: 'Reset data', resetConfirm: 'Delete all drafts, bank questions, quizzes, results, samples and requests? This cannot be undone.', resetRunning: 'Resetting…', resetDone: 'Reset done; IDs restart from 001', adminHint: 'Only admins can see this page',
    permPage: 'Page', permAction: 'Action', permAdminAlways: 'Admins can always do this', permTwOnly: 'Only TW trainers can open this page', permSaved: 'Permissions saved',
    permHint: 'Ticked roles see the button on that page; others do not, and cannot do it any other way (enforced by the Firebase rules).', permLast: 'Last changed by {by} ({at})',
    perm_bankQ: 'Delete bank questions', permd_bankQ: 'Published quizzes keep their own copy; the question stats are lost',
    perm_case: 'Delete DMS questions', permd_case: 'Listed or not; also removes its images and request, so the Return ID can be requested again; published quizzes keep their own copy', permPageCase: 'DMS questions',
    perm_draft: 'Delete drafts', permd_draft: 'The bank and published quizzes are not affected; questions not in the bank are removed',
    perm_draftQ: 'Delete a question while reviewing', permd_draftQ: 'Including "delete and let the agent add one"; part of normal review',
    perm_session: 'Delete quizzes', permd_session: 'Attempts, scores and released results are deleted, including agents\' history; archive real quizzes instead',
    perm_sample: 'Delete samples', permd_sample: 'Including the request record; the Return ID can be requested again',
    perm_request: 'Delete sample request records', permd_request: 'Queued, failed, cancelled or sample-deleted requests only',
    perm_retake: 'Return for retake', permd_retake: 'The old attempt is kept aside and no longer counts; the agent starts over. Trainers and TLs can see who returned it, when and why. Admins only by default',
    v1Title: 'Move data from V1', v1Hint: 'Run exportForV2 in the V1 Apps Script and pick the JSON file it creates. You will see what will be imported before anything is written. IDs are reassigned (bank Q, samples S, quizzes E); old V1 quiz links redirect automatically. One-time import.',
    v1Pick: 'Choose V1 export file', v1Plan: 'To import: {b} bank questions, {s} samples, {e} quizzes ({a} attempts, {r} with released results), {g} new tags',
    v1Done: 'Imported: {b} bank questions, {s} samples, {e} quizzes ({a} attempts, {r} with released results), {g} new tags',
    v1Outdated: '{n} bank question(s) use an older criteria version; they are marked "Re-check" and skipped by auto-pick until reviewed and saved.',
    v1Open: 'These quizzes have not ended: {list}. Export and import after they end.', v1Warn: '{n} item(s) need attention (still imported; fix them later in the bank or sample page)',
    v1Map: 'Old → new IDs', v1Run: 'Start import', v1Running: 'Importing…', v1Confirm: 'Write these V1 records into V2? This can only be done once.', v1Toast: 'V1 data imported',
    qPointIn: 'Key point (in the question)', gapTitle: 'Possible gap in the criteria (reported by AI on import)', gapTitle2: 'Possible gap in the criteria', gapAdd: 'Add to criteria', gapIgnore: 'Ignore', gapReset: 'Reopen', gap_added: 'Added to criteria', gap_dismissed: 'Ignored',
    gapListTitle: 'Criteria suggestions ({n})', gapListHint: 'Found by the AI when importing samples, when a trainer changed a sample judgement, or during draft review (the trainer changed the generated key, or kept the key after a different blind answer). The same situation is merged and counted. Add appends the suggested rule to the end of the criteria; edit it before saving.',
    gapCount: '{n} times', gapAlso: 'Also seen in: ', gw_trainer_changed: 'Trainer changed the key', gw_blind_kept: 'Blind answer differed, key kept',
    wkGapQ: 'Criteria analysis pending: {n} question(s)', dGapTitle: 'Possible gap in the criteria (from reviewing this question)', dGapPending: 'Next time you send Process, the AI will analyze why the generated or blind answer differs from the key',
    gapAppend: 'Add', gapAppended: 'Added — remember to save', gapIgnored: 'Suggestion ignored',
    tGrading: 'Grading principles (for AI grading)', tGradingHint: 'When grading written answers, the AI follows these principles first, then each question’s rubric. E.g. full marks for naming the deciding factor; no need to cite rule numbers.',
    tImport: 'Import topic', tImportConfirm: 'Import topic "{n}" with {g} tags and {o} option sets? If the topic already exists, you will be asked whether to update it. Existing tags are not changed.', tImported: 'Topic {n} imported',
    tAdd: 'Add topic', tCopyFrom: 'Copy settings from', tAddHint: "Copies the generation rules, deciding factors, prompt and default option set. Fill in the criteria after creating it. Tags are not copied.", tAdded: 'Topic "{n}" added',
    tDisable: 'Deactivate topic', tEnable: 'Reactivate', tDisableConfirm: 'Deactivate "{n}"? It can no longer be used for new drafts or sample requests. Existing samples, drafts and questions are not affected.', tDisabled: 'Topic deactivated', tEnabled: 'Topic reactivated',
    tInactiveNote: 'This topic is inactive: it cannot be used for new drafts or sample requests.', tReasonsMoved: 'Return reasons and allowed solutions are DMS system rules shared by all topics. Edit them in',
    setDms: 'DMS rules', dmsReasons: 'Return reason × allowed solutions', dmsReasonsHint: "Checked by the question editor, AI generation and sample import: the request solution (and the buyer's first DRC offer) must be allowed for the reason. Later DRC negotiation offers are not restricted.",
    dmsZh: 'Chinese (as in DMS)', dmsEn: 'English (as in DMS, used in questions)', dmsAliases: 'Old names (separate with ;)', dmsAliasPh: 'e.g. Damaged Item', dmsAdd: 'Add reason',
    dmsNotes: 'Other DMS system rules (text, for AI generation and checks)', dmsNotesHint: 'Rules that do not fit the table, one per line.', dmsSaved: 'DMS rules saved',
    dmsDefault: 'Using the built-in default rules (2025-Dec). Review them and press Save; from then on this page is the source of truth.',
  });

  // 設定（2026-12-24）：原本的「主題設定」和「管理」合成一頁，左側選單；TW 講師看到出題設定，管理員多系統管理。類別、組別、錯誤主因、缺考原因各自一頁
  const SET_TW = [['topic', 'setTopic', () => setTopicTab], ['tags', 'setTags', () => setTagsTab], ['options', 'setOptions', () => setOptionsTab], ['qtpl', 'setQtpl', () => setQtplTab], ['dms', 'setDms', () => setDmsTab]];
  const SET_AD = [['roles', 'setRoles', () => setRolesTab], ['perms', 'setPerms', () => setPermsTab], ['groups', 'setGroups', () => setGroupsTab], ['cats', 'setCats', () => setListTab('cats')], ['errs', 'setErrs', () => setListTab('errs')], ['abs', 'setAbs', () => setListTab('abs')], ['nttpl', 'setNtTpl', () => (box) => window.RRQP_NT.tplTab(box, ntOpt)], ['ntdef', 'setNtDef', () => (box) => window.RRQP_NT.defTab(box, ntOpt)], ['system', 'setSystem', () => setSystemTab], ['edits', 'setEdits', () => setEditsTab]];
  const ntOpt = { toast, guard: (fn) => { leaveGuard = () => fn() || true; } };      // SeaTalk 通知（2026-12-28，畫面在 notify.js）
  Object.assign(I18N.zh, { setNtTpl: '通知範本', setNtDef: '通知預設', setCats: '測驗類別', setErrs: '錯誤主因', setAbs: '缺考原因', setGTw: '出題設定・TW 講師和管理員', setGAd: '系統管理・只有管理員' });
  Object.assign(I18N.en, { setNtTpl: 'Notification templates', setNtDef: 'Notification defaults', setCats: 'Quiz categories', setErrs: 'Error causes', setAbs: 'Absence reasons', setGTw: 'Question settings · TW trainers and admins', setGAd: 'System · admins only' });
  async function viewSettings() {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const list = (me.role === 'tw' || me.isAdmin ? SET_TW : []).concat(me.isAdmin ? SET_AD : []), cur = list.find((y) => y[0] === params.get('tab')) || list[0];
    const link = ([k, n]) => `<a class="side-i ${k === cur[0] ? 'on' : ''}" href="#/settings?tab=${k}"><span>${esc(t(n))}</span></a>`;
    shell('settings', `<h1>${esc(t('settings'))}</h1><div class="split"><nav aria-label="${esc(t('settings'))}">${me.isAdmin ? `<div class="side-g">${esc(t('setGTw'))}</div>` : ''}${SET_TW.map(link).join('')}${me.isAdmin ? `<div class="side-hr"></div><div class="side-g">${esc(t('setGAd'))}</div>${SET_AD.map(link).join('')}` : ''}</nav>
      <div><h2 id="spT">${esc(t(cur[1]))}</h2><div id="sp"><div class="empty-state"><span class="spin"></span></div></div></div></div>`);
    UI.title(t(cur[1]));
    const box = $('#sp');
    try {
      if (SET_TW.includes(cur)) { const st = await api('tw_status'); if (!st.seeded) { renderSeed(box); return; } }
      await cur[2]()(box);
    } catch (e) { loadError(e, box, viewSettings); }
  }
  const viewAdmin = () => viewSettings();

  function renderSeed(box) {
    let seed = null;
    box.innerHTML = `<div class="card pad" style="display:flex;flex-direction:column;gap:12px;max-width:720px"><h2>${esc(t('seedTitle'))}</h2>
      <div class="small muted">${esc(t('seedHint'))}</div>
      <label class="btn" style="align-self:flex-start;display:inline-flex;align-items:center">${esc(t('seedPick'))}<input type="file" id="sf" accept=".json,application/json" hidden></label>
      <div id="sv" class="small"></div>
      <div><button class="btn brand" id="sr" disabled>${esc(t('seedRun'))}</button></div></div>`;
    $('#sf').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        seed = JSON.parse(await f.text());
        if (!Array.isArray(seed.topics) || !seed.topics.length) throw new Error('bad');
        $('#sv').textContent = f.name + '：' + t('seedPreview', { t: seed.topics.length, g: (seed.tags || []).length, o: (seed.optionSets || []).length, s: Object.keys(seed.settings || {}).length });
        $('#sr').disabled = false;
      } catch (_) { seed = null; $('#sv').textContent = t('seedBad'); $('#sr').disabled = true; }
    };
    $('#sr').onclick = async () => {
      $('#sr').disabled = true;
      try {
        const r = await api('tw_seed', { seed });
        topicsCache = null; libMeta = null;
        toast(t('seedDone', { t: r.topics, g: r.tags, o: r.optionSets }), 4000);
        viewSettings();
      } catch (e) { toast(e.message, 5000); $('#sr').disabled = false; }
    };
  }

  const lines = (arr) => (arr || []).join('\n');
  const unlines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const ta = (id, rows, val, mono) => `<textarea id="${id}" rows="${rows}" class="${mono ? 'mono' : ''}" style="width:100%;border:1px solid var(--line2);border-radius:8px;padding:8px;font-size:14px;line-height:1.6">${esc(val)}</textarea>`;

  /** 設定頁的主題選擇列（主題與判斷標準、標籤共用）；選擇記在網址 ?topic= */
  function topicPicker(meta, cur, tab) {
    return `<div class="row topic-pick"><b class="small">${esc(t('topic'))}</b>${meta.topics.map((x) => `<a class="tp ${x.topicId === cur ? 'on' : ''} ${x.active ? '' : 'off'}" href="#/settings?tab=${tab}&topic=${esc(x.topicId)}">${esc(L(x.name))}${x.active ? '' : ` <span class="chip warn">${esc(t('tagInactive'))}</span>`}</a>`).join('')}
      ${tab === 'topic' ? `<span class="spacer"></span><label class="btn sm" style="display:inline-flex;align-items:center">${esc(t('tImport'))}<input type="file" id="tp_imp" accept=".json,application/json" hidden></label><button class="btn sm" id="tp_new" type="button">${esc(t('tAdd'))}</button>` : ''}</div>`;
  }
  const pickedTopic = (meta) => {
    const want = new URLSearchParams(location.hash.split('?')[1] || '').get('topic');
    return (meta.topics.find((x) => x.topicId === want) || meta.topics.find((x) => x.active) || meta.topics[0] || {}).topicId;
  };
  function addTopicDialog(meta) {
    return modal(`<h2>${esc(t('tAdd'))}</h2>
      <div class="form" style="margin-top:12px">
        <label class="k">${esc(t('tName'))}</label><div class="row"><input id="na_zh" placeholder="${esc(t('zhL'))}" maxlength="30" style="width:180px"><input id="na_en" placeholder="${esc(t('enL'))}" maxlength="40" style="width:200px"></div>
        <span class="k">${esc(t('tUsage'))}</span><div class="tags">${['sample', 'case'].map((u) => `<label class="tag-opt on"><input type="checkbox" data-nu="${u}" checked> ${esc(t('tUsage_' + u))}</label>`).join('')}</div>
        <label class="k" for="na_src">${esc(t('tCopyFrom'))}</label><select id="na_src"><option value="">${esc(t('none'))}</option>${meta.topics.map((x) => `<option value="${esc(x.topicId)}">${esc(L(x.name))}</option>`).join('')}</select>
      </div>
      <div class="small muted" style="margin-top:8px">${esc(t('tAddHint'))}</div>
      <div class="row" style="margin-top:14px"><span class="spacer"></span><button class="btn" data-close="">${esc(t('cancel'))}</button><button class="btn brand" id="na_ok" type="button">${esc(t('add'))}</button></div>`,
    { onMount: (el, close) => {
      $('#na_zh', el).focus();
      $$('[data-nu]', el).forEach((c) => c.addEventListener('change', () => c.parentElement.classList.toggle('on', c.checked)));
      $('#na_ok', el).onclick = async () => {
        const b = $('#na_ok', el); b.disabled = true;
        try { const r = await api('tw_addTopic', { name: { zh: $('#na_zh', el).value.trim(), en: $('#na_en', el).value.trim() }, copyFrom: $('#na_src', el).value,
          usage: $$('[data-nu]', el).filter((c) => c.checked).map((c) => c.dataset.nu) }); toast(t('tAdded', { n: r.topic.name.zh })); close(r.topic); }
        catch (e) { toast(e.message, 4500); b.disabled = false; }
      };
    } });
  }

  async function setTopicTab(box) {
    const meta = await api('t_topics');
    const topicId = pickedTopic(meta);
    const [{ topic }, gp] = await Promise.all([api('tw_getTopic', { topicId }), api('tw_gaps', { topicId }).catch(() => ({ gaps: [] }))]);
    const gaps = gp.gaps;      // 範例與草稿的建議；同一件事合併成一筆（count = 出現次數）
    const gapLink = (ref) => { const d = /^(D\d+)-\d+$/.exec(ref); return d ? '#/draft/' + d[1] + '?q=' + ref : '#/library/' + ref; };
    const added = new Set();          // 這次加入判斷標準的建議（儲存後標記為已加入）
    const sets = meta.optionSets;
    const active = topic.active !== false;
    const grp = (() => { const g = DB().group.normalize(topic.group); return g ? JSON.parse(JSON.stringify(g)) : null; })();   // 題組範本（可編輯的副本）
    const NA_TXT = { zh: '不適用', en: 'Not applicable' };
    let grpDirty = false;
    box.innerHTML = `${topicPicker(meta, topicId, 'topic')}
      ${active ? '' : `<div class="banner warn">${esc(t('tInactiveNote'))}</div>`}
      <div class="card pad" style="display:flex;flex-direction:column;gap:16px">
      <div class="form">
        <label class="k">${esc(t('tName'))}</label><div class="row"><input type="text" id="tn_zh" value="${esc(topic.name && topic.name.zh)}" placeholder="${esc(t('zhL'))}" style="width:200px"><input type="text" id="tn_en" value="${esc(topic.name && topic.name.en)}" placeholder="${esc(t('enL'))}" style="width:220px"></div>
        <span class="k">${esc(t('tUsage'))}</span><div><div class="tags">${['sample', 'case'].map((u) => `<label class="tag-opt ${(topic.usage || ['sample', 'case']).includes(u) ? 'on' : ''}"><input type="checkbox" data-usage="${u}" ${(topic.usage || ['sample', 'case']).includes(u) ? 'checked' : ''}> ${esc(t('tUsage_' + u))}</label>`).join('')}</div>
          <div class="small muted" style="margin-top:4px">${esc(t('tUsageHint'))}</div></div>
        <label class="k">${esc(t('tPrompt'))}</label><div style="display:flex;flex-direction:column;gap:6px;width:min(520px,100%)"><input type="text" id="tp_zh" value="${esc(topic.prompt && topic.prompt.zh)}" placeholder="${esc(t('zhL'))}" style="width:100%"><input type="text" id="tp_en" value="${esc(topic.prompt && topic.prompt.en)}" placeholder="${esc(t('enL'))}" style="width:100%"></div>
        <label class="k" for="t_set">${esc(t('tDefaultSet'))}</label><select id="t_set"><option value="">${esc(t('none'))}</option>${sets.map((o) => `<option value="${esc(o.setId)}" ${o.setId === topic.defaultOptionSet ? 'selected' : ''}>${esc(L(o.name))}</option>`).join('')}</select>
      </div>
      ${gaps.length ? `<div class="gapbox"><b>${esc(t('gapListTitle', { n: gaps.length }))}</b><div class="small muted" style="margin:2px 0 8px">${esc(t('gapListHint'))}</div>
        ${gaps.map((g) => `<div class="gaprow" data-gap="${esc(g.ref)}"><div class="row"><a href="${gapLink(g.ref)}"><b>${esc(g.ref)}</b></a>${g.count > 1 ? `<span class="chip warn" title="${esc(g.refs.join('、'))}">${esc(t('gapCount', { n: g.count }))}</span>` : ''}${g.why ? `<span class="chip">${esc(t('gw_' + g.why))}</span>` : ''}<span class="small">${esc(g.situation)}</span><span class="spacer"></span>
          <button class="btn sm ghost" type="button" data-gi="${esc(g.ref)}">${esc(t('gapIgnore'))}</button><button class="btn sm" type="button" data-ga="${esc(g.ref)}">${esc(t('gapAppend'))}</button></div>
          ${g.count > 1 ? `<div class="small soft">${esc(t('gapAlso'))}${g.refs.filter((x) => x !== g.ref).map((x) => `<a href="${gapLink(x)}">${esc(x)}</a>`).join('、')}</div>` : ''}
          ${g.suggestion ? `<pre class="gapsug">${esc(g.suggestion)}</pre>` : ''}</div>`).join('')}</div>` : ''}
      <div><div class="row" style="margin-bottom:6px"><b>${esc(t('tCriteria'))}</b><span class="chip info">${esc(topic.criteriaVersion || '')}</span></div><div class="small muted" style="margin-bottom:6px">${esc(t('tCriteriaNote'))}</div>${ta('t_crit', 14, topic.criteria || '')}</div>
      ${grp ? `<div><b>${esc(t('grpTopic'))}</b><div class="small muted" style="margin:2px 0 6px">${esc(t('grpTopicHint'))}</div><div class="grp" id="t_grp"></div></div>` : ''}
      <div><b>${esc(t('tKeyFactors'))}</b>${ta('t_kf', 6, lines(topic.keyFactors))}</div>
      <div class="small muted">${esc(t('tReasonsMoved'))} <a href="#/settings?tab=dms">${esc(t('setDms'))} →</a></div>
      <div><b>${esc(t('tRules'))}</b>${ta('t_rules', 12, topic.rules || '')}</div>
      <div><b>${esc(t('tGrading'))}</b><div class="small muted" style="margin:2px 0 6px">${esc(t('tGradingHint'))}</div>${ta('t_grade', 7, topic.gradingGuide || (DB().gradingGuide || ''))}</div>
      <details><summary class="small">${esc(t('tHistory'))}（${(topic.history || []).length}）</summary>${(topic.history || []).length ? (topic.history || []).slice().reverse().map((h) => `<div style="margin-top:10px"><span class="chip">${esc(h.version)}</span> <span class="small muted">${esc(t('tUntil', { t: dt(h.until) }))} · ${esc(h.by || '')}</span><pre class="small" style="white-space:pre-wrap;background:var(--chip);padding:10px;border-radius:8px">${esc(h.criteria)}</pre></div>`).join('') : `<div class="small muted" style="margin-top:8px">${esc(t('tNoHistory'))}</div>`}</details>
      <div class="row"><button class="btn brand" id="t_save" disabled>${esc(t('tSave'))}</button><span class="spacer"></span><button class="btn ${active ? 'danger' : ''}" id="t_act" type="button">${esc(t(active ? 'tDisable' : 'tEnable'))}</button></div></div>`;
    let dirty = false;
    const appendGap = (id) => {
      const g = gaps.find((x) => x.ref === id || x.refs.includes(id)); if (!g || added.has(g.ref)) return;
      id = g.ref;
      const ta2 = $('#t_crit'); ta2.value = ta2.value.replace(/\s+$/, '') + '\n' + (g.suggestion || g.situation);
      added.add(id); dirty = true; $('#t_save').disabled = false;
      const b = $(`[data-ga="${id}"]`, box); if (b) { b.textContent = t('gapAppended'); b.disabled = true; }
      ta2.scrollIntoView({ block: 'center' }); ta2.focus();
    };
    $$('[data-ga]', box).forEach((b) => b.addEventListener('click', () => appendGap(b.dataset.ga)));
    $$('[data-gi]', box).forEach((b) => b.addEventListener('click', async () => {
      const g = gaps.find((x) => x.ref === b.dataset.gi);
      try { await api('tw_setGap', { refs: g ? g.refs : [b.dataset.gi], state: 'dismissed' }); const r = $(`[data-gap="${b.dataset.gi}"]`, box); if (r) r.remove(); added.delete(b.dataset.gi); toast(t('gapIgnored')); } catch (e) { toast(e.message, 4000); }
    }));
    const wantGap = new URLSearchParams(location.hash.split('?')[1] || '').get('gap');
    if (wantGap) setTimeout(() => appendGap(wantGap), 0);
    $('#tp_imp').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      let data; try { data = JSON.parse(await f.text()); } catch (_) { toast(t('seedBad'), 4000); return; }
      const tp = data.topic || {};
      if (!(await confirmBox(t('tImportConfirm', { n: (tp.name && tp.name.zh) || tp.topicId || '?', g: (data.tags || []).length, o: (data.optionSets || []).length }), t('tImport')))) { e.target.value = ''; return; }
      // 匯入後重新載入設定頁（先清掉「未儲存」狀態：選檔案也會觸發 input，不然舊內容會擋住換頁）
      const go = (r) => { topicsCache = null; libMeta = null; dirty = false; leaveGuard = null; toast(t(r.updated ? 'tUpdated' : 'tImported', { n: r.topicId }) + (r.bumped ? ' · ' + r.bumped : ''), 4000); history.replaceState(null, '', '#/settings?tab=topic&topic=' + r.topicId); viewSettings(); };
      try { go(await api('tw_importTopic', { data })); }
      catch (err) {
        if (/already exists/.test(err.message) && await confirmBox(t('tImportUpdate', { n: (tp.name && tp.name.zh) || tp.topicId }), t('tImport'))) {
          try { go(await api('tw_importTopic', { data, update: true })); } catch (e2) { toast(e2.message, 6000); }
        } else toast(err.message, 6000);
        e.target.value = '';
      }
    };
    $('#tp_new').onclick = () => addTopicDialog(meta).then((tp) => { if (tp) { topicsCache = null; libMeta = null; dirty = false; leaveGuard = null; location.hash = '#/settings?tab=topic&topic=' + tp.topicId; } });
    $('#t_act').onclick = async () => {
      if (dirty && !(await UI.leaveBox({ title: t('unsavedTitle') }))) return;
      if (active && !(await confirmBox(t('tDisableConfirm', { n: L(topic.name) }), t('tDisable'), t('cancel'), true))) return;
      try { await api('tw_saveTopic', { topicId, baseUpdatedAt: topic.updatedAt, patch: { active: !active } }); dirty = false; leaveGuard = null; topicsCache = null; libMeta = null; toast(t(active ? 'tDisabled' : 'tEnabled')); viewSettings(); }
      catch (e) { toast(e.message, 5000); }
    };
    const mark = () => { dirty = true; $('#t_save').disabled = false; };
    // 題組範本：小題的選項可以直接改（2026-11-24）；選項代碼 a、b、c… 依順序重新編，已出好的題目保留自己的一份不受影響
    const drawGrp = () => {
      const el = $('#t_grp'); if (!el) return;
      el.innerHTML = grp.map((x, i) => {
        const real = x.options.filter((o) => o.id !== 'na');
        return `<div class="grp-sub"><div class="grp-q"><span class="grp-n">${i + 1}</span><b>${esc(L(x.text))}</b><span class="soft small mono">${esc(x.id)}</span></div>
          ${real.map((o, k) => `<div class="row" style="gap:6px;margin:3px 0"><b class="mono" style="width:18px">${String.fromCharCode(97 + k)}.</b>
            <input type="text" data-go="${i}.${k}.zh" value="${esc(o.text.zh)}" placeholder="${esc(t('zhL'))}" style="flex:1;min-width:160px">
            <input type="text" data-go="${i}.${k}.en" value="${esc(o.text.en)}" placeholder="${esc(t('enL'))}" style="flex:1;min-width:160px">
            ${real.length > 2 ? `<button type="button" class="btn sm" data-gdel="${i}.${k}" title="${esc(t('grpOptDel'))}">${esc(t('qeDel'))}</button>` : ''}</div>`).join('')}
          ${x.options.some((o) => o.id === 'na') ? `<div class="small soft" style="margin:3px 0 0 24px">na. ${esc(L(NA_TXT))}</div>` : ''}
          ${real.length < 10 ? `<button type="button" class="btn sm" style="margin:4px 0 0 24px" data-gadd="${i}">${esc(t('grpOptAdd'))}</button>` : ''}</div>`;
      }).join('');
      $$('[data-go]', el).forEach((inp) => inp.addEventListener('input', () => {
        const [i, k, l] = inp.dataset.go.split('.'); grp[+i].options.filter((o) => o.id !== 'na')[+k].text[l] = inp.value; grpDirty = true; mark();
      }));
      $$('[data-gdel]', el).forEach((b) => b.addEventListener('click', () => {
        const [i, k] = b.dataset.gdel.split('.').map(Number), o = grp[i].options.filter((x) => x.id !== 'na')[k];
        grp[i].options.splice(grp[i].options.indexOf(o), 1); grpDirty = true; mark(); drawGrp();
      }));
      $$('[data-gadd]', el).forEach((b) => b.addEventListener('click', () => {
        const x = grp[+b.dataset.gadd], na = x.options.findIndex((o) => o.id === 'na');
        x.options.splice(na < 0 ? x.options.length : na, 0, { id: '', text: { zh: '', en: '' } }); grpDirty = true; mark(); drawGrp();
        const ins = $$(`[data-go^="${b.dataset.gadd}."][data-go$=".zh"]`, el); if (ins.length) ins[ins.length - 1].focus();
      }));
    };
    drawGrp();
    $$('[data-usage]', box).forEach((c) => c.addEventListener('change', () => c.parentElement.classList.toggle('on', c.checked)));
    $$('input,textarea,select', box).forEach((el) => el.addEventListener('input', mark));
    leaveGuard = () => !dirty || { title: t('unsavedTitle') };
    $('#t_save').onclick = async () => {
      const crit = $('#t_crit').value;
      if (crit.trim() !== String(topic.criteria || '').trim()) {
        const v = topic.criteriaVersion || '';
        const next = /^v\d+$/.test(v) ? 'v' + (Number(v.slice(1)) + 1) : 'v2';
        if (!(await confirmBox(t('tBumpConfirm', { a: v, b: next }), t('save')))) return;
      }
      $('#t_save').disabled = true;
      try {
        const r = await api('tw_saveTopic', { topicId, baseUpdatedAt: topic.updatedAt, patch: {
          name: { zh: $('#tn_zh').value.trim(), en: $('#tn_en').value.trim() },
          prompt: { zh: $('#tp_zh').value.trim(), en: $('#tp_en').value.trim() },
          usage: $$('[data-usage]', box).filter((c) => c.checked).map((c) => c.dataset.usage),
          defaultOptionSet: $('#t_set').value, criteria: crit, keyFactors: unlines($('#t_kf').value), rules: $('#t_rules').value, gradingGuide: $('#t_grade').value,
          ...(grpDirty ? { group: grp } : {}),
        } });
        if (added.size) await api('tw_setGap', { refs: [...added].flatMap((r) => (gaps.find((x) => x.ref === r) || { refs: [r] }).refs), state: 'added' }).catch(() => null);
        dirty = false; leaveGuard = null; topicsCache = null; libMeta = null;
        toast(r.bumped ? t('tBumped', { v: r.bumped }) : t('tSaved'), 3500);
        const h = '#/settings?tab=topic&topic=' + topicId; if (location.hash !== h) location.hash = h; else viewSettings();
      } catch (e) { toast(e.message, 5000); $('#t_save').disabled = false; }
    };
  }

  async function setTagsTab(box) {
    const meta = await api('t_topics');
    const topicId = pickedTopic(meta);
    const rows = meta.tags.filter((x) => x.topicId === topicId).map((x) => Object.assign({ inactive: false }, x))
      .concat((meta.inactiveTags || []).filter((x) => x.topicId === topicId).map((x) => Object.assign({ inactive: true }, x)));
    box.innerHTML = `${topicPicker(meta, topicId, 'tags')}<div class="row" style="margin-bottom:10px"><span class="spacer"></span><button class="btn" id="tg_new">${esc(t('addTagBtn'))}</button></div>
      ${rows.length ? `<div class="card scroll-x"><table class="list"><thead><tr><th>${esc(t('tagCol'))}</th><th>${esc(t('descCol'))}</th><th>${esc(t('stateCol'))}</th><th></th></tr></thead><tbody>${rows.map((x) => `<tr><td><b>${esc(x.name.zh)}</b><div class="small muted">${esc(x.name.en)}</div></td><td class="small">${esc(x.desc || '')}</td><td>${x.inactive ? `<span class="chip warn">${esc(t('tagInactive'))}</span>` : `<span class="chip ok">${esc(t('enabled'))}</span>`}</td><td style="text-align:right"><button class="btn sm" data-tg="${esc(x.tagId)}">${esc(t('editBtn'))}</button></td></tr>`).join('')}</tbody></table></div>` : `<div class="card empty-state">${esc(t('noTags'))}</div>`}`;
    const done = (r) => { if (r) { topicsCache = null; libMeta = null; viewSettings(); } };
    $('#tg_new').onclick = () => addTagDialog(meta, topicId).then(done);
    $$('[data-tg]', box).forEach((b) => b.addEventListener('click', () => addTagDialog(meta, topicId, rows.find((x) => x.tagId === b.dataset.tg)).then(done)));
  }

  async function setOptionsTab(box) {
    const meta = await api('t_topics');
    const tops = await Promise.all(meta.topics.map((x) => api('tw_getTopic', { topicId: x.topicId })));
    const def = new Set(tops.map((r) => r.topic.defaultOptionSet));
    box.innerHTML = `<div class="row" style="margin-bottom:10px"><span class="spacer"></span><button class="btn" id="op_new">${esc(t('optAdd'))}</button></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px">${meta.optionSets.map((o) => `<div class="card pad" style="display:flex;flex-direction:column;gap:8px">
        <div class="row"><b>${esc(L(o.name))}</b>${def.has(o.setId) ? `<span class="chip info">${esc(t('optIsDefault'))}</span>` : ''}<span class="spacer"></span><button class="btn sm" data-op="${esc(o.setId)}">${esc(t('editBtn'))}</button></div>
        <ol class="small" style="margin:0;padding-left:20px">${o.options.map((x) => `<li>${esc(x.text.zh)} <span class="muted">/ ${esc(x.text.en)}</span></li>`).join('')}</ol></div>`).join('')}</div>`;
    const open = (o) => optionSetDialog(o, !!o && def.has(o.setId)).then((r) => { if (r) { topicsCache = null; libMeta = null; viewSettings(); } });
    $('#op_new').onclick = () => open(null);
    $$('[data-op]', box).forEach((b) => b.addEventListener('click', () => open(meta.optionSets.find((x) => x.setId === b.dataset.op))));
  }

  function optionSetDialog(set, isDefault) {
    const opts = set ? clone(set.options) : [{ text: { zh: '', en: '' } }, { text: { zh: '', en: '' } }];
    const inStyle = 'flex:1;min-width:120px;height:36px;border:1px solid var(--line2);border-radius:8px;padding:0 10px';
    return modal(`<h2>${esc(t(set ? 'optEdit' : 'optAdd'))}</h2>
      <div class="form" style="margin-top:12px"><label class="k">${esc(t('optName'))}</label><div class="row"><input id="os_zh" placeholder="${esc(t('zhL'))}" value="${esc(set ? set.name.zh : '')}" style="width:160px"><input id="os_en" placeholder="${esc(t('enL'))}" value="${esc(set ? set.name.en : '')}" style="width:180px"></div></div>
      <div style="margin-top:12px"><b class="small">${esc(t('optItems'))}</b><div id="os_rows" style="display:flex;flex-direction:column;gap:6px;margin-top:6px"></div><button class="btn sm" id="os_add" type="button" style="margin-top:8px">${esc(t('optAddRow'))}</button></div>
      <div class="row" style="margin-top:16px">${set && !isDefault ? `<button class="btn danger" id="os_del" type="button">${esc(t('optDel'))}</button>` : ''}<span class="spacer"></span><button class="btn" data-close="">${esc(t('cancel'))}</button><button class="btn brand" id="os_ok" type="button">${esc(t('save'))}</button></div>`,
    { wide: true, onMount: (el, close) => {
      const draw = () => {
        $('#os_rows', el).innerHTML = opts.map((o, i) => `<div class="row" style="gap:6px"><b class="mono" style="width:18px">${String.fromCharCode(97 + i)}.</b><input data-i="${i}" data-l="zh" value="${esc(o.text.zh)}" placeholder="${esc(t('zhL'))}" style="${inStyle}"><input data-i="${i}" data-l="en" value="${esc(o.text.en)}" placeholder="${esc(t('enL'))}" style="${inStyle}">${opts.length > 2 ? `<button class="btn sm ghost" data-rm="${i}" type="button" aria-label="remove">${esc(t('qeDel'))}</button>` : ''}</div>`).join('');
        $$('[data-i]', el).forEach((inp) => inp.addEventListener('input', () => { opts[+inp.dataset.i].text[inp.dataset.l] = inp.value; }));
        $$('[data-rm]', el).forEach((b) => b.addEventListener('click', () => { opts.splice(+b.dataset.rm, 1); draw(); }));
      };
      draw();
      $('#os_add', el).onclick = () => { if (opts.length < 10) { opts.push({ text: { zh: '', en: '' } }); draw(); } };
      $('#os_ok', el).onclick = async () => {
        try { const r = await api('tw_saveOptionSet', { setId: set ? set.setId : '', name: { zh: $('#os_zh', el).value.trim(), en: $('#os_en', el).value.trim() }, options: opts }); toast(t('optSaved')); close(r); }
        catch (e) { toast(e.message, 4500); }
      };
      const del = $('#os_del', el);
      if (del) del.onclick = async () => {
        if (!(await confirmBox(t('optDelConfirm', { n: L(set.name) }), t('optDel'), t('cancel'), true))) return;
        try { await api('tw_deleteOptionSet', { setId: set.setId }); toast(t('optDeleted')); close({ deleted: true }); } catch (e) { toast(e.message, 4500); }
      };
    } });
  }

  // ───────── 題目範本（2026-11-24 Chris）：DMS 考題的選擇題、簡答題可以直接套用；選項可以選一組選項範本（積木）或自己寫 ─────────
  async function setQtplTab(box) {
    const [meta, r] = await Promise.all([api('t_topics'), api('c_qTemplates')]);
    const sets = meta.optionSets, list = r.templates;
    const card = (x) => `<div class="card pad" style="display:flex;flex-direction:column;gap:6px">
        <div class="row" style="align-items:flex-start"><span class="chip">${esc(t(x.type === 'short' ? 'qtShort' : 'qtMc'))}</span><span class="small soft mono">${esc(x.tplId)}</span><span class="spacer"></span><button class="btn sm" data-qt="${esc(x.tplId)}">${esc(t('editBtn'))}</button></div>
        <b>${esc(x.q.zh)}</b><div class="small muted">${esc(x.q.en)}</div>
        ${x.type === 'mc' ? `${x.optSet ? `<div class="small"><span class="chip info">${esc(x.setMissing ? t('qtSetMissing') : t('qtFromSet', { n: L(x.setName) }))}</span></div>` : ''}
          <ol class="small" style="margin:0;padding-left:20px">${x.options.map((o) => `<li>${esc((o.text || {}).zh)} <span class="muted">/ ${esc((o.text || {}).en)}</span></li>`).join('')}</ol>` : ''}</div>`;
    box.innerHTML = `<div class="row" style="margin-bottom:10px"><span class="small muted">${esc(t('qtHint'))}</span><span class="spacer"></span><button class="btn" id="qt_new">${esc(t('qtAdd'))}</button></div>
      ${list.length ? ['mc', 'short'].map((k) => { const xs = list.filter((x) => x.type === k); return xs.length ? `<h3 style="margin:14px 0 8px">${esc(t(k === 'short' ? 'qtShort' : 'qtMc'))}（${xs.length}）</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px">${xs.map(card).join('')}</div>` : ''; }).join('') : `<div class="card empty-state">${esc(t('qtNone'))}</div>`}`;
    const open = (x) => qTplDialog(x, sets).then((v) => { if (v) viewSettings(); });
    $('#qt_new').onclick = () => open(null);
    $$('[data-qt]', box).forEach((b) => b.addEventListener('click', () => open(list.find((x) => x.tplId === b.dataset.qt))));
  }
  function qTplDialog(tp, sets) {
    const st = { type: tp ? tp.type : 'mc', src: tp ? tp.optSet : '', opts: tp && !tp.optSet ? clone(tp.options) : [{ text: { zh: '', en: '' } }, { text: { zh: '', en: '' } }] };
    const inStyle = 'flex:1;min-width:120px;height:36px;border:1px solid var(--line2);border-radius:8px;padding:0 10px';
    const qStyle = 'width:100%;height:36px;border:1px solid var(--line2);border-radius:8px;padding:0 10px';     // 直排的輸入框不能用 flex:1（會被壓扁）
    return modal(`<h2>${esc(t(tp ? 'qtEdit' : 'qtAdd'))}</h2>
      <div class="form" style="margin-top:12px">
        <label class="k">${esc(t('qtType'))}</label><select id="qt_type" ${tp ? 'disabled' : ''}><option value="mc">${esc(t('qtMc'))}</option><option value="short" ${st.type === 'short' ? 'selected' : ''}>${esc(t('qtShort'))}</option></select>
        <label class="k">${esc(t('qtQ'))}</label><div style="display:flex;flex-direction:column;gap:6px"><input id="qt_zh" placeholder="${esc(t('zhL'))}" value="${esc(tp ? tp.q.zh : '')}" style="${qStyle}"><input id="qt_en" placeholder="${esc(t('enL'))}" value="${esc(tp ? tp.q.en : '')}" style="${qStyle}"></div>
      </div>
      <div id="qt_opts" style="margin-top:12px"></div>
      <div class="row" style="margin-top:16px">${tp ? `<button class="btn danger" id="qt_del" type="button">${esc(t('qtDel'))}</button>` : ''}<span class="spacer"></span><button class="btn" data-close="">${esc(t('cancel'))}</button><button class="btn brand" id="qt_ok" type="button">${esc(t('save'))}</button></div>`,
    { wide: true, onMount: (el, close) => {
      const draw = () => {
        const box = $('#qt_opts', el);
        if (st.type !== 'mc') { box.innerHTML = `<div class="small muted">${esc(t('qtShortNote'))}</div>`; return; }
        const set = st.src && sets.find((x) => x.setId === st.src);
        box.innerHTML = `<b class="small">${esc(t('qtSrc'))}</b> <select id="qt_src" style="margin-left:8px;height:36px;border:1px solid var(--line2);border-radius:8px;padding:0 8px"><option value="">${esc(t('qtOwn'))}</option>${sets.map((x) => `<option value="${esc(x.setId)}" ${x.setId === st.src ? 'selected' : ''}>${esc(t('qtFromSet', { n: L(x.name) }))}</option>`).join('')}</select>
          ${set ? `<ol class="small" style="margin:8px 0 0;padding-left:20px">${set.options.map((o) => `<li>${esc(o.text.zh)} <span class="muted">/ ${esc(o.text.en)}</span></li>`).join('')}</ol><div class="small muted" style="margin-top:6px">${esc(t('qtSetNote'))}</div>`
            : `<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">${st.opts.map((o, i) => `<div class="row" style="gap:6px"><b class="mono" style="width:18px">${String.fromCharCode(65 + i)}.</b><input data-i="${i}" data-l="zh" value="${esc(o.text.zh)}" placeholder="${esc(t('zhL'))}" style="${inStyle}"><input data-i="${i}" data-l="en" value="${esc(o.text.en)}" placeholder="${esc(t('enL'))}" style="${inStyle}">${st.opts.length > 2 ? `<button class="btn sm ghost" data-rm="${i}" type="button" aria-label="remove">${esc(t('qeDel'))}</button>` : ''}</div>`).join('')}</div>
              ${st.opts.length < 10 ? `<button class="btn sm" id="qt_add" type="button" style="margin-top:8px">${esc(t('optAddRow'))}</button>` : ''}`}`;
        $('#qt_src', el).onchange = (e) => { st.src = e.target.value; draw(); };
        $$('[data-i]', el).forEach((inp) => inp.addEventListener('input', () => { st.opts[+inp.dataset.i].text[inp.dataset.l] = inp.value; }));
        $$('[data-rm]', el).forEach((b) => b.addEventListener('click', () => { st.opts.splice(+b.dataset.rm, 1); draw(); }));
        const add = $('#qt_add', el); if (add) add.onclick = () => { st.opts.push({ text: { zh: '', en: '' } }); draw(); };
      };
      draw();
      $('#qt_type', el).onchange = (e) => { st.type = e.target.value; draw(); };
      $('#qt_ok', el).onclick = async () => {
        try {
          const r = await api('tw_saveQTemplate', { tplId: tp ? tp.tplId : '', type: st.type, q: { zh: $('#qt_zh', el).value.trim(), en: $('#qt_en', el).value.trim() }, optSet: st.src, options: st.opts });
          toast(t('qtSaved', { id: r.tplId })); close(r);
        } catch (e) { toast(e.message, 4500); }
      };
      const del = $('#qt_del', el);
      if (del) del.onclick = async () => {
        if (!(await confirmBox(t('qtDelConfirm', { n: tp.q.zh }), t('qtDel'), t('cancel'), true))) return;
        try { await api('tw_deleteQTemplate', { tplId: tp.tplId }); toast(t('qtDeleted')); close({ deleted: true }); } catch (e) { toast(e.message, 4500); }
      };
    } });
  }
  Object.assign(I18N.zh, { roleTl: 'TL（看成績）', roleTlHint: 'TL：只能看歷史成績（含每位專員的作答明細、匯出 CSV），不能改分數、公布成績或刪除；還沒公布的測驗也看得到。',
    tlNotReleased: '尚未公布：分數可能還會調整，專員也還看不到。', tlListNote: '「尚未公布」的測驗分數可能還會調整。' });
  Object.assign(I18N.en, { roleTl: 'TL (view results)', roleTlHint: 'TL: view results only (including each agent\'s answers and CSV export); cannot change scores, release results or delete. Unreleased quizzes are visible too.',
    tlNotReleased: 'Not released: scores may still change, and agents cannot see them yet.', tlListNote: 'Scores of quizzes that are not released yet may still change.' });
  // 2026-12-02：QA 身分、頁面權限（SOP 路徑圖）
  // BPO 標註（2026-12-22）
  Object.assign(I18N.zh, { roleTag: 'BPO 標註', roleTagHint: 'BPO 標註：只看得到組別有 BPO、已公布成績的 DMS 考題測驗，只能標註缺考原因和錯誤註記；看不到題庫、其他測驗和歷史成績，也不能給分。' });
  Object.assign(I18N.en, { roleTag: 'BPO marker', roleTagHint: 'BPO marker: sees only released DMS quizzes in the BPO group and can only mark absences and error notes; cannot see questions, other quizzes or results, and cannot grade.' });
  Object.assign(I18N.zh, { roleQa: 'QA', roleQaHint: 'QA：只能用「權限設定」的「頁面權限」勾給 QA 的頁面（目前是 SOP 路徑圖），看不到題庫、測驗和成績。', roleTlShort: 'TL', roleAgent: '專員',
    noAccess: '目前沒有開放給你的頁面，請洽管理員。', permPagesTitle: '頁面權限', permPagesHint: '勾選的身分在上方選單看得到這個頁面；專員＝不在使用者名單的人。查看只在畫面上控制，編輯由 Firebase 權限規則把關。', permDelTitle: '刪除權限',
    page_sopTeach: '教學場景', paged_sopTeach: '查看講義和教學場景', page_sopFull: 'SOP 全圖', paged_sopFull: '查看每支 SOP 的完整路徑、搜尋節點', page_sopEdit: '編輯', paged_sopEdit: '新增、編輯講義、教學場景、講義備註' });
  Object.assign(I18N.en, { roleQa: 'QA', roleQaHint: 'QA: can only use the pages ticked for QA in Permissions, under Pages (currently the SOP Map); cannot see questions, quizzes or results.', roleTlShort: 'TL', roleAgent: 'Agent',
    noAccess: 'No pages are open to you yet. Please contact an admin.', permPagesTitle: 'Pages', permPagesHint: 'Ticked roles see the page in the top menu; agents are people not on the user list. Viewing is controlled in the app; editing is enforced by the Firebase rules.', permDelTitle: 'Delete permissions',
    page_sopTeach: 'Lessons', paged_sopTeach: 'View handouts and lessons', page_sopFull: 'All SOPs', paged_sopFull: 'View the full path of each SOP and search nodes', page_sopEdit: 'Edit', paged_sopEdit: 'Add and edit handouts, lessons and notes' });
  Object.assign(I18N.zh, { setQtpl: '題目範本', qtAdd: '新增題目範本', qtEdit: '編輯題目範本', qtType: '題型', qtMc: '選擇題', qtShort: '簡答題', qtQ: '題目', qtSrc: '選項',
    qtOwn: '自己寫選項', qtFromSet: '選項範本：{n}', qtSetMissing: '選項範本已刪除', qtSetNote: '選項範本之後改了，這個題目範本會跟著變；已經套用到案件的題目不會變。',
    qtShortNote: '簡答題範本只有題目；標準答案在案件裡依案件填寫。', qtDel: '刪除範本', qtDelConfirm: '刪除題目範本「{n}」？已經套用到案件的題目不受影響。',
    qtSaved: '已儲存題目範本 {id}', qtDeleted: '已刪除題目範本', qtNone: '還沒有題目範本。可以在這裡新增，或在 DMS 考題的選擇題、簡答題按「存成題目範本」。',
    qtHint: 'DMS 考題的選擇題、簡答題可以「套用題目範本」：題目、選項的英文直接用範本的，不經過翻譯；範本不含正解與詳解。' });
  Object.assign(I18N.en, { setQtpl: 'Question templates', qtAdd: 'Add question template', qtEdit: 'Edit question template', qtType: 'Type', qtMc: 'Multiple choice', qtShort: 'Short answer', qtQ: 'Question', qtSrc: 'Options',
    qtOwn: 'Write my own options', qtFromSet: 'Option set: {n}', qtSetMissing: 'Option set deleted', qtSetNote: 'If the option set changes later, this template follows it; questions already applied to cases do not change.',
    qtShortNote: 'A short-answer template has the question only; the model answer is set in each case.', qtDel: 'Delete template', qtDelConfirm: 'Delete question template "{n}"? Questions already applied to cases are not affected.',
    qtSaved: 'Saved question template {id}', qtDeleted: 'Question template deleted', qtNone: 'No question templates yet. Add one here, or press "Save as question template" on a DMS case question.',
    qtHint: 'DMS case questions can use a question template: the English comes from the template, no machine translation. Templates have no answer key or explanation.' });

  async function setDmsTab(box) {
    const { dms } = await api('tw_getDms');
    const rows = clone(dms.reasons);
    const SOL = ['Return and Refund', 'Refund Only'];
    const cell = 'height:34px;border:1px solid var(--line2);border-radius:8px;padding:0 8px;width:100%;min-width:0';
    box.innerHTML = `${dms.saved ? '' : `<div class="banner info">${esc(t('dmsDefault'))}</div>`}
      <div class="card pad" style="display:flex;flex-direction:column;gap:12px">
        <div><b>${esc(t('dmsReasons'))}</b><div class="small muted" style="margin-top:4px">${esc(t('dmsReasonsHint'))}</div></div>
        <div class="scroll-x"><table class="list dms"><thead><tr><th>${esc(t('dmsZh'))}</th><th>${esc(t('dmsEn'))}</th><th style="text-align:center">Return and Refund</th><th style="text-align:center">Refund Only</th><th>${esc(t('dmsAliases'))}</th><th></th></tr></thead><tbody id="dm_rows"></tbody></table></div>
        <div><button class="btn sm" id="dm_add" type="button">${esc(t('dmsAdd'))}</button></div>
        <div><b>${esc(t('dmsNotes'))}</b><div class="small muted" style="margin:4px 0 6px">${esc(t('dmsNotesHint'))}</div>${ta('dm_notes', 6, dms.notes || '')}</div>
        <div class="row"><button class="btn brand" id="dm_save" ${dms.saved ? 'disabled' : ''}>${esc(t('save'))}</button></div></div>`;
    let dirty = !dms.saved;
    const mark = () => { dirty = true; $('#dm_save').disabled = false; };
    const draw = () => {
      $('#dm_rows').innerHTML = rows.map((r, i) => `<tr><td><input data-i="${i}" data-k="zh" value="${esc(r.zh)}" style="${cell};min-width:150px"></td><td><input data-i="${i}" data-k="en" value="${esc(r.en)}" style="${cell};min-width:330px"></td>
        ${SOL.map((x) => `<td style="text-align:center"><input type="checkbox" data-i="${i}" data-sol="${x}" ${r.solutions.includes(x) ? 'checked' : ''} aria-label="${esc(r.zh)} ${x}"></td>`).join('')}
        <td><input data-i="${i}" data-k="aliases" value="${esc((r.aliases || []).join('; '))}" placeholder="${esc(t('dmsAliasPh'))}" style="${cell};min-width:160px"></td>
        <td><button class="btn sm" data-rm="${i}" type="button" aria-label="${esc(t('qeDel'))}">${esc(t('qeDel'))}</button></td></tr>`).join('');
      $$('#dm_rows input[data-k]').forEach((el) => el.addEventListener('input', () => { const r = rows[+el.dataset.i]; if (el.dataset.k === 'aliases') r.aliases = el.value.split(';').map((x) => x.trim()).filter(Boolean); else r[el.dataset.k] = el.value; mark(); }));
      $$('#dm_rows input[data-sol]').forEach((el) => el.addEventListener('change', () => { const r = rows[+el.dataset.i]; r.solutions = SOL.filter((x) => (x === el.dataset.sol ? el.checked : r.solutions.includes(x))); mark(); }));
      $$('#dm_rows [data-rm]').forEach((b) => b.addEventListener('click', () => { rows.splice(+b.dataset.rm, 1); mark(); draw(); }));
    };
    draw();
    $('#dm_add').onclick = () => { rows.push({ zh: '', en: '', solutions: ['Return and Refund'], aliases: [] }); mark(); draw(); };
    $('#dm_notes').addEventListener('input', mark);
    leaveGuard = () => !dirty || !dms.saved || { title: t('unsavedTitle') };
    $('#dm_save').onclick = async () => {
      $('#dm_save').disabled = true;
      try { const r = await api('tw_saveDms', { reasons: rows, notes: $('#dm_notes').value, baseUpdatedAt: dms.updatedAt }); dmsRules = r.dms; topicsCache = null; libMeta = null; dirty = false; leaveGuard = null; toast(t('dmsSaved')); viewSettings(); }
      catch (e) { toast(e.message, 5000); $('#dm_save').disabled = false; }
    };
  }

  async function setRolesTab(box) {
    const r = await api('tw_listRoles');
    const roleName = (x) => t(x === 'admin' ? 'roleAdmin' : x === 'tw' ? 'roleTw' : x === 'tl' ? 'roleTl' : x === 'qa' ? 'roleQa' : x === 'bpotag' ? 'roleTag' : 'roleBpo');
    const fld = 'height:38px;border:1px solid var(--line2);border-radius:8px;padding:0 10px';
    box.innerHTML = `<div class="card pad" style="margin-bottom:12px"><form id="rf" class="row" style="gap:8px"><b>${esc(t('roleAdd'))}</b><input id="r_email" type="email" placeholder="name@shopee.com" required style="${fld};width:min(300px,100%)"><select id="r_role" style="${fld}"><option value="admin">${esc(t('roleAdmin'))}</option><option value="tw">${esc(t('roleTw'))}</option><option value="bpo" selected>${esc(t('roleBpo'))}</option><option value="bpotag">${esc(t('roleTag'))}</option><option value="tl">${esc(t('roleTl'))}</option><option value="qa">${esc(t('roleQa'))}</option></select><button class="btn brand" type="submit">${esc(t('add'))}</button></form><div class="small muted" style="margin-top:8px">${esc(t('roleHint'))}<br>${esc(t('roleAdminHint'))}<br>${esc(t('roleTagHint'))}<br>${esc(t('roleTlHint'))}<br>${esc(t('roleQaHint'))}</div></div>
      <div class="card scroll-x"><table class="list"><thead><tr><th>${esc(t('roleEmail'))}</th><th>${esc(t('roleRole'))}</th><th class="hide-sm">${esc(t('roleBy'))}</th><th></th></tr></thead><tbody>
      ${r.owner && !r.roles.some((x) => x.email === r.owner) ? `<tr><td>${esc(r.owner)}</td><td><span class="chip brand">${esc(t('roleOwner'))}</span></td><td class="hide-sm"></td><td></td></tr>` : ''}
      ${r.roles.map((x) => `<tr><td>${esc(x.email)}</td><td><span class="chip ${x.role === 'admin' ? 'warn' : x.role === 'tw' ? 'brand' : x.role === 'tl' || x.role === 'qa' ? '' : 'info'}">${esc(roleName(x.role))}</span>${x.email === r.owner ? ` <span class="chip">${esc(t('roleOwner'))}</span>` : ''}${x.company === false ? ` <span class="chip danger">${esc(t('roleNotCompany'))}</span>` : ''}</td><td class="hide-sm small muted">${esc(x.addedBy)}</td><td style="text-align:right">${x.email === me.email ? '' : `<button class="btn sm danger" data-rm="${esc(x.email)}">${esc(t('roleRemove'))}</button>`}</td></tr>`).join('')}
      </tbody></table></div>`;
    $('#rf').addEventListener('submit', async (e) => {
      e.preventDefault();
      try { const x = await api('tw_setRole', { email: $('#r_email').value, role: $('#r_role').value }); toast(t('roleAdded', { e: x.email })); viewAdmin(); } catch (err) { toast(err.message, 4500); }
    });
    $$('[data-rm]', box).forEach((b) => b.addEventListener('click', async () => {
      if (!(await confirmBox(t('roleRemoveConfirm', { e: b.dataset.rm }), t('roleRemove'), t('cancel'), true))) return;
      try { await api('tw_removeRole', { email: b.dataset.rm }); toast(t('roleRemoved', { e: b.dataset.rm })); viewAdmin(); } catch (err) { toast(err.message, 4500); }
    }));
  }

  async function setSystemTab(box) {
    const r = await api('tw_getSettings');
    const keys = Object.keys(r.values);
    box.innerHTML = `<div class="card scroll-x"><table class="list"><thead><tr><th>${esc(t('sysKey'))}</th><th>${esc(t('sysNote'))}</th><th>${esc(t('sysValue'))}</th><th></th></tr></thead><tbody>${keys.map((k) => `<tr><td class="mono small">${esc(k)}</td><td class="small">${esc(r.values[k].note || '')}</td><td><input type="number" step="any" min="0" data-k="${esc(k)}" value="${esc(r.values[k].value)}" style="width:96px;height:34px;border:1px solid var(--line2);border-radius:8px;padding:0 8px"></td><td style="text-align:right"><button class="btn sm" data-sv="${esc(k)}">${esc(t('save'))}</button></td></tr>`).join('')}</tbody></table></div>
      <div class="card panel" style="margin-top:14px"><b>補寫錯題題號</b><div class="small soft">2026-12-24 以前公布的測驗，專員的「要複習」只看得到分數。按一次補上題號，不會動到分數；之後公布的會自動帶。讀取次數大約是已公布的場次 × 每場交卷人數 × 2，建議在當天沒有考試的時候做。</div><div><button class="btn" type="button" id="fillW">補寫</button></div></div>`;
    $('#fillW').onclick = async () => {
      if (!(await confirmBox('補寫已公布測驗的錯題題號？\n只補題號，不會動到分數和測驗狀態。', '補寫'))) return;
      $('#fillW').disabled = true;
      try { const r = await api('x_fillWrong'); toast(`已檢查 ${r.sessions} 場，補寫 ${r.filled} 筆成績`, 5000); } catch (e) { toast(e.message, 6000); }
      $('#fillW').disabled = false;
    };
    $$('[data-sv]', box).forEach((b) => b.addEventListener('click', async () => {
      const k = b.dataset.sv, v = $(`[data-k="${k}"]`, box).value;
      try { await api('tw_saveSetting', { key: k, value: v }); toast(t('sysSaved')); } catch (e) { toast(e.message, 4500); }
    }));
  }

  // ───────── 系統管理（只有管理員）：使用者、權限設定、組別、類別、錯誤主因、缺考原因、系統設定、改動紀錄；頁面在 viewSettings ─────────
  // 2026-11-20 拿掉「重置資料」：只清變化題卻會把 DMS 案件／圖片共用的編號（C、I）一起歸零，上線後不能再用
  // 2026-12-10 加「改動紀錄」：講師從匯入到上架改了哪些地方（只有管理員看得到）
  /** 組別（管理員）：整個系統共用的分類；停用的組別不能再選，已經用在案件上的保留 */
  async function setGroupsTab(box) {
    const meta = await api('t_topics');
    let items = meta.groups.map((x) => Object.assign({}, x)), dirty = false;
    listEditor(box, { title: t('setGroups'), hint: t('grpHint'), items, add: t('grpAdd'), save: async (list) => { const r = await api('ad_saveGroups', { items: list }); topicsCache = null; libMeta = null; return r.groups; } });
  }
  // 測驗類別（發佈 DMS 考題測驗必填）、錯誤主因（閱卷批改註記）、缺考原因（標註沒交卷的人）：2026-12-24 從組別頁拆成各自一頁
  const setListTab = (kind) => async (box) => {
    const xm = await api('x_meta'), one = (key, title, cfg) => listEditor(box, Object.assign({ title, save: async (list) => (await api('ad_saveList', { key, items: list })).items }, cfg));
    if (kind === 'cats') return one('quizCats', '測驗類別', { items: xm.cats, add: '新增類別', qs: true, note: true, shuffle: true, hint: '新增 DMS 考題測驗時必選，長期追蹤依類別看。停用後不能再選，已經用在測驗上的保留。「固定題目」是每場都考同樣題目的類別（例如晨練），依題目順序填，長期追蹤會多出各題正確率。勾「錯誤註記」的類別，閱卷時可以註記錯誤主因和 Remark。「考試預設打亂」在新增考試時自動帶入，講師可以單場再改；已經發佈的測驗不受影響。' });
    if (kind === 'errs') return one('errReasons', '錯誤主因', { items: xm.errReasons || [], add: '新增原因', en: true, hint: '閱卷時註記沒拿滿分的原因，所有開啟錯誤註記的類別共用。停用的原因不能再選，已經註記的保留。「其他」要寫 Remark。英文名稱給英文介面用。' });
    return one('absReasons', '缺考原因', { items: xm.reasons, add: '新增原因', en: true, hint: '測驗結束後，講師在「作答進度」幫沒交卷的人標註；有標註的算免考，不算缺考。「離職」標了會問要不要從常用名單移除，「其他」要填 Remark。' });
  };

  /** 名稱＋啟用的清單編輯器（組別、測驗類別、錯誤主因、缺考原因共用）。cfg：title、hint、items、add、save(list)＝存檔回傳新清單；qs／note／shuffle／en＝要不要多那幾欄 */
  function listEditor(box, cfg) {
    let items = cfg.items.map((x) => Object.assign({}, x)), dirty = false;
    const SH = [['opt', '選項'], ['case', '案件'], ['mod', '考題']];
    const guard = () => { leaveGuard = () => !dirty || { title: t('unsavedTitle'), save: async () => save() }; };
    const touch = () => { dirty = true; $('[data-lsave]').disabled = false; guard(); };
    async function save() {
      try { items = (await cfg.save(items)).map((x) => Object.assign({}, x)); dirty = false; leaveGuard = null; toast('已儲存' + cfg.title); if (box.isConnected) draw(); return true; }
      catch (e) { toast(e.message, 5000); return false; }
    }
    const draw = () => {
      if ($('#spT')) $('#spT').outerHTML = `<div class="row" id="spT"><h2>${esc(cfg.title)}</h2><span class="spacer"></span><button class="btn" type="button" data-ladd>${esc(cfg.add)}</button><button class="btn brand" type="button" data-lsave ${dirty ? '' : 'disabled'}>${esc(t('save'))}</button></div>`;
      box.innerHTML = `<div class="stack"><div class="small soft">${esc(cfg.hint)}</div>
        <div class="card scroll-x"><table class="list setl"><thead><tr><th>${cfg.en || !cfg.qs ? '名稱' : '類別名稱'}</th>${cfg.en ? '<th>英文名稱</th>' : ''}${cfg.qs ? '<th style="width:30%">固定題目</th>' : ''}${cfg.shuffle ? '<th>考試預設打亂</th>' : ''}${cfg.note ? '<th>錯誤註記</th>' : ''}<th>啟用</th><th></th></tr></thead><tbody>
        ${items.map((x, i) => `<tr><td><input type="text" class="f" data-ln="${i}" value="${esc(x.name)}" maxlength="30" aria-label="名稱"></td>
          ${cfg.en ? `<td><input type="text" class="f" data-le="${i}" value="${esc(x.en || '')}" placeholder="選填" maxlength="40" aria-label="英文名稱"></td>` : ''}
          ${cfg.qs ? `<td><input type="text" class="f" data-lq="${i}" value="${esc((x.qs || []).join('、'))}" placeholder="選填，用、分隔" aria-label="固定題目"></td>` : ''}
          ${cfg.shuffle ? `<td class="nowrap">${SH.map(([sk, nm]) => `<label style="margin-right:10px"><input type="checkbox" data-ls="${i}" data-lsk="${sk}" ${(x.shuffle || {})[sk] ? 'checked' : ''}> ${nm}</label>`).join('')}</td>` : ''}
          ${cfg.note ? `<td><input type="checkbox" data-lnote="${i}" ${x.note ? 'checked' : ''} aria-label="錯誤註記"></td>` : ''}
          <td><input type="checkbox" data-la="${i}" ${x.active ? 'checked' : ''} aria-label="啟用"></td>
          <td class="acts-c"><button class="btn sm" type="button" data-lu="${i}" ${i ? '' : 'disabled'}>上移</button> <button class="btn sm" type="button" data-ld="${i}" ${i < items.length - 1 ? '' : 'disabled'}>下移</button>${x.id ? '' : ` <button class="btn sm" type="button" data-lx="${i}">刪除</button>`}</td></tr>`).join('')}</tbody></table></div>
        <div class="small soft">已經存過的只能停用，不能刪除；剛新增還沒存的可以刪除。</div></div>`;
      const on = (sel, ev, fn) => $$(sel, box).forEach((el) => el.addEventListener(ev, () => { fn(el); touch(); }));
      on('[data-ln]', 'input', (el) => { items[+el.dataset.ln].name = el.value; });
      on('[data-le]', 'input', (el) => { items[+el.dataset.le].en = el.value; });
      on('[data-lq]', 'input', (el) => { items[+el.dataset.lq].qs = el.value.split(/[、,，;；\n]+/).map((q) => q.trim()).filter(Boolean); });
      on('[data-la]', 'change', (el) => { items[+el.dataset.la].active = el.checked; });
      on('[data-lnote]', 'change', (el) => { items[+el.dataset.lnote].note = el.checked; });
      on('[data-ls]', 'change', (el) => { const x = items[+el.dataset.ls]; x.shuffle = Object.assign({}, x.shuffle, { [el.dataset.lsk]: el.checked }); });
      const move = (i, d) => { const x = items.splice(i, 1)[0]; items.splice(i + d, 0, x); touch(); draw(); };
      $$('[data-lu]', box).forEach((el) => el.addEventListener('click', () => move(+el.dataset.lu, -1)));
      $$('[data-ld]', box).forEach((el) => el.addEventListener('click', () => move(+el.dataset.ld, 1)));
      $$('[data-lx]', box).forEach((el) => el.addEventListener('click', () => { items.splice(+el.dataset.lx, 1); touch(); draw(); }));
      $('[data-ladd]').onclick = () => { items.push(Object.assign({ id: '', name: '', active: true }, cfg.shuffle ? { shuffle: { opt: true, case: true, mod: false } } : {})); touch(); draw(); const ins = $$('[data-ln]', box); ins[ins.length - 1].focus(); };
      $('[data-lsave]').onclick = async () => { $('[data-lsave]').disabled = true; if (!(await save())) $('[data-lsave]').disabled = false; };
    };
    draw();
  }

  async function setPermsTab(box) {
    const r = await api('ad_getPerms');
    const perms = JSON.parse(JSON.stringify(r.perms)), pages = JSON.parse(JSON.stringify(r.pages));
    const PAGE = { bankQ: 'navBank', case: 'permPageCase', draft: 'navDrafts', draftQ: 'navDrafts', session: 'navSessions', sample: 'navLibrary', request: 'navLibrary', retake: 'navSessions' };
    const ROLES = ['admin', 'tw', 'bpo'], RN = { admin: 'roleAdmin', tw: 'roleTw', bpo: 'roleBpo', tl: 'roleTlShort', qa: 'roleQa', agent: 'roleAgent' };
    // 頁面權限（2026-12-02）：SOP 路徑圖的教學場景、SOP 全圖、編輯；欄位多了 TL、QA、專員，不能勾的格子顯示「—」
    const PROLES = ['admin', 'tw', 'bpo', 'tl', 'qa', 'agent'];
    const cell = (k, role) => {
      if (role === 'admin') return `<input type="checkbox" checked disabled title="${esc(t('permAdminAlways'))}">`;
      if (role === 'bpo' && r.twOnly.includes(k)) return `<span class="soft" title="${esc(t('permTwOnly'))}">—</span>`;
      return `<input type="checkbox" data-pk="${k}" data-pr="${role}" ${perms[k].includes(role) ? 'checked' : ''}>`;
    };
    const pcell = (k, role) => {
      if (role === 'admin') return `<input type="checkbox" checked disabled title="${esc(t('permAdminAlways'))}">`;
      if (!r.pageRoles[k].includes(role)) return '<span class="soft">—</span>';
      return `<input type="checkbox" data-gk="${k}" data-pr="${role}" ${pages[k].includes(role) ? 'checked' : ''}>`;
    };
    const th = (list) => list.map((x) => `<th style="text-align:center">${esc(t(RN[x]))}</th>`).join('');
    box.innerHTML = `<h2 style="margin:0 0 4px">${esc(t('permPagesTitle'))}</h2><div class="small muted" style="margin-bottom:8px">${esc(t('permPagesHint'))}</div>
      <div class="card scroll-x"><table class="list"><thead><tr><th>${esc(t('permPage'))}</th><th>${esc(t('permAction'))}</th>${th(PROLES)}</tr></thead><tbody>
      ${r.pageKeys.map((k) => `<tr><td class="small">${esc(t('navSop'))}</td><td><b>${esc(t('page_' + k))}</b><div class="small soft">${esc(t('paged_' + k))}</div></td>${PROLES.map((x) => `<td style="text-align:center">${pcell(k, x)}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
      <h2 style="margin:20px 0 4px">${esc(t('permDelTitle'))}</h2><div class="small muted" style="margin-bottom:8px">${esc(t('permHint'))}</div>
      <div class="card scroll-x"><table class="list"><thead><tr><th>${esc(t('permPage'))}</th><th>${esc(t('permAction'))}</th>${th(ROLES)}</tr></thead><tbody>
      ${r.keys.map((k) => `<tr><td class="small">${esc(t(PAGE[k]))}</td><td><b>${esc(t('perm_' + k))}</b><div class="small soft">${esc(t('permd_' + k))}</div></td>${ROLES.map((x) => `<td style="text-align:center">${cell(k, x)}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
      <div class="row" style="margin-top:12px"><span class="small muted">${r.updatedBy ? esc(t('permLast', { by: r.updatedBy, at: dt(r.updatedAt) })) : ''}</span><span class="spacer"></span><button class="btn brand" id="pm_save" disabled>${esc(t('save'))}</button></div>`;
    const flip = (obj, k, role, on) => { if (on && !obj[k].includes(role)) obj[k].push(role); else if (!on) obj[k] = obj[k].filter((x) => x !== role); $('#pm_save').disabled = false; };
    $$('[data-pk]', box).forEach((c) => c.addEventListener('change', () => flip(perms, c.dataset.pk, c.dataset.pr, c.checked)));
    $$('[data-gk]', box).forEach((c) => c.addEventListener('change', () => flip(pages, c.dataset.gk, c.dataset.pr, c.checked)));
    $('#pm_save').onclick = async () => {
      $('#pm_save').disabled = true;
      try { await api('ad_savePerms', { perms, pages }); me = await api('me'); toast(t('permSaved')); viewAdmin(); } catch (e) { toast(e.message, 5000); $('#pm_save').disabled = false; }
    };
  }

  /** 改動紀錄（2026-12-10，Chris）：講師從匯入到上架改了哪些地方、實際編輯多久，找能在匯入時自動做的調整。
   *  資料：meta/editIndex（1 次讀取）；點案件才讀那個案件的 editLogs（1 次讀取）。 */
  async function setEditsTab(box) {
    const items = (await api('e_index')).items;
    const groups = (await api('t_topics').catch(() => ({ groups: [] }))).groups || [];
    // 動作分類（篩選用）
    const KIND = { 隱藏: 'hide', 取消隱藏: 'hide', 改值: 'edit', 改文字: 'edit', 改內容: 'edit', '換 tag 顏色': 'edit',
      刪除: 'del', 之後全刪: 'del', 刪除欄位: 'del', 刪列: 'del', 刪照片影片: 'del', 新增: 'add', 新增欄位: 'add', 填寫: 'add', 套用範本: 'add', 上傳: 'add', 選擇: 'set' };
    const KINDS = [['', '全部'], ['hide', '隱藏'], ['edit', '改值'], ['del', '刪除'], ['add', '新增'], ['set', '設定']];
    const parse = (s) => { const x = String(s).split('|'); return { a: x[0], k: x[1], l: x[2], v: x[3], n: Number(x[4]) || 0 }; };
    const mainOf = (it) => { const e = Object.entries(it.ed || {}).sort((x, y) => y[1] - x[1]); return e.length && e[0][1] > 0 ? e[0][0] : it.by || ''; };
    const secOf = (it) => Object.values(it.ed || {}).reduce((x, y) => x + (Number(y) || 0), 0);
    const short = (e) => String(e || '').replace(/@.*/, '');
    const mins = (sec) => Math.round(sec / 60);
    // 原樣的種類（2026-12-10b）。2026-12-10c：不用篩選——改動統計只算匯入、複製（從頭開始記，才代表「匯入後講師都在做什麼」）；
    // 下架後另外列「上架後又改了什麼」；部分、沒有原樣只出現在講師時間和案件列表
    const FULL = ['import', 'copy'];
    const ORIG = { import: '匯入', copy: '複製', relist: '下架後', partial: '部分', none: '沒有原樣' };
    // 12-10a 的舊資料沒有 ok：用 orig 判斷；沒有原樣的存檔次數是整個歷史，不準 → 不顯示
    const kindOf = (it) => it.ok || (it.orig === 2 ? (it.copyOf ? 'copy' : 'import') : it.orig === 1 ? 'partial' : 'none');
    const rows = Object.entries(items).map(([id, it]) => {
      const ok = kindOf(it);
      return Object.assign({}, it, { id, ok, main: mainOf(it), sec: secOf(it), ch: (it.k || []).map(parse), saves: !it.ok && ok === 'none' ? null : it.saves });
    }).sort((x, y) => (y.at || 0) - (x.at || 0));
    // 英文檢查（2026-12-10d）：上架後排程翻譯，講師關閉英文對照時寫進 tx（ok 確認、man 人工修改、un 未確認、none 沒有英文、sec 每位講師秒數）
    const txSecOf = (r) => Object.values((r.tx && r.tx.sec) || {}).reduce((x, y) => x + (Number(y) || 0), 0);
    const teachers = [...new Set(rows.map((r) => r.main).concat(rows.flatMap((r) => Object.keys((r.tx && r.tx.sec) || {}))).filter(Boolean))].sort();
    const F = { from: '', to: '', who: '', grp: '', kind: '', open: '', caseOpen: '' };
    const day = (v, end) => (v ? new Date(v + (end ? 'T23:59:59' : 'T00:00:00')).getTime() : 0);

    const pick = () => rows.filter((r) => (!F.from || r.at >= day(F.from)) && (!F.to || r.at <= day(F.to, true))
      && (!F.who || r.main === F.who) && (!F.grp || (r.groups || []).includes(F.grp)));
    const savesTxt = (r) => (r.saves == null ? '-' : r.saves + ' 次');
    const changeOk = (c) => c.a !== '設定' || F.kind === 'set' ? (!F.kind || KIND[c.k] === F.kind) : false;
    const count = (r) => r.ch.filter((c) => c.a !== '設定').reduce((x, c) => x + c.n, 0);

    const draw = () => {
      const list = pick(), full = list.filter((r) => FULL.includes(r.ok)), relist = list.filter((r) => r.ok === 'relist');
      // 改動統計：區塊 → 動作＋項目 → 幾個案件、改成什麼。tag 區分兩個區塊（展開的列不會互相影響）
      const statOf = (set, tag, empty) => {
        if (!set.length) return `<div class="small muted">${empty}</div>`;
        const agg = new Map();
        set.forEach((r) => r.ch.filter(changeOk).forEach((c) => {
          const key = c.a + '|' + c.k + '|' + c.l;
          if (!agg.has(key)) agg.set(key, { a: c.a, k: c.k, l: c.l, cases: [], n: 0, vals: new Map() });
          const g = agg.get(key);
          g.cases.push({ id: r.id, title: r.title, v: c.v, n: c.n }); g.n += c.n;
          if (c.v) g.vals.set(c.v, (g.vals.get(c.v) || 0) + 1);
        }));
        const areas = [];
        [...agg.values()].forEach((g) => { let x = areas.find((y) => y.a === g.a); if (!x) areas.push(x = { a: g.a, list: [] }); x.list.push(g); });
        const areaRank = (a) => (a === '設定' ? 3 : a === '題目' ? 2 : a.startsWith('前幾次') ? 1 : 0);
        areas.sort((x, y) => areaRank(x.a) - areaRank(y.a));
        areas.forEach((x) => x.list.sort((p, q) => q.cases.length - p.cases.length));
        const pct = (n) => Math.round((n / set.length) * 100);
        if (!areas.length) return '<div class="small muted">沒有這類改動</div>';
        return areas.map((x) => `<div class="ed-area">${esc(x.a)}</div>` + x.list.map((g) => {
          const key = tag + g.a + '|' + g.k + '|' + g.l, on = F.open === key;
          const vals = [...g.vals.entries()].sort((p, q) => q[1] - p[1]).slice(0, 4).map(([v, n]) => `${esc(v)} ${n} 案`).join('　');
          const avg = g.cases.length && g.n > g.cases.length ? `平均 ${(g.n / g.cases.length).toFixed(1)}` : '';
          const sub = [vals, avg].filter(Boolean).join('　');
          return `<div class="ed-row${pct(g.cases.length) >= 80 ? ' hi' : ''}" data-open="${esc(key)}"><span>${esc(g.k)}${g.l ? ' ' + esc(g.l) : ''}</span><span class="muted">${g.cases.length} 案　${pct(g.cases.length)}%</span>
            ${sub ? `<div class="ed-sub">${sub}</div>` : ''}
            ${on ? `<div class="ed-cases">${g.cases.map((c) => `<a href="#/case/${esc(c.id)}" target="_blank">${esc(c.id)}</a> ${esc(c.title)}${c.v ? '　' + esc(c.v) : ''}${c.n > 1 ? '　' + c.n : ''}`).join('<br>')}</div>` : ''}</div>`;
        }).join('')).join('');
      };
      const statHtml = statOf(full, 'F|', '目前沒有從匯入或複製開始記錄、而且已經上架的案件（這個功能上線後才開始存檔的案件，上架後才會有）。');
      const relistHtml = statOf(relist, 'R|', '目前沒有上架後又下架修改的案件。');
      // 英文翻譯：只算講師寫的字（題目、選項、情境說明）
      const txs = list.filter((r) => r.tx), sum = (k) => txs.reduce((x, r) => x + (Number(r.tx[k]) || 0), 0);
      const txOk = sum('ok'), txMan = sum('man');
      const txHtml = !txs.length ? '<div class="small muted">目前沒有講師檢查過英文的案件。</div>'
        : `<div class="small">${txs.length} 個案件：確認沿用機器翻譯 ${txOk} 句、人工修改 ${txMan} 句${txOk + txMan ? `（佔 ${Math.round((txMan / (txOk + txMan)) * 100)}%）` : ''}、還沒確認 ${sum('un')} 句、沒有英文 ${sum('none')} 句；平均檢查 ${mins(txs.reduce((x, r) => x + txSecOf(r), 0) / txs.length)} 分鐘</div>
          <div class="ed-cases" style="padding-left:0">${txs.slice().sort((x, y) => (y.tx.man || 0) - (x.tx.man || 0)).map((r) => `<a href="#/case/${esc(r.id)}" target="_blank">${esc(r.id)}</a> ${esc(r.title || '')}　人工修改 ${r.tx.man || 0}／確認 ${r.tx.ok || 0}／未確認 ${r.tx.un || 0}　檢查 ${mins(txSecOf(r))} 分鐘`).join('<br>')}</div>`;
      // 2 講師狀況（主要講師＝實際編輯最久的人）
      const tRows = teachers.map((w) => { const rs = list.filter((r) => r.main === w && r.at), tr = list.filter((r) => r.tx && Number((r.tx.sec || {})[w]) > 0); return { w, rs, tr }; })
        .filter((x) => x.rs.length || x.tr.length);
      const avg = (rs, f) => (rs.length ? rs.reduce((x, r) => x + f(r), 0) / rs.length : 0);
      const teachHtml = !tRows.length ? '<div class="small muted">沒有資料</div>'
        : `<table class="list"><thead><tr><th>講師</th><th>案件</th><th>平均實際編輯</th><th>平均改動</th><th>平均存檔</th><th>平均英文檢查</th></tr></thead><tbody>
          ${tRows.map((x) => { const o = x.rs.filter((r) => FULL.includes(r.ok)), sv = x.rs.filter((r) => r.saves != null); return `<tr class="click" data-who="${esc(x.w)}"><td>${esc(short(x.w))}</td><td>${x.rs.length}</td><td>${mins(avg(x.rs, (r) => r.sec))} 分鐘</td>
            <td>${o.length ? Math.round(avg(o, count)) + ' 處' : '-'}</td><td>${sv.length ? Math.round(avg(sv, (r) => r.saves)) + ' 次' : '-'}</td>
            <td>${x.tr.length ? mins(avg(x.tr, (r) => Number(r.tx.sec[x.w]) || 0)) + ' 分鐘（' + x.tr.length + ' 案）' : '-'}</td></tr>`; }).join('')}</tbody></table>`;
      // 3 案件
      const caseHtml = !list.length ? '<div class="small muted">沒有資料</div>'
        : `<table class="list"><thead><tr><th>案件</th><th>主要講師</th><th>上架</th><th>實際編輯</th><th>改動</th><th>存檔</th><th>原樣</th><th>英文檢查</th></tr></thead><tbody>
          ${list.map((r) => `<tr class="click" data-case="${esc(r.id)}"><td><b>${esc(r.id)}</b> ${esc(r.title)}${r.copyOf ? `<div class="small muted">複製自 ${esc(r.copyOf)}</div>` : ''}</td><td>${esc(short(r.main)) || '-'}</td><td class="small">${r.at ? esc(dt(r.at)) : '-'}</td>
            <td>${r.at ? mins(r.sec) + ' 分鐘' : '-'}</td><td>${r.ok !== 'none' ? count(r) + ' 處' : '-'}</td><td>${savesTxt(r)}</td><td class="small">${r.at ? ORIG[r.ok] || '' : '-'}</td>
            <td class="small">${r.tx ? `${mins(txSecOf(r))} 分鐘<div class="muted">改 ${r.tx.man || 0}／確認 ${r.tx.ok || 0}</div>` : '-'}</td></tr>
            ${F.caseOpen === r.id ? `<tr><td colspan="8" id="ed_case"><span class="spin"></span></td></tr>` : ''}`).join('')}</tbody></table>`;

      box.innerHTML = `<div class="card pad" style="display:flex;flex-direction:column;gap:14px">
        <div class="small muted">講師從匯入到上架改了哪些地方、實際編輯多久（兩次動作間隔超過 5 分鐘不算；同一位講師同時開兩個分頁編輯同一案件，時間會重複算）。只有管理員看得到。
          原樣：匯入＝從匯入開始記（最準）；複製＝從複製當下開始記；下架後＝上架後又下架修改，記的是上架後改了什麼；部分＝這個功能上線前就改過一部分，只當參考；沒有原樣＝只有時間，沒有改動。</div>
        <div class="row" style="gap:8px">
          <span class="small muted">上架期間</span><input type="date" id="ed_from" value="${esc(F.from)}" class="ed-in"><span class="small muted">到</span><input type="date" id="ed_to" value="${esc(F.to)}" class="ed-in">
          <select id="ed_who" class="ed-in"><option value="">全部講師</option>${teachers.map((w) => `<option value="${esc(w)}" ${F.who === w ? 'selected' : ''}>${esc(short(w))}</option>`).join('')}</select>
          <select id="ed_grp" class="ed-in"><option value="">全部組別</option>${groups.map((g) => `<option value="${esc(g.id)}" ${F.grp === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
          <span class="spacer"></span><button class="btn sm" id="ed_csv1">匯出改動明細 CSV</button><button class="btn sm" id="ed_csv2">匯出案件 CSV</button>
        </div>
        <div class="row" style="gap:8px"><h2>改動統計</h2><span class="small muted">只算從匯入或複製開始記錄的 ${full.length} 個案件</span></div>
        <div class="row" style="gap:6px">${KINDS.map(([k, n]) => `<button class="btn sm ${F.kind === k ? 'brand' : 'ghost'}" data-kind="${k}">${n}</button>`).join('')}<span class="small muted">底色＝八成以上的案件都有，可以考慮匯入時自動做；點一列看是哪些案件</span></div>
        <div>${statHtml}</div>
        <div class="row" style="gap:8px"><h2>上架後又改了什麼</h2><span class="small muted">只算上架後又下架修改的 ${relist.length} 個案件，和上面分開算</span></div>
        <div>${relistHtml}</div>
        <div class="row" style="gap:8px"><h2>英文翻譯</h2><span class="small muted">講師上架後檢查排程翻譯的英文；只有講師寫的字（題目、選項、情境說明），DMS 內容用 DMS 的翻譯，不在這裡</span></div>
        <div>${txHtml}</div>
        <div class="row" style="gap:8px"><h2>講師狀況</h2><span class="small muted">全部 ${list.length} 個案件；平均改動只算匯入、複製的案件</span></div><div class="scroll-x">${teachHtml}</div>
        <div class="row" style="gap:8px"><h2>案件</h2><span class="small muted">全部 ${list.length} 個案件</span></div><div class="scroll-x">${caseHtml}</div></div>`;

      const set = (k, v) => { F[k] = v; F.open = ''; F.caseOpen = ''; draw(); };
      $('#ed_from').onchange = (e) => set('from', e.target.value);
      $('#ed_to').onchange = (e) => set('to', e.target.value);
      $('#ed_who').onchange = (e) => set('who', e.target.value);
      $('#ed_grp').onchange = (e) => set('grp', e.target.value);
      $$('[data-kind]', box).forEach((el) => el.addEventListener('click', () => set('kind', el.dataset.kind)));
      $$('[data-open]', box).forEach((el) => el.addEventListener('click', (e) => { if (e.target.closest('a')) return; F.open = F.open === el.dataset.open ? '' : el.dataset.open; draw(); }));
      $$('[data-who]', box).forEach((el) => el.addEventListener('click', () => set('who', el.dataset.who)));
      $$('[data-case]', box).forEach((el) => el.addEventListener('click', () => { F.caseOpen = F.caseOpen === el.dataset.case ? '' : el.dataset.case; draw(); }));
      if (F.caseOpen) caseDetail(F.caseOpen);
      $('#ed_csv1').onclick = () => downloadCsv('改動明細.csv', [['案件', '標題', '主要講師', '上架時間', '原樣', '區塊', '動作', '項目', '值', '數量']]
        .concat(list.flatMap((r) => r.ch.map((c) => [r.id, r.title, short(r.main), fmtDT(r.at), ORIG[r.ok] || '', c.a, c.k, c.l, c.v, c.n]))));
      $('#ed_csv2').onclick = () => downloadCsv('改動紀錄_案件.csv', [['案件', '標題', '主要講師', '上架時間', '上架講師', '實際編輯（分）', '改動處數', '存檔次數', '原樣', '複製自', '各講師實際編輯（分）',
        '英文檢查（分）', '英文確認句數', '英文人工修改句數', '英文未確認句數', '各講師英文檢查（分）']]
        .concat(list.map((r) => [r.id, r.title, short(r.main), r.at ? fmtDT(r.at) : '', short(r.by), r.at ? mins(r.sec) : '', r.ok !== 'none' ? count(r) : '', r.saves == null ? '' : r.saves, r.at ? ORIG[r.ok] || '' : '', r.copyOf || '',
          Object.entries(r.ed || {}).map(([w, x]) => short(w) + ' ' + mins(x)).join('、'),
          r.tx ? mins(txSecOf(r)) : '', r.tx ? r.tx.ok || 0 : '', r.tx ? r.tx.man || 0 : '', r.tx ? r.tx.un || 0 : '',
          r.tx ? Object.entries(r.tx.sec || {}).map(([w, x]) => short(w) + ' ' + mins(x)).join('、') : ''])));
    };

    // 一個案件的改動摘要（點了才讀 editLogs，1 次讀取）
    const caseDetail = async (id) => {
      const el = $('#ed_case');
      let log;
      try { log = (await api('e_get', { caseId: id })).log; } catch (e) { if (el) el.innerHTML = `<span class="small muted">${esc(e.message)}</span>`; return; }
      if (!$('#ed_case')) return;
      const by = new Map();
      (log.changes || []).forEach((c) => { if (!by.has(c.a)) by.set(c.a, []); by.get(c.a).push(c); });
      const times = [['匯入', log.importAt], ['第一次編輯', log.firstEditAt], ['上架', log.approvedAt]].filter((x) => x[1]).map(([n, v]) => `${n} ${dt(v)}`).join('　');
      const eds = Object.entries(log.editSec || {}).map(([w, x]) => `${short(w)} ${mins(x)} 分鐘`).join('、');
      $('#ed_case').innerHTML = `<div class="small" style="display:flex;flex-direction:column;gap:6px">
        <div class="muted">${esc(times)}${eds ? '　實際編輯：' + esc(eds) : ''}${log.origKind ? '　原樣：' + esc(ORIG[log.origKind] || log.origKind) + (log.origKind === 'partial' ? '（第 ' + log.origRev + ' 次存檔後的內容，之前的改動沒有算到）' : '') : ''}</div>
        ${!log.hasOrig ? '<div class="muted">沒有匯入原樣，無法比對改動</div>' : [...by.entries()].map(([a, cs]) => `<div><b>${esc(a)}</b>　${cs.map((c) => esc(c.k + (c.l ? ' ' + c.l : '') + (c.n > 1 ? ' ' + c.n : '') + (c.v ? '（' + c.v + '）' : ''))).join('、')}</div>`).join('')}
        <div><a href="#/case/${esc(id)}" target="_blank">打開案件</a></div></div>`;
    };
    draw();
  }

  async function setResetTab(box) {
    const r = await api('ad_resetData', { dryRun: true }), c = r.counts;
    box.innerHTML = `<div class="card pad" style="display:flex;flex-direction:column;gap:12px;max-width:820px"><h2>${esc(t('resetTitle'))}</h2>
      <div class="banner err">${esc(t('resetWarn'))}</div>
      <table class="list"><tbody>${[['drafts', 'navDrafts'], ['bank', 'navBank'], ['sessions', 'navSessions'], ['results', 'resetResults'], ['samples', 'resetSamples'], ['requests', 'resetRequests']].map(([k, l]) => `<tr><td>${esc(t(l))}</td><td style="text-align:right"><b>${c[k]}</b></td></tr>`).join('')}</tbody></table>
      <div class="small muted">${esc(t('resetKeep'))}</div>
      <div class="row" style="gap:8px"><input id="rs_in" placeholder="RESET" style="height:38px;border:1px solid var(--line2);border-radius:8px;padding:0 10px;width:160px"><button class="btn danger" id="rs_go" disabled>${esc(t('resetBtn'))}</button></div></div>`;
    $('#rs_in').oninput = () => { $('#rs_go').disabled = $('#rs_in').value.trim() !== 'RESET'; };
    $('#rs_go').onclick = async () => {
      if (!(await confirmBox(t('resetConfirm'), t('resetBtn'), t('cancel'), true))) return;
      $('#rs_go').disabled = true; $('#rs_go').innerHTML = `<span class="spin"></span> ${esc(t('resetRunning'))}`;
      try { await api('ad_resetData', { confirm: 'RESET' }); topicsCache = null; libMeta = null; toast(t('resetDone'), 5000); viewAdmin(); }
      catch (e) { toast(e.message, 8000); $('#rs_go').disabled = false; $('#rs_go').textContent = t('resetBtn'); }
    };
  }

  // ───────── start ─────────
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  const start = () => {
    if (!DB() || DB().error) { authKnown = true; renderLogin(); return; }
    DB().onAuth((u) => {
      authKnown = true; me = null; auth = u ? { email: u.email } : null;
      if (!auth) { renderLogin(); return; }
      boot();
    });
  };
  route();
  if (window.RRQP_DB) start(); else window.addEventListener('rrqp-db-ready', start, { once: true });
})();
