/**
 * נקודת כניסה ראשית לאפליקציה (Yaniv Manager App)
 * כולל ניהול מאגר שחקנים קבוע, מעקב סטטיסטיקות, עצירת משחק באמצע, ומגבלת 5 שחקנים.
 */

import { YanivGame, DEFAULT_SETTINGS, MAX_PLAYERS, MIN_PLAYERS } from './game.js';
import { YanivUI } from './ui.js';
import { GameStorage } from './storage.js';
import { fireConfetti } from './confetti.js';
import { getAchievements } from './achievements.js';
import { Cloud, isValidCode } from './cloud.js';

const AVATARS = ['👑', '🦊', '🦁', '🐺', '🦉', '🐯', '🐼', '🦅', '🦄', '🐲', '🎩', '⚡'];
const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#14b8a6', '#f97316'];

class App {
  constructor() {
    this.ui = new YanivUI();
    this.game = null;
    this.savedPlayers = [];
    this.selectedPlayerIds = [];
    this.setupSettings = { ...DEFAULT_SETTINGS };

    this.init();
  }

  init() {
    this.loadRoster();
    this.bindEvents();

    // בדיקה האם יש משחק פעיל / מושהה שמור
    const savedData = GameStorage.loadActiveGame();
    if (savedData && savedData.players && savedData.players.length >= MIN_PLAYERS) {
      try {
        this.game = YanivGame.fromJSON(savedData);

        if (this.game.isGameOver) {
          this.ui.renderGameOver(
            this.game,
            () => this.handleRematch(),
            () => this.handleStartNewGamePrompt()
          );
          return;
        }

        // אם המשחק מושהה, נציג את מסך ההגדרות עם באנר המשך
        if (this.game.isPaused) {
          this.showSetupView();
          return;
        }

        // אחרת, חזרה ישירה למשחק הפעיל
        this.ui.switchView('view-active-game');
        this.ui.renderActiveGame(this.game);
        this.ui.showToast('משחק שוחזר בהצלחה', '🔄');
        return;
      } catch (e) {
        console.error('Error resuming saved game:', e);
        GameStorage.clearActiveGame();
      }
    }

    this.showSetupView();
  }

  loadRoster() {
    this.savedPlayers = GameStorage.getSavedPlayers();
    const prefs = GameStorage.loadPreferences();

    if (prefs) {
      if (Array.isArray(prefs.selectedPlayerIds)) {
        this.selectedPlayerIds = prefs.selectedPlayerIds.filter(id => this.savedPlayers.some(p => p.id === id));
      }
      if (prefs.settings) {
        this.setupSettings = { ...this.setupSettings, ...prefs.settings };
      }
    }

    // אם עדיין ריק, נבחר את השחקנים הראשונים כברירת מחדל
    if (this.selectedPlayerIds.length === 0) {
      this.selectedPlayerIds = this.savedPlayers.slice(0, Math.min(3, MAX_PLAYERS)).map(p => p.id);
    }

    this.applySettingsToUI();
  }

  saveCurrentPreferences() {
    GameStorage.savePreferences({
      selectedPlayerIds: this.selectedPlayerIds,
      settings: this.setupSettings,
    });
  }

