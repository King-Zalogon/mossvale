import test from 'node:test';
import assert from 'node:assert/strict';
import {create} from '../dist/src/save.js';
import {regions} from '../dist/src/data/regions.js';
import {species} from '../dist/src/data/species.js';
import {climates, bond, bondLevel, observe, weatherAt, restoreNotes} from '../dist/src/domain/field-life.js';
import {paintWeather} from '../dist/src/render/weather.js';
import {validatePackMetadata} from '../dist/src/domain/pack.js';

test('optional field notes survive serialization without farming or unknown locations', () => {
  const codec = create({species, regions, size: 128});
  const save = codec.fresh(),
    id = species[0].id;
  for (const kind of ['trail', 'win', 'care']) {
    assert.ok(bond(save, id, kind));
    assert.equal(bond(save, id, kind), false);
  }
  observe(save, id, 'day');
  observe(save, id, 'dusk');
  const raw = JSON.parse(codec.serialize(save));
  const copy = codec.normalize(raw, false);
  assert.deepEqual(copy.fieldNotes, save.fieldNotes);
  assert.equal(bondLevel(copy, id), 3);
  assert.equal(bond(copy, id, 'win'), false);
  delete raw.fieldNotes;
  assert.deepEqual(codec.normalize(raw, false).fieldNotes, []);
  assert.deepEqual(restoreNotes([null, {id: 'bad'}], species, []), []);
  assert.equal(restoreNotes(save.fieldNotes, species, [])[0].last, null);
  for (const map of regions) {
    save.mapId = map.id;
    bond(save, id, 'trail');
    bond(save, id, 'care');
  }
  assert.equal(bondLevel(save, id), 6);
});
test('weather is bounded, deterministic and motion aware', () => {
  assert.ok(validatePackMetadata({fieldLife: {meadow: 'invalid'}}).some(e => e.includes('fieldLife')));
  for (const climate of climates) {
    const w = weatherAt(climate, 135);
    assert.equal(w.active, true);
    assert.equal(w.period, 'dusk');
    assert.equal(weatherAt(climate, 0).strength, 0);
    let draws = 0;
    const ctx = {
      canvas: {width: 800, height: 600},
      save() {},
      restore() {},
      fillRect() {
        draws++;
      },
      beginPath() {},
      ellipse() {},
      fill() {
        draws++;
      },
    };
    paintWeather(ctx, w, 135, true);
    assert.equal(draws, 2);
    draws = 0;
    paintWeather(ctx, w, 135, false);
    assert.ok(draws > 2 && draws <= 130);
  }
});
