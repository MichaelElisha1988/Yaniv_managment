/**
 * ניתוח היסטוריית משחקים (Analytics)
 * משחקים ישנים נשמרו בלי פירוט אספים, ולכן הנתונים האלה נספרים רק כשהם קיימים.
 */

export function computeAnalytics(games = []) {
  const players = new Map();
  const rivalries = new Map();
  let totalRounds = 0;
  let longest = null;
  let shortest = null;

  const getPlayer = (name) => {
    if (!players.has(name)) {
      players.set(name, {
        name, games: 0, wins: 0, totalScore: 0, streak: 0, bestStreak: 0,
        detailedGames: 0, yanivWins: 0, asafMade: 0, asafReceived: 0, resets: 0, worstRound: 0, paceRounds: 0, paceCalls: 0,
      });
    }
    return players.get(name);
  };

  // ההיסטוריה שמורה מהחדש לישן, ולרצף ניצחונות עוברים מהישן לחדש
  [...games].reverse().forEach(game => {
    const rounds = Number(game.rounds) || 0;
    totalRounds += rounds;
    if (rounds > 0) {
      if (!longest || rounds > longest.rounds) longest = { rounds, date: game.date };
      if (!shortest || rounds < shortest.rounds) shortest = { rounds, date: game.date };
    }

    (game.players || []).forEach(p => {
      const s = getPlayer(p.name);
      s.games++;
      s.totalScore += Number(p.score) || 0;

      if (p.name === game.winner) {
        s.wins++;
        s.streak++;
        s.bestStreak = Math.max(s.bestStreak, s.streak);
      } else {
        s.streak = 0;
      }

      if (p.stats) {
        s.detailedGames++;
        s.yanivWins += p.stats.yanivCalls || 0;
        s.asafMade += p.stats.asafSuccess || 0;
        s.asafReceived += p.stats.asafVictim || 0;
        s.resets += p.stats.halvesCount || 0;
        s.worstRound = Math.max(s.worstRound, p.stats.highestRoundScore || 0);

        // קצב הכרזה: נספרות כל ההכרזות, גם כאלה שנגמרו באסף
        if (p.stats.roundsPlayed) {
          s.paceRounds += p.stats.roundsPlayed;
          s.paceCalls += (p.stats.yanivCalls || 0) + (p.stats.asafVictim || 0);
        }
      }
    });

    (game.asafs || []).forEach(({ by, on }) => {
      const key = JSON.stringify([by, on]);
      rivalries.set(key, (rivalries.get(key) || 0) + 1);
    });
  });

  const list = [...players.values()].map(s => {
    const calls = s.yanivWins + s.asafReceived;
    return {
      ...s,
      winRate: Math.round((s.wins / s.games) * 100),
      avgScore: Math.round(s.totalScore / s.games),
      roundsPerCall: s.paceCalls > 0 ? Math.round((s.paceRounds / s.paceCalls) * 10) / 10 : null,
      yanivRate: calls > 0 ? Math.round((s.yanivWins / calls) * 100) : null,
    };
  }).sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || a.avgScore - b.avgScore);

  return {
    totalGames: games.length,
    avgRounds: games.length ? Math.round(totalRounds / games.length) : 0,
    totalRounds,
    longest,
    shortest,
    players: list,
    rivalries: [...rivalries.entries()]
      .map(([key, count]) => { const [by, on] = JSON.parse(key); return { by, on, count }; })
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
  };
}