  applySettingsToUI() {
    // יעד נקודות
    document.querySelectorAll('[data-setting="targetScore"]').forEach(btn => {
      btn.classList.toggle('active', parseInt(btn.getAttribute('data-value'), 10) === this.setupSettings.targetScore);
    });

    // חוק אסף
    document.querySelectorAll('[data-setting="asafRule"]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-value') === this.setupSettings.asafRule);
    });

    // חוק החצאים
    const toggleHalving = document.getElementById('toggle-halving');
    const halvingBox = document.getElementById('halving-options-box');
    if (toggleHalving) {
      toggleHalving.checked = !!this.setupSettings.halvingEnabled;
      if (halvingBox) {
        halvingBox.style.display = toggleHalving.checked ? 'block' : 'none';
      }
    }

    // יעד איפוס 50
    document.querySelectorAll('[data-setting="halving50To"]').forEach(btn => {
      btn.classList.toggle('active', parseInt(btn.getAttribute('data-value'), 10) === this.setupSettings.halving50To);
    });
  }

  showSetupView() {
    this.ui.switchView('view-setup');
    this.ui.renderResumeBanner(this.game, () => this.resumeActiveGame());
    this.ui.renderRoster(
      this.savedPlayers,
      this.selectedPlayerIds,
      (pid) => this.togglePlayerSelection(pid),
      (pid) => this.deletePlayerFromRoster(pid)
    );
  }

  togglePlayerSelection(pid) {
    const idx = this.selectedPlayerIds.indexOf(pid);
    if (idx >= 0) {
      this.selectedPlayerIds.splice(idx, 1);
    } else {
      if (this.selectedPlayerIds.length >= MAX_PLAYERS) {
        this.ui.showToast(`במשחק יניב יכולים להשתתף לכל היותר ${MAX_PLAYERS} שחקנים`, '⚠️');
        return;
      }
      this.selectedPlayerIds.push(pid);
    }

    this.saveCurrentPreferences();

    this.ui.renderRoster(
      this.savedPlayers,
      this.selectedPlayerIds,
      (id) => this.togglePlayerSelection(id),
      (id) => this.deletePlayerFromRoster(id)
    );
  }

  async deletePlayerFromRoster(pid) {
    const player = this.savedPlayers.find(p => p.id === pid);
    const name = player ? player.name : 'השחקן';

    const confirmed = await this.ui.confirmDialog({
      title: 'מחיקת שחקן',
      message: `האם למחוק את "${name}" ממאגר השחקנים? הנתונים והסטטיסטיקות שנצברו יימחקו.`,
      icon: '🗑️',
      confirmText: 'מחק שחקן',
      cancelText: 'ביטול',
      isDanger: true,
    });

    if (confirmed) {
      this.savedPlayers = GameStorage.deletePlayer(pid);
      this.selectedPlayerIds = this.selectedPlayerIds.filter(id => id !== pid);
      this.saveCurrentPreferences();
      this.ui.renderRoster(
        this.savedPlayers,
        this.selectedPlayerIds,
        (id) => this.togglePlayerSelection(id),
        (id) => this.deletePlayerFromRoster(id)
      );
      this.ui.showToast(`השחקן "${name}" הוסר מהמאגר`, '🗑️');
    }
  }

  bindEvents() {
    // 1. הוספת שחקן חדש למאגר הקבוע
    const formAddPlayer = document.getElementById('form-add-player');
    const inputPlayerName = document.getElementById('input-player-name');

    if (formAddPlayer && inputPlayerName) {
      formAddPlayer.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = inputPlayerName.value.trim();
        if (!name) return;

        // שם קיים היה מאפס את הסטטיסטיקה של השחקן
        if (GameStorage.getSavedPlayers().some(p => p.name.trim().toLowerCase() === name.toLowerCase())) {
          this.ui.showToast('כבר יש שחקן בשם הזה', '⚠️');
          return;
        }

        const avatar = AVATARS[this.savedPlayers.length % AVATARS.length];
        const color = COLORS[this.savedPlayers.length % COLORS.length];

        const newPlayer = {
          id: `p_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
          name,
          avatar,
          color,
          stats: { gamesPlayed: 0, gamesWon: 0, roundsWon: 0, asafMade: 0, asafReceived: 0 },
        };

        this.savedPlayers = GameStorage.upsertPlayer(newPlayer);

        // אם יש מקום, נוסיף אותו מיד לנבחרים
        if (this.selectedPlayerIds.length < MAX_PLAYERS) {
          this.selectedPlayerIds.push(newPlayer.id);
        }

        this.saveCurrentPreferences();

        inputPlayerName.value = '';
        inputPlayerName.blur();

        this.ui.renderRoster(
          this.savedPlayers,
          this.selectedPlayerIds,
          (id) => this.togglePlayerSelection(id),
          (id) => this.deletePlayerFromRoster(id)
        );

        this.ui.showToast(`השחקן "${name}" נשמר במאגר בהצלחה`, '✅');
        this.autoSync();
      });
    }

    // 2. הגדרת יעד נקודות (100 / 150 / 200)
    document.querySelectorAll('[data-setting="targetScore"]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-setting="targetScore"]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.setupSettings.targetScore = parseInt(btn.getAttribute('data-value'), 10);
        this.saveCurrentPreferences();
      });
    });

    // 3. חוק אסף
    document.querySelectorAll('[data-setting="asafRule"]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-setting="asafRule"]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.setupSettings.asafRule = btn.getAttribute('data-value');
        this.saveCurrentPreferences();
      });
    });

    // 4. חוק החצאים
    const toggleHalving = document.getElementById('toggle-halving');
    const halvingOptionsBox = document.getElementById('halving-options-box');
    if (toggleHalving) {
      toggleHalving.addEventListener('change', (e) => {
        this.setupSettings.halvingEnabled = e.target.checked;
        if (halvingOptionsBox) {
          halvingOptionsBox.style.display = e.target.checked ? 'block' : 'none';
        }
        this.saveCurrentPreferences();
      });
    }

    // 4.1 יעד איפוס ל-50 (25 או 0)
    document.querySelectorAll('[data-setting="halving50To"]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-setting="halving50To"]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.setupSettings.halving50To = parseInt(btn.getAttribute('data-value'), 10);
        this.saveCurrentPreferences();
      });
    });

    // 5. התחלת משחק חדש
    const btnStartGame = document.getElementById('btn-start-game');
    if (btnStartGame) {
      btnStartGame.addEventListener('click', () => this.startGame());
    }

    // 6. הזנת סבב
    const btnRecordRound = document.getElementById('btn-record-round');
    if (btnRecordRound) {
      btnRecordRound.addEventListener('click', () => {
        if (!this.game) return;
        this.ui.openRecordRoundModal(this.game, (callerId, cardValues) => {
          this.submitRound(callerId, cardValues);
        });
      });
    }

    const btnCloseModalRecord = document.getElementById('modal-btn-close-record');
    if (btnCloseModalRecord) {
      btnCloseModalRecord.addEventListener('click', () => {
        this.ui.closeRecordRoundModal();
      });
    }

    // 7. לוח ניקוד והיסטוריה
    const btnViewHistory = document.getElementById('btn-view-history');
    if (btnViewHistory) {
      btnViewHistory.addEventListener('click', () => {
        if (this.game) this.ui.openHistoryModal(this.game);
      });
    }

    const btnCloseModalHistory = document.getElementById('modal-btn-close-history');
    if (btnCloseModalHistory) {
      btnCloseModalHistory.addEventListener('click', () => {
        this.ui.closeHistoryModal();
      });
    }

    // סגירת חלונות צפייה בלחיצה על הרקע (לא בהזנת סבב, כדי לא לאבד נתונים)
    ['modal-history', 'modal-pause-game', 'modal-stats', 'modal-profile'].forEach(id => {
      const modal = document.getElementById(id);
      if (modal) {
        modal.addEventListener('click', (e) => {
          if (e.target === modal) modal.classList.remove('open');
        });
      }
    });

    this.bindCloudEvents();

    // סטטיסטיקה
    const btnStats = document.getElementById('btn-open-stats');
    if (btnStats) {
      btnStats.addEventListener('click', () => {
        this.ui.openStatsModal(GameStorage.getArchivedGames());
      });
    }

    // 8. ביטול סבב (Undo)
    const btnUndoRound = document.getElementById('btn-undo-round');
    if (btnUndoRound) {
      btnUndoRound.addEventListener('click', async () => {
        if (!this.game) return;
        const confirmed = await this.ui.confirmDialog({
          title: 'ביטול סבב אחרון',
          message: 'האם לבטל את תוצאות הסבב האחרון ולהחזיר את לוח הניקוד לקדמותו?',
          icon: '↩️',
          confirmText: 'כן, בטל סבב',
          cancelText: 'השאר כך',
          isDanger: false,
        });

        if (confirmed) {
          const round = this.game.history[this.game.history.length - 1];
          const success = this.game.undoLastRound();
          if (success) {
            this.revertRoundStats(round);
            GameStorage.saveActiveGame(this.game.toJSON());
            this.ui.renderActiveGame(this.game);
            this.ui.showToast('הסבב האחרון בוטל בהצלחה', '↩️');
          }
        }
      });
    }

    // 9. כפתור עצירת משחק (Pause)
    const btnPauseGame = document.getElementById('btn-pause-game');
    if (btnPauseGame) {
      btnPauseGame.addEventListener('click', () => {
        if (!this.game) return;
        this.ui.openPauseModal(this.game, {
          onResume: () => {
            this.ui.showToast('ממשיכים במשחק', '▶️');
          },
          onPauseAndExit: () => {
            this.pauseAndExitToMenu();
          },
          onFinishEarly: () => {
            this.finishGameEarly();
          },
          onAbort: () => {
            this.abortGame();
          }
        });
      });
    }

    // 10. כפתור משחק חדש בראש הדף
    const btnNewGameHeader = document.getElementById('btn-new-game-header');
    if (btnNewGameHeader) {
      btnNewGameHeader.addEventListener('click', () => {
        this.handleStartNewGamePrompt();
      });
    }

    // 11. העתקה / הדבקת נתונים (Backup / Restore)
    const btnOpenDataModal = document.getElementById('btn-open-data-modal');
    const modalData = document.getElementById('modal-data-sync');
    const btnCloseData = document.getElementById('modal-btn-close-data');
    const textareaExport = document.getElementById('textarea-export-json');
    const textareaImport = document.getElementById('textarea-import-json');
    const btnCopyExport = document.getElementById('btn-copy-export-json');
    const btnPasteImport = document.getElementById('btn-paste-from-clipboard');
    const btnApplyImport = document.getElementById('btn-apply-import-json');

    const chkExpPlayers = document.getElementById('chk-exp-players');
    const chkExpActive = document.getElementById('chk-exp-active');
    const chkExpHistory = document.getElementById('chk-exp-history');
    const chkExpOnlySelected = document.getElementById('chk-exp-only-selected');

    const updateExportJSON = () => {
      if (!textareaExport) return;
      textareaExport.value = GameStorage.exportSelectedData({
        includePlayers: chkExpPlayers ? chkExpPlayers.checked : true,
        includeActiveGame: chkExpActive ? chkExpActive.checked : true,
        includeHistory: chkExpHistory ? chkExpHistory.checked : true,
        onlySelectedPlayers: chkExpOnlySelected ? chkExpOnlySelected.checked : false,
        selectedPlayerIds: this.selectedPlayerIds,
      });
    };

    [chkExpPlayers, chkExpActive, chkExpHistory, chkExpOnlySelected].forEach(chk => {
      if (chk) chk.addEventListener('change', updateExportJSON);
    });

    if (btnOpenDataModal && modalData) {
      btnOpenDataModal.addEventListener('click', () => {
        updateExportJSON();
        if (textareaImport) {
          textareaImport.value = '';
        }
        modalData.classList.add('open');
      });
    }

    if (btnCloseData && modalData) {
      btnCloseData.addEventListener('click', () => {
        modalData.classList.remove('open');
      });
    }

    if (btnCopyExport && textareaExport) {
      btnCopyExport.addEventListener('click', async () => {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(textareaExport.value);
          } else {
            textareaExport.select();
            document.execCommand('copy');
          }
          this.ui.showToast('הנתונים שנבחרו הועתקו ללוח! 📋', '✅');
        } catch (e) {
          textareaExport.select();
          this.ui.showToast('סמן והעתק את הטקסט באופן ידני', 'ℹ️');
        }
      });
    }

    if (btnPasteImport && textareaImport) {
      btnPasteImport.addEventListener('click', async () => {
        try {
          if (navigator.clipboard && navigator.clipboard.readText) {
            const text = await navigator.clipboard.readText();
            if (text) {
              textareaImport.value = text;
              this.ui.showToast('הנתונים הודבקו מהלוח', '📋');
            }
          } else {
            this.ui.showToast('הדבק ישירות בתוך תיבת הטקסט', 'ℹ️');
          }
        } catch (e) {
          this.ui.showToast('לא ניתן לקרוא אוטומטית מהלוח, הדבק ידנית', 'ℹ️');
        }
      });
    }

    if (btnApplyImport && textareaImport) {
      btnApplyImport.addEventListener('click', async () => {
        const val = textareaImport.value.trim();
        if (!val) {
          this.ui.showToast('נא להדביק נתוני JSON תקפים תחילה', '⚠️');
          return;
        }

        const chkImpPlayers = document.getElementById('chk-imp-players');
        const chkImpActive = document.getElementById('chk-imp-active');
        const chkImpHistory = document.getElementById('chk-imp-history');

        const importPlayers = chkImpPlayers ? chkImpPlayers.checked : true;
        const importActive = chkImpActive ? chkImpActive.checked : true;
        const importHistory = chkImpHistory ? chkImpHistory.checked : true;

        if (!importPlayers && !importActive && !importHistory) {
          this.ui.showToast('נא לסמן לפחות קטגוריה אחת לייבוא', '⚠️');
          return;
        }

        const confirmed = await this.ui.confirmDialog({
          title: 'שחזור וטעינת נתונים',
          message: 'פעולה זו תעדכן את הנתונים שנבחרו באפליקציה. האם להמשיך?',
          icon: '📥',
          confirmText: 'כן, טען נתונים',
          cancelText: 'ביטול',
          isDanger: true,
        });

        if (!confirmed) return;

        const result = GameStorage.importSelectedData(val, {
          importPlayers,
          importActiveGame: importActive,
          importHistory,
        });

        if (!result.success) {
          this.ui.showToast(result.error || 'שגיאה בייבוא הנתונים', '❌');
          return;
        }

        // טעינה מחודשת של הנתונים והמשחק
        this.loadRoster();
        const activeGameData = GameStorage.loadActiveGame();
        if (activeGameData && activeGameData.players && activeGameData.players.length >= 2) {
          this.game = YanivGame.fromJSON(activeGameData);
        } else {
          this.game = null;
        }

        modalData.classList.remove('open');
        this.showSetupView();
        this.ui.showToast('הנתונים שנבחרו נטענו בהצלחה! 🚀', '🎉', 4000);
      });
    }
  }

  async startGame() {
    if (this.selectedPlayerIds.length < MIN_PLAYERS) {
      this.ui.showToast(`נא לבחור לפחות ${MIN_PLAYERS} שחקנים`, '⚠️');
      return;
    }
    if (this.selectedPlayerIds.length > MAX_PLAYERS) {
      this.ui.showToast(`ניתן לבחור עד ${MAX_PLAYERS} שחקנים בלבד`, '⚠️');
      return;
    }

    if (this.game && !this.game.isGameOver) {
      const confirmed = await this.ui.confirmDialog({
        title: 'יש משחק מושהה',
        message: 'התחלת משחק חדש תמחק את המשחק המושהה. להמשיך?',
        icon: '⚠️',
        confirmText: 'התחל משחק חדש',
        cancelText: 'ביטול',
        isDanger: true,
      });
      if (!confirmed) return;
      this.discardGameStats();
    }

    const playersToPlay = this.savedPlayers.filter(p => this.selectedPlayerIds.includes(p.id));

    this.game = new YanivGame(playersToPlay, this.setupSettings);
    GameStorage.saveActiveGame(this.game.toJSON());

    this.ui.switchView('view-active-game');
    this.ui.renderActiveGame(this.game);
    this.ui.showToast(`המשחק התחיל! ${playersToPlay.length} שחקנים`, '🚀');
  }

  resumeActiveGame() {
    if (!this.game) return;
    this.game.isPaused = false;
    GameStorage.saveActiveGame(this.game.toJSON());
    this.ui.switchView('view-active-game');
    this.ui.renderActiveGame(this.game);
    this.ui.showToast('חזרת למשחק הפעיל!', '▶️');
  }

  pauseAndExitToMenu() {
    if (!this.game) return;
    this.game.isPaused = true;
    GameStorage.saveActiveGame(this.game.toJSON());
    this.showSetupView();
    this.ui.showToast('המשחק הושהה ונשמר! ניתן להמשיך בכל עת', '💾');
  }

  finishGameEarly() {
    if (!this.game) return;
    const achievementsBefore = this.getUnlockedAchievements();
    const winner = this.game.finishEarly();
    this.handleGameFinished();
    this.announceAchievements(achievementsBefore);
    this.ui.showToast(`המשחק הסתיים מוקדם! ${winner.name} מנצח!`, '🏁');
  }

  async abortGame() {
    const confirmed = await this.ui.confirmDialog({
      title: 'ביטול משחק',
      message: 'האם לבטל ולמחוק את המשחק הנוכחי? נתוני הסבבים ששוחקו במשחק זה לא יישמרו.',
      icon: '🗑️',
      confirmText: 'כן, בטל משחק',
      cancelText: 'המשך לשחק',
      isDanger: true,
    });

    if (confirmed) {
      this.discardGameStats();
      GameStorage.clearActiveGame();
      this.game = null;
      this.showSetupView();
      this.ui.showToast('המשחק בוטל', '🗑️');
    }
  }

  // החזרת סטטיסטיקות הקריירה לאחר ביטול סבב
  revertRoundStats(round) {
    if (round.isAsaf) {
      GameStorage.recordPlayerDeltas(round.callerId, { asafReceived: -1 });
      GameStorage.recordPlayerDeltas(round.asafPlayerId, { asafMade: -1 });
    } else {
      GameStorage.recordPlayerDeltas(round.callerId, { roundsWon: -1 });
    }
    round.halvingEvents.forEach(h => {
      GameStorage.recordPlayerDeltas(h.playerId, { resetsCount: -1 });
    });
    this.savedPlayers = GameStorage.getSavedPlayers();
  }

  // משחק שבוטל לא נספר בסטטיסטיקות של השחקנים
  discardGameStats() {
    this.game.history.forEach(round => this.revertRoundStats(round));
  }

  bindCloudEvents() {
    const section = document.getElementById('cloud-section');
    if (!section || !Cloud.isConfigured()) return;
    section.hidden = false;
    this.updateCloudView();
    Cloud.onStatus = (status) => this.showSyncStatus(status);

    const input = document.getElementById('input-cloud-code');
    const onClick = (id, action) => {
      const button = document.getElementById(id);
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          await action();
        } catch (e) {
          console.error('Cloud sync failed:', e);
          this.ui.showToast('הסנכרון נכשל. בדקו את החיבור לאינטרנט.', '⚠️');
        }
        this.updateCloudView();
        button.disabled = false;
      });
    };

    onClick('btn-cloud-create', async () => {
      const code = await Cloud.create();
      this.refreshAfterSync();
      this.ui.showToast(`נוצר קוד: ${code}`, '☁️', 5000);
    });

    onClick('btn-cloud-join', async () => {
      const code = input.value.trim();
      if (!isValidCode(code)) {
        this.ui.showToast('הקוד חייב להכיל 9 ספרות', '⚠️');
      } else if (await Cloud.join(code)) {
        input.value = '';
        this.refreshAfterSync();
        this.ui.showToast('המכשיר מחובר והנתונים מוזגו', '✅');
      } else {
        this.ui.showToast('לא נמצאו נתונים עבור הקוד הזה', '⚠️');
      }
    });

    onClick('btn-cloud-sync', async () => {
      await Cloud.sync();
      this.refreshAfterSync();
    });

    onClick('btn-cloud-disconnect', async () => {
      const confirmed = await this.ui.confirmDialog({
        title: 'התנתקות מהקוד',
        message: `להתנתק מקוד ${Cloud.getMyCode()}? הוא יישמר ברשימת הקודים הקודמים.`,
        icon: '☁️',
        confirmText: 'התנתק',
        cancelText: 'ביטול',
        isDanger: true,
      });
      if (confirmed) Cloud.disconnect();
    });

    // חיבור חוזר לקוד מההיסטוריה
    document.getElementById('cloud-history').addEventListener('click', (e) => {
      const button = e.target.closest('[data-code]');
      if (!button) return;
      input.value = button.getAttribute('data-code');
      document.getElementById('btn-cloud-join').click();
    });

    // סנכרון אוטומטי בפתיחת האפליקציה ובחזרה לאינטרנט
    this.autoSync();
    window.addEventListener('online', () => this.autoSync());
    // בטלפון, פתיחה מחדש היא לרוב חזרה מהרקע בלי טעינה מחדש
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.autoSync();
    });
  }

  showSyncStatus(status) {
    const indicator = document.getElementById('sync-indicator');
    if (!indicator) return;
    const texts = { syncing: 'מסתנכרן עם הענן...', done: '✅ הנתונים מסונכרנים', error: '⚠️ הסנכרון נכשל' };

    clearTimeout(this.syncIndicatorTimer);
    indicator.className = `sync-indicator is-${status}`;
    indicator.querySelector('span').textContent = texts[status];
    indicator.hidden = false;

    if (status !== 'syncing') {
      this.syncIndicatorTimer = setTimeout(() => { indicator.hidden = true; }, status === 'error' ? 4000 : 2000);
    }
  }

  updateCloudView() {
    const code = Cloud.getMyCode();
    document.getElementById('cloud-connected').hidden = !code;
    document.getElementById('cloud-disconnected').hidden = Boolean(code);
    document.getElementById('cloud-my-code').textContent = code ? `הקוד שלכם: ${code}` : '';

    const history = Cloud.getHistory();
    document.getElementById('cloud-history').innerHTML = history.length === 0 ? '' : `
      <small>קודים שהתחברתם אליהם:</small>
      ${history.map(item => `
        <button type="button" class="btn-secondary cloud-history-item" data-code="${item.code}">
          <strong>${item.code}</strong>
          <span>${new Date(item.date).toLocaleDateString('he-IL')} · התחבר שוב</span>
        </button>
      `).join('')}
    `;
  }

  async autoSync() {
    if (!Cloud.isConfigured() || !Cloud.getMyCode()) return;
    try {
      await Cloud.sync();
      this.refreshAfterSync();
    } catch (e) {
      console.warn('Auto sync failed:', e);
    }
  }

  refreshAfterSync() {
    this.savedPlayers = GameStorage.getSavedPlayers();
    if (document.getElementById('view-setup')?.classList.contains('active')) {
      this.loadRoster();
    }
  }

  getUnlockedAchievements() {
    const unlocked = new Map();
    GameStorage.getSavedPlayers().forEach(p => {
      getAchievements(p.stats)
        .filter(a => a.unlocked)
        .forEach(a => unlocked.set(`${p.id}:${a.id}`, `${p.name}: ${a.icon} ${a.name}`));
    });
    return unlocked;
  }

  announceAchievements(before) {
    const fresh = [...this.getUnlockedAchievements()].filter(([key]) => !before.has(key));
    if (fresh.length === 0) return;
    const text = fresh.map(([, label]) => this.ui.escapeHtml(label)).join('<br>');
    setTimeout(() => this.ui.showToast(text, '🏅', 5000), 1800);
  }

  submitRound(callerId, cardValues) {
    try {
      const achievementsBefore = this.getUnlockedAchievements();
      const result = this.game.submitRound(callerId, cardValues);
      GameStorage.saveActiveGame(this.game.toJSON());

      // עדכון סטטיסטיקות שחקנים ב-localStorage
      if (result.isAsaf) {
        // המכריז קיבל אסף
        GameStorage.recordPlayerDeltas(result.callerId, { asafReceived: 1 });
        // התופס עשה אסף
        if (result.asafPlayerId) {
          GameStorage.recordPlayerDeltas(result.asafPlayerId, { asafMade: 1 });
        }
        this.ui.showToast(`🚨 אסף! ${result.asafPlayerName} תפס את ${result.callerName}!`, '💥', 4000);
      } else {
        // יניב מוצלח למכריז
        GameStorage.recordPlayerDeltas(result.callerId, { roundsWon: 1 });
        this.ui.showToast(`📣 יניב מוצלח ל-${result.callerName}! (0 נק')`, '🎉', 3000);
      }

      // חגיגת חצאים ועדכון מדד איפוסים לשחקן
      if (result.halvingEvents.length > 0) {
        result.halvingEvents.forEach(h => {
          GameStorage.recordPlayerDeltas(h.playerId, { resetsCount: 1 });
          setTimeout(() => {
            this.ui.showToast(`✂️ חצי! הניקוד של ${h.playerName} נחתך מ-${h.from} ל-${h.to}!`, '✨', 4000);
            fireConfetti(1500);
          }, 600);
        });
      }

      // שחקנים שנפסלו
      if (result.newlyEliminated.length > 0) {
        result.newlyEliminated.forEach(el => {
          setTimeout(() => {
            this.ui.showToast(`⛔ ${el.name} נפסל (${el.score} נקודות)!`, '💀', 4000);
          }, 1000);
        });
      }

      // בדיקת סיום משחק
      if (this.game.isGameOver) {
        this.handleGameFinished();
      } else {
        this.ui.renderActiveGame(this.game);
      }
      this.announceAchievements(achievementsBefore);
    } catch (err) {
      console.error(err);
      this.ui.showToast(err.message || 'שגיאה בעיבוד הסבב', '❌');
    }
  }

  handleGameFinished() {
    // אחרי שהנתונים של המשחק נרשמים
    setTimeout(() => this.autoSync(), 0);

    const winner = this.game.winner;

    // עדכון ניצחון ומשחקים ששוחקו לכל המשתתפים
    if (winner) {
      GameStorage.recordPlayerDeltas(winner.id, { gamesWon: 1 });
    }
    this.game.players.forEach(p => {
      GameStorage.recordPlayerDeltas(p.id, { gamesPlayed: 1 });
    });

    // רענון נתוני השחקנים השמורים
    this.loadRoster();

    // ארכיון
    const gameStats = this.game.getStats();
    GameStorage.archiveCompletedGame({
      winner: winner?.name,
      rounds: this.game.history.length,
      targetScore: this.game.settings.targetScore,
      players: this.game.players.map(p => ({ name: p.name, score: p.totalScore, stats: gameStats.playerStats[p.id] })),
      asafs: this.game.history
        .filter(r => r.isAsaf)
        .map(r => ({ by: r.asafPlayerName, on: r.callerName })),
    });
    GameStorage.clearActiveGame();

    setTimeout(() => {
      this.ui.renderGameOver(
        this.game,
        () => this.handleRematch(),
        () => this.handleStartNewGamePrompt()
      );
    }, 1000);
  }

  handleRematch() {
    if (!this.game) return;
    const currentPlayers = this.game.players.map(p => {
      const saved = this.savedPlayers.find(sp => sp.id === p.id);
      return saved || { name: p.name, avatar: p.avatar, color: p.color, id: p.id };
    });

    this.game = new YanivGame(currentPlayers, this.game.settings);
    GameStorage.saveActiveGame(this.game.toJSON());

    this.ui.switchView('view-active-game');
    this.ui.renderActiveGame(this.game);
    this.ui.showToast('משחק חוזר החל! בהצלחה!', '🔁');
  }

  handleStartNewGamePrompt() {
    if (this.game && !this.game.isGameOver) {
      this.pauseAndExitToMenu();
      return;
    }

    GameStorage.clearActiveGame();
    this.game = null;
    this.loadRoster();
    this.showSetupView();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.yanivApp = new App();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(err => console.warn('Service worker failed:', err));
  }

  // הפעלת טסטים בדפדפן אך ורק כאשר האפליקציה רצה בסביבת localhost
  const isLocalhost = window.location.hostname === 'localhost' ||
                      window.location.hostname === '127.0.0.1' ||
                      window.location.hostname === '[::1]';

  if (isLocalhost) {
    import('../tests/browser-runner.js')
      .then(module => {
        module.runBrowserTests();
      })
      .catch(err => {
        console.warn('Browser test runner could not be loaded:', err);
      });
  }
});

