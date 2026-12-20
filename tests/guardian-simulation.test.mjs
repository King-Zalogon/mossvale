import test from 'node:test';
import assert from 'node:assert/strict';
import {compare, simulate} from '../scripts/guardian-simulation.mjs';
import {species} from '../dist/src/data/species.js';
import {regions} from '../dist/src/data/regions.js';

test('guardian series replays seeds and counts only the first stop on each route', () => {
  const report = simulate({first: 42, seeds: 1});
  assert.deepEqual(report, simulate({first: 42, seeds: 1}));
  assert.equal(report.rows.length, species.length * 3);
  for (const row of report.rows) {
    assert.equal(row.fights.length, regions.length);
    let reached = true;
    let turns = 0;
    for (const fight of row.fights) {
      assert.equal(fight.wins + fight.losses + fight.stalls, 1);
      if (reached) turns += fight.turns;
      assert.equal(fight.firstStops, Number(reached && !fight.wins));
      if (!fight.wins) {
        assert.equal(fight.exampleFailure, 42);
        reached = false;
      }
    }
    assert.equal(row.meanRouteTurns, turns);
    assert.equal(row.clears, Number(reached));
  }
  const baseline = structuredClone(report);
  baseline.rows[0].clears = 1 - report.rows[0].clears;
  assert.equal(compare(report, baseline)[0].clears, report.rows[0].clears - baseline.rows[0].clears);
  assert.throws(() => compare(report, {...baseline, first: 1}), /Incompatible/);
  assert.throws(() => simulate({first: 4294967295, seeds: 2}), RangeError);
});
