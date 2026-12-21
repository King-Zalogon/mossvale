/* Modal menus: map, journal, party, ranger, shrine, help, result and save-recovery notices.
   Each menu reads state, renders HTML and wires buttons to controller `actions`. No game rules live here. */
import {nextHint, hintState} from '../domain/hints.js';
import {sceneHasRun} from '../domain/scenes.js';
import {species} from '../data/species.js';
import {biomes} from '../data/biomes.js';
import {moves} from '../data/moves.js';
import {bondLevel} from '../domain/field-life.js';
import {regions} from '../data/regions.js';
import {companion, level, maxHP, moveName, reserve, unlocked} from '../domain/rules.js';
import {PARTY_SIZE} from '../config.js';
import {drawCreature, drawCreatureAnimated, drawSprite} from '../render/sprites.js';
import {spriteId} from '../data/assets.js';
import {REST_FLOOR, SHOP} from '../data/economy.js';
import {canBuy} from '../domain/economy.js';
import {guardianLevel, POTION_HEAL} from '../domain/battle.js';
import {TACTICS} from '../data/tactics.js';
import {PORTAL_RETURN_URL} from '../build-config.js';
import {hasProgress, summarize} from '../services/profile.js';
import {ZOOM_MAX, ZOOM_MIN} from '../services/settings.js';
import {createAccountMenus} from './account.js';
import {createAreaMap} from './areamap.js';
import {createAtlas} from './atlas.js';
import {$, header, openModal, toast} from './dom.js';

const esc = text => String(text).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);

