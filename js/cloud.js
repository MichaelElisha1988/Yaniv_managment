/**
 * גיבוי ושיתוף נתונים בענן לפי קוד של 9 ספרות (Firebase Realtime Database, REST)
 */
import { DATABASE_URL } from './cloud-config.js';

const CODE_KEY = 'yaniv_cloud_code_v1';
const MAX_SIZE = 900000;

export const isValidCode = (code) => /^\d{9}$/.test(code);

function generateCode() {
  const [random] = crypto.getRandomValues(new Uint32Array(1));
  return String(random % 1000000000).padStart(9, '0');
}

const urlFor = (code) => `${DATABASE_URL.replace(/\/+$/, '')}/backups/${code}.json`;

async function request(code, options) {
  const response = await fetch(urlFor(code), { cache: 'no-store', ...options });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export const Cloud = {
  isConfigured: () => DATABASE_URL !== '',

  getMyCode: () => localStorage.getItem(CODE_KEY),

  // שמירה תחת הקוד של המכשיר. בפעם הראשונה נוצר קוד פנוי חדש
  async upload(json) {
    const data = JSON.stringify(JSON.parse(json));
    if (data.length > MAX_SIZE) throw new Error('too large');

    let code = this.getMyCode();
    if (!code) {
      do { code = generateCode(); } while (await request(code) !== null);
    }

    await request(code, { method: 'PUT', body: JSON.stringify({ data, updatedAt: Date.now() }) });
    localStorage.setItem(CODE_KEY, code);
    return code;
  },

  // מחזיר את מחרוזת הנתונים, או null אם אין כלום תחת הקוד
  async download(code) {
    if (!isValidCode(code)) return null;
    const record = await request(code);
    return record?.data ?? null;
  },
};
