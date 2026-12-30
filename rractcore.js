/**
 * RRACT 的開單規則（從 ops-rr/rract 的 db.js 自動產生，版本 RRACT-dev-2026-12-30b），RRTP「確認立案」用
 * 不要在這裡改：規則改在 RRACT 的 db.js，再用 make.mjs 重新產生
 */
const RRACT_CORE = (() => {
let ME = null, CONF = null;
const now = () => Date.now();
const DAY = 86400e3;
const fail = (msg) => { throw new Error(msg); };
const uniq = (a) => [...new Set(a.filter(Boolean))];
const logId = () => now() + '-' + Math.random().toString(36).slice(2, 7);
const FIELDS = {
  RCA: { name: { zh: 'RCA 原因分析', en: 'RCA' }, fields: [
    { key: 'cause', lv: 'member', type: 'text', req: true, name: { zh: '實際犯錯原因', en: 'Actual cause' } },
    { key: 'feedback', lv: 'member', type: 'text', req: true, name: { zh: '專員回饋（確認依據）', en: 'Agent feedback (basis)' } },
    { key: 'agree', lv: 'member', type: 'select', req: true, opts: ['agree', 'partly', 'disagree'], name: { zh: '是否同意 QA 判斷', en: 'Agree with QA judgement' } },
  ] },
  ACTION: { name: { zh: '改善措施', en: 'Action plan' }, fields: [
    { key: 'team', lv: 'case', type: 'text', req: true, name: { zh: '團隊措施（不適用請寫理由）', en: 'Team action (or why not applicable)' } },
    { key: 'personal', lv: 'member', type: 'text', req: true, name: { zh: '個人措施', en: 'Personal action' } },
    { key: 'how', lv: 'member', type: 'text', req: false, name: { zh: '具體執行方式', en: 'How it will be done' } },
  ] },
  EXEC: { name: { zh: '執行追蹤', en: 'Execution' }, fields: [
    { key: 'pic', lv: 'member', type: 'line', req: true, name: { zh: 'PIC', en: 'PIC' } },
    { key: 'doneDate', lv: 'member', type: 'date', req: true, name: { zh: '完成日', en: 'Completed on' } },
    { key: 'evidence', lv: 'member', type: 'link', req: true, name: { zh: '完成證據（連結）', en: 'Evidence (link)' } },
  ] },
  VERIFY: { name: { zh: '驗證', en: 'Verification' }, fields: [
    { key: 'kc', lv: 'member', type: 'line', req: true, name: { zh: 'Knowledge Check 結果', en: 'Knowledge Check result' } },
    { key: 'recur', lv: 'member', type: 'select', req: true, opts: ['none', 'recurred'], name: { zh: '同類再犯', en: 'Recurrence' } },
    { key: 'note', lv: 'member', type: 'text', req: false, name: { zh: '驗證備註', en: 'Verification note' } },
  ] },
  // 績效輔導用（沒有 QA 判斷可以同意或不同意）
  PLAN: { name: { zh: '原因與改善計畫', en: 'Cause and plan' }, fields: [
    { key: 'cause', lv: 'member', type: 'text', req: true, name: { zh: '表現不佳的原因', en: 'Cause of the gap' } },
    { key: 'plan', lv: 'member', type: 'text', req: true, name: { zh: '改善計畫', en: 'Improvement plan' } },
  ] },
  // Monitor 第一版先用文字回報；觀察項目（6 種類型）下一輪做（Spec 4.6）
  MONITOR: { name: { zh: '持續追蹤', en: 'Monitor' }, fields: [
    { key: 'update', lv: 'member', type: 'text', req: true, name: { zh: '追蹤結果', en: 'Monitoring result' } },
  ] },
};
const CONTENT_CAUSES = ['rq_handout', 'rq_text', 'rq_trans'];
Object.assign(FIELDS, {
  QINFO: { name: { zh: '測驗未達標資料', en: 'Quiz gap details' }, fields: [
    { key: 'trigger', lv: 'member', type: 'text', req: true, name: { zh: '觸發原因（未達標原因）', en: 'Trigger (why flagged)' } },
    { key: 'recent', lv: 'member', type: 'line', req: true, name: { zh: '近期正確率', en: 'Recent accuracy' } },
    { key: 'q1', lv: 'member', type: 'line', req: false, name: { zh: 'Q1 真實退貨原因正確率', en: 'Q1 real return reason accuracy' } },
    { key: 'q2', lv: 'member', type: 'line', req: false, name: { zh: 'Q2 協議判定正確率', en: 'Q2 agreement accuracy' } },
    { key: 'std', lv: 'member', type: 'line', req: true, name: { zh: '達標標準', en: 'Pass standard' } },
    { key: 'wj', lv: 'member', type: 'line', req: false, name: { zh: '關聯 WJ 案件（選填）', en: 'Related WJ case (optional)' } },
  ] },
  // 12/16：主因是講義、文字、翻譯問題時，要寫清楚位置和哪裡不清楚，並回報 Training（showIf：依主因才出現、才必填）
  QRCA: { name: { zh: 'RCA（測驗）', en: 'RCA (quiz)' }, fields: [
    { key: 'cause', lv: 'member', type: 'select', req: true, opts: ['rq_handout', 'rq_text', 'rq_careless', 'rq_trans', 'rq_rule', 'rq_sys', 'rq_other'], name: { zh: '主因', en: 'Main cause' } },
    { key: 'loc', lv: 'member', type: 'line', req: true, showIf: { key: 'cause', in: CONTENT_CAUSES }, name: { zh: '位置（題號、講義頁碼或段落）', en: 'Where (question no., handout page or section)' } },
    { key: 'unclear', lv: 'member', type: 'text', req: true, showIf: { key: 'cause', in: CONTENT_CAUSES }, name: { zh: '哪裡不清楚（專員怎麼理解、和正確答案差在哪）', en: 'What is unclear (how the agent read it vs the right answer)' } },
    { key: 'suggest', lv: 'member', type: 'text', req: false, showIf: { key: 'cause', in: CONTENT_CAUSES }, name: { zh: '建議怎麼改（選填）', en: 'Suggested fix (optional)' } },
    { key: 'training', lv: 'member', type: 'select', req: true, opts: ['tr_yes'], showIf: { key: 'cause', in: CONTENT_CAUSES }, name: { zh: '已回報 Training', en: 'Reported to Training' } },
    { key: 'detail', lv: 'member', type: 'text', req: true, name: { zh: '說明', en: 'Explanation' } },
    { key: 'basis', lv: 'member', type: 'text', req: true, name: { zh: '依據（專員說法、作答紀錄）', en: 'Basis (agent statement, answer record)' } },
  ] },
  QREV: { name: { zh: 'TW 審核確認', en: 'TW review check' }, fields: [
    { key: 'trainingAck', lv: 'member', type: 'select', req: true, opts: ['ack_yes'], showIf: { g: 'QRCA', key: 'cause', in: CONTENT_CAUSES }, name: { zh: '已確認 Training 收到', en: 'Confirmed Training received it' } },
  ] },
  // 12/16：第 2 步就要完成訪談和複習（專員不在用延期），填的是做完的紀錄；完成日＝這一站送出的日期，不另外填
  QPLAN: { name: { zh: '訪談與複習紀錄', en: 'Interview and review record' }, fields: [
    { key: 'topic', lv: 'member', type: 'text', req: true, name: { zh: '複習主題（Q1／Q2 哪些選項）', en: 'Topics (which Q1/Q2 options)' } },
    { key: 'method', lv: 'member', type: 'text', req: true, name: { zh: '方式（重讀講義、案例練習、陪同審件）', en: 'Method (handout, practice, shadowing)' } },
    { key: 'times', lv: 'member', type: 'line', req: true, name: { zh: '次數', en: 'Sessions' } },
    { key: 'pic', lv: 'member', type: 'line', req: true, name: { zh: 'PIC', en: 'PIC' } },
    { key: 'evidence', lv: 'member', type: 'link', req: true, name: { zh: '紀錄連結（訪談、練習紀錄）', en: 'Record link (interview, practice)' } },
  ] },
  DISP: { name: { zh: '專員處置', en: 'Agent disposition' }, fields: [
    { key: 'dtype', lv: 'member', type: 'select', req: true, opts: ['dp_retrain', 'dp_review', 'dp_nesting', 'dp_other'], name: { zh: '處置類型', en: 'Disposition' } },
    { key: 'ddue', lv: 'member', type: 'date', req: true, name: { zh: '完成期限', en: 'Due date' } },
    { key: 'exit', lv: 'member', type: 'text', req: true, name: { zh: '退出條件', en: 'Exit condition' } },
    { key: 'note', lv: 'member', type: 'text', req: false, name: { zh: '補充說明', en: 'Notes' } },
  ] },
  // 平反成立後改成績的紀錄（12/22 畫布版：平反是一般的站）
  APFIX: { name: { zh: '改成績紀錄', en: 'Score fix record' }, fields: [
    { key: 'what', lv: 'member', type: 'text', req: true, name: { zh: '改了什麼', en: 'What was changed' } },
    { key: 'ann', lv: 'member', type: 'link', req: false, name: { zh: '公告連結（選填）', en: 'Announcement link (optional)' } },
  ] },
  DISP_DONE: { name: { zh: '處置完成', en: 'Disposition done' }, fields: [
    { key: 'evidence', lv: 'member', type: 'link', req: true, name: { zh: '處置證據（連結）', en: 'Evidence (link)' } },
    { key: 'doneDate', lv: 'member', type: 'date', req: true, name: { zh: '完成日', en: 'Completed on' } },
    { key: 'note', lv: 'member', type: 'text', req: false, name: { zh: '說明', en: 'Notes' } },
  ] },
});
const OPT_NAME = {
  agree: { zh: '同意', en: 'Agree' }, partly: { zh: '部分同意', en: 'Partly' }, disagree: { zh: '不同意', en: 'Disagree' },
  none: { zh: '未再犯', en: 'None' }, recurred: { zh: '再犯', en: 'Recurred' },
  rq_handout: { zh: '講義說明不清', en: 'Handout unclear' }, rq_text: { zh: '案件文字誤導', en: 'Misleading case text' }, rq_careless: { zh: '專員疏漏', en: 'Agent oversight' },
  rq_trans: { zh: '翻譯問題', en: 'Translation issue' }, rq_rule: { zh: '規則記錯／觀念不熟', en: 'Rule misremembered / concept unclear' }, rq_sys: { zh: '系統資訊不足', en: 'Insufficient system info' }, rq_other: { zh: '其他', en: 'Other' },
  tr_no: { zh: '不適用（主因不是講義、文字或翻譯）', en: 'Not applicable' }, tr_yes: { zh: '已回報 Training', en: 'Reported to Training' }, ack_yes: { zh: '已確認 Training 收到', en: 'Confirmed' },
  dp_retrain: { zh: '複訓', en: 'Retraining' }, dp_review: { zh: '指定案件 100% 覆核', en: '100% review of set case types' }, dp_nesting: { zh: '延長 Nesting', en: 'Extended nesting' }, dp_other: { zh: '其他', en: 'Other' },
};
const KIND_DEFAULT = { error: { source: true, sopNode: true, l2: true, rids: true }, perf: { source: false, sopNode: false, l2: false, rids: false }, item: { source: false, sopNode: false, l2: false, rids: false } };
const isItem = (c) => (c || {}).kind === 'item';
const typeShow = (ct) => Object.assign({}, KIND_DEFAULT[(ct && ct.kind) || 'error'], (ct && ct.show) || {});
const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const wjReadyAt = (mon) => day0(mon.endAt - 1) + DAY;
const monGate = (mon) => ((mon.items || []).some((it) => it.type === 'wjcount') ? wjReadyAt(mon) : mon.endAt);
const depOf = (it, items) => (it.dep && it.dep.item ? it.dep : it.needIf === 'miss' ? { item: ((items || []).find((x) => x.type === 'score') || {}).id, when: 'miss', days: 2 } : null);
function monBase(mon) {
  const all = mon.items || [], d = (it) => { const x = depOf(it, all), u = x && all.find((y) => y.id === x.item); return u && u.type !== 'score' && x.when === 'miss' ? Number(x.days ?? 2) : 0; };
  return mon.endAt + (all.some((it) => it.type === 'score' || it.type === 'wjcount') ? DAY - 1 : 0) + Math.max(0, ...all.map(d)) * DAY;
}
const day0 = (ms) => new Date(new Date(ms).setHours(0, 0, 0, 0)).getTime();
const clampR = (v, def, min, max) => { let x = v == null || v === '' ? NaN : Number(v); if (!Number.isFinite(x)) x = def;   // 沒填（null）要用預設值，Number(null) 會變成 0
  return min != null && max != null ? Math.min(Math.max(x, min), max) : def; };
const extraKey = (it) => (it.type === 'daily' ? 'minDays' : it.type === 'rate' ? 'minSample' : it.type === 'score' ? 'times' : '');
function monSnapshot(route, targets, extras, days, off) {
  const ms = (route.steps || []).find((s) => s.action === 'monitor');
  const period = clampR(days, (ms && ms.due) || 14, route.monDaysMin, route.monDaysMax);
  const skip = new Set((off || []).filter((id) => (route.monitorItems || []).some((it) => it.id === id && it.required === false)));
  (route.monitorItems || []).forEach((it) => { const d = depOf(it, route.monitorItems); if (d && skip.has(d.item)) skip.add(it.id); });   // 取消觀察的項目，依賴它的也一起取消
  const items = (route.monitorItems || []).filter((it) => !skip.has(it.id)).map((it) => {
    const x = Object.assign({}, it, { required: true, target: clampR((targets || {})[it.id], it.target, it.min, it.max) });
    const k = extraKey(it);
    if (k) x[k] = clampR((extras || {})[it.id], it[k] != null ? it[k] : (k === 'times' ? 1 : 0), it.extraMin, it.extraMax);   // 舊的測驗成績項目沒有 times，當 1 格
    if (it.type === 'daily' && x.minDays > period) fail(`${it.name.zh}：至少達標天數（${x.minDays}）不能超過觀察期（${period} 天） / days to meet exceed the period`);
    return x;
  });
  if (!items.length && (route.monitorItems || []).length) fail('至少要觀察一個項目 / Keep at least one monitor item');
  // autoItems（12/21）：系統帶入的項目代碼，Firestore 規則用它擋人手動寫分數
  return items.length ? { items, days: period, startAt: 0, endAt: 0, small: false, autoItems: items.filter((it) => it.auto).map((it) => it.id) } : null;
}
const PP_DEFAULT = [
  { k: 'p_leave', zh: '專員休假或請假', en: 'Agent on leave' }, { k: 'p_shift', zh: '排班異動', en: 'Schedule change' },
  { k: 'p_reach', zh: '暫時聯絡不到專員確認', en: 'Agent not reachable for confirmation' }, { k: 'p_sys', zh: '系統或工具問題', en: 'System or tool issue' },
  { k: 'p_other', zh: '其他', en: 'Other' },
];
function closeOptsOf(snap, step) {
  const hasBr = (snap.steps || []).some((x) => x.branch);
  const d = {
    improved: { on: true, zh: '已改善', en: 'Improved' },
    extend: { on: true, zh: '延長觀察', en: 'Extend tracking', max: snap.extendMax != null ? snap.extendMax : null, days: null },
    dispose: { on: hasBr, zh: '未達標，轉處置', en: 'Not met, refer for action' },
    cancel: { on: false, zh: '終止', en: 'Terminate' },
  };
  const o = (step && step.closeOpts) || {};
  Object.keys(d).forEach((k) => { d[k] = Object.assign(d[k], o[k] || {}); });
  if (!hasBr) d.dispose.on = false;
  return d;
}
const BASE_FIELDS = JSON.parse(JSON.stringify(FIELDS));
const BASE_OPTS = Object.assign({}, OPT_NAME);
function applyFieldConf(cf) {
  Object.keys(FIELDS).forEach((k) => { delete FIELDS[k]; });
  Object.assign(FIELDS, JSON.parse(JSON.stringify(BASE_FIELDS)), JSON.parse(JSON.stringify((cf && cf.fields) || {})));
  Object.keys(FIELDS).forEach((k) => { if (FIELDS[k] && FIELDS[k].deleted) delete FIELDS[k]; });
  Object.keys(OPT_NAME).forEach((k) => { delete OPT_NAME[k]; });
  Object.assign(OPT_NAME, BASE_OPTS, (cf && cf.optNames) || {});
  optSync(FIELDS);
}
function optSync(fs) {
  Object.values(fs).forEach((g) => (g.fields || []).forEach((f) => {
    if (!f.optFrom) return;
    const [sg, sk] = f.optFrom.split('|'), s = ((fs[sg] || {}).fields || []).find((x) => x.key === sk);
    if (!s || s === f || s.optFrom || !s.opts) return;
    f.opts = s.opts.slice(); if ((s.optOff || []).length) f.optOff = s.optOff.slice(); else delete f.optOff;
  }));
}
const onLeave = (u, t) => !!(u && u.leave && u.leave.from && t >= u.leave.from && t <= (u.leave.to || u.leave.from) + DAY - 1);
function delegateOf(email, us, avoid, t) {
  const u = us[email];
  if (!u || !onLeave(u, t)) return { email, actingFor: '' };
  for (const d of u.delegates || []) if (us[d] && us[d].active !== false && !onLeave(us[d], t) && !avoid.includes(d)) return { email: d, actingFor: email };
  if (u.sup && !avoid.includes(u.sup)) return { email: u.sup, actingFor: email };
  return { email, actingFor: '' };
}
function deputiesOf(c, us) {
  const as = c.assignees || [], out = [];
  if (c.status !== 'open') return out;
  const avoid = activeMembers(c).map((m) => m.email).concat(apLive(c) ? conflictSet(c, us).concat([c.initiator, c.ap.by]) : avoidOf(stepOf(c, c.step) || {}, c, us));
  as.forEach((a) => {
    const p = a.actingFor || a.email, mid = a.mid || '';
    ((us[p] || {}).delegates || []).forEach((d) => {
      if (!us[d] || us[d].active === false || avoid.includes(d) || as.some((x) => x.email === d && (!x.mid || x.mid === mid)) || out.some((x) => x.email === d && x.mid === mid)) return;
      out.push({ email: d, for: p, mid });
    });
  });
  // 副 PIC（12/24）：輪到 PIC 的站，副 PIC 隨時可以代為處理
  if (isItem(c) && c.pic2 && us[c.pic2] && us[c.pic2].active !== false && !avoid.includes(c.pic2)) as.filter((a) => (a.actingFor || a.email) === c.pic && a.email !== c.pic2 && !out.some((x) => x.email === c.pic2)).forEach((a) => out.push({ email: c.pic2, for: c.pic, mid: a.mid || '' }));
  return out;
}
function conflictSet(c, us) {
  if (isItem(c)) return uniq([c.pic, c.pic2]);   // 事項的單：PIC、副 PIC 不能審自己改的東西
  const ms = activeMembers(c).map((m) => m.email);
  return uniq(ms.concat(ms.map((e) => (us[e] || {}).sup)));
}
const iniUnit = (c) => (String(c.initiator || '').startsWith('unit:') ? c.initiator.slice(5) : '');
const iniName = (c, us) => (iniUnit(c) ? (((CONF && CONF.units) || {})[iniUnit(c)] || {}).zh || iniUnit(c) : (us[c.initiator] || {}).name || c.initiator);
const sodOf = (step) => (step.sod != null ? step.sod : ['check', 'close'].includes(step.action) ? 'member' : '');
function ruleRaw(rule, c, us) {
  rule = String(rule || '');
  if (rule === 'initiator') return iniUnit(c) ? ruleRaw(c.initiator, c, us) : [{ email: c.initiator }];
  if (rule === 'initiator_sup') return uniq(ruleRaw('initiator', c, us).map((x) => (us[x.email] || {}).sup)).map((e) => ({ email: e }));
  if (rule === 'pic') return [{ email: c.pic }];
  if (rule === 'member') return activeMembers(c).map((m) => ({ email: m.email, mid: m.id }));
  if (rule === 'member_tl') return activeMembers(c).map((m) => ({ email: (us[m.email] || {}).sup, mid: m.id }));
  if (rule === 'tl_sup') return activeMembers(c).map((m) => ({ email: (us[(us[m.email] || {}).sup] || {}).sup, mid: m.id }));   // 只給關注人用
  if (rule.startsWith('unit:')) return Object.entries(us).filter(([, u]) => u.unit === rule.slice(5) && u.active !== false).map(([e]) => ({ email: e }));
  return [];
}
function avoidOf(step, c, us) {
  const sod = sodOf(step);
  return sod ? conflictSet(c, us).concat(sod === 'member' ? [] : [c.initiator], sod === 'appeal' ? [c.from] : []).filter(Boolean) : [];
}
function resolveStep(step, c, us, t) {
  const rule = String(step.assignee || ''), avoid = avoidOf(step, c, us);
  let raw = ruleRaw(rule, c, us);
  raw = raw.filter((r) => r.email);
  const out = [];
  raw.forEach((r) => {
    const d = delegateOf(r.email, us, avoid, t);
    if (avoid.includes(d.email)) return;          // 單位規則：衝突的人跳過，剩下的人接手
    out.push(Object.assign({ mid: r.mid || '' }, d));
  });
  if (!out.length) {
    // 12/18：直接寫出找不到人的實際原因
    const nm = (e) => ((us[e] || {}).name) || e;
    const why = [], whyEn = [];
    if (rule === 'initiator_sup') {
      if (!raw.length) { why.push(`啟案人 ${iniName(c, us)} 沒有設定直屬主管`); whyEn.push(`initiator ${iniName(c, us)} has no supervisor`); }
    } else if (rule === 'member' || rule === 'member_tl') {
      if (!activeMembers(c).length) { why.push('還沒有加入成員'); whyEn.push('no members yet'); }
      if (rule === 'member_tl') activeMembers(c).forEach((m) => {
        const sup = (us[m.email] || {}).sup;
        if (!sup) { why.push(`${nm(m.email)} 沒有設定直屬主管`); whyEn.push(`${nm(m.email)} has no supervisor`); }
        else if (!us[sup] || us[sup].active === false) { why.push(`${nm(m.email)} 的直屬主管 ${sup} 不在名單或已停用`); whyEn.push(`supervisor ${sup} of ${nm(m.email)} is not in the list or inactive`); }
      });
    } else if (rule === 'pic' && !c.pic) { why.push('還沒有指定 PIC'); whyEn.push('no PIC chosen');
    } else if (rule.startsWith('unit:')) {
      const code = rule.slice(5), un = ((CONF && CONF.units) || {})[code] || {};
      if (!raw.length) { why.push(`執行人是「${un.zh || code}」單位，但這個單位目前沒有在職的人`); whyEn.push(`unit "${un.en || code}" has no active people`); }
    }
    if (!why.length && raw.length) { why.push(isItem(c) ? '可以處理的人只有 PIC 自己，要由另一個人審核（職責分離）' : sodOf(step) === 'appeal' ? '可以處理的人都是啟案人、送單的人、成員或成員的直屬主管（職責分離），這個單位要再加一個人' : sodOf(step) === 'init' ? '可以處理的人都是啟案人、成員或成員的直屬主管（職責分離），這個單位要再加一個人' : '可以處理的人都是成員或成員的直屬主管（職責分離）'); whyEn.push('everyone eligible is excluded by separation of duties'); }
    if (!why.length) { why.push('執行人沒有設定'); whyEn.push('no assignee rule'); }
    fail(`第 ${step.no} 站「${step.name.zh}」找不到處理的人：${why.join('；')} / Step ${step.no} "${step.name.en}": ${whyEn.join('; ')}`);
  }
  return out;
}
const activeMembers = (c) => (c.members || []).filter((m) => m.status !== 'removed');
const stepOf = (c, no) => c.snap.steps.find((s) => s.no === no);
function apNorm(r) {
  if (!r || !r.appeal) return r;
  const s = (r.steps || [])[1];
  if (r.appeal.on && s && !r.steps.some((x) => x.appeal && x.appeal.on)) s.appeal = Object.assign({}, r.appeal);
  delete r.appeal;
  return r;
}
function apCfg(r) {
  const i = ((r && r.steps) || []).findIndex((s) => s.appeal && s.appeal.on && s.action === 'reply' && !s.branch);
  return i < 0 ? null : Object.assign({}, r.steps[i].appeal, { no: i + 1 });
}
const apLive = (c) => c.status === 'open' && !!c.ap && ['open', 'fix'].includes(c.ap.st);
const AP_NAME = { open: { zh: '平反審核', en: 'Appeal review' }, fix: { zh: '平反成立，待改成績', en: 'Appeal upheld, score to be fixed' } };
const fieldOff = (snap, g, f) => !!f.off || (g === 'RCA' && f.key === 'agree' && !!(snap && (snap.noAgree || apCfg(snap))));
const isBtn = (snap) => !!(snap && (snap.steps || []).some((s) => s.btns));
const isStep = (to) => typeof to === 'number';
const fwdBtn = (s) => { const l = (s.btns || []).filter((b) => b.kind === 'fwd'); return l.find((b) => b.cond !== 'allMet' || !b.auto) || l[0]; };
function mainLine(snap, from) {
  const out = [], st = snap.steps || [];
  if (!isBtn(snap)) return st.filter((s) => !s.branch && s.no >= (from || 1)).map((s) => s.no);
  let s = st.find((x) => x.no === (from || 1));
  while (s && !out.includes(s.no)) { out.push(s.no); const b = fwdBtn(s); s = b && isStep(b.to) ? st.find((x) => x.no === b.to) : null; }
  return out;
}
function toBtns(r0) {
  if (!r0 || isBtn(r0)) return r0;
  const r = apNorm(JSON.parse(JSON.stringify(r0))), old = r.steps || [], ap = apCfg(r), br = old.filter((s) => s.branch), ms = old.find((s) => s.action === 'monitor' && !s.branch);
  const ends = [], E = (out) => { let e = ends.find((x) => x.out === out); if (!e) { e = { id: 'e' + (ends.length + 1), out }; ends.push(e); } return e.id; };
  const T = (zh, en) => ({ zh, en });
  const steps = old.map((s) => {
    const L = old.filter((x) => !!x.branch === !!s.branch), nx = L[L.indexOf(s) + 1], btns = [];
    const add = (kind, label, to, x) => btns.push(Object.assign({ id: `b${s.no}_${btns.length + 1}`, kind, label, to }, x || {}));
    const opts = (s.fwdOpts || []).length ? { opts: s.fwdOpts } : {};
    if (s.action === 'create') add('fwd', T('送出', 'Submit'), nx && nx.no);
    if (s.action === 'reply') add('fwd', T('送出', 'Submit'), nx && nx.no, Object.assign({ remark: 'opt' }, opts));
    if (['review', 'check'].includes(s.action)) add('fwd', T('通過', 'Approve'), nx && nx.no, Object.assign({ remark: 'opt' }, opts));
    if (s.action === 'monitor') {
      if (s.autoClose) add('fwd', T('達標結案', 'Close (target met)'), E('improved'), { cond: 'allMet', auto: true, remark: 'opt' });
      add('fwd', T('送出', 'Submit'), nx && nx.no, Object.assign({ remark: 'opt' }, opts, (r.monitorItems || []).some((it) => it.auto) ? { auto: true } : {}));
    }
    if (s.action === 'close' && s.branch) add('fwd', T('處置完成，結案', 'Close (disposition done)'), E('disp'), { remark: 'opt' });
    if (s.action === 'close' && !s.branch) {
      const co = closeOptsOf(r, s), nm = (o) => T(o.zh, o.en);
      if (co.improved.on) add('fwd', nm(co.improved), E('improved'), Object.assign({ remark: 'opt' }, br.length ? { cond: 'allMet' } : {}));
      if (!br.length) add('oth', T('未改善', 'Not improved'), E('notimp'), { remark: 'opt' });
      const x = co.extend, thr = x.avgMin != null || x.gainMin != null;
      if (x.on && ms) add('oth', nm(x), ms.no, Object.assign({ remark: 'opt', max: x.max != null ? x.max : null, days: x.days || null }, thr ? { cond: 'extend', thr: { avgMin: x.avgMin ?? null, gainMin: x.gainMin ?? null, base: x.base || '' } } : {}));
      if (co.dispose.on) add('oth', nm(co.dispose), br[0].no, { remark: 'opt' });
      if (co.cancel.on) add('oth', nm(co.cancel), E('cancel'), { remark: 'req' });
    }
    (s.returnTo || []).forEach((n) => { const t2 = old.find((y) => y.no === n); add('ret', T(`退回：${t2 ? t2.name.zh : n}`, `Return: ${t2 ? t2.name.en : n}`), n, { remark: 'req', reasons: s.retReasons || [] }); });
    if (ap && ap.no === s.no) add('oth', T('提出平反', 'Appeal'), old.length + 1, { max: 1, cond: 'first', remark: 'req', remarkLabel: T('平反理由', 'Reason for appeal'), link: true });
    const pp = s.postpone || (s.action === 'reply' && r.postponeDays > 0 ? { on: true, max: r.postponeDays, days: 1, noOnReturn: false, reasons: PP_DEFAULT } : null);
    return Object.assign({ no: s.no, name: s.name, action: s.action, assignee: s.assignee, groups: s.groups || [], due: s.due || 0, dueUnit: s.dueUnit || '', sod: ['check', 'close'].includes(s.action) ? 'member' : '',
      postpone: pp, noFill: s.noFill || [], btns }, s.branch ? { tag: 'disp' } : {});
  });
  if (ap) {
    const n = old.length, mk = (no, zh, en, action, assignee, groups, due, btns, sod) => steps.push({ no, name: T(zh, en), action, assignee, groups, due, dueUnit: '', sod, postpone: null, noFill: [], btns });
    mk(n + 1, '審核平反', 'Appeal review', 'review', ap.decider, [], ap.decideDays || 0, [
      { id: `b${n + 1}_1`, kind: 'fwd', label: T('平反成立', 'Uphold'), to: ap.correct ? n + 2 : E('withdraw'), remark: 'req' },
      { id: `b${n + 1}_2`, kind: 'ret', label: T('駁回', 'Reject'), to: ap.no, remark: 'req', reasons: [], noRewrite: true }], 'appeal');
    if (ap.correct) mk(n + 2, '平反成立，改成績', 'Upheld, fix the score', 'reply', ap.correct, ['APFIX'], ap.correctDays || 0, [{ id: `b${n + 2}_1`, kind: 'fwd', label: T('成績已更新', 'Score updated'), to: E('withdraw'), remark: 'opt' }], 'init');
  }
  const out = Object.assign({}, r, { steps, ends, noAgree: !!ap, oneRid: !!ap });
  if (ap) out.noDispute = true;
  ['extendMax', 'postponeDays'].forEach((k) => delete out[k]);
  return out;
}
const viaSet = (c, b) => { if (b && b.id) c.via = { b: b.id, at: c.stepAt }; };
const D_OPEN = ['open', 'correcting'];
const filled = (v) => v != null && String(v).trim() !== '';
function fieldOn(c, mid, g, f) {
  if (!f.showIf) return true;
  const src = mid === 'case' ? (c.fields.case || {}) : ((c.fields.m || {})[mid] || {});
  const v = ((src[f.showIf.g || g]) || {})[f.showIf.key];
  return (Array.isArray(v) ? v : [v]).some((x) => f.showIf.in.includes(x));   // 下拉複選：勾到任一項就成立（12/18）
}
function missingOf(c, step, mid) {
  const out = [];
  (step.groups || []).forEach((g) => (FIELDS[g] ? FIELDS[g].fields : []).forEach((f) => {
    if (!f.req || fieldOff(c.snap, g, f)) return;
    if (f.showIf) {   // 依條件出現的欄位：條件成立才算必填
      if (f.lv === 'case') { if ((mid === undefined || mid === 'case') && fieldOn(c, 'case', g, f) && !filled(((c.fields.case || {})[g] || {})[f.key])) out.push({ mid: 'case', group: g, key: f.key }); return; }
      activeMembers(c).filter((m) => mid === undefined || mid === m.id).forEach((m) => { if (fieldOn(c, m.id, g, f) && !filled((((c.fields.m || {})[m.id] || {})[g] || {})[f.key])) out.push({ mid: m.id, group: g, key: f.key }); });
      return;
    }
    if (f.lv === 'case') { if ((mid === undefined || mid === 'case') && !filled(((c.fields.case || {})[g] || {})[f.key])) out.push({ mid: 'case', group: g, key: f.key }); return; }
    activeMembers(c).filter((m) => mid === undefined || mid === m.id).forEach((m) => {
      if (!filled((((c.fields.m || {})[m.id] || {})[g] || {})[f.key])) out.push({ mid: m.id, group: g, key: f.key });
    });
  }));
  return out;
}
function summaryOf(c, us) {
  const step = stepOf(c, c.step) || {};
  return {
    title: c.title, type: c.type, route: c.route, routeName: c.routeName, severity: c.severity, source: c.source, l2: c.l2 || [],
    step: c.step, stepName: apLive(c) ? AP_NAME[c.ap.st] : step.name || null, action: apLive(c) ? 'appeal' : step.action || '', status: c.status, due: c.due || 0,
    assignees: (c.assignees || []).map((a) => a.email), assigneeNames: (c.assignees || []).map((a) => (us[a.email] || {}).name || a.email),
    dlg: (c.dlg || []).map((a) => a.email), dlgFor: (c.dlg || []).map((a) => (us[a.for] || {}).name || a.for),   // 代理人、代理誰（順序對應）
    rids: activeMembers(c).flatMap((m) => (m.rids || []).filter((x) => !x.removed).map((x) => x.rid)),
    dWho: uniq((c.disputes || []).filter((d) => D_OPEN.includes(d.status)).flatMap((d) => d.who || [])), dOpen: (c.disputes || []).filter((d) => D_OPEN.includes(d.status)).length,
    members: activeMembers(c).map((m) => m.email), memberNames: activeMembers(c).map((m) => (us[m.email] || {}).name || m.email),
    initiator: c.initiator, initiatorName: iniName(c, us),
    viewers: c.viewers, createdAt: c.createdAt, updatedAt: c.updatedAt, closedAt: c.closedAt || 0, result: c.result || '',
    batch: c.batch || '', batchN: c.batchN || 0, ...(c.status === 'open' && step.action === 'monitor' && c.monitor && c.monitor.endAt ? { monEnd: monGate(c.monitor), ...(c.monLook ? { monLook: true } : {}) } : {}),     // monEnd：追蹤什麼時候期滿，排程用（12/27）
    // 狀態呈現（12/18）：退回第幾次（retL＝退回的那顆按鈕的文字）、延長觀察次數、是否在處置分支、終止原因
    retN: c.status === 'open' && (c.retFlag === c.step || (c.step === 1 && c.returnedFrom && c.last && c.last.kind === 'ret')) ? ((c.retN || {})[c.step] || 1) : 0, extN: c.extN || 0, ...(c.status === 'open' && (c.retFlag === c.step || c.returnedFrom) && c.last && c.last.kind === 'ret' ? { retL: c.last.label } : {}), inBr: !!step.branch || step.tag === 'disp', termReason: c.termReason || null,
    ...(c.ap ? { ap: c.ap.st } : {}), ...(c.ridAsk ? { ridAsk: true } : {}),     // QASA 上的專員不同，等 QA 決定（12/25）
    ...(isItem(c) ? { kind: 'item', subj: c.subj || {}, pic: c.pic || '', picName: (us[c.pic] || {}).name || c.pic || '', pic2: c.pic2 || '', pic2Name: (us[c.pic2] || {}).name || c.pic2 || '', cls: c.cls || {}, plus: c.plus || [], ai: c.ai || '', shots: c.shots || [], ...(c.src && c.src.ref ? { ref: c.src.ref } : {}),
      line: mainLine(c.snap).filter((no) => no !== 1).map((no) => Object.assign({ n: no }, stepOf(c, no).name, (c.stepsAt || {})[no] ? { done: c.stepsAt[no] } : {})),   // 主線有哪些站（RR Helper 側邊欄畫進度用）
      last: c.last ? { by: (us[c.last.by] || {}).name || c.last.by || '', label: c.last.label || null, note: String(c.last.note || '').slice(0, 300), ...(c.last.link ? { link: c.last.link } : {}), ...(c.last.shots ? { sn: c.last.shots.length } : {}) } : null } : {}),
  };
}
const mdOf = (ms) => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()}`; };
const catHit = (r, cat, name) => ((r.quizCats || []).length ? r.quizCats.includes(cat) : !cat && !name ? true : /晨練/.test(name || '') || cat === 'morning');
const quizRoute = (cf, unit, cat, name) => Object.keys(cf.routes || {}).find((k) => { const r = cf.routes[k]; return r.type === 'QUIZ' && r.active && (!(r.units || []).length || r.units.includes(unit)) && catHit(r, cat, name); }) || '';
function intakeStd(x, r) {
  const it = ((r && r.monitorItems) || []).find((m) => m.type === 'score');
  if (it && it.judge !== 'avg') return `立案後新考的 ${it.times || x.n} 次每次都 ≥ ${it.target}`;
  return `立案後新考的近 ${x.n} 次平均 ≥ ${x.target}`;
}
function tryRoute(c, us) {
  c.snap.steps.forEach((st) => resolveStep(st, c, us, now()));
  // 送單的人不能處理下一站（職責分離 appeal）：先確認換人後還找得到處理的人
  c.snap.steps.forEach((st) => (st.btns || []).forEach((bt) => {
    const to = isStep(bt.to) ? stepOf(c, bt.to) : null;
    if (to && sodOf(to) === 'appeal') resolveStep(st, c, us, now()).forEach((h) => resolveStep(to, Object.assign({}, c, { from: h.email }), us, now()));
  }));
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
function viewersOf(c, us) {
  const ms = activeMembers(c).map((m) => m.email);
  c.dlg = deputiesOf(c, us);
  const watch = ((c.snap || {}).watch || []).flatMap((r) => ruleRaw(r, c, us)).map((x) => x.email).filter((e) => e && us[e] && us[e].active !== false && !ms.includes(e));
  return uniq((iniUnit(c) ? [] : [c.initiator]).concat(isItem(c) ? uniq([c.pic, c.pic2]) : [], watch, c.dlg.map((a) => a.email), ms.map((e) => (us[e] || {}).sup), (c.assignees || []).map((a) => a.email), (c.disputes || []).flatMap((d) => (d.who || []).concat([d.by])), c.viewers || []));
}
const twDay = (ms) => Math.floor((ms + 8 * 3600000) / DAY) * DAY - 8 * 3600000;
const isWork = (step) => !!(step && step.dueUnit === 'work');
function dayOff(t) { const h = (CONF || {}).holidays || {}, k = dayKey(t), wd = new Date(t).getDay(); return (h.on || []).includes(k) ? false : (h.off || []).includes(k) || wd === 0 || wd === 6; }
function addDue(from, days, step) {
  if (!isWork(step)) return from + days * DAY;
  const d = days < 0 ? -1 : 1;
  let t = from, n = 0;
  while (n < Math.abs(days)) { t += d * DAY; if (!dayOff(t)) n++; }
  return t;
}
function stepDue(from, step) {
  if (!step) return 0;
  if (step.due) return addDue(from, step.due, step);
  if (!step.dueDay) return 0;
  const [h, m] = step.dueDay.split(':').map(Number);
  let t = twDay(from) + h * 3600000 + m * 60000;
  while (t <= from || (isWork(step) && dayOff(t))) t += DAY;
  return t;
}
function enterStep(c, no, us) {
  delete c.retFlag;   // 往下走或重新送出，就不再是「退回重寫」
  const step = stepOf(c, no);
  if (!step) { c.status = 'closed'; c.assignees = []; c.due = 0; return; }
  { const a = apCfg(c.snap); if (a && no > a.no) c.apPast = true; }   // 已經過了可以平反的那一站
  c.step = no; c.stepAt = now(); c.done = {}; delete c.monLook; if (c.monitor) delete c.monitor.retDue;
  if (!(c.been || []).includes(no)) c.been = (c.been || []).concat(no);     // 到過哪些站（12/30）
  c.assignees = resolveStep(step, c, us, now());
  c.due = stepDue(now(), step);
  if (step.action === 'monitor' && c.monitor) {
    // 觀察期從進到這一步開始；延長觀察時由 extend 設定新的結束日
    if (!c.monitor.startAt) c.monitor.startAt = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
    if (!c.monitor.endAt || c.monitor.endAt < now()) c.monitor.endAt = c.monitor.startAt + (c.monitor.days || step.due || 14) * DAY;
    c.due = monBase(c.monitor);   // 測驗成績：觀察期滿的隔天還有一天可以補分數或勾原因，過了那天才算逾期（自動展延，12/15）
  }
}
return { VERSION: 'RRACT-dev-2026-12-30b', init(email, conf) { ME = { email }; CONF = conf; applyFieldConf(conf); }, monSnapshot, missingOf, tryRoute, fwdBtn, viaSet, enterStep, summaryOf, viewersOf, quizRoute, catHit, intakeQinfo, intakeTitle, intakeScenario, typeShow, mdOf, logId, toBtns, filled, FIELDS, applyFieldConf };
})();
if (typeof window !== 'undefined') window.RRACT_CORE = RRACT_CORE;
