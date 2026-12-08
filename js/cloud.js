/**
 * סנכרון שחקנים והיסטוריה בין מכשירים לפי קוד של 9 ספרות (Firebase Realtime Database, REST)
 */
import { DATABASE_URL } from './cloud-config.js';
import { GameStorage } from './storage.js';
import { mergePlayers, mergeGames } from './sync.js';

const CODE_KEY = 'yaniv_cloud_code_v1';
const BASE_KEY = 'yaniv_cloud_base_v1';
const HISTORY_KEY = 'yaniv_cloud_codes_v1';
const MAX_SIZE = 900000;

export const isValidCode = (code) => /^\d{9}$/.test(code);

function generateCode() {
  const [random] = crypto.getRandomValues(new Uint32Array(1));
  return String(random % 1000000000).padStart(9, '0');
}

const urlFor = (code) => `${DATABASE_URL.replace(/\/+$/, '')}/backups/${code}.json`;

async function request(code, options) {
  const response = await fetch(urlFor(code), { cache: 'no-store', ...options });
  if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
  return response.json();
}

// הנתונים בענן יכולים להגיע מאדם אחר, ולכן מנקים תווים שמאפשרים להזריק HTML
function parseRemote(record) {
  if (!record?.data) return null;
  return JSON.parse(record.data, (key, value) =>
    typeof value === 'string' ? value.replace(/[<>]/g, '').replace(/"/g, '״') : value);
}

// ה-base נשמר גם אחרי התנתקות, כדי שחיבור חוזר לאותו קוד ימזג נכון
function loadBase(code) {
  const saved = JSON.parse(localStorage.getItem(BASE_KEY) || 'null');
  if (Array.isArray(saved)) return code === localStorage.getItem(CODE_KEY) ? saved : [];
  return saved?.code === code ? saved.players : [];
}

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]').filter(item => isValidCode(item.code));
  } catch (e) {
    return [];
  }
}

function rememberCode(code) {
  const others = loadHistory().filter(item => item.code !== code);
  localStorage.setItem(HISTORY_KEY, JSON.stringify([{ code, date: Date.now() }, ...others].slice(0, 5)));
}

// קודם מורידים את הגרסה העדכנית, ממזגים ורק אז שומרים.
// rev עולה באחד בכל שמירה, וכללי האבטחה דוחים שמירה שמבוססת על גרסה ישנה
async function runSync(code, attempt = 1) {
  const record = await request(code);
  const remote = parseRemote(record) || {};
  const rev = (Number(record?.rev) || 0) + 1;
  const base = loadBase(code);
  const localBefore = GameStorage.getSavedPlayers();

  const shared = {
    version: 1,
    players: mergePlayers(remote.players, localBefore, base, { keepDeleted: true }),
    completedGames: mergeGames(remote.completedGames, GameStorage.getArchivedGames()),
  };
  const data = JSON.stringify(shared);
  if (data.length > MAX_SIZE) throw new Error('too large');
  try {
    await request(code, { method: 'PUT', body: JSON.stringify({ data, rev, updatedAt: Date.now() }) });
  } catch (e) {
    // מכשיר אחר שמר בינתיים: מורידים מחדש וממזגים שוב
    if ((e.status === 401 || e.status === 403) && attempt < 3) return runSync(code, attempt + 1);
    throw e;
  }

  // מעדכנים את המכשיר רק אחרי שהשמירה הצליחה, ובלי לאבד שינויים שקרו בינתיים
  GameStorage.saveAllPlayers(mergePlayers(shared.players, GameStorage.getSavedPlayers(), localBefore));
  GameStorage.saveArchivedGames(mergeGames(shared.completedGames, GameStorage.getArchivedGames()));
  localStorage.setItem(CODE_KEY, code);
  localStorage.setItem(BASE_KEY, JSON.stringify({ code, players: shared.players }));
  rememberCode(code);
}

let queue = Promise.resolve();

export const Cloud = {
  isConfigured: () => DATABASE_URL !== '',

  getMyCode: () => localStorage.getItem(CODE_KEY),

  // מוחלף על ידי האפליקציה כדי להציג את מצב הסנכרון
  onStatus: () => {},

  // סנכרונים רצים בזה אחר זה
  sync(code = this.getMyCode()) {
    const result = queue.then(async () => {
      this.onStatus('syncing');
      try {
        await runSync(code);
        this.onStatus('done');
      } catch (e) {
        this.onStatus('error');
        throw e;
      }
    });
    queue = result.catch(() => {});
    return result;
  },

  async create() {
    let code;
    do { code = generateCode(); } while (await request(code) !== null);
    await this.sync(code);
    return code;
  },

  // התחברות לקוד קיים. מחזיר false אם אין כלום תחת הקוד
  async join(code) {
    if (!isValidCode(code) || await request(code) === null) return false;
    await this.sync(code);
    return true;
  },

  getHistory: loadHistory,

  disconnect() {
    const code = this.getMyCode();
    if (code) rememberCode(code);
    localStorage.removeItem(CODE_KEY);
  },
};
