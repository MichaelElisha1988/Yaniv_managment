/**
 * רמות, הישגים וכינויים. הכול מחושב מסטטיסטיקות הקריירה השמורות.
 */

const num = (v) => Number(v) || 0;

function normalize(stats = {}) {
  return {
    played: num(stats.gamesPlayed),
    won: num(stats.gamesWon),
    yaniv: num(stats.roundsWon),
    made: num(stats.asafMade),
    got: num(stats.asafReceived),
    resets: num(stats.resetsCount),
  };
}

const LEVEL_TITLES = ['מתחיל', 'חובבן', 'שחקן שכונה', 'קלפן', 'מקצוען', 'אלוף', 'אגדה'];
const LEVEL_XP = [0, 50, 150, 300, 600, 1000, 1600];

export function getLevel(stats) {
  const s = normalize(stats);
  const xp = s.played * 10 + s.won * 30 + s.yaniv * 3 + s.made * 5 + s.resets * 5;
  let index = 0;
  while (index + 1 < LEVEL_XP.length && xp >= LEVEL_XP[index + 1]) index++;

  const from = LEVEL_XP[index];
  const next = LEVEL_XP[index + 1] ?? null;
  return {
    level: index + 1,
    title: LEVEL_TITLES[index],
    xp,
    next,
    progress: next === null ? 100 : Math.round(((xp - from) / (next - from)) * 100),
  };
}

const ACHIEVEMENTS = [
  { id: 'first_yaniv', icon: '📣', name: 'יניב ראשון', desc: 'הכרזת יניב מוצלחת', key: 'yaniv', goal: 1 },
  { id: 'yaniv_25', icon: '🎺', name: 'הכרוז', desc: '25 הכרזות מוצלחות', key: 'yaniv', goal: 25 },
  { id: 'yaniv_100', icon: '📢', name: 'רמקול אנושי', desc: '100 הכרזות מוצלחות', key: 'yaniv', goal: 100 },
  { id: 'first_win', icon: '🏆', name: 'טעם של ניצחון', desc: 'ניצחון ראשון במשחק', key: 'won', goal: 1 },
  { id: 'win_10', icon: '👑', name: 'שושלת', desc: '10 ניצחונות', key: 'won', goal: 10 },
  { id: 'asaf_1', icon: '⚡', name: 'תפסתי אותך', desc: 'אסף ראשון', key: 'made', goal: 1 },
  { id: 'asaf_15', icon: '🏹', name: 'צייד ראשים', desc: '15 אספים', key: 'made', goal: 15 },
  { id: 'got_10', icon: '🧲', name: 'ספוג אספים', desc: 'לחטוף 10 אספים', key: 'got', goal: 10 },
  { id: 'reset_1', icon: '✂️', name: 'גזור ושמור', desc: 'איפוס ראשון', key: 'resets', goal: 1 },
  { id: 'reset_10', icon: '🪄', name: 'קוסם', desc: '10 איפוסים', key: 'resets', goal: 10 },
  { id: 'played_25', icon: '🪑', name: 'יש לו כיסא קבוע', desc: '25 משחקים', key: 'played', goal: 25 },
];

export function getAchievements(stats) {
  const s = normalize(stats);
  return ACHIEVEMENTS.map(a => ({
    ...a,
    current: Math.min(s[a.key], a.goal),
    unlocked: s[a.key] >= a.goal,
  }));
}

// הכינוי הראשון שמתאים מנצח, ולכן הסדר חשוב
export function getNickname(stats) {
  const s = normalize(stats);
  const calls = s.yaniv + s.got;

  if (s.played === 0 && calls === 0) return '🐣 טרי מהאריזה';
  if (s.got >= 10 && s.made >= 10) return '🎢 רכבת ההרים';
  if (s.got >= 3 && s.got >= s.yaniv) return '🧲 מגנט לאספים';
  if (s.won >= 10 && s.won / s.played >= 0.4) return '🐐 העז האגדית';
  if (s.played >= 3 && s.won / s.played >= 0.5) return '👑 הבוס של השולחן';
  if (s.made >= 5 && s.made >= s.got * 2) return '🥷 הנינג\'ה מהמארב';
  if (s.resets >= 3 && s.resets >= s.played / 2) return '🪄 קוסם האיפוסים';
  if (calls >= 10 && s.yaniv / calls >= 0.85) return '🧊 דם קר';
  if (s.yaniv >= 5 && s.got === 0) return '🦊 השועל הזהיר';
  if (s.played >= 5 && s.won === 0) return '🎁 התורם הנדיב';
  if (s.played >= 5 && s.made === 0) return '🕊️ הפציפיסט';
  if (s.played >= 5 && calls <= s.played) return '🐢 מחכה לקלף המושלם';
  if (calls >= s.played * 4 && calls >= 8) return '🔫 אצבע קלה על היניב';
  if (s.played >= 20) return '🛋️ חלק מהריהוט';
  if (s.got >= 1 && s.yaniv === 0) return '🙈 צעק מוקדם מדי';
  if (s.played <= 3 && s.won >= 1) return '🍀 מזל של מתחילים';
  if (s.played <= 3 && s.made >= 1) return '🦂 העקרב';
  if (s.played <= 3 && s.resets >= 1) return '🧮 מחשבון מהלך';
  if (s.played <= 3 && s.yaniv >= 1) return '📣 הצעקן החדש';
  return '🕵️ הסוס השחור';
}