export function createMenus(app) {
  const {game, ui, actions} = app;
  const save = () => game.save;
  const open = (content, mode, label) => openModal(ui, content, mode, label);
  const accountMenus = createAccountMenus(app, open);
  const wireClose = () => {
    const c = $('#modal .close');
    if (c) c.onclick = actions.close;
  };
  const wireSelect = () => {
    for (const b of document.querySelectorAll('[data-select]')) b.onclick = () => actions.selectCompanion(+b.dataset.select);
  };

  const areaMap = createAreaMap(app);
  const atlas = createAtlas(app);
  app.areaMap = areaMap;

  /** The map screen: the islands (regions) or the explored part of the current area, with pan and zoom. */
  function worldMap(view = ui.mapView ?? 'islands') {
    if (game.battle) return;
    ui.mapView = view;
    const tabs = `<div class="tab-buttons" role="group" aria-label="Map view"><button id="map-islands" class="${view === 'islands' ? 'selected' : ''}" aria-pressed="${view === 'islands'}">Islands</button><button id="map-atlas" class="${view === 'atlas' ? 'selected' : ''}" aria-pressed="${view === 'atlas'}">Atlas</button><button id="map-area" class="${view === 'area' ? 'selected' : ''}" aria-pressed="${view === 'area'}">This area</button></div>`;
    if (view === 'area') {
      areaMap.reset();
      open(`${header('EXPLORED SO FAR', game.world.map.name)}${tabs}${areaMap.html()}`, 'map', 'Area map');
      wireClose();
      $('#map-islands').onclick = () => worldMap('islands');
      $('#map-atlas').onclick = () => worldMap('atlas');
      areaMap.mount();
      // openModal restores focus on the next frame; take it after that so the map's keys work at once
      requestAnimationFrame(() => requestAnimationFrame(() => $('#area-canvas')?.focus({preventScroll: true})));
      return;
    }
    if (view === 'atlas') {
      open(`${header('THE VERDANT ISLES', 'Route atlas')}${tabs}${atlas.html()}`, 'map', 'Route atlas');
      wireClose();
      $('#map-islands').onclick = () => worldMap('islands');
      $('#map-area').onclick = () => worldMap('area');
      atlas.mount();
      return;
    }
    const s = save();
    const sideMaps = Object.values(app.mapsById).filter(m => !app.maps.some(hub => hub.id === m.id));
    open(
      `${header('FOUR BIOMES. ONE ADVENTURE.', 'The Verdant Isles')}${tabs}<p>Follow the eastern trails, or travel directly to any unlocked region.</p><div class="map-cards">${regions
        .map(
          (r, i) =>
            `<div class="region-card ${s.region === i ? 'current' : ''} ${!unlocked(s, i) ? 'locked' : ''}"><div class="region-preview"><canvas id="region-art-${i}" width="110" height="110" role="img" aria-label="${esc(r.name)} preview"></canvas></div><h3>${esc(r.name)}</h3><p>${unlocked(s, i) ? esc(r.desc) : `Earn the ${esc(regions[i - 1].seal.toLowerCase())} to open this trail.`}</p><button data-travel="${i}" ${!unlocked(s, i) ? 'disabled' : ''}>${!unlocked(s, i) ? 'Trail locked' : s.region === i ? 'Return to this camp' : 'Travel to ' + esc(r.short)}</button></div>`,
        )
        .join('')}${sideMaps
        .map(m => {
          const ri = regions.findIndex(r => r.biome === m.biome);
          const accessible = ri >= 0 && unlocked(s, ri);
          return `<div class="region-card ${s.mapId === m.id ? 'current' : ''} ${accessible ? '' : 'locked'}" data-biome="${esc(m.biome)}"><div class="region-preview"><canvas id="map-art-${esc(m.id)}" width="110" height="110" role="img" aria-label="${esc(m.name)} preview"></canvas></div><h3>${esc(m.name)}</h3><p>A trail in ${esc(regions[ri]?.name ?? m.biome)}.</p><button data-map-travel="${esc(m.id)}" ${accessible ? '' : 'disabled'}>${accessible ? 'Travel to ' + esc(m.name) : 'Trail locked'}</button></div>`;
        })
        .join(
          '',
        )}</div><div class="map-progress">${s.badges.length ? s.badges.map(i => '✦ ' + regions[i].seal).join(' &nbsp; · &nbsp; ') : 'Your first seal awaits at the meadow shrine. Befriend a wild creature, then visit the blue crystal north of camp.'}</div><div class="map-legend"><span><i class="legend-dot"></i> Camp / trail</span><span><i class="legend-dot blue"></i> Shrine</span><span><i class="legend-dot gold"></i> Treasure</span><span style="color:#e59b85">● You</span></div>`,
      'map',
      'Island map',
    );
    regions.forEach((r, i) => drawSprite($(`#region-art-${i}`).getContext('2d'), r.preview, 55, 103, r.preview === spriteId('tree-oak') ? 80 : 88));
    sideMaps.forEach(m => {
      if (m.preview !== undefined) drawSprite($(`#map-art-${m.id}`).getContext('2d'), m.preview, 55, 103, 88);
    });
    for (const b of document.querySelectorAll('[data-travel]')) b.onclick = () => actions.travel(+b.dataset.travel);
    for (const b of document.querySelectorAll('[data-map-travel]')) b.onclick = () => actions.travel(b.dataset.mapTravel);
    wireClose();
    $('#map-area').onclick = () => worldMap('area');
    $('#map-atlas').onclick = () => worldMap('atlas');
  }

  /** Regions whose encounter zones can produce species `i`. */
  const habitats = i => app.maps.map((m, ri) => (m.zones.some(z => z.pool.includes(i)) ? ri : -1)).filter(ri => ri >= 0);
  /** A practical nudge for a creature you have not met: where to look, but only once you have been there. */
  const hint = i => {
    const homeRegion = regions.find(r => r.biome === species[i].biome);
    const homeIndex = regions.indexOf(homeRegion);
    if (homeRegion && save().visited.includes(homeIndex)) return species[i].encounterHint;
    const found = habitats(i).filter(ri => save().visited.includes(ri));
    return found.length
      ? 'Try the tall grass of ' + found.map(ri => regions[ri].short).join(' or ')
      : homeRegion
        ? `A field clue will appear as you explore.`
        : 'Explore to discover';
  };

  function research(s) {
    if (!app.fieldLife) return '';
    const progress = ids => ids.filter(i => s.caught.includes(i)).length + '/' + ids.length;
    const regional = Object.values(app.mapsById)
      .filter(m => s.visitedMaps.includes(m.id) && m.zones.length)
      .map(m => esc(m.name) + ' ' + progress([...new Set(m.zones.flatMap(z => z.pool))]));
    const types = [...new Set(s.seen.map(i => species[i].type))].map(
      type => esc(type) + ' ' + progress(species.flatMap((sp, i) => (sp.type === type ? [i] : []))),
    );
    const w = game.field?.weather;
    return (
      '<details class="field-summary"><summary>Research · ' +
      (w ? esc(w.period) + ' · ' + (w.active ? esc(w.climate) : 'clear') : 'Field notes') +
      '</summary><p>Befriended by habitat · ' +
      regional.join(' · ') +
      '</p><p>By element · ' +
      types.join(' · ') +
      '</p><p>Watch from two steps away. Walk closer to meet a wild creature. Look again at dusk.</p></details>'
    );
  }
  function fieldNotes(s, i) {
    const n = s.fieldNotes?.find(entry => entry.id === species[i].id);
    if (!n?.count) return '';
    const location = s.visitedMaps.includes(n.last) ? app.mapsById[n.last]?.name : null;
    return (
      '<small>Observations · ' +
      n.count +
      (location ? ' · Last near ' + esc(location) : '') +
      '</small><small>Study · ' +
      ['day', 'dusk'].map(k => (n.periods.includes(k) ? '✓ ' : '○ ') + k).join(' · ') +
      (n.periods.length === 2 ? ' · Complete' : '') +
      '</small>'
    );
  }
  function journal(filter = 'all') {
    if (game.battle) return;
    const s = save();
    const ids = species.map((_, i) => i).filter(i => filter === 'all' || s.caught.includes(i));
    const notes = Object.values(app.mapsById).flatMap(map =>
      (map.triggers ?? []).flatMap(t => (t.events ?? []).filter(e => e.note && sceneHasRun(s, map.id, e.id)).map(e => `<li>${esc(e.note)}</li>`)),
    );
    const context = {...app.objCtx, species};
    const lead = nextHint(game.world.map, s, context);
    const heard = Object.values(app.mapsById).flatMap(map =>
      (map.hints ?? []).flatMap(hint => {
        const state = hintState(hint, map.id, s, context);
        if (!state.heard) return [];
        return [
          `<li>${esc(hint.levels[Math.min(state.heard - 1, hint.levels.length - 1)])} <small>${state.resolved ? 'Resolved' : state.relevant && map.id === game.world.map.id ? 'Relevant here' : 'Heard earlier'}</small></li>`,
        ];
      }),
    );
    const help =
      lead || heard.length
        ? `<section aria-label="Optional investigation help"><h3>Asked-for leads</h3>${lead ? `<button id="ask-investigation-hint">${lead.repeat ? 'Repeat this lead' : 'Ask for a lead'}</button><p>${lead.repeat ? 'You have heard the clearest available lead for this step.' : 'Help is optional. Ask again for a clearer lead for this step.'}</p>` : ''}${heard.length ? `<ul>${heard.join('')}</ul>` : ''}</section>`
        : '';
    const discoveries = notes.length ? `<section aria-label="Investigation notes"><h3>Discoveries</h3><ul>${notes.join('')}</ul></section>` : '';
    open(
      `${header('FIELD NOTES FROM THE ISLES', 'Your field journal')}${discoveries}${help}${research(s)}<p>${s.caught.length} of ${species.length} species befriended · ${s.seen.length} discovered · ${species.length - s.seen.length} yet to discover</p><div class="tab-buttons"><button id="all-species" class="${filter === 'all' ? 'selected' : ''}">All species</button><button id="caught-species" class="${filter === 'caught' ? 'selected' : ''}">Befriended</button></div><div class="journal-grid">${ids
        .map(i => {
          const sp = species[i];
          const seen = s.seen.includes(i);
          const caught = s.caught.includes(i);
          const home = biomes.find(b => b.id === sp.biome)?.name ?? 'Unknown biome';
          const found = habitats(i)
            .filter(ri => s.visited.includes(ri))
            .map(ri => regions[ri].short)
            .join(' / ');
          return `<div class="species ${s.active === i ? 'active' : ''}">${seen ? `<canvas id="spec-${i}" width="110" height="110"></canvas>` : '<div class="unseen">?</div>'}<h3>${seen ? sp.name : 'Unknown creature'}</h3><small>${caught ? 'Befriended · Lv. ' + level(s, i) : seen ? 'Seen · ' + sp.type : 'Not yet discovered'}</small><p>${seen ? sp.desc : 'A new friend is waiting along a wild trail.'}</p>${
            seen
              ? `<small>Home: ${home} · ${sp.role}</small><small>Base battle stats · HP ${sp.stats.hp} · ATK ${sp.stats.attack} · DEF ${sp.stats.defense}</small><small>${sp.personality}</small><small>${moves[sp.move]?.name ?? sp.move} · ${moves[sp.move]?.description ?? sp.desc}</small><small>Field clue: ${s.visited.some(ri => regions[ri].biome === sp.biome) ? sp.encounterHint : 'Explore its home biome.'}</small><small>Habitat: ${found || home}</small>${fieldNotes(s, i)}`
              : `<small>${hint(i)}</small>`
          }${caught ? `<button data-select="${i}" ${s.active === i ? 'disabled' : ''}>${s.active === i ? 'Your companion' : 'Travel together'}</button>` : ''}</div>`;
        })
        .join('')}</div>`,
      'journal',
      'Field journal',
    );
    ids.forEach(i => {
      if (s.seen.includes(i)) drawCreature($('#spec-' + i), i, 85);
    });
    if ($('#ask-investigation-hint')) $('#ask-investigation-hint').onclick = actions.askHint;
    $('#all-species').onclick = () => journal('all');
    $('#caught-species').onclick = () => journal('caught');
    wireSelect();
    wireClose();
  }

  function party() {
    if (game.battle?.busy) return;
    const s = save();
    const battle = game.battle;
    const full = s.party.length >= PARTY_SIZE;
    const card = (i, inTeam) => {
      const hp = companion(s, i).hp;
      const choose = s.active === i ? 'Active companion' : hp === 0 ? 'Needs a rest' : 'Choose companion';
      const move = `${moveName(s, i)} · ${species[i].type}`;
      return `<div class="species ${s.active === i ? 'active' : ''}"><canvas id="party-${i}" width="110" height="110"></canvas><h3>${species[i].name}</h3><small>Lv. ${level(s, i)} · ${move}</small><small>${species[i].role}</small>${app.fieldLife && !battle ? `<small>Bond · ${bondLevel(s, species[i].id)}/6 · ${bondLevel(s, species[i].id) >= 4 ? 'Keen scout' : bondLevel(s, species[i].id) >= 2 ? 'Scout' : 'Trail friend'}</small>` : ''}<div class="bar"><i style="width:${(hp / maxHP(s, i)) * 100}%;background:${species[i].color}"></i></div><small>${hp} / ${maxHP(s, i)} HP</small><button data-select="${i}" ${s.active === i || hp === 0 ? 'disabled' : ''}>${choose}</button>${
        battle
          ? ''
          : inTeam
            ? `<button data-bench="${i}" class="muted-button" ${s.active === i || s.party.length <= 1 ? 'disabled' : ''}>Move to reserve</button>`
            : `<button data-add="${i}" class="muted-button" ${full ? 'disabled' : ''}>${full ? 'Team is full' : 'Add to team'}</button>`
      }</div>`;
    };
    const bench = reserve(s);
    open(
      `${header('FRIENDS FOR THE TRAIL', 'Your companions', !battle)}<p>${battle ? 'Switching companions uses your turn. Choose a teammate with health remaining.' : `${app.fieldLife ? 'Grow bonds through new landmarks, victories and healing at camp. Each counts once per map. ' : ''}Up to ${PARTY_SIZE} friends fight beside you. The rest wait in the reserve, still earning a share of XP.`}</p><h3 class="party-heading">Team · ${s.party.length} / ${PARTY_SIZE}</h3><div class="journal-grid party-grid">${s.party.map(i => card(i, true)).join('')}</div>${
        !battle && bench.length
          ? `<h3 class="party-heading">Reserve · ${bench.length}</h3><div class="journal-grid party-grid">${bench.map(i => card(i, false)).join('')}</div>`
          : ''
      }${battle ? '<button id="back-battle" class="muted-button" style="margin-top:14px">Back to encounter</button>' : ''}`,
      'party',
      'Companion team',
    );
    s.caught.forEach(i => {
      if (!battle || s.party.includes(i)) drawCreature($('#party-' + i), i, 85);
    });
    wireSelect();
    for (const b of document.querySelectorAll('[data-bench]')) b.onclick = () => actions.partyEdit('remove', +b.dataset.bench);
    for (const b of document.querySelectorAll('[data-add]')) b.onclick = () => actions.partyEdit('add', +b.dataset.add);
    wireClose();
    if ($('#back-battle')) $('#back-battle').onclick = () => actions.renderBattle('Choose your next move.');
  }

  function ranger({name = 'The ranger', sprite = spriteId('person-gardener'), message = ''} = {}) {
    if (game.battle) return;
    const s = save();
    open(
      `${header('RANGER STATION', 'A moment with ' + name)}<div class="ranger-body"><canvas id="ranger-art" width="90" height="135"></canvas><div><p>${message}</p><p>Rest here for free: your team is healed and your bag is topped up to ${REST_FLOOR.orbs} orbs and ${REST_FLOOR.potions} potion.</p><div class="item-counts"><span>● ${s.coins} coins</span><span>✚ ${s.potions} potions</span><span>◉ ${s.orbs} orbs</span></div></div></div><div class="ranger-actions"><button class="primary" id="rest-team">1 · Rest your team</button>${SHOP.map((o, i) => `<button data-buy="${o.id}" ${canBuy(s, o) ? '' : 'disabled'}>${i + 2} · ${o.label} · ${o.price} coins</button>`).join('')}</div>${app.inventoryRules ? '<button id="open-inventory" class="muted-button">Bag & ranger’s stash</button>' : ''}<p class="dialog-note">Potions restore ${POTION_HEAL} HP during battle. Coins only buy extras: you can always rest for free. Use 1–3 to choose, Tab then Enter to activate, or Esc to return.</p>`,
      'ranger',
      name,
    );
    drawSprite($('#ranger-art').getContext('2d'), sprite, 45, 130, 65);
    $('#rest-team').onclick = () => actions.rest();
    for (const b of document.querySelectorAll('[data-buy]')) b.onclick = () => actions.buy(b.dataset.buy);
    if ($('#open-inventory')) $('#open-inventory').onclick = () => inventory();
    wireClose();
  }

  function inventory() {
    if (!app.inventoryRules || !save().inventory || game.battle) return;
    const rules = app.inventoryRules;
    const inventory = save().inventory;
    const bagRows =
      Object.entries(inventory.bag)
        .map(([id, quantity]) => {
          const item = rules.items[id];
          if (!item) return '';
          return `<div class="item-counts"><span>${esc(item.name)} · ${quantity}</span><button data-stash="${esc(id)}">Store one</button>${item.kind === 'valuable' ? `<button data-sell="${esc(id)}">Sell one · ${item.sellPrice} coins</button>` : ''}</div>`;
        })
        .join('') || '<p>Your bag is empty.</p>';
    const storageRows =
      Object.entries(inventory.storage)
        .map(([id, quantity]) => {
          const item = rules.items[id];
          return item ? `<div class="item-counts"><span>${esc(item.name)} · ${quantity}</span><button data-withdraw="${esc(id)}">Take one</button></div>` : '';
        })
        .join('') || '<p>The ranger’s stash is empty.</p>';
    const shopRows = Object.entries(rules.items)
      .filter(([, item]) => item.kind === 'usable' && item.price > 0 && item.buyable !== false)
      .map(
        ([id, item]) =>
          `<button data-pack-buy="${esc(id)}" ${inventory.coins < item.price || Object.values(inventory.bag).reduce((total, count) => total + count, 0) >= rules.carryCap ? 'disabled' : ''}>Buy ${esc(item.name)} · ${item.price} coins</button>`,
      )
      .join('');
    open(
      `${header('YOUR SUPPLIES', 'Bag & ranger’s stash')}<p>Coins · ${inventory.coins} · Carry ${Object.values(inventory.bag).reduce((total, count) => total + count, 0)} / ${rules.carryCap}</p><h3 class="party-heading">Bag</h3>${bagRows}<h3 class="party-heading">Ranger’s stash · ${Object.values(inventory.storage).reduce((total, count) => total + count, 0)} / ${rules.storageCap}</h3>${storageRows}${shopRows ? `<h3 class="party-heading">Pack shop</h3><div class="ranger-actions">${shopRows}</div>` : ''}`,
      'ranger',
      'Bag and stash',
    );
    for (const button of document.querySelectorAll('[data-stash]')) button.onclick = () => actions.movePackItem(button.dataset.stash, 'bag');
    for (const button of document.querySelectorAll('[data-withdraw]')) button.onclick = () => actions.movePackItem(button.dataset.withdraw, 'storage');
    for (const button of document.querySelectorAll('[data-sell]')) button.onclick = () => actions.sellPackItem(button.dataset.sell);
    for (const button of document.querySelectorAll('[data-pack-buy]')) button.onclick = () => actions.buyPackItem(button.dataset.packBuy);
    wireClose();
  }

  function shrine(g) {
    const s = save();
    const r = regions[s.region];
    open(
      `${header('THE CRYSTAL SHRINE', r.name + ' guardian')}<canvas id="guardian-preview" class="result-art" width="150" height="150"></canvas><p style="text-align:center">${species[g.guardian.id].name} · Level ${guardianLevel(s, g.guardian)} · ${species[g.guardian.id].type}</p><p style="text-align:center;max-width:460px;margin:0 auto 17px">Win this challenge to earn the ${r.seal.toLowerCase()}${s.region < regions.length - 1 ? ' and open the trail to ' + regions[s.region + 1].name : `. All ${regions.length} shrines will be awake`}.</p><div style="display:flex;justify-content:center;gap:10px"><button id="challenge" class="primary">Challenge guardian</button><button id="prepare-team">Prepare your team</button></div>${TACTICS[g.guardian.tactic] ? `<p class="dialog-note" style="text-align:center"><b>${TACTICS[g.guardian.tactic].name}.</b> ${TACTICS[g.guardian.tactic].intro}</p>` : ''}<p class="dialog-note" style="text-align:center">Guardian levels are at least their shrine level and rise to match your party's average. Wild encounters keep their own levels. Guardians cannot be captured; you can rest and retry any time.</p>`,
      'shrine',
      'Shrine guardian',
    );
    drawCreature($('#guardian-preview'), g.guardian.id, 110);
    $('#challenge').onclick = () => actions.startGuardian(g.guardian);
    $('#prepare-team').onclick = party;
    wireClose();
  }

  function result({
    title,
    copy,
    id,
    sprite,
    combatSprite,
    combatState = 'faint',
    rewards = [],
    note = '',
    button = 'Keep exploring',
    onContinue,
    secondary,
    onSecondary,
  }) {
    open(
      `${header('A MOMENT FOR YOUR JOURNAL', title, false)}<div class="result-content"><canvas id="result-art" class="result-art" width="160" height="145"></canvas><p>${copy}</p><div class="reward-row">${rewards.map(r => `<span class="reward-chip">${r}</span>`).join('')}</div>${note ? `<p class="xp-gain">${note}</p>` : ''}<button id="result-continue" class="primary">${button} <kbd>Enter / Esc</kbd></button>${secondary ? `<button id="result-secondary" class="muted-button" style="display:block;margin:9px auto 0">${secondary}</button>` : ''}</div>`,
      'result',
      'Encounter result',
    );
    if (combatSprite !== undefined) drawCreatureAnimated($('#result-art'), id, 110, combatState, app.motionReduced(), combatSprite);
    else if (id !== undefined) drawCreature($('#result-art'), id, 110);
    else drawSprite($('#result-art').getContext('2d'), sprite, 80, 138, 110);
    $('#result-continue').onclick = onContinue || actions.close;
    if (secondary) $('#result-secondary').onclick = onSecondary;
  }

  function help() {
    if (game.battle) return;
    open(
      `${header('A FIELD GUIDE', 'Make yourself at home.')}<div class="help-copy"><p>Explore four biomes with your companion. Awaken the four shrines to finish the adventure; finding every creature is optional.</p><div class="shortcut-grid"><span><kbd>WASD</kbd> / arrows · Move in 8 directions</span><span><kbd>Shift</kbd> · Run</span><span><kbd>E</kbd> · Talk, open, or travel</span><span><kbd>M</kbd> · Island map</span><span><kbd>J</kbd> · Field journal</span><span><kbd>Q</kbd> · Companion team</span></div><ul><li>Walk through tall grass to meet creatures. Weaken them, then use a capture orb. The chance improves as their health drops.</li><li>Each friend has its own strengths, toughness, and elemental move. The journal gives you clues about where to look.</li><li>Every friend you catch can become your companion. They gain XP, levels, and more health.</li><li>Find the blue shrine north of each camp. Win against its guardian to earn a seal and unlock the next region.</li><li>Talk to a local ranger to heal everyone and refill your orbs. Spend coins on extra orbs and potions.</li><li>On touch screens, use the eight-direction pad and tap Run. Tap the interaction prompt near a landmark.</li></ul><p>Your original meadow progress has been preserved. The game saves automatically on this device.</p></div>`,
      'help',
      'How to play',
    );
    wireClose();
  }

  /** A text card (opening premise or ending). Closing it, by button or Escape, continues via `ui.afterModal`. */
  function story(screen) {
    open(
      `${header('MOSSVALE', screen.title)}<div class="story-copy">${screen.paragraphs.map(p => `<p>${p}</p>`).join('')}</div><div class="menu-list"><button class="primary" id="story-ok">${screen.button}</button></div>`,
      'story',
      screen.title,
    );
    wireClose();
    $('#story-ok').onclick = actions.close;
    requestAnimationFrame(() => $('#story-ok')?.focus({preventScroll: true}));
  }

  function saveNotice(status, message) {
    const title = {
      restored: 'Save restored',
      recovered: 'Save could not be read',
      future: 'Newer save found',
      foreign: 'Another adventure’s save',
      incompatible: 'Adventure update needs an older build',
      unavailable: 'Storage unavailable',
      'transaction-recovered': 'Save recovery finished',
      'transaction-pending': 'Save recovery pending',
    }[status];
    $('#save-note').textContent = message;
    open(`${header('SAVE RECOVERY', title)}<p>${message}</p><button class="primary" id="notice-ok">Continue</button>`, 'notice', 'Save recovery');
    wireClose();
    $('#notice-ok').onclick = actions.close;
  }

  /** Title screen (`title: true`, shown after loading) and the in-game menu share one set of views. */
  function mainMenu({title = false} = {}) {
    let view = 'home';
    let pending = null; // an import or checkpoint waiting for confirmation: {save, label, when}
    let problem = '';
    const render = () => {
      const s = save();
      const st = app.settings;
      const archived = app.archive();
      const progress = hasProgress(s);
      const mode = title ? 'title' : 'menu';
      const choice = (key, value, label) =>
        `<button data-set="${key}" data-value="${value}" class="muted-button ${st[key] === value ? 'selected' : ''}" aria-pressed="${st[key] === value}">${label}</button>`;
      let body;
      if (view === 'settings') {
        const zoom = (ui.zoom || 1).toFixed(2);
        body = `${header('SETTINGS', 'Make it comfortable', !title)}<div class="setting-row"><span>Sound (all audio)</span><span class="choices">${choice('sound', true, 'On')}${choice('sound', false, 'Off')}</span></div><div class="setting-row"><span>Volume</span><span class="choices">${choice('volume', 'low', 'Low')}${choice('volume', 'medium', 'Medium')}${choice('volume', 'high', 'High')}</span></div><div class="setting-row"><span>Ambient music</span><span class="choices">${choice('ambience', true, 'On')}${choice('ambience', false, 'Off')}</span></div><div class="setting-row"><span>Motion</span><span class="choices">${choice('motion', 'auto', 'Match system')}${choice('motion', 'reduced', 'Calm')}</span></div><div class="setting-row"><span>Text size</span><span class="choices">${choice('text', 'normal', 'Normal')}${choice('text', 'large', 'Large')}${choice('text', 'larger', 'Larger')}</span></div><div class="setting-row"><span>Zoom ${zoom}×</span><span class="choices"><button id="s-zoom-out" class="muted-button" aria-label="Zoom out" ${ui.zoom <= ZOOM_MIN ? 'disabled' : ''}>−</button><button id="s-zoom-in" class="muted-button" aria-label="Zoom in" ${ui.zoom >= ZOOM_MAX ? 'disabled' : ''}>+</button><button id="s-zoom-auto" class="muted-button">Auto</button></span></div><div class="setting-row"><span>Touch: run by default</span><span class="choices">${choice('run', true, 'On')}${choice('run', false, 'Off')}</span></div><div class="menu-list"><button id="m-back" class="primary">Back</button></div>`;
      } else if (view === 'adventures') {
        const {list, current} = app.adventures;
        const rows = list
          .map(a => {
            const here = a.id === current.id;
            return `<button data-adventure="${esc(a.id)}" ${here ? 'aria-current="true"' : ''}><b>${esc(a.name)}</b>${here ? ' · playing now' : ''}${a.brief ? `<small>${esc(a.brief)}</small>` : ''}<small>${app.describeProgress(app.peekAdventure(a.id))}</small></button>`;
          })
          .join('');
        body = `${header('ADVENTURES', 'Choose an adventure', !title)}<p class="menu-summary">Each adventure keeps its own progress, backups and recovery copy in this browser. Switching saves the one you leave and reloads. Settings are shared.</p><div class="menu-list">${rows}<button id="m-back" class="primary">Back</button></div>`;
      } else if (view === 'backup') {
        const checkpoint = app.checkpoint();
        body = `${header('BACKUP', 'Save backup', !title)}<p class="menu-summary">Your progress is saved in this browser, on this address only. To move it to another browser or device, export a file here and import it there. No account is needed.</p><div class="menu-list"><button id="b-export" class="primary">Export save file</button><button id="b-import" ${app.canStartOver() ? '' : 'disabled'}>Import save file…</button><input type="file" id="b-file" accept=".json,application/json" hidden>${checkpoint ? `<button id="b-checkpoint" ${app.canStartOver() ? '' : 'disabled'}>Restore the checkpoint from your last session<small>${summarize(checkpoint, species)}</small></button>` : ''}<button id="m-back">Back</button></div>${problem ? `<p class="menu-error" role="alert">${problem}</p>` : ''}`;
      } else if (view === 'confirm-pending') {
        body = `${header('REPLACE PROGRESS', pending.label, false)}<p class="menu-summary"><b>${pending.label}:</b> ${summarize(pending.save, species)}${pending.when ? ' · ' + new Date(pending.when).toLocaleDateString() : ''}<br><b>Your current adventure:</b> ${summarize(s, species)}<br><small>Your current adventure is kept as a backup you can restore from this menu.</small></p><div class="menu-list"><button id="b-confirm" class="primary">Replace my current adventure</button><button id="b-cancel">Keep playing</button></div>`;
      } else if (view === 'confirm-new') {
        body = `${header('NEW GAME', 'Start over?', false)}<p class="menu-summary">${progress ? `Your current adventure (${summarize(s, species)}) will be kept as a backup you can restore from this menu.` : 'You have not made progress yet.'}${archived && progress ? ' This replaces the older backup from ' + new Date(archived.at).toLocaleDateString() + ' (' + summarize(archived.save, species) + ').' : ''}</p><div class="menu-list"><button id="m-confirm-new" class="primary">Start a new adventure</button><button id="m-cancel">Keep playing</button></div>`;
      } else if (view === 'confirm-restore') {
        body = `${header('RESTORE', 'Go back to your earlier adventure?', false)}<p class="menu-summary">Restores ${summarize(archived.save, species)}, archived ${new Date(archived.at).toLocaleDateString()}. Your current adventure (${summarize(s, species)}) becomes the backup, so nothing is lost.</p><div class="menu-list"><button id="m-confirm-restore" class="primary">Restore it</button><button id="m-cancel">Cancel</button></div>`;
      } else {
        body = `${header('MOSSVALE', title ? 'Beyond the meadow' : 'Menu', !title)}<p class="menu-summary">${progress ? summarize(s, species) : 'A new adventure awaits.'}${s.completed ? ' · ✦ Adventure complete' : ''}${app.saveNote ? '<br><small>' + app.saveNote + '</small>' : ''}<br><small id="build-label" class="build-label" role="status" aria-label="Game build number">${app.buildLabel()}</small></p><div class="menu-list"><button id="m-primary" class="primary">${title ? (progress ? 'Continue' : 'Start adventure') : 'Back to the game'}</button><button id="m-settings">Settings</button>${!title ? '<button id="m-feedback">Leave feedback</button><button id="m-account-save">Account save</button>' : ''}${app.adventures.list.length > 1 ? '<button id="m-adventures">Adventures<small>' + esc(app.adventures.current.name) + '</small></button>' : ''}<button id="m-backup">Backup & restore</button><a class="testing-link" href="testing.html" target="_blank" rel="noopener">Testing URLs<small>Opens in a new tab</small></a>${!title && PORTAL_RETURN_URL ? '<button id="m-return-dashboard">Return to dashboard</button>' : ''}${progress ? `<button id="m-new" ${app.canStartOver() ? '' : 'disabled'}>New game</button>` : ''}${archived ? `<button id="m-restore" ${app.canStartOver() ? '' : 'disabled'}>Restore previous adventure<small>${summarize(archived.save, species)}</small></button>` : ''}</div>`;
      }
      open(body, mode, title ? 'Mossvale' : 'Game menu');
      wireClose();
      const on = (id, fn) => {
        if ($(id)) $(id).onclick = fn;
      };
      const go = next => () => {
        view = next;
        render();
      };
      on('#m-primary', () => (title ? actions.startPlaying() : actions.close()));
      on('#m-return-dashboard', () => {
        if (!app.persist()) {
          toast('Your progress could not be saved. Keep this tab open and try again.');
          return;
        }
        location.assign(PORTAL_RETURN_URL);
      });
      on('#m-settings', go('settings'));
      on('#m-feedback', () => accountMenus.feedback(render));
      on('#m-account-save', () => accountMenus.accountSave(render));
      on('#m-adventures', go('adventures'));
      for (const b of document.querySelectorAll('[data-adventure]')) b.onclick = () => actions.switchAdventure(b.dataset.adventure);
      on('#m-backup', () => {
        problem = '';
        go('backup')();
      });
      on('#b-export', () => actions.exportSave());
      on('#b-import', () => $('#b-file').click());
      if ($('#b-file')) {
        $('#b-file').onchange = async e => {
          const file = e.target.files[0];
          if (!file) return;
          const result = await actions.readBackup(file);
          if (result.ok) {
            pending = {save: result.save, label: 'Imported file', when: result.exportedAt, apply: () => actions.applyImport(result.save)};
            problem = '';
            view = 'confirm-pending';
          } else problem = result.reason;
          render();
        };
      }
      on('#b-checkpoint', () => {
        const cp = app.checkpoint();
        pending = {save: cp, label: 'Checkpoint from your last session', when: null, apply: () => actions.restoreCheckpoint()};
        view = 'confirm-pending';
        render();
      });
      on('#b-confirm', () => pending.apply());
      on('#b-cancel', go('backup'));
      on('#m-back', go('home'));
      on('#m-cancel', go('home'));
      on('#m-new', go('confirm-new'));
      on('#m-restore', go('confirm-restore'));
      on('#m-confirm-new', () => actions.newGame());
      on('#m-confirm-restore', () => actions.restoreAdventure());
      for (const b of document.querySelectorAll('[data-set]')) {
        b.onclick = () => {
          actions.setSetting(b.dataset.set, b.dataset.value === 'true' ? true : b.dataset.value === 'false' ? false : b.dataset.value);
          render();
        };
      }
      on('#s-zoom-in', () => (actions.setZoom(ui.zoom + 0.2), render()));
      on('#s-zoom-out', () => (actions.setZoom(ui.zoom - 0.2), render()));
      on('#s-zoom-auto', () => (actions.setZoom(null), render()));
      requestAnimationFrame(() =>
        ($('#m-primary') || $('#m-back') || $('#m-confirm-new') || $('#m-confirm-restore') || $('#modal')).focus({preventScroll: true}),
      );
    };
    render();
  }

  return {story, mainMenu, worldMap, journal, party, ranger, inventory, shrine, result, help, saveNotice};
}
