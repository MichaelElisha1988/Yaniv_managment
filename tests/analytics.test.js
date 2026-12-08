import { computeAnalytics } from '../js/analytics.js';

function assert(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`✓ PASS: ${message}`);
}

const empty = computeAnalytics([]);
assert(empty.totalGames === 0 && empty.players.length === 0, 'Empty history');

// newest first, like the stored archive; the oldest game has no detailed stats
const data = computeAnalytics([
  { winner: 'A', rounds: 8, players: [{ name: 'A', score: 20, stats: { yanivCalls: 3, asafVictim: 1 } }, { name: 'B', score: 110 }], asafs: [{ by: 'B', on: 'A' }] },
  { winner: 'A', rounds: 4, players: [{ name: 'A', score: 40 }, { name: 'B', score: 120 }] },
  { winner: 'B', rounds: 6, players: [{ name: 'A', score: 105 }, { name: 'B', score: 30 }] },
]);
const a = data.players[0];
assert(a.name === 'A' && a.wins === 2 && a.winRate === 67, 'Wins and win rate');
assert(a.streak === 2 && a.bestStreak === 2, 'Winning streak');
assert(a.avgScore === 55 && a.yanivRate === 75, 'Average score and Yaniv success');
assert(data.avgRounds === 6 && data.longest.rounds === 8 && data.shortest.rounds === 4, 'Game length records');
assert(data.rivalries[0].by === 'B' && data.rivalries[0].count === 1, 'Asaf rivalries');

const pace = computeAnalytics([
  { winner: 'A', rounds: 7, players: [{ name: 'A', score: 10, stats: { roundsPlayed: 7, yanivCalls: 2, asafVictim: 1 } }, { name: 'B', score: 110, stats: { roundsPlayed: 7 } }] },
  { winner: 'A', rounds: 5, players: [{ name: 'A', score: 10, stats: { yanivCalls: 5 } }] },
]);
assert(pace.players[0].roundsPerCall === 2.3, 'Declares once every 2.3 rounds, ignoring games without round counts');
assert(pace.players[1].roundsPerCall === null, 'No declarations');
