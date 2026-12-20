import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {resolve} from 'node:path';
import {regions} from '../dist/src/data/regions.js';
import {species} from '../dist/src/data/species.js';
import {BASE_LEVEL} from '../dist/src/config.js';
import {assessAdventure} from './lib/adventure-readiness.mjs';
import {runCombatTrial} from './lib/combat-analysis.mjs';

const maps = new URL('../dist/maps/', import.meta.url);
const policies = ['attack-only', 'strongest-legal-move', 'intent-responsive'];

function stages() {
  return regions.map(({id}, region) => {
    const map = JSON.parse(readFileSync(new URL(id + '.json', maps), 'utf8'));
    const guardian = map.landmarks.find(l => l.kind === 'shrine').guardian;
    const enemy = species.findIndex(s => s.id === guardian.species);
    if (enemy < 0) throw new Error('Unknown guardian in ' + id);
    return {id, level: Math.max(BASE_LEVEL, guardian.level - 1), scenario: {boss: true, region, guardian, enemy}};
  });
}

export function simulate({seeds = 10, first = 1} = {}) {
  if (!Number.isInteger(seeds) || seeds < 1 || seeds > 1000 || !Number.isInteger(first) || first < 1 || first + seeds - 1 > 0xffffffff)
    throw new RangeError('Use 1..1000 seeds within the positive uint32 range');
  const {pack, status, checks, errors, warnings} = assessAdventure(fileURLToPath(maps));
  const report = {schema: 'guardian-series-v1', pack, readiness: {status, checks, errors, warnings}, first, seeds, rows: []};
  if (status === 'blocked') return report;
  const route = stages();
  report.route = route.map(({id, level, scenario}) => ({id, level, enemy: scenario.guardian.species}));
  for (const [active, actor] of species.entries())
    for (const policy of policies) {
      const fights = route.map(({id}) => ({id, wins: 0, losses: 0, stalls: 0, firstStops: 0, turns: 0}));
      let clears = 0,
        routeTurns = 0;
      for (let seed = first; seed < first + seeds; seed++) {
        let progressing = true;
        for (const [index, {level, scenario}] of route.entries()) {
          const profile = {active, party: [active], levels: {[active]: level}};
          const trial = runCombatTrial({profile, scenario, seed, policy});
          const fight = fights[index];
          fight.turns += trial.turns;
          if (progressing) routeTurns += trial.turns;
          if (trial.result === 'win') fight.wins++;
          else {
            if (trial.result === 'stalled') fight.stalls++;
            else fight.losses++;
            fight.exampleFailure ??= seed;
            if (progressing) fight.firstStops++;
            progressing = false;
          }
        }
        if (progressing) clears++;
      }
      report.rows.push({species: actor.id, policy, clears, meanRouteTurns: routeTurns / seeds, fights});
    }
  report.extremes = policies.map(policy => {
    const group = report.rows.filter(row => row.policy === policy);
    const scores = group.map(row => row.fights.reduce((n, f) => n + f.wins, 0));
    const rank = value => ({wins: value, species: group.filter((_, i) => scores[i] === value).map(row => row.species)});
    return {policy, lowest: rank(Math.min(...scores)), highest: rank(Math.max(...scores))};
  });
  return report;
}

export function compare(current, baseline) {
  const signature = r => [r.schema, r.pack.id, r.first, r.seeds, r.route, r.rows.map(row => [row.species, row.policy, row.fights.map(f => f.id)])];
  if (!current.rows.length || JSON.stringify(signature(current)) !== JSON.stringify(signature(baseline)))
    throw new Error('Incompatible baseline. Match pack, route, roster, policies and seeds.');
  return current.rows.map((row, i) => {
    const old = baseline.rows[i];
    const delta = (a, b) => {
      if (!Number.isFinite(b)) throw new Error('Invalid baseline value');
      return a - b;
    };
    return {
      species: row.species,
      policy: row.policy,
      clears: delta(row.clears, old.clears),
      meanRouteTurns: delta(row.meanRouteTurns, old.meanRouteTurns),
      fights: row.fights.map((f, j) => ({id: f.id, wins: delta(f.wins, old.fights[j].wins), stalls: delta(f.stalls, old.fights[j].stalls)})),
    };
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const {values} = parseArgs({options: {seeds: {type: 'string', default: '10'}, first: {type: 'string', default: '1'}, baseline: {type: 'string'}}});
  const report = simulate({seeds: Number(values.seeds), first: Number(values.first)});
  if (report.readiness.status === 'blocked') process.exitCode = 1;
  else if (values.baseline) report.delta = compare(report, JSON.parse(readFileSync(values.baseline, 'utf8')));
  console.log(JSON.stringify(report, null, 2));
}
