/* RR AI Training Platform V2 — 資料層（直接讀寫 Firestore）
 * 對外提供 window.RRQP_DB = { api(action, payload), signIn(), signOut(), onAuth(cb) }
 * api 的動作名稱沿用 V1（例如 't_topics'、'tw_addTag'），畫面程式不用改。
 * 預覽模式（網址加 ?preview=1）改用記憶體資料，不連 Firebase，方便本機測試畫面。
 */
const CFG = window.RRQP_CONFIG || {};
const PREVIEW = /[?&]preview=1/.test(location.search);
const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';
let GOOGLE_ID_TOKEN = '';      // 這次登入 RRTP 的 Google 憑證（只在記憶體，用來自動登入 RRACT）

// ───────── 儲存層：Firestore 或記憶體，介面相同 ─────────
async function firestoreStore() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js'),
  ]);
  const app = initializeApp(CFG.firebase);
  const auth = A.getAuth(app);
  let db;
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch (_) { db = F.getFirestore(app); }          // 無痕視窗等不支援本機快取時
  const ref = (path) => F.doc(db, path);
  /** Firestore 的 Timestamp 一律轉成毫秒數字，畫面程式不用處理 */
  const norm = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : Array.isArray(v) ? v.map(norm) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, norm(x)])) : v);
  const toOps = (b, ops) => ops.forEach((o) => {
    if (o.op === 'set') b.set(ref(o.path), o.data, o.merge ? { merge: true } : {});
    else if (o.op === 'update') b.update(ref(o.path), o.data);
    else if (o.op === 'del') b.delete(ref(o.path));
  });
  return {
    async get(path) { const s = await F.getDoc(ref(path)); return s.exists() ? norm(s.data()) : null; },
    async list(coll) { const s = await F.getDocs(F.collection(db, coll)); return s.docs.map((d) => Object.assign({ id: d.id }, norm(d.data()))); },
    /** 查詢（例如 assignees array-contains 自己的 Email） */
    async query(coll, field, op, value) { const s = await F.getDocs(F.query(F.collection(db, coll), F.where(field, op, value))); return s.docs.map((d) => Object.assign({ id: d.id }, norm(d.data()))); },
    ts: (ms) => F.Timestamp.fromMillis(Number(ms)),
    serverTime: () => F.serverTimestamp(),
    async set(path, data, merge) { await F.setDoc(ref(path), data, merge ? { merge: true } : {}); },
    async update(path, data) { await F.updateDoc(ref(path), data); },
    async del(path) { await F.deleteDoc(ref(path)); },
    async batch(ops) { for (let i = 0; i < ops.length; i += 450) { const b = F.writeBatch(db); toOps(b, ops.slice(i, i + 450)); await b.commit(); } },
    deleteField: () => F.deleteField(),
    /** 即時監聽：資料有變動就呼叫 cb；回傳取消監聽的函式 */
    watchDoc(path, cb) { return F.onSnapshot(ref(path), (s) => cb(s.exists() ? norm(s.data()) : null), (e) => console.warn('watch', path, e.code)); },
    watchColl(coll, cb) { return F.onSnapshot(F.collection(db, coll), (s) => cb(s.docs.map((d) => Object.assign({ id: d.id }, norm(d.data())))), (e) => console.warn('watch', coll, e.code)); },
    /** 流水號：用交易保證兩位講師同時申請也不會拿到同一個號碼；回傳第一個號碼 */
    async nextIds(kind, count) {
      return F.runTransaction(db, async (tx) => {
        const r = ref('meta/counters'), s = await tx.get(r);
        const cur = s.exists() ? Number(s.data()[kind] || 0) : 0;
        tx.set(r, { [kind]: cur + count }, { merge: true });
        return cur + 1;
      });
    },
    auth: {
      // 2026-12-18：記下 Google 的登入憑證，順便登入 RRACT（長期追蹤的建議立案用；RRACT 要把 RRTP 的用戶端 ID 加進許可清單）
      signIn: async () => { const r = await A.signInWithPopup(auth, new A.GoogleAuthProvider()); try { const cr = A.GoogleAuthProvider.credentialFromResult(r); if (cr && cr.idToken) GOOGLE_ID_TOKEN = cr.idToken; } catch (_) { /* */ } return r; },
      signOut: () => A.signOut(auth),
      onAuth: (cb) => A.onAuthStateChanged(auth, (u) => cb(u ? { email: String(u.email || '').toLowerCase(), name: u.displayName || '' } : null)),
    },
  };
}

function memoryStore() {
  const KEY = 'rrqp2:preview-db';
  let data = {};
  try { data = JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch (_) { /* */ }
  const watchers = new Set();
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(data)); } catch (_) { /* */ } setTimeout(() => watchers.forEach((w) => w()), 0); };
  const DEL = { __del: true };
  const setPath = (obj, dotted, v) => {
    const ks = dotted.split('.'); let o = obj;
    ks.slice(0, -1).forEach((k) => { if (typeof o[k] !== 'object' || o[k] === null) o[k] = {}; o = o[k]; });
    if (v === DEL) delete o[ks.at(-1)]; else o[ks.at(-1)] = v;
  };
  const clone = (o) => (o == null ? null : JSON.parse(JSON.stringify(o)));
  const deep = (a, b) => { Object.entries(b).forEach(([k, v]) => { if (v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) deep(a[k], v); else a[k] = v; }); return a; };
  // 和 Firestore 一樣不收 undefined（本機預覽就能抓到這類錯誤）
  const noUndef = (v, path) => {
    if (v === undefined) throw new Error('Unsupported field value: undefined (found in document ' + path + ')');
    if (Array.isArray(v) && v.some((x) => Array.isArray(x))) throw new Error('Nested arrays are not supported (found in document ' + path + ')');
    if (v && typeof v === 'object' && v !== DEL) Object.values(v).forEach((x) => noUndef(x, path));
  };
  const apply = (o) => {
    if (o.op !== 'del') noUndef(o.data, o.path);
    if (o.op === 'set') data[o.path] = o.merge ? deep(clone(data[o.path] || {}), clone(o.data)) : clone(o.data);
    else if (o.op === 'update') { if (!data[o.path]) throw new Error('No document to update: ' + o.path); Object.entries(o.data).forEach(([k, v]) => setPath(data[o.path], k, v === DEL ? DEL : clone(v))); }
    else if (o.op === 'del') delete data[o.path];
  };
  let user = null; const subs = [];
  // 讀取次數（和 Firestore 一樣算：get 1 次、list 每份文件 1 次、沒有文件也算 1 次），測試看省了多少用
  const reads = { n: 0, by: {} };
  const count = (coll, k) => { reads.n += k; reads.by[coll] = (reads.by[coll] || 0) + k; };
  return {
    reads,
    async get(path) { count(path.replace(/\/[^/]+$/, ''), 1); return clone(data[path] || null); },
    async list(coll) {
      const pre = coll + '/';
      const n = Object.keys(data).filter((p) => p.startsWith(pre) && !p.slice(pre.length).includes('/')).length;
      count(coll, Math.max(1, n));
      return Object.keys(data).filter((p) => p.startsWith(pre) && !p.slice(pre.length).includes('/')).map((p) => Object.assign({ id: p.slice(pre.length) }, clone(data[p])));
    },
    async set(path, d, merge) { apply({ op: 'set', path, data: d, merge }); save(); },
    async update(path, d) { apply({ op: 'update', path, data: d }); save(); },
    async del(path) { apply({ op: 'del', path }); save(); },
    async batch(ops) { ops.forEach(apply); save(); },
    async query(coll, field, op, value) {
      return (await this.list(coll)).filter((d) => (op === 'array-contains' ? (d[field] || []).includes(value) : op === '==' ? d[field] === value : true));
    },
    ts: (ms) => Number(ms),
    serverTime: () => Date.now(),
    deleteField: () => DEL,
    async nextIds(kind, count) { const c = data['meta/counters'] || (data['meta/counters'] = {}); const first = Number(c[kind] || 0) + 1; c[kind] = first + count - 1; save(); return first; },
    auth: {
      signIn: async () => { user = { email: (CFG.OWNER || 'preview@shopee.com').toLowerCase(), name: 'Preview' }; subs.forEach((cb) => cb(user)); },
      signOut: async () => { user = null; subs.forEach((cb) => cb(null)); },
      onAuth: (cb) => { subs.push(cb); cb(user); },
    },
    devPut: (path, d) => { data[path] = clone(d); save(); },
    watchDoc(path, cb) { const w = () => cb(clone(data[path] || null)); watchers.add(w); w(); return () => watchers.delete(w); },
    watchColl(coll, cb) { const pre = coll + '/'; const w = () => cb(Object.keys(data).filter((p) => p.startsWith(pre) && !p.slice(pre.length).includes('/')).map((p) => Object.assign({ id: p.slice(pre.length) }, clone(data[p])))); watchers.add(w); w(); return () => watchers.delete(w); },   // 只在預覽模式：放入測試資料
  };
}

// ───────── 共用 ─────────
const VERSION = 'V2-2026-12-30a';
let S = null, ME = null, currentEmail = null, blockedEmail = null;
const now = () => Date.now();
const fail = (msg) => { throw new Error(msg); };
const slug = (s, max = 30) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max);
const bumpVersion = (v) => { const m = /^v(\d+)$/.exec(String(v || '')); return m ? 'v' + (Number(m[1]) + 1) : 'v2'; };
const friendly = (e) => {
  const code = e && e.code ? String(e.code) : '';
  if (/permission-denied/.test(code)) return '沒有權限執行這個動作 / Permission denied';
  if (/unavailable|network/.test(code)) return '連線不穩定，請稍後再試 / Network unavailable';
  if (/popup-closed|cancelled-popup/.test(code)) return '已取消登入 / Sign-in cancelled';
  if (/popup-blocked/.test(code)) return '瀏覽器擋住了登入視窗，請允許彈出視窗 / Allow pop-ups to sign in';
  if (/admin-restricted-operation/.test(code)) return 'Firebase 目前不允許建立新帳號：請到 Authentication → 設定 → 使用者動作，勾選「啟用建立（註冊）」/ New sign-ups are disabled in Firebase Authentication';
  if (/unauthorized-domain/.test(code)) return '這個網址尚未加入 Firebase 已授權網域 / This domain is not authorized';
  return e && e.message ? e.message : String(e);
};

// ───────── 刪除權限（管理員可在「管理 → 刪除權限」設定哪些身分看得到刪除按鈕；管理員一律可以）─────────
const STUCK_MIN = 15;              // 「處理中」超過幾分鐘可以在網站上按重試
const REQ_DELETABLE = ['queued', 'failed', 'cancelled', 'deleted'];
// case＝DMS 考題（v3cases）：2026-11-23 以前跟著「刪除範例」，所以還沒設定過時沿用 sample 的勾選
// retake＝退回重考（2026-11-26 Chris）：預設只有管理員，避免講師讓特定專員重考
const PERM_KEYS = ['bankQ', 'case', 'draft', 'draftQ', 'session', 'sample', 'request', 'retake'];
const PERM_TW_ONLY = ['case', 'sample', 'request'];    // DMS 考題、範例生成只有 TW 講師能改
const DEFAULT_PERMS = { bankQ: [], case: [], draft: [], draftQ: ['tw', 'bpo'], session: [], sample: [], request: [], retake: [] };
// 頁面權限（2026-12-02 Chris）：SOP 路徑圖的教學場景、SOP 全圖分開設定，加上編輯（講義、教學場景、講義備註）。管理員一律可以
// 身分：tw、bpo、tl、qa、agent（專員＝沒有在使用者名單）；編輯只有 tw、bpo、qa 能勾
const PAGE_KEYS = ['sopTeach', 'sopFull', 'sopEdit'];
const PAGE_ROLES = { sopTeach: ['tw', 'bpo', 'tl', 'qa', 'agent'], sopFull: ['tw', 'bpo', 'tl', 'qa', 'agent'], sopEdit: ['tw', 'bpo', 'qa'] };
const DEFAULT_PAGES = { sopTeach: ['tw', 'bpo', 'tl', 'qa', 'agent'], sopFull: ['tw', 'bpo', 'tl', 'qa'], sopEdit: ['tw', 'bpo'] };
function pagesOf(doc) {
  const d = (doc && doc.pages) || {}, out = {};
  PAGE_KEYS.forEach((k) => { out[k] = Array.isArray(d[k]) ? d[k].filter((r) => PAGE_ROLES[k].includes(r)) : DEFAULT_PAGES[k].slice(); });
  return out;
}
function permsOf(doc) {
  const d = (doc && doc.delete) || {}, out = {};
  PERM_KEYS.forEach((k) => { const v = k === 'case' && !Array.isArray(d.case) ? d.sample : d[k]; out[k] = Array.isArray(v) ? v.filter((r) => r === 'tw' || (r === 'bpo' && !PERM_TW_ONLY.includes(k))) : DEFAULT_PERMS[k].slice(); });
  return out;
}
async function whoAmI() {
  if (ME && ME.email === currentEmail) return ME;
  const email = currentEmail;
  if (!email) fail('Not signed in');
  let role = 'agent', isAdmin = false;
  try { const r = await S.get('roles/' + email); if (r && ['tw', 'bpo', 'admin', 'tl', 'qa', 'bpotag'].includes(r.role)) role = r.role; } catch (_) { /* 專員讀不到別人的，讀自己的沒有時也是 agent */ }
  if (email === String(CFG.OWNER || '').toLowerCase()) role = 'admin';
  // 管理員 = TW 講師的全部權限 + 刪除（題庫題目、草稿、測驗、範例）與管理員名單；畫面上 role 仍是 'tw'
  if (role === 'admin') { isAdmin = true; role = 'tw'; }
  const isTeacher = role === 'tw' || role === 'bpo';
  // 權限設定大家都讀（頁面權限每個身分都要用；規則讓公司帳號只讀得到 settings/permissions）
  let doc = null;
  try { doc = await S.get('settings/permissions'); } catch (_) { /* 用預設 */ }
  const perms = isTeacher ? permsOf(doc) : DEFAULT_PERMS, pages = pagesOf(doc);
  const can = {}; PERM_KEYS.forEach((k) => { can[k] = isAdmin || (isTeacher && perms[k].includes(role)); });
  PAGE_KEYS.forEach((k) => { can[k] = isAdmin || pages[k].includes(role); });
  // TL（2026-11-25）：只能看歷史成績（含作答明細、匯出），不能改任何東西；isReader＝講師或 TL
  const isTL = role === 'tl';
  // QA（2026-12-02）：只能用權限設定勾給它的頁面（目前只有 SOP 路徑圖）
  // BPO 標註（2026-12-22 Chris）：只看得到組別有 BPO、已公布成績的 DMS 考題測驗，只能標缺考原因與錯誤註記；不算講師、也不算 isReader
  ME = { email, role, isAdmin, isTeacher, isTL, isQA: role === 'qa', isTagger: role === 'bpotag', isReader: isTeacher || isTL, can, version: VERSION };
  return ME;
}
async function lessonDoc() { if (!(await S.get('sopLessons/main'))) await S.set('sopLessons/main', { handouts: {}, lessons: {}, updatedAt: now() }); }
const needSop = async () => { const m = await whoAmI(); if (!m.can.sopTeach && !m.can.sopFull) fail('沒有 SOP 路徑圖的權限 / No access to the SOP map'); return m; };
const needSopEdit = async () => { const m = await whoAmI(); if (!m.can.sopEdit) fail('沒有編輯教學場景的權限 / No permission to edit lessons'); return m; };
const needTeacher = async () => { const m = await whoAmI(); if (!m.isTeacher) fail('Teacher access only / 僅限講師'); return m; };
const needTW = async () => { const m = await whoAmI(); if (m.role !== 'tw') fail('TW teacher access only / 僅限 TW 講師'); return m; };
const needRetake = async () => { const m = await whoAmI(); if (!m.can.retake) fail('你沒有退回重考的權限（管理員可在「設定 → 權限設定」開放） / You do not have permission to return attempts'); return m; };
const needReader = async () => { const m = await whoAmI(); if (!m.isReader) fail('Teacher or TL access only / 僅限講師或 TL'); return m; };
const needAdmin = async () => { const m = await whoAmI(); if (!m.isAdmin) fail('只有管理員可以使用 / Admins only'); return m; };
const needDelete = async (k) => { const m = await whoAmI(); if (!m.can[k]) fail('你沒有刪除權限（管理員可在「設定 → 權限設定」設定） / You do not have delete permission'); return m; };

/** 主題用途：sample = 範例出題（AI）、case = DMS 考題；舊資料沒有設定 = 兩種都用 */
const TOPIC_USAGE = ['sample', 'case'];
const topicUsage = (t) => { const u = (Array.isArray(t && t.usage) ? t.usage : []).filter((x) => TOPIC_USAGE.includes(x)); return u.length ? u : TOPIC_USAGE.slice(); };
const cleanUsage = (u) => { const v = TOPIC_USAGE.filter((x) => (u || []).includes(x)); if (!v.length) fail('主題至少要有一種用途 / Choose at least one usage'); return v; };
const topicOut = (t) => ({ topicId: t.id, usage: topicUsage(t), name: t.name || { zh: t.id, en: t.id }, criteriaVersion: t.criteriaVersion || 'v1', active: t.active !== false,
  prompt: t.prompt || null, defaultOptionSet: t.defaultOptionSet || '', group: normGroup(t.group) });

// ───────── DMS 系統規則（與主題無關，所有題目都要遵守） ─────────
const SOLUTIONS = ['Return and Refund', 'Refund Only'];
/** 預設規則：DMS 申退原因與允許的申請方案（2025-Dec）；設定頁儲存後以 settings/dms 為準 */
const DEFAULT_DMS = {
  reasons: [
    { en: 'Parcel not delivered', zh: '包裹未送達／無法取件', solutions: ['Refund Only'], aliases: [] },
    { en: 'Missing part of the order', zh: '商品缺件／賣家通知缺貨', solutions: ['Return and Refund', 'Refund Only'], aliases: [] },
    { en: 'Seller sent wrong item (e.g wrong size, model)', zh: '收到完全不同的商品', solutions: ['Return and Refund'], aliases: [] },
    { en: 'Damaged item', zh: '商品外表瑕疵／毀損', solutions: ['Return and Refund'], aliases: [] },
    { en: 'Product is defective or does not work', zh: '商品功能有問題', solutions: ['Return and Refund'], aliases: [] },
    { en: 'Counterfeit product', zh: '商品有仿品疑慮', solutions: ['Return and Refund'], aliases: [] },
    { en: 'I want to return item in original / sealed condition', zh: '其它(商品須以原包裝退還)', solutions: ['Return and Refund'], aliases: [] },
    { en: 'Product is significantly different from description', zh: '實品與賣場描述／圖片有落差', solutions: ['Return and Refund'], aliases: ['Product does not meet expectations'] },
    { en: 'Empty Parcel', zh: '只收到破壞袋、外箱', solutions: ['Refund Only'], aliases: [] },
  ],
  notes: '',
};
/** 比對用：忽略大小寫與空白（"Damaged Item" = "Damaged item"、"original/ sealed" = "original / sealed"） */
const reasonKey = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');
function findReason(rules, name) {
  const k = reasonKey(name);
  if (!k) return null;
  return ((rules && rules.reasons) || []).find((x) => reasonKey(x.en) === k || (x.aliases || []).some((a) => reasonKey(a) === k)) || null;
}
/** 舊名稱、大小寫不同 → 換成規則表的正式英文名稱 */
function normalizeReason(q, rules) {
  const r = q && q.request; if (!r || Array.isArray(rules)) return q;
  const e = findReason(rules, r.reason);
  if (e && r.reason !== e.en) r.reason = e.en;
  return q;
}
async function loadDms() {
  const d = await S.get('settings/dms').catch(() => null);
  return d && Array.isArray(d.reasons) && d.reasons.length ? { reasons: d.reasons, notes: d.notes || '', updatedAt: d.updatedAt || null, saved: true } : Object.assign({ saved: false }, DEFAULT_DMS);
}
/** 判斷時點：題目內所有時間都不能晚於 cutoff（格式 YYYY-MM-DD HH:mm） */
const TS_RE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/;
function cutoffErrors(q) {
  const c = q && q.cutoff;
  if (c === undefined || c === null || c === '') return [];
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(String(c))) return ['cutoff must be YYYY-MM-DD HH:mm'];
  const out = [];
  const chk = (t, p) => { if (TS_RE.test(String(t || '')) && String(t).slice(0, 16) > c) out.push(p + ' (' + t + ') is after the cutoff ' + c); };
  (q.chat || []).forEach((m, j) => chk(m && m.t, 'chat[' + j + '].t'));
  ['buyer', 'seller'].forEach((s) => ((q.drc || {})[s] || []).forEach((d, j) => chk(d && d.t, 'drc.' + s + '[' + j + '].t')));
  ((q.logistics || {}).events || []).forEach((e, j) => chk(e && e.t, 'logistics.events[' + j + '].t'));
  return out;
}
const tagOut = (t) => ({ tagId: t.id, topicId: t.topicId, name: t.name || { zh: t.id, en: t.id }, desc: t.desc || '', active: t.active !== false });

// ───────── 組別（settings/groups；還沒設定時用預設值） ─────────
const GROUPS_DEFAULT = [{ id: 'c2c', name: 'C2C' }, { id: 'newbie', name: '新人訓練' }, { id: 'mall', name: 'Mall' }, { id: 'cb', name: 'CB' }, { id: 'review', name: 'Review' }];
// ───────── 測驗類別、缺考原因（2026-12-14 Chris，settings/quizCats、settings/absReasons；還沒設定時用預設值，管理員在「管理 → 組別」維護） ─────────
const QUIZ_CATS_DEFAULT = [{ id: 'newbie', name: '新人訓練' }, { id: 'morning', name: '晨練', qs: ['真實退貨原因判斷', '協議判斷'] }, { id: 'monthly', name: '月考' }, { id: 'makeup', name: '補考' }, { id: 'bpo', name: 'BPO 考核' }];
// 缺考原因：quit＝離職（標了會問要不要從常用名單移除）、other＝其他（要填備註）
const ABS_DEFAULT = [{ id: 'leave', name: '請假', en: 'Leave' }, { id: 'off', name: '排休', en: 'Day off' }, { id: 'quit', name: '離職', en: 'Resigned' }, { id: 'other', name: '其他', en: 'Other' }];
// 錯誤主因（2026-12-22 Chris，settings/errReasons）：閱卷時講師註記沒拿滿分的原因；全系統一份，管理員在「管理 → 組別」維護。other＝其他（Remark 必填）
const ERR_DEFAULT = [{ id: 'miss', name: '漏看案件資訊', en: 'Missed case info' }, { id: 'chat', name: '聊聊內容理解錯誤', en: 'Misread the chat' }, { id: 'rule', name: 'SOP 規則不熟', en: 'Unfamiliar with SOP' },
  { id: 'logic', name: '判斷邏輯錯誤', en: 'Wrong judgment' }, { id: 'q', name: '題目理解錯誤', en: 'Misread the question' }, { id: 'care', name: '粗心誤選', en: 'Careless pick' }, { id: 'other', name: '其他', en: 'Other' }];
const LISTS = { quizCats: { path: 'settings/quizCats', def: QUIZ_CATS_DEFAULT, label: '測驗類別' }, absReasons: { path: 'settings/absReasons', def: ABS_DEFAULT, label: '缺考原因' },
  errReasons: { path: 'settings/errReasons', def: ERR_DEFAULT, label: '錯誤主因' } };
// 打亂順序（2026-12-23 Chris）：opt＝選項、case＝案件順序、mod＝同一案件裡的考題順序。
//   只改專員作答時看到的順序（cases.js shuffleCases、optOrder）；作答、足跡、成績一律存原本的編號
const SHUFFLE_DEFAULT = { opt: true, case: true, mod: false };
const shuffleIn = (v) => ({ opt: !!(v && v.opt), case: !!(v && v.case), mod: !!(v && v.mod) });
async function loadList(k) {
  const d = await S.get(LISTS[k].path).catch(() => null);
  // qs：固定題目名稱（2026-12-14c，只有測驗類別用；例如晨練＝Q1 真實退貨原因判斷、Q2 協議判斷）
  // note：測驗類別有沒有開「錯誤註記」（2026-12-22）
  // shuffle：這個類別的考試預設打亂哪些順序（2026-12-23）；沒設定過＝選項、案件順序
  return ((d && d.items) || LISTS[k].def).map((x) => ({ id: x.id, name: x.name, en: x.en || '', active: x.active !== false, qs: Array.isArray(x.qs) ? x.qs : [], note: x.note === true, shuffle: shuffleIn(x.shuffle || SHUFFLE_DEFAULT) }));
}
async function loadGroups() {
  const d = await S.get('settings/groups').catch(() => null);
  return ((d && d.items) || GROUPS_DEFAULT).map((x) => ({ id: x.id, name: x.name, active: x.active !== false }));
}

// ───────── 範例的共用處理 ─────────
const reqOut = (r) => ({ requestId: r.id, requestedBy: r.requestedBy || '', requestedAt: r.requestedAt || null, returnId: r.returnId || '', topicId: r.topicId || 'agreement',
  wantedTags: r.wantedTags || [], note: r.note || '', status: r.status, reason: r.reason || '', sampleId: r.sampleId || '', updatedAt: r.updatedAt || null,
  cutoffAt: r.cutoffAt || null, noCutoff: !!r.noCutoff });
/** 主題必須存在且啟用中（建立草稿、申請範例時檢查） */
async function activeTopic(topicId) {
  if (!topicId) fail('請選擇主題 / Choose a topic');
  const t = await S.get('topics/' + topicId);
  if (!t) fail('找不到主題 / Topic not found');
  if (t.active === false) fail('這個主題已停用 / This topic is inactive');
  if (!topicUsage(t).includes('sample')) fail('這個主題只用在 DMS 考題，不能用來出範例或題庫 / This topic is for DMS questions only');
  return t;
}
const indexRow = (x, req) => ({ topicId: x.topicId, tags: x.tags || [], pointZh: x.pointZh || '', answer: x.answer || '', changeHint: x.changeHint || '', status: x.status,
  source: x.source || '', requestId: x.requestId || '', requestedBy: (req && req.requestedBy) || '', wantedTags: (req && req.wantedTags) || [], approvedBy: x.approvedBy || '', updatedAt: x.updatedAt || null,
  ...gapOf(x), gapState: x.gapState || '', enPending: (x.enPending || []).length,
  locks: lockCount(x.question), translateWanted: !!x.translateWanted, fromSample: x.fromSample || '',
  importNotes: x.status === 'pending' ? (x.importNotes || []).filter((n) => n.level !== 'warn').length : 0 });
/** 判斷標準缺口：講師修正後 AI 分析的結果（criteriaGap）優先於匯入時的回報（suggest.criteriaGap） */
function gapOf(x) {
  const g = (x.criteriaGap && x.criteriaGap.kind !== 'ai_misread' && x.criteriaGap.situation) ? x.criteriaGap : (x.suggest && x.suggest.criteriaGap) || null;
  return { gap: (g && g.situation) || '', gapSuggestion: String((g && g.suggestion) || '').slice(0, 500) };
}
async function sampleFull(id) {
  const x = await S.get('samples/' + id) || fail('找不到範例 / Sample not found: ' + id);
  const req = x.requestId ? await S.get('sampleRequests/' + x.requestId).catch(() => null) : null;
  return Object.assign({ sampleId: id, tags: [], changeHint: '', reviewNote: '', suggest: null, criteriaGap: null }, x, { _m: metaOut(x) }, {
    wantedTags: (req && req.wantedTags) || [], requestedBy: (req && req.requestedBy) || x.createdBy || '', note: (req && req.note) || x.note || '',
    returnId: (req && req.returnId) || '', cutoffAt: (req && req.cutoffAt) || null, noCutoff: !!(req && req.noCutoff) });
}
/** 範例與範例索引在同一批寫入 */
async function saveSample(id, cur, patch) {
  const next = Object.assign({}, cur, patch);
  const req = next.requestId ? await S.get('sampleRequests/' + next.requestId).catch(() => null) : null;
  await S.batch([{ op: 'update', path: 'samples/' + id, data: patch }, { op: 'set', path: 'meta/sampleIndex', merge: true, data: { items: { [id]: indexRow(next, req) } } }]);
}

// ───────── 題目格式檢查與外洩掃描（與排程、舊版平台相同規則） ─────────
function leakScan(obj, returnId) {
  const text = JSON.stringify(obj), hits = [];
  if (returnId && text.includes(String(returnId))) hits.push('原始 Return ID');
  [[/\b\d{6}[A-Z0-9]{6,10}\b/, '疑似訂單編號'], [/\b(TW|SPX|TWS|NP|BL)[A-Z0-9]?\d{8,}\b/i, '疑似物流追蹤號碼'], [/\b09\d{2}[-\s]?\d{3}[-\s]?\d{3}\b/, '疑似手機號碼'],
    [/[\w.+-]+@[\w-]+\.[\w.-]+/, '疑似 Email'], [/https?:\/\/[^\s"]+/, '網址'], [/\b\d{14,}\b/, '疑似長數字編號']].forEach(([re, n]) => { if (re.test(text)) hits.push(n); });
  return hits;
}
// ───────── 題組（G 題）：一題多個小題，全對得滿分，否則每對一小題得 滿分 ÷（2 × 小題數） ─────────
const NA_OPT = { id: 'na', text: { zh: '不適用', en: 'Not applicable' } };
/** 主題的題組範本 → 標準格式：小題 s1、s2…，選項 a、b、c…，有「不適用」時最後加 na（匯入的 JSON 與已存檔的格式都接受） */
function normGroup(g) {
  if (!Array.isArray(g) || !g.length) return null;
  return g.map((x, i) => {
    const src = (x && x.options) || [];
    const opts = src.filter((o) => o && o.id !== 'na').map((o, k) => ({ id: String.fromCharCode(97 + k), text: { zh: String((o.text && o.text.zh) || '').trim(), en: String((o.text && o.text.en) || '').trim() } }));
    if ((x && x.na) || src.some((o) => o && o.id === 'na')) opts.push({ id: NA_OPT.id, text: Object.assign({}, NA_OPT.text) });
    return { id: String((x && x.id) || ('s' + (i + 1))).trim(), text: { zh: String((x && x.text && x.text.zh) || '').trim(), en: String((x && x.text && x.text.en) || '').trim() }, options: opts };
  });
}
/** 範本格式錯誤時丟出說明（匯入主題時用） */
function groupErrors(g) {
  const errs = [], ids = new Set();
  if (!g) return errs;
  if (g.length < 2 || g.length > 10) errs.push('題組需要 2–10 個小題 / A group needs 2–10 sub-questions');
  g.forEach((x, i) => {
    const p = '小題 ' + (i + 1) + ' / sub-question ' + (i + 1);
    if (!/^[a-z0-9_-]{1,10}$/i.test(x.id) || x.id === 'na') errs.push(p + '：代碼只能用英數字 / id must be alphanumeric');
    if (ids.has(x.id)) errs.push(p + '：代碼重複 / duplicated id ' + x.id); ids.add(x.id);
    if (!x.text.zh || !x.text.en) errs.push(p + '：問句需要中英文 / text needs zh and en');
    const real = x.options.filter((o) => o.id !== 'na');
    if (real.length < 2 || real.length > 10) errs.push(p + '：需要 2–10 個選項（不含不適用） / 2–10 options');
    if (real.some((o) => !o.text.zh || !o.text.en)) errs.push(p + '：選項需要中英文 / options need zh and en');
  });
  return errs;
}
const optText = (sub, id) => { const o = ((sub && sub.options) || []).find((x) => x.id === id); return o ? o.text : null; };
/** 題組計分：subs = 專員的作答 {s1: 'a', ...}；max = 本題配分 */
function groupScore(q, subs, max) {
  const g = q.group || [], key = q.subAnswers || {}, n = g.length;
  const ok = g.filter((x) => subs && subs[x.id] && subs[x.id] === key[x.id]).length;
  return { ok, n, score: !n ? 0 : ok === n ? max : r2((ok * max) / (2 * n)) };
}
/** 題目的正解文字：A / B = 選項文字；G = 各小題答案以「／」串起來 */
function answerTextOf(q) {
  if (!q) return null;
  if (q.type === 'G') {
    const parts = (q.group || []).map((x) => optText(x, (q.subAnswers || {})[x.id]) || { zh: '?', en: '?' });
    return parts.length ? { zh: parts.map((x) => x.zh).join('／'), en: parts.map((x) => x.en).join(' / ') } : null;
  }
  const o = (q.options || []).find((x) => x && x.id === q.answer);
  return o ? o.text : null;
}

/** 講師待填的項目（正解、判斷重點）：範例匯入後還沒填是正常的，儲存時允許，核准時才要求（V2.3） */
const KEY_TODO_RE = /^(subAnswers\.\S+ must be one of|answer must be one of|point(\.zh|\.en)? (empty|must be))/;
function splitKeyTodo(errors) {
  const todo = (errors || []).filter((e) => KEY_TODO_RE.test(e));
  return { errors: (errors || []).filter((e) => !KEY_TODO_RE.test(e)), todo };
}

/** 貼圖：只存貼圖包代碼，網址由網站組出來（公開 CDN，不帶簽章）；與 rrqp_samples.py STICKER_*_RE 相同 */
const isSticker = (m) => !!m && /^[A-Za-z0-9_-]{1,60}$/.test(String(m.pack || '')) && /^[A-Za-z0-9_-]{1,20}$/.test(String(m.sid || '')) && ['png', 'gif', 'webp'].includes(m.fmt || 'png');
const stickerUrl = (m) => (isSticker(m) ? `https://deo.shopeemobile.com/shopee/shopee-sticker-live-tw/packs/${m.pack}/${m.sid}@1x.${m.fmt || 'png'}` : '');

function checkQuestion(q, reasons, opt = {}) {
  const errs = [], warn = [];
  const need = (c, m) => { if (!c) errs.push(m); };
  const bi = (v, p) => {
    if (!v || typeof v !== 'object') { errs.push(p + ' must be {zh, en}'); return; }
    if (!String(v.zh || '').trim()) errs.push(p + '.zh empty');
    if (opt.allowEmptyEn) return;                   // 講師編輯：英文可以留白，存檔後標成「待翻譯」
    if (!String(v.en || '').trim()) errs.push(p + '.en empty');
    if (/[㐀-鿿]/.test(String(v.en || ''))) warn.push(p + '.en contains Chinese');
  };
  // 照片／影片／貼圖描述：可留白（畫面顯示「尚未描述」）；有中文才檢查英文（與 rrqp_samples.py opt_desc 相同）
  const optDesc = (v, p) => { if (v === undefined || v === null) return; if (typeof v !== 'object') { errs.push(p + ' must be {zh, en}'); return; } if (String(v.zh || '').trim()) bi(v, p); };
  if (!q || typeof q !== 'object') return { errors: ['not an object'], warnings: [] };
  need(['A', 'B', 'C', 'G'].includes(q.type), 'type must be A / B / C / G');
  bi(q.prompt, 'prompt');
  ['buyer', 'seller'].forEach((s) => need(q[s] && q[s].id && q[s].username, s + '.id / ' + s + '.username missing'));
  need(Array.isArray(q.chat), 'chat must be an array (can be empty when the buyer and seller never chatted)');
  (q.chat || []).forEach((m, j) => {
    const p = 'chat[' + j + ']';
    if (!m) { errs.push(p + ' missing'); return; }
    need(m.t, p + '.t missing'); need(m.from === 'buyer' || m.from === 'seller', p + '.from must be buyer / seller');
    if (m.type === 'text') bi(m.text, p + '.text');
    else if (m.type === 'sticker') {
      if (m.pack !== undefined) need(isSticker(m), p + '.sticker pack / sid / fmt invalid');
      else need(m.sticker === 'ok' || m.sticker === 'thanks', p + '.sticker must be ok / thanks (or pack + sid)');
      optDesc(m.desc, p + '.desc');
    }
    else if (m.type === 'media') { need(m.kind === 'image' || m.kind === 'video', p + '.kind must be image / video'); optDesc(m.desc, p + '.desc'); }
    else if (m.type === 'card') need(m.kind === 'card' || m.kind === 'other', p + '.kind must be card / other');
    else errs.push(p + '.type must be text / sticker / media / card');
  });
  const drc = q.drc || {};
  need(Array.isArray(drc.buyer) && Array.isArray(drc.seller), 'drc.buyer / drc.seller must be arrays');
  ['buyer', 'seller'].forEach((side) => (drc[side] || []).forEach((d, j) => {
    const p = 'drc.' + side + '[' + j + ']';
    if (d && d.type === 'offer') need(d.solution && typeof d.amount === 'number', p + ' offer needs solution + numeric amount');
    else if (d && d.type === 'text') { bi(d.text, p + '.text'); need(d.by === undefined || d.by === 'shopee', p + '.by must be shopee when set'); }
    else errs.push(p + '.type must be offer / text');
  }));
  const r = q.request || {};
  need(r.solution === 'Refund Only' || r.solution === 'Return and Refund', 'request.solution must be Refund Only / Return and Refund');
  need(typeof r.amount === 'number', 'request.amount must be a number');
  need(r.media === undefined || Array.isArray(r.media), 'request.media must be an array');
  (Array.isArray(r.media) ? r.media : []).forEach((x, j) => { need(x && (x.kind === 'image' || x.kind === 'video'), 'request.media[' + j + '].kind must be image / video'); if (x) optDesc(x.desc, 'request.media[' + j + '].desc'); });
  const key = (it) => String((it && it.name && it.name.zh) || '') + '|' + String((it && it.variation && it.variation.zh) || '');
  const oi = q.order && q.order.items, ri = r.items;
  need(Array.isArray(oi) && oi.length, 'order.items must be a non-empty array');
  need(Array.isArray(ri) && ri.length, 'request.items must be a non-empty array');
  [['order.items', oi], ['request.items', ri]].forEach(([path, arr]) => (arr || []).forEach((it, j) => {
    const p = path + '[' + j + ']';
    if (!it || typeof it !== 'object') { errs.push(p + ' must be an object'); return; }
    bi(it.name, p + '.name'); if (it.variation !== undefined) bi(it.variation, p + '.variation');
    need(Number.isInteger(it.qty) && it.qty > 0, p + '.qty must be a positive integer');
    need(typeof it.price === 'number' && it.price >= 0, p + '.price must be a number >= 0');
    if (it.price === 0) warn.push(p + '.price is 0 (free gift?)');
  }));
  if (Array.isArray(oi) && Array.isArray(ri)) {
    const ordered = {}; oi.forEach((it) => { if (it) ordered[key(it)] = it; });
    let sum = 0;
    ri.forEach((it, j) => {
      if (!it) return;
      const o = ordered[key(it)];
      if (!o) { errs.push('request.items[' + j + '] (' + key(it) + ') is not in order.items'); return; }
      if (it.qty > o.qty) errs.push('request.items[' + j + '].qty ' + it.qty + ' exceeds ordered qty ' + o.qty);
      if (it.price !== o.price) errs.push('request.items[' + j + '].price must equal the order price ' + o.price);
      sum += (Number(it.qty) || 0) * (Number(it.price) || 0);
    });
    const ded = r.deduction !== undefined ? Number(r.deduction) : 0;
    if (!(ded >= 0) || (ded >= sum && sum > 0)) errs.push('request.deduction must be >= 0 and less than the items subtotal');
    if (typeof r.amount === 'number' && Math.round((sum - ded) * 100) !== Math.round(r.amount * 100)) errs.push('request.amount ' + r.amount + ' must equal the sum of request.items price x qty (' + sum + ')' + (ded ? ' minus deduction ' + ded : ''));
  }
  const pay = q.payment; if (!pay) errs.push('payment missing'); else { bi(pay.method, 'payment.method'); bi(pay.status, 'payment.status'); }
  const lg = q.logistics;
  if (!lg) errs.push('logistics missing');
  else { bi(lg.carrier, 'logistics.carrier'); need(Array.isArray(lg.events) && lg.events.length, 'logistics.events must be a non-empty array'); (lg.events || []).forEach((e, j) => { need(e && e.t, 'logistics.events[' + j + '].t missing'); if (e) bi(e.status, 'logistics.events[' + j + '].status'); }); }
  if (Array.isArray(reasons)) { if (reasons.length && !reasons.includes(r.reason)) errs.push('request.reason "' + r.reason + '" is not in the allowed list'); }
  else if (reasons && reasons.reasons) {
    const e = findReason(reasons, r.reason);
    if (!e) errs.push('request.reason "' + r.reason + '" is not a DMS return reason (use one of: ' + reasons.reasons.map((x) => x.en).join(' | ') + ')');
    else if (SOLUTIONS.includes(r.solution) && !(e.solutions || []).includes(r.solution)) errs.push('DMS rule: reason "' + e.en + '" only allows ' + (e.solutions || []).join(' / ') + ' as the request solution, but request.solution is "' + r.solution + '"');
  }
  cutoffErrors(q).forEach((x) => errs.push(x));
  // 買家沒寫備註時可以是空的（{zh:'', en:''}）
  if (!r.remark || typeof r.remark !== 'object') errs.push('request.remark must be {zh, en} (both can be empty when the buyer wrote no remark)');
  else if (String(r.remark.zh || '').trim()) bi(r.remark, 'request.remark');
  // 買家 DRC 第一筆 = 申請時的 System Info（DMS 把同一份申請內容顯示在 DRC 與退貨退款申請兩處）
  // DRC 提案只有買家第一筆（申請的 System Info）；賣家 DRC 與買家之後的訊息都是文字
  (drc.seller || []).forEach((d, j) => { if (d && d.type === 'offer') errs.push('drc.seller[' + j + '] must be text (the seller DRC has no offers)'); });
  (drc.buyer || []).forEach((d, j) => { if (j > 0 && d && d.type === 'offer') errs.push('drc.buyer[' + j + '] must be text (only the first buyer entry is the request offer)'); });
  const fo = (drc.buyer || [])[0];
  if (!fo || fo.type !== 'offer') errs.push('drc.buyer[0] must be the request offer (System Info, same solution and amount as request)');
  else if (fo.solution !== r.solution || fo.amount !== r.amount) errs.push('drc.buyer first offer (' + fo.solution + ' $' + fo.amount + ') must equal request (' + r.solution + ' $' + r.amount + ')');
  if (q.type === 'A' || q.type === 'B') {
    const opts = Array.isArray(q.options) ? q.options : [];
    need(opts.length >= 2 && opts.length <= 10, 'options must have 2–10 items');
    opts.forEach((o, j) => { need(o && o.id, 'options[' + j + '].id missing'); if (o) bi(o.text, 'options[' + j + '].text'); });
    need(opts.some((o) => o && o.id === q.answer), 'answer must be one of the option ids');
  }
  if (q.type === 'B' || q.type === 'C') { bi(q.modelAnswer, 'modelAnswer'); bi(q.rubric, 'rubric'); }
  if (q.type === 'G') {
    const g = Array.isArray(q.group) ? q.group : [], sa = q.subAnswers && typeof q.subAnswers === 'object' ? q.subAnswers : {}, ids = new Set();
    need(g.length >= 2 && g.length <= 10, 'group must have 2–10 sub-questions');
    g.forEach((x, j) => {
      const p = 'group[' + j + ']';
      if (!x || !x.id) { errs.push(p + '.id missing'); return; }
      if (ids.has(x.id)) errs.push(p + '.id duplicated: ' + x.id); ids.add(x.id);
      bi(x.text, p + '.text');
      const opts = Array.isArray(x.options) ? x.options : [];
      need(opts.length >= 2 && opts.length <= 9, p + '.options must have 2–9 items');
      opts.forEach((o, k) => { need(o && o.id, p + '.options[' + k + '].id missing'); if (o) bi(o.text, p + '.options[' + k + '].text'); });
      need(opts.some((o) => o && o.id === sa[x.id]), 'subAnswers.' + x.id + ' must be one of ' + opts.map((o) => o && o.id).join(' / '));
    });
    Object.keys(sa).forEach((k) => { if (!ids.has(k)) errs.push('subAnswers.' + k + ' is not a sub-question id'); });
  }
  bi(q.explanation, 'explanation'); bi(q.point, 'point');
  return { errors: errs, warnings: warn };
}

// ───────── 英文同步：逐欄位比對講師改了哪裡 ─────────
const CJK = /[㐀-鿿]/;
/** 題目中所有 {zh, en} 欄位 → { 'chat.3.text': {zh, en}, ... } */
function biLeaves(o, pre = '', out = {}) {
  if (Array.isArray(o)) o.forEach((x, i) => biLeaves(x, pre + i + '.', out));
  else if (o && typeof o === 'object') {
    const ks = Object.keys(o);
    if (ks.length && ks.every((k) => k === 'zh' || k === 'en') && ks.includes('zh')) out[pre.slice(0, -1)] = { zh: String(o.zh || ''), en: String(o.en || '') };
    else ks.forEach((k) => biLeaves(o[k], pre + k + '.', out));
  }
  return out;
}
/**
 * 存檔時決定哪些欄位的英文要重新翻譯：
 *   只改中文 → 待翻譯；英文有改（講師自己同步）或兩邊都改 → 不翻；英文空白或還是中文 → 待翻譯；
 *   沒改 → 維持原狀態；訊息上下移動時用「中文＋英文」對回原欄位，沿用原本的狀態。
 */
function enPendingAfter(oldQ, newQ, prev) {
  const o = biLeaves(oldQ || {}), n = biLeaves(newQ || {}), was = new Set(prev || []), out = [];
  const byPair = {}; Object.entries(o).forEach(([p, v]) => { byPair[v.zh + '\u0000' + v.en] = p; });
  Object.entries(n).forEach(([p, v]) => {
    if (!v.zh.trim()) return;
    if (!v.en.trim() || CJK.test(v.en)) { out.push(p); return; }
    const ol = o[p];
    if (ol && ol.zh === v.zh && ol.en === v.en) { if (was.has(p)) out.push(p); return; }
    const moved = byPair[v.zh + '\u0000' + v.en];
    if (moved !== undefined) { if (was.has(moved)) out.push(p); return; }
    if (ol && ol.en === v.en && ol.zh !== v.zh) out.push(p);
  });
  return out;
}
const sameQ = (a, b) => JSON.stringify(a || {}) === JSON.stringify(b || {});
/** 題目以外的處理狀態（英文待翻譯、修訂號、AI 審查）放在 _m，存檔時移除 */
const metaOut = (x) => ({ enPending: x.enPending || [], translateWanted: !!x.translateWanted, translateNote: x.translateNote || '', seedId: x.seedId || '', seedLocks: x.seedLocks || [], seedFacts: x.seedFacts || [], seedRefs: x.seedRefs || [], rev: x.rev || 0, review: x.review || null, reviewWanted: !!x.reviewWanted, blind: x.blind || null,
  criteriaGap: x.criteriaGap || null, gapState: x.gapState || '', aiKey: x.aiKey === undefined ? null : x.aiKey });
/** 正解的字串形式（與 rrqp2_tool.py key_str 相同）：A / B = 選項 id；G = s1=a,s2=na,… */
const keyStr = (q) => (q && q.type === 'G' ? (q.group || []).map((x) => x.id + '=' + ((q.subAnswers || {})[x.id] || '')).join(',') : String((q && q.answer) || ''));

// ───────── 鎖定區域（V2.3）：AI 出變化題時不能改的地方，講師在範例頁點鎖頭設定 ─────────
// 鎖定標記存在題目裡、跟著該筆資料移動（上下移動訊息不會錯位）：陣列元素用 lock，付款用 payment.lock，物流商用 logistics.carrierLock，申退備註用 request.remarkLock
// 申請的方案、金額、原因、折抵與 DRC 提案一律不能改，不需要鎖。與 rrqp2_tool.py lock_units 相同。
function lockUnits(q) {
  const out = [], x = q || {};
  const arr = (a, pre) => (a || []).forEach((it, i) => { if (it && typeof it === 'object') out.push({ key: pre + '.' + i, obj: it, flag: 'lock' }); });
  arr((x.order || {}).items, 'order.items');
  if (x.payment && typeof x.payment === 'object') out.push({ key: 'payment', obj: x.payment, flag: 'lock' });
  if (x.logistics && typeof x.logistics === 'object') { out.push({ key: 'logistics.carrier', obj: x.logistics, flag: 'carrierLock' }); arr(x.logistics.events, 'logistics.events'); }
  arr(x.chat, 'chat');
  ['buyer', 'seller'].forEach((sd) => ((x.drc || {})[sd] || []).forEach((d, i) => { if (d && typeof d === 'object' && d.type !== 'offer') out.push({ key: 'drc.' + sd + '.' + i, obj: d, flag: 'lock' }); }));
  if (x.request && typeof x.request === 'object') { out.push({ key: 'request.remark', obj: x.request, flag: 'remarkLock' }); arr(x.request.items, 'request.items'); arr(x.request.media, 'request.media'); }
  return out;
}
const lockOf = (q, key) => lockUnits(q).find((u) => u.key === key);
const isLocked = (q, key) => { const u = lockOf(q, key); return !!(u && u.obj[u.flag]); };
function setLock(q, key, on) { const u = lockOf(q, key); if (!u) return false; if (on) u.obj[u.flag] = true; else delete u.obj[u.flag]; return true; }
const lockCount = (q) => lockUnits(q).filter((u) => u.obj[u.flag]).length;
/** 移除所有鎖定標記（題庫題目、試卷不帶鎖定標記，避免專員從資料看出重點） */
function stripLocks(q) { const c = JSON.parse(JSON.stringify(q || {})); lockUnits(c).forEach((u) => { delete u.obj[u.flag]; }); return c; }
const blindStr = (q, bl) => (q && q.type === 'G' ? (q.group || []).map((x) => x.id + '=' + (((bl || {}).subAnswers || {})[x.id] || '')).join(',') : String((bl && bl.answer) || ''));
/**
 * 草稿題目要不要分析判斷標準缺口（與 rrqp2_tool.py draft_gap 相同）；回傳 basis 字串，不需要時回傳 ''
 *   trainer_changed：講師改了 Agent 出題時的正解；blind_kept：盲答和正解不同，講師確認後維持原本的正解（已校對）
 */
function draftGapBasis(q, m, reviewed) {
  if (!q || !['A', 'B', 'G'].includes(q.type) || !m) return '';
  const key = keyStr(q), bl = m.blind || {}, bnow = bl.rev === m.rev && bl.match === false;
  const why = m.aiKey !== null && m.aiKey !== undefined && m.aiKey !== key ? 'trainer_changed' : bnow && reviewed ? 'blind_kept' : '';
  if (!why) return '';
  const basis = why + '|' + key + '|' + (bnow ? blindStr(q, bl) : '');
  return m.criteriaGap && m.criteriaGap.basis === basis ? '' : basis;
}
const STRIP = ['id', 'qid', 'seq', 'points', 'reviewed', 'criteriaVersion', 'warnings', 'bankedAs', '_m'];

/** 題目的判斷重點（中文）與正解（選項中文文字） */
function judgementOf(q) {
  const a = answerTextOf(q);
  return { pointZh: String((q && q.point && q.point.zh) || '').slice(0, 200), answer: a ? String(a.zh || '') : '' };
}

// ───────── 草稿與題庫的共用處理 ─────────
/** 送翻譯的目標文件（草稿題目或題庫題目）與待辦編號 */
function translateTarget(b) {
  const qid = String(b.qid || '').trim();
  if (b.kind === 'bank') { const id = qid.toUpperCase(); if (!/^[A-Z0-9_-]{1,40}$/.test(id)) fail('題目編號不正確 / Bad id'); return { path: 'bank/' + id, key: 'bank_' + id, label: id }; }
  if (b.kind === 'draft') {
    const d = String(b.draftId || '').trim();
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(d) || !/^[A-Za-z0-9_-]{1,60}$/.test(qid)) fail('題目編號不正確 / Bad id');
    return { path: 'drafts/' + d + '/questions/' + qid, key: 'draft_' + d + '_' + qid, label: qid };
  }
  return fail('kind must be bank / draft');
}
const draftOut = (d) => ({ draftId: d.id, name: d.name, topicId: d.topicId, tags: d.tags || [], seeds: d.seeds || [], target: d.target || 0, mix: d.mix || {}, imported: d.imported || 0,
  reviewed: d.reviewed || 0, status: d.status, createdBy: d.createdBy || '', updatedAt: d.updatedAt ? new Date(d.updatedAt).toISOString() : null, version: d.updatedAt || 0 });
const questionOut = (q) => Object.assign({}, q.question || {}, { id: q.id, reviewed: !!q.reviewed, criteriaVersion: q.criteriaVersion || '', warnings: q.warnings || [], _m: metaOut(q) });
const bankIndexRow = (x) => {
  const j = x.question || {};
  return { topicId: x.topicId, type: x.type, tags: x.tags || [], pointZh: x.pointZh || '', point: j.point || null, prompt: j.prompt || null, answer: answerTextOf(j),
    criteriaVersion: x.criteriaVersion || '', status: x.status, version: x.version || 1, sourceDraft: x.sourceDraft || '', sourceQid: x.sourceQid || '', seedId: x.seedId || '', updatedAt: x.updatedAt || null,
    used: x.used || 0, rateSum: x.rateSum || 0, rateN: x.rateN || 0, enPending: (x.enPending || []).length, translateWanted: !!x.translateWanted };
};
/** 草稿題目 → 題庫編號（從題庫索引查，不用讀整個題庫） */
async function bankedBySource() {
  const idx = (await S.get('meta/bankIndex')) || {}; const m = {};
  Object.entries(idx.items || {}).forEach(([qid, r]) => { if (r.sourceQid) m[r.sourceQid] = qid; });
  return m;
}
/** 重新計算已校對題數；可發佈的草稿被修改後退回待校對 */
async function touchDraft(draftId, d) {
  const qs = await S.list('drafts/' + draftId + '/questions');
  const patch = { reviewed: qs.filter((q) => q.reviewed).length, updatedAt: now() };
  if (d.status === 'ready' && patch.reviewed < qs.length) patch.status = 'draft';
  await S.update('drafts/' + draftId, patch);
  return draftOut(Object.assign({ id: draftId }, d, patch));
}

// ───────── 動作 ─────────
const ACTIONS = {
  me: async () => whoAmI(),

  /** 主題、標籤（啟用 / 停用）、選項範本：各頁共用 */
  t_topics: async () => {
    await needTeacher();
    const [topics, tags, sets, dms, groups] = await Promise.all([S.list('topics'), S.list('tags'), S.list('optionSets'), loadDms(), loadGroups()]);
    return {
      groups,
      topics: topics.map(topicOut).sort((a, b) => (b.active - a.active) || a.topicId.localeCompare(b.topicId)),
      dms,
      tags: tags.filter((t) => t.active !== false).map(tagOut),
      inactiveTags: tags.filter((t) => t.active === false).map(tagOut),
      optionSets: sets.map((o) => ({ setId: o.id, name: o.name, options: o.options || [] })),
    };
  },

  tw_addTag: async (b) => {
    const m = await needTW();
    const topic = await S.get('topics/' + (b.topicId || 'agreement'));
    if (!topic) fail('找不到主題 / Topic not found');
    const zh = String(b.nameZh || '').trim().slice(0, 20), en = String(b.nameEn || '').trim().slice(0, 40);
    if (!zh || !en) fail('請填寫中文與英文名稱 / Both names are required');
    const all = await S.list('tags');
    if (all.some((t) => t.topicId === b.topicId && String(t.name?.zh || '').trim() === zh)) fail('這個主題已有同名標籤 / A tag with this name already exists: ' + zh);
    const base = slug(en) || 'tag';
    let tagId = base, n = 2;
    while (all.some((t) => t.id === tagId)) tagId = base + '-' + (n++);
    await S.set('tags/' + tagId, { topicId: b.topicId, name: { zh, en }, desc: String(b.descZh || '').trim().slice(0, 200), active: true, updatedAt: now(), updatedBy: m.email });
    return { tag: { tagId, topicId: b.topicId, name: { zh, en } } };
  },

  tw_updateTag: async (b) => {
    const m = await needTW();
    const r = await S.get('tags/' + b.tagId);
    if (!r) fail('找不到標籤 / Tag not found: ' + b.tagId);
    const patch = { updatedAt: now(), updatedBy: m.email };
    if (b.nameZh !== undefined || b.nameEn !== undefined) {
      const zh = String(b.nameZh ?? r.name.zh).trim().slice(0, 20), en = String(b.nameEn ?? r.name.en).trim().slice(0, 40);
      if (!zh || !en) fail('請填寫中文與英文名稱 / Both names are required');
      const all = await S.list('tags');
      if (all.some((t) => t.id !== b.tagId && t.topicId === r.topicId && String(t.name?.zh || '').trim() === zh)) fail('這個主題已有同名標籤 / A tag with this name already exists: ' + zh);
      patch.name = { zh, en };
    }
    if (b.descZh !== undefined) patch.desc = String(b.descZh || '').trim().slice(0, 200);
    if (b.active !== undefined) patch.active = !!b.active;
    await S.update('tags/' + b.tagId, patch);
    return { tag: { tagId: b.tagId, topicId: r.topicId, name: patch.name || r.name, active: b.active !== undefined ? !!b.active : r.active !== false } };
  },

  // ─── 題庫生成（草稿） ───
  t_createDraft: async (b) => {
    const m = await needTeacher();
    const name = String(b.name || '').trim();
    if (!name) fail('草稿名稱必填 / Draft name is required');
    const topicId = String(b.topicId || '');
    const tp = await activeTopic(topicId);
    const target = Number(b.target);
    if (!(target >= 1 && target <= 50)) fail('題數需介於 1–50 / Target must be 1–50');
    const mx = b.mix || {};
    let mix;
    if (normGroup(tp && tp.group)) mix = { G: target };               // 題組主題：一律出 G 題
    else if (Array.isArray(b.seeds) && b.seeds.length) mix = {};       // 選範例出題：題型跟著範例（下面計算）
    else {
      if (Number(mx.G)) fail('這個主題沒有題組範本，不能出 G 題 / This topic has no question group');
      mix = { A: Number(mx.A) || 0, B: Number(mx.B) || 0, C: Number(mx.C) || 0 };
      if (mix.A + mix.B + mix.C === 0) mix.B = target;
      if (mix.A + mix.B + mix.C !== target) fail('題型數量加總需等於題數 / Type mix must add up to target');
    }
    const tags = (b.tags || []).map(String);
    const known = new Set((await S.list('tags')).filter((t) => t.topicId === topicId).map((t) => t.id));
    const unknown = tags.filter((t) => !known.has(t));
    if (unknown.length) fail('未知的標籤 / Unknown tags: ' + unknown.join(', '));
    // V2.3 選範例出題：每個範例出幾題；範例要已核准、同主題、標好鎖定區域
    let seeds = null;
    if (Array.isArray(b.seeds) && b.seeds.length) {
      if (m.role !== 'tw') fail('只有 TW 講師可以選範例出題 / TW teachers only');
      seeds = b.seeds.map((x) => ({ sampleId: String(x.sampleId || ''), count: Number(x.count) }));
      if (new Set(seeds.map((x) => x.sampleId)).size !== seeds.length) fail('範例重複 / Duplicate sample');
      const docs = await Promise.all(seeds.map((x) => S.get('samples/' + x.sampleId)));
      mix = { A: 0, B: 0, C: 0, G: 0 };
      seeds.forEach((x, i) => {
        const sd = docs[i];
        if (!(x.count >= 1 && x.count <= 20)) fail(x.sampleId + '：每個範例 1–20 題 / 1–20 per sample');
        if (!sd) fail('找不到範例 / Sample not found: ' + x.sampleId);
        if (sd.status !== 'active') fail(x.sampleId + ' 尚未核准 / not approved');
        if (sd.topicId !== topicId) fail(x.sampleId + ' 不是這個主題的範例 / different topic');
        if (!lockCount(sd.question)) fail(x.sampleId + ' 還沒標鎖定區域，請先到範例頁鎖定判斷依據 / no locked areas');
        const ty = (sd.question || {}).type || 'B'; mix[ty] = (mix[ty] || 0) + x.count;
      });
      Object.keys(mix).forEach((k) => { if (!mix[k]) delete mix[k]; });
      if (seeds.reduce((a, x) => a + x.count, 0) !== target) fail('各範例題數加總需等於題數 / Counts must add up to target');
    }
    const n = await S.nextIds('D', 1);
    const draftId = 'D' + String(n).padStart(3, '0'), t = now();
    await S.set('drafts/' + draftId, { name, topicId, tags: seeds ? [] : tags, ...(seeds ? { seeds } : {}), target, mix, imported: 0, reviewed: 0, status: 'generating', createdBy: m.email, createdAt: t, updatedAt: t });
    return { draftId, command: '生成考題 ' + draftId };
  },

  t_listDrafts: async () => {
    await needTeacher();
    const rows = await S.list('drafts');
    return { drafts: rows.filter((d) => d.status !== 'deleted').map(draftOut).sort((a, b) => b.draftId.localeCompare(a.draftId)) };
  },

  t_deleteDraft: async (b) => {
    const m = await needDelete('draft');
    const d = await S.get('drafts/' + b.draftId) || fail('找不到草稿 / Draft not found');
    const [qs, banked] = await Promise.all([S.list('drafts/' + b.draftId + '/questions'), bankedBySource()]);
    await S.update('drafts/' + b.draftId, { status: 'deleted', prevStatus: d.status, updatedAt: now(), updatedBy: m.email });
    return { deleted: b.draftId, unbanked: qs.filter((q) => !banked[q.id]).length };
  },

  t_getDraft: async (b) => {
    await needTeacher();
    const d = await S.get('drafts/' + b.draftId) || fail('找不到草稿 / Draft not found: ' + b.draftId);
    const [qs, banked] = await Promise.all([S.list('drafts/' + b.draftId + '/questions'), bankedBySource()]);
    return { draft: draftOut(Object.assign({ id: b.draftId }, d)), questions: qs.sort((x, y) => (x.seq || 0) - (y.seq || 0)).map((q) => Object.assign(questionOut(q), { bankedAs: banked[q.id] || null })) };
  },

  /** 修改一題（整題）；重新檢查格式，有錯誤就不寫入。可同時設定 reviewed */
  t_updateQuestion: async (b) => {
    const m = await needTeacher();
    const d = await S.get('drafts/' + b.draftId) || fail('找不到草稿 / Draft not found');
    if (d.status === 'generating') fail('草稿生成中，請等生成完成再修改 / Draft is still generating');
    const path = 'drafts/' + b.draftId + '/questions/' + b.qid;
    const row = await S.get(path) || fail('找不到題目 / Question not found: ' + b.qid);
    if (row.translateWanted) fail('英文翻譯中，翻譯完成（或取消送翻譯）後才能修改 / Waiting for translation');
    const q = Object.assign({}, b.question || {}); STRIP.forEach((k) => delete q[k]);
    const dms = await loadDms();
    normalizeReason(q, dms);
    const chk = checkQuestion(q, dms, { allowEmptyEn: true });
    if (chk.errors.length) fail('格式錯誤，未儲存 / Not saved: ' + chk.errors.slice(0, 6).join('; '));
    if (q.type !== row.type) fail('不能變更題型 / Question type cannot be changed');
    const changed = !sameQ(row.question, q);
    const patch = { question: q, answer: q.answer || '', pointZh: (q.point && q.point.zh) || '', warnings: chk.warnings, updatedAt: now(), updatedBy: m.email };
    if (changed) Object.assign(patch, { enPending: enPendingAfter(row.question, q, row.enPending), rev: (row.rev || 0) + 1 });
    if (b.reviewed !== undefined) patch.reviewed = !!b.reviewed;
    await S.update(path, patch);
    const nd = await touchDraft(b.draftId, d);
    return { question: questionOut(Object.assign({ id: b.qid }, row, patch)), draft: nd };
  },

  t_setReviewed: async (b) => {
    await needTeacher();
    const d = await S.get('drafts/' + b.draftId) || fail('找不到草稿 / Draft not found');
    if (d.status === 'generating') fail('草稿生成中 / Draft is still generating');
    if (b.reviewed) {
      const row = await S.get('drafts/' + b.draftId + '/questions/' + b.qid) || fail('找不到題目 / Question not found');
      const chk = checkQuestion(normalizeReason(Object.assign({}, row.question), await loadDms()), await loadDms(), { allowEmptyEn: true });
      if (chk.errors.length) fail('不符合目前的規則，請先修正 / Fix first: ' + chk.errors.slice(0, 4).join('; '));
    }
    await S.update('drafts/' + b.draftId + '/questions/' + b.qid, { reviewed: !!b.reviewed });
    return { qid: b.qid, reviewed: !!b.reviewed, draft: await touchDraft(b.draftId, d) };
  },

  /** 刪除一題；refill=true 時草稿回到生成中，再傳一次指令讓 Agent 補題；否則題數減 1 */
  t_deleteQuestion: async (b) => {
    await needDelete('draftQ');
    const d = await S.get('drafts/' + b.draftId) || fail('找不到草稿 / Draft not found');
    if (d.status === 'generating') fail('草稿生成中 / Draft is still generating');
    const path = 'drafts/' + b.draftId + '/questions/' + b.qid;
    const row = await S.get(path) || fail('找不到題目 / Question not found: ' + b.qid);
    const patch = { imported: Math.max(0, (d.imported || 0) - 1), updatedAt: now() };
    if (b.refill) patch.status = 'generating';
    else {
      const mix = Object.assign({ A: 0, B: 0, C: 0 }, d.mix);
      if (mix[row.type] > 0) mix[row.type]--;
      Object.assign(patch, { mix, target: Math.max(0, (d.target || 0) - 1), status: 'draft' });
    }
    await S.batch([{ op: 'del', path }, { op: 'update', path: 'drafts/' + b.draftId, data: patch }]);
    const nd = await touchDraft(b.draftId, Object.assign({}, d, patch));
    return { deleted: b.qid, draft: nd, command: b.refill ? '生成考題 ' + b.draftId : '' };
  },

  /** 要求 AI 檢查（下次「處理」指令時會審查這題）；草稿題目或範例 */
  t_requestReview: async (b) => {
    const m = await needTeacher();
    const path = b.sampleId ? 'samples/' + b.sampleId : 'drafts/' + b.draftId + '/questions/' + b.qid;
    if (b.sampleId && m.role !== 'tw') fail('TW teacher access only / 僅限 TW 講師');
    if (!(await S.get(path))) fail('找不到題目 / Not found');
    await S.update(path, { reviewWanted: b.wanted !== false });
    if (!b.sampleId) await S.update('drafts/' + b.draftId, { updatedAt: now() });
    return { reviewWanted: b.wanted !== false };
  },

  t_markReady: async (b) => {
    await needTeacher();
    const d = await S.get('drafts/' + b.draftId) || fail('找不到草稿 / Draft not found');
    if (b.ready === false) { await S.update('drafts/' + b.draftId, { status: 'draft', updatedAt: now() }); return { draft: draftOut(Object.assign({ id: b.draftId }, d, { status: 'draft' })) }; }
    if (d.status !== 'draft') fail('只有「待校對」的草稿可以標記為可發佈 / Only drafts under review can be marked ready');
    const qs = await S.list('drafts/' + b.draftId + '/questions');
    if (!qs.length) fail('草稿沒有題目 / Draft has no questions');
    const left = qs.filter((q) => !q.reviewed).length;
    if (left) fail('還有 ' + left + ' 題未校對 / ' + left + ' question(s) not reviewed');
    await S.update('drafts/' + b.draftId, { status: 'ready', updatedAt: now() });
    return { draft: draftOut(Object.assign({ id: b.draftId }, d, { status: 'ready' })) };
  },

  /** 把草稿中已校對的題目加入題庫；題目、題庫索引、草稿狀態在同一批寫入 */
  t_bankAdd: async (b) => {
    const m = await needTeacher();
    const d = await S.get('drafts/' + b.draftId) || fail('找不到草稿 / Draft not found');
    if (d.status === 'generating') fail('草稿生成中 / Draft is still generating');
    const [all, banked] = await Promise.all([S.list('drafts/' + b.draftId + '/questions'), bankedBySource()]);
    all.sort((x, y) => (x.seq || 0) - (y.seq || 0));
    const want = Array.isArray(b.qids) && b.qids.length ? b.qids.map(String) : null;
    const pick = all.filter((q) => (!want || want.includes(q.id)) && !banked[q.id]);
    const notRev = pick.filter((q) => !q.reviewed);
    if (want && notRev.length) fail('只有已校對的題目可以入庫 / Only reviewed questions can be added: ' + notRev.map((q) => q.id).join(', '));
    const rows = pick.filter((q) => q.reviewed);
    if (!rows.length) fail('沒有可入庫的題目（需已校對且尚未入庫） / Nothing to add');
    const dms = await loadDms();
    const enQ = rows.filter((q) => (q.enPending || []).length);
    if (enQ.length) fail('以下題目還有英文待翻譯，請先按「送翻譯」（或在 SeaTalk 傳「處理 ' + b.draftId + '」）/ English pending: ' + enQ.map((q) => q.id).join(', '));
    const badQ = rows.filter((q) => checkQuestion(normalizeReason(JSON.parse(JSON.stringify(q.question || {})), dms), dms).errors.length);
    if (badQ.length) fail('以下題目不符合目前的規則，請先修正 / Fix first: ' + badQ.map((q) => q.id).join(', '));
    const first = await S.nextIds('Q', rows.length), t = now(), ops = [], idx = {};
    const out = rows.map((q, i) => {
      const qid = 'Q' + String(first + i).padStart(4, '0'), j = q.question || {};
      const doc = { topicId: d.topicId, type: q.type, tags: j.tags || [], answer: j.answer || '', pointZh: (j.point && j.point.zh) || '', criteriaVersion: q.criteriaVersion || '',
        status: 'active', sourceDraft: b.draftId, sourceQid: q.id, seedId: q.seedId || '', addedBy: m.email, addedAt: t, updatedAt: t, version: 1, question: j };
      ops.push({ op: 'set', path: 'bank/' + qid, data: doc });
      idx[qid] = bankIndexRow(doc);
      return { qid, sourceQid: q.id };
    });
    ops.push({ op: 'set', path: 'meta/bankIndex', merge: true, data: { items: idx } });
    const allBanked = all.every((q) => banked[q.id] || rows.some((r) => r.id === q.id));
    if (allBanked) ops.push({ op: 'update', path: 'drafts/' + b.draftId, data: { status: 'banked', updatedAt: t } });
    await S.batch(ops);
    return { added: out, draft: draftOut(Object.assign({ id: b.draftId }, d, allBanked ? { status: 'banked' } : {})) };
  },

  // ─── 範例生成（TW 講師） ───
  tw_requestSamples: async (b) => {
    const m = await needTW();
    const topicId = String(b.topicId || '');
    await activeTopic(topicId);
    // items：[{returnId, cutoffAt}]；cutoffAt 是毫秒（判斷時點），沒有時必須勾選 noCutoff（使用完整資料）
    const raw = Array.isArray(b.items) ? b.items : String(Array.isArray(b.returnIds) ? b.returnIds.join('\n') : b.returnIds || '').split(/[\s,;]+/).map((x) => ({ returnId: x }));
    const seen = new Set(), items = [];
    raw.forEach((x) => { const id = String((x && x.returnId) || '').trim(); if (id && !seen.has(id)) { seen.add(id); items.push({ returnId: id, cutoffAt: x.cutoffAt ? Number(x.cutoffAt) : null }); } });
    const ids = items.map((x) => x.returnId);
    if (!ids.length) fail('請輸入 Return ID / Enter at least one Return ID');
    const bad = ids.filter((x) => !/^\d{6,20}$/.test(x));
    if (bad.length) fail('Return ID 格式錯誤（只能是數字） / Invalid Return ID: ' + bad.join(', '));
    if (ids.length > 30) fail('一次最多 30 筆 / At most 30 per request');
    const badT = items.filter((x) => x.cutoffAt !== null && !(x.cutoffAt > 1.5e12 && x.cutoffAt < now() + 864e5));
    if (badT.length) fail('判斷時點不正確（不能是未來時間） / Invalid cutoff: ' + badT.map((x) => x.returnId).join(', '));
    const noTime = items.filter((x) => x.cutoffAt === null);
    if (noTime.length && !b.noCutoff) fail('以下 Return ID 沒有填判斷時點；若確定使用完整資料，請勾選「不截斷」 / Missing cutoff: ' + noTime.map((x) => x.returnId).join(', '));
    // 等待中、處理中、已完成的 Return ID 不重複申請（取消或失敗的可以再申請）
    const open = new Set((await S.list('sampleRequests')).filter((r) => ['queued', 'processing', 'done'].includes(r.status)).map((r) => String(r.returnId)));
    const dup = ids.filter((x) => open.has(x)), add = items.filter((x) => !open.has(x.returnId));
    if (!add.length) return { added: 0, duplicates: dup };
    const first = await S.nextIds('R', add.length);
    const t = now(), tags = (b.wantedTags || []).map(String), note = String(b.note || '').slice(0, 500);
    await S.batch(add.map((x, i) => ({ op: 'set', path: 'sampleRequests/R' + String(first + i).padStart(4, '0'),
      data: { requestedBy: m.email, requestedAt: t, returnId: x.returnId, topicId, wantedTags: tags, note, status: 'queued', reason: '', sampleId: '', updatedAt: t,
        cutoffAt: x.cutoffAt, noCutoff: x.cutoffAt === null } })));
    return { added: add.length, duplicates: dup };
  },

  tw_listRequests: async () => {
    await needTW();
    const rows = await S.list('sampleRequests');
    return { requests: rows.map(reqOut).sort((a, b) => b.requestId.localeCompare(a.requestId)) };
  },

  tw_cancelRequest: async (b) => {
    await needTW();
    const r = await S.get('sampleRequests/' + b.requestId) || fail('找不到申請 / Request not found');
    if (!['queued', 'failed'].includes(r.status)) fail('只能取消「等待中」或「失敗」的申請 / Only queued or failed requests can be cancelled');
    await S.update('sampleRequests/' + b.requestId, { status: 'cancelled', updatedAt: now() });
    return { requestId: b.requestId };
  },

  /** 刪除申請紀錄（管理員）：只能刪「等待中、失敗、已取消」的；已完成的申請連著範例，請刪除範例 */
  tw_deleteRequests: async (b) => {
    // REQ_DELETABLE：等待中、失敗、已取消、範例已刪除
    await needDelete('request');
    const ids = [...new Set((b.requestIds || []).map(String).filter(Boolean))];
    if (!ids.length) fail('請選擇申請 / Select requests');
    const rows = await Promise.all(ids.map((id) => S.get('sampleRequests/' + id)));
    // 已完成但範例已經不在（舊版刪除範例留下的「範例已刪除」紀錄）也可以刪
    const gone = await Promise.all(rows.map((r) => (r && r.sampleId && !['queued', 'failed', 'cancelled'].includes(r.status) ? S.get('samples/' + r.sampleId).then((x) => !x).catch(() => false) : false)));
    const bad = ids.filter((id, i) => !rows[i] || !(REQ_DELETABLE.includes(rows[i].status) || gone[i]));
    if (bad.length) fail('只能刪除等待中、失敗、已取消，或範例已刪除的申請；已完成的請刪除範例 / Only queued, failed, cancelled or orphaned requests: ' + bad.join(', '));
    await S.batch(ids.map((id) => ({ op: 'del', path: 'sampleRequests/' + id })));
    return { deleted: ids };
  },

  tw_retryRequest: async (b) => {
    await needTW();
    const r = await S.get('sampleRequests/' + b.requestId) || fail('找不到申請 / Request not found');
    const stuck = r.status === 'processing' && now() - (r.updatedAt || 0) > STUCK_MIN * 60000;
    if (r.status !== 'failed' && !stuck) fail('只能重試失敗、或處理中超過 ' + STUCK_MIN + ' 分鐘的申請 / Only failed or stuck requests can be retried');
    await S.update('sampleRequests/' + b.requestId, { status: 'queued', reason: '', updatedAt: now() });
    return { requestId: b.requestId };
  },

  /** 範例列表只讀「範例索引」一份文件 */
  /** 建草稿時可選的範例（V2.3）：已核准、該主題；附鎖定數、題庫中已有幾題來自它 */
  tw_seedOptions: async (b) => {
    await needTW();
    const [si, bi] = await Promise.all([S.get('meta/sampleIndex'), S.get('meta/bankIndex')]);
    const used = {};
    Object.values((bi && bi.items) || {}).forEach((r) => { if (r.seedId && r.status === 'active') used[r.seedId] = (used[r.seedId] || 0) + 1; });
    const items = (si && si.items) || {};
    return { samples: Object.keys(items).sort().filter((id) => items[id].status === 'active' && (!b.topicId || items[id].topicId === b.topicId))
      .map((id) => ({ sampleId: id, pointZh: items[id].pointZh || '', answer: items[id].answer || '', locks: items[id].locks || 0, fromSample: items[id].fromSample || '', banked: used[id] || 0 })) };
  },

  tw_listSamples: async () => {
    await needTW();
    const idx = (await S.get('meta/sampleIndex')) || {};
    const items = idx.items || {};
    return { samples: Object.keys(items).sort().reverse().map((id) => Object.assign({ sampleId: id, tags: [], wantedTags: [] }, items[id])) };
  },

  tw_getSample: async (b) => {
    await needTW();
    return { sample: await sampleFull(b.sampleId) };
  },

  /** 審核時調整：題目內容、標籤、判斷重點、正解、變化提示 */
  tw_updateSample: async (b) => {
    const m = await needTW();
    const cur = await S.get('samples/' + b.sampleId) || fail('找不到範例 / Sample not found: ' + b.sampleId);
    if (cur.translateWanted) fail('這個範例正在等排程翻譯英文，翻譯完成（或取消送翻譯）後才能修改 / Waiting for translation');
    const patch = { updatedAt: now(), updatedBy: m.email };
    if (b.question) {
      const q = Object.assign({}, b.question); STRIP.forEach((k) => delete q[k]);
      const dms = await loadDms();
      normalizeReason(q, dms);
      const chk = splitKeyTodo(checkQuestion(q, dms, { allowEmptyEn: true }).errors);   // 正解／判斷重點未填可以先存，核准時再檢查
      if (chk.errors.length) fail('格式錯誤，未儲存 / Not saved: ' + chk.errors.slice(0, 6).join('; '));
      const leak = leakScan(q, '');
      if (leak.length) fail('內容疑似含有真實資料，未儲存 / Possible real data: ' + leak.join('、'));
      patch.question = q;
      if (!sameQ(cur.question, q)) Object.assign(patch, { enPending: enPendingAfter(cur.question, q, cur.enPending), rev: (cur.rev || 0) + 1 });
    }
    if (b.tags !== undefined) {
      const known = new Set((await S.list('tags')).filter((t) => t.topicId === cur.topicId).map((t) => t.id));
      const tags = (b.tags || []).map(String), unknown = tags.filter((t) => !known.has(t));
      if (unknown.length) fail('未知的標籤 / Unknown tags: ' + unknown.join(', '));
      patch.tags = tags;
    }
    // 判斷重點與正解只存在題目內；範例的 pointZh / answer 由題目推出（列表與「講師改了 AI 的判斷」用）
    if (patch.question) Object.assign(patch, judgementOf(patch.question));
    if ((patch.answer !== undefined && patch.answer !== (cur.answer || '')) || (patch.pointZh !== undefined && patch.pointZh !== (cur.pointZh || ''))) patch.judgedBy = m.email;
    if (b.changeHint !== undefined) patch.changeHint = String(b.changeHint || '').slice(0, 1000);
    await saveSample(b.sampleId, cur, patch);
    return { sample: await sampleFull(b.sampleId) };
  },

  /** 核准：進入範例庫，AI 出題時會使用；也可用來重新啟用停用的範例 */
  tw_approveSample: async (b) => {
    const m = await needTW();
    const cur = await S.get('samples/' + b.sampleId) || fail('找不到範例 / Sample not found');
    if (cur.translateWanted) fail('英文翻譯中，請等排程翻譯完成 / Waiting for translation');
    const jd = judgementOf(cur.question || {});
    if (!jd.pointZh.trim() || ((cur.question || {}).type !== 'C' && !jd.answer)) fail('請填寫判斷重點與正解 / Key point and answer are required');
    // 匯入時不因格式問題拒收，核准前一定要符合目前的規則
    { const e = checkQuestion(normalizeReason(JSON.parse(JSON.stringify(cur.question || {})), await loadDms()), await loadDms(), { allowEmptyEn: true }).errors;
      if (e.length) fail('範例還有格式問題，請用「編輯題目內容」修正後再核准 / Fix the format first: ' + e.slice(0, 4).join('; ')); }
    if ((cur.enPending || []).length) fail('還有 ' + cur.enPending.length + ' 個英文欄位待翻譯，請先在 SeaTalk 傳「處理 ' + b.sampleId + '」/ English pending');
    await saveSample(b.sampleId, cur, { status: 'active', approvedBy: m.email, updatedAt: now(), reviewNote: String(b.note || '').slice(0, 500) });
    return { sampleId: b.sampleId, status: 'active' };
  },

  /**
   * 複製範例（V2.3 步驟 B）：講師複製一個範例，自己改出變化版（例如有協議／沒協議），再鎖定。
   * 新範例待審、帶鎖定標記、情境備註寫「複製自 Sxxx」；英文待翻譯欄位沿用（改過的欄位存檔時會再列入）。
   */
  tw_copySample: async (b) => {
    const m = await needTW();
    const cur = await sampleFull(b.sampleId);
    const sid = 'S' + String(await S.nextIds('S', 1)).padStart(3, '0'), t = now();
    const doc = { topicId: cur.topicId, tags: (cur.tags || []).slice(), pointZh: cur.pointZh || '', answer: cur.answer || '', changeHint: '',
      status: 'pending', source: 'copy', fromSample: b.sampleId, approvedBy: '', question: JSON.parse(JSON.stringify(cur.question || {})),
      requestId: '', reviewNote: '', note: ('複製自 ' + b.sampleId + (cur.note ? '\n' + cur.note : '')).slice(0, 1000),
      createdAt: t, updatedAt: t, createdBy: m.email, enPending: (cur.enPending || []).slice(), importNotes: [], suggest: null, translateWanted: false };
    await S.batch([{ op: 'set', path: 'samples/' + sid, data: doc }, { op: 'set', path: 'meta/sampleIndex', merge: true, data: { items: { [sid]: indexRow(doc, null) } } }]);
    return { sampleId: sid };
  },

  /** 送翻譯：講師確認內容（正解、判斷重點）後，由排程翻譯待翻譯的英文欄位（聊聊／DRC／備註用 DMS 翻譯，其他用 LLM） */
  tw_requestTranslate: async (b) => {
    const m = await needTW();
    const cur = await S.get('samples/' + b.sampleId) || fail('找不到範例 / Sample not found');
    if (!(cur.enPending || []).length) fail('沒有待翻譯的欄位 / Nothing to translate');
    const q = cur.question || {}, jd = judgementOf(q);
    const noKey = q.type === 'G' ? (q.group || []).some((x) => !(q.subAnswers || {})[x.id]) : (q.type !== 'C' && !jd.answer);
    if (!jd.pointZh.trim() || noKey) fail('請先點選正解並填寫判斷重點，確認內容沒問題後再送翻譯 / Set the answer and key point first');
    await saveSample(b.sampleId, cur, { translateWanted: true, translateAskedAt: now(), translateAskedBy: m.email, translateNote: '', updatedAt: now() });
    return { sampleId: b.sampleId, translateWanted: true };
  },
  tw_cancelTranslate: async (b) => {
    await needTW();
    const cur = await S.get('samples/' + b.sampleId) || fail('找不到範例 / Sample not found');
    await saveSample(b.sampleId, cur, { translateWanted: false, updatedAt: now() });
    return { sampleId: b.sampleId, translateWanted: false };
  },

  /** 退回（待審）或停用（已核准） */
  tw_rejectSample: async (b) => {
    const m = await needTW();
    const cur = await S.get('samples/' + b.sampleId) || fail('找不到範例 / Sample not found');
    const st = cur.status === 'active' ? 'inactive' : 'rejected';
    await saveSample(b.sampleId, cur, { status: st, approvedBy: m.email, updatedAt: now(), reviewNote: String(b.reason || '').slice(0, 500) });
    return { sampleId: b.sampleId, status: st };
  },

  /** 刪除範例（同一個 Return ID 之後可以重新申請）；requeue 時直接用新的判斷時點重新申請 */
  tw_deleteSample: async (b) => {
    const m = await needDelete('sample');
    const id = String(b.sampleId || '');
    const cur = await S.get('samples/' + id) || fail('找不到範例 / Sample not found: ' + id);
    const req = cur.requestId ? await S.get('sampleRequests/' + cur.requestId).catch(() => null) : null;
    const t = now();
    const ops = [{ op: 'del', path: 'samples/' + id }, { op: 'update', path: 'meta/sampleIndex', data: { ['items.' + id]: S.deleteField() } }];
    if (req) ops.push({ op: 'del', path: 'sampleRequests/' + cur.requestId });     // 申請紀錄一併刪除；Return ID ↔ 範例的對照仍保留在排程機的 map.csv
    let newReq = '';
    if (b.requeue) {
      if (!req || !req.returnId) fail('找不到原本的 Return ID，無法重新申請 / Original Return ID not found');
      const rq = b.requeue, at = rq.cutoffAt ? Number(rq.cutoffAt) : null;
      if (at !== null && !(at > 1.5e12 && at < t + 864e5)) fail('判斷時點不正確 / Invalid cutoff');
      if (at === null && !rq.noCutoff) fail('請填判斷時點，或勾選「不截斷」 / Enter a cutoff or choose no cutoff');
      newReq = 'R' + String(await S.nextIds('R', 1)).padStart(4, '0');
      ops.push({ op: 'set', path: 'sampleRequests/' + newReq, data: { requestedBy: m.email, requestedAt: t, returnId: req.returnId, topicId: req.topicId || cur.topicId,
        wantedTags: req.wantedTags || [], note: req.note || '', status: 'queued', reason: '', sampleId: '', updatedAt: t, cutoffAt: at, noCutoff: at === null, replaces: id } });
    }
    await S.batch(ops);
    return { deleted: id, requestId: newReq };
  },

  /** 判斷標準建議（範例匯入時 AI 回報的缺口）：added = 已加入判斷標準、dismissed = 忽略、'' = 待處理 */
  /**
   * 主題的判斷標準建議（範例匯入、講師改判斷、草稿校對）：同一件事（sameAs）合併成一筆並計次
   * 回傳 [{ref, source, kind, situation, suggestion, count, refs}]，只列還沒處理的
   */
  tw_gaps: async (b) => {
    await needTW();
    const [idx, gidx] = await Promise.all([S.get('meta/sampleIndex'), S.get('meta/gapIndex')]);
    const all = {};
    Object.entries((idx && idx.items) || {}).forEach(([id, r]) => { if (r.topicId === b.topicId && r.gap && r.status !== 'rejected') all[id] = { ref: id, source: 'sample', situation: r.gap, suggestion: r.gapSuggestion || '', state: r.gapState || '', sameAs: r.gapSameAs || '' }; });
    Object.entries((gidx && gidx.items) || {}).forEach(([id, r]) => { if (r.topicId === b.topicId && r.kind !== 'ai_misread') all[id] = { ref: id, source: 'draft', draftId: r.draftId, kind: r.kind, why: r.why || '', situation: r.situation, suggestion: r.suggestion || '', state: r.state || '', sameAs: r.sameAs || '' }; });
    const root = (id, n = 0) => { const x = all[id]; return x && x.sameAs && all[x.sameAs] && n < 10 ? root(x.sameAs, n + 1) : id; };
    const groups = {};
    Object.keys(all).sort().forEach((id) => { const r = root(id); (groups[r] = groups[r] || []).push(id); });
    const gaps = Object.entries(groups).map(([r, ids]) => Object.assign({}, all[r], { count: ids.length, refs: ids, open: ids.filter((i) => !all[i].state) }))
      .filter((g) => !g.state && g.open.length);
    return { gaps };
  },

  tw_setGap: async (b) => {
    const m = await needTW();
    const state = ['added', 'dismissed', ''].includes(b.state) ? b.state : fail('state must be added / dismissed / empty');
    // refs：範例 S001 或草稿題目 D001-03（判斷標準建議來自兩種地方）
    const ids = (Array.isArray(b.refs) ? b.refs : Array.isArray(b.sampleIds) ? b.sampleIds : [b.ref || b.sampleId]).map(String).filter(Boolean);
    if (!ids.length) return { updated: 0 };
    const [idx, gidx] = await Promise.all([S.get('meta/sampleIndex'), S.get('meta/gapIndex')]);
    const ops = [];
    ids.forEach((id) => {
      const d = /^(D\d+)-\d+$/.exec(id);
      if (d) {
        ops.push({ op: 'update', path: 'drafts/' + d[1] + '/questions/' + id, data: { gapState: state, gapBy: m.email, gapAt: now() } });
        if (((gidx || {}).items || {})[id]) ops.push({ op: 'update', path: 'meta/gapIndex', data: { ['items.' + id + '.state']: state } });
        return;
      }
      ops.push({ op: 'update', path: 'samples/' + id, data: { gapState: state, gapBy: m.email, gapAt: now() } });
      if (((idx || {}).items || {})[id]) ops.push({ op: 'update', path: 'meta/sampleIndex', data: { ['items.' + id + '.gapState']: state } });
    });
    await S.batch(ops);
    return { updated: ids.length, state };
  },

  /** 重建範例索引：讀一次所有範例重新產生（意外時的保險） */
  tw_rebuildSampleIndex: async () => {
    await needTW();
    const [samples, reqs] = await Promise.all([S.list('samples'), S.list('sampleRequests')]);
    const rq = {}; reqs.forEach((r) => { rq[r.id] = r; });
    const items = {}; samples.forEach((x) => { items[x.id] = indexRow(x, rq[x.requestId]); });
    await S.set('meta/sampleIndex', { items, rebuiltAt: now() });
    return { count: samples.length };
  },

  // ─── 主題設定 ───
  /** 系統狀態：是否已建立初始資料 */
  tw_status: async () => {
    await needTW();
    const topics = await S.list('topics');
    return { seeded: topics.length > 0, topics: topics.length, version: VERSION };
  },

  /** 建立初始資料：主題、標籤、選項範本、系統設定（只在還沒有主題時執行） */
  tw_seed: async (b) => {
    const m = await needTW();
    const seed = b.seed || fail('沒有初始資料 / Missing seed data');
    if (!Array.isArray(seed.topics) || !seed.topics.length) fail('初始資料格式不正確 / Invalid seed file');
    if ((await S.list('topics')).length && !b.force) fail('已經有主題資料，不能重複建立 / Already initialized');
    const t = now(), ops = [];
    seed.topics.forEach((x) => { const { topicId, ...rest } = x; ops.push({ op: 'set', path: 'topics/' + topicId, data: Object.assign(rest, { updatedAt: t, updatedBy: m.email, history: [] }) }); });
    (seed.tags || []).forEach((x) => { const { tagId, ...rest } = x; ops.push({ op: 'set', path: 'tags/' + tagId, data: Object.assign(rest, { updatedAt: t, updatedBy: m.email }) }); });
    (seed.optionSets || []).forEach((x) => { const { setId, ...rest } = x; ops.push({ op: 'set', path: 'optionSets/' + setId, data: Object.assign(rest, { updatedAt: t, updatedBy: m.email }) }); });
    ops.push({ op: 'set', path: 'settings/app', data: { values: seed.settings || {}, updatedAt: t, updatedBy: m.email } });
    ops.push({ op: 'set', path: 'roles/' + m.email, data: { role: 'tw', addedBy: m.email, addedAt: t } });
    await S.batch(ops);
    return { topics: seed.topics.length, tags: (seed.tags || []).length, optionSets: (seed.optionSets || []).length };
  },

  /** 主題的完整內容（判斷標準、關鍵因素、出題規則、退貨原因…） */
  tw_getTopic: async (b) => {
    await needTeacher();
    const t = await S.get('topics/' + b.topicId);
    if (!t) fail('找不到主題 / Topic not found');
    return { topic: Object.assign({ topicId: b.topicId }, t) };
  },

  /** 儲存主題；判斷標準有改動時版本號自動 +1，並保留上一版 */
  tw_saveTopic: async (b) => {
    const m = await needTW();
    const t = await S.get('topics/' + b.topicId);
    if (!t) fail('找不到主題 / Topic not found');
    if (b.baseUpdatedAt && t.updatedAt && b.baseUpdatedAt !== t.updatedAt) fail('這個主題剛被其他人修改，請重新整理後再編輯 / Someone else just changed this topic. Reload and try again.');
    const p = b.patch || {};
    const patch = { updatedAt: now(), updatedBy: m.email };
    if (p.name) { if (!p.name.zh || !p.name.en) fail('主題名稱需要中英文 / Topic name needs both languages'); patch.name = p.name; }
    if (p.prompt) patch.prompt = p.prompt;
    if (p.defaultOptionSet !== undefined) patch.defaultOptionSet = p.defaultOptionSet;
    if (Array.isArray(p.keyFactors)) patch.keyFactors = p.keyFactors.map((x) => String(x).trim()).filter(Boolean);
    if (p.active !== undefined) {
      if (!p.active && t.active !== false && (await S.list('topics')).filter((x) => x.active !== false).length <= 1) fail('至少要保留一個啟用中的主題 / Keep at least one active topic');
      patch.active = !!p.active;
    }
    if (p.usage !== undefined) patch.usage = cleanUsage(p.usage);
    if (typeof p.rules === 'string') patch.rules = p.rules;
    if (typeof p.gradingGuide === 'string') patch.gradingGuide = p.gradingGuide.trim().slice(0, 3000);
    // 題組範本（2026-11-24 可在主題設定直接改選項）：已出好的題目各自保留一份，不受影響
    if (p.group !== undefined) {
      const g = normGroup(p.group), errs = groupErrors(g);
      if (!g) fail('題組範本不能是空的 / Group template cannot be empty');
      if (errs.length) fail('題組範本有誤 / Invalid group: ' + errs.join('; '));
      patch.group = g;
    }
    let bumped = null;
    if (typeof p.criteria === 'string' && p.criteria.trim() !== String(t.criteria || '').trim()) {
      if (!p.criteria.trim()) fail('判斷標準不能是空的 / Criteria cannot be empty');
      bumped = bumpVersion(t.criteriaVersion);
      patch.criteria = p.criteria;
      patch.criteriaVersion = bumped;
      patch.history = (t.history || []).concat([{ version: t.criteriaVersion, criteria: t.criteria, until: patch.updatedAt, by: m.email }]).slice(-10);
    }
    await S.update('topics/' + b.topicId, patch);
    return { topic: Object.assign({ topicId: b.topicId }, t, patch), bumped };
  },

  /** 新增主題；可從現有主題複製出題規則、判斷關鍵、預設選項（判斷標準需另外填寫） */
  tw_addTopic: async (b) => {
    const m = await needTW();
    const name = b.name || {}, zh = String(name.zh || '').trim(), en = String(name.en || '').trim();
    if (!zh || !en) fail('主題名稱需要中英文 / Topic name needs both languages');
    const all = await S.list('topics');
    if (all.some((x) => String(x.name?.zh || '').trim() === zh)) fail('已有同名主題 / A topic with this name already exists: ' + zh);
    const base = slug(en, 24) || 'topic'; let topicId = base, n = 2;
    while (all.some((x) => x.id === topicId)) topicId = base + '-' + (n++);
    const src = b.copyFrom ? all.find((x) => x.id === b.copyFrom) : null;
    const t = now();
    const doc = { name: { zh, en }, active: true, usage: b.usage ? cleanUsage(b.usage) : TOPIC_USAGE.slice(), criteriaVersion: 'v1', criteria: String(b.criteria || '').trim() || '（請填寫判斷標準）',
      keyFactors: src ? (src.keyFactors || []) : [], rules: src ? (src.rules || '') : '', blocks: src ? (src.blocks || []) : [],
      prompt: b.prompt && b.prompt.zh && b.prompt.en ? b.prompt : (src ? src.prompt : { zh: '', en: '' }), defaultOptionSet: src ? (src.defaultOptionSet || '') : '',
      history: [], createdAt: t, createdBy: m.email, updatedAt: t, updatedBy: m.email };
    await S.set('topics/' + topicId, doc);
    return { topic: Object.assign({ topicId }, doc) };
  },

  /** 匯入主題（JSON）：主題、標籤、選項範本一次建立；已存在的主題或標籤不覆蓋 */
  tw_importTopic: async (b) => {
    const m = await needTW();
    const d = b.data || fail('沒有資料 / No data');
    const tp = d.topic || fail('檔案缺少 topic / Missing topic');
    const topicId = slug(tp.topicId || '', 30);
    if (!topicId) fail('topic.topicId 必填（英文小寫與 -） / topic.topicId is required');
    if (!tp.name || !tp.name.zh || !tp.name.en) fail('topic.name 需要中英文 / topic.name needs zh and en');
    if (!String(tp.criteria || '').trim()) fail('topic.criteria（判斷標準）必填 / topic.criteria is required');
    const group = normGroup(tp.group), gErr = groupErrors(group);
    if (gErr.length) fail('題組範本有誤 / Invalid group: ' + gErr.join('; '));
    const exist = await S.get('topics/' + topicId);
    // 已有這個主題：預設不覆蓋；update = true 時更新主題內容（判斷標準有改就升版並保留舊版），只新增缺少的標籤
    if (exist && !b.update) fail('已經有這個主題，不會覆蓋 / Topic already exists: ' + topicId);
    const [tags, sets] = await Promise.all([S.list('tags'), S.list('optionSets')]);
    const dupTags = (d.tags || []).filter((x) => tags.some((y) => y.id === x.tagId && (!exist || y.topicId !== topicId))).map((x) => x.tagId);
    if (dupTags.length) fail('標籤代碼已被使用 / Tag id already used: ' + dupTags.join(', '));
    const t = now(), ops = [];
    (d.optionSets || []).forEach((o) => {
      const ex = sets.find((y) => y.id === o.setId);
      const opts = (o.options || []).map((x, i) => ({ id: String.fromCharCode(97 + i), text: { zh: String(x.text?.zh || '').trim(), en: String(x.text?.en || '').trim() } }));
      if (opts.length < 2 || opts.length > 10 || opts.some((x) => !x.text.zh || !x.text.en)) fail('選項範本 ' + o.setId + '：需要 2–10 個中英文選項 / 2–10 options with zh and en');
      if (ex) { if (JSON.stringify(ex.options) !== JSON.stringify(opts)) fail('選項範本代碼已被使用且內容不同 / Option set id already used: ' + o.setId); return; }
      ops.push({ op: 'set', path: 'optionSets/' + o.setId, data: { name: o.name, options: opts, updatedAt: t, updatedBy: m.email } });
    });
    const setIds = new Set(sets.map((x) => x.id).concat((d.optionSets || []).map((x) => x.setId)));
    if (tp.defaultOptionSet && !setIds.has(tp.defaultOptionSet)) fail('找不到預設選項範本 / Default option set not found: ' + tp.defaultOptionSet);
    const body = { name: tp.name, prompt: tp.prompt || { zh: '', en: '' }, criteria: String(tp.criteria), keyFactors: tp.keyFactors || [], rules: tp.rules || '', blocks: tp.blocks || [],
      defaultOptionSet: tp.defaultOptionSet || '', gradingGuide: tp.gradingGuide || '', group: group || null, updatedAt: t, updatedBy: m.email };
    let bumped = null;
    if (exist) {
      if (String(exist.criteria || '').trim() !== body.criteria.trim()) {
        bumped = tp.criteriaVersion && tp.criteriaVersion !== exist.criteriaVersion ? tp.criteriaVersion : bumpVersion(exist.criteriaVersion);
        Object.assign(body, { criteriaVersion: bumped, history: (exist.history || []).concat([{ version: exist.criteriaVersion, criteria: exist.criteria, until: t, by: m.email }]).slice(-10) });
      }
      if (!body.gradingGuide) delete body.gradingGuide;          // 檔案沒有批改原則時保留平台上的
      ops.push({ op: 'update', path: 'topics/' + topicId, data: body });
    } else {
      ops.push({ op: 'set', path: 'topics/' + topicId, data: Object.assign(body, { criteriaVersion: tp.criteriaVersion || 'v1', active: true, history: [], createdAt: t, createdBy: m.email }) });
    }
    let newTags = 0;
    (d.tags || []).forEach((x) => {
      if (!x.tagId || !x.name || !x.name.zh || !x.name.en) fail('標籤需要 tagId 與中英文名稱 / Tags need tagId and names');
      if (tags.some((y) => y.id === x.tagId)) return;              // 更新主題時已有的標籤不動
      newTags++;
      ops.push({ op: 'set', path: 'tags/' + x.tagId, data: { topicId, name: x.name, desc: x.desc || '', active: true, updatedAt: t, updatedBy: m.email } });
    });
    await S.batch(ops);
    return { topicId, updated: !!exist, bumped, tags: newTags, optionSets: ops.filter((o) => o.path.startsWith('optionSets/')).length };
  },

  /** DMS 系統規則：申退原因 × 允許的申請方案，與給 AI 的文字規則 */
  tw_getDms: async () => { await needTeacher(); return { dms: await loadDms() }; },
  tw_saveDms: async (b) => {
    const m = await needTW();
    const cur = await S.get('settings/dms');
    if (b.baseUpdatedAt && cur && cur.updatedAt && b.baseUpdatedAt !== cur.updatedAt) fail('DMS 規則剛被其他人修改，請重新整理後再編輯 / Someone else just changed the rules. Reload and try again.');
    const seen = new Set();
    const reasons = (b.reasons || []).map((x, i) => {
      const en = String(x.en || '').trim(), zh = String(x.zh || '').trim();
      if (!en || !zh) fail('第 ' + (i + 1) + ' 列：申退原因需要中英文 / Row ' + (i + 1) + ': both names are required');
      const sol = SOLUTIONS.filter((s) => (x.solutions || []).includes(s));
      if (!sol.length) fail('「' + zh + '」至少要允許一種申請方案 / Allow at least one solution for ' + en);
      const aliases = (x.aliases || []).map((a) => String(a).trim()).filter(Boolean);
      [en].concat(aliases).forEach((k) => { const kk = reasonKey(k); if (seen.has(kk)) fail('申退原因重複 / Duplicate reason: ' + k); seen.add(kk); });
      return { en, zh, solutions: sol, aliases };
    });
    if (!reasons.length) fail('至少要有一個申退原因 / At least one reason');
    const t = now();
    await S.set('settings/dms', { reasons, notes: String(b.notes || '').slice(0, 5000), updatedAt: t, updatedBy: m.email });
    return { dms: { reasons, notes: String(b.notes || ''), updatedAt: t, saved: true } };
  },

  tw_saveOptionSet: async (b) => {
    const m = await needTW();
    const name = b.name || {};
    if (!name.zh || !name.en) fail('範本名稱需要中英文 / Name needs both languages');
    const opts = (b.options || []).map((o, i) => ({ id: String.fromCharCode(97 + i), text: { zh: String(o.text?.zh || '').trim(), en: String(o.text?.en || '').trim() } }));
    if (opts.length < 2) fail('至少需要 2 個選項 / At least 2 options');
    if (opts.length > 10) fail('最多 10 個選項 / At most 10 options');
    if (opts.some((o) => !o.text.zh || !o.text.en)) fail('每個選項都要有中英文 / Every option needs both languages');
    let setId = b.setId;
    if (!setId) {
      const all = await S.list('optionSets');
      const base = slug(name.en) || 'set'; setId = base; let n = 2;
      while (all.some((s) => s.id === setId)) setId = base + '-' + (n++);
    }
    await S.set('optionSets/' + setId, { name: { zh: name.zh.trim(), en: name.en.trim() }, options: opts, updatedAt: now(), updatedBy: m.email });
    return { setId };
  },

  tw_deleteOptionSet: async (b) => {
    await needTW();
    const topics = await S.list('topics');
    const used = topics.filter((t) => t.defaultOptionSet === b.setId);
    if (used.length) fail('這個範本是主題「' + (used[0].name?.zh || used[0].id) + '」的預設選項，請先更換 / This set is a topic default');
    const qt = (await S.list('qTemplates')).filter((x) => x.optSet === b.setId);
    if (qt.length) fail('題目範本「' + ((qt[0].q || {}).zh || qt[0].id) + '」用到這組選項，請先更換 / Used by a question template');
    await S.del('optionSets/' + b.setId);
    return { deleted: b.setId };
  },

  // ─── 講師名單 ───
  tw_listRoles: async () => {
    await needTW();
    const rows = await S.list('roles');
    return { roles: rows.map((r) => ({ email: r.id, role: r.role, addedBy: r.addedBy || '', addedAt: r.addedAt || null, company: isCompanyEmail(r.id) })).sort((a, b) => a.role.localeCompare(b.role) || a.email.localeCompare(b.email)), owner: String(CFG.OWNER || '').toLowerCase() };
  },
  tw_setRole: async (b) => {
    const m = await needAdmin();
    const email = String(b.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('Email 格式不正確 / Invalid email');
    if (!isCompanyEmail(email)) fail(COMPANY_ONLY + '：' + email);
    if (!['tw', 'bpo', 'admin', 'tl', 'qa', 'bpotag'].includes(b.role)) fail('身分只能是 admin、tw、bpo、bpotag、tl 或 qa / Role must be admin, tw, bpo, bpotag, tl or qa');
    const cur = await S.get('roles/' + email).catch(() => null);
    if (!m.isAdmin && (b.role === 'admin' || (cur && cur.role === 'admin'))) fail('只有管理員可以設定管理員 / Only admins can manage admins');
    await S.set('roles/' + email, { role: b.role, addedBy: m.email, addedAt: now() });
    return { email, role: b.role };
  },
  tw_removeRole: async (b) => {
    const m = await needAdmin();
    const email = String(b.email || '').toLowerCase();
    if (email === m.email) fail('不能移除自己 / You cannot remove yourself');
    const cur = await S.get('roles/' + email).catch(() => null);
    if (!m.isAdmin && cur && cur.role === 'admin') fail('只有管理員可以移除管理員 / Only admins can remove admins');
    await S.del('roles/' + email);
    return { removed: email };
  },

  // ─── 刪除權限（管理員） ───
  /** 組別（整個系統共用的分類，只有管理員能改）：停用的組別不能再選，已經用在案件上的保留 */
  ad_saveGroups: async (b) => {
    const m = await needAdmin();
    const seen = new Set(), names = new Set();
    const given = new Set((b.items || []).map((x) => String(x.id || '').trim()).filter(Boolean));   // 新組別的代碼避開既有的
    const items = (b.items || []).map((x) => {
      const name = String(x.name || '').trim().slice(0, 30);
      if (!name) fail('組別名稱不能空白 / Group name is required');
      if (names.has(name)) fail('組別名稱重複 / Duplicate group name: ' + name);
      names.add(name);
      let id = String(x.id || '').trim() || slug(name, 20) || 'g';
      if (!x.id) { const base = id; let n = 2; while (seen.has(id) || given.has(id)) id = base + '-' + (n++); }
      if (seen.has(id)) fail('組別代碼重複 / Duplicate group id: ' + id);
      seen.add(id);
      return { id, name, active: x.active !== false };
    });
    if (!items.some((x) => x.active)) fail('至少要有一個啟用中的組別 / Keep at least one active group');
    await S.set('settings/groups', { items, updatedAt: now(), updatedBy: m.email });
    return { groups: items };
  },
  /** 測驗類別、缺考原因（2026-12-14，只有管理員能改）：停用的不能再選，已經用在測驗上的保留 */
  ad_saveList: async (b) => {
    const m = await needAdmin();
    const L = LISTS[b.key] || fail('沒有這份清單 / Unknown list');
    const seen = new Set(), names = new Set();
    const given = new Set((b.items || []).map((x) => String(x.id || '').trim()).filter(Boolean));
    const items = (b.items || []).map((x) => {
      const name = String(x.name || '').trim().slice(0, 30);
      if (!name) fail(`${L.label}名稱不能空白 / Name is required`);
      if (names.has(name)) fail(`${L.label}名稱重複 / Duplicate name: ` + name);
      names.add(name);
      let id = String(x.id || '').trim() || slug(name, 20) || 'x';
      if (!x.id) { const base = id; let n = 2; while (seen.has(id) || given.has(id)) id = base + '-' + (n++); }
      if (seen.has(id)) fail(`${L.label}代碼重複 / Duplicate id: ` + id);
      seen.add(id);
      const qs = b.key === 'quizCats' ? (Array.isArray(x.qs) ? x.qs : []).map((q) => String(q || '').trim().slice(0, 30)).filter(Boolean).slice(0, 10) : [];
      // 英文名稱（2026-12-15，選填；目前缺考原因用，介面切成英文時顯示，沒填就顯示中文）
      const en = b.key === 'absReasons' || b.key === 'errReasons' ? String(x.en || '').trim().slice(0, 40) : '';
      const note = b.key === 'quizCats' && x.note === true;   // 錯誤註記（2026-12-22）
      const shuffle = b.key === 'quizCats' ? shuffleIn(x.shuffle || SHUFFLE_DEFAULT) : null;   // 考試預設打亂的順序（2026-12-23）
      return Object.assign({ id, name, active: x.active !== false }, en ? { en } : {}, qs.length ? { qs } : {}, note ? { note } : {}, shuffle ? { shuffle } : {});
    });
    if (!items.some((x) => x.active)) fail(`至少要有一個啟用中的${L.label} / Keep at least one active item`);
    await S.set(L.path, { items, updatedAt: now(), updatedBy: m.email });
    return { items };
  },
  ad_getPerms: async () => { await needAdmin(); const d = await S.get('settings/permissions'); return { perms: permsOf(d), keys: PERM_KEYS, twOnly: PERM_TW_ONLY, pages: pagesOf(d), pageKeys: PAGE_KEYS, pageRoles: PAGE_ROLES, updatedAt: (d && d.updatedAt) || null, updatedBy: (d && d.updatedBy) || '' }; },
  ad_savePerms: async (b) => {
    const m = await needAdmin();
    const perms = permsOf({ delete: b.perms || {} }), pages = pagesOf({ pages: b.pages || {} });
    await S.set('settings/permissions', { delete: perms, pages, updatedAt: now(), updatedBy: m.email });
    ME = null;
    return { perms, pages };
  },

  // ─── 重置資料（管理員）：清掉測試用的草稿、題庫、測驗、成績、範例，編號從頭開始 ───
  // 保留：主題、標籤、選項範本、DMS 規則、系統設定、刪除權限、講師名單
  ad_resetData: async (b) => {
    const m = await needAdmin();
    // 2026-11-20 停用：會把 DMS 案件／圖片共用的編號（C、I）歸零、刪掉 CR 匯入申請；要清資料請另寫一次性程式
    fail('重置資料已停用 / Reset is disabled');
    const [drafts, bank, sessions, results, samples, reqs, seen, trq] = await Promise.all(['drafts', 'bank', 'sessions', 'results', 'samples', 'sampleRequests', 'seen', 'translateQueue'].map((c) => S.list(c).catch(() => [])));
    const counts = { drafts: drafts.length, bank: bank.length, sessions: sessions.length, results: results.length, samples: samples.length, requests: reqs.length };
    if (b.dryRun) return { counts };
    if (b.confirm !== 'RESET') fail('請輸入 RESET 確認 / Type RESET to confirm');
    const ops = [];
    for (const d of drafts) {
      const [qs, ts] = await Promise.all([S.list('drafts/' + d.id + '/questions'), S.list('drafts/' + d.id + '/tasks').catch(() => [])]);
      qs.forEach((x) => ops.push({ op: 'del', path: 'drafts/' + d.id + '/questions/' + x.id }));
      ts.forEach((x) => ops.push({ op: 'del', path: 'drafts/' + d.id + '/tasks/' + x.id }));
      ops.push({ op: 'del', path: 'drafts/' + d.id });
    }
    for (const x of sessions) {
      const kids = await Promise.all(['attempts', 'grades', 'returned'].map((c) => S.list('sessions/' + x.id + '/' + c).catch(() => [])));
      ['attempts', 'grades', 'returned'].forEach((c, i) => kids[i].forEach((k) => ops.push({ op: 'del', path: 'sessions/' + x.id + '/' + c + '/' + k.id })));
      ops.push({ op: 'del', path: 'sessions/' + x.id + '/paper/public' }, { op: 'del', path: 'sessions/' + x.id + '/paper/key' }, { op: 'del', path: 'sessions/' + x.id });
    }
    bank.forEach((x) => ops.push({ op: 'del', path: 'bank/' + x.id }));
    results.forEach((x) => ops.push({ op: 'del', path: 'results/' + x.id }));
    samples.forEach((x) => ops.push({ op: 'del', path: 'samples/' + x.id }));
    reqs.forEach((x) => ops.push({ op: 'del', path: 'sampleRequests/' + x.id }));
    seen.forEach((x) => ops.push({ op: 'del', path: 'seen/' + x.id }));
    trq.forEach((x) => ops.push({ op: 'del', path: 'translateQueue/' + x.id }));   // V2.3 送翻譯待辦
    const t = now();
    ops.push({ op: 'set', path: 'meta/bankIndex', data: { items: {}, resetAt: t } }, { op: 'set', path: 'meta/sessionIndex', data: { items: {}, resetAt: t } },
      { op: 'set', path: 'meta/sampleIndex', data: { items: {}, resetAt: t } }, { op: 'set', path: 'meta/counters', data: { resetAt: t, resetBy: m.email } },
      { op: 'del', path: 'settings/v1import' });
    await S.batch(ops);
    return { counts, writes: ops.length };
  },

  // ─── 系統設定 ───
  tw_getSettings: async () => {
    await needTeacher();
    const s = await S.get('settings/app');
    return { values: (s && s.values) || {}, updatedAt: s ? s.updatedAt : null };
  },
  tw_saveSetting: async (b) => {
    const m = await needAdmin();
    const v = Number(b.value);
    if (!Number.isFinite(v) || v < 0) fail('請輸入大於等於 0 的數字 / Enter a number ≥ 0');
    const s = (await S.get('settings/app')) || { values: {} };
    const cur = (s.values || {})[b.key] || {};
    await S.set('settings/app', { values: Object.assign({}, s.values, { [b.key]: Object.assign({}, cur, { value: v }) }), updatedAt: now(), updatedBy: m.email });
    return { key: b.key, value: v };
  },
};

// ───────── 題庫（M4）：草稿 = 生產線、題庫 = 倉庫；發佈測驗一律從題庫組卷，試卷是發佈當下的快照 ─────────
const AGENT_FIELDS = ['type', 'points', 'prompt', 'buyer', 'seller', 'order', 'payment', 'logistics', 'chat', 'drc', 'request', 'options', 'group', 'cutoff'];
const EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
// 只允許公司帳號（2026-11-19）；firestore.rules 的 companyEmail() 也要一起改
const COMPANY_DOMAINS = ['shopee.com', 'shopeemobile-external.com'];
const isCompanyEmail = (e) => COMPANY_DOMAINS.includes(String(e || '').trim().toLowerCase().split('@').pop());
const COMPANY_ONLY = '只能用公司帳號（@' + COMPANY_DOMAINS.join('、@') + '）/ Company accounts only';
const r2 = (n) => Math.round(n * 100) / 100;
function shuffle(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
function validEmails(list) {
  const emails = [...new Set((list || []).map((e) => String(e).trim().toLowerCase()).filter(Boolean))];
  const bad = emails.filter((e) => !EMAIL_RE.test(e));
  if (bad.length) fail('Email 格式錯誤 / Invalid email: ' + bad.join(', '));
  const outside = emails.filter((e) => !isCompanyEmail(e));
  if (outside.length) fail(COMPANY_ONLY + '：' + outside.join(', '));
  if (!emails.length) fail('請至少指派一位 / Assign at least one person');
  return emails;
}
/** 預設配分：總分 100 依題數平均；B 題選擇與原因各半 */
function pointsOf(type, n) {
  const each = r2(100 / n);
  if (type === 'A' || type === 'G') return { choice: each };
  if (type === 'C') return { text: each };
  const half = r2(each / 2);
  return { choice: half, text: r2(each - half) };
}
async function topicVersions() { const m = {}; (await S.list('topics')).forEach((t) => { m[t.id] = t.criteriaVersion; }); return m; }
/** 誰做過哪些題（以「曾被指派」計）：seen/{email}.qids */
async function seenMap(emails) {
  const out = {};
  await Promise.all((emails || []).map(async (e) => { const d = await S.get('seen/' + e).catch(() => null); out[e] = new Set((d && d.qids) || []); }));
  return out;
}
function bankOut(qid, r, tv, seen) {
  const emails = seen ? Object.keys(seen) : null;
  return Object.assign({}, r, { qid, tags: r.tags || [], outdated: !!tv[r.topicId] && tv[r.topicId] !== r.criteriaVersion, avgRate: r.rateN ? r2(r.rateSum / r.rateN) : null,
    answered: r.rateN || 0, used: r.used || 0, seenTotal: r.seenN || 0, seenBy: emails ? emails.filter((e) => seen[e].has(qid)).length : null });
}
async function bankRows() { const idx = (await S.get('meta/bankIndex')) || {}; return idx.items || {}; }

// ───────── 測驗（M4）：sessions/{E001}、paper/public（不含答案）、paper/key、attempts/{email} ─────────
const GRACE_MIN = 5;
function sessionState(s, now) {
  if (s.released) return 'released';
  if (s.ended || now > s.endAt) return 'closed';
  if (now < s.startAt) return 'scheduled';
  return 'open';
}
function sessionOut(id, s, now) {
  return { sessionId: id, draftId: 'BANK', title: s.title || { zh: id, en: id }, startAt: s.startAt, endAt: s.endAt, minutes: s.minutes, state: sessionState(s, now),
    questionCount: s.questionCount || (s.qids || []).length, createdBy: s.createdBy || '', parentSession: s.parentSession || '', topicId: s.topicId || '', v1Id: s.v1Id || '', archived: !!s.archived };
}
function attemptOut(s, a, now) {
  if (!a) return { status: 'not_started' };
  const dl = Math.min(a.startedAt + (s.minutes + (Number(a.extraMin) || 0)) * 60000, s.endAt);   // extraMin：DMS 考題測驗的個別加時
  const status = a.submittedAt ? 'submitted' : now > dl + (s.graceMin || GRACE_MIN) * 60000 ? 'expired' : 'in_progress';
  return { status, startedAt: a.startedAt, submittedAt: a.submittedAt || null, deadline: dl, autoSubmitted: !!a.autoSubmitted };
}
/** 退回重考紀錄（session 的 retakeLog），只給講師／TL 的 API；舊作答在 returned/，只有管理員讀得到 */
const retakesOf = (s, email) => ((s && s.retakeLog) || []).filter((x) => x.email === email).map((x) => ({ by: x.by, at: x.at, reason: x.reason }));
async function sessionDoc(id) {
  const sid = String(id || '').trim().toUpperCase();
  const s = await S.get('sessions/' + sid);
  if (!s) fail('找不到測驗 / Quiz not found: ' + id);
  return [sid, s];
}
function requireAssigned(s, m) { if (!(s.assignees || []).includes(m.email)) fail('這份測驗沒有指派給你 / This quiz is not assigned to you'); }
const indexOfSession = (s) => ({ title: s.title, startAt: s.startAt, endAt: s.endAt, minutes: s.minutes, questionCount: s.questionCount, assigned: (s.assignees || []).length,
  ended: !!s.ended, released: !!s.released, archived: !!s.archived, createdBy: s.createdBy || '', createdAt: s.createdAt || 0, qids: s.qids || [], topicId: s.topicId || '', parentSession: s.parentSession || '' });

const M4 = {
  /** 題庫列表：只讀題庫索引一份文件；給 assignees 時計算「這些人中有幾位做過」 */
  t_bankList: async (b) => {
    await needTeacher();
    const [items, tv, meta] = await Promise.all([bankRows(), topicVersions(), ACTIONS.t_topics()]);
    const emails = Array.isArray(b.assignees) ? b.assignees.map((e) => String(e).trim().toLowerCase()).filter(Boolean) : null;
    const seen = emails ? await seenMap(emails) : null;
    return { questions: Object.keys(items).sort().reverse().map((q) => bankOut(q, items[q], tv, seen)),
      topics: meta.topics, tags: meta.tags, inactiveTags: meta.inactiveTags };
  },

  t_bankGet: async (b) => {
    await needTeacher();
    const qid = String(b.qid || '').toUpperCase();
    const [r, tv, sidx, rows] = await Promise.all([S.get('bank/' + qid), topicVersions(), S.get('meta/sessionIndex'), bankRows()]);
    if (!r) fail('找不到題庫題目 / Bank question not found: ' + qid);
    const items = (sidx && sidx.items) || {};
    return { question: Object.assign({}, r.question, { id: qid }), tr: { enPending: r.enPending || [], translateWanted: !!r.translateWanted, translateNote: r.translateNote || '' }, info: bankOut(qid, Object.assign({}, rows[qid] || {}, bankIndexRow(Object.assign({}, rows[qid] || {}, r))), tv, null), currentVersion: tv[r.topicId] || '',
      sessions: Object.keys(items).filter((k) => (items[k].qids || []).includes(qid)).map((k) => ({ sessionId: k, title: items[k].title, startAt: items[k].startAt })) };
  },

  /** 修改題庫題目：完整檢查（題庫要給專員作答，英文不能缺）；版本 +1；標記為符合目前的判斷標準 */
  t_bankUpdate: async (b) => {
    const m = await needTeacher();
    const qid = String(b.qid || '').toUpperCase();
    const r = await S.get('bank/' + qid) || fail('找不到題庫題目 / Bank question not found: ' + qid);
    if (r.translateWanted) fail('英文翻譯中，翻譯完成（或取消送翻譯）後才能修改 / Waiting for translation');
    const q = Object.assign({}, b.question || {}); STRIP.forEach((k) => delete q[k]);
    const dms = await loadDms();
    normalizeReason(q, dms);
    const chk = checkQuestion(q, dms, { allowEmptyEn: true });   // V2.3：只改中文，英文列入待翻譯（翻好前不能放進新試卷）
    if (chk.errors.length) fail('格式錯誤，未儲存 / Not saved: ' + chk.errors.slice(0, 6).join('; '));
    if (q.type !== r.type) fail('不能變更題型 / Question type cannot be changed');
    const topic = (await S.get('topics/' + r.topicId)) || {};
    const next = Object.assign({}, r, { question: q, answer: q.answer || '', pointZh: (q.point && q.point.zh) || '', tags: q.tags || r.tags || [],
      enPending: sameQ(r.question, q) ? (r.enPending || []) : enPendingAfter(r.question, q, r.enPending), translateNote: '',
      criteriaVersion: topic.criteriaVersion || r.criteriaVersion, updatedAt: now(), updatedBy: m.email, version: (r.version || 1) + 1 });
    const row = bankIndexRow(next); ['used', 'rateSum', 'rateN'].forEach((k) => delete row[k]);   // 使用統計保留索引上的數字
    await S.batch([{ op: 'set', path: 'bank/' + qid, data: next }, { op: 'set', path: 'meta/bankIndex', merge: true, data: { items: { [qid]: row } } }]);
    return M4.t_bankGet({ qid });
  },

  /**
   * 送翻譯（V2.3）：草稿題目與題庫題目改了中文後，英文交給排程翻譯（聊聊／DRC／備註用 DMS 翻譯，其他用 LLM）。
   * 目標文件標 translateWanted，並在 translateQueue 放一筆待辦（排程只讀得到待辦與標記中的文件）。
   * b = { kind: 'bank', qid } 或 { kind: 'draft', draftId, qid }
   */
  t_requestTranslate: async (b) => {
    const m = await needTeacher();
    const { path, key, label } = translateTarget(b);
    const cur = await S.get(path) || fail('找不到題目 / Question not found: ' + label);
    if (!(cur.enPending || []).length) fail('沒有待翻譯的欄位 / Nothing to translate');
    if (b.kind === 'draft') { const d = await S.get('drafts/' + b.draftId); if (!d || d.status === 'generating') fail('草稿生成中 / Draft is still generating'); }
    const t = now(), ops = [
      { op: 'update', path, data: { translateWanted: true, translateAskedAt: t, translateAskedBy: m.email, translateNote: '' } },
      { op: 'set', path: 'translateQueue/' + key, data: { state: 'wanted', kind: b.kind, path, label, at: t, by: m.email } },
    ];
    if (b.kind === 'bank') ops.push({ op: 'update', path: 'meta/bankIndex', data: { ['items.' + label + '.translateWanted']: true } });
    await S.batch(ops);
    return { translateWanted: true };
  },
  t_cancelTranslate: async (b) => {
    await needTeacher();
    const { path, key, label } = translateTarget(b);
    if (!(await S.get(path))) fail('找不到題目 / Question not found: ' + label);
    const ops = [{ op: 'update', path, data: { translateWanted: false } }, { op: 'del', path: 'translateQueue/' + key }];
    if (b.kind === 'bank') ops.push({ op: 'update', path: 'meta/bankIndex', data: { ['items.' + label + '.translateWanted']: false } });
    await S.batch(ops);
    return { translateWanted: false };
  },

  t_bankSetStatus: async (b) => {
    const m = await needTeacher();
    const qid = String(b.qid || '').toUpperCase(), st = b.status === 'retired' ? 'retired' : 'active';
    if (!(await S.get('bank/' + qid))) fail('找不到題庫題目 / Bank question not found: ' + qid);
    await S.batch([{ op: 'update', path: 'bank/' + qid, data: { status: st, updatedAt: now(), updatedBy: m.email } },
      { op: 'update', path: 'meta/bankIndex', data: { ['items.' + qid + '.status']: st } }]);
    return { qid, status: st };
  },

  /** 自動抽題：依題型配比；優先符合標籤、較少被使用；可避開受測者做過的題目 */
  t_bankPick: async (b) => {
    await needTeacher();
    const [items, tv] = await Promise.all([bankRows(), topicVersions()]);
    const emails = (b.assignees || []).map((e) => String(e).trim().toLowerCase()).filter(Boolean);
    const seen = await seenMap(emails);
    const tags = (b.tags || []).map(String), exclude = (b.exclude || []).map(String), avoid = b.avoidSeen !== false;
    const mix = { A: Number((b.mix || {}).A) || 0, B: Number((b.mix || {}).B) || 0, C: Number((b.mix || {}).C) || 0, G: Number((b.mix || {}).G) || 0 };
    const all = Object.keys(items).filter((q) => { const r = items[q]; return r.status === 'active' && !r.enPending && !r.translateWanted && (!b.topicId || r.topicId === b.topicId) && !exclude.includes(q) && (b.includeOutdated || tv[r.topicId] === r.criteriaVersion); });
    const seenAny = (q) => emails.some((e) => seen[e].has(q));
    const picked = [], shortage = {}, available = {};
    ['A', 'B', 'C', 'G'].forEach((k) => {
      if (k === 'G' && !mix.G) return;
      const pool = all.filter((q) => items[q].type === k), fresh = pool.filter((q) => !seenAny(q));
      available[k] = { total: pool.length, fresh: fresh.length };
      const ranked = shuffle(avoid ? fresh : pool).map((q) => ({ q, m: (items[q].tags || []).filter((x) => tags.includes(x)).length, u: items[q].used || 0 })).sort((x, y) => (y.m - x.m) || (x.u - y.u));
      let got = 0;
      for (const x of ranked) {   // 同一份試卷不出同一個範例的兩題變化題（V2.3）
        if (got >= mix[k]) break;
        const sd = items[x.q].seedId;
        if (sd && picked.some((p) => items[p].seedId === sd)) continue;
        picked.push(x.q); got++;
      }
      if (got < mix[k]) shortage[k] = mix[k] - got;
    });
    return { picked: picked.map((q) => bankOut(q, items[q], tv, seen)), shortage, available };
  },

  /** 發佈測驗：題目來自題庫（qids 依順序），建立試卷快照與配分；專員讀得到的試卷不含答案 */
  t_createSession: async (b) => {
    const m = await needTeacher();
    const title = { zh: String(b.titleZh || '').trim(), en: String(b.titleEn || '').trim() };
    if (!title.zh || !title.en) fail('請填寫中英文測驗名稱 / Title (zh and en) is required');
    const startAt = Number(b.startAt), endAt = Number(b.endAt), minutes = Number(b.minutes);
    if (!(startAt > 0 && endAt > startAt)) fail('結束時間需晚於開始時間 / End must be after start');
    if (endAt < now()) fail('結束時間已過 / End time is in the past');
    if (!(minutes >= 1 && minutes <= 300)) fail('作答時間需介於 1–300 分鐘 / Duration must be 1–300 minutes');
    const assignees = validEmails(b.assignees);
    const ids = [...new Set((b.qids || []).map((x) => String(x).trim().toUpperCase()).filter(Boolean))];
    if (!ids.length) fail('請從題庫選擇題目 / Pick questions from the bank');
    const settings = ((await S.get('settings/app')) || {}).values || {};
    const maxQ = Number((settings.maxQuestions || {}).value) || 20;
    if (ids.length > maxQ) fail('每份試卷最多 ' + maxQ + ' 題 / At most ' + maxQ + ' questions per quiz');
    const rows = await Promise.all(ids.map((id) => S.get('bank/' + id)));
    rows.forEach((r, i) => { if (!r) fail('找不到題庫題目 / Not in bank: ' + ids[i]); if (r.status !== 'active') fail(ids[i] + ' 已停用 / is retired');
      if ((r.enPending || []).length || r.translateWanted) fail(ids[i] + ' 英文待翻譯，翻譯完成前不能放進試卷 / English translation pending'); });
    { const seen = {}; rows.forEach((r, i) => { if (!r.seedId) return; if (seen[r.seedId]) fail(seen[r.seedId] + ' 和 ' + ids[i] + ' 來自同一個範例 ' + r.seedId + '，同一份試卷只能放一題 / Same source sample'); seen[r.seedId] = ids[i]; }); }
    const key = rows.map((r, i) => Object.assign({}, r.question, { qid: ids[i], seq: i + 1, points: pointsOf(r.type, ids.length), criteriaVersion: r.criteriaVersion }));
    const total = key.reduce((t, j) => t + (j.points.choice || 0) + (j.points.text || 0), 0);   // 尾差由最後一題吸收，總分固定 100
    const last = key[key.length - 1].points, k = last.text !== undefined ? 'text' : 'choice';
    last[k] = r2(last[k] + 100 - total);
    const pub = key.map((q) => { const o = { qid: q.qid, seq: q.seq }; AGENT_FIELDS.forEach((f) => { if (q[f] !== undefined) o[f] = q[f]; }); return o; });
    const sid = 'E' + String(await S.nextIds('E', 1)).padStart(3, '0'), t = now();
    const nt = await ntCheck('q', NT.quizOf('q', sid, { title, startAt, endAt, minutes, questionCount: ids.length, assignees }), b.nt);
    const sess = { title, startAt: S.ts(startAt), endAt: S.ts(endAt), minutes, graceMin: Number((settings.autoSubmitGraceMin || {}).value) || GRACE_MIN, assignees,
      qids: ids, questionCount: ids.length, topicId: rows[0].topicId, ended: false, released: false, createdBy: m.email, createdAt: t };
    // 做過的題目（以指派計）與使用次數
    const seen = await seenMap(assignees), idx = await bankRows();
    const ops = [
      { op: 'set', path: 'sessions/' + sid, data: sess },
      { op: 'set', path: 'sessions/' + sid + '/paper/public', data: { questions: pub } },
      { op: 'set', path: 'sessions/' + sid + '/paper/key', data: { questions: key } },
      { op: 'set', path: 'meta/sessionIndex', merge: true, data: { items: { [sid]: indexOfSession(Object.assign({}, sess, { startAt, endAt })) } } },
    ];
    assignees.forEach((e) => ops.push({ op: 'set', path: 'seen/' + e, data: { qids: [...new Set([...seen[e], ...ids])], updatedAt: t } }));
    const upd = {};
    ids.forEach((q) => {
      upd['items.' + q + '.used'] = ((idx[q] || {}).used || 0) + 1;
      upd['items.' + q + '.seenN'] = ((idx[q] || {}).seenN || 0) + assignees.filter((e) => !seen[e].has(q)).length;
    });
    ops.push({ op: 'update', path: 'meta/bankIndex', data: upd });
    await S.batch(ops);
    return { sessionId: sid, session: sessionOut(sid, Object.assign({}, sess, { startAt, endAt }), now()), ntErr: await ntCreate('q', sid, NT.quizOf('q', sid, Object.assign({}, sess, { startAt, endAt })), nt, m.email) };
  },

  /** 測驗列表：索引一份文件 + 各場次的作答紀錄 */
  t_listSessions: async (b = {}) => {
    await needTeacher();
    const items = ((await S.get('meta/sessionIndex')) || {}).items || {}, t = now();
    const all = Object.keys(items).sort().reverse(), archivedCount = all.filter((id) => items[id].archived).length;
    const ids = b.includeArchived ? all : all.filter((id) => !items[id].archived);   // 封存的不讀作答，省讀取
    const atts = await Promise.all(ids.map((id) => S.list('sessions/' + id + '/attempts').catch(() => [])));
    return { archivedCount, sessions: ids.map((id, i) => Object.assign(sessionOut(id, items[id], t), { assigned: items[id].assigned || 0, started: atts[i].length, submitted: atts[i].filter((a) => a.submittedAt).length })) };
  },

  /** 封存：已公布成績的測驗從測驗管理、閱卷發佈列表隱藏；成績、歷史成績、專員的「我的測驗」都不受影響 */
  t_setArchived: async (b) => {
    const m = await needTeacher();
    const [sid, s] = await sessionDoc(b.sessionId), on = b.archived !== false;
    if (on && !s.released) fail('成績公布後才能封存 / Release the results before archiving');
    await S.batch([{ op: 'update', path: 'sessions/' + sid, data: { archived: on, archivedBy: m.email, archivedAt: now() } },
      { op: 'update', path: 'meta/sessionIndex', data: { ['items.' + sid + '.archived']: on } }]);
    return { sessionId: sid, archived: on };
  },

  t_getSession: async (b) => {
    await needTeacher();
    const [sid, s] = await sessionDoc(b.sessionId), t = now();
    const [atts, key] = await Promise.all([S.list('sessions/' + sid + '/attempts'), S.get('sessions/' + sid + '/paper/key')]);
    const roster = (s.assignees || []).map((email) => Object.assign({ email, retakes: retakesOf(s, email) }, attemptOut(s, atts.find((a) => a.id === email), t)));
    return { session: Object.assign(sessionOut(sid, s, t), { assignees: s.assignees || [], qids: s.qids || [] }), roster, questions: (key && key.questions) || [], serverNow: t };   // qids：複製測驗用
  },

  /** 提前結束：結束時間改成現在；作答中的人在緩衝時間內由瀏覽器自動交卷 */
  t_endSession: async (b) => {
    await needTeacher();
    const [sid, s] = await sessionDoc(b.sessionId), t = now();
    await S.batch([{ op: 'update', path: 'sessions/' + sid, data: { ended: true, endAt: S.ts(t) } },
      { op: 'update', path: 'meta/sessionIndex', data: { ['items.' + sid + '.ended']: true, ['items.' + sid + '.endAt']: t } }]);
    return { session: sessionOut(sid, Object.assign({}, s, { ended: true, endAt: t }), t) };
  },

  // ── 專員（只看得到指派給自己的測驗；權限由規則把關） ──
  s_list: async () => {
    const m = await whoAmI(), t = now();
    const rows = await S.query('sessions', 'assignees', 'array-contains', m.email);
    const atts = await Promise.all(rows.map((s) => S.get('sessions/' + s.id + '/attempts/' + m.email).catch(() => null)));
    const res = await Promise.all(rows.map((s) => (s.released ? S.get('results/' + s.id + '_' + m.email).catch(() => null) : null)));
    return { serverNow: t, sessions: rows.map((s, i) => { const at = attemptOut(s, atts[i], t); if (res[i]) { at.score = res[i].score; at.total = res[i].total; at.wrong = (res[i].review || []).map((y) => y.seq); } return Object.assign(sessionOut(s.id, s, t), { attempt: at }); })
      .sort((a, b) => b.sessionId.localeCompare(a.sessionId)) };
  },

  s_get: async (b) => {
    const m = await whoAmI();
    const [sid, s] = await sessionDoc(b.sessionId); requireAssigned(s, m);
    const t = now(), a = await S.get('sessions/' + sid + '/attempts/' + m.email), att = attemptOut(s, a, t);
    const out = { serverNow: t, session: sessionOut(sid, s, t), attempt: att, graceMin: s.graceMin || GRACE_MIN };
    if (att.status === 'in_progress') out.questions = ((await S.get('sessions/' + sid + '/paper/public')) || {}).questions || [];
    return out;
  },

  /** 開始作答：開始時間由伺服器記錄（規則強制），不能從瀏覽器竄改 */
  s_start: async (b) => {
    const m = await whoAmI();
    const [sid, s] = await sessionDoc(b.sessionId); requireAssigned(s, m);
    const path = 'sessions/' + sid + '/attempts/' + m.email;
    let a = await S.get(path);
    if (!a) {
      const st = sessionState(s, now());
      if (st === 'scheduled') fail('測驗尚未開始 / The quiz has not started yet');
      if (st !== 'open') fail('測驗已結束 / The quiz has ended');
      await S.set(path, { email: m.email, startedAt: S.serverTime(), submittedAt: null, answers: {}, autoSubmitted: false });
      a = await S.get(path);
    }
    const t = now(), att = attemptOut(s, a, t);
    if (att.status !== 'in_progress') return { serverNow: t, attempt: att };
    return { serverNow: t, attempt: att, questions: ((await S.get('sessions/' + sid + '/paper/public')) || {}).questions || [] };
  },

  /** 交卷：只寫一次（作答過程存在瀏覽器）；時間限制由規則檢查 */
  s_submit: async (b) => {
    const m = await whoAmI();
    const [sid, s] = await sessionDoc(b.sessionId); requireAssigned(s, m);
    const path = 'sessions/' + sid + '/attempts/' + m.email;
    const a = await S.get(path) || fail('尚未開始作答 / You have not started this quiz');
    if (a.submittedAt) return { attempt: attemptOut(s, a, now()), already: true };
    const answers = {};
    Object.entries(b.answers || {}).forEach(([q, x]) => { if ((s.qids || []).includes(q)) answers[q] = Object.assign({ choice: String((x && x.choice) || '').slice(0, 10), text: String((x && x.text) || '').slice(0, 3000) }, subsIn(x && x.subs)); });
    try { await S.update(path, { answers, submittedAt: S.serverTime(), autoSubmitted: !!b.auto }); }
    catch (e) { if (/permission/i.test(String(e.code || e.message))) fail('已超過交卷時間 / The submission window has closed'); throw e; }
    return { attempt: attemptOut(s, await S.get(path), now()) };
  },

  /** 作答中定期檢查：講師提前結束時，前端會自動交卷 */
  s_status: async (b) => {
    const m = await whoAmI();
    const [sid, s] = await sessionDoc(b.sessionId); requireAssigned(s, m);
    const t = now();
    return { serverNow: t, state: sessionState(s, t), attempt: attemptOut(s, await S.get('sessions/' + sid + '/attempts/' + m.email), t) };
  },
};
Object.assign(ACTIONS, M4);

/** 題組作答：{s1: 'a', ...}，最多 10 個小題 */
function subsIn(v) {
  if (!v || typeof v !== 'object') return {};
  const o = {}; Object.entries(v).slice(0, 10).forEach(([k, x]) => { if (/^[a-z0-9_-]{1,10}$/i.test(k) && x) o[k] = String(x).slice(0, 10); });
  return Object.keys(o).length ? { subs: o } : {};
}

// ───────── 閱卷與成績（M5）：grades/{email}（ai = AI 分數、teacher = 講師確認）；發佈時寫 results/{sid}_{email} 給專員看 ─────────
const isTextQ = (t) => t === 'B' || t === 'C';
/** 預設批改原則（主題沒有設定時使用；與 rrqp2_tool.py 相同） */
const DEFAULT_GRADING_GUIDE = `1. 專員只要點出正確的判斷關鍵就給滿分（例如「買家申退數量和協議不同」），不需要引用判斷標準的條文編號，也不需要重述案件細節（商品名稱、金額、數量）。
2. 回答簡短、用英文或中文都可以，不因文法、拼字、用詞簡略扣分。
3. 給部分分數：本題有兩個以上必要的判斷關鍵，只答出其中一部分。
4. 給 0 分或低分：判斷關鍵錯誤、與正解矛盾、只寫結論沒有理由（例如只寫「未達成」）、理由與本題無關。
5. rubric 的細項若要求引用條文或寫出具體細節，以本原則為準。`;
const qMax = (q) => r2(((q.points || {}).choice || 0) + ((q.points || {}).text || 0));
const resultId = (sid, email) => sid + '_' + email;
const aidOf = (email, qid) => email + '|' + qid;
function parseAid(aid) { const i = String(aid || '').lastIndexOf('|'); if (i < 1) fail('找不到答案 / Answer not found: ' + aid); return [aid.slice(0, i), aid.slice(i + 1)]; }
async function settingValue(k, def) { const v = ((((await S.get('settings/app')) || {}).values || {})[k] || {}).value; return v === undefined || v === null ? def : Number(v); }
/** 讀一場測驗的閱卷資料：題目（含答案）、作答、分數 */
async function gradingData(sid) {
  const [s, key, atts, grades] = await Promise.all([S.get('sessions/' + sid), S.get('sessions/' + sid + '/paper/key'), S.list('sessions/' + sid + '/attempts'), S.list('sessions/' + sid + '/grades')]);
  if (!s) fail('找不到測驗 / Quiz not found: ' + sid);
  const qs = ((key && key.questions) || []).slice().sort((a, b) => a.seq - b.seq);
  const g = {}; grades.forEach((x) => { g[x.id] = x; });
  return { s, qs, atts, g };
}
/** 每位交卷者、每一題一筆答案；空白的文字答案直接 0 分（不需要 AI） */
function answerRows(qs, atts, g) {
  const out = [];
  atts.filter((a) => a.submittedAt).forEach((a) => {
    const gr = g[a.id] || {};
    qs.forEach((q) => {
      const x = (a.answers || {})[q.qid] || {}, ai = (gr.ai || {})[q.qid], tc = (gr.teacher || {})[q.qid] || {};
      const blank = isTextQ(q.type) && !String(x.text || '').trim();
      const gs = q.type === 'G' ? groupScore(q, x.subs, (q.points || {}).choice || 0) : null;
      out.push({ aid: aidOf(a.id, q.qid), email: a.id, qid: q.qid, choice: x.choice || '', text: x.text || '', subs: x.subs || {}, subOk: gs ? gs.ok : null, subN: gs ? gs.n : null,
        autoScore: gs ? gs.score : q.type === 'A' || q.type === 'B' ? (x.choice && x.choice === q.answer ? (q.points || {}).choice || 0 : 0) : null,
        aiScore: blank && !ai ? 0 : ai ? ai.score : null, aiConfidence: blank && !ai ? 1 : ai ? ai.confidence : null, aiReason: blank && !ai ? '未作答 / No answer' : ai ? ai.reason : '', aiZh: ai ? ai.zh || '' : '',   // aiZh：英文答案的中文翻譯（AI 批改時附）
        teacherScore: tc.score === undefined || tc.score === null ? null : tc.score, teacherComment: tc.comment || '', teacherBy: tc.by || '', teacherAt: tc.at || null });
    });
  });
  return out;
}
const textScore = (r) => (r.teacherScore !== null ? r.teacherScore : r.aiScore !== null ? r.aiScore : null);
const rowScore = (r) => (r.autoScore || 0) + (textScore(r) || 0);
/** 一位專員的成績（發佈時寫進 results，專員只讀得到自己的） */
function resultOf(sid, s, qs, a, rows) {
  let choiceN = 0, choiceOk = 0, textGot = 0, textMax = 0;
  const items = qs.map((q) => {
    const r = rows.find((x) => x.qid === q.qid) || {}, max = qMax(q), got = r2(rowScore(r));
    if (q.type === 'A' || q.type === 'B') { choiceN++; if (r.choice && r.choice === q.answer) choiceOk++; }
    if (q.type === 'G') { choiceN++; if (r.subN && r.subOk === r.subN) choiceOk++; }
    if (isTextQ(q.type)) { textMax += (q.points || {}).text || 0; textGot += textScore(r) || 0; }
    const opt = (id) => { const o = (q.options || []).find((x) => x.id === id); return o ? o.text : null; };
    const subs = q.type === 'G' ? (q.group || []).map((x) => { const mine = (r.subs || {})[x.id] || '', key = (q.subAnswers || {})[x.id]; return { id: x.id, text: x.text, mine: optText(x, mine), correct: optText(x, key), ok: !!mine && mine === key }; }) : null;
    return Object.assign({ qid: q.qid, seq: q.seq, type: q.type, max, got, prompt: q.prompt || null, point: q.point || null, myChoice: opt(r.choice), myText: r.text || '', correct: opt(q.answer),
      choiceOk: q.type === 'G' ? !!r.subN && r.subOk === r.subN : r.choice ? r.choice === q.answer : false, explanation: q.explanation || null, modelAnswer: q.type === 'C' ? q.modelAnswer || null : null, comment: r.teacherComment || '' },
      subs ? { subs, subOk: r.subOk || 0, subN: r.subN || subs.length } : {});
  });
  return { sessionId: sid, email: a.id, title: s.title, score: r2(items.reduce((t, x) => t + x.got, 0)), total: r2(items.reduce((t, x) => t + x.max, 0)), choiceOk, choiceN,
    textGot: r2(textGot), textMax: r2(textMax), timeUsed: a.submittedAt - a.startedAt, submittedAt: a.submittedAt, startedAt: a.startedAt, autoSubmitted: !!a.autoSubmitted,
    review: items.filter((x) => x.got < x.max - 1e-9), all: items.map((x) => ({ seq: x.seq, got: x.got, max: x.max, qid: x.qid, point: x.point })), releasedAt: now() };
}
/** 題庫得分率：發佈時把這場的「每題得分率」加進題庫索引；重新發佈時先扣掉上次加的 */
function bankStatOps(s, qs, rows) {
  const cur = {};
  qs.forEach((q) => {
    const mine = rows.filter((r) => r.qid === q.qid), m = qMax(q); if (!m || !mine.length) return;
    cur[q.qid] = { sum: r2(mine.reduce((t, r) => t + rowScore(r) / m, 0)), n: mine.length };
  });
  return cur;
}
async function applyBankStats(sid, prev, cur) {
  const idx = await bankRows(), upd = {};
  new Set([...Object.keys(prev || {}), ...Object.keys(cur || {})]).forEach((q) => {
    if (!idx[q]) return;
    const p = (prev || {})[q] || { sum: 0, n: 0 }, c = (cur || {})[q] || { sum: 0, n: 0 };
    upd['items.' + q + '.rateSum'] = r2((idx[q].rateSum || 0) - p.sum + c.sum);
    upd['items.' + q + '.rateN'] = Math.max(0, (idx[q].rateN || 0) - p.n + c.n);
  });
  return Object.keys(upd).length ? [{ op: 'update', path: 'meta/bankIndex', data: upd }] : [];
}
/** 已發佈的測驗改分數時：重寫成績與題庫得分率 */
async function republish(sid) {
  const { s, qs, atts, g } = await gradingData(sid);
  if (!s.released) return;
  const rows = answerRows(qs, atts, g), cur = bankStatOps(s, qs, rows);
  const ops = atts.filter((a) => a.submittedAt).map((a) => ({ op: 'set', path: 'results/' + resultId(sid, a.id), data: resultOf(sid, s, qs, a, rows.filter((r) => r.email === a.id)) }));
  ops.push(...(await applyBankStats(sid, s.bankStats, cur)), { op: 'update', path: 'sessions/' + sid, data: { bankStats: cur } });
  await S.batch(ops);
}
function requireClosed(s) { const st = sessionState(s, now()); if (st === 'open' || st === 'scheduled') fail('測驗尚未結束，請等結束時間到或在場次頁「提前結束測驗」 / The quiz has not ended yet'); }

const M5 = {
  t_grading: async (b) => {
    await needTeacher();
    const [sid] = await sessionDoc(b.sessionId);
    const { s, qs, atts, g } = await gradingData(sid), t = now();
    return { serverNow: t, session: Object.assign(sessionOut(sid, s, t), { released: !!s.released }), threshold: await settingValue('confidenceThreshold', 0.7),
      questions: qs, answers: answerRows(qs, atts, g),
      attempts: atts.map((a) => ({ email: a.id, startedAt: a.startedAt, submittedAt: a.submittedAt || null, autoSubmitted: !!a.autoSubmitted, score: null })), command: '批改 ' + sid };
  },

  /** 講師確認分數（score = null 取消確認，改回 AI 分數）與評語；記錄是誰、什麼時候確認的 */
  t_setScore: async (b) => {
    const m = await needTeacher();
    const [sid] = await sessionDoc(b.sessionId);
    const [email, qid] = parseAid(b.aid);
    const key = (await S.get('sessions/' + sid + '/paper/key')) || {};
    const q = (key.questions || []).find((x) => x.qid === qid) || fail('找不到題目 / Question not found: ' + qid);
    const g = (await S.get('sessions/' + sid + '/grades/' + email)) || {};
    const cur = Object.assign({}, (g.teacher || {})[qid]);
    if (b.score !== undefined) {
      if (b.score === null || b.score === '') cur.score = null;
      else {
        if (!isTextQ(q.type)) fail('只有 B / C 題可以調整文字分數 / Only B / C answers have a text score');
        const max = (q.points || {}).text || 0, sc = Number(b.score);
        if (!(sc >= 0 && sc <= max + 1e-9)) fail('分數需介於 0–' + max + ' / Score must be 0–' + max);
        cur.score = r2(sc);
      }
    }
    if (b.comment !== undefined) cur.comment = String(b.comment || '').slice(0, 1000);
    Object.assign(cur, { by: m.email, at: now() });
    await S.set('sessions/' + sid + '/grades/' + email, { teacher: { [qid]: cur } }, true);
    await republish(sid);
    const d = await gradingData(sid);
    return { answer: answerRows(d.qs, d.atts, d.g).find((r) => r.aid === b.aid) };
  },

  /** 清除某題「講師還沒確認」的 AI 分數，再傳一次「批改」指令就會依新的批改原則重新評分 */
  t_resetAi: async (b) => {
    await needTeacher();
    const [sid] = await sessionDoc(b.sessionId);
    const d = await gradingData(sid);
    if (d.s.released) fail('成績已公布，請先取消公布 / Withdraw the results first');
    const pick = answerRows(d.qs, d.atts, d.g).filter((r) => (!b.qid || r.qid === b.qid) && r.teacherScore === null && ((d.g[r.email] || {}).ai || {})[r.qid]);
    const by = {}; pick.forEach((r) => { (by[r.email] = by[r.email] || {})['ai.' + r.qid] = S.deleteField(); });
    const ops = Object.entries(by).map(([e, data]) => ({ op: 'update', path: 'sessions/' + sid + '/grades/' + e, data }));
    if (ops.length) await S.batch(ops);
    return { cleared: pick.length, command: '批改 ' + sid };
  },

  /** 一次接受某題所有「未確認且非低信心」的 AI 分數 */
  t_acceptAll: async (b) => {
    const m = await needTeacher();
    const [sid] = await sessionDoc(b.sessionId);
    const th = await settingValue('confidenceThreshold', 0.7);
    const d = await gradingData(sid), t = now();
    const pick = answerRows(d.qs, d.atts, d.g).filter((r) => r.qid === b.qid && r.teacherScore === null && r.aiScore !== null && r.aiConfidence >= th);
    const ops = pick.map((r) => ({ op: 'set', path: 'sessions/' + sid + '/grades/' + r.email, merge: true,
      data: { teacher: { [r.qid]: { score: r.aiScore, comment: r.teacherComment || '', by: m.email, at: t } } } }));
    if (ops.length) await S.batch(ops);
    await republish(sid);
    const d2 = await gradingData(sid);
    return { accepted: ops.length, answers: answerRows(d2.qs, d2.atts, d2.g).filter((r) => r.qid === b.qid) };
  },

  /** 發佈 / 取消發佈成績：文字答案都要有分數（AI 或講師）；未確認的使用 AI 分數 */
  t_release: async (b) => {
    const m = await needTeacher();
    const [sid] = await sessionDoc(b.sessionId);
    const { s, qs, atts, g } = await gradingData(sid);
    const done = atts.filter((a) => a.submittedAt);
    if (b.release === false) {
      const ops = done.map((a) => ({ op: 'del', path: 'results/' + resultId(sid, a.id) }));
      ops.push(...(await applyBankStats(sid, s.bankStats, {})), { op: 'update', path: 'sessions/' + sid, data: { released: false, archived: false, bankStats: {} } },
        { op: 'update', path: 'meta/sessionIndex', data: { ['items.' + sid + '.released']: false, ['items.' + sid + '.archived']: false } });
      await S.batch(ops);
      await ntRelease(sid, null);
      return { released: false };
    }
    requireClosed(s);
    const rows = answerRows(qs, atts, g);
    const text = rows.filter((r) => isTextQ((qs.find((q) => q.qid === r.qid) || {}).type));
    const missing = text.filter((r) => textScore(r) === null).length;
    if (missing) fail('還有 ' + missing + ' 筆文字答案沒有分數，請先在 SeaTalk 傳「批改 ' + sid + '」或手動給分 / ' + missing + ' answers have no score yet');
    const cur = bankStatOps(s, qs, rows), t = now();
    const ops = done.map((a) => ({ op: 'set', path: 'results/' + resultId(sid, a.id), data: resultOf(sid, s, qs, a, rows.filter((r) => r.email === a.id)) }));
    const scores = Object.fromEntries(ops.map((o) => [o.data.email, o.data.score]));
    ops.push(...(await applyBankStats(sid, s.bankStats, cur)), { op: 'update', path: 'sessions/' + sid, data: { released: true, releasedAt: t, releasedBy: m.email, bankStats: cur } },
      { op: 'update', path: 'meta/sessionIndex', data: { ['items.' + sid + '.released']: true } });
    await S.batch(ops);
    return { released: true, nt: await ntRelease(sid, ntRes(s, scores), t), unconfirmed: text.filter((r) => r.teacherScore === null).length };
  },

  /** 專員：成績公布後查看自己的分數與錯題 */
  s_result: async (b) => {
    const m = await whoAmI();
    const [sid, s] = await sessionDoc(b.sessionId); requireAssigned(s, m);
    if (!s.released) fail('成績尚未公布 / Results have not been released yet');
    const r = await S.get('results/' + resultId(sid, m.email)).catch(() => null) || fail('沒有你的成績紀錄 / No result found');
    return Object.assign({}, r, { session: sessionOut(sid, s, now()) });
  },

  /** 延長結束時間（也可重新開放已提前結束的測驗） */
  t_extendSession: async (b) => {
    await needTeacher();
    const [sid, s] = await sessionDoc(b.sessionId), endAt = Number(b.endAt);
    if (s.released) fail('成績已公布，不能延長 / Results already released');
    if (!(endAt > now() && endAt > s.startAt)) fail('新的結束時間需晚於現在 / New end time must be in the future');
    await S.batch([{ op: 'update', path: 'sessions/' + sid, data: { endAt: S.ts(endAt), ended: false } },
      { op: 'update', path: 'meta/sessionIndex', data: { ['items.' + sid + '.endAt']: endAt, ['items.' + sid + '.ended']: false } }]);
    return { session: sessionOut(sid, Object.assign({}, s, { endAt, ended: false }), now()) };
  },

  /** 退回作答：原本的作答與分數搬到 returned 保存，專員可以在測驗開放期間重新作答 */
  t_returnAttempt: async (b) => {
    const m = await needRetake();
    const [sid, s] = await sessionDoc(b.sessionId), email = String(b.email || '').trim().toLowerCase();
    if (!String(b.reason || '').trim()) fail('請填退回原因 / A reason is required');
    const a = await S.get('sessions/' + sid + '/attempts/' + email) || fail('這位專員還沒有作答紀錄 / No attempt to return');
    if (s.released) fail('成績已公布，請先取消公布 / Withdraw the results first');
    const g = await S.get('sessions/' + sid + '/grades/' + email), t = now();
    await S.batch([
      { op: 'set', path: 'sessions/' + sid + '/returned/' + email + '_' + t, data: { email, attempt: a, grades: g || null, reason: String(b.reason || '').slice(0, 200), by: m.email, at: t } },
      { op: 'update', path: 'sessions/' + sid, data: { retakeLog: ((s.retakeLog || []).concat({ email, by: m.email, at: t, reason: String(b.reason || '').trim().slice(0, 200) })).slice(-200) } },
      { op: 'del', path: 'sessions/' + sid + '/attempts/' + email }, { op: 'del', path: 'sessions/' + sid + '/grades/' + email }]);
    const open = sessionState(s, t) === 'open';
    return { returned: email, sessionOpen: open, hint: open ? '' : '測驗已結束，專員無法重新作答；請延長結束時間 / The quiz is closed: extend it so the agent can retake it' };
  },
};
Object.assign(ACTIONS, M5);

// ───────── 歷史成績（M6）：分數一律即時計算（講師確認優先，否則 AI 分數），未發佈的測驗也看得到 ─────────
/** 一場測驗的成績摘要（與 V1 sessionResults_ 相同格式） */
function sessionResults(sid, s, qs, atts, g, line) {
  const t = now(), rows = answerRows(qs, atts, g);
  const out = (s.assignees || []).map((email) => {
    const a = atts.find((x) => x.id === email), st = attemptOut(s, a, t);
    if (st.status !== 'submitted') return { email, status: st.status, score: null, wrong: [] };
    const per = qs.map((q) => { const r = rows.find((x) => x.email === email && x.qid === q.qid) || {}; return { q, got: r2(rowScore(r)), max: qMax(q) }; });
    const score = r2(per.reduce((n, x) => n + x.got, 0));
    return { email, status: 'submitted', score, total: r2(per.reduce((n, x) => n + x.max, 0)), coaching: score < line, autoSubmitted: st.autoSubmitted, startedAt: st.startedAt, submittedAt: st.submittedAt,
      wrong: per.filter((x) => x.got < x.max - 1e-9).map((x) => ({ seq: x.q.seq, partial: x.got > 0, point: x.q.point || null })) };
  });
  const done = out.filter((r) => r.status === 'submitted'), scores = done.map((r) => r.score).sort((a, b) => a - b);
  const qstats = qs.map((q) => {
    const got = rows.filter((r) => r.qid === q.qid && done.some((d) => d.email === r.email)).map((r) => rowScore(r) / (qMax(q) || 1));
    return { qid: q.qid, seq: q.seq, type: q.type, point: q.point || null, rate: got.length ? r2(got.reduce((n, x) => n + x, 0) / got.length) : null };
  });
  const mid = scores.length % 2 ? scores[(scores.length - 1) / 2] : (scores[scores.length / 2 - 1] + scores[scores.length / 2]) / 2;
  out.forEach((r) => { r.retakes = retakesOf(s, r.email); });      // 退回重考紀錄（誰、何時、原因）
  return { session: Object.assign(sessionOut(sid, s, t), { released: !!s.released, parentSession: s.parentSession || '' }), coachLine: line, rows: out, questions: qstats,
    stats: { assigned: out.length, submitted: done.length, auto: done.filter((r) => r.autoSubmitted).length, coaching: done.filter((r) => r.coaching).length,
      avg: scores.length ? r2(scores.reduce((n, x) => n + x, 0) / scores.length) : null, median: scores.length ? r2(mid) : null,
      max: scores.length ? scores[scores.length - 1] : null, min: scores.length ? scores[0] : null } };
}
const coachLine = async () => Math.round((await settingValue('coachingThreshold', 0.7)) * 100);
async function resultsOf(sid) { const { s, qs, atts, g } = await gradingData(sid); return sessionResults(sid, s, qs, atts, g, await coachLine()); }

const M6 = {
  /** 成績首頁：各場次摘要 + 各專員摘要（尚未開始的測驗不列） */
  t_resultsIndex: async () => {
    await needReader();
    const items = ((await S.get('meta/sessionIndex')) || {}).items || {}, t = now(), line = await coachLine();
    const ids = Object.keys(items).filter((id) => sessionState(items[id], t) !== 'scheduled').sort();
    const list = await Promise.all(ids.map(async (id) => { const { s, qs, atts, g } = await gradingData(id); return sessionResults(id, s, qs, atts, g, line); }));
    const agents = {};
    list.forEach((r) => r.rows.filter((x) => x.status === 'submitted').forEach((x) => {
      const a = agents[x.email] || (agents[x.email] = { email: x.email, taken: 0, total: 0, coaching: 0, last: null });
      a.taken++; a.total += x.score; if (x.coaching) a.coaching++;
      if (!a.last || x.submittedAt > a.last.submittedAt) a.last = { sessionId: r.session.sessionId, title: r.session.title, score: x.score, submittedAt: x.submittedAt };
    }));
    return { coachLine: line, sessions: list.map((r) => Object.assign({}, r.session, r.stats)).reverse(),
      agents: Object.values(agents).map((a) => ({ email: a.email, taken: a.taken, avg: r2(a.total / a.taken), coaching: a.coaching, last: a.last })).sort((a, b) => a.avg - b.avg),
      // 依專員匯出用：所有作答列（含錯題）
      rows: list.flatMap((r) => r.rows.map((x) => Object.assign({ sessionId: r.session.sessionId, title: r.session.title, startAt: r.session.startAt, state: r.session.state }, x))) };
  },

  t_results: async (b) => { await needReader(); const [sid] = await sessionDoc(b.sessionId); return resultsOf(sid); },

  /** 某位專員的歷次成績與錯誤重點 */
  t_agentHistory: async (b) => {
    await needReader();
    const email = String(b.email || '').trim().toLowerCase();
    const rows = await S.query('sessions', 'assignees', 'array-contains', email), line = await coachLine();
    const items = await Promise.all(rows.map(async (s) => { const { qs, atts, g } = await gradingData(s.id); const r = sessionResults(s.id, s, qs, atts, g, line); return { session: r.session, row: r.rows.find((x) => x.email === email) }; }));
    return { email, coachLine: line, items: items.sort((x, y) => x.session.startAt - y.session.startAt) };
  },

  /** 某位專員在某場測驗的作答明細 */
  t_attemptDetail: async (b) => {
    await needReader();
    const [sid] = await sessionDoc(b.sessionId), email = String(b.email || '').trim().toLowerCase();
    const { s, qs, atts, g } = await gradingData(sid), t = now();
    return { session: sessionOut(sid, s, t), email, attempt: attemptOut(s, atts.find((a) => a.id === email), t), questions: qs,
      answers: answerRows(qs, atts, g).filter((r) => r.email === email) };
  },

  /** 補考：沿用原測驗的試卷快照與配分，建立新的場次（新的連結） */
  t_createMakeup: async (b) => {
    const m = await needTeacher();
    const [pid, p] = await sessionDoc(b.sessionId);
    const assignees = validEmails(b.assignees);
    const startAt = Number(b.startAt), endAt = Number(b.endAt), minutes = Number(b.minutes || p.minutes);
    if (!(startAt > 0 && endAt > startAt && endAt > now())) fail('時間設定有誤 / Check the start and end time');
    if (!(minutes >= 1 && minutes <= 300)) fail('作答時間需介於 1–300 分鐘 / Duration must be 1–300 minutes');
    const [pub, key] = await Promise.all([S.get('sessions/' + pid + '/paper/public'), S.get('sessions/' + pid + '/paper/key')]);
    const sid = 'E' + String(await S.nextIds('E', 1)).padStart(3, '0'), t = now();
    const title = { zh: String(b.titleZh || (p.title.zh + '（補考）')).trim(), en: String(b.titleEn || (p.title.en + ' (Makeup)')).trim() };
    const sess = { title, startAt: S.ts(startAt), endAt: S.ts(endAt), minutes, graceMin: p.graceMin || GRACE_MIN, assignees, qids: p.qids || [], questionCount: p.questionCount || (p.qids || []).length,
      topicId: p.topicId || '', parentSession: pid, ended: false, released: false, createdBy: m.email, createdAt: t };
    const seen = await seenMap(assignees);
    const ops = [{ op: 'set', path: 'sessions/' + sid, data: sess }, { op: 'set', path: 'sessions/' + sid + '/paper/public', data: pub || { questions: [] } },
      { op: 'set', path: 'sessions/' + sid + '/paper/key', data: key || { questions: [] } },
      { op: 'set', path: 'meta/sessionIndex', merge: true, data: { items: { [sid]: Object.assign(indexOfSession(Object.assign({}, sess, { startAt, endAt })), { parentSession: pid }) } } }];
    assignees.forEach((e) => ops.push({ op: 'set', path: 'seen/' + e, data: { qids: [...new Set([...seen[e], ...(p.qids || [])])], updatedAt: t } }));
    await S.batch(ops);
    return { sessionId: sid };
  },
};
Object.assign(ACTIONS, M6);

// ───────── 刪除（管理員）：清掉測試題目與測試測驗 ─────────
const M8 = {
  /** 刪除題庫題目：已發佈的測驗用的是試卷快照，成績與歷史不受影響；草稿上的原題可以再入庫 */
  tw_bankDelete: async (b) => {
    await needDelete('bankQ');
    const ids = [...new Set((b.qids || []).map((x) => String(x).trim().toUpperCase()).filter(Boolean))];
    if (!ids.length) fail('請選擇題目 / Select questions');
    const docs = await Promise.all(ids.map((q) => S.get('bank/' + q)));
    const miss = ids.filter((q, i) => !docs[i]);
    if (miss.length) fail('找不到題庫題目 / Not found: ' + miss.join(', '));
    const ops = ids.map((q) => ({ op: 'del', path: 'bank/' + q }));
    const upd = {}; ids.forEach((q) => { upd['items.' + q] = S.deleteField(); });
    ops.push({ op: 'update', path: 'meta/bankIndex', data: upd });
    await S.batch(ops);
    return { deleted: ids };
  },

  /** 刪除測驗：場次、試卷、作答、分數、退回紀錄、公布的成績一起刪；題庫使用次數、得分率、「做過」紀錄一併扣回 */
  tw_deleteSession: async (b) => {
    await needDelete('session');
    const [sid, s] = await sessionDoc(b.sessionId);
    const kids = await Promise.all(['attempts', 'grades', 'returned'].map((c) => S.list('sessions/' + sid + '/' + c).catch(() => [])));
    const ops = [];
    kids[0].forEach((a) => { ops.push({ op: 'del', path: 'sessions/' + sid + '/attempts/' + a.id }, { op: 'del', path: 'results/' + resultId(sid, a.id) }); });
    kids[1].forEach((g) => ops.push({ op: 'del', path: 'sessions/' + sid + '/grades/' + g.id }));
    kids[2].forEach((r) => ops.push({ op: 'del', path: 'sessions/' + sid + '/returned/' + r.id }));
    ops.push({ op: 'del', path: 'sessions/' + sid + '/paper/public' }, { op: 'del', path: 'sessions/' + sid + '/paper/key' }, { op: 'del', path: 'sessions/' + sid },
      { op: 'update', path: 'meta/sessionIndex', data: { ['items.' + sid]: S.deleteField() } });
    // 題庫統計：得分率扣回這場加的；使用次數 -1；「做過」只移除其他測驗沒有用到的題目
    ops.push(...(await applyBankStats(sid, s.bankStats, {})));
    const idx = await bankRows(), qids = s.qids || [], t = now(), upd = {};
    qids.forEach((q) => { if (idx[q]) upd['items.' + q + '.used'] = Math.max(0, (idx[q].used || 0) - 1); });
    const seenDrop = {};
    await Promise.all((s.assignees || []).map(async (e) => {
      const others = (await S.query('sessions', 'assignees', 'array-contains', e)).filter((x) => x.id !== sid);
      const still = new Set(others.flatMap((x) => x.qids || []));
      const d = await S.get('seen/' + e).catch(() => null), had = new Set((d && d.qids) || []);
      const drop = qids.filter((q) => had.has(q) && !still.has(q));
      if (drop.length) { ops.push({ op: 'set', path: 'seen/' + e, data: { qids: [...had].filter((q) => !drop.includes(q)), updatedAt: t } }); drop.forEach((q) => { seenDrop[q] = (seenDrop[q] || 0) + 1; }); }
    }));
    Object.entries(seenDrop).forEach(([q, n]) => { if (idx[q]) upd['items.' + q + '.seenN'] = Math.max(0, (idx[q].seenN || 0) - n); });
    if (Object.keys(upd).length) ops.push({ op: 'update', path: 'meta/bankIndex', data: upd });
    await S.batch(ops);
    await ntDrop(sid);
    return { deleted: sid };
  },
};
Object.assign(ACTIONS, M8);

// ───────── V1 資料搬移：Apps Script exportForV2() 匯出的 JSON → V2 ─────────
// 編號一律重新配發（題庫 Q、範例 S、測驗 E），避免與 V2 測試資料重複；原編號記在 v1Id。
// 只能匯入一次（settings/v1import 記錄對照表）；dryRun 只檢查不寫入。
const V1_KEEP = ['id', 'qid', 'seq', 'reviewed', 'warnings', 'bankedAs', '_m'];
const blankV = (v) => v === '' || v === null || v === undefined;
function v1Question(q, dms) {
  const o = JSON.parse(JSON.stringify(q || {})); V1_KEEP.forEach((k) => delete o[k]);
  return normalizeReason(o, dms);
}
const M7 = {
  tw_importV1: async (b) => {
    const m = await needAdmin();
    const d = b.data || fail('沒有資料 / No data');
    if (d.format !== 'rrqp-v1-export') fail('這不是 V1 匯出檔（請用 exportForV2 產生） / Not a V1 export file');
    const done = await S.get('settings/v1import');
    if (done && !b.force) fail(done.status === 'done' ? 'V1 資料已在 ' + new Date(done.at).toLocaleString() + ' 匯入過（' + (done.by || '') + '），不能重複匯入 / Already imported'
      : '上次的 V1 匯入沒有完成（' + new Date(done.startedAt || 0).toLocaleString() + '），請先確認資料狀況再處理 / A previous import did not finish');
    const [dms, topics, tags, bankIdx] = await Promise.all([loadDms(), S.list('topics'), S.list('tags'), bankRows()]);
    const tv = {}; topics.forEach((t) => { tv[t.id] = t.criteriaVersion; });
    const warn = [], t = now();
    const bank = d.bank || [], samples = d.samples || [], sessions = (d.sessions || []).slice().sort((x, y) => String(x.sessionId).localeCompare(String(y.sessionId), 'en', { numeric: true }));
    const missingTopics = [...new Set([...bank, ...samples, ...sessions].map((x) => x.topicId || 'agreement').filter((id) => !tv[id]))];
    if (missingTopics.length) fail('V2 沒有這些主題，請先建立或匯入主題 / Missing topics: ' + missingTopics.join(', '));

    // 編號（dryRun 不配發，用 ? 表示）
    const alloc = async (kind, n, pad) => {
      if (!n) return () => '';
      if (b.dryRun) return (i) => kind + '?' + (i + 1);
      const first = await S.nextIds(kind, n);
      return (i) => kind + String(first + i).padStart(pad, '0');
    };
    const qId = await alloc('Q', bank.length, 4), sId = await alloc('S', samples.length, 3), eId = await alloc('E', sessions.length, 3);
    const qMap = {}, sMap = {}, eMap = {};
    bank.forEach((r, i) => { qMap[r.qid] = qId(i); });
    samples.forEach((r, i) => { sMap[r.sampleId] = sId(i); });
    sessions.forEach((r, i) => { eMap[r.sessionId] = eId(i); });
    const ops = [];

    // 標籤：V2 沒有的才新增（不覆蓋）
    const haveTag = new Set(tags.map((x) => x.id));
    const newTags = (d.tags || []).filter((x) => x.tagId && !haveTag.has(x.tagId) && tv[x.topicId || 'agreement']);
    newTags.forEach((x) => ops.push({ op: 'set', path: 'tags/' + x.tagId, data: { topicId: x.topicId || 'agreement', name: x.name, desc: x.desc || '', active: x.active !== false, updatedAt: t, updatedBy: m.email, v1: true } }));

    // 題庫
    const idx = {}, bankDocs = {};
    let outdated = 0;
    bank.forEach((r) => {
      const qid = qMap[r.qid], q = v1Question(r.question, dms);
      delete q.points; delete q.criteriaVersion;
      const chk = checkQuestion(q, dms);
      if (chk.errors.length) warn.push(r.qid + ' → ' + qid + '：' + chk.errors.slice(0, 2).join('; '));
      if (tv[r.topicId] !== r.criteriaVersion) outdated++;
      const doc = { topicId: r.topicId || 'agreement', type: r.type || q.type, tags: q.tags || r.tags || [], answer: q.answer || '', pointZh: (q.point && q.point.zh) || r.pointZh || '',
        criteriaVersion: r.criteriaVersion || '', status: r.status === 'retired' ? 'retired' : 'active', sourceDraft: 'V1' + (r.sourceDraft ? ':' + r.sourceDraft : ''), sourceQid: '',
        addedBy: r.addedBy || m.email, addedAt: r.addedAt || t, updatedAt: r.updatedAt || t, version: r.version || 1, question: q, v1Id: r.qid, importedAt: t };
      bankDocs[qid] = doc;
      idx[qid] = Object.assign(bankIndexRow(doc), { used: 0, seenN: 0, rateSum: 0, rateN: 0 });
    });

    // 範例：判斷重點以 V1 欄位為準（V1 可能只改了欄位沒改題目）
    const sIdx = {};
    samples.forEach((r) => {
      const id = sMap[r.sampleId], q = v1Question(r.question, dms); delete q.points; delete q.criteriaVersion;
      let enPending = enPendingAfter(null, q, []);
      if (r.pointZh && (!q.point || q.point.zh !== r.pointZh)) { q.point = { zh: r.pointZh, en: (q.point && q.point.en) || '' }; if (!enPending.includes('point')) enPending.push('point'); }
      const st = ['pending', 'active', 'rejected', 'inactive'].includes(r.status) ? r.status : 'pending';
      const doc = Object.assign({ topicId: r.topicId || 'agreement', tags: r.tags || [], changeHint: r.changeHint || '', status: st, source: 'v1', approvedBy: r.approvedBy || '',
        question: q, requestId: '', reviewNote: r.reviewNote || '', suggest: r.suggest || null, createdAt: r.updatedAt || t, updatedAt: r.updatedAt || t, enPending, rev: 0, v1Id: r.sampleId, importedAt: t },
        judgementOf(q));
      if (st === 'active' && enPending.length) warn.push(r.sampleId + ' → ' + id + '：已核准但有 ' + enPending.length + ' 個英文欄位待翻譯（傳「處理 ' + id + '」補齊）');
      ops.push({ op: 'set', path: 'samples/' + id, data: doc });
      sIdx[id] = indexRow(doc, null);
    });

    // 測驗
    const settings = ((await S.get('settings/app')) || {}).values || {};
    const graceMin = Number((settings.autoSubmitGraceMin || {}).value) || GRACE_MIN;
    const allEmails = [...new Set(sessions.flatMap((s) => s.assignees || []))];
    const seen = b.dryRun ? Object.fromEntries(allEmails.map((e) => [e, new Set()])) : await seenMap(allEmails);
    const seenAdd = {}, seenBy = {};
    const eIdx = {}, released = [];
    let nAtt = 0, notClosed = [];
    sessions.forEach((s) => {
      const sid = eMap[s.sessionId];
      const qs = (s.questions || []).slice().sort((a, b2) => a.seq - b2.seq);
      const key = qs.map((x, i) => {
        const qid = qMap[x.qid] || x.qid, j = v1Question(x.question, dms);
        return Object.assign(j, { qid, seq: x.seq || i + 1, points: (x.question || {}).points || pointsOf(j.type, qs.length), criteriaVersion: (x.question || {}).criteriaVersion || '' });
      });
      const qidMap = {}; qs.forEach((x, i) => { qidMap[x.qid] = key[i].qid; });
      const pub = key.map((q) => { const o = { qid: q.qid, seq: q.seq }; AGENT_FIELDS.forEach((f) => { if (q[f] !== undefined) o[f] = q[f]; }); return o; });
      const ids = key.map((q) => q.qid), assignees = (s.assignees || []).filter((e) => EMAIL_RE.test(e));
      const startAt = s.startAt || s.createdAt || t, endAt = s.endAt || startAt;
      if (!s.released && !s.ended && endAt > t) notClosed.push(s.sessionId + ' → ' + sid);
      const sess = { title: { zh: (s.title && s.title.zh) || s.sessionId, en: (s.title && s.title.en) || s.sessionId }, startAt: S.ts(startAt), endAt: S.ts(endAt), minutes: s.minutes || 30, graceMin,
        assignees, qids: ids, questionCount: ids.length, topicId: s.topicId || 'agreement', ended: !!s.ended, released: !!s.released, createdBy: s.createdBy || m.email, createdAt: s.createdAt || t,
        parentSession: s.parentSession ? (eMap[s.parentSession] || '') : '', v1Id: s.sessionId, importedAt: t };
      if (s.released) Object.assign(sess, { releasedAt: t, releasedBy: m.email, archived: true });   // V1 已公布成績的測驗直接封存
      ops.push({ op: 'set', path: 'sessions/' + sid, data: sess },
        { op: 'set', path: 'sessions/' + sid + '/paper/public', data: { questions: pub } },
        { op: 'set', path: 'sessions/' + sid + '/paper/key', data: { questions: key } });
      eIdx[sid] = Object.assign(indexOfSession(Object.assign({}, sess, { startAt, endAt })), { v1Id: s.sessionId });
      if (s.released) released.push(sid);
      // 作答與分數
      const ans = s.answers || [];
      (s.attempts || []).forEach((a) => {
        if (!a.email || !a.startedAt) return;
        nAtt++;
        const mine = ans.filter((x) => x.email === a.email), answers = {}, ai = {}, teacher = {};
        mine.forEach((x) => {
          const qid = qidMap[x.qid]; if (!qid) return;
          answers[qid] = { choice: String(x.choice || '').slice(0, 10), text: String(x.text || '').slice(0, 3000) };
          if (!blankV(x.aiScore)) ai[qid] = { score: r2(x.aiScore), confidence: blankV(x.aiConfidence) ? 1 : r2(x.aiConfidence), reason: String(x.aiReason || '').slice(0, 500), at: t };
          if (!blankV(x.teacherScore) || x.teacherComment) teacher[qid] = { score: blankV(x.teacherScore) ? null : r2(x.teacherScore), comment: String(x.teacherComment || '').slice(0, 1000), by: 'V1', at: t };
        });
        ops.push({ op: 'set', path: 'sessions/' + sid + '/attempts/' + a.email, data: { email: a.email, startedAt: S.ts(a.startedAt), submittedAt: a.submittedAt ? S.ts(a.submittedAt) : null, answers, autoSubmitted: !!a.autoSubmitted } });
        if (Object.keys(ai).length || Object.keys(teacher).length) ops.push({ op: 'set', path: 'sessions/' + sid + '/grades/' + a.email, data: { ai, teacher } });
      });
      // 題庫使用次數、誰做過（以指派計）
      ids.forEach((q) => { if (idx[q]) idx[q].used++; });
      assignees.forEach((e) => {
        (seenAdd[e] = seenAdd[e] || new Set()); ids.forEach((q) => { seenAdd[e].add(q); if (idx[q]) (seenBy[q] = seenBy[q] || new Set()).add(e); });
      });
    });
    Object.entries(seenBy).forEach(([q, set]) => { idx[q].seenN = set.size; });
    Object.entries(bankDocs).forEach(([qid, doc]) => ops.push({ op: 'set', path: 'bank/' + qid, data: doc }));
    Object.entries(seenAdd).forEach(([e, set]) => ops.push({ op: 'set', path: 'seen/' + e, data: { qids: [...new Set([...(seen[e] || []), ...set])], updatedAt: t } }));
    if (Object.keys(idx).length) ops.push({ op: 'set', path: 'meta/bankIndex', merge: true, data: { items: idx } });
    if (Object.keys(sIdx).length) ops.push({ op: 'set', path: 'meta/sampleIndex', merge: true, data: { items: sIdx } });
    if (Object.keys(eIdx).length) ops.push({ op: 'set', path: 'meta/sessionIndex', merge: true, data: { items: eIdx } });

    const summary = { tags: newTags.length, bank: bank.length, samples: samples.length, sessions: sessions.length, attempts: nAtt, released: released.length,
      outdated, notClosed, warnings: warn, exportedAt: d.exportedAt || null, existingBank: Object.keys(bankIdx).length,
      map: { bank: qMap, samples: sMap, sessions: eMap } };
    if (b.dryRun) return Object.assign({ dryRun: true }, summary);

    await S.set('settings/v1import', { at: 0, startedAt: t, by: m.email, status: 'running', map: summary.map });
    await S.batch(ops);
    for (const sid of released) await republish(sid);      // 已公布成績的測驗：寫入專員看得到的成績、題庫得分率
    await S.set('settings/v1import', { at: now(), by: m.email, status: 'done', counts: { tags: summary.tags, bank: summary.bank, samples: summary.samples, sessions: summary.sessions, attempts: nAtt, released: released.length },
      map: summary.map, warnings: warn.slice(0, 200), exportedAt: d.exportedAt || null });
    return summary;
  },
};
Object.assign(ACTIONS, M7);

// ═════════════════════════════════════════════════════════════
// V3：DMS 考題 — 案件（申請匯入、編輯、核准、補充資訊圖片）
//   v3caseRequests/{CRxxxx}  講師申請（排程讀取，處理完寫入案件）
//   v3cases/{Cxxx}           案件；body = 案件 JSON 字串（表格是二維陣列，Firestore 不能直接存）
//   v3cases/{Cxxx}/private/raw  Return ID、前幾次申退 RID、買賣家帳號（只有 TW 講師）
//   meta/v3CaseIndex         案件清單（items.Cxxx）
//   v3images/{Ixxxx}＋chunks/{n}  補充資訊圖片（原檔拆段存，維持畫質）
// ═════════════════════════════════════════════════════════════
const IMG_CHUNK = 900000;          // 圖片每段字元數（Firestore 單一文件上限 1MB）
const CASE_PRIVATE = ['rid', 'accounts'];
/** 存檔前整理案件內容：Return ID、帳號只存在 private；英文另存在 tx 欄位（排程寫），不放 body */
function caseClean(x) {
  const c = JSON.parse(JSON.stringify(x || {}));
  const meta = c.meta || (c.meta = {});
  CASE_PRIVATE.forEach((k) => delete meta[k]);
  (c.prev || []).forEach((p) => delete p.rid);
  if (c.i18n) delete c.i18n.tx;
  return c;
}
// 案件清單（meta/v3CaseIndex）上次寫入的內容與時間（2026-12-10）：只記這次打開網頁之後寫的，重新整理就重來
const IDX_LAST = {};
const IDX_EVERY = 10 * 60000;
const caseReqOut = (r) => ({ requestId: r.id, returnId: r.returnId || '', prevIds: r.prevIds || [], note: r.note || '', status: r.status || 'queued',
  cutoffAt: r.cutoffAt || null, noCutoff: !!r.noCutoff,
  reason: r.reason || '', caseId: r.caseId || '', requestedBy: r.requestedBy || '', requestedAt: r.requestedAt || 0, updatedAt: r.updatedAt || 0 });

/** 核准前檢查：errors 擋核准；warns 只提醒（洩漏結果的內容由編輯畫面另外列出） */
function caseCheck(c, title) {
  const errors = [], warns = [];
  if (!String(title || '').trim()) errors.push('請填寫案件標題');
  const meta = (c && c.meta) || {};
  if (!(meta.groups || []).length) errors.push('請選擇組別');
  if (!(meta.topics || []).length) errors.push('請選擇主題');
  const mods = (c && c.modules) || [];
  const qs = mods.filter((m) => m.type === 'mc' || m.type === 'short' || m.type === 'sop');
  if (!qs.length) errors.push('還沒有作答題（選擇題、簡答題或 SOP 路徑）');
  // 2026-11-21：SOP 路徑題組可以作答了（第 2 步）；自動批改還沒做（第 3 步），交卷後先由講師人工給分
  if (mods.some((m) => m.type === 'sop')) warns.push('SOP 路徑題的自動批改還沒做，交卷後請講師人工給分');
  let no = 0;
  mods.forEach((m) => {
    if (m.type === 'note' && !String(m.text || '').trim()) warns.push('有一個空白的情境說明');
    if (m.type === 'image' && !(m.images || []).length) warns.push('有一個沒有圖片的補充資訊');
    if (m.type !== 'mc' && m.type !== 'short' && m.type !== 'sop') return;
    const p = `第 ${++no} 題`;
    if (m.type === 'sop') {
      if (!m.taskbot || !m.start) errors.push(p + '（SOP 路徑）還沒選 SOP 或起點');
      else if (!(m.answer || []).length) errors.push(p + '（SOP 路徑）還沒走標準答案');
      if (!(Number(m.points) > 0)) errors.push(p + '配分要大於 0%');
      return;
    }
    if (!String(m.q || '').trim()) errors.push(p + '沒有題目');
    if (!(Number(m.points) > 0)) errors.push(p + '配分要大於 0%');
    if (m.type === 'mc') {
      const opts = m.options || [];
      if (opts.length < 2) errors.push(p + '至少要 2 個選項');
      if (opts.some((o) => !String(o || '').trim())) errors.push(p + '有空白選項');
      const k = mcKey(m);
      if (!k.length || k.some((x) => !Number.isInteger(x) || x < 0 || x >= opts.length)) errors.push(p + '沒有設定正解');
    }
    if (m.type === 'short' && !String(m.standard || '').trim()) errors.push(p + '沒有標準答案（AI 預評分依據）');
  });
  // 題目配分是「佔本案件的百分比」，加起來要 100（案件在整份試卷佔幾分，組卷發佈時再設定）
  const pct = qs.reduce((t, m) => t + (Number(m.points) || 0), 0);
  if (qs.length && Math.abs(pct - 100) > 0.01) errors.push(`作答題的配分加起來要 100%（目前 ${Math.round(pct * 100) / 100}%）`);
  return { errors, warns };
}
const caseStats = (c) => {
  const qs = ((c && c.modules) || []).filter((m) => m.type === 'mc' || m.type === 'short' || m.type === 'sop');
  return { questions: qs.length, points: qs.reduce((s, m) => s + (Number(m.points) || 0), 0) };
};

const CASES = {
  /** 案件清單（講師）；TW 講師另外帶出 Return ID（從申請紀錄對照） */
  /** 選項範本（主題設定裡的）：DMS 考題的選擇題可以套用（2026-11-23） */
  /**
   * 題目範本（2026-11-24 Chris）：常用的固定題目，中英文一次設定好；套用到案件後題目、選項的英文直接用範本的（不經過翻譯、英文對照標「範本」），
   * 改了文字就改走翻譯。選擇題的選項可以選一組選項範本（積木，範本跟著選項範本變）或自己寫。不含正解、詳解。
   * qTemplates/{id}：{ type: 'mc'|'short', q: {zh, en}, optSet: '', options: [{ text: {zh, en} }], updatedAt, updatedBy }
   * 套用到案件時複製一份（案件存 qEn、optionsEn、qTpl、optSet），之後範本或選項範本改了，已套用的題目不會跟著變。
   */
  c_qTemplates: async () => {
    await needTW();
    const [rows, sets] = await Promise.all([S.list('qTemplates'), S.list('optionSets')]);
    return { templates: rows.map((x) => qTplOut(x, sets)).sort((a, b) => (a.type === b.type ? String(a.q.zh).localeCompare(String(b.q.zh), 'zh-Hant') : a.type === 'mc' ? -1 : 1)) };
  },
  tw_saveQTemplate: async (b) => {
    const m = await needTW();
    const type = b.type === 'short' ? 'short' : 'mc';
    const q = { zh: String((b.q || {}).zh || '').trim(), en: String((b.q || {}).en || '').trim() };
    if (!q.zh || !q.en) fail('題目需要中英文 / The question needs both languages');
    if (q.zh.length > 500 || q.en.length > 1000) fail('題目太長 / Question is too long');
    let optSet = '', options = [];
    if (type === 'mc') {
      optSet = String(b.optSet || '');
      if (optSet) { if (!(await S.get('optionSets/' + optSet))) fail('找不到選項範本 / Option set not found'); }
      else {
        options = (b.options || []).map((o) => ({ text: { zh: String((o.text || {}).zh || '').trim(), en: String((o.text || {}).en || '').trim() } }));
        if (options.length < 2) fail('至少需要 2 個選項 / At least 2 options');
        if (options.length > 10) fail('最多 10 個選項 / At most 10 options');
        if (options.some((o) => !o.text.zh || !o.text.en)) fail('每個選項都要有中英文 / Every option needs both languages');
      }
    }
    const all = await S.list('qTemplates');
    let id = b.tplId && all.some((x) => x.id === b.tplId) ? b.tplId : '';
    while (!id || (!b.tplId && all.some((x) => x.id === id))) id = 'QT' + String(await S.nextIds('QT', 1)).padStart(3, '0');      // 流水號；萬一撞到既有的就再拿下一號
    if (all.some((x) => x.id !== id && x.type === type && (x.q || {}).zh === q.zh)) fail('已經有一樣題目的範本 / A template with the same question already exists');
    await S.set('qTemplates/' + id, { type, q, optSet, options, updatedAt: now(), updatedBy: m.email });
    return { tplId: id, template: qTplOut(Object.assign({ id }, { type, q, optSet, options }), await S.list('optionSets')) };
  },
  tw_deleteQTemplate: async (b) => {
    await needTW();
    await S.del('qTemplates/' + b.tplId);
    return { deleted: b.tplId };
  },
  c_optionSets: async () => {
    await needTW();
    return { sets: (await S.list('optionSets')).map((x) => ({ setId: x.id, name: x.name || {}, options: x.options || [] })) };
  },
  c_list: async () => {
    const m = await needTeacher();
    const [idx, sopIdx] = await Promise.all([S.get('meta/v3CaseIndex'), S.get('meta/v3SopIndex').catch(() => null)]);
    const items = (idx && idx.items) || {};
    // SOP 調整檢查（2026-11-27）：舊案件的清單還沒有 sops（用到的 SOP 版本），TW 講師打開清單時補一次
    const noSops = Object.keys(items).filter((id) => !items[id].sops);
    if (noSops.length && m.role === 'tw') {
      const up = {};
      await Promise.all(noSops.map(async (id) => {
        const d = await S.get('v3cases/' + id).catch(() => null);
        if (!d) return;
        let body = {};
        try { body = JSON.parse(d.body || '{}'); } catch (_) { /* 壞掉的內容當作沒有 SOP */ }
        items[id].sops = up['items.' + id + '.sops'] = caseSopFlows(body);
      }));
      if (Object.keys(up).length) await S.update('meta/v3CaseIndex', up).catch(() => {});
    }
    const live = (sopIdx && sopIdx.items) || {};
    const sopStale = (sops) => Object.keys(sops || {}).filter((tb) => live[tb] && live[tb].live !== false && live[tb].flowId && live[tb].flowId !== sops[tb]);
    const rid = {};
    if (m.role === 'tw') (await S.list('v3caseRequests').catch(() => [])).forEach((r) => { if (r.caseId) rid[r.caseId] = r.returnId; });
    // 複製出來的案件沒有申請紀錄：Return ID 從原案件找；原案件已刪除就讀複本自己的原始資訊
    if (m.role === 'tw') await Promise.all(Object.keys(items).filter((id) => items[id].copyOf && !rid[id]).map(async (id) => {
      rid[id] = rid[items[id].copyOf] || ((await S.get('v3cases/' + id + '/private/raw').catch(() => null)) || {}).rid || '';
    }));
    const cases = Object.keys(items).map((id) => Object.assign({ caseId: id, title: '', status: 'pending', usage: 'practice', twOnly: true, tx: '', txMissed: 0, txUn: 0, questions: 0, points: 0, notes: 0, groups: [], topics: [], tags: [] },
      items[id], { returnId: rid[id] || '', sopStale: sopStale(items[id].sops) })).sort((a, b) => b.caseId.localeCompare(a.caseId));
    const [topics, tags, groups] = await Promise.all([S.list('topics'), S.list('tags'), loadGroups()]);
    return { cases, canEdit: m.role === 'tw', canDelete: !!m.can.case, groups,
      topics: topics.map(topicOut).filter((x) => x.usage.includes('case')), tags: tags.map(tagOut) };
  },

  /** 申請匯入：一筆 Return ID＋前幾次申退的 Return ID（選填）＋給排程的備註 */
  c_request: async (b) => {
    const m = await needTW();
    const rid = String(b.returnId || '').trim();
    if (!/^\d{6,20}$/.test(rid)) fail('Return ID 格式錯誤（只能是數字） / Invalid Return ID');
    const prev = [...new Set(String(b.prevIds || '').split(/[\s,，、]+/).map((x) => x.trim()).filter(Boolean))].filter((x) => x !== rid);
    const bad = prev.filter((x) => !/^\d{6,20}$/.test(x));
    if (bad.length) fail('前幾次申退的 Return ID 格式錯誤 / Invalid previous Return ID: ' + bad.join(', '));
    if (prev.length > 5) fail('前幾次申退最多 5 筆 / At most 5 previous Return IDs');
    const cutoffAt = b.cutoffAt ? Number(b.cutoffAt) : null;
    if (cutoffAt !== null && !(cutoffAt > 1.5e12 && cutoffAt < now() + 864e5)) fail('判斷時點不正確（不能是未來時間） / Invalid cutoff');
    if (cutoffAt === null && !b.noCutoff) fail('沒有填判斷時點；若確定使用完整資料，請勾選「不截斷」 / Missing cutoff');
    const open = (await S.list('v3caseRequests')).filter((r) => ['queued', 'processing', 'done'].includes(r.status) && String(r.returnId) === rid);
    if (open.length) fail(`這個 Return ID 已經申請過（${open[0].id}${open[0].caseId ? ' → ' + open[0].caseId : ''}） / Already requested`);
    const n = await S.nextIds('CR', 1), id = 'CR' + String(n).padStart(4, '0'), t = now();
    await S.set('v3caseRequests/' + id, { requestedBy: m.email, requestedAt: t, returnId: rid, prevIds: prev, note: String(b.note || '').slice(0, 500),
      status: 'queued', reason: '', caseId: '', updatedAt: t, cutoffAt, noCutoff: cutoffAt === null });
    return { requestId: id };
  },
  c_listRequests: async () => {
    await needTW();
    return { requests: (await S.list('v3caseRequests')).map(caseReqOut).sort((a, b) => b.requestId.localeCompare(a.requestId)) };
  },
  c_cancelRequest: async (b) => {
    await needTW();
    const r = await S.get('v3caseRequests/' + b.requestId) || fail('找不到申請 / Request not found');
    if (!['queued', 'failed'].includes(r.status)) fail('只能取消「等待中」或「失敗」的申請 / Only queued or failed requests can be cancelled');
    await S.update('v3caseRequests/' + b.requestId, { status: 'cancelled', updatedAt: now() });
    return { requestId: b.requestId };
  },
  c_retryRequest: async (b) => {
    await needTW();
    const r = await S.get('v3caseRequests/' + b.requestId) || fail('找不到申請 / Request not found');
    const stuck = r.status === 'processing' && now() - (r.updatedAt || 0) > STUCK_MIN * 60000;
    if (!['failed', 'cancelled'].includes(r.status) && !stuck) fail('只能重試失敗、已取消，或處理中超過 ' + STUCK_MIN + ' 分鐘的申請 / Only failed, cancelled or stuck requests can be retried');
    await S.update('v3caseRequests/' + b.requestId, { status: 'queued', reason: '', updatedAt: now() });
    return { requestId: b.requestId };
  },
  c_deleteRequest: async (b) => {
    await needDelete('request');
    const r = await S.get('v3caseRequests/' + b.requestId) || fail('找不到申請 / Request not found');
    if (!['queued', 'failed', 'cancelled'].includes(r.status)) fail('已完成的申請連著案件，請刪除案件 / Delete the case instead');
    await S.del('v3caseRequests/' + b.requestId);
    return { requestId: b.requestId };
  },

  /** 讀取案件（講師）；TW 講師另外讀原始資訊（Return ID、帳號） */
  c_get: async (b) => {
    const m = await needTeacher();
    const d = await S.get('v3cases/' + b.caseId) || fail('找不到案件 / Case not found: ' + b.caseId);
    const priv = m.role === 'tw' ? await S.get('v3cases/' + b.caseId + '/private/raw').catch(() => null) : null;
    let body;
    try { body = JSON.parse(d.body || '{}'); } catch (_) { fail('案件內容損壞，無法讀取 / Case data is corrupted'); }
    const mt = txMap(d), tch = new Set(caseTeacherTexts(body));
    body.i18n = Object.assign({}, body.i18n, { tx: Object.assign({}, (body.i18n || {}).tx, txEnOf(d)) });
    // 英文對照：mt＝講師的字的機器翻譯（人工修改時顯示原本機器翻的）、edit＝確認／人工修改紀錄
    return { caseId: b.caseId, status: d.status || 'pending', title: d.title || '', rev: d.rev || 0, version: body.version || '',
      tx: { state: d.txState || '', missed: d.txMissed || [], at: d.txAt || 0, rev: d.txRev || 0,
        mt: Object.fromEntries(Object.entries(mt).filter(([k]) => tch.has(k))), edit: txEditMap(d), un: txUnOf(body, d) },
      notes: d.importNotes || [], requestId: d.requestId || '', createdAt: d.createdAt || 0, updatedAt: d.updatedAt || 0, updatedBy: d.updatedBy || '',
      approvedBy: d.approvedBy || '', copyOf: d.copyOf || '', case: body, private: priv || {}, canEdit: m.role === 'tw', canDelete: !!m.can.case,
      // 改動紀錄（2026-12-10）：有沒有存過匯入原樣、每位講師的實際編輯秒數、第一次編輯時間（存檔時要帶回來）
      hasOrig: !!d.origAt, editSec: d.editSec || {}, editFirst: d.editFirst || 0, txSec: d.txSec || {},
      groups: await loadGroups(), topics: (await S.list('topics')).map(topicOut).filter((x) => x.usage.includes('case')), tags: (await S.list('tags')).map(tagOut) };
  },

  /** 儲存（TW 講師）：rev 不同代表別人改過，不覆蓋；已上架的案件要先下架才能改
   *  2026-12-10 省讀寫：
   *  - 存檔不再先讀案件（每次省 1 次讀取）。rev 只能 +1、已上架不能被存檔改回未上架，改由 firestore.rules 檢查，
   *    被擋下來（permission-denied）就是別人剛改過或已經上架。
   *  - 案件清單（meta/v3CaseIndex）只在清單上看得到的欄位變了、或距離上次寫入超過 10 分鐘才更新（每次省 1 次寫入）。
   *  改動紀錄（2026-12-10，只有管理員看得到）：
   *  - 第一次存檔時，把打開時的內容（＝匯入原樣，複製的案件＝複製當下）存到 editOrig/{caseId}，之後上架時比對。
   *  - 講師實際編輯的秒數（cases.js 算，兩次動作間隔超過 5 分鐘不算）跟著存檔寫進案件的 editSec，不另外寫。 */
  c_save: async (b) => {
    const m = await needTW();
    const path = 'v3cases/' + b.caseId;
    // 2026-11-23 Chris：已上架的案件不能直接改，要先「下架修改」（避免改到一半被拿去組卷）
    if (b.status === 'approved') fail('已上架的案件不能直接修改，請先按「下架修改」 / Unlist the case before editing');
    const c = caseClean(b.case);
    const meta = c.meta;
    const title = String(b.title || '').trim().slice(0, 120);
    const chk = caseCheck(c, title);
    const status = 'pending';                          // 已上架的不能存檔，所以存檔後一定是未上架
    const t = now(), rev = (b.rev || 0) + 1, body = JSON.stringify(c);
    if (body.length > 950000) fail('案件內容太大，無法儲存（請刪掉部分訊息或欄位） / Case is too large');
    const st = caseStats(c), txState = txNext(meta, status);       // 核准後又修改：TW＋BPO 的案件重新排翻譯
    const data = { body, title, status, rev, txState, updatedAt: t, updatedBy: m.email };
    // 改動紀錄：實際編輯秒數（每位講師分開記）、第一次編輯時間
    const editSec = Object.assign({}, b.editSec);
    if (Number(b.addSec) > 0) { editSec[m.email] = Math.round((Number(editSec[m.email]) || 0) + Number(b.addSec)); data.editSec = editSec; }
    // 2026-12-10b：第一次記錄時也記下當時的版本號（editRev0），存檔次數＝上架時版本號－起點，不會把這個功能上線前的存檔算進去
    if (!b.editFirst) { data.editFirst = t; data.editRev0 = b.rev || 0; }
    // 改動紀錄：原樣（kind：import 匯入／copy 複製／relist 下架後／partial 這個功能上線前就改過）。
    // 先單獨寫，失敗（例如規則還沒發布）不影響存檔，下次存檔再試
    if (b.orig) {
      try {
        await S.set('editOrig/' + b.caseId, { body: JSON.stringify(caseClean(b.orig)), rev: b.rev || 0, kind: b.origKind || 'import', at: t, by: m.email });
        data.origAt = t;
      } catch (e) { console.warn('editOrig', e); }
    }
    const ops = [{ op: 'update', path, data }];
    // 案件清單：只有清單上看得到的欄位變了、或超過 10 分鐘才寫（清單的「最後修改」時間最多慢 10 分鐘）
    const row = { title, status, tx: txState, usage: meta.usage || 'practice', twOnly: meta.twOnly !== false, questions: st.questions, points: st.points,
      groups: meta.groups || [], topics: meta.topics || [], tags: meta.tags || [], sops: caseSopFlows(c), updatedBy: m.email };
    const sig = JSON.stringify(row), last = IDX_LAST[b.caseId];
    const idx = !last || last.sig !== sig || t - last.at > IDX_EVERY;
    if (idx) {
      const up = {};
      Object.keys(row).forEach((k) => { up['items.' + b.caseId + '.' + k] = row[k]; });
      up['items.' + b.caseId + '.updatedAt'] = t;
      ops.push({ op: 'update', path: 'meta/v3CaseIndex', data: up });
    }
    try { await S.batch(ops); }
    catch (e) {
      if (/permission-denied/.test(String(e && e.code))) fail('這個案件剛被別的講師修改，或已經上架，請重新整理後再改 / Someone else just saved or listed this case. Reload first.');
      throw e;
    }
    if (idx) IDX_LAST[b.caseId] = { sig, at: t };
    return { rev, status, txState, check: chk, demoted: false, editSec, editFirst: data.editFirst || b.editFirst, hasOrig: !!(data.origAt || !b.orig) };
  },

  c_approve: async (b) => {
    const m = await needTW();
    const path = 'v3cases/' + b.caseId;
    const cur = await S.get(path) || fail('找不到案件 / Case not found');
    if ((cur.rev || 0) !== (b.rev || 0)) fail('案件有更新，請重新整理後再上架 / Reload first');
    const body = JSON.parse(cur.body || '{}'), chk = caseCheck(body, cur.title);
    if (chk.errors.length) fail('還不能上架：' + chk.errors.join('；'));
    const t = now(), txState = txOnList(body, cur), txUn = txUnOf(body, cur);
    // 改動紀錄（2026-12-10b）：最後一個動作到按上架之間的實際編輯秒數，跟上架一起寫
    const addSec = Math.round(Number(b.addSec) || 0), editSec = Object.assign({}, cur.editSec);
    if (addSec > 0) editSec[m.email] = (Number(editSec[m.email]) || 0) + addSec;
    await S.batch([
      { op: 'update', path, data: Object.assign({ status: 'approved', approvedBy: m.email, approvedAt: t, updatedAt: t, txState }, addSec > 0 ? { editSec } : {}) },
      { op: 'update', path: 'meta/v3CaseIndex', data: { ['items.' + b.caseId + '.status']: 'approved', ['items.' + b.caseId + '.approvedBy']: m.email,
        ['items.' + b.caseId + '.tx']: txState, ['items.' + b.caseId + '.txUn']: txUn, ['items.' + b.caseId + '.updatedAt']: t } },
    ]);
    delete IDX_LAST[b.caseId];
    // 改動紀錄（2026-12-10）：和匯入原樣比對，存到 editLogs（只有管理員讀得到）。失敗不影響上架
    try { await editLogSave(b.caseId, Object.assign({}, cur, { editSec }), body, m.email, t); } catch (e) { console.warn('editLog', e); }
    return { status: 'approved', txState, txUn, editSec };
  },
  /**
   * SOP 調整檢查：「改用新版」（2026-11-27）。講師端用新版重走過標準路線、確認路線相同才會呼叫；
   * 只換這一題的 SOP 版本與節點快照，題目和答案不變，所以已上架的案件也能直接改（不用下架）。
   */
  c_sopUpgrade: async (b) => {
    const m = await needTW();
    const path = 'v3cases/' + b.caseId;
    const cur = await S.get(path) || fail('找不到案件 / Case not found');
    if ((cur.rev || 0) !== (b.rev || 0)) fail(`${cur.updatedBy || '別的講師'} 剛修改過這個案件，請重新整理 / Someone else just saved this case. Reload first.`);
    const body = JSON.parse(cur.body || '{}');
    const md = (body.modules || []).find((x) => x.id === b.modId && x.type === 'sop') || fail('找不到這一題 / Question not found');
    const x = b.mod || {};
    if (!x.flows || typeof x.flows !== 'object' || !x.snap || typeof x.snap !== 'object') fail('資料不完整 / Missing data');
    Object.assign(md, { flows: x.flows, snap: x.snap, flowId: String(x.flowId || md.flowId || ''), version: String(x.version || ''), sopName: String(x.sopName || md.sopName || '') });
    const t = now(), rev = (cur.rev || 0) + 1, out = JSON.stringify(body);
    if (out.length > 950000) fail('案件內容太大，無法儲存 / Case is too large');
    await S.batch([
      { op: 'update', path, data: { body: out, rev, updatedAt: t, updatedBy: m.email } },
      { op: 'update', path: 'meta/v3CaseIndex', data: { ['items.' + b.caseId + '.sops']: caseSopFlows(body), ['items.' + b.caseId + '.updatedAt']: t, ['items.' + b.caseId + '.updatedBy']: m.email } },
    ]);
    return { rev };
  },
  c_unapprove: async (b) => {          // 下架修改：從可用題庫拿掉；已發佈的測驗用的是發佈當下的考卷，不受影響
    await needTW();
    const path = 'v3cases/' + b.caseId;
    const cur = await S.get(path) || fail('找不到案件 / Case not found');
    const t = now(), tx = txNext(JSON.parse(cur.body || '{}').meta, 'pending');    // TW＋BPO：上架後再判斷要不要翻
    await S.batch([
      { op: 'update', path, data: { status: 'pending', approvedBy: '', updatedAt: t, txState: tx } },
      { op: 'update', path: 'meta/v3CaseIndex', data: { ['items.' + b.caseId + '.status']: 'pending', ['items.' + b.caseId + '.approvedBy']: '', ['items.' + b.caseId + '.tx']: tx,
        ['items.' + b.caseId + '.updatedAt']: t } },
    ]);
    delete IDX_LAST[b.caseId];
    return { status: 'pending', txState: tx };
  },

  /**
   * 英文對照（2026-11-24）：確認機器翻譯（k:'ok'）、人工修改（k:'man', en）、取消（k:''，回到機器翻譯／未確認）。
   * 只動 txEdit／txUn，不動案件內容與 rev，所以已上架的案件也能改；已發佈的測驗要重新發佈才會換成新的英文。
   */
  c_txSave: async (b) => {
    const m = await needTW();
    const path = 'v3cases/' + b.caseId;
    const cur = await S.get(path) || fail('找不到案件 / Case not found');
    const body = JSON.parse(cur.body || '{}');
    if ((body.meta || {}).twOnly !== false) fail('這個案件的使用對象是 TW，不用英文 / This case is TW only');
    const tch = new Set(caseTeacherTexts(body)), mt = txMap(cur), ed = txEditMap(cur), t = now();
    const items = Array.isArray(b.items) ? b.items.slice(0, 500) : [];
    if (!items.length) fail('沒有要儲存的句子 / Nothing to save');
    items.forEach((x) => {
      const zh = String((x && x.zh) || '');
      if (!tch.has(zh)) fail('案件內容已經改過，請重新整理 / The case changed, please reload');
      if (x.k === 'man') {
        const en = String(x.en || '').trim();
        if (!en) fail('英文不能空白 / English is required');
        if (en.length > 3000) fail('英文太長（3000 字以內） / English is too long');
        ed[zh] = { k: 'man', en, by: m.email, at: t };
      } else if (x.k === 'ok') {
        if (!mt[zh]) fail('這句還沒有機器翻譯，請直接修改英文 / No machine translation yet');
        ed[zh] = { k: 'ok', en: mt[zh], by: m.email, at: t };
      } else delete ed[zh];
    });
    Object.keys(ed).forEach((zh) => { if (!tch.has(zh)) delete ed[zh]; });     // 中文已經改掉的句子不留
    const doc = Object.assign({}, cur, { txEdit: JSON.stringify(ed) }), un = txUnOf(body, doc);
    // 取消人工修改、但那句沒有機器翻譯（人工修改的句子排程不送翻譯）：已上架的案件重新排翻譯
    const txState = cur.status === 'approved' && cur.txState !== 'queued' && txOnList(body, doc) === 'queued' ? 'queued' : (cur.txState || '');
    // 改動紀錄（2026-12-10d）：講師檢查英文的實際秒數（每位講師分開記），跟著這次存檔寫，不多寫
    const data = { txEdit: doc.txEdit, txState }, txSec = Object.assign({}, cur.txSec);
    const addSec = Math.round(Number(b.addSec) || 0);
    if (addSec > 0) { txSec[m.email] = (Number(txSec[m.email]) || 0) + addSec; data.txSec = txSec; }
    await S.batch([
      { op: 'update', path, data },
      { op: 'update', path: 'meta/v3CaseIndex', data: { ['items.' + b.caseId + '.txUn']: un, ['items.' + b.caseId + '.tx']: txState } },
    ]);
    return { edit: ed, un, en: txEnOf(doc), txState, txSec };
  },

  /**
   * 複製案件：同一筆 DMS 案件做出另一份考題（例如換題目、改情境），新案件待審。
   * 原始資訊（Return ID、帳號）一起複製；補充資訊圖片另存一份，刪掉其中一個案件不會影響另一個。
   */
  c_copy: async (b) => {
    const m = await needTW();
    const src = String(b.caseId || '');
    const [d, priv] = await Promise.all([S.get('v3cases/' + src), S.get('v3cases/' + src + '/private/raw').catch(() => null)]);
    if (!d) fail('找不到案件 / Case not found');
    const body = JSON.parse(d.body || '{}');
    const refs = new Set();
    (body.modules || []).forEach((md) => (md.images || []).forEach((r) => { if (/^v3img:/.test(r)) refs.add(r.slice(6)); }));
    const cid = 'C' + String(await S.nextIds('C', 1)).padStart(3, '0'), t = now();
    // 補充資訊圖片：先另存一份（案件本體最後寫）
    const map = {};
    for (const id of refs) {
      const im = await S.get('v3images/' + id);
      if (!im) fail('補充資訊圖片不見了 / Image missing: ' + id);
      const nid = 'I' + String(await S.nextIds('I', 1)).padStart(5, '0');
      for (let i = 0; i < (im.n || 0); i++) await S.set(`v3images/${nid}/chunks/${i}`, (await S.get(`v3images/${id}/chunks/${i}`)) || { d: '' });
      await S.set('v3images/' + nid, { caseId: cid, mime: im.mime || '', n: im.n || 0, size: im.size || 0, by: m.email, at: t });
      map[id] = nid;
    }
    (body.modules || []).forEach((md) => { if (md.images) md.images = md.images.map((r) => (/^v3img:/.test(r) && map[r.slice(6)] ? 'v3img:' + map[r.slice(6)] : r)); });
    const title = (String(b.title || '').trim() || ((d.title || '') + '（複本）')).slice(0, 120);
    const doc = { status: 'pending', title, body: JSON.stringify(body), rev: 0, requestId: d.requestId || '', copyOf: src, importNotes: d.importNotes || [],
      createdAt: t, updatedAt: t, updatedBy: m.email, approvedBy: '' };
    const meta = body.meta || {}, st = caseStats(body);
    const row = { title, status: 'pending', usage: meta.usage || 'practice', twOnly: meta.twOnly !== false, questions: st.questions, points: st.points,
      notes: (d.importNotes || []).length, groups: meta.groups || [], topics: meta.topics || [], tags: meta.tags || [], copyOf: src,
      requestId: d.requestId || '', createdAt: t, updatedAt: t, updatedBy: m.email, approvedBy: '' };
    await S.batch([
      { op: 'set', path: 'v3cases/' + cid + '/private/raw', data: priv || {} },
      { op: 'set', path: 'v3cases/' + cid, data: doc },
      { op: 'set', path: 'meta/v3CaseIndex', merge: true, data: { items: { [cid]: row } } },
    ]);
    return { caseId: cid };
  },

  /** 刪除案件：連同原始資訊、補充資訊圖片、申請紀錄 */
  c_delete: async (b) => {
    await needDelete('case');
    const id = String(b.caseId || '');
    await S.get('v3cases/' + id) || fail('找不到案件 / Case not found');
    const imgs = await S.query('v3images', 'caseId', '==', id).catch(() => []);
    const ops = [];
    for (const im of imgs) {
      for (let i = 0; i < (im.n || 0); i++) ops.push({ op: 'del', path: `v3images/${im.id}/chunks/${i}` });
      ops.push({ op: 'del', path: 'v3images/' + im.id });
    }
    (await S.query('v3caseRequests', 'caseId', '==', id).catch(() => [])).forEach((r) => ops.push({ op: 'del', path: 'v3caseRequests/' + r.id }));
    ops.push({ op: 'del', path: 'v3cases/' + id + '/private/raw' }, { op: 'del', path: 'v3cases/' + id },
      { op: 'update', path: 'meta/v3CaseIndex', data: { ['items.' + id]: S.deleteField() } });
    await S.batch(ops);
    // 改動紀錄（2026-12-10）：匯入原樣跟著刪；已上架過的改動摘要（editLogs）保留給統計用
    await S.del('editOrig/' + id).catch(() => {});
    return { caseId: id };
  },

  /** 補充資訊圖片：data URL 拆段存，回傳圖片代碼（案件裡記 v3img:Ixxxx） */
  c_imgPut: async (b) => {
    const m = await needTW();
    const url = String(b.dataUrl || '');
    const mt = /^data:(image\/(png|jpeg|gif|webp));base64,/.exec(url);
    if (!mt) fail('只能上傳 PNG、JPG、GIF、WebP 圖片 / Images only');
    if (url.length > 12e6) fail('圖片太大（上限約 8MB） / Image too large');
    const n = await S.nextIds('I', 1), id = 'I' + String(n).padStart(5, '0');
    const parts = [];
    for (let i = 0; i < url.length; i += IMG_CHUNK) parts.push(url.slice(i, i + IMG_CHUNK));
    // 先寫拆段、最後寫圖片本體：中途失敗不會留下讀不到的圖片
    for (let i = 0; i < parts.length; i++) await S.set(`v3images/${id}/chunks/${i}`, { d: parts[i] });
    await S.set('v3images/' + id, { caseId: String(b.caseId || ''), mime: mt[1], n: parts.length, size: url.length, by: m.email, at: now() });
    return { ref: 'v3img:' + id };
  },
  /** SOP 清單（排程 rrqp_sop.py 從 DMS SOP Tool 同步的上線版） */
  c_sopList: async () => {
    await needTeacher();
    const idx = sopIdxKeep(await S.get('meta/v3SopIndex'));
    const items = Object.entries((idx && idx.items) || {}).filter(([, x]) => x.live !== false)
      .map(([tb, x]) => ({ taskbot: tb, name: x.name || '', flowId: x.flowId || '', version: x.version || '', nodes: x.nodes || 0, fetchedAt: x.fetchedAt || '' }))
      .sort((a, b) => (parseInt(a.taskbot.replace(/\D/g, ''), 10) || 0) - (parseInt(b.taskbot.replace(/\D/g, ''), 10) || 0));
    return { items, updatedAt: (idx && idx.updatedAt) || '' };
  },
  /** SOP 路徑圖（2026-11-30）：所有登入的人（講師、TL、專員）都能看上線中的 SOP。清單同 c_sopList，加上名稱給目錄用 */
  m_sopIndex: async () => {
    await needSop();
    const idx = sopIdxKeep(await S.get('meta/v3SopIndex'));
    const items = Object.entries((idx && idx.items) || {}).filter(([, x]) => x.live !== false)
      .map(([tb, x]) => ({ taskbot: tb, name: x.name || '', flowId: x.flowId || '', version: x.version || '', nodes: x.nodes || 0, fetchedAt: x.fetchedAt || '' }));
    return { items, updatedAt: (idx && idx.updatedAt) || '' };
  },
  m_sopGet: async (b) => {
    await needSop();
    const tb = String(b.taskbot || '');
    if (!/^SOP\d+$/.test(tb)) fail('SOP 代號不正確 / Invalid SOP id');
    const sop = await sopFlowGet(tb) || fail('找不到 SOP / SOP not found: ' + tb);   // 版本沒變就用瀏覽器存的（2026-12-09）
    return { sop };
  },
  // ── SOP 路徑圖 第 2 步（2026-11-30）：講義、教學場景、講義備註 ──
  // sopLessons/main：handouts.{H01} = { name, link, order, by, at }；lessons.{L001} = { handout, page, name:{zh,en}, start, stops:[], routeOnly, by, at, updBy, updAt }
  // sopNotes/main：items.{SOP55_Node91} = { kind: 'diff'（講義與 SOP 不同）| 'info'（一般說明）, zh, en, by, at }——備註跟著節點，全圖和每個場景都看得到
  // 有 SOP 路徑圖權限的人都能讀；權限設定「SOP 路徑圖・編輯」勾的身分能改（大家共用同一套講義，不分 TW／BPO）
  m_lessons: async () => {
    await needSop();
    const [l, n] = await Promise.all([S.get('sopLessons/main'), S.get('sopNotes/main')]);
    return { handouts: (l && l.handouts) || {}, lessons: (l && l.lessons) || {}, notes: (n && n.items) || {} };
  },
  l_handoutSave: async (b) => {
    const m = await needSopEdit();
    const name = String(b.name || '').trim().slice(0, 80), link = String(b.link || '').trim().slice(0, 500);
    if (!name) fail('請填講義名稱 / Handout name is required');
    if (link && !/^https?:\/\//i.test(link)) fail('講義連結要用 http(s):// 開頭 / The link must start with http(s)://');
    await lessonDoc();
    let id = String(b.id || '');
    if (!id) id = 'H' + String(await S.nextIds('H', 1)).padStart(2, '0');
    const cur = ((await S.get('sopLessons/main')).handouts || {})[id];
    const order = cur ? cur.order : Date.now();
    await S.update('sopLessons/main', { ['handouts.' + id]: { name, link, order, by: (cur && cur.by) || m.email, at: (cur && cur.at) || now(), updBy: m.email, updAt: now() }, updatedAt: now() });
    return { id };
  },
  /** 講義順序：ids 照新的順序 */
  l_handoutOrder: async (b) => {
    await needSopEdit();
    const d = await S.get('sopLessons/main') || fail('找不到講義 / Handouts not found'), hs = d.handouts || {}, up = { updatedAt: now() };
    (b.ids || []).forEach((id, i) => { if (hs[id]) up['handouts.' + id + '.order'] = i + 1; });
    await S.update('sopLessons/main', up);
    return { ok: true };
  },
  l_handoutDel: async (b) => {
    await needSopEdit();
    const d = await S.get('sopLessons/main') || fail('找不到講義 / Handouts not found'), id = String(b.id || '');
    if (Object.values(d.lessons || {}).some((x) => x.handout === id)) fail('這份講義底下還有教學場景，請先刪除或改到其他講義 / This handout still has lessons');
    await S.update('sopLessons/main', { ['handouts.' + id]: S.deleteField(), updatedAt: now() });
    return { ok: true };
  },
  l_lessonSave: async (b) => {
    const m = await needSopEdit();
    const node = (v) => /^SOP\d+_Node\d+$/.test(String(v || ''));
    const zh = String((b.name && b.name.zh) || '').trim().slice(0, 80), en = String((b.name && b.name.en) || '').trim().slice(0, 120);
    if (!zh) fail('請填場景名稱 / Lesson name is required');
    if (!node(b.start)) fail('請選起點 / Choose a starting node');
    const stops = (b.stops || []).filter(node).slice(0, 50);
    await lessonDoc();
    const d = await S.get('sopLessons/main');
    const hid = String(b.handout || '');
    if (hid && !(d.handouts || {})[hid]) fail('找不到這份講義 / Handout not found');
    let id = String(b.id || '');
    const cur = id ? (d.lessons || {})[id] : null;
    if (id && !cur) fail('找不到這個教學場景 / Lesson not found');
    if (!id) id = 'L' + String(await S.nextIds('L', 1)).padStart(3, '0');
    await S.update('sopLessons/main', { ['lessons.' + id]: { handout: hid, page: String(b.page || '').trim().slice(0, 20), name: { zh, en }, start: b.start, stops, routeOnly: !!b.routeOnly,
      by: cur ? cur.by : m.email, at: cur ? cur.at : now(), updBy: m.email, updAt: now() }, updatedAt: now() });
    return { id };
  },
  l_lessonDel: async (b) => {
    await needSopEdit();
    await S.update('sopLessons/main', { ['lessons.' + String(b.id || '')]: S.deleteField(), updatedAt: now() });
    return { ok: true };
  },
  /** 講義備註：中文沒填＝刪除 */
  n_noteSave: async (b) => {
    const m = await needSopEdit();
    const nid = String(b.node || '');
    if (!/^SOP\d+_Node\d+$/.test(nid)) fail('節點編號不正確 / Invalid node id');
    if (!(await S.get('sopNotes/main'))) await S.set('sopNotes/main', { items: {}, updatedAt: now() });
    const zh = String(b.zh || '').trim().slice(0, 1000), en = String(b.en || '').trim().slice(0, 1500);
    await S.update('sopNotes/main', { ['items.' + nid]: zh ? { kind: b.kind === 'diff' ? 'diff' : 'info', zh, en, by: m.email, at: now() } : S.deleteField(), updatedAt: now() });
    return { ok: true };
  },
  /** 一個 SOP 的完整節點（出題用；專員作答用題目裡的快照） */
  c_sopGet: async (b) => {
    await needTeacher();
    const tb = String(b.taskbot || '');
    if (!/^SOP\d+$/.test(tb)) fail('SOP 代號不正確 / Invalid SOP id');
    const sop = await sopFlowGet(tb) || fail('找不到 SOP / SOP not found: ' + tb);   // 版本沒變就用瀏覽器存的（2026-12-09）
    return { sop };
  },
  c_imgGet: async (b) => {
    await needTeacher();
    const id = String(b.ref || '').replace(/^v3img:/, '');
    const im = await S.get('v3images/' + id) || fail('找不到圖片 / Image not found: ' + id);
    const parts = await Promise.all(Array.from({ length: im.n || 0 }, (_, i) => S.get(`v3images/${id}/chunks/${i}`)));
    if (parts.some((p) => !p)) fail('圖片資料不完整 / Image data incomplete: ' + id);
    return { dataUrl: parts.map((p) => p.d).join('') };
  },
};
Object.assign(ACTIONS, CASES);

// ═════════════════════════════════════════════════════════════
// 改動紀錄（2026-12-10，Chris）：講師從匯入到上架改了哪些地方、實際編輯多久。只有管理員看得到，用來找能在匯入時自動做的調整
//   editOrig/{caseId}   匯入原樣（第一次存檔時存；複製的案件＝複製當下）。講師讀寫，上架時比對用
//   editLogs/{caseId}   上架時的改動摘要（每次上架覆蓋；案件刪了也保留）。只有管理員讀
//   meta/editIndex      統計用的清單（items.Cxxx），一次讀完。只有管理員讀
// 每一筆改動：{ a: 區塊, k: 動作, l: 項目, v: 改成什麼／從哪裡開始, n: 數量 }
// ═════════════════════════════════════════════════════════════
const ED_FROM = { buyer: '買家', seller: '賣家', system: '系統', shopee: '蝦皮', agent: '專員' };
const ED_MOD = { note: '情境說明', image: '補充資訊', mc: '選擇題', short: '簡答題', sop: 'SOP 路徑' };
const ED_SHORT = 40;          // 改值超過這個長度就不記內容，只記「（文字）」

/** 照片影片的數量：任何 type 是 image／video／file 的物件都算一個 */
function edMedia(x) {
  if (Array.isArray(x)) return x.reduce((s, y) => s + edMedia(y), 0);
  if (!x || typeof x !== 'object') return 0;
  const self = ['image', 'video', 'file'].includes(x.type) ? 1 : 0;
  return self + Object.values(x).reduce((s, y) => s + edMedia(y), 0);
}
/** 比對文字用：拿掉照片影片（照片另外算） */
const edText = (x) => JSON.stringify(x === undefined ? null : x, (k, v) => (k === 'media' ? undefined : v));
/** 表格列比對用：隱藏 QC 判決另外算，不算成「改內容」 */
const edRowText = (x) => JSON.stringify(x === undefined ? null : x, (k, v) => (k === 'media' || k === 'hidden' ? undefined : v));

/** 欄位（General Info 等）：用「欄位名稱＋第幾個同名欄位」對起來 */
function edFields(area, of, cf, add) {
  const keyed = (list) => {
    const seen = {}, out = new Map();
    (list || []).forEach((fd) => { const k = fd.k || ''; seen[k] = (seen[k] || 0) + 1; out.set(k + '#' + seen[k], fd); });
    return out;
  };
  const om = keyed(of), cm = keyed(cf);
  om.forEach((x, key) => { if (!cm.has(key)) add(area, '刪除欄位', x.k, 1); });
  cm.forEach((y, key) => {
    const x = om.get(key);
    if (!x) { add(area, '新增欄位', y.k, 1); return; }
    if (!!x.hidden !== !!y.hidden) add(area, y.hidden ? '隱藏' : '取消隱藏', y.k, 1);
    if (edText([x.v, x.lines, x.tags]) !== edText([y.v, y.lines, y.tags])) {
      const plain = typeof x.v === 'string' && typeof y.v === 'string' && x.v.length <= ED_SHORT && y.v.length <= ED_SHORT && !CASE_FREE_TEXT.has(y.k);
      add(area, '改值', y.k, 1, plain ? `${x.v || '（空白）'} → ${y.v || '（空白）'}` : '（文字）');
    }
    add(area, '刪照片影片', y.k, edMedia(x) - edMedia(y));
    if (edText(x.tagColors || []) !== edText(y.tagColors || [])) add(area, '換 tag 顏色', y.k, 1);
  });
}

/** 表格、卡片、Timeline：一列一列比（同樣內容的列算對得上） */
function edRows(area, label, orows, crows, add) {
  orows = orows || []; crows = crows || [];
  const left = new Map();
  orows.forEach((r) => { const s = edRowText(r); left.set(s, (left.get(s) || 0) + 1); });
  let changed = 0;
  crows.forEach((r) => { const s = edRowText(r); if (left.get(s)) left.set(s, left.get(s) - 1); else changed++; });
  add(area, '刪列', label, orows.length - crows.length);
  add(area, '改內容', label, Math.min(changed, crows.length));
  add(area, '刪照片影片', label, edMedia(orows) - edMedia(crows));
}

/** 訊息類（Operation History、Chat History、DRC）：用時間＋發話者對起來；連續刪到最後算「之後全刪」 */
function edMsgs(area, ol, cl, sigOf, textOf, nameOf, editKind, add) {
  ol = ol || []; cl = cl || [];
  const pool = new Map();
  cl.forEach((m, i) => { const s = sigOf(m); if (!pool.has(s)) pool.set(s, []); pool.get(s).push(i); });
  const gone = [], pairs = [];
  ol.forEach((m, i) => { const q = pool.get(sigOf(m)); if (q && q.length) pairs.push([m, cl[q.shift()]]); else gone.push(i); });
  // 從最後一則往回連續被刪掉的＝講師用「之後全刪」設定判斷時點
  let tail = 0;
  while (tail < gone.length && gone[gone.length - 1 - tail] === ol.length - 1 - tail) tail++;
  if (tail) add(area, '之後全刪', '', tail, nameOf(ol[ol.length - tail]));
  const mid = gone.slice(0, gone.length - tail);
  if (mid.length) add(area, '刪除', '', mid.length, [...new Set(mid.map((i) => nameOf(ol[i])))].slice(0, 3).join('、'));
  add(area, '刪照片影片', '', gone.reduce((s, i) => s + edMedia(ol[i]), 0) + pairs.reduce((s, [x, y]) => s + Math.max(0, edMedia(x) - edMedia(y)), 0));
  const edited = pairs.filter(([x, y]) => textOf(x) !== textOf(y));
  add(area, editKind, '', edited.length, [...new Set(edited.map(([, y]) => nameOf(y)))].slice(0, 3).join('、'));
  const hid = pairs.filter(([x, y]) => !x.hidden && y.hidden), shown = pairs.filter(([x, y]) => x.hidden && !y.hidden);
  add(area, '隱藏', '', hid.length, [...new Set(hid.map(([, y]) => nameOf(y)))].slice(0, 3).join('、'));
  add(area, '取消隱藏', '', shown.length, [...new Set(shown.map(([, y]) => nameOf(y)))].slice(0, 3).join('、'));
}

/** 一次申退（本次或前幾次）的 DMS 畫面 */
function edPart(pre, o, c, add) {
  const ob = new Map();
  (o.blocks || []).forEach((b) => ob.set(b.id || b.title, b));
  (c.blocks || []).forEach((b) => {
    const x = ob.get(b.id || b.title) || {}, area = pre + (b.title || b.id || '區塊');
    edFields(area, x.fields, b.fields, add);
    if (x.timeline || b.timeline) edRows(area, 'Timeline', x.timeline, b.timeline, add);
    (b.tables || []).forEach((tb, i) => {
      const xt = (x.tables || [])[i] || {};
      edRows(area, tb.title || '表格', xt.rows, tb.rows, add);
      const qcHid = (rows) => (rows || []).reduce((s, r) => s + r.filter((cell) => cell && cell.qc && cell.qc.hidden).length, 0);
      add(area, '隱藏', 'QC 判決', qcHid(tb.rows) - qcHid(xt.rows));
    });
    (b.cards || []).forEach((cd, i) => edRows(area, cd.title || '卡片', ((x.cards || [])[i] || {}).rows, cd.rows, add));
  });
  const opName = (n) => (n ? n.action || '' : '');
  edMsgs(pre + 'Operation History', o.ops, c.ops, (n) => n.time + '|' + n.action, (n) => edText(n.kv), opName, '改內容', add);
  const msgSig = (m) => [m.from, m.time, m.type, m.src || m.url || ''].join('|');
  const who = (m) => (m ? ED_FROM[m.from] || m.from || '' : '');
  edMsgs(pre + 'Chat History', o.chat, c.chat, msgSig, (m) => m.text || '', who, '改文字', add);
  const od = o.drc || {}, cd = c.drc || {};
  edMsgs(pre + 'DRC 買家', od.buyer, cd.buyer, msgSig, (m) => m.text || '', who, '改文字', add);
  edMsgs(pre + 'DRC 賣家', od.seller, cd.seller, msgSig, (m) => m.text || '', who, '改文字', add);
}

/** 匯入原樣 o 和上架版本 c 的差異：一筆一種改動 */
function caseDiff(o, c) {
  const out = [];
  const add = (a, k, l, n, v) => { if (n > 0) out.push({ a, k, l: String(l || ''), v: String(v || ''), n }); };
  edPart('', o, c, add);
  (c.prev || []).forEach((p, i) => edPart(`前幾次申退 ${i + 1}・`, (o.prev || [])[i] || {}, p, add));
  // 題目（匯入時只有一個空白的情境說明）
  const cm = c.modules || [], om = o.modules || [];
  const cnt = (list, f) => list.filter(f).length;
  Object.keys(ED_MOD).filter((tp) => tp !== 'note').forEach((tp) => add('題目', '新增', ED_MOD[tp], cnt(cm, (x) => x.type === tp) - cnt(om, (x) => x.type === tp)));
  add('題目', '填寫', '情境說明', cnt(cm, (x) => x.type === 'note' && String(x.text || '').trim()) - cnt(om, (x) => x.type === 'note' && String(x.text || '').trim()));
  // 2026-12-11：範本、圖片也要和原樣比，只算這次增加的（原本算整個案件，會把上線前就做好的也算進去）
  add('題目', '套用範本', '題目範本', cnt(cm, (x) => x.qTpl) - cnt(om, (x) => x.qTpl));
  const imgs = (list) => list.reduce((s, x) => s + (x.type === 'image' ? (x.images || []).length : 0), 0);
  add('題目', '上傳', '補充資訊圖片', imgs(cm) - imgs(om));
  // 設定（不算改動，統計時看大家都選什麼）
  const meta = c.meta || {}, mask = meta.mask || {};
  add('設定', '選擇', '用途', 1, meta.usage === 'exam' ? '考試' : '練習');
  add('設定', '選擇', '使用對象', 1, meta.twOnly !== false ? '只限 TW' : 'TW＋BPO');
  add('設定', '選擇', '遮蔽編號', 1, mask.id !== false ? '遮蔽' : '不遮蔽');
  add('設定', '選擇', '遮蔽帳號', 1, mask.account !== false ? '遮蔽' : '不遮蔽');
  return out;
}
// 統計清單裡一筆改動寫成一行字（Firestore 不能存陣列裡的陣列）：區塊|動作|項目|值|數量
const edKey = (x) => [x.a, x.k, x.l, x.v].map((s) => String(s).replace(/\|/g, '／')).join('|') + '|' + x.n;

/** 上架時：讀匯入原樣（1 次讀取），寫改動摘要＋統計清單（2 次寫入） */
async function editLogSave(id, cur, body, email, t) {
  const o = await S.get('editOrig/' + id).catch(() => null);
  let orig = null;
  try { orig = o ? JSON.parse(o.body || '{}') : null; } catch (_) { orig = null; }
  const changes = orig ? caseDiff(orig, body) : [];
  const meta = body.meta || {};
  const editSec = cur.editSec || {};
  // 存檔次數的起點（2026-12-10b）：有原樣＝存原樣時的版本號；沒有原樣＝第一次記錄編輯時的版本號；都沒有＝不知道（null，畫面顯示 -）
  const base = o ? o.rev || 0 : cur.editRev0 != null ? cur.editRev0 : null;
  const saves = base == null ? null : Math.max(0, (cur.rev || 0) - base);
  // 原樣的種類：import 匯入／copy 複製／relist 下架後／partial 這個功能上線前就改過；12-10a 存的原樣沒有 kind，用版本號判斷
  const kind = !orig ? '' : o.kind || (o.rev ? 'partial' : cur.copyOf ? 'copy' : 'import');
  const log = { caseId: id, title: cur.title || '', approvedBy: email, approvedAt: t, importAt: cur.createdAt || 0, firstEditAt: cur.editFirst || 0,
    editSec, saves, hasOrig: !!orig, origKind: kind, origRev: o ? o.rev || 0 : 0, copyOf: cur.copyOf || '', groups: meta.groups || [], topics: meta.topics || [], changes };
  const row = { title: cur.title || '', at: t, by: email, ed: editSec, saves, ok: kind || 'none', copyOf: cur.copyOf || '',
    groups: meta.groups || [], k: changes.map(edKey) };
  await S.batch([
    { op: 'set', path: 'editLogs/' + id, data: log },
    { op: 'set', path: 'meta/editIndex', merge: true, data: { items: { [id]: row } } },
  ]);
}

const EDITS = {
  /** 改動紀錄清單（管理員）：1 次讀取 */
  e_index: async () => {
    await needAdmin();
    const d = await S.get('meta/editIndex');
    return { items: (d && d.items) || {} };
  },
  /**
   * 英文檢查（2026-12-10d）：講師關閉「英文對照」視窗、而且這次有改過時呼叫，寫 1 次（meta/editIndex 的 items.Cxxx.tx，不讀）。
   * 英文是上架後排程才翻，所以不在上架時的改動摘要裡。句數由網頁端算（和視窗上的狀態一樣）：
   * ok＝確認沿用機器翻譯、man＝人工修改、un＝還沒確認、none＝沒有英文；sec＝每位講師檢查英文的實際秒數（含這次還沒送出的）
   */
  e_txLog: async (b) => {
    const m = await needTW();
    const id = String(b.caseId || '');
    if (!id) fail('沒有案件 / No case');
    const n = (k) => Math.max(0, Math.round(Number((b.count || {})[k]) || 0));
    const sec = {};
    Object.entries(b.txSec || {}).forEach(([w, x]) => { if (Number(x) > 0) sec[w] = Math.round(Number(x)); });
    const tx = { ok: n('ok'), man: n('man'), un: n('un'), none: n('none'), sec, at: now(), by: m.email };
    await S.set('meta/editIndex', { items: { [id]: { title: String(b.title || '').slice(0, 120), tx } } }, true);
    return { ok: true };
  },
  /** 一個案件的改動摘要（管理員）：1 次讀取 */
  e_get: async (b) => {
    await needAdmin();
    return { log: await S.get('editLogs/' + String(b.caseId || '')) || fail('這個案件還沒有改動紀錄 / No edit log') };
  },
};
Object.assign(ACTIONS, EDITS);

// ═════════════════════════════════════════════════════════════
// V3：DMS 考題測驗 — v3sessions/{X001}
//   paper/public  專員版案件（已套用隱藏、遮蔽，沒有 Return ID、正解）；開始時間後指派的專員讀得到
//   paper/key     正解、標準答案、詳解、配分（講師；練習交卷後或公布後，指派的專員也讀得到，由規則把關）
//   images/{Ixxxxx}＋chunks  補充資訊圖片（發佈時從 v3images 複製一份）
//   attempts/{email}  作答：answers＝{案件序: {mc, short}}；track＝作答足跡（每 30 秒自動存）
//   grades/{email}    講師給分（簡答題）；v3results/{sid}_{email} 公布的成績
// ═════════════════════════════════════════════════════════════
const X_MAX_CASES = 20;
const X_MASK = '***';
/** 專員版案件：拿掉隱藏內容、套用遮蔽、拿掉 Return ID 與帳號、拿掉講師提醒與正解（和 rrqp_cases.agent_view 相同） */
function caseAgentView(src) {
  const c = JSON.parse(JSON.stringify(src || {}));
  const mask = (c.meta && c.meta.mask) || {};
  const blocks = (c.blocks || []).concat(...(c.prev || []).map((p) => p.blocks || []));
  blocks.forEach((b) => {
    if (b.fields) b.fields = b.fields.map((fd) => {
      if (fd.hidden) return { k: '', v: '', blank: true };          // 留空格，其他欄位維持 DMS 的位置
      const o = Object.assign({}, fd);
      if (o.mask && mask[o.mask]) o.v = X_MASK;
      delete o.leak;
      return o;
    });
    (b.tables || []).forEach((t) => (t.rows || []).forEach((row) => row.forEach((cell) => {
      if (cell && typeof cell === 'object' && cell.mask && mask[cell.mask]) cell.text = X_MASK;
    })));
    if (b.timeline) b.timeline = b.timeline.filter((n) => !n.hidden).map((n) => { const o = Object.assign({}, n); delete o.leak; return o; });
    (b.cards || []).forEach((cd) => { cd.rows = (cd.rows || []).filter((r) => r[2] !== 'hidden').map((r) => (r[2] === 'leak' ? r.slice(0, 2) : r)); });
  });
  const cleanOps = (ops) => (ops || []).filter((n) => !n.hidden).map((n) => {
    const o = Object.assign({}, n); delete o.leak;
    o.kv = (o.kv || []).map((k) => [k[0], k[2] === 'id' && mask.id ? X_MASK : k[1]]);
    if (o.cat === 'bs' && mask.account) o.op = X_MASK;
    return o;
  });
  c.ops = cleanOps(c.ops);
  (c.prev || []).forEach((p) => { p.ops = cleanOps(p.ops); delete p.rid; });
  c.meta = Object.assign({}, c.meta);
  if (mask.account) c.meta.accounts = { buyer: X_MASK, seller: X_MASK };
  delete c.meta.rid; delete c.meta.title; delete c.meta.groups; delete c.meta.topics; delete c.meta.tags;
  delete c.notes;
  // SOP 路徑：answer（標準路線）、acts（講師示範的操作）、snap（路線節點快照）、cur 都是解答，不能給專員
  c.modules = (c.modules || []).map((md) => { const o = Object.assign({}, md); if (md.type === 'mc' && mcMulti(md)) o.multi = true; delete o.answer; delete o.standard; delete o.explain; delete o.acts; delete o.snap; delete o.cur; delete o.sysSet; return o; });
  // 中文對照只留專員畫面上真的有的文字（隱藏欄位的值不能從對照表看出來）
  if (c.i18n) {
    const txt = JSON.stringify(Object.assign({}, c, { i18n: null }));
    const keep = (m) => Object.fromEntries(Object.entries(m || {}).filter(([k]) => txt.includes(JSON.stringify(k))));
    c.i18n = { ui: c.i18n.ui || {}, zh: keep(c.i18n.zh), bpo: keep(c.i18n.bpo), opzh: keep(c.i18n.opzh), tx: keep(c.i18n.tx) };   // tx：使用者打的字的英文（BPO）
  }
  return c;
}
/**
 * 選擇題（2026-11-23 Chris：單選題改名選擇題，可以複選）：answer 一個數字＝單選；兩個以上的清單＝複選。
 * 複選要選得和正解完全一樣才給分（多選、少選都算錯）；專員畫面標「複選」。
 */
const mcKey = (m) => (Array.isArray(m && m.answer) ? [...new Set(m.answer)].sort((a, b) => a - b) : Number.isInteger(m && m.answer) ? [m.answer] : []);
const mcMulti = (m) => !!(m && m.multi) || mcKey(m).length > 1;
const mcPicks = (p) => (Array.isArray(p) ? [...new Set(p)].sort((a, b) => a - b) : Number.isInteger(p) ? [p] : []);
const mcOk = (m, pick) => { const k = mcKey(m), q = mcPicks(pick); return k.length > 0 && k.length === q.length && k.every((x, i) => x === q[i]); };
/**
 * 英文翻譯狀態（2026-11-22 Chris 定案）：講師選使用對象「TW」或「TW＋BPO」（meta.twOnly；false＝TW＋BPO）。
 * TW＋BPO 的案件上架時（c_approve）比對：有新的中文句子才排進翻譯佇列（txState = queued），排程翻好存在案件的 tx 欄位（JSON：原文 → 英文）、
 * txState 改成 done／partial；沒有新句子就直接 done。狀態：'' 不用翻（TW）、wait 上架後翻、queued 翻譯中、done 完成、partial 有句子沒翻到。
 */
const txNext = (meta, status) => ((meta || {}).twOnly !== false ? '' : status === 'approved' ? 'queued' : 'wait');
const txMap = (d) => { try { return JSON.parse((d && d.tx) || '{}'); } catch (_) { return {}; } };
// 要翻譯的句子：範圍必須和排程 rrqp_cases.py 的 case_free_texts()＋case_teacher_texts()、
// rrqp_samples.py 的 dms_translate_cached()（有中文、3000 字以內）一模一樣，改一邊要一起改另一邊
const CASE_FREE_TEXT = new Set(['Remark', 'Return Reason Remark', 'Dispute Reason Remark', 'Judging Reason', 'Checkout Remarks', 'Close Reason',
  'Blacklist Reason', 'DS Model Route to Agent Reason']);
function caseTxTexts(c) {
  const out = [];
  const msgs = (l) => (l || []).forEach((m) => { if (m.type === 'text') out.push(m.text); if (m.note) out.push(m.note); });
  const one = (x) => {
    (x.blocks || []).forEach((b) => (b.fields || []).forEach((f) => { if (CASE_FREE_TEXT.has(f.k)) out.push(f.v); }));
    (x.ops || []).forEach((n) => (n.kv || []).forEach((kv) => { if (kv.length > 1 && !(kv.length > 2 && kv[2] === 'id')) out.push(kv[1]); }));
    msgs(x.chat);
    Object.values(x.drc || {}).forEach(msgs);
  };
  one(c);
  (c.prev || []).forEach(one);
  (c.modules || []).forEach((md) => {
    if (md.type === 'note') out.push(md.text);
    else if (md.type === 'mc') out.push(md.qEn ? '' : md.q, md.explain, ...(md.options || []).filter((o, i) => !((md.optionsEn || [])[i])));   // 套用範本的題目、選項已有英文
    else if (md.type === 'short') out.push(md.qEn ? '' : md.q, md.standard);
  });
  return [...new Set(out.filter((t) => typeof t === 'string' && t.trim() && /[\u3400-\u9fff]/.test(t) && t.length <= 3000))];
}
// 上架時：每一句都有英文＝done（不用等排程）；沒英文的都是之前翻不出來的＝partial；有新的中文才排翻譯
// 講師在「英文對照」人工改過的句子（txEdit k='man'）算有英文
function txOnList(body, d) {
  if ((body.meta || {}).twOnly !== false) return '';
  const have = txEnOf(d), missed = new Set((d && d.txMissed) || []), todo = caseTxTexts(body).filter((t) => !have[t]);
  return !todo.length ? 'done' : todo.every((t) => missed.has(t)) ? 'partial' : 'queued';
}
/**
 * 英文對照（2026-11-24 Chris）：講師寫的字（情境說明、題目、選項、詳解、參考答案）一律先用 DMS 翻譯，講師可以看、確認、改。
 * 案件的 txEdit 欄位（JSON）：{ 中文: { k: 'ok'|'man', en, by, at } }
 *   ok＝確認機器翻譯（en 記確認當下的英文；機器翻譯之後變了就回到未確認）；man＝人工修改（排程不會覆蓋，也不再送翻譯）
 * 改了中文就是另一句，自然回到未確認。txUn：講師的字有英文、還沒確認的句數（索引也存一份，清單、發佈表單用）
 * 範圍必須和排程 rrqp_cases.py 的 case_teacher_texts()（＋有中文、3000 字以內）一模一樣
 */
// 題目範本輸出：選了選項範本就用選項範本目前的選項（setName 給畫面顯示）
function qTplOut(x, sets) {
  const set = x.optSet ? (sets || []).find((y) => y.id === x.optSet) : null;
  return { tplId: x.id, type: x.type || 'mc', q: x.q || { zh: '', en: '' }, optSet: x.optSet || '', setName: set ? set.name || {} : null, setMissing: !!x.optSet && !set,
    options: x.type === 'short' ? [] : set ? (set.options || []).map((o) => ({ text: o.text || {} })) : (x.options || []), updatedAt: x.updatedAt || 0, updatedBy: x.updatedBy || '' };
}
const txEditMap = (d) => { try { return JSON.parse((d && d.txEdit) || '{}'); } catch (_) { return {}; } };
function txEnOf(d) {
  const out = txMap(d);
  Object.entries(txEditMap(d)).forEach(([zh, e]) => { if (e && e.k === 'man' && e.en) out[zh] = e.en; });
  return out;
}
const hasZh = (t) => typeof t === 'string' && t.trim() && /[㐀-鿿]/.test(t) && t.length <= 3000;
function caseTeacherTexts(c) {
  const out = [];
  (c.modules || []).forEach((md) => {
    if (md.type === 'note') out.push(md.text);
    else if (md.type === 'mc') out.push(md.qEn ? '' : md.q, md.explain, ...(md.options || []).filter((o, i) => !((md.optionsEn || [])[i])));
    else if (md.type === 'short') out.push(md.qEn ? '' : md.q, md.standard);
  });
  return [...new Set(out.filter(hasZh))];
}
// 案件用到的 SOP 與版本：SOP 路徑題的 flows（路線可能跨 SOP）合起來，例如 { SOP60: 'SOP60_F76', SOP1: 'SOP1_F140' }（SOP 調整檢查用）
function caseSopFlows(body) {
  const out = {};
  ((body && body.modules) || []).forEach((md) => {
    if (md.type !== 'sop' || !md.start) return;
    Object.entries(md.flows || (md.taskbot && md.flowId ? { [md.taskbot]: md.flowId } : {})).forEach(([tb, f]) => { if (tb && f) out[tb] = f; });
  });
  return out;
}
function txUnOf(body, d) {
  if ((body.meta || {}).twOnly !== false) return 0;
  const mt = txMap(d), ed = txEditMap(d);
  return caseTeacherTexts(body).filter((zh) => { const e = ed[zh]; return mt[zh] && !(e && (e.k === 'man' || (e.k === 'ok' && e.en === mt[zh]))); }).length;
}
const xKeyMods = (mods) => (mods || []).filter((m) => m.type === 'mc' || m.type === 'short' || m.type === 'sop')
  // Firestore 不收 undefined：簡答題沒有 answer，一律給明確的值
  // SOP 路徑：解答（標準路線、講師示範的操作、節點快照…）由 x_create 另外放進 sop（JSON 字串）
  .map((m) => ({ id: m.id, type: m.type, q: m.type === 'sop' ? 'SOP 路徑' : m.q || '', options: m.options || [], answer: m.type === 'mc' && mcKey(m).length ? (mcMulti(m) ? mcKey(m) : mcKey(m)[0]) : null,
    standard: m.standard || '', explain: m.explain || '', points: Number(m.points) || 0, bindTo: m.bindTo || '', sop: '' }));
const xIndexRow = (s) => ({ title: s.title, mode: s.mode, review: s.review || '', startAt: s.startAt, endAt: s.endAt, minutes: s.minutes, caseCount: (s.caseIds || []).length,
  questionCount: s.questionCount || 0, points: s.points || 0, assigned: (s.assignees || []).length, ended: !!s.ended, released: !!s.released, answersOpen: !!s.answersOpen,
  createdBy: s.createdBy || '', createdAt: s.createdAt || 0, cat: s.cat || '', groups: s.groups || [] });
/** 類別（必填，要是清單裡啟用中的）、組別（選填，要是清單裡有的）（2026-12-14） */
async function xMetaCheck(cat, groups) {
  const [cats, gs] = await Promise.all([loadList('quizCats'), loadGroups()]);
  const c = String(cat || '');
  if (!c) fail('請選擇測驗類別 / Category is required');
  if (!cats.some((x) => x.id === c && x.active)) fail('測驗類別不存在或已停用 / Unknown category');
  const g = [...new Set((Array.isArray(groups) ? groups : []).map(String))];
  g.forEach((id) => { if (!gs.some((x) => x.id === id)) fail('組別不存在 / Unknown group: ' + id); });
  return { cat: c, groups: g };
}
// 缺考標註（2026-12-14）：{ email: { r: 原因代碼, note, by, at } }；交卷的人不顯示標註
const absOf = (s, email) => ((s.absence || {})[email]) || null;
// 錯誤註記（2026-12-22 Chris）：類別勾了「錯誤註記」的測驗，沒拿滿分的題目可以註記錯誤主因＋Remark（專員看不到）
//   存在 grades/{email}.notes＝{ '案件序:題': { r: 原因代碼, t: Remark } }，清掉＝null；給分改成滿分時那題的註記不顯示、不計
// BPO 標註（2026-12-22）：roles 的 bpotag；只看得到組別有 BPO（組別代碼 bpo）、已公布成績的測驗，只能標缺考與錯誤註記
const TAG_GROUP = 'bpo';
const tagOk = (s) => !!(s && s.released && (s.groups || []).includes(TAG_GROUP));
async function needSessionReader(s) { const m = await whoAmI(); if (m.isReader || (m.isTagger && tagOk(s))) return m; fail('沒有權限看這場測驗 / No access to this quiz'); }
async function needSessionNoter(s) { const m = await whoAmI(); if (m.isTeacher || (m.isTagger && tagOk(s))) return m; fail('沒有權限標註這場測驗 / No permission to mark this quiz'); }
// BPO 標註自己也會被指派考試：不能標自己的缺考、錯誤註記（2026-12-22g；firestore.rules 也擋）
const noSelfTag = (m, email) => { if (m.isTagger && email === m.email) fail('不能標註自己的考試，請講師處理 / You cannot mark your own quiz'); };
const notesOf = (g) => { const n = (g && g.notes) || {}, o = {}; Object.keys(n).forEach((k) => { if (n[k] && n[k].r) o[k] = { r: String(n[k].r), t: String(n[k].t || '') }; }); return o; };
// 這題可以註記：考試＝有分數且沒拿滿分（部分給分也算）；練習（配分 0）＝選擇題答錯
const noteable = (m, got, a) => (m.points > 0 ? got !== null && got !== undefined && got < m.points - 1e-9 : m.type === 'mc' && !mcOk(m, ((a || {}).mc || {})[m.id]));
// 結果摘要（2026-12-14）：考試公布成績後、練習結束後才存；這些欄位變了摘要就重算（缺考標註、加人、延長、退回重考…）
function xSummaryFp(s) {
  const str = JSON.stringify([(s.assignees || []).join(','), +s.endAt || 0, !!s.ended, !!s.released, s.minutes, (s.retakeLog || []).length, s.absence || {}, +s.notesAt || 0]);
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return 'v5:' + String(h >>> 0) + ':' + str.length;     // v2（2026-12-14c）：摘要多了每題正確率；v3（2026-12-21）：改依每個案件裡的題號；v4（2026-12-22）：多了錯誤註記（notesAt 變了就重算）；v5（2026-12-22f）：錯題多了 k、c、q（RRACT 排程對錯誤註記的題號用）
}
const xSummaryOk = (s, t) => (s.mode === 'practice' ? sessionState(s, t) === 'closed' : !!s.released);
/** 存結果摘要（2026-12-22d 抽出共用）：公布成績、講師打開單場成績或歷史成績時存；存失敗不影響原本的操作，下次打開再存 */
async function xSaveSummary(sid, s, r, t) {
  // JSON 來回一次：拿掉 undefined（Firestore 不收）
  const data = JSON.parse(JSON.stringify({ fp: xSummaryFp(s), at: t, stats: r.stats, rows: r.rows }));
  await S.set(`v3sessions/${sid}/summary/main`, data).catch((e) => console.warn('summary', sid, e));
}
function xSessionOut(id, s, t) {
  return { sessionId: id, title: s.title || id, mode: s.mode || 'exam', review: s.review || '', startAt: s.startAt, endAt: s.endAt, minutes: s.minutes,
    state: sessionState(s, t), caseCount: s.caseCount || (s.caseIds || []).length, questionCount: s.questionCount || 0, points: s.points || 0,
    answersOpen: !!s.answersOpen, released: !!s.released, createdBy: s.createdBy || '', cat: s.cat || '', groups: s.groups || [],
    shuffle: s.shuffle ? shuffleIn(s.shuffle) : null };      // null＝2026-12-23 以前發佈的，沒設定過
}
async function xSessionDoc(id) {
  const sid = String(id || '').trim().toUpperCase();
  const s = await S.get('v3sessions/' + sid);
  if (!s) fail('找不到測驗 / Quiz not found: ' + id);
  return [sid, s];
}
/** SOP 路徑題組批改（2026-11-21 第 3 步，Chris）：
 *  - 路線：專員走的每一步（專員節點、系統節點、動作節點）要和標準路線完全一樣，而且走到終點／結束點，才算對；不是完整走在正確路線上就全錯
 *  - 動作：標準路線上每個節點，講師示範的操作（種類、順序、欄位）和專員做的比對
 *      能自動判斷的：種類、順序、Pending by、期限、工作日／日曆日、Email 通知、Remind me、案件完成
 *      文字（模板名稱、證據項目、真實退貨原因、Checklist、Remark）：正規化後一樣＝對，不一樣＝講師確認（之後可交 AI）
 *  - 自動分數：路線錯＝0；路線對且全部比對都對＝滿分；其他（有要確認的、有做錯的）＝講師給分（suggest＝建議分數比例）
 *  keySop：解答（key 的 mods[].sop 解開）；ansSop：專員作答（answers[i].sop[模組 id] 解開） */
const sopJson = (v) => { if (!v) return null; if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch (_) { return null; } };
function sopGrade(keySop, ansSop) {
  const k = sopJson(keySop) || {}, a = sopJson(ansSop) || {};
  const std = (k.route || []).slice(0, k.stopAfter || undefined), mine = a.route || [];
  let diverge = -1;
  for (let i = 0; i < Math.max(std.length, mine.length); i++) {
    const x = std[i], y = mine[i];
    if (!x || !y || x.n !== y.n || (x.pick || 0) !== (y.pick || 0)) { diverge = i; break; }
  }
  const routeOk = diverge < 0;
  const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase();
  const txt = (e, g) => (norm(e) === norm(g) ? true : null);           // 文字：一樣＝對，不一樣＝講師確認
  // Real Return Reason 是下拉選單（2026-11-24）：兩邊都是選單的值就直接對錯；舊的自由填寫才請講師確認
  const RRR_EN = ['Parcel not delivered', 'Seller sent wrong item (e.g wrong size, model)', 'I want to return item in original/ sealed condition', 'Missing part of the order',
    'Product does not meet expectations', 'Counterfeit product', 'Damaged Item', 'Product is defective or does not work', 'Empty parcel'].map(norm);
  const rrr = (e, g) => (RRR_EN.includes(norm(e)) && RRR_EN.includes(norm(g)) ? norm(e) === norm(g) : txt(e, g));
  const same = (e, g) => (e === g || (e == null && !g) || (!e && g == null));
  const fieldChecks = (kind, e, g) => {
    const f = [], add = (name, ok, ev, gv) => f.push({ name, ok, exp: ev, got: gv });
    e = e || {}; g = g || {};
    if (kind === 'fraud') { const ut = (x) => [x.buyer ? 'Buyer' : '', x.seller ? 'Seller' : ''].filter(Boolean).join('、') || '-'; add('User Type', ut(e) === ut(g), ut(e), ut(g));
      ['buyer', 'seller'].forEach((k) => { if (e[k] || g[k]) add(k === 'buyer' ? 'Buyer Reason' : 'Seller Reason', (e[k + 'Reason'] || '') === (g[k + 'Reason'] || ''), e[k + 'ReasonText'] || '-', g[k + 'ReasonText'] || '-'); }); }
    if (kind === 'pending') add('Pending by', Number(e.pendingBy) === Number(g.pendingBy), e.pendingBy, g.pendingBy);
    if (kind === 'note') { add('Real Return Reason', rrr(e.realReason, g.realReason), e.realReason, g.realReason); add('Remind me', same(!!e.remindMe, !!g.remindMe), !!e.remindMe, !!g.remindMe); }
    if (kind === 'proofBuyer' || kind === 'proofSeller') {
      add('模板名稱', txt(e.template, g.template), e.template, g.template);
      const it = (x) => (x.items || []).map((y) => norm(y.hint) + (y.req ? '' : '(optional)')).sort().join('|');
      add('證據項目', it(e) === it(g) ? true : null, (e.items || []).map((y) => y.hint + (y.req ? '' : '（Optional）')).join('、'), (g.items || []).map((y) => y.hint + (y.req ? '' : '（Optional）')).join('、'));
      add('期限', e.deadline === g.deadline && Number(e.days) === Number(g.days), `${e.deadline === 'flexible' ? 'Flexible' : 'Fixed'} ${e.days || 1} day`, `${g.deadline === 'flexible' ? 'Flexible' : 'Fixed'} ${g.days || 1} day`);
      add('Proof Time Type', e.timeType === g.timeType && !!e.excludeHolidays === !!g.excludeHolidays, (e.timeType === 'working' ? 'Working' : 'Calendar') + (e.excludeHolidays ? '＋Exclude Holidays' : ''), (g.timeType === 'working' ? 'Working' : 'Calendar') + (g.excludeHolidays ? '＋Exclude Holidays' : ''));
      add('Email 通知', !!e.email === !!g.email, !!e.email, !!g.email);
      if (e.checklist || g.checklist) add('Checklist', txt(e.checklist, g.checklist), e.checklist, g.checklist);
    }
    if (kind !== 'caseDone' && (e.remark || g.remark)) add(kind === 'fraud' ? 'Description' : 'Remark', txt(e.remark, g.remark), e.remark, g.remark);
    return f;
  };
  const byNode = (acts) => { const o = {}; (acts || []).filter((x) => x.link).sort((x, y) => x.seq - y.seq).forEach((x) => { (o[x.link.n] = o[x.link.n] || []).push(x); }); return o; };
  const want = byNode(k.acts), got = byNode(a.acts);
  const acts = [];
  std.forEach((st, i) => {
    const e = want[st.n] || [], g = got[st.n] || [];
    if (!e.length && !g.length) return;
    const pairs = [];
    for (let j = 0; j < Math.max(e.length, g.length); j++) {
      const ex = e[j], gx = g[j];
      if (!ex) { pairs.push({ exp: null, got: gx, ok: null, note: '多做的操作' }); continue; }
      if (!gx) { pairs.push({ exp: ex, got: null, ok: false, note: '沒有做' }); continue; }
      if (ex.kind !== gx.kind) { pairs.push({ exp: ex, got: gx, ok: false, note: '操作種類或順序不同' }); continue; }
      const fields = fieldChecks(ex.kind, ex.fields, gx.fields);
      const ok = fields.some((f) => f.ok === false) ? false : fields.some((f) => f.ok === null) ? null : true;
      pairs.push({ exp: ex, got: gx, ok, fields });
    }
    acts.push({ i, n: st.n, pairs, ok: pairs.some((p) => p.ok === false) ? false : pairs.some((p) => p.ok === null) ? null : true });
  });
  const outside = (a.acts || []).filter((x) => !x.link || !std.some((st) => st.n === x.link.n));
  const changes = mine.reduce((t, x) => t + (x.chg || 0), 0);
  const actsOk = acts.some((x) => x.ok === false) ? false : acts.some((x) => x.ok === null) || outside.length ? null : true;
  const answered = mine.length > 0 || (a.acts || []).length > 0;
  const auto = !answered ? 0 : !routeOk ? 0 : actsOk === true ? 1 : null;
  return { routeOk, diverge, stdLen: std.length, mineLen: mine.length, acts, outside, changes, actsOk, auto, suggest: auto !== null ? auto : actsOk === false ? 0 : null };
}

/** 單選題自動計分＋講師給的簡答分數 */
/**
 * 單一題目「答對了嗎」：true 答對、false 答錯、null 還沒判定（等講師給分）
 * 所有題型共用（單選、SOP、簡答；之後加複選也在這裡加一段）。
 * m：解答卷的題目；a：專員這個案件的作答；g：講師給的分數（沒有就 undefined）
 */
function qRight(m, a, g) {
  a = a || {};
  const has = g !== undefined && g !== null && g !== '';
  if (m.type === 'mc') return mcOk(m, (a.mc || {})[m.id]);
  if (has) return Number(g) >= (Number(m.points) || 0) - 1e-9 && Number(g) > 0;
  if (m.type === 'sop') { const au = sopGrade(m.sop, (a.sop || {})[m.id]).auto; return au === null ? null : au >= 1; }
  return null;                                                         // 簡答：沒給分就是還沒判定
}
/** 一份作答的答對題數：{ ok 答對, n 已判定, wait 還沒判定 }，練習的「答對率」＝ok / n */
function xRight(key, att, grade) {
  let ok = 0, n = 0, wait = 0;
  (key.cases || []).forEach((kc, i) => kc.mods.forEach((m) => {
    const v = qRight(m, ((att && att.answers) || {})[i], ((grade && grade.scores) || {})[i + ':' + m.id]);
    if (v === null) wait++; else { n++; if (v) ok++; }
  }));
  return { ok, n, wait };
}
function xScore(key, att, grade) {
  // 成績 100 分制：案件分數（weight，組卷時講師設定）× 該案件得分比例；舊測驗沒有 weight＝每個案件一樣重（100 ÷ 有作答題的案件數）
  // raw／rawTotal 是題目分數加總（新測驗的題目分數已是實際分數，raw 就等於成績）
  const detail = {}, cases = (key.cases || []).filter((kc) => kc.mods.some((m) => m.points > 0));
  let raw = 0, rawTotal = 0, pending = 0, score = 0;
  (key.cases || []).forEach((kc, i) => {
    const a = ((att && att.answers) || {})[i] || {};
    let got = 0, tot = 0;
    kc.mods.forEach((m) => {
      const k = i + ':' + m.id;
      tot += m.points;
      if (m.type === 'mc') detail[k] = mcOk(m, (a.mc || {})[m.id]) ? m.points : 0;
      else {
        const g = ((grade && grade.scores) || {})[k];
        // SOP 路徑：講師沒給分時用自動分數（路線錯＝0、全對＝滿分）；要講師確認的才算待給分
        const auto = m.type === 'sop' && (g === undefined || g === null || g === '') ? sopGrade(m.sop, (a.sop || {})[m.id]).auto : null;
        if (auto !== null) detail[k] = r2(auto * m.points);
        else if (g === undefined || g === null || g === '') { pending++; detail[k] = null; } else detail[k] = Math.max(0, Math.min(m.points, Number(g) || 0));
      }
      got += detail[k] || 0;
    });
    raw += got; rawTotal += tot;
    if (tot > 0) score += (got / tot) * (kc.weight !== undefined ? kc.weight : 100 / cases.length);
  });
  return { score: Math.round(score * 10) / 10, total: 100, raw: r2(raw), rawTotal: r2(rawTotal), pending, detail };
}
/** 沒拿滿分的題號（1-2、2-1）：部分給分、沒給分（算 0 分）也算 */
const xWrongNos = (key, detail) => (key.cases || []).flatMap((c, i) => c.mods.map((m, qi) => (m.points > 0 && !((detail[i + ':' + m.id] || 0) >= m.points - 1e-9) ? `${i + 1}-${qi + 1}` : '')).filter(Boolean));
const xAnswersIn = (v, n) => {
  const out = {};
  for (let i = 0; i < n; i++) {
    const a = (v || {})[i] || {}, mc = {}, short = {};
    Object.entries(a.mc || {}).slice(0, 50).forEach(([k, x]) => {      // 單選：數字；複選：數字清單
      if (!/^[\w-]{1,20}$/.test(k)) return;
      if (Number.isInteger(x) && x >= 0 && x < 20) mc[k] = x;
      else if (Array.isArray(x)) { const v = [...new Set(x.filter((y) => Number.isInteger(y) && y >= 0 && y < 20))].slice(0, 20); if (v.length) mc[k] = v; }
    });
    Object.entries(a.short || {}).slice(0, 50).forEach(([k, x]) => { if (/^[\w-]{1,20}$/.test(k)) short[k] = String(x || '').slice(0, 3000); });
    const sop = {};
    Object.entries(a.sop || {}).slice(0, 20).forEach(([k, x]) => { if (/^[\w-]{1,20}$/.test(k)) sop[k] = xSopAnsIn(x); });
    out[i] = { mc, short, sop };
  }
  return out;
};
/** SOP 路徑的作答（存成 JSON 字串，裡面有陣列）：
 *  route＝專員自己選的每一步 {n 節點, pick 選項, clicked 點過的按鈕, t 秒}（系統判讀節點不存，作答畫面自動帶過）
 *  acts＝底部操作列的操作 {seq, kind, fields, link:{n,b,k}|null, at 當時第幾步, t 秒}；cur＝目前節點已點過的按鈕 */
const SOP_ACT_KINDS = ['note', 'proofBuyer', 'proofSeller', 'pending', 'caseDone', 'fraud'];
function xSopAnsIn(x) {
  if (typeof x === 'string') { try { x = JSON.parse(x); } catch (_) { x = {}; } }
  x = x && typeof x === 'object' ? x : {};
  const int = (v) => (Number.isInteger(v) ? v : 0), str = (v, n) => String(v == null ? '' : v).slice(0, n);
  const ints = (v) => (Array.isArray(v) ? v.filter(Number.isInteger).slice(0, 10) : []);
  // chg＝這個節點改過幾次答案、hist＝[[選項, 秒], …]（第一筆是第一次的答案；2026-11-21 開放往前改但要記錄）
  const route = (Array.isArray(x.route) ? x.route : []).slice(0, 300).map((st) => Object.assign({ n: str(st && st.n, 60), pick: int(st && st.pick), clicked: ints(st && st.clicked), t: int(st && st.t) },
    st && st.chg ? { chg: int(st.chg), hist: (Array.isArray(st.hist) ? st.hist : []).slice(-30).map((h) => [int(h && h[0]), int(h && h[1])]) } : {}));
  const acts = (Array.isArray(x.acts) ? x.acts : []).slice(0, 100).filter((ac) => ac && SOP_ACT_KINDS.includes(ac.kind)).map((ac) => {
    const f = ac.fields || {}, fields = {};
    ['remark', 'template', 'realReason', 'buyerReasonText', 'sellerReasonText'].forEach((k) => { if (f[k] !== undefined) fields[k] = str(f[k], 1500); });
    if (f.checklist !== undefined) fields.checklist = str(f.checklist, 1000);
    if (Array.isArray(f.items)) fields.items = f.items.slice(0, 10).map((x) => ({ hint: str(x && x.hint, 500), req: !!(x && x.req) }));
    ['deadline', 'timeType', 'buyerReason', 'sellerReason'].forEach((k) => { if (f[k] !== undefined) fields[k] = str(f[k], 20); });
    ['pendingBy', 'days'].forEach((k) => { if (f[k] !== undefined) fields[k] = Number(f[k]) || 0; });
    ['excludeHolidays', 'email', 'remindMe', 'buyer', 'seller'].forEach((k) => { if (f[k] !== undefined) fields[k] = !!f[k]; });
    const l = ac.link;
    return { seq: int(ac.seq), kind: ac.kind, fields, link: l && typeof l === 'object' ? { n: str(l.n, 60), b: int(l.b), k: int(l.k) } : null, at: int(ac.at), t: int(ac.t) };
  });
  const cur = x.cur && typeof x.cur === 'object' ? { n: str(x.cur.n, 60), clicked: ints(x.cur.clicked) } : null;
  return JSON.stringify({ route, acts, cur, actSeq: int(x.actSeq) });
}

/** SOP 路徑題組發佈（2026-11-21 第 2 步；Chris 最後定案：自由走＋系統節點也由專員自己選）：
 *  - 一律用目前上線版（sopFlows）重走標準路線；對不上（改版改到路線）就擋發佈，請講師重走
 *  - 專員照 SOP 自由往下走，所以給起點往下走得到的所有節點（可以跨 SOP；不在上線清單的 SOP＝終點），
 *    存在這場測驗底下 v3sessions/{sid}/sops/{taskbot}（測驗進行中 SOP 更新也不影響）
 *  - 專員版節點：判決／結束只標終點（final）；系統節點留分支名稱與下一步（專員自己選），條件拿掉
 *  - 講師設了結束點（md.stop）：專員走滿和標準答案一樣的步數就結束（stopAfter），節點也只給這個範圍內的
 *  - 解答（key）另外存走得到的判決／結束節點的完整內容（finals）
 *  list：[{ key, md, label }] → { mods: { key: { finals, flows, stopAfter } }, docs: [{ tb, data }] } */
const sopTbOf = (nid) => (String(nid || '').match(/^(SOP\d+)_/) || [])[1] || '';
const sopNextOf = (n, pick) => (n.type === 'manual' ? ((n.options || [])[pick] || {}).to : n.type === 'system' ? ((n.branches || [])[pick] || {}).to : n.to) || null;
const sopTargets = (n) => (n.type === 'manual' ? (n.options || []).map((o) => o.to) : n.type === 'system' ? (n.branches || []).map((b) => b.to) : [n.to]).filter(Boolean);
function sopAgentNode(n) {
  if (n.type === 'judge' || n.type === 'end') return { type: 'final' };
  const o = Object.assign({}, n);
  if (o.branches) o.branches = o.branches.map((b) => ({ label: b.label || (b.default ? 'Default' : ''), to: b.to || null }));
  delete o.judge;
  return o;
}

// ───────── SOP 瀏覽器快取（2026-12-09）─────────
// 每支 SOP 的完整節點（sopFlows/{tb}）存在瀏覽器的 IndexedDB；meta/v3SopIndex 的 fetchedAt／flowId／txv 沒變就不重讀。
// pipeline 同步過的 SOP 版本會變，下次打開就自動重新下載。登出時清掉。IndexedDB 不能用（無痕視窗等）就照舊每次讀。
const SOP_DB = 'rrtp-sop', SOP_STORE = 'flows';
let sopIdxMemo = null, sopIdxAt = 0;
const sopMem = {};                       // 這次打開頁面已經讀過的：taskbot → { ver, sop }
function sopIdxKeep(idx) { sopIdxMemo = idx; sopIdxAt = Date.now(); return idx; }
async function sopIdxGet() {
  if (sopIdxMemo && Date.now() - sopIdxAt < 10 * 60000) return sopIdxMemo;      // 10 分鐘內用同一份清單
  return sopIdxKeep(await S.get('meta/v3SopIndex'));
}
const sopVer = (x) => x ? [x.fetchedAt || '', x.flowId || '', x.txv || ''].join('|') : '';
function sopIdb() {
  return new Promise((ok) => {
    try {
      const rq = indexedDB.open(SOP_DB, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore(SOP_STORE);
      rq.onsuccess = () => ok(rq.result);
      rq.onerror = () => ok(null);
    } catch (_) { ok(null); }
  });
}
async function sopIdbGet(tb) {
  const db = await sopIdb();
  if (!db) return null;
  return new Promise((ok) => {
    try { const rq = db.transaction(SOP_STORE).objectStore(SOP_STORE).get(tb); rq.onsuccess = () => ok(rq.result || null); rq.onerror = () => ok(null); } catch (_) { ok(null); }
  });
}
async function sopIdbPut(tb, v) {
  const db = await sopIdb();
  if (!db) return;
  try { db.transaction(SOP_STORE, 'readwrite').objectStore(SOP_STORE).put(v, tb); } catch (_) { /* 存不下就算了，下次再讀 */ }
}
function sopIdbClear() { try { indexedDB.deleteDatabase(SOP_DB); } catch (_) { /* 略過 */ } }
// 測驗裡的 SOP（2026-12-14d 省讀取）：v3sessions/{sid}/sops 是發佈時做的專員版（一支 SOP 一份、一份一次讀取），只有 x_create 寫、刪除測驗才刪，
// 所以同一場測驗讀過一次就存在瀏覽器（同 SOP 快取的 IndexedDB，鍵 x:X030:sops，版本＝測驗的 createdAt）。記憶體存 JSON 字串，每次解開給新的一份。
// 讀不到（沒權限）照舊丟錯、不存。登出時一起清掉。
const xSopMem = {};
async function xSessionSops(sid, s) {
  const k = 'x:' + sid + ':sops', ver = String((s && s.createdAt) || '');
  if (ver && xSopMem[k] && xSopMem[k].ver === ver) return JSON.parse(xSopMem[k].json);
  if (ver) {
    const c = await sopIdbGet(k);
    if (c && c.ver === ver && c.json) { try { const v = JSON.parse(c.json); xSopMem[k] = { ver, json: c.json }; return v; } catch (_) { /* 壞了就重讀 */ } }
  }
  const v = {};
  (await S.list(`v3sessions/${sid}/sops`)).forEach((r) => { try { v[r.id] = JSON.parse(r.json || '{}'); } catch (_) { /* 壞掉的略過，畫面會顯示找不到節點 */ } });
  if (ver) { const json = JSON.stringify(v); xSopMem[k] = { ver, json }; sopIdbPut(k, { ver, json }); }
  return v;
}
/** 一支 SOP 的完整節點；item＝清單裡這支 SOP 的資料（沒給就查清單）。不在清單上 → 照舊直接讀 */
async function sopFlowGet(tb, item) {
  if (item === undefined) item = (((await sopIdxGet()) || {}).items || {})[tb] || null;
  const ver = sopVer(item);
  if (ver && sopMem[tb] && sopMem[tb].ver === ver) return sopMem[tb].sop;
  if (ver) {
    const c = await sopIdbGet(tb);
    if (c && c.ver === ver && c.json) { try { const sop = JSON.parse(c.json); sopMem[tb] = { ver, sop }; return sop; } catch (_) { /* 壞了就重讀 */ } }
  }
  const d = await S.get('sopFlows/' + tb);
  if (!d) return null;
  let sop;
  try { sop = JSON.parse(d.json || '{}'); } catch (_) { fail('SOP 資料損壞 / SOP data is corrupted: ' + tb); }
  if (ver) { sopMem[tb] = { ver, sop }; sopIdbPut(tb, { ver, json: d.json }); }
  return sop;
}
async function sopPack(list) {
  const idx = (sopIdxKeep(await S.get('meta/v3SopIndex')) || {}).items || {};   // 發佈測驗：清單一定重讀，SOP 本身版本一樣就用瀏覽器存的
  const flows = {};
  const load = async (tb) => {
    if (tb in flows) return flows[tb];
    let f = null;
    if (idx[tb] && idx[tb].live !== false) {            // 不在上線清單的 SOP＝終點（和講師畫面一樣）
      f = await sopFlowGet(tb, idx[tb]).catch((e) => { if (/損壞/.test(e.message)) throw e; return null; });
    }
    flows[tb] = f && f.nodes ? f : null;
    return flows[tb];
  };
  const nodeOf = (nid) => { const f = flows[sopTbOf(nid)]; return f ? f.nodes[nid] || null : null; };
  const keep = {}, out = {};
  for (const it of list) {
    const md = it.md;
    if (!(await load(md.taskbot)) || !nodeOf(md.start)) fail(`${it.label}（SOP 路徑）的起點在目前上線版找不到，請講師重新設定起點`);
    // 標準路線：用最新版重走
    const used = new Set([md.taskbot]);
    let nid = md.start, steps = 0;
    for (const [k, st] of (md.answer || []).entries()) {
      if (md.stop && nid === md.stop) break;
      await load(sopTbOf(nid));
      const n = nodeOf(nid);
      if (!n || st.n !== nid) fail(`${it.label}（SOP 路徑）：SOP 已改版，標準路線第 ${k + 1} 步和目前上線版對不上，請講師打開案件重走一次`);
      used.add(sopTbOf(nid));
      steps++;
      nid = sopNextOf(n, st.pick);
    }
    if (nid) await load(sopTbOf(nid));
    const last = nid ? nodeOf(nid) : null;
    const stopped = !!(md.stop && nid === md.stop);
    if (!stopped && last && last.type !== 'judge' && last.type !== 'end') fail(`${it.label}（SOP 路徑）的標準答案還沒走完：請走到判決，或在要結束的地方按「在這裡結束這一段」`);
    // 起點往下走得到的所有節點（有結束點時只到標準答案的步數）
    const depth = new Map(), q = [[md.start, 0]], finals = {};
    while (q.length) {
      const [id, d] = q.shift();
      if (depth.has(id) && depth.get(id) <= d) continue;
      depth.set(id, d);
      if (depth.size > 6000) fail(`${it.label}（SOP 路徑）走得到的節點太多 / Too many SOP nodes`);
      const tb = sopTbOf(id);
      if (!(await load(tb))) continue;
      const n = nodeOf(id);
      if (!n) continue;
      (keep[tb] = keep[tb] || new Set()).add(id);
      used.add(tb);
      if (n.type === 'judge' || n.type === 'end') { finals[id] = { type: n.type, name: n.name || '', text: n.text || '', judge: n.judge || null }; continue; }
      if (stopped && d >= steps) continue;
      sopTargets(n).forEach((x) => q.push([x, d + 1]));
    }
    out[it.key] = { finals, stopAfter: stopped ? steps : 0, flows: Object.fromEntries([...used].filter((tb) => flows[tb]).map((tb) => [tb, flows[tb].flowId])) };
  }
  const docs = Object.entries(keep).map(([tb, ids]) => {
    const f = flows[tb], nodes = {};
    ids.forEach((id) => { nodes[id] = sopAgentNode(f.nodes[id]); });
    // BPO 翻譯（2026-11-21）：排程存在 SOP 的 tx（原文 → 英文），只留專員版畫面上有的字
    const used = JSON.stringify(nodes), tx = Object.fromEntries(Object.entries(f.tx || {}).filter(([k]) => used.includes(JSON.stringify(k))));
    const json = JSON.stringify({ taskbot: tb, taskbotName: f.taskbotName || '', flowId: f.flowId || '', version: f.version || '', root: f.root || '', nodes, tx });
    if (json.length > 900000) fail(`${tb} 的專員版超過 Firestore 單一文件上限 / SOP too large: ${tb}`);
    return { tb, data: { taskbot: tb, flowId: f.flowId || '', version: f.version || '', json } };
  });
  return { mods: out, docs };
}

// 足跡存成 JSON 字串：裡面有二維陣列（離開頁面 [時間點, 秒]），Firestore 不能直接存
const xTrackIn = (t) => { const s = JSON.stringify(t || {}); if (s.length > 200000) fail('作答紀錄太大 / Track data too large'); return s; };
const xTrackOut = (v) => { if (!v) return null; if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch (_) { return null; } };

const EXAM = {
  /** 案件挑選時：這些專員做過哪些案件（以曾被指派計） */
  x_seen: async (b) => {
    await needTeacher();
    const emails = [...new Set((b.emails || []).map((e) => String(e).trim().toLowerCase()).filter(Boolean))].slice(0, 300);
    const out = {};
    await Promise.all(emails.map(async (e) => { const d = await S.get('v3seen/' + e).catch(() => null); ((d && d.caseIds) || []).forEach((c) => { out[c] = (out[c] || 0) + 1; }); }));
    return { seen: out };
  },

  /** 發佈：鎖定專員版案件與解答（之後改案件不影響這場）、複製補充資訊圖片、記錄誰做過 */
  x_create: async (b) => {
    const m = await needTeacher();
    const title = String(b.title || '').trim().slice(0, 80);
    if (!title) fail('請填寫測驗名稱 / Title is required');
    const mode = b.mode === 'practice' ? 'practice' : 'exam';
    const review = mode === 'practice' ? (b.review === 'unified' ? 'unified' : 'instant') : '';
    // 2026-12-14：類別必填、組別多選（長期追蹤、分析用）
    const { cat, groups } = await xMetaCheck(b.cat, b.groups);
    const startAt = Number(b.startAt), endAt = Number(b.endAt), minutes = Number(b.minutes);
    if (!(startAt > 0 && endAt > startAt)) fail('結束時間需晚於開始時間 / End must be after start');
    if (endAt < now()) fail('結束時間已過 / End time is in the past');
    if (!(minutes >= 1 && minutes <= 600)) fail('作答時間需介於 1–600 分鐘 / Duration must be 1–600 minutes');
    const assignees = validEmails(b.assignees);
    const ids = [...new Set((b.caseIds || []).map((x) => String(x).trim().toUpperCase()).filter(Boolean))];
    if (!ids.length) fail('請選擇案件 / Pick at least one case');
    if (ids.length > X_MAX_CASES) fail('每場最多 ' + X_MAX_CASES + ' 個案件 / Too many cases');
    const docs = await Promise.all(ids.map((id) => S.get('v3cases/' + id)));
    const pub = [], key = [], refs = new Set(), wIn = b.weights || {}, fin = {};
    const nQ = docs.filter((x) => x && xKeyMods(JSON.parse(x.body || '{}').modules).some((y) => y.points > 0)).length;
    // SOP 路徑題組：先用目前上線版做專員版（改版改到標準路線就擋下來）
    const sopList = [];
    docs.forEach((d, i) => { if (d) (JSON.parse(d.body || '{}').modules || []).forEach((md, mi) => { if (md.type === 'sop') sopList.push({ key: i + ':' + md.id, md, label: `${ids[i]} 第 ${mi + 1} 個模組` }); }); });
    const sopP = sopList.length ? await sopPack(sopList) : { mods: {}, docs: [] };
    docs.forEach((d, i) => {
      if (!d) fail('找不到案件 / Case not found: ' + ids[i]);
      if (d.status !== 'approved') fail(ids[i] + ' 還沒上架 / is not listed');
      const body = JSON.parse(d.body || '{}'), txAll = Object.assign({}, (body.i18n || {}).tx, txEnOf(d));     // 人工修改的英文優先
      body.i18n = Object.assign({}, body.i18n, { tx: txAll });          // caseAgentView 只留專員版畫面上有的字
      if (mode === 'exam' && (body.meta || {}).usage !== 'exam') fail(ids[i] + ' 是練習用案件，不能放進考試 / is for practice only');
      (body.modules || []).forEach((md) => (md.images || []).forEach((r) => { if (/^v3img:/.test(r)) refs.add(r.slice(6)); }));
      // 案件分數（講師在組卷時設定）× 題目百分比 ＝ 題目的實際分數；試卷、批改、AI 批改都用實際分數
      const mods = xKeyMods(body.modules), pt = mods.reduce((t, x) => t + x.points, 0);
      const w = pt > 0 ? (b.weights ? Number(wIn[ids[i]]) : 100 / nQ) : 0;      // 沒給分數（舊版畫面）＝平均分配
      if (pt > 0 && !(w > 0)) fail(ids[i] + ' 的分數要大於 0 / Case score must be above 0');
      mods.forEach((x) => { x.pct = pt > 0 ? r2(x.points / pt * 100) : 0; x.points = pt > 0 ? r2(w * x.points / pt) : 0; });
      const av = caseAgentView(body), am = Object.fromEntries(mods.map((x) => [x.id, x.points]));
      av.modules.forEach((x) => {
        if (am[x.id] !== undefined) x.points = am[x.id];
        const sp = x.type === 'sop' && sopP.mods[i + ':' + x.id];
        if (sp) { x.flows = sp.flows; x.stopAfter = sp.stopAfter; delete x.flowId; delete x.version; delete x.actSeq; delete x.stop; }
      });
      mods.forEach((x) => {
        const sp = x.type === 'sop' && sopP.mods[i + ':' + x.id], md = sp && (body.modules || []).find((y) => y.id === x.id);
        // 走得到的判決／結束節點（finals）不再每題各存一份，改存在解答卷的 finals，整場共用（2026-12-07：C048 有 16 個題組，重複存超過 1 MB）
        if (sp) { x.sop = JSON.stringify({ taskbot: md.taskbot, start: md.start, stop: md.stop || '', hint: !!md.hint, route: md.answer || [], acts: md.acts || [], snap: md.snap || {},
          stopAfter: sp.stopAfter, flows: sp.flows }); Object.entries(sp.finals).forEach(([id, f]) => { fin[id] = { type: f.type, name: f.name }; }); }   // 比對畫面只用到名稱
      });
      pub.push({ caseId: ids[i], body: JSON.stringify(av) });
      const keyTxt = JSON.stringify(mods.map((x) => [x.explain, x.standard])), keyTx = Object.fromEntries(Object.entries(txAll).filter(([k]) => keyTxt.includes(JSON.stringify(k))));
      key.push({ caseId: ids[i], title: d.title || '', topics: (body.meta || {}).topics || [], weight: r2(w), mods, tx: JSON.stringify(keyTx) });   // topics：AI 批改用主題的批改原則；tx：詳解、參考答案的英文
    });
    const size = pub.reduce((n, c) => n + c.body.length, 0);
    if (size > 900000) fail('案件內容太多，超過一份試卷的上限，請減少案件 / Too much content for one quiz');
    // 解答卷也是一份文件（Firestore 上限 1 MB）：超過就說是哪個案件最大，不要讓講師看到 Firestore 的英文錯誤
    const kSize = JSON.stringify({ cases: key, finals: fin }).length;
    if (kSize > 900000) {
      const big = key.map((c) => ({ id: c.caseId, n: JSON.stringify(c).length })).sort((p, q) => q.n - p.n)[0];
      fail(`解答內容太多（約 ${Math.round(kSize / 1024)} KB，上限約 900 KB），最大的是 ${big.id}。SOP 路徑題起點越前面、走得到的判決越多；請在 SOP 路徑題設結束點，或把案件分成兩場 / Answer key too large`);
    }
    const qn = key.reduce((n, c) => n + c.mods.length, 0), pts = 100;
    if (!qn) fail('選到的案件沒有作答題 / No questions in the selected cases');
    const wSum = key.reduce((t, c) => t + c.weight, 0);
    if (Math.abs(wSum - 100) > 0.05) fail(`案件分數加起來要 100 分（目前 ${r2(wSum)} 分） / Case scores must add up to 100`);
    const settings = ((await S.get('settings/app')) || {}).values || {};
    const sid = 'X' + String(await S.nextIds('X', 1)).padStart(3, '0'), t = now();
    // 補充資訊圖片：先複製（測驗本體最後寫，專員看得到考卷時圖片一定已經在）
    for (const id of refs) {
      const im = await S.get('v3images/' + id);
      if (!im) fail('補充資訊圖片不見了 / Image missing: ' + id);
      for (let i = 0; i < (im.n || 0); i++) await S.set(`v3sessions/${sid}/images/${id}/chunks/${i}`, (await S.get(`v3images/${id}/chunks/${i}`)) || { d: '' });
      await S.set(`v3sessions/${sid}/images/${id}`, { mime: im.mime || '', n: im.n || 0 });
    }
    const nt = await ntCheck('x', NT.quizOf('x', sid, { title, mode, startAt, endAt, minutes, caseCount: ids.length, questionCount: qn, points: r2(pts), assignees, cat, groups }), b.nt);
    const sess = { title, mode, review, startAt: S.ts(startAt), endAt: S.ts(endAt), minutes, graceMin: Number((settings.autoSubmitGraceMin || {}).value) || GRACE_MIN,
      assignees, caseIds: ids, caseCount: ids.length, questionCount: qn, points: r2(pts), ended: false, released: false, answersOpen: false, createdBy: m.email, createdAt: t, cat, groups, shuffle: shuffleIn(b.shuffle) };
    const ops = [
      ...sopP.docs.map((x) => ({ op: 'set', path: `v3sessions/${sid}/sops/${x.tb}`, data: x.data })),
      { op: 'set', path: `v3sessions/${sid}/paper/public`, data: { cases: pub } },
      { op: 'set', path: `v3sessions/${sid}/paper/key`, data: { cases: key, finals: fin } },
      { op: 'set', path: 'v3sessions/' + sid, data: sess },
      { op: 'set', path: 'meta/v3SessionIndex', merge: true, data: { items: { [sid]: xIndexRow(Object.assign({}, sess, { startAt, endAt })) } } },
    ];
    for (const e of assignees) {
      const d = await S.get('v3seen/' + e).catch(() => null);
      ops.push({ op: 'set', path: 'v3seen/' + e, data: { caseIds: [...new Set([...((d && d.caseIds) || []), ...ids])], updatedAt: t } });
    }
    await S.batch(ops);
    return { sessionId: sid, ntErr: await ntCreate('x', sid, NT.quizOf('x', sid, Object.assign({}, sess, { startAt, endAt })), nt, m.email) };
  },

  x_list: async () => {
    await needTeacher();
    const items = ((await S.get('meta/v3SessionIndex')) || {}).items || {}, t = now();
    const ids = Object.keys(items).sort().reverse();
    const atts = await Promise.all(ids.map((id) => S.list('v3sessions/' + id + '/attempts').catch(() => [])));
    return { sessions: ids.map((id, i) => Object.assign(xSessionOut(id, items[id], t), { assigned: items[id].assigned || 0, started: atts[i].length, submitted: atts[i].filter((a) => a.submittedAt).length })) };
  },

  /** BPO 標註的測驗管理（2026-12-22）：只列組別有 BPO、已公布成績的測驗（讀 meta/v3SessionIndex 一次） */
  x_tagList: async () => {
    const m = await whoAmI();
    if (!m.isTagger && !m.isTeacher) fail('No access / 沒有權限');
    const items = ((await S.get('meta/v3SessionIndex')) || {}).items || {}, t = now();
    return { sessions: Object.keys(items).filter((id) => tagOk(items[id])).sort().reverse().map((id) => Object.assign(xSessionOut(id, items[id], t), { assigned: items[id].assigned || 0 })) };
  },
  /** 發佈、測驗管理、單場用的清單（2026-12-14）：測驗類別、缺考原因、組別、常用名單（4 次讀取） */
  x_meta: async () => {
    const m = await whoAmI();
    if (!m.isReader && !m.isTagger) fail('Teacher or TL access only / 僅限講師或 TL');
    const [cats, reasons, groups, ro, errReasons] = await Promise.all([loadList('quizCats'), loadList('absReasons'), loadGroups(), m.isTeacher ? S.get('meta/rosters').catch(() => null) : null, loadList('errReasons')]);
    return { cats, reasons, groups, rosters: (ro && ro.items) || [], errReasons };
  },
  /** 改類別、組別（2026-12-14）：發佈後也能改，不影響考卷。sessionIds 可以多個（依名稱批次補類別）；groups 沒給就不動 */
  x_setMeta: async (b) => {
    const m = await needTeacher();
    const ids = [...new Set((Array.isArray(b.sessionIds) ? b.sessionIds : []).map((x) => String(x || '').trim().toUpperCase()).filter(Boolean))];
    if (!ids.length) fail('沒有選測驗 / No quiz selected');
    if (ids.length > 200) fail('一次最多 200 場 / Too many quizzes');
    const setGroups = Array.isArray(b.groups);
    const { cat, groups } = await xMetaCheck(b.cat, setGroups ? b.groups : []);
    const data = setGroups ? { cat, groups } : { cat }, idx = {};
    ids.forEach((id) => { idx['items.' + id + '.cat'] = cat; if (setGroups) idx['items.' + id + '.groups'] = groups; });
    await S.batch(ids.map((id) => ({ op: 'update', path: 'v3sessions/' + id, data: Object.assign({ metaBy: m.email, metaAt: now() }, data) }))
      .concat({ op: 'update', path: 'meta/v3SessionIndex', data: idx }));
    return { updated: ids.length };
  },
  /** 打亂順序（2026-12-23 Chris）：發佈後、還沒有人開始作答前可以改；有人開始就鎖住，避免考到一半順序變掉 */
  x_setShuffle: async (b) => {
    await needTeacher();
    const [sid, s] = await xSessionDoc(b.sessionId);
    if (s.released) fail('成績已公布，不能改打亂順序 / Results already released');
    if ((await S.list(`v3sessions/${sid}/attempts`)).length) fail('已經有人開始作答，不能改打亂順序 / Someone has already started');
    const shuffle = shuffleIn(b.shuffle);
    await S.update('v3sessions/' + sid, { shuffle });
    return { shuffle };
  },
  /**
   * 缺考標註（2026-12-14 Chris）：測驗結束後，講師幫沒交卷的人標原因（請假、排休、離職…），統計時算免考、不算缺考。
   * reason 空白＝取消標註；other（其他）要填備註。專員之後被退回重考並交卷，標註就不顯示（交卷的人不看標註）
   */
  x_setAbsence: async (b) => {
    const [sid, s] = await xSessionDoc(b.sessionId), t = now();
    const m = await needSessionNoter(s);     // BPO 標註也可以（2026-12-22）
    const email = String(b.email || '').trim().toLowerCase(), r = String(b.reason || '');
    if (!(s.assignees || []).includes(email)) fail('這位專員不在名單裡 / Not assigned');
    noSelfTag(m, email);
    if (sessionState(s, t) === 'open' || sessionState(s, t) === 'scheduled') fail('測驗結束後才能標註缺考原因 / Mark absences after the quiz ends');
    const a = await S.get(`v3sessions/${sid}/attempts/${email}`).catch(() => null);
    if (a && a.submittedAt) fail('這位專員已經交卷 / Already submitted');
    const abs = Object.assign({}, s.absence);
    if (!r) delete abs[email];
    else {
      const reasons = await loadList('absReasons');
      if (!reasons.some((x) => x.id === r && x.active)) fail('缺考原因不存在或已停用 / Unknown reason');
      const note = String(b.note || '').trim().slice(0, 200);
      if (r === 'other' && !note) fail('選「其他」要填備註 / Note is required');
      abs[email] = { r, note, by: m.email, at: t };
    }
    await S.update('v3sessions/' + sid, { absence: abs });
    return { absence: abs[email] || null };
  },
  /** 常用名單（2026-12-14）：meta/rosters 的 items＝[{ id, name, emails, updatedAt, updatedBy }]；講師都能改 */
  r_save: async (b) => {
    const m = await needTeacher();
    const name = String(b.name || '').trim().slice(0, 40);
    if (!name) fail('請填名單名稱 / Name is required');
    const parts = [...new Set(String(Array.isArray(b.emails) ? b.emails.join(' ') : b.emails || '').split(/[\s,;，、]+/).map((x) => x.trim().toLowerCase()).filter(Boolean))];
    const bad = parts.filter((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
    if (bad.length) fail('這些 email 格式不對 / Invalid emails: ' + bad.slice(0, 5).join(', '));
    if (!parts.length) fail('名單裡沒有 email / No emails');
    if (parts.length > 1000) fail('一份名單最多 1000 人 / Too many emails');
    const d = (await S.get('meta/rosters').catch(() => null)) || {}, items = (d.items || []).slice();
    if (items.some((x) => x.name === name && x.id !== b.id)) fail('名單名稱重複 / Duplicate name: ' + name);
    const row = { id: String(b.id || '') || 'R' + now().toString(36), name, emails: parts.sort(), updatedAt: now(), updatedBy: m.email };
    const i = items.findIndex((x) => x.id === row.id);
    if (i >= 0) items[i] = row; else items.push(row);
    await S.set('meta/rosters', { items });
    return { rosters: items };
  },
  r_delete: async (b) => {
    await needTeacher();
    const d = (await S.get('meta/rosters').catch(() => null)) || {}, items = (d.items || []).filter((x) => x.id !== b.id);
    await S.set('meta/rosters', { items });
    return { rosters: items };
  },
  /** 從常用名單移除一位專員（標註離職時問講師）：ids 沒給＝所有包含他的名單 */
  r_removeEmail: async (b) => {
    const m = await needTeacher();
    const email = String(b.email || '').trim().toLowerCase(), only = Array.isArray(b.ids) ? b.ids : null;
    const d = (await S.get('meta/rosters').catch(() => null)) || {}, names = [];
    const items = (d.items || []).map((x) => {
      if ((only && !only.includes(x.id)) || !(x.emails || []).includes(email)) return x;
      names.push(x.name);
      return Object.assign({}, x, { emails: x.emails.filter((e) => e !== email), updatedAt: now(), updatedBy: m.email });
    });
    if (names.length) await S.set('meta/rosters', { items });
    return { rosters: items, removed: names };
  },

  /** 講師看單場：名單、作答（含足跡）、解答、專員版案件（算照片影片總數用）、給分 */
  x_get: async (b) => {
    await whoAmI();
    const [sid, s] = await xSessionDoc(b.sessionId), t = now();
    await needSessionReader(s);              // BPO 標註：組別有 BPO、已公布成績的才看得到（2026-12-22）
    const [atts, key, pub, grades, sops] = await Promise.all([S.list(`v3sessions/${sid}/attempts`), S.get(`v3sessions/${sid}/paper/key`), S.get(`v3sessions/${sid}/paper/public`), S.list(`v3sessions/${sid}/grades`),
      xSessionSops(sid, s).catch(() => ({}))]);   // SOP 用瀏覽器存的（2026-12-14d）
    const roster = (s.assignees || []).map((email) => {
      const a = atts.find((x) => x.id === email), g = grades.find((x) => x.id === email);
      return Object.assign({ email, retakes: retakesOf(s, email), absence: absOf(s, email) }, attemptOut(s, a, t), { extraMin: (a && Number(a.extraMin)) || 0, answers: (a && a.answers) || {}, track: xTrackOut(a && a.track), scores: (g && g.scores) || {}, ai: (g && g.ai) || {}, notes: notesOf(g),
        result: a && a.submittedAt ? xScore(key || {}, a, g) : null });
    });
    return { serverNow: t, session: Object.assign(xSessionOut(sid, s, t), { assignees: s.assignees || [], caseIds: s.caseIds || [] }), roster, key: key || { cases: [] }, paper: pub || { cases: [] }, sops };
  },

  /** 加入專員：新加的人照原本的開放時間與作答時間作答；記錄他們做過這些案件 */
  x_addAssignees: async (b) => {
    await needTeacher();
    const [sid, s] = await xSessionDoc(b.sessionId), t = now();
    if (s.released) fail('成績已公布，不能再加人 / Results already released');
    const add = validEmails(b.emails).filter((e) => !(s.assignees || []).includes(e));
    if (!add.length) fail('這些專員都已經在名單裡 / Already assigned');
    const all = (s.assignees || []).concat(add);
    const ops = [{ op: 'update', path: 'v3sessions/' + sid, data: { assignees: all } },
      { op: 'update', path: 'meta/v3SessionIndex', data: { ['items.' + sid + '.assigned']: all.length } }];
    for (const e of add) {
      const d = await S.get('v3seen/' + e).catch(() => null);
      ops.push({ op: 'set', path: 'v3seen/' + e, data: { caseIds: [...new Set([...((d && d.caseIds) || []), ...(s.caseIds || [])])], updatedAt: t } });
    }
    await S.batch(ops);
    return { added: add };
  },

  /** 移除專員：只能移除還沒開始作答的人；「做過」的紀錄扣掉只在這場出現的案件 */
  x_removeAssignee: async (b) => {
    await needTeacher();
    const [sid, s] = await xSessionDoc(b.sessionId), t = now();
    const email = String(b.email || '').trim().toLowerCase();
    if (!(s.assignees || []).includes(email)) fail('這位專員不在名單裡 / Not assigned');
    if (await S.get(`v3sessions/${sid}/attempts/${email}`)) fail('這位專員已經開始作答，不能移除 / Already started');
    const all = (s.assignees || []).filter((e) => e !== email);
    if (!all.length) fail('至少要保留一位專員；不需要這場測驗請直接刪除 / Keep at least one');
    const others = (await S.query('v3sessions', 'assignees', 'array-contains', email)).filter((x) => x.id !== sid);
    const keep = new Set(others.flatMap((x) => x.caseIds || []));
    const seen = await S.get('v3seen/' + email).catch(() => null);
    await S.batch([{ op: 'update', path: 'v3sessions/' + sid, data: { assignees: all } },
      { op: 'update', path: 'meta/v3SessionIndex', data: { ['items.' + sid + '.assigned']: all.length } },
      { op: 'set', path: 'v3seen/' + email, data: { caseIds: ((seen && seen.caseIds) || []).filter((c) => keep.has(c) || !(s.caseIds || []).includes(c)), updatedAt: t } }]);
    return { removed: email };
  },

  /** 延長結束時間（例如補考）：提前結束的也可以重新開放；成績公布後不能延長 */
  x_extend: async (b) => {
    await needTeacher();
    const [sid, s] = await xSessionDoc(b.sessionId), t = now();
    if (s.released) fail('成績已公布，不能延長 / Results already released');
    const endAt = Number(b.endAt);
    if (!(endAt > t)) fail('新的結束時間要晚於現在 / End must be in the future');
    if (!(endAt > s.startAt)) fail('結束時間需晚於開始時間 / End must be after start');
    await S.batch([{ op: 'update', path: 'v3sessions/' + sid, data: { endAt: S.ts(endAt), ended: false } },
      { op: 'update', path: 'meta/v3SessionIndex', data: { ['items.' + sid + '.endAt']: endAt, ['items.' + sid + '.ended']: false } }]);
    return { endAt };
  },

  /** 延長整場作答時間（題目太難時）：作答中的人跟著延長；已交卷的不會重新打開 */
  x_setMinutes: async (b) => {
    await needTeacher();
    const [sid, s] = await xSessionDoc(b.sessionId), t = now();
    if (s.released) fail('成績已公布，不能延長 / Results already released');
    const minutes = Math.round(Number(b.minutes));
    if (!(minutes >= 1 && minutes <= 600)) fail('作答時間需介於 1–600 分鐘 / Duration must be 1–600 minutes');
    if (minutes <= s.minutes) fail('只能延長，新的作答時間要大於目前的 ' + s.minutes + ' 分鐘 / Can only extend');
    await S.batch([{ op: 'update', path: 'v3sessions/' + sid, data: { minutes } },
      { op: 'update', path: 'meta/v3SessionIndex', data: { ['items.' + sid + '.minutes']: minutes } }]);
    // 有人開始作答的時間＋新作答時間超過結束時間：提醒講師一起延長結束時間
    const atts = await S.list(`v3sessions/${sid}/attempts`);
    const over = atts.filter((a) => !a.submittedAt && a.startedAt + minutes * 60000 > s.endAt).length;
    return { minutes, overEnd: over || (t + minutes * 60000 > s.endAt ? 1 : 0) };
  },

  /** 個別加時（例如當機、斷線）：只給已開始、還沒交卷的人；累計最多 300 分鐘 */
  x_addTime: async (b) => {
    await needTeacher();
    const [sid, s] = await xSessionDoc(b.sessionId);
    if (s.released) fail('成績已公布，不能加時 / Results already released');
    const email = String(b.email || '').trim().toLowerCase(), add = Math.round(Number(b.minutes));
    if (!(add >= 1 && add <= 120)) fail('一次加 1–120 分鐘 / Add 1–120 minutes');
    const path = `v3sessions/${sid}/attempts/${email}`;
    const a = await S.get(path) || fail('這位專員還沒開始作答 / Not started yet');
    if (a.submittedAt) fail('這位專員已經交卷，不能加時 / Already submitted');
    const extraMin = (Number(a.extraMin) || 0) + add;
    if (extraMin > 300) fail('個別加時累計最多 300 分鐘 / At most 300 extra minutes');
    await S.update(path, { extraMin });
    return { extraMin, overEnd: a.startedAt + (s.minutes + extraMin) * 60000 > s.endAt };
  },

  x_end: async (b) => {
    await needTeacher();
    const [sid] = await xSessionDoc(b.sessionId), t = now();
    await S.batch([{ op: 'update', path: 'v3sessions/' + sid, data: { ended: true, endAt: S.ts(t) } },
      { op: 'update', path: 'meta/v3SessionIndex', data: { ['items.' + sid + '.ended']: true, ['items.' + sid + '.endAt']: t } }]);
    return { sessionId: sid };
  },

  /** 練習（統一檢討）：講師公布解答後，交過卷的專員看得到正解與詳解 */
  x_openAnswers: async (b) => {
    await needTeacher();
    const [sid, s] = await xSessionDoc(b.sessionId);
    if (s.mode !== 'practice') fail('只有練習可以公布解答；考試請公布成績 / Practice only');
    const on = b.open !== false;
    await S.batch([{ op: 'update', path: 'v3sessions/' + sid, data: { answersOpen: on } },
      { op: 'update', path: 'meta/v3SessionIndex', data: { ['items.' + sid + '.answersOpen']: on } }]);
    return { answersOpen: on };
  },

  x_grade: async (b) => {
    const m = await needTeacher();
    const [sid] = await xSessionDoc(b.sessionId);
    const email = String(b.email || '').toLowerCase();
    const scores = {};
    Object.entries(b.scores || {}).forEach(([k, v]) => { if (/^\d+:[\w-]{1,20}$/.test(k)) scores[k] = v === '' || v === null ? null : Number(v); });
    await S.set(`v3sessions/${sid}/grades/${email}`, { scores, by: m.email, at: now() }, true);
    return { ok: true };
  },

  /**
   * 補寫錯題題號（2026-12-24，管理員在「設定 → 系統設定」按一次）：12-24 以前公布的測驗，專員的成績沒有存錯題題號，「要複習」只看得到分數。
   * 只補 v3results 的 wrong，不動分數、不動測驗狀態。
   */
  x_fillWrong: async () => {
    const m = await whoAmI();
    if (!m.isAdmin) fail('只有管理員可以補寫 / Admins only');
    const all = (await S.list('v3sessions')).filter((s) => s.released);
    let n = 0;
    for (const s of all) {
      const [key, atts] = await Promise.all([S.get(`v3sessions/${s.id}/paper/key`), S.list(`v3sessions/${s.id}/attempts`)]);
      const res = await Promise.all(atts.filter((a) => a.submittedAt).map((a) => S.get(`v3results/${s.id}_${a.id}`).then((r) => (r ? { id: a.id, r } : null)).catch(() => null)));
      const ops = res.filter((y) => y && !Array.isArray(y.r.wrong)).map((y) => ({ op: 'update', path: `v3results/${s.id}_${y.id}`, data: { wrong: xWrongNos(key || {}, y.r.detail || {}) } }));
      if (ops.length) { await S.batch(ops); n += ops.length; }
    }
    return { sessions: all.length, filled: n };
  },

  /** 考試：公布成績（寫 v3results 給專員看；專員也讀得到正解與詳解） */
  x_release: async (b) => {
    const m = await needTeacher();
    const [sid, s] = await xSessionDoc(b.sessionId), t = now();
    if (s.mode !== 'exam') fail('練習不計分，請用「公布解答」 / Exams only');
    if (sessionState(s, t) === 'open' || sessionState(s, t) === 'scheduled') fail('測驗結束後才能公布成績 / End the quiz first');
    const [atts, key, grades] = await Promise.all([S.list(`v3sessions/${sid}/attempts`), S.get(`v3sessions/${sid}/paper/key`), S.list(`v3sessions/${sid}/grades`)]);
    const ops = atts.filter((a) => a.submittedAt).map((a) => {
      const r = xScore(key || {}, a, grades.find((g) => g.id === a.id));
      return { op: 'set', path: `v3results/${sid}_${a.id}`, data: { email: a.id, sessionId: sid, title: s.title, score: r.score, total: r.total, raw: r.raw, rawTotal: r.rawTotal, detail: r.detail, wrong: xWrongNos(key || {}, r.detail), releasedAt: t, releasedBy: m.email } };
    });
    const scores = Object.fromEntries(ops.map((o) => [o.data.email, o.data.score]));
    ops.push({ op: 'update', path: 'v3sessions/' + sid, data: { released: true, releasedAt: t } },
      { op: 'update', path: 'meta/v3SessionIndex', data: { ['items.' + sid + '.released']: true } });
    await S.batch(ops);
    // 2026-12-22d：公布時就存結果摘要，RRACT 排程不用等講師打開歷史成績
    try { const s2 = Object.assign({}, s, { released: true }); await xSaveSummary(sid, s2, await xResultsOf(sid, s2), t); } catch (e) { console.warn('summary', sid, e); }
    return { released: ops.length - 2, nt: await ntRelease(sid, ntRes(s, scores), t) };
  },

  /**
   * 退回重考（2026-11-26 Chris）：原本的作答、足跡、分數搬到 returned 保存（不再計分），專員可以在測驗開放期間從頭重新作答（重新計時）。
   * 例如專員被誤交卷。成績已公布要先取消公布；測驗已結束要先延長結束時間，專員才進得去。
   */
  x_returnAttempt: async (b) => {
    const m = await needRetake();
    const [sid, s] = await xSessionDoc(b.sessionId), email = String(b.email || '').trim().toLowerCase();
    const reason = String(b.reason || '').trim().slice(0, 200);
    if (!reason) fail('請填退回原因 / A reason is required');
    if (s.released) fail('成績已公布，請先取消公布 / Withdraw the results first');
    const a = await S.get(`v3sessions/${sid}/attempts/${email}`) || fail('這位專員還沒有作答紀錄 / No attempt to return');
    const g = await S.get(`v3sessions/${sid}/grades/${email}`), t = now();
    await S.batch([
      { op: 'set', path: `v3sessions/${sid}/returned/${email}_${t}`, data: { email, attempt: a, grades: g || null, reason, by: m.email, at: t } },
      { op: 'update', path: 'v3sessions/' + sid, data: { retakeLog: ((s.retakeLog || []).concat({ email, by: m.email, at: t, reason })).slice(-200) } },
      { op: 'del', path: `v3sessions/${sid}/attempts/${email}` }, { op: 'del', path: `v3sessions/${sid}/grades/${email}` }]);
    const open = sessionState(s, t) === 'open';
    return { returned: email, sessionOpen: open, hint: open ? '' : '測驗已結束，專員進不去；請先延長結束時間 / The quiz is closed: extend the end time first' };
  },
  x_delete: async (b) => {
    await needDelete('session');
    const [sid] = await xSessionDoc(b.sessionId);
    const [atts, grades, imgs, sops, rets] = await Promise.all(['attempts', 'grades', 'images', 'sops', 'returned'].map((c) => S.list(`v3sessions/${sid}/${c}`).catch(() => [])));
    const ops = sops.map((x) => ({ op: 'del', path: `v3sessions/${sid}/sops/${x.id}` }));
    rets.forEach((x) => ops.push({ op: 'del', path: `v3sessions/${sid}/returned/${x.id}` }));
    atts.forEach((a) => ops.push({ op: 'del', path: `v3sessions/${sid}/attempts/${a.id}` }, { op: 'del', path: `v3results/${sid}_${a.id}` }));
    grades.forEach((g) => ops.push({ op: 'del', path: `v3sessions/${sid}/grades/${g.id}` }));
    imgs.forEach((im) => { for (let i = 0; i < (im.n || 0); i++) ops.push({ op: 'del', path: `v3sessions/${sid}/images/${im.id}/chunks/${i}` }); ops.push({ op: 'del', path: `v3sessions/${sid}/images/${im.id}` }); });
    ops.push({ op: 'del', path: `v3sessions/${sid}/summary/main` });     // 結果摘要（2026-12-14）
    ops.push({ op: 'del', path: `v3sessions/${sid}/paper/public` }, { op: 'del', path: `v3sessions/${sid}/paper/key` }, { op: 'del', path: 'v3sessions/' + sid },
      { op: 'update', path: 'meta/v3SessionIndex', data: { ['items.' + sid]: S.deleteField() } });
    await S.batch(ops);
    await ntDrop(sid);
    return { sessionId: sid };
  },

  // ── 專員 ──
  x_mine: async () => {
    const m = await whoAmI(), t = now();
    const rows = await S.query('v3sessions', 'assignees', 'array-contains', m.email);
    const atts = await Promise.all(rows.map((s) => S.get(`v3sessions/${s.id}/attempts/${m.email}`).catch(() => null)));
    const res = await Promise.all(rows.map((s) => (s.released ? S.get(`v3results/${s.id}_${m.email}`).catch(() => null) : null)));
    return { serverNow: t, sessions: rows.map((s, i) => Object.assign(xSessionOut(s.id, s, t), { attempt: attemptOut(s, atts[i], t), score: res[i] ? res[i].score : null, total: res[i] ? res[i].total : null, wrong: res[i] ? res[i].wrong || null : null }))
      .sort((a, b) => b.sessionId.localeCompare(a.sessionId)) };
  },

  /** 進入測驗：作答中就帶出試卷與已存的作答 */
  x_open: async (b) => {
    const m = await whoAmI();
    const [sid, s] = await xSessionDoc(b.sessionId); requireAssigned(s, m);
    const t = now(), a = await S.get(`v3sessions/${sid}/attempts/${m.email}`), att = attemptOut(s, a, t);
    const out = { serverNow: t, session: xSessionOut(sid, s, t), attempt: att, graceMin: s.graceMin || GRACE_MIN };
    if (att.status === 'in_progress') Object.assign(out, { paper: (await S.get(`v3sessions/${sid}/paper/public`)) || { cases: [] }, answers: a.answers || {}, track: xTrackOut(a.track) || null });
    return out;
  },

  /** 開始作答：開始時間由伺服器記錄（規則強制） */
  x_start: async (b) => {
    const m = await whoAmI();
    const [sid, s] = await xSessionDoc(b.sessionId); requireAssigned(s, m);
    const path = `v3sessions/${sid}/attempts/${m.email}`;
    if (!(await S.get(path))) {
      const st = sessionState(s, now());
      if (st === 'scheduled') fail('測驗尚未開始 / The quiz has not started yet');
      if (st !== 'open') fail('測驗已結束 / The quiz has ended');
      await S.set(path, { email: m.email, startedAt: S.serverTime(), submittedAt: null, answers: {}, autoSubmitted: false, track: '', savedAt: S.serverTime() });
    }
    return ACTIONS.x_open(b);
  },

  /** 自動儲存（交卷前）：作答＋足跡 */
  x_save: async (b) => {
    const m = await whoAmI();
    const [sid, s] = await xSessionDoc(b.sessionId); requireAssigned(s, m);
    const path = `v3sessions/${sid}/attempts/${m.email}`;
    try { await S.update(path, { answers: xAnswersIn(b.answers, (s.caseIds || []).length), track: xTrackIn(b.track), savedAt: S.serverTime() }); }
    catch (e) { if (/permission/i.test(String(e.code || e.message))) fail('已超過作答時間或已交卷 / The quiz is closed'); throw e; }
    return { savedAt: now() };
  },

  x_submit: async (b) => {
    const m = await whoAmI();
    const [sid, s] = await xSessionDoc(b.sessionId); requireAssigned(s, m);
    const path = `v3sessions/${sid}/attempts/${m.email}`;
    const a = await S.get(path) || fail('尚未開始作答 / You have not started this quiz');
    if (a.submittedAt) return { attempt: attemptOut(s, a, now()), already: true };
    try { await S.update(path, { answers: xAnswersIn(b.answers, (s.caseIds || []).length), track: xTrackIn(b.track), savedAt: S.serverTime(), submittedAt: S.serverTime(), autoSubmitted: !!b.auto }); }
    catch (e) { if (/permission/i.test(String(e.code || e.message))) fail('已超過交卷時間 / The submission window has closed'); throw e; }
    return { attempt: attemptOut(s, await S.get(path), now()) };
  },

  x_status: async (b) => {
    const m = await whoAmI();
    const [sid, s] = await xSessionDoc(b.sessionId); requireAssigned(s, m);
    const t = now();
    return { serverNow: t, state: sessionState(s, t), attempt: attemptOut(s, await S.get(`v3sessions/${sid}/attempts/${m.email}`), t) };
  },

  /** 交卷後：自己的作答＋試卷；解答（練習隨時檢討、講師公布解答、考試公布成績後）由規則決定讀不讀得到 */
  x_result: async (b) => {
    const m = await whoAmI();
    const [sid, s] = await xSessionDoc(b.sessionId); requireAssigned(s, m);
    const t = now(), a = await S.get(`v3sessions/${sid}/attempts/${m.email}`);
    const att = attemptOut(s, a, t);
    if (!a || !a.submittedAt) return { serverNow: t, session: xSessionOut(sid, s, t), attempt: att };
    const reveal = s.mode === 'practice' ? (s.review === 'instant' || !!s.answersOpen) : !!s.released;
    const [pub, key, res] = await Promise.all([S.get(`v3sessions/${sid}/paper/public`),
      reveal ? S.get(`v3sessions/${sid}/paper/key`).catch(() => null) : null,
      s.released ? S.get(`v3results/${sid}_${m.email}`).catch(() => null) : null]);
    return { serverNow: t, session: xSessionOut(sid, s, t), attempt: att, answers: a.answers || {}, paper: pub || { cases: [] }, key: key || null, result: res || null };
  },

  /** SOP 路徑題組用的 SOP（發佈時做的專員版）：{ taskbot: 整份 } */
  x_sops: async (b) => {
    const m = await whoAmI();
    const [sid, s] = await xSessionDoc(b.sessionId);
    if (!m.isTeacher) requireAssigned(s, m);
    return { sops: await xSessionSops(sid, s) };   // 重新整理、再打開不重讀（2026-12-14d）
  },

  /** 補充資訊圖片（測驗裡的那份） */
  x_img: async (b) => {
    await whoAmI();
    const [sid] = await xSessionDoc(b.sessionId);
    const id = String(b.ref || '').replace(/^v3img:/, '');
    const im = await S.get(`v3sessions/${sid}/images/${id}`) || fail('找不到圖片 / Image not found');
    const parts = await Promise.all(Array.from({ length: im.n || 0 }, (_, i) => S.get(`v3sessions/${sid}/images/${id}/chunks/${i}`)));
    return { dataUrl: parts.map((p) => (p && p.d) || '').join('') };
  },
};
Object.assign(ACTIONS, EXAM);

/** 足跡的「需要留意」：講師的足跡卡、成績頁、匯出共用 */
function xFlags(track, i, ans, keyCase) {
  const t = (track && track.c && track.c[i]) || {}, b = t.b || {}, sTab = t.s || {}, md = t.m || {};
  const flags = [], mods = (keyCase && keyCase.mods) || [], keys = mods.map((m) => i + ':' + m.id);
  const mcs = mods.filter((m) => m.type === 'mc');
  const allRight = mcs.length && mcs.every((m) => mcOk(m, ((ans || {}).mc || {})[m.id]));
  const seen = Object.values(b).filter((x) => x >= 2).length + Object.entries(sTab).filter(([k, x]) => k !== 'quiz' && x >= 2).length;
  if ((t.t || 0) < 60 && Object.keys((ans || {}).mc || {}).length) flags.push(`這個案件只看了 ${t.t || 0} 秒就作答`);
  if (allRight && seen <= 2 && !Object.keys(md).length) flags.push(`選擇題全對，但只看了 ${seen} 個區塊、沒有打開照片或影片`);
  ((track && track.lv) || []).forEach(([at, dur]) => {
    if (dur < 20) return;
    const back = at + dur, m = Math.floor(dur / 60), s2 = String(dur % 60).padStart(2, '0');
    if (keys.some((k) => (((track.ed || {})[k]) || []).some((x) => x >= back && x <= back + 30))) flags.push(`離開頁面 ${m}:${s2} 後回來，30 秒內作答`);
  });
  keys.forEach((k) => { const p = ((track && track.ps) || {})[k]; if (p && p[1] >= 30) flags.push(`簡答題貼上 ${p[1]} 字（${p[0]} 次）`); });
  return [...new Set(flags)];
}

/** DMS 考題測驗的成績：每位專員（分數、百分比、錯在哪、足跡摘要）＋每題答對率；練習只看單選答對率 */
async function xResultsOf(sid, s) {
  const [atts, key, grades, line] = await Promise.all([S.list(`v3sessions/${sid}/attempts`), S.get(`v3sessions/${sid}/paper/key`), S.list(`v3sessions/${sid}/grades`), coachLine()]);
  const t = now(), practice = s.mode === 'practice', kc = (key && key.cases) || [];
  // 每個案件的題數都一樣才有 Q1、Q2…（2026-12-21）
  const qn = kc.length && kc.every((c) => (c.mods || []).length === kc[0].mods.length) ? kc[0].mods.length : 0;
  const det = {};
  const rows = (s.assignees || []).map((email) => {
    const a = atts.find((x) => x.id === email), st = attemptOut(s, a, t);
    if (st.status !== 'submitted') return { email, absence: sessionState(s, t) === 'open' ? null : absOf(s, email), status: st.status === 'not_started' && !['open', 'scheduled'].includes(sessionState(s, t)) ? 'expired' : st.status, score: null, total: null, pct: null, mcRate: null, wrong: [], flags: [], secs: 0, leaves: 0, leaveSecs: 0, extraMin: (a && Number(a.extraMin)) || 0 };
    const r = xScore(key || {}, a, grades.find((x) => x.id === email)), track = xTrackOut(a.track) || {};
    det[email] = r.detail;
    const nts = notesOf(grades.find((x) => x.id === email));      // 錯誤註記（2026-12-22）
    const wrong = [];
    const rt = xRight(key || {}, a, grades.find((x) => x.id === email));
    kc.forEach((c, i) => c.mods.forEach((m, qi) => {
      const got = r.detail[i + ':' + m.id];
      // 練習：逐題判定（所有題型共用 qRight），答錯的列進「錯在哪」、還沒判定的不列
      if (practice) { if (qRight(m, (a.answers || {})[i], undefined) === false) wrong.push({ k: i + ':' + m.id, c: i + 1, q: qi + 1, label: `案件${i + 1} 第${qi + 1}題` }); return; }
      if (got === null) wrong.push({ k: i + ':' + m.id, c: i + 1, q: qi + 1, label: `案件${i + 1} 第${qi + 1}題`, pending: true });
      else if (got < m.points - 1e-9) wrong.push({ k: i + ':' + m.id, c: i + 1, q: qi + 1, label: `案件${i + 1} 第${qi + 1}題`, partial: got > 0 });
    }));
    const lv = track.lv || [], pct = r.total ? r2((r.score / r.total) * 100) : null;
    // 每題得分比例（長期追蹤的 Q1、Q2 用）：考試＝得分÷配分（待給分＝null）；練習＝答對 1、答錯 0、還沒判定 null
    //   2026-12-21：依「每個案件裡的題號」對應（Q1＝每個案件的第 1 題），同一題號跨案件取平均；每個案件題數不一樣就不算（qv＝[]）
    const one = (m, i) => {
      if (practice) { const ok = qRight(m, (a.answers || {})[i], undefined); return ok === true ? 1 : ok === false ? 0 : null; }
      const got = r.detail[i + ':' + m.id];
      return got === null || got === undefined || !m.points ? null : got / m.points;
    };
    const qv = Array.from({ length: qn }, (_, k) => {
      const v = kc.map((c, i) => one(c.mods[k], i)).filter((n) => n !== null);
      return v.length ? r2(v.reduce((n, x) => n + x, 0) / v.length) : null;
    });
    return { email, status: 'submitted', qv, score: practice ? null : r.score, total: practice ? null : r.total, pct: practice ? null : pct, pending: practice ? 0 : r.pending,
      raw: practice ? null : r.raw, rawTotal: practice ? null : r.rawTotal,
      coaching: !practice && pct !== null && pct < line, mcRate: rt.n ? r2(rt.ok / rt.n) : null, rightWait: rt.wait, wrong,
      // 錯誤註記（2026-12-22）：[{ k: '案件序:題', label, r, t }]，只留現在還沒拿滿分的題目
      notes: kc.flatMap((c, i) => c.mods.map((m, qi) => ({ m, i, qi, k: i + ':' + m.id }))).filter((x) => nts[x.k] && noteable(x.m, r.detail[x.k], (a.answers || {})[x.i]))
        .map((x) => ({ k: x.k, label: `案件${x.i + 1} 第${x.qi + 1}題`, r: nts[x.k].r, t: nts[x.k].t.slice(0, 200) })),
      flags: kc.flatMap((c, i) => xFlags(track, i, (a.answers || {})[i] || {}, c).map((f) => `案件${i + 1}：${f}`)),
      secs: Object.values(track.c || {}).reduce((n, c) => n + (c.t || 0), 0), leaves: lv.length, leaveSecs: lv.reduce((n, x) => n + x[1], 0),
      startedAt: st.startedAt, submittedAt: st.submittedAt, autoSubmitted: st.autoSubmitted, extraMin: Number(a.extraMin) || 0 };
  });
  const done = rows.filter((x) => x.status === 'submitted');
  const questions = kc.flatMap((c, i) => c.mods.map((m, qi) => {
    const got = done.map((x) => det[x.email][i + ':' + m.id]).filter((v) => v !== null && v !== undefined);
    // 錯誤註記（2026-12-22）：need＝沒拿滿分的人數、noted＝已註記、reasons＝{ 原因: 人數 }
    const k = i + ':' + m.id, need = done.filter((x) => noteable(m, det[x.email][k], ((atts.find((y) => y.id === x.email) || {}).answers || {})[i])).length, reasons = {};
    done.forEach((x) => x.notes.filter((n) => n.k === k).forEach((n) => { reasons[n.r] = (reasons[n.r] || 0) + 1; }));
    return { key: k, caseNo: i + 1, caseId: c.caseId, no: qi + 1, type: m.type, q: m.q, points: m.points,
      rate: got.length && m.points ? r2(got.reduce((n, v) => n + v / m.points, 0) / got.length) : null, graded: got.length,
      need, noted: Object.values(reasons).reduce((n, v) => n + v, 0), reasons };
  }));
  const pcts = done.map((x) => x.pct).filter((v) => v !== null).sort((a, b) => a - b);
  const mid = pcts.length ? (pcts.length % 2 ? pcts[(pcts.length - 1) / 2] : (pcts[pcts.length / 2 - 1] + pcts[pcts.length / 2]) / 2) : null;
  const rates = done.map((x) => x.mcRate).filter((v) => v !== null);
  rows.forEach((r) => { r.retakes = retakesOf(s, r.email); });      // 退回重考紀錄（誰、何時、原因）
  return { session: xSessionOut(sid, s, t), coachLine: line, rows, questions,
    // 2026-12-14：excused＝有標註原因（免考）、missed＝結束後沒交卷也沒標註（缺考）；應考＝發出－免考
    stats: { assigned: rows.length, submitted: done.length, excused: rows.filter((x) => x.absence).length,
      missed: sessionState(s, t) === 'open' ? 0 : rows.filter((x) => x.status !== 'submitted' && !x.absence).length, auto: done.filter((x) => x.autoSubmitted).length, coaching: done.filter((x) => x.coaching).length,
      avg: pcts.length ? r2(pcts.reduce((n, v) => n + v, 0) / pcts.length) : null, median: mid === null ? null : r2(mid),
      max: pcts.length ? pcts[pcts.length - 1] : null, min: pcts.length ? pcts[0] : null, flagged: done.filter((x) => x.flags.length).length,
      mcRate: rates.length ? r2(rates.reduce((n, v) => n + v, 0) / rates.length) : null,
      // 每題正確率（2026-12-21 依每個案件裡的題號）：交卷的人該題號得分比例的平均；qn＝每個案件的題數（不一樣＝0）
      qn, qmix: kc.length > 0 && !qn,
      qrates: Array.from({ length: qn }, (_, k) => { const v = done.map((x) => x.qv[k]).filter((n) => n !== null && n !== undefined); return v.length ? r2(v.reduce((n, x) => n + x, 0) / v.length) : null; }) } };
}

// ───────── RRACT 串接：長期追蹤的建議立案（2026-12-18 Chris）─────────
// RRTP 頁面同時登入 RRACT（第二個 Firebase app，同一個公司 Google 帳號）：
//   讀 RRACT 的路線設定（達標分數、近幾次）、測驗改善單摘要（進行中的人不列入、結案日之後重新累計）、待建立的立案申請
//   「確認立案」寫一筆 RRACT intakes/{id}（pending），在 RRACT 確認畫面按「建立」才開單；「不立案」時把待建立的申請改成 void
//   12/21：「確認立案」直接在 RRACT 開單（rractOpen），不用再到 RRACT 按「建立」；intakes 照樣留一筆、開好後改成 created
// 不立案、排除某次考試的決定存在 RRTP：x_lt/{email}.log（只新增）
let RA = null;
async function rractConn() {
  if (RA) return RA;
  const rc = CFG.rract && CFG.rract.firebase;
  if (!rc) fail('config.js 沒有 RRACT 設定 / RRACT is not configured');
  const [{ initializeApp, getApps }, A, F] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
  const app = getApps().find((a) => a.name === 'rract') || initializeApp(rc, 'rract');
  const auth = A.getAuth(app);
  await auth.authStateReady();
  RA = { app, auth, db: F.getFirestore(app), A, F };
  return RA;
}
/** RRACT 登入狀態：和 RRTP 同一個帳號才算；不同帳號先登出。有這次登入的 Google 憑證就自動登入 */
async function rractUser() {
  const r = await rractConn(), u = r.auth.currentUser;
  if (u && String(u.email || '').toLowerCase() === currentEmail) return u;
  if (u) await r.A.signOut(r.auth);
  if (GOOGLE_ID_TOKEN) {
    try { const c = await r.A.signInWithCredential(r.auth, r.A.GoogleAuthProvider.credential(GOOGLE_ID_TOKEN)); if (String(c.user.email || '').toLowerCase() === currentEmail) return c.user; await r.A.signOut(r.auth); }
    catch (e) { console.warn('RRACT 自動登入失敗，改用登入視窗', e.code || e.message); }
    GOOGLE_ID_TOKEN = '';
  }
  return null;
}
const rractNorm = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : Array.isArray(v) ? v.map(rractNorm) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rractNorm(x)])) : v);
const rractFail = (e) => {
  if (e && e.code === 'permission-denied') fail('你的帳號在 RRACT 沒有 TW 權限，請 RRACT 管理員把你加進使用者名單 / No TW access in RRACT');
  throw e;
};
// 預覽模式：RRACT 用記憶體假資料（進行中、已結案各一位，方便看畫面）
const PV_RRACT_KEY = 'rrqp2:preview-rract';
function pvRract() {
  let d = null;
  try { d = JSON.parse(sessionStorage.getItem(PV_RRACT_KEY) || 'null'); } catch (_) { /* */ }
  if (!d) d = { routes: pvRractConf('', 'x@x').cf.routes, units: {}, cases: [], intakes: {} };
  return d;
}
const pvRractSave = (d) => { try { sessionStorage.setItem(PV_RRACT_KEY, JSON.stringify(d)); } catch (_) { /* */ } };
const LT_RET = { improved: 1, disposed: 1 };   // 這兩種結案：之後要累積 n 次新的有效考試才重新評估；終止（cancelled）跟不立案一樣，下一次考試就重新評估

// ───────── 確認立案直接在 RRACT 開單（2026-12-21 Chris）─────────
// 講師在長期追蹤看過成績、按「確認立案」就直接開出 RRACT 測驗改善單，不用再到 RRACT 確認畫面按「建立」。
// 用講師自己的 RRACT 帳號寫入（和寫 intakes 同一個登入）：RRACT 規則本來就允許 TW 開單（cases、caseSummaries、log、meta/counters），規則不用改。
// 下面照搬 RRACT db.js（RRACT-dev-2026-12-22a；12/23h 加 quizRoute、代理人、關注人）的 c_create、in_create、resolveStep、enterStep、monSnapshot、summaryOf；
// RRACT 改這幾段時要一起改這裡（Python 排程也照搬了 enterStep、resolveStep）。
const RK = (() => {
  const DAY = 86400e3;
  const uniq = (a) => [...new Set(a.filter(Boolean))];
  const filled = (v) => v != null && String(v).trim() !== '';
  const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const mdOf = (ms) => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const logId = () => now() + '-' + Math.random().toString(36).slice(2, 7);
  const KIND_DEFAULT = { error: { source: true, sopNode: true, l2: true, rids: true }, perf: { source: false, sopNode: false, l2: false, rids: false } };
  const typeShow = (ct) => Object.assign({}, KIND_DEFAULT[(ct && ct.kind) || 'error'], (ct && ct.show) || {});
  // 第 1 站欄位組：RRACT 程式裡的 QINFO 預設；設定頁改過的（config/main.fields）以設定為準
  const QINFO = { name: { zh: '測驗未達標資料', en: 'Quiz gap details' }, fields: [
    { key: 'trigger', lv: 'member', type: 'text', req: true, name: { zh: '觸發原因（未達標原因）', en: 'Trigger (why flagged)' } },
    { key: 'recent', lv: 'member', type: 'line', req: true, name: { zh: '近期正確率', en: 'Recent accuracy' } },
    { key: 'q1', lv: 'member', type: 'line', req: false, name: { zh: 'Q1 真實退貨原因正確率', en: 'Q1 real return reason accuracy' } },
    { key: 'q2', lv: 'member', type: 'line', req: false, name: { zh: 'Q2 協議判定正確率', en: 'Q2 agreement accuracy' } },
    { key: 'std', lv: 'member', type: 'line', req: true, name: { zh: '達標標準', en: 'Pass standard' } },
    { key: 'wj', lv: 'member', type: 'line', req: false, name: { zh: '關聯 WJ 案件（選填）', en: 'Related WJ case (optional)' } },
  ] };
  const groupOf = (cf, g) => { const o = ((cf && cf.fields) || {})[g]; if (o) return o.deleted ? null : o; return g === 'QINFO' ? QINFO : null; };

  const activeMembers = (c) => (c.members || []).filter((m) => m.status !== 'removed');
  const stepOf = (c, no) => c.snap.steps.find((s) => s.no === no);
  const onLeave = (u, t) => !!(u && u.leave && u.leave.from && t >= u.leave.from && t <= (u.leave.to || u.leave.from) + DAY - 1);
  function delegateOf(email, us, avoid, t) {
    const u = us[email];
    if (!u || !onLeave(u, t)) return { email, actingFor: '' };
    for (const d of u.delegates || []) if (us[d] && us[d].active !== false && !onLeave(us[d], t) && !avoid.includes(d)) return { email: d, actingFor: email };
    if (u.sup && !avoid.includes(u.sup)) return { email: u.sup, actingFor: email };
    return { email, actingFor: '' };
  }
  // 2026-12-23d：RRACT 12/23h 的代理人（隨時可以代為處理）和關注人（路徑設定，只能看）
  function deputiesOf(c, us) {
    const as = c.assignees || [], ms = activeMembers(c).map((m) => m.email), out = [];
    as.forEach((a) => {
      const p = a.actingFor || a.email, mid = a.mid || '';
      ((us[p] || {}).delegates || []).forEach((d) => {
        if (!us[d] || us[d].active === false || ms.includes(d) || as.some((x) => x.email === d && (!x.mid || x.mid === mid)) || out.some((x) => x.email === d && x.mid === mid)) return;
        out.push({ email: d, for: p, mid });
      });
    });
    return out;
  }
  function watchersOf(c, us) {
    const ms = activeMembers(c).map((m) => m.email), sup = (e) => (us[e] || {}).sup;
    return ((c.snap || {}).watch || []).flatMap((r) => (r === 'initiator' ? [c.initiator] : r === 'initiator_sup' ? [sup(c.initiator)] : r === 'member_tl' ? ms.map(sup) : r === 'tl_sup' ? ms.map((e) => sup(sup(e)))
      : r.startsWith('unit:') ? Object.keys(us).filter((e) => us[e].unit === r.slice(5)) : [])).filter((e) => e && us[e] && us[e].active !== false && !ms.includes(e));
  }
  function conflictSet(c, us) { const ms = activeMembers(c).map((m) => m.email); return uniq(ms.concat(ms.map((e) => (us[e] || {}).sup))); }
  function resolveStep(step, c, us, t, cf) {
    const rule = String(step.assignee || '');
    const sod = step.action === 'check' || step.action === 'close';
    const avoid = sod ? conflictSet(c, us) : [];
    let raw = [];
    if (rule === 'initiator') raw = [{ email: c.initiator }];
    else if (rule === 'initiator_sup') raw = [{ email: (us[c.initiator] || {}).sup }];
    else if (rule === 'member') raw = activeMembers(c).map((m) => ({ email: m.email, mid: m.id }));
    else if (rule === 'member_tl') raw = activeMembers(c).map((m) => ({ email: (us[m.email] || {}).sup, mid: m.id }));
    else if (rule.startsWith('unit:')) raw = Object.entries(us).filter(([, u]) => u.unit === rule.slice(5) && u.active !== false).map(([e]) => ({ email: e }));
    raw = raw.filter((r) => r.email);
    const out = [];
    raw.forEach((r) => {
      const d = delegateOf(r.email, us, avoid, t);
      if (avoid.includes(d.email)) return;
      out.push(Object.assign({ mid: r.mid || '' }, d));
    });
    if (!out.length) {
      const nm = (e) => ((us[e] || {}).name) || e;
      const why = [], whyEn = [];
      if (rule === 'initiator_sup') {
        const sup = (us[c.initiator] || {}).sup;
        if (!sup) { why.push(`啟案人 ${nm(c.initiator)} 沒有設定直屬主管`); whyEn.push(`initiator ${nm(c.initiator)} has no supervisor`); }
      } else if (rule === 'member' || rule === 'member_tl') {
        if (!activeMembers(c).length) { why.push('還沒有加入成員'); whyEn.push('no members yet'); }
        if (rule === 'member_tl') activeMembers(c).forEach((m) => {
          const sup = (us[m.email] || {}).sup;
          if (!sup) { why.push(`${nm(m.email)} 沒有設定直屬主管`); whyEn.push(`${nm(m.email)} has no supervisor`); }
          else if (!us[sup] || us[sup].active === false) { why.push(`${nm(m.email)} 的直屬主管 ${sup} 不在名單或已停用`); whyEn.push(`supervisor ${sup} of ${nm(m.email)} is not in the list or inactive`); }
        });
      } else if (rule.startsWith('unit:')) {
        const code = rule.slice(5), un = ((cf && cf.units) || {})[code] || {};
        if (!raw.length) { why.push(`執行人是「${un.zh || code}」單位，但這個單位目前沒有在職的人`); whyEn.push(`unit "${un.en || code}" has no active people`); }
      }
      if (!why.length && raw.length) { why.push('可以處理的人都是成員或成員的直屬主管（職責分離）'); whyEn.push('everyone eligible is a member or a member\'s supervisor (separation of duties)'); }
      if (!why.length) { why.push('執行人沒有設定'); whyEn.push('no assignee rule'); }
      fail(`第 ${step.no} 站「${step.name.zh}」找不到處理的人：${why.join('；')} / Step ${step.no} "${step.name.en}": ${whyEn.join('; ')}`);
    }
    return out;
  }
  function addDue(from, days, step, cf) {
    if (!(step && step.dueUnit === 'work')) return from + days * DAY;
    let t = from, n = 0;
    while (n < days) { t += DAY; if (!dayOff(t, cf)) n++; }
    return t;
  }
  function dayOff(t, cf) { const h = (cf || {}).holidays || {}, k = dayKey(t), wd = new Date(t).getDay(); return (h.on || []).includes(k) ? false : (h.off || []).includes(k) || wd === 0 || wd === 6; }
  /** 這一站的期限（2026-12-30）：幾天就往後加；「當天」（dueDay＝截止時間，例如 18:00）是台灣時間當天那個時間，過了或工作天的站遇到假日就往後一天；都沒設回傳 0。和 RRACT db.js 的 stepDue 一樣，要一起改 */
  function stepDue(from, step, cf) {
    if (step.due) return addDue(from, step.due, step, cf);
    if (!step.dueDay) return 0;
    const [h, m] = step.dueDay.split(':').map(Number), tw = 8 * 3600e3;
    let t = Math.floor((from + tw) / DAY) * DAY - tw + h * 3600e3 + m * 60e3;
    while (t <= from || (step.dueUnit === 'work' && dayOff(t, cf))) t += DAY;
    return t;
  }
  function enterStep(c, no, us, cf) {
    delete c.retFlag;
    const step = stepOf(c, no);
    if (!step) { c.status = 'closed'; c.assignees = []; c.due = 0; return; }
    c.step = no; c.stepAt = now(); c.done = {};
    c.assignees = resolveStep(step, c, us, now(), cf);
    c.due = stepDue(now(), step, cf);
    if (step.action === 'monitor' && c.monitor) {
      if (!c.monitor.startAt) c.monitor.startAt = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
      if (!c.monitor.endAt || c.monitor.endAt < now()) c.monitor.endAt = c.monitor.startAt + (c.monitor.days || step.due || 14) * DAY;
      c.due = c.monitor.endAt;
      if (c.monitor.items.some((it) => it.type === 'score')) c.due = c.monitor.endAt + DAY - 1;
    }
  }
  const clampR = (v, def, min, max) => { let x = v == null || v === '' ? NaN : Number(v); if (!Number.isFinite(x)) x = def;
    return min != null && max != null ? Math.min(Math.max(x, min), max) : def; };
  const extraKey = (it) => (it.type === 'daily' ? 'minDays' : it.type === 'rate' ? 'minSample' : it.type === 'score' ? 'times' : '');
  function monSnapshot(route) {
    const ms = (route.steps || []).find((s) => s.action === 'monitor');
    const period = clampR(undefined, (ms && ms.due) || 14, route.monDaysMin, route.monDaysMax);
    const items = (route.monitorItems || []).map((it) => {
      const x = Object.assign({}, it, { required: true, target: clampR(undefined, it.target, it.min, it.max) });
      const k = extraKey(it);
      if (k) x[k] = clampR(undefined, it[k] != null ? it[k] : (k === 'times' ? 1 : 0), it.extraMin, it.extraMax);
      if (it.type === 'daily' && x.minDays > period) fail(`${it.name.zh}：至少達標天數（${x.minDays}）不能超過觀察期（${period} 天） / days to meet exceed the period`);
      return x;
    });
    return items.length ? { items, days: period, startAt: 0, endAt: 0, small: false, autoItems: items.filter((it) => it.type === 'score' && it.auto).map((it) => it.id) } : null;
  }
  function fieldOn(c, mid, g, f) {
    if (!f.showIf) return true;
    const src = mid === 'case' ? (c.fields.case || {}) : ((c.fields.m || {})[mid] || {});
    const v = ((src[f.showIf.g || g]) || {})[f.showIf.key];
    return (Array.isArray(v) ? v : [v]).some((x) => f.showIf.in.includes(x));
  }
  function missingOf(c, step, cf) {
    const out = [];
    (step.groups || []).forEach((g) => { const G = groupOf(cf, g); (G ? G.fields : []).forEach((f) => {
      if (!f.req) return;
      if (f.lv === 'case') { if (fieldOn(c, 'case', g, f) && !filled(((c.fields.case || {})[g] || {})[f.key])) out.push({ mid: 'case', group: g, key: f.key }); return; }
      activeMembers(c).forEach((m) => { if (fieldOn(c, m.id, g, f) && !filled((((c.fields.m || {})[m.id] || {})[g] || {})[f.key])) out.push({ mid: m.id, group: g, key: f.key }); });
    }); });
    return out;
  }
  function intakeStd(x, r) {
    const it = ((r && r.monitorItems) || []).find((m) => m.type === 'score');
    if (it && it.judge !== 'avg') return `立案後新考的 ${it.times || x.n} 次每次都 ≥ ${it.target}`;
    return `立案後新考的近 ${x.n} 次平均 ≥ ${x.target}`;
  }
  function intakeQinfo(x, r) {
    const sc = (x.scores || []).map((s) => `${mdOf(s.at)} ${s.v}`).join('、');
    const q = x.qavg || [];
    const o = { trigger: `近 ${x.n} 次${x.catName || '晨練'}平均未達標（${sc}），門檻 ${x.target}，平均 ${x.avg}`, recent: String(x.avg), std: intakeStd(x, r) };
    if (q[0] != null) o.q1 = q[0] + '%';
    if (q[1] != null) o.q2 = q[1] + '%';
    return o;
  }
  const intakeTitle = (x, u) => `測驗成績改善 · ${(u && u.name) || String(x.email).replace(/@.*/, '')} · ${dayKey(x.at || now())}`;
  const intakeScenario = (x, r) => `${intakeQinfo(x, r).trigger}。期望${intakeStd(x, r)}。（由 RRTP 長期追蹤建議立案）`;
  function summaryOf(c, us) {
    const step = stepOf(c, c.step) || {};
    const D_OPEN = ['open', 'correcting'];
    return {
      title: c.title, type: c.type, route: c.route, routeName: c.routeName, severity: c.severity, source: c.source, l2: c.l2 || [],
      step: c.step, stepName: step.name || null, action: step.action || '', status: c.status, due: c.due || 0,
      assignees: (c.assignees || []).map((a) => a.email), assigneeNames: (c.assignees || []).map((a) => (us[a.email] || {}).name || a.email),
      dlg: (c.dlg || []).map((a) => a.email), dlgFor: (c.dlg || []).map((a) => (us[a.for] || {}).name || a.for),
      rids: activeMembers(c).flatMap((m) => (m.rids || []).filter((x) => !x.removed).map((x) => x.rid)),
      dWho: uniq((c.disputes || []).filter((d) => D_OPEN.includes(d.status)).flatMap((d) => d.who || [])), dOpen: (c.disputes || []).filter((d) => D_OPEN.includes(d.status)).length,
      members: activeMembers(c).map((m) => m.email), memberNames: activeMembers(c).map((m) => (us[m.email] || {}).name || m.email),
      initiator: c.initiator, initiatorName: (us[c.initiator] || {}).name || c.initiator,
      viewers: c.viewers, createdAt: c.createdAt, updatedAt: c.updatedAt, closedAt: c.closedAt || 0, result: c.result || '',
      batch: c.batch || '', batchN: c.batchN || 0,
      retN: c.status === 'open' && c.retFlag === c.step ? ((c.retN || {})[c.step] || 1) : 0, extN: c.extN || 0, inBr: !!step.branch, termReason: c.termReason || null,
    };
  }
  // 12/22：成員本人不直接放進來，輪到他處理才看得到（和 RRACT 一樣）
  function viewersOf(c, us) {
    const ms = activeMembers(c).map((m) => m.email);
    c.dlg = deputiesOf(c, us);
    return uniq([c.initiator].concat(watchersOf(c, us), c.dlg.map((a) => a.email), ms.map((e) => (us[e] || {}).sup), (c.assignees || []).map((a) => a.email), (c.disputes || []).flatMap((d) => (d.who || []).concat([d.by])), c.viewers || []));
  }

  /**
   * 開單前的檢查和整張單（還沒有單號、還沒寫入）：照 RRACT in_create → c_create 的順序檢查
   * by＝按確認立案的講師（成為啟案人）；x＝立案資料（和 intakes 同格式）；open＝這位專員進行中的測驗改善單號
   * 失敗就丟出和 RRACT 一樣的錯誤訊息，什麼都不寫
   */
  function build({ cf, us, by, x, intakeId, open }) {
    if (!us[x.email]) fail(`${x.email} 不在 RRACT 使用者名單，請先加入 / Not on the RRACT user list`);
    if (open) fail(`${(us[x.email] || {}).name || x.email} 已有進行中的單：${open} / Already has an open case`);
    const rk = quizRoute(cf.routes, us[x.email].unit, x.cat, x.catName) || fail('沒有適用這位專員和這個測驗類別的路徑，請到 RRACT 檢查路徑設定的「適用單位」「測驗類別」 / No active quiz route fits this agent and quiz category');
    const r = cf.routes[rk], ct = (cf.caseTypes || {}).QUIZ || fail('RRACT 沒有測驗成績改善這個案件類型 / Quiz case type not found');
    const show = typeShow(ct);
    const s1 = r.steps[0];
    const unknown = (s1.groups || []).filter((g) => g !== 'QINFO' && !((((cf && cf.fields) || {})[g] || {}).deleted));
    if (unknown.length) fail(`第 1 站有 RRTP 帶不進去的欄位組（${unknown.join('、')}），請到 RRACT 檢查第 1 站欄位設定 / Step 1 has groups RRTP cannot fill`);
    const c = {
      id: 'ACT-CHECK', type: 'QUIZ', route: rk, routeName: r.name, snap: JSON.parse(JSON.stringify(r)),
      title: intakeTitle(x, us[x.email]), scenario: intakeScenario(x, r), kind: ct.kind || 'error', l2: [], severity: 'medium', source: show.source ? 'online' : '', sopNode: '',
      initiator: by, createdAt: now(), status: 'open', result: '',
      members: [{ id: 'm1', email: x.email, tlAtCreate: (us[x.email] || {}).sup || '', status: 'active', rids: [] }],
      fields: { case: {}, m: {} }, done: {}, viewers: [], monitor: monSnapshot(r),
      src: { from: 'rrtp', intake: intakeId, by, links: (x.scores || []).map((s) => ({ label: `${mdOf(s.at)} ${s.v}`, url: String(s.url || '') })) },
    };
    const qi = intakeQinfo(x, r);
    (s1.groups || []).forEach((g) => { const G = groupOf(cf, g); if (!G) return;
      c.fields.case[g] = {};
      if (g !== 'QINFO') return;
      const keep = {}; G.fields.filter((f) => f.lv === 'member').forEach((f) => { if (filled(qi[f.key])) keep[f.key] = String(qi[f.key]).trim(); });
      if (Object.keys(keep).length) c.fields.m.m1 = { [g]: keep };
    });
    const miss = missingOf(c, s1, cf);
    if (miss.length) fail(`第 1 站還有 ${miss.length} 個必填欄位 RRTP 帶不進去（${miss.map((m) => ((groupOf(cf, m.group).fields.find((f) => f.key === m.key) || {}).name || {}).zh || m.key).join('、')}），請到 RRACT 檢查第 1 站欄位設定 / ${miss.length} required field(s) missing`);
    r.steps.forEach((st) => resolveStep(st, c, us, now(), cf));   // 每一站先試算處理人，找不到人就擋下
    return c;
  }
  /** 配好單號後：進第 2 站、算摘要和看得到的人，回傳要寫的 [{ path, data }] */
  function finish(c, id, us, cf) {
    c.id = id;
    enterStep(c, 2, us, cf);
    c.updatedAt = now();
    c.viewers = viewersOf(c, us);
    return [
      { path: 'cases/' + id, data: c },
      { path: 'caseSummaries/' + id, data: summaryOf(c, us) },
      { path: `cases/${id}/log/${logId()}`, data: { at: now(), by: c.initiator, actingFor: '', step: 1, note: '', act: 'create' } },
    ];
  }
  /**
   * 用哪一條路徑（2026-12-23d）：啟用中、適用單位有這位專員的單位、測驗類別對得上。和 RRACT db.js 的 quizRoute 一樣，要一起改
   * units 沒設＝不限單位；quizCats 沒設＝名稱有「晨練」的類別
   */
  const catHit = (r, cat, name) => ((r.quizCats || []).length ? r.quizCats.includes(cat) : !cat && !name ? true : /晨練/.test(name || '') || cat === 'morning');
  const quizRoute = (routes, unit, cat, name) => Object.keys(routes || {}).find((k) => { const r = routes[k]; return r.type === 'QUIZ' && r.active && (!(r.units || []).length || r.units.includes(unit)) && catHit(r, cat, name); }) || '';
  const caseId = (yymm, n) => `ACT-${yymm}-${String(n).padStart(3, '0')}`;
  const yymmOf = () => new Date().toISOString().slice(2, 7).replace('-', '');
  return { build, finish, caseId, yymmOf, quizRoute, catHit };
})();

/**
 * 確認立案：檢查 → 送立案申請（intakes，留紀錄；這位專員已有待建立的申請就沿用）→ 配單號 → 一次寫入案件、摘要、處理紀錄，申請改成 created
 * 檢查沒過就什麼都不寫，把原因丟回 RRTP 畫面；申請送出但開單失敗時申請留著（pending），可以在 RRTP 再按一次確認立案，或照舊在 RRACT 確認畫面按「建立」
 */
async function rractOpen(by, intake) {
  const email = intake.email;
  if (PREVIEW) return pvRractOpen(by, intake);
  if (!(await rractUser())) fail('請先登入 RRACT / Sign in to RRACT first');
  const { db, F } = RA;
  let cf, us, open = '', pend = [];
  try {
    const [a, u, cs, ins] = await Promise.all([
      F.getDoc(F.doc(db, 'config/main')), F.getDoc(F.doc(db, 'config/users')),
      F.getDocs(F.query(F.collection(db, 'caseSummaries'), F.where('type', '==', 'QUIZ'))),
      F.getDocs(F.query(F.collection(db, 'intakes'), F.where('status', '==', 'pending'))),
    ]);
    if (!a.exists()) fail('RRACT 還沒有設定 / RRACT config not found');
    cf = rractNorm(a.data()); us = (u.exists() && rractNorm(u.data()).items) || {};
    const o = cs.docs.find((d) => { const v = d.data(); return v.status === 'open' && (v.members || []).includes(email); });
    open = o ? o.id : '';
    pend = ins.docs.map((d) => Object.assign({ id: d.id }, rractNorm(d.data()))).filter((v) => v.email === email).sort((p, q) => (q.at || 0) - (p.at || 0)).map((v) => v.id);
  } catch (e) { rractFail(e); }
  const intakeId = pend[0] || ('IN' + now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase());
  const c = RK.build({ cf, us, by, x: intake, intakeId, open });
  if (!pend.length) { try { await F.setDoc(F.doc(db, 'intakes/' + intakeId), intake); } catch (e) { rractFail(e); } }
  let caseId = '', next = [];
  try {
    const yymm = RK.yymmOf(), key = 'case' + yymm;
    const n = await F.runTransaction(db, async (tx) => {
      const ref = F.doc(db, 'meta/counters'), s = await tx.get(ref);
      const cur = s.exists() ? Number(s.data()[key] || 0) : 0;
      tx.set(ref, { [key]: cur + 1 }, { merge: true });
      return cur + 1;
    });
    caseId = RK.caseId(yymm, n);
    const wb = F.writeBatch(db);
    RK.finish(c, caseId, us, cf).forEach((w) => wb.set(F.doc(db, w.path), w.data));
    (pend.length ? pend : [intakeId]).forEach((id) => wb.update(F.doc(db, 'intakes/' + id), { status: 'created', caseId, createdBy: by, createdAt: now() }));
    await wb.commit();
    next = (c.assignees || []).map((x) => (us[x.email] || {}).name || x.email);
  } catch (e) {
    console.error('RRACT 開單失敗', e);
    fail(`立案申請已送到 RRACT，但開單沒有成功（${e && e.code === 'permission-denied' ? '沒有權限' : (e && e.message) || e}）。可以再按一次「確認立案」重試 / The case was not created, please try again`);
  }
  // 2026-12-23c：請 RRACT 發 SeaTalk 通知。這裡只說「開了新單」，發給誰由 RRACT 的 Apps Script 判斷；寫不進去不影響開單
  try { await F.setDoc(F.doc(db, 'notifyQ/' + caseId + '_new'), rractNew(c, by)); } catch (e) { console.error('RRACT 通知沒有排進去', e); }
  return { intake: intakeId, caseId, next };
}
const rractNew = (c, by) => ({ kind: 'new', caseId: c.id, step: c.step, stepAt: c.stepAt || 0, at: now(), made: now(), st: 'wait', tries: 0, by: String(by).toLowerCase() });
// 預覽：用一份示範的 RRACT 設定跑同一套檢查和開單（處理人是示範帳號），開好的單放進預覽的 RRACT 假資料
function pvRractConf(by, email) {
  const st = (no, zh, en, action, assignee, groups, due, ret) => ({ no, name: { zh, en }, action, assignee, groups: groups || [], due: due || 0, returnTo: ret || [] });
  const u = (name, unit, sup) => ({ name, unit, role: 'staff', sup: sup || '', delegates: [], leave: null, active: true });
  const TL = 'preview.tl@shopeemobile-external.com';
  return {
    cf: { caseTypes: { QUIZ: { name: { zh: '測驗成績改善', en: 'Quiz improvement' }, active: true, kind: 'perf', split: true } },
      units: { TWQA: { zh: 'TW QA', en: 'TW QA', ext: false }, TWBPO: { zh: 'TW BPO 管理', en: 'TW BPO Manager', ext: false }, BPO: { zh: 'BPO', en: 'BPO', ext: true }, BPO_MGMT: { zh: 'BPO 管理層', en: 'BPO Management', ext: true } },
      routes: { QUIZ_STD: { type: 'QUIZ', name: { zh: '標準', en: 'Standard' }, version: 1, active: true, monDaysMin: 5, monDaysMax: 14, noDispute: true, noCorrection: true, extendMax: 1,
        monitorItems: [{ id: 'quiz', type: 'score', name: { zh: '後續每日測驗', en: 'Daily quiz' }, target: 75, min: 70, max: 100, times: 3, extraMin: 2, extraMax: 5, required: true, judge: 'each', auto: true }],
        steps: [st(1, '建立測驗改善單', 'Create', 'create', 'initiator', ['QINFO']), st(2, 'BPO TL 回覆 RCA 與複習計畫', 'BPO TL RCA & Plan', 'reply', 'member_tl', ['QRCA', 'QPLAN'], 1, [1]),
          st(3, 'TW 管理單位審核', 'TW Review', 'review', 'unit:TWQA', ['QREV'], 1, [2]), st(4, '追蹤後續 X 次成績', 'Track next X scores', 'monitor', 'unit:BPO_MGMT', [], 7),
          st(5, 'TW 管理單位結案', 'TW Close', 'close', 'unit:TWBPO', [], 1, [4]), Object.assign(st(6, '專員處置指示', 'Disposition order', 'reply', 'unit:TWBPO', ['DISP'], 2), { branch: 'disp' }),
          Object.assign(st(7, 'TL 回覆處置完成', 'TL confirms disposition', 'reply', 'member_tl', ['DISP_DONE'], 3), { branch: 'disp' }), Object.assign(st(8, '確認處置並結案', 'Confirm and close', 'close', 'unit:TWBPO', [], 1, [7]), { branch: 'disp' })] } } },
    us: { [by]: u('講師（預覽）', 'TWQA'), [TL]: u('BPO TL（預覽）', 'BPO', 'preview.mgr@shopeemobile-external.com'), 'preview.mgr@shopeemobile-external.com': u('BPO 管理層（預覽）', 'BPO_MGMT'),
      'preview.twbpo@shopee.com': u('TW BPO 管理（預覽）', 'TWBPO'), [email]: Object.assign(u(email.replace(/@.*/, ''), 'BPO', TL), { role: 'agent' }) },
  };
}
function pvRractOpen(by, intake) {
  const d = pvRract(), email = intake.email;
  const { cf, us } = pvRractConf(by, email);
  if (d.routes) cf.routes = d.routes;
  if ((d.units || {})[email]) us[email].unit = d.units[email];
  const open = ((d.cases || []).find((c) => c.status === 'open' && (c.members || []).includes(email)) || {}).id || '';
  const pend = Object.values(d.intakes).filter((v) => v.status === 'pending' && v.email === email).sort((p, q) => (q.at || 0) - (p.at || 0)).map((v) => v.id);
  const intakeId = pend[0] || ('IN' + now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase());
  const c = RK.build({ cf, us, by, x: intake, intakeId, open });
  const yymm = RK.yymmOf(); d.counter = (d.counter || 0) + 1;
  const caseId = RK.caseId(yymm, d.counter);
  const ws = RK.finish(c, caseId, us, cf);
  if (!pend.length) d.intakes[intakeId] = Object.assign({ id: intakeId }, intake);
  (pend.length ? pend : [intakeId]).forEach((id) => Object.assign(d.intakes[id], { status: 'created', caseId, createdBy: by, createdAt: now() }));
  const sm = ws[1].data;
  d.cases.push({ id: caseId, members: sm.members, status: sm.status, result: '', closedAt: 0, createdAt: sm.createdAt, stepName: sm.stepName });
  (d.notify = d.notify || []).push(rractNew(c, by));
  (d.full = d.full || {})[caseId] = c;   // 整張單（給測試看，sessionStorage 的 rrqp2:preview-rract）
  pvRractSave(d);
  return { intake: intakeId, caseId, next: (c.assignees || []).map((x) => (us[x.email] || {}).name || x.email) };
}


/** 長期追蹤要用的路徑資料：啟用中的測驗路徑，每條自己的達標分數、近幾次、適用單位、測驗類別 */
function ltRoutes(routes) {
  return Object.keys(routes || {}).filter((k) => routes[k].type === 'QUIZ' && routes[k].active).map((k) => {
    const r = routes[k], it = (r.monitorItems || []).find((x) => x.type === 'score');
    return it ? { key: k, type: 'QUIZ', active: true, name: r.name, units: r.units || [], quizCats: r.quizCats || [], target: Number(it.target), n: it.judge === 'avg' ? Number(it.n || 3) : Number(it.times || 3) } : null;
  }).filter(Boolean);
}
const LT_ACTIONS = {
  /** 長期追蹤・建議立案要用的資料：RRACT 連線狀態、達標分數、測驗改善單摘要、待建立的申請，加上 RRTP 的決定紀錄 */
  x_ltLoad: async () => {
    await needTeacher();
    const decisions = {};
    (await S.list('x_lt')).forEach((d) => { decisions[d.id] = d.log || []; });
    const base = { decisions, url: (CFG.rract && CFG.rract.url) || '' };
    if (PREVIEW) {
      const d = pvRract();
      return Object.assign(base, { linked: true, rractEmail: currentEmail, routes: ltRoutes(d.routes), units: d.units || {}, cases: d.cases, pending: Object.values(d.intakes).filter((x) => x.status === 'pending') });
    }
    let u;
    try { u = await rractUser(); } catch (e) { return Object.assign(base, { linked: false, err: friendly(e) }); }
    if (!u) return Object.assign(base, { linked: false });
    const { db, F } = RA;
    try {
      const [cf, ud, cs, ins] = await Promise.all([
        F.getDoc(F.doc(db, 'config/main')), F.getDoc(F.doc(db, 'config/users')),
        F.getDocs(F.query(F.collection(db, 'caseSummaries'), F.where('type', '==', 'QUIZ'))),
        F.getDocs(F.query(F.collection(db, 'intakes'), F.where('status', '==', 'pending'))),
      ]);
      const people = (ud.exists() && ud.data().items) || {};
      return Object.assign(base, { linked: true, rractEmail: u.email, routes: ltRoutes((cf.exists() && cf.data().routes) || {}), units: Object.fromEntries(Object.keys(people).map((e) => [e, people[e].unit || ''])),
        cases: cs.docs.map((x) => { const v = rractNorm(x.data()); return { id: x.id, members: v.members || [], status: v.status, result: v.result || '', closedAt: v.closedAt || 0, createdAt: v.createdAt || 0, stepName: v.stepName || null }; }),
        pending: ins.docs.map((x) => Object.assign({ id: x.id }, rractNorm(x.data()))) });
    } catch (e) { if (e && e.code === 'permission-denied') return Object.assign(base, { linked: false, err: '你的帳號在 RRACT 沒有 TW 權限，請 RRACT 管理員把你加進使用者名單 / No TW access in RRACT' }); throw e; }
  },
  /** 第一次使用：跳出登入視窗登入 RRACT（同一個公司帳號） */
  x_ltSignIn: async () => {
    await needTeacher();
    if (PREVIEW) return { ok: true };
    const r = await rractConn();
    const p = new r.A.GoogleAuthProvider(); p.setCustomParameters({ login_hint: currentEmail });
    const c = await r.A.signInWithPopup(r.auth, p);
    if (String(c.user.email || '').toLowerCase() !== currentEmail) { await r.A.signOut(r.auth); fail(`請用和 RRTP 相同的帳號（${currentEmail}）登入 RRACT / Use the same account`); }
    return { ok: true };
  },
  /**
   * 決定：act＝apply（確認立案，送申請到 RRACT）／reject（不立案）／exclude（排除勾選的考試並重算）
   * apply 帶 intake（RRTP 算好的近 n 次、各題正確率、作答明細連結）；reject、exclude 要選原因，「其他」要寫 Remark
   */
  x_ltDecide: async (b) => {
    const m = await needTeacher();
    const email = String(b.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+$/.test(email)) fail('專員 Email 不正確 / Bad email');
    const act = String(b.act || ''), reason = String(b.reason || '').slice(0, 40), remark = String(b.remark || '').trim().slice(0, 500);
    if (!['apply', 'reject', 'exclude'].includes(act)) fail('Unknown decision');
    if (act !== 'apply' && !reason) fail('請選原因 / Reason required');
    if (act !== 'apply' && reason === 'other' && !remark) fail('原因選「其他」要寫 Remark / Remark required for Other');
    const sessions = act === 'exclude' ? [...new Set((b.sessions || []).map((x) => String(x).toUpperCase()))].slice(0, 50) : [];
    if (act === 'exclude' && !sessions.length) fail('請勾選要排除的考試 / Pick the quizzes to exclude');
    const entry = { act, at: now(), by: m.email, reason, remark, sessions };
    if (act === 'apply') {
      const x = b.intake || {};
      const intake = { status: 'pending', by: m.email, at: now(), email, src: 'rrtp', cat: String(x.cat || ''), catName: String(x.catName || ''),
        target: Number(x.target), n: Number(x.n), avg: Number(x.avg), qavg: (x.qavg || []).map((v) => (v === null || v === undefined ? null : Number(v))),
        scores: (x.scores || []).slice(0, 20).map((s) => ({ sid: String(s.sid), at: Number(s.at), v: Number(s.v), url: String(s.url || '') })) };
      if (![intake.target, intake.n, intake.avg].every(Number.isFinite)) fail('建議資料不完整 / Bad suggestion data');
      // 12/21：直接在 RRACT 開單（講師是啟案人）；開單前的檢查沒過就丟回原因、什麼都不寫
      const r = await rractOpen(m.email, intake);
      Object.assign(entry, { intake: r.intake, caseId: r.caseId, avg: intake.avg, next: r.next });
    }
    if (act === 'reject') {
      // 待建立的申請一起失效（RRACT 那邊就不能按「建立」）
      const ids = (b.voidIntakes || []).map(String).filter(Boolean);
      if (ids.length) {
        if (PREVIEW) { const d = pvRract(); ids.forEach((id) => { if (d.intakes[id]) d.intakes[id].status = 'void'; }); pvRractSave(d); }
        else {
          if (!(await rractUser())) fail('請先登入 RRACT / Sign in to RRACT first');
          try { await Promise.all(ids.map((id) => RA.F.updateDoc(RA.F.doc(RA.db, 'intakes/' + id), { status: 'void', voidBy: m.email, voidAt: now() }))); } catch (e) { rractFail(e); }
        }
        entry.voided = ids;
      }
    }
    const cur = (await S.get('x_lt/' + email)) || { email, log: [] };
    await S.set('x_lt/' + email, { email, log: (cur.log || []).concat([entry]).slice(-200), updatedAt: now() });
    return { ok: true, intake: entry.intake || '', caseId: entry.caseId || '', next: entry.next || [], url: entry.caseId ? `${(CFG.rract && CFG.rract.url) || ''}#/case/${entry.caseId}` : '' };
  },
};
Object.assign(ACTIONS, LT_ACTIONS);

const EXAM_RESULTS = {
  /** 歷史成績・閱卷發佈：已開始的 DMS 考題測驗摘要＋所有作答列（依專員、匯出用） */
  x_resultsIndex: async () => {
    const m = await needReader();
    const items = ((await S.get('meta/v3SessionIndex')) || {}).items || {}, t = now();
    const ids = Object.keys(items).filter((id) => sessionState(items[id], t) !== 'scheduled').sort();
    // 2026-12-14 省讀取：考試公布成績、練習結束後，把結果存成摘要（v3sessions/X/summary/main），之後只讀摘要；
    //   摘要的 fp 和測驗現在的不一樣（缺考標註、加人、延長、退回重考…）就重算。TL 沒有寫入權限，現算但不存
    const list = await Promise.all(ids.map(async (id) => {
      const s = await S.get('v3sessions/' + id);
      if (!s) return null;
      const ok = xSummaryOk(s, t), fp = ok ? xSummaryFp(s) : '';
      if (ok) {
        const sum = await S.get(`v3sessions/${id}/summary/main`).catch(() => null);
        if (sum && sum.fp === fp) return { session: xSessionOut(id, s, t), stats: sum.stats, rows: sum.rows };
      }
      const r = await xResultsOf(id, s);
      if (ok && m.isTeacher) await xSaveSummary(id, s, r, t);
      return r;
    }));
    const ok = list.filter(Boolean);
    return { coachLine: await coachLine(), cats: await loadList('quizCats'), reasons: await loadList('absReasons'), errReasons: await loadList('errReasons'), groups: await loadGroups(),
      sessions: ok.map((r) => Object.assign({}, r.session, r.stats)).reverse(),
      rows: ok.flatMap((r) => r.rows.map((x) => Object.assign({ sessionId: r.session.sessionId, title: r.session.title, mode: r.session.mode, startAt: r.session.startAt }, x))) };
  },
  x_results: async (b) => {
    const m = await whoAmI(), t = now();
    const [sid, s] = await xSessionDoc(b.sessionId);
    await needSessionReader(s);              // BPO 標註：組別有 BPO、已公布成績的才看得到（2026-12-22）
    const [cats, errReasons, r] = await Promise.all([loadList('quizCats'), loadList('errReasons'), xResultsOf(sid, s)]);
    // 2026-12-22d：講師打開單場成績時，摘要還沒有或過期就順便存（練習沒有公布這一步，靠這裡）
    if (m.isTeacher && xSummaryOk(s, t)) {
      const sum = await S.get(`v3sessions/${sid}/summary/main`).catch(() => null);
      if (!sum || sum.fp !== xSummaryFp(s)) await xSaveSummary(sid, s, r, t);
    }
    return Object.assign(r, { reasons: await loadList('absReasons'), cats, errReasons, noteOn: !!(cats.find((c) => c.id === s.cat) || {}).note });
  },
  x_agentHistory: async (b) => {
    await needReader();
    const email = String(b.email || '').trim().toLowerCase();
    const rows = await S.query('v3sessions', 'assignees', 'array-contains', email);
    const items = await Promise.all(rows.map(async (s) => { const r = await xResultsOf(s.id, s); return { session: r.session, row: r.rows.find((x) => x.email === email) }; }));
    return { email, coachLine: await coachLine(), reasons: await loadList('absReasons'), items: items.sort((x, y) => x.session.startAt - y.session.startAt) };
  },
  /**
   * 錯誤註記（2026-12-22 Chris）：一次存多位專員 { email: { '案件序:題': { r: 原因, t: Remark } 或 null（清掉） } }
   *   講師、BPO 標註（組別有 BPO、已公布成績）可以存；公布後也能改，不影響分數。類別要勾「錯誤註記」
   *   測驗的 notesAt 一起更新，結果摘要（長期追蹤）才會重算
   */
  x_noteMany: async (b) => {
    const [sid, s] = await xSessionDoc(b.sessionId), t = now();
    const m = await needSessionNoter(s);
    const [cats, reasons] = await Promise.all([loadList('quizCats'), loadList('errReasons')]);
    if (!(cats.find((c) => c.id === s.cat) || {}).note) fail('這個測驗類別沒有開啟錯誤註記 / Error notes are off for this category');
    const ops = [];
    Object.entries(b.notes || {}).forEach(([email, nn]) => {
      const e = String(email).toLowerCase();
      if (!(s.assignees || []).includes(e)) fail('這位專員不在名單裡 / Not assigned: ' + e);
      noSelfTag(m, e);
      const notes = {};
      Object.entries(nn || {}).forEach(([k, v]) => {
        if (!/^\d+:[\w-]{1,20}$/.test(k)) return;
        if (!v || !v.r) { notes[k] = null; return; }
        const r = String(v.r), tx = String(v.t || '').trim().slice(0, 200);
        if (!reasons.some((x) => x.id === r)) fail('錯誤主因不存在 / Unknown reason: ' + r);
        if (r === 'other' && !tx) fail('選「其他」要寫 Remark / Remark is required for Other');
        notes[k] = { r, t: tx };
      });
      if (Object.keys(notes).length) ops.push({ op: 'set', path: `v3sessions/${sid}/grades/${e}`, merge: true, data: { notes, noteBy: m.email, noteAt: t } });
    });
    if (!ops.length) return { saved: 0 };
    ops.push({ op: 'update', path: 'v3sessions/' + sid, data: { notesAt: t } });
    await S.batch(ops);
    return { saved: ops.length - 1 };
  },
  /** 依題目批改：一次存多位專員的分數 { email: { '案件序:題': 分數 } } */
  x_gradeMany: async (b) => {
    const m = await needTeacher();
    const [sid] = await xSessionDoc(b.sessionId), t = now();
    const ops = Object.entries(b.scores || {}).map(([email, sc]) => {
      const scores = {};
      Object.entries(sc || {}).forEach(([k, v]) => { if (/^\d+:[\w-]{1,20}$/.test(k)) scores[k] = v === '' || v === null ? null : Number(v); });
      return { op: 'set', path: `v3sessions/${sid}/grades/${String(email).toLowerCase()}`, merge: true, data: { scores, by: m.email, at: t } };
    });
    if (ops.length) await S.batch(ops);
    return { saved: ops.length };
  },
};
Object.assign(ACTIONS, EXAM_RESULTS);

// ───────── SeaTalk 通知（2026-12-28） ─────────
// settings/nt＝管理員維護的範本、通知預設、兩種測驗的開關；settings/ntGroups＝Apps Script 從 RRACT 帶來的群組和單位（沒有群組 ID、webhook）
// notifyQ/{id}＝每場測驗的每一則通知。st：wait 等公布成績、plan 等時間到（只有這時候有 at，排程只查 at）、sent、skip 沒有發、fail、off 已取消
// 規則（參數、檢查、時間）都在 ntcore.js，和 Apps Script 同一份
const NT = window.RRTP_NT_CORE;
const NT_KIND = (sid) => (/^X/.test(sid) ? 'x' : 'q');
const NT_COLL = { x: 'v3sessions/', q: 'sessions/' };
const ntBi = (e) => e.map((x) => x.join(' / ')).join('；');
async function ntMeta() {
  const [d, g] = await Promise.all([S.get('settings/nt').catch(() => null), S.get('settings/ntGroups').catch(() => null)]);
  return { on: { x: !(d && d.on && d.on.x === false), q: !!(d && d.on && d.on.q) }, tpl: (d && d.tpl) || [], def: (d && d.def) || [], defQ: (d && d.defQ) || [], test: (d && d.test) || '', groups: (g && g.items) || [], units: (g && g.units) || [], syncAt: (g && g.at) || 0 };
}
/** 檢查這一場要發的通知，有問題就擋下來；回傳整理好的清單 */
async function ntCheck(kind, q, list) {
  if (!(list || []).length) return [];
  const m = await ntMeta();
  if (!m.on[kind]) fail('管理員沒有開放這種測驗使用 SeaTalk 通知 / Notifications are turned off for this quiz type');
  return list.map((x) => { const n = NT.clean(x), e = NT.check(n, q, m).err; if (e.length) fail(`通知「${n.name || '自訂'}」：${ntBi(e)}`); return n; });
}
const ntDoc = (kind, sid, n, sc, by, t) => Object.assign({ kind, sid }, n, { st: sc.st, err: sc.why || '', made: t, by }, sc.at ? { at: sc.at } : {});
/** 發佈測驗後寫入通知。測驗已經建立了，所以寫不進去只回傳原因，不讓發佈失敗 */
async function ntCreate(kind, sid, q, list, by) {
  if (!list.length) return '';
  const t = now();
  try { await S.batch(list.map((n, i) => ({ op: 'set', path: `notifyQ/${sid}_${t.toString(36)}${i}`, data: ntDoc(kind, sid, n, NT.schedule(n, q, 0, t), by, t) }))); return ''; }
  catch (e) { console.warn('notifyQ', sid, e); return friendly(e); }
}
const ntOf = (sid) => S.query('notifyQ', 'sid', '==', sid);
/** 公布成績：等公布的通知排入；取消公布：還沒發的退回等待。通知出問題不影響公布成績 */
async function ntRelease(sid, res, t) {
  try {
    const l = (await ntOf(sid)).filter((d) => d.when === 'after' && d.st === (res ? 'wait' : 'plan'));
    if (l.length) await S.batch(l.map((d) => ({ op: 'update', path: 'notifyQ/' + d.id, data: res ? { st: 'plan', at: t + d.min * 60000, res, err: '' } : { st: 'wait', at: S.deleteField(), res: S.deleteField() } })));
    return { n: l.length, err: '' };
  } catch (e) { console.warn('notifyQ', sid, e); return { n: 0, err: friendly(e) }; }
}
/** 刪除測驗：通知一起刪；刪不掉也沒關係，發送前會再查一次測驗還在不在 */
const ntDrop = async (sid) => { try { const l = await ntOf(sid); if (l.length) await S.batch(l.map((d) => ({ op: 'del', path: 'notifyQ/' + d.id }))); } catch (e) { console.warn('notifyQ', sid, e); } };
/** 公布時的結果：誰交卷、誰缺考（有缺考標註的算免考，不算）、平均分數 */
function ntRes(s, scores) {
  const sub = Object.keys(scores), vals = sub.map((e) => scores[e]);
  return { sub, abs: (s.assignees || []).filter((e) => !(e in scores) && !(s.absence || {})[e]), avg: vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 10) / 10 : null };
}
const NT_ACTIONS = {
  nt_meta: async () => { await needTeacher(); return ntMeta(); },
  /** 管理員存範本、預設、開關。checkId＝剛編輯的那個範本，要通過檢查才能存 */
  ad_ntSave: async (b) => {
    const m = await needAdmin(), cur = await ntMeta(), c = b.conf || {};
    const tpl = (c.tpl || cur.tpl).map((x) => Object.assign({ id: String(x.id) }, NT.clean(x)));
    const x = b.checkId && tpl.find((y) => y.id === b.checkId);
    if (x) { if (!x.name) fail('請填範本名稱 / Name is required'); const e = NT.check(x, null, cur).err; if (e.length) fail(ntBi(e)); }
    const has = (id) => tpl.some((y) => y.id === id), ids = (l) => [...new Set((l || []).map(String))].filter(has);
    const def = (c.def || cur.def).map((d) => ({ cat: String(d.cat || ''), grp: String(d.grp || ''), tpl: ids(d.tpl) })).filter((d) => d.cat);
    const seen = new Set(); def.forEach((d) => { const k = d.cat + '|' + d.grp; if (seen.has(k)) fail('同一個類別和組別只能有一列 / Duplicate category and group'); seen.add(k); });
    const on = c.on || cur.on;
    await S.set('settings/nt', { on: { x: !!on.x, q: !!on.q }, tpl, def, defQ: ids(c.defQ || cur.defQ), test: String(c.test === undefined ? cur.test : c.test), updatedAt: now(), updatedBy: m.email });
    return ntMeta();
  },
  /** 單場的通知清單 */
  nt_list: async (b) => {
    await needTeacher();
    const kind = NT_KIND(b.sessionId), [sid, s] = await (kind === 'x' ? xSessionDoc : sessionDoc)(b.sessionId), [list, meta] = await Promise.all([ntOf(sid), ntMeta()]);
    return { list: list.sort((a, c) => (a.made || 0) - (c.made || 0) || a.id.localeCompare(c.id)), meta, quiz: NT.quizOf(kind, sid, s), released: !!s.released, serverNow: now() };
  },
  /** 單場新增或修改一則（n.id＝修改）；已經發出去的不能改 */
  nt_save: async (b) => {
    const m = await needTeacher(), kind = NT_KIND(b.sessionId), [sid, s] = await (kind === 'x' ? xSessionDoc : sessionDoc)(b.sessionId), t = now();
    const id = b.n && b.n.id, old = id ? (await S.get('notifyQ/' + id)) || fail('找不到這則通知 / Not found') : null;
    if (old && (old.sid !== sid || old.st === 'sent' || old.st === 'off')) fail('這則已經發送或取消，不能修改 / Already sent or cancelled');
    let res = null;
    if (s.released) {
      const rows = await S.query(kind === 'x' ? 'v3results' : 'results', 'sessionId', '==', sid);
      res = ntRes(s, Object.fromEntries(rows.map((r) => [r.email, Number(r.score) || 0])));
    }
    const [n] = await ntCheck(kind, NT.quizOf(kind, sid, s, res), [b.n]), sc = NT.schedule(n, NT.quizOf(kind, sid, s), s.released ? t : 0, t);
    if (sc.st === 'skip') fail(sc.why);
    const data = ntDoc(kind, sid, n, sc, m.email, t);
    if (n.when === 'after' && res) data.res = res;
    if (old) data.made = old.made;
    const key = id || `${sid}_${t.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    await S.set('notifyQ/' + key, data);
    return { id: key, st: sc.st, at: sc.at || 0 };
  },
  nt_cancel: async (b) => {
    const m = await needTeacher(), d = (await S.get('notifyQ/' + b.id)) || fail('找不到這則通知 / Not found');
    if (d.st === 'sent') fail('這則已經發出去了 / Already sent');
    await S.update('notifyQ/' + b.id, { st: 'off', at: S.deleteField(), doneAt: now(), by: m.email });
    return { ok: true };
  },
  /** 再發一次：另外排一則，馬上發 */
  nt_again: async (b) => {
    const m = await needTeacher(), d = (await S.get('notifyQ/' + b.id)) || fail('找不到這則通知 / Not found'), t = now();
    const kind = d.kind, [sid, s] = await (kind === 'x' ? xSessionDoc : sessionDoc)(d.sid);
    const why = NT.stale(Object.assign({}, d, { force: true }), s, t); if (why) fail(why + ' / Cannot send');
    const [n] = await ntCheck(kind, NT.quizOf(kind, sid, s, d.res), [d]);
    await S.set(`notifyQ/${sid}_${t.toString(36)}r`, Object.assign(ntDoc(kind, sid, n, { st: 'plan', at: t }, m.email, t), { force: true }, d.res ? { res: d.res } : {}));
    return { ok: true };
  },
  /** 試發：發到管理員指定的試發群組，@ 只會 @ 自己。內容由畫面用示範資料代好 */
  nt_test: async (b) => {
    const m = await needTeacher(), c = await ntMeta(), t = now();
    if (!c.groups.some((g) => g.code === c.test)) fail('還沒設定試發群組，請管理員到「設定 → 通知預設」選擇 / No test group: an admin can set one in Settings');
    const text = String(b.text || '').trim(); if (!text) fail('還沒寫內容 / Write a message');
    const id = `test_${t.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    await S.set('notifyQ/' + id, { kind: 'test', sid: 'test', text: text.slice(0, 4000), at: t, st: 'plan', err: '', made: t, by: m.email });
    return { id };
  },
  nt_state: async (b) => { await needTeacher(); const d = await S.get('notifyQ/' + b.id); return d ? { st: d.st, err: d.err || '' } : { st: 'gone', err: '' }; },
};
Object.assign(ACTIONS, NT_ACTIONS);

async function api(action, payload = {}) {
  const fn = ACTIONS[action];
  if (!fn) throw new Error('V2 開發中：這個功能還沒搬到 Firebase（' + action + '）/ Not available in V2 yet');
  try { return await fn(payload || {}); }
  catch (e) { const err = new Error(friendly(e)); err.code = e && e.code; throw err; }
}

// ───────── 啟動 ─────────
(async () => {
  try {
    S = PREVIEW ? memoryStore() : await firestoreStore();
  } catch (e) {
    window.RRQP_DB = { error: 'Firebase 載入失敗：' + friendly(e) };
    window.dispatchEvent(new Event('rrqp-db-ready'));
    return;
  }
  window.RRQP_DB = {
    quizRoute: RK.quizRoute, catHit: RK.catHit,   // 長期追蹤：每位專員用 RRACT 的哪一條路徑
    preview: PREVIEW,
    api,
    signIn: async () => {
      let r;
      try { r = await S.auth.signIn(); } catch (e) { throw new Error(friendly(e)); }
      const email = (r && r.user && r.user.email) || blockedEmail;
      if (email && !isCompanyEmail(email)) {
        blockedEmail = null;
        await S.auth.signOut();
        throw new Error('請使用公司帳號登入 / Please sign in with your company account（' + email + '）');
      }
    },
    signOut: () => { ME = null; currentEmail = null; GOOGLE_ID_TOKEN = ''; if (RA) RA.A.signOut(RA.auth).catch(() => {}); sopIdbClear(); Object.keys(xSopMem).forEach((k) => { delete xSopMem[k]; }); return S.auth.signOut(); },
    // 非公司帳號登入：當作沒登入（signIn 會顯示原因）
    onAuth: (cb) => S.auth.onAuth((u) => {
      if (u && !isCompanyEmail(u.email)) { blockedEmail = u.email; S.auth.signOut(); u = null; }
      ME = null; currentEmail = u ? u.email : null; cb(u);
    }),
    devPut: PREVIEW ? S.devPut : undefined,
    devReads: PREVIEW ? () => S.reads : undefined,
    check: (q, rules, opt) => checkQuestion(q, rules, opt),
    caseAgentView,
    xFlags, xScore, sopGrade, qRight, xRight, mcKey, mcMulti, mcOk,                                                   // V3 DMS 考題：足跡的「需要留意」                                            // V3 DMS 考題：專員版案件
    caseCheck,                                                // V3 DMS 考題：核准前檢查   // 題目格式檢查（編輯器套用前先檢查；rules = DMS 規則）
    splitKeyTodo,                                             // 從檢查結果分出「講師待填」（正解、判斷重點）
    stickerUrl,                                               // 貼圖圖片網址（由貼圖包代碼組出）
    enPendingAfter, biLeaves, gradingGuide: DEFAULT_GRADING_GUIDE,
    locks: { units: lockUnits, isLocked, set: setLock, count: lockCount, strip: stripLocks },   // 鎖定區域（V2.3）
    group: { normalize: normGroup, score: groupScore, answerText: answerTextOf },   // 題組（G 題）
    gap: { draftBasis: draftGapBasis, keyStr },                                      // 草稿的判斷標準缺口
    dms: { find: findReason, normalize: normalizeReason, defaults: DEFAULT_DMS, solutions: SOLUTIONS },
    /** 即時監聽（範例生成頁、題庫生成頁；權限仍由規則把關） */
    live: {
      requests: (cb) => S.watchColl('sampleRequests', (rows) => cb(rows.map(reqOut).sort((a, b) => b.requestId.localeCompare(a.requestId)))),
      drafts: (cb) => S.watchColl('drafts', (rows) => cb(rows.filter((d) => d.status !== 'deleted').map(draftOut).sort((a, b) => b.draftId.localeCompare(a.draftId)))),
      draft: (id, cb) => S.watchDoc('drafts/' + id, (d) => cb(d ? draftOut(Object.assign({ id }, d)) : null)),
      sample: (id, cb) => S.watchDoc('samples/' + id, (d) => cb(d)),
      grades: (sid, cb) => S.watchColl('sessions/' + sid + '/grades', (rows) => cb(rows)),   // 多位講師同時閱卷：別人確認的分數即時出現
      caseRequests: (cb) => S.watchColl('v3caseRequests', (rows) => cb(rows.map(caseReqOut).sort((a, b) => b.requestId.localeCompare(a.requestId)))),
    caseIndex: (cb) => S.watchDoc('meta/v3CaseIndex', (d) => cb((d && d.items) || {})),
    sampleIndex: (cb) => S.watchDoc('meta/sampleIndex', (d) => { const items = (d && d.items) || {}; cb(Object.keys(items).sort().reverse().map((id) => Object.assign({ sampleId: id, tags: [], wantedTags: [] }, items[id]))); }),
    },
  };
  window.dispatchEvent(new Event('rrqp-db-ready'));
})();
