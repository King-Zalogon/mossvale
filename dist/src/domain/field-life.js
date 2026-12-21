import {seededRng} from './rng.js';
import {rollWild} from './battle.js';
import {zoneAt, isWalkable} from './world.js';
import {movementFacing, FACING} from './exploration.js';

export const climates = ['rain', 'snow', 'mist', 'wind'];
export function weatherAt(climate, seconds) {
  const phase = seconds / 90;
  const strength = (1 - Math.cos(phase * 2 * Math.PI)) / 2;
  const dusk = (1 - Math.cos((phase * Math.PI) / 2)) / 2;
  return {climate, strength, dusk, period: dusk > 0.65 ? 'dusk' : 'day', active: strength > 0.5};
}

export function restoreNotes(raw, species, visited) {
  const notes = [];
  if (!Array.isArray(raw)) return notes;
  const known = new Set(species.map(s => s.id));
  const valid = new Set(visited);
  for (const item of raw.slice(0, species.length)) {
    if (!known.delete(item?.id)) continue;
    const stamps = Array.isArray(item.stamps)
      ? item.stamps.filter(v => typeof v === 'string' && ['trail', 'win', 'care'].some(k => v.startsWith(k + '/') && valid.has(v.slice(k.length + 1))))
      : [];
    notes.push({
      id: item.id,
      stamps: [...new Set(stamps)].slice(0, 6),
      last: valid.has(item.last) ? item.last : null,
      periods: ['day', 'dusk'].filter(k => Array.isArray(item.periods) && item.periods.includes(k)),
      count: Number.isInteger(item.count) ? Math.min(999, Math.max(0, item.count)) : 0,
    });
  }
  return notes;
}
function note(save, id) {
  const notes = (save.fieldNotes ??= []);
  let entry = notes.find(n => n.id === id);
  if (!entry) {
    entry = {id, stamps: [], last: null, periods: [], count: 0};
    notes.push(entry);
  }
  return entry;
}
export function observe(save, id, period) {
  const n = note(save, id);
  n.last = save.mapId;
  n.count = Math.min(999, n.count + 1);
  if (!n.periods.includes(period)) n.periods.push(period);
}
export function bond(save, id, kind) {
  const n = note(save, id);
  const key = kind + '/' + save.mapId;
  if (n.stamps.length >= 6 || n.stamps.includes(key)) return false;
  n.stamps.push(key);
  return true;
}
export function bondLevel(save, id) {
  return save.fieldNotes?.find(n => n.id === id)?.stamps.length ?? 0;
}

// Index valid habitat cells once per map. One resident per spaced patch.
export function createField(world, climate, save, species) {
  const actors = [];
  const weather = weatherAt(climate, save.playTime);
  const seed = Array.from(world.map.id).reduce((a, c) => Math.imul(a, 31) + c.charCodeAt(0), Math.floor(save.playTime / 45));
  const rng = seededRng(seed);
  const cells = new Map();
  for (const {x, y} of world.tiles) {
    const zone = zoneAt(world, x, y);
    if (!zone || !isWalkable(world, x, y)) continue;
    if (!cells.has(zone)) cells.set(zone, []);
    cells.get(zone).push({x, y});
  }
  for (const [zone, points] of cells) {
    const offset = Math.floor(rng() * points.length);
    for (let i = 0; i < points.length && actors.length < 32; i++) {
      const home = points[(i + offset) % points.length];
      if (actors.some(a => Math.hypot(a.x - home.x, a.y - home.y) < 5)) continue;
      actors.push({
        ...home,
        home,
        zone,
        dir: FACING.south,
        distance: 0,
        moving: false,
        spec: resident(zone),
        hiddenUntil: 0,
        observed: '',
        epoch: Math.floor(save.playTime / 45),
      });
    }
  }
  function resident(zone) {
    const favored = {rain: 'Water', snow: 'Ice', wind: 'Air', mist: 'Mire'}[climate];
    const weights = zone.pool.map(
      (id, i) =>
        (zone.weights?.[i] ?? 1) *
        (weather.active && species[id].type === favored ? 2 : 1) *
        (weather.period === 'dusk' && zone.behaviors?.[i] === 'wary' ? 1.5 : 1),
    );
    return rollWild(save, rng, {...zone, weights});
  }
  function step(player, dt, canContact) {
    const time = save.playTime;
    Object.assign(weather, weatherAt(climate, time));
    const here = zoneAt(world, Math.round(player.x), Math.round(player.y));
    for (const a of actors) {
      if (a.hiddenUntil > time) continue;
      if (!a.hiddenUntil && a.epoch !== Math.floor(time / 45) && Math.hypot(player.x - a.x, player.y - a.y) > 16) a.hiddenUntil = time;
      if (a.hiddenUntil) {
        a.epoch = Math.floor(time / 45);
        a.spec = resident(a.zone);
        a.hiddenUntil = 0;
        a.observed = '';
        Object.assign(a, a.home);
      }
      const dx = player.x - a.x,
        dy = player.y - a.y,
        d = Math.hypot(dx, dy);
      if (d > 10) continue;
      if (d < 2 && a.observed !== weather.period) {
        a.observed = weather.period;
        observe(save, species[a.spec.id].id, weather.period);
        if (!save.seen.includes(a.spec.id)) save.seen.push(a.spec.id);
      }
      if (canContact && here === a.zone && d < 0.78) {
        a.hiddenUntil = time + 9;
        return a.spec;
      }
      const angle = time * 0.85 + a.home.x;
      const react = d < a.spec.field.radius;
      const sign = a.spec.behavior === 'wary' ? -1 : a.spec.behavior === 'curious' ? 1 : 0;
      const tx = react ? sign * dx : Math.cos(angle),
        ty = react ? sign * dy : Math.sin(angle);
      const scale = Math.min(1, 2 / Math.max(0.01, Math.hypot(tx, ty)));
      const vx = a.home.x + tx * scale - a.x,
        vy = a.home.y + ty * scale - a.y;
      const k = Math.min(1, (dt * (react ? 1.3 : 0.7)) / Math.max(0.01, Math.hypot(vx, vy)));
      const x = a.x + vx * k,
        y = a.y + vy * k;
      a.moving = false;
      if (zoneAt(world, Math.round(x), Math.round(y)) !== a.zone || !isWalkable(world, x, y)) continue;
      const travel = Math.hypot(x - a.x, y - a.y);
      a.moving = travel > 0.001;
      if (a.moving) a.dir = movementFacing(vx, vy) ?? a.dir;
      a.distance += travel;
      a.x = x;
      a.y = y;
    }
    return null;
  }
  return {weather, actors, step};
}
