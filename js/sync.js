/**
 * מיזוג נתונים בין כמה מכשירים שמשתמשים באותו קוד.
 * base = המצב בסנכרון האחרון. כך מוסיפים רק את מה שהשתנה מאז, בלי לספור פעמיים.
 */

const STAT_KEYS = ['gamesPlayed', 'gamesWon', 'roundsWon', 'asafMade', 'asafReceived', 'resetsCount'];

// שחקן מזוהה לפי שם, כי לכל מכשיר יש מזהים משלו
const nameKey = (p) => String(p.name || '').trim().toLowerCase();

function mergeStats(remote = {}, local = {}, base) {
  const stats = {};
  STAT_KEYS.forEach(key => {
    const r = Number(remote[key]) || 0;
    const l = Number(local[key]) || 0;
    // בחיבור הראשון אין base, ולוקחים את הגבוה כדי לא להכפיל נתונים שהועתקו
    stats[key] = base ? Math.max(0, r + l - (Number(base[key]) || 0)) : Math.max(r, l);
  });
  return stats;
}

/**
 * התוצאה שומרת את המזהים המקומיים. שחקן שנמחק במכשיר (נמצא ב-base ולא אצלו) לא חוזר אליו,
 * אלא אם keepDeleted, כלומר כשבונים את העותק לענן.
 */
export function mergePlayers(remote = [], local = [], base = [], { keepDeleted = false } = {}) {
  const remoteByName = new Map(remote.map(p => [nameKey(p), p]));
  const baseByName = new Map(base.map(p => [nameKey(p), p]));

  const merged = local.map(player => {
    const name = nameKey(player);
    const other = remoteByName.get(name);
    remoteByName.delete(name);
    if (!other) return player;
    return { ...player, stats: mergeStats(other.stats, player.stats, baseByName.get(name)?.stats) };
  });

  const usedIds = new Set(merged.map(p => p.id));
  remoteByName.forEach((player, name) => {
    if (!keepDeleted && baseByName.has(name)) return;
    let { id } = player;
    while (usedIds.has(id)) id = `${id}_x`;
    usedIds.add(id);
    merged.push({ ...player, id });
  });

  return merged;
}

export function mergeGames(a = [], b = []) {
  const byId = new Map([...a, ...b].map(g => [g.id, g]));
  return [...byId.values()]
    .sort((x, y) => String(y.date).localeCompare(String(x.date)))
    .slice(0, 200);
}
