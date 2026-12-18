// RR AI Training Platform V2 前端設定（這些都不是機密，可以放在公開 repo；安全由 Firestore 權限規則把關）
window.RRQP_CONFIG = {
  firebase: {
    apiKey: 'AIzaSyC9NaA2XmLgWVlfHFRL5u1n-gPlIwY-6A0',
    authDomain: 'rr-ai-quiz-platform-83040.firebaseapp.com',
    projectId: 'rr-ai-quiz-platform-83040',
    storageBucket: 'rr-ai-quiz-platform-83040.firebasestorage.app',
    messagingSenderId: '291339443871',
    appId: '1:291339443871:web:72c3eba1cd6b02d3b94caa',
  },
  // 第一位 TW 講師（也寫在 firestore.rules 裡）；其他講師在「主題設定 → 講師名單」新增
  OWNER: 'chris.chouyh@shopee.com',
  // RRACT（BPO 改善追蹤）串接（2026-12-18）：長期追蹤的「建議立案」讀 RRACT 進行中的單、送立案申請
  // 同一個公司 Google 帳號登入；RRACT 的 Google 登入要把 RRTP 的網路用戶端 ID 加進「外部專案用戶端 ID 許可清單」才能自動登入
  rract: {
    url: 'https://ops-rr.github.io/rract/',
    firebase: {
      apiKey: 'AIzaSyD-5sR2q5W7aR5G2Sfl3XQNFFNaCsgzdmU',
      authDomain: 'rract-71114.firebaseapp.com',
      projectId: 'rract-71114',
      storageBucket: 'rract-71114.firebasestorage.app',
      messagingSenderId: '861387281148',
      appId: '1:861387281148:web:a7b379cd012763cfc5fd79',
    },
  },
};
