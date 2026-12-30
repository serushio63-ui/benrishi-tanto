/* 数字・名前・期日。ここだけ直せば全体に効く */
export const SUBJECTS = {            // n は本試験の出題数（計60問）
  tokujitsu: { name: '特許・実用新案', short: '特実', n: 20 },
  isho:      { name: '意匠', short: '意匠', n: 10 },
  shohyo:    { name: '商標', short: '商標', n: 10 },
  joyaku:    { name: '条約', short: '条約', n: 10 },
  chofu:     { name: '著作権・不正競争', short: '著・不競', n: 10 },
};
export const KINDS = {
  past: '過去問', limb: '過去問の肢', term: '期間・年数', def: '定義', cap: '条文見出し', who: '誰がするか',
  yen: '金額', deem: 'みなす・推定', modal: 'できる・義務', drill: '本の練習問題',
};
export const EXAM = '2027-05-16';    // 仮。公告が出たら設定画面で直す
export const MINUTES = 120;          // 1日に使う時間
export const PASS = { all: 65, each: 40 };   // 合格の基準（％）
export const FINISH_BEFORE = 30;     // 新しい問題は、試験の何日前までにひと通り終えるか
export const RETRY_AFTER = 5;        // 間違えた問題を、何問後にもう一度出すか
export const SOLID = 21;             // 間隔がこの日数以上になったら「定着」
export const TEXTBOOK = 'https://learning.agaroot.jp/customer/learning/book';
export const DAY_START = 4;          // 朝4時までは前の日
