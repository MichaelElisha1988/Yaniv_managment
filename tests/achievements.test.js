import { getLevel, getAchievements, getNickname } from '../js/achievements.js';

function assert(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`✓ PASS: ${message}`);
}

assert(getLevel({}).level === 1 && getLevel(undefined).xp === 0, 'New player is level 1');
assert(getLevel({ gamesPlayed: 5 }).level === 2, '50 XP reaches level 2');
assert(getLevel({ gamesWon: 100 }).next === null, 'Top level has no next');
assert(getAchievements({ roundsWon: 1 }).filter(a => a.unlocked).map(a => a.id).join() === 'first_yaniv', 'First Yaniv unlocks');
assert(getNickname({}).includes('טרי'), 'Newcomer nickname');
assert(getNickname({ roundsWon: 1, asafReceived: 4 }).includes('מגנט'), 'Asaf magnet nickname');
assert(getNickname({ asafReceived: 1 }).includes('מוקדם'), 'Early caller nickname');
assert(getNickname({ gamesPlayed: 1, gamesWon: 1, roundsWon: 1 }).includes('מזל'), 'Beginner luck nickname');
assert(getNickname({ gamesPlayed: 12, gamesWon: 10, roundsWon: 30, asafReceived: 2 }).includes('העז'), 'Legend comes before boss');
