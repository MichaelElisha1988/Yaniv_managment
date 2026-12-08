import { mergePlayers, mergeGames } from '../js/sync.js';

function assert(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`✓ PASS: ${message}`);
}

const p = (id, name, gamesWon) => ({ id, name, stats: { gamesWon } });

assert(mergePlayers([p('r', 'דנה', 3)], [p('l', 'דנה', 2)])[0].stats.gamesWon === 3, 'First connection takes the higher count');
const both = mergePlayers([p('r', 'דנה', 5)], [p('l', 'דנה', 4)], [p('l', 'דנה', 3)])[0];
assert(both.stats.gamesWon === 6 && both.id === 'l', 'Adds wins from both phones and keeps the local id');
assert(mergePlayers([p('a', 'יוסי', 1)], [], [p('a', 'יוסי', 1)]).length === 0, 'Deleted player does not come back');
assert(mergePlayers([p('a', 'יוסי', 1)], [], [p('a', 'יוסי', 1)], { keepDeleted: true }).length === 1, 'Deleted player stays in the cloud');
const ids = mergePlayers([p('x', 'ב', 0)], [p('x', 'א', 0)]).map(x => x.id);
assert(new Set(ids).size === 2, 'Clashing ids are made unique');
assert(mergeGames([{ id: '1', date: '2026-01-01' }], [{ id: '1', date: '2026-01-01' }, { id: '2', date: '2026-02-01' }]).map(g => g.id).join() === '2,1', 'Games are merged without duplicates, newest first');
