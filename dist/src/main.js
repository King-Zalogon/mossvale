/* Entry point: builds the app object, wires modules together and starts the loop.
   See docs/ARCHITECTURE.md for module ownership and boundaries. */
import {species} from './data/species.js';
import {regions} from './data/regions.js';
import {assets} from './data/assets.js';
import {MAX_MAP_SIZE} from './config.js';
import * as save from './save.js';
import {seededRng} from './domain/rng.js';
import {createEventLog} from './domain/events.js';
import {createCombatTrace} from './domain/combat-trace.js';
import {createTestClock} from './domain/clock.js';
import {effectiveness, level, maxHP} from './domain/rules.js';
import {currentObjective} from './domain/objectives.js';
import {isWalkable, nearestWalkable, zoneAt} from './domain/world.js';
import {buildAdventure} from './domain/adventure.js';
import {PACK_ID} from './data/pack.js';
import {configureRegistry} from './data/registry.js';
import {FACING, followerPoint, movePlayer} from './domain/exploration.js';
import {createAudio} from './services/audio.js';
import {loadAssets, refreshMissingAssets} from './services/loader.js';
import {readArchive, restoreArchive, startOver} from './services/profile.js';
import {exportBackup, exportFileName, importSave, parseBackup, readBackupFile, readCheckpoint, restoreCheckpoint} from './services/backup.js';
import {loadSettings, saveSettings, ZOOM_MAX, ZOOM_MIN} from './services/settings.js';
import {fetchAdventure, fetchCatalog, PackCompatibilityError, PackIntegrityUnavailableError} from './services/maps.js';
import {
  chooseAdventure,
  DEFAULT_CATALOG,
  describeProgress,
  parseCatalog,
  peekProgress,
  readSelection,
  relocateLegacyPacks,
  writeSelection,
} from './services/adventures.js';
import {describeBuild, fetchBuild} from './services/version.js';
import {createPersistence} from './services/persistence.js';
import {createWorldRenderer} from './render/world.js';
import {sprites} from './render/sprites.js';
import {createController} from './controller.js';
import {direction, installInput, isMoving} from './input.js';
import {$, downloadText, hideModal, toast} from './ui/dom.js';
import {renderHud, renderSaveStatus} from './ui/hud.js';
import {createMenus} from './ui/menus.js';
import {createBattleView} from './ui/battle-view.js';

function getStorage() {
  try {
    return window.localStorage;
  } catch {
    return {
      getItem() {
        throw new Error('storage denied');
      },
    };
  }
}

const params = new URLSearchParams(location.search);
const debug = params.has('debug');
const traceSeed = params.has('seed') && Number.isFinite(Number(params.get('seed'))) ? Number(params.get('seed')) >>> 0 : null;
const combatTrace = debug && params.has('combatTrace') ? createCombatTrace() : null;
const testClock = debug && params.has('clock') ? createTestClock(Number(params.get('clock')) || 0) : null;
let uiClock = 0;
const eventLog = createEventLog({
  seed: Number(params.get('seed')) || 0,
  now: () => (testClock ? testClock.now() : uiClock),
});
const editorPreviewId = params.get('editorPreview');
let editorPreviewMap = null;
if (editorPreviewId) {
  try {
    const value = JSON.parse(sessionStorage.getItem(`mossvale-editor-preview:${editorPreviewId}`) || 'null');
    if (value?.id === editorPreviewId) editorPreviewMap = value;
    sessionStorage.removeItem(`mossvale-editor-preview:${editorPreviewId}`);
  } catch {
    editorPreviewMap = null;
  }
}
const rng = debug && params.has('seed') ? seededRng(Number(params.get('seed'))) : Math.random;
const canvas = $('#game');
const mapBounds = {};
let codec = save.create({species, regions, size: MAX_MAP_SIZE, bounds: mapBounds, pack: PACK_ID});
const storage = getStorage();
let loaded = {save: codec.fresh(), status: 'new', message: '', writable: true, source: null};
// Nothing is written until the adventure's own save has been loaded in boot(): before that, `game.save` is only a
// placeholder, and saving it (the 6 s timer, a blur) would overwrite the real progress.
let persistence = null;
const persist = (...args) => (persistence ? persistence(...args) : false);
persist.lock = () => persistence?.lock();
const settings = loadSettings(storage);
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
if (loaded.status === 'transaction-pending') renderSaveStatus('unavailable', loaded.message);

const game = {
  save: loaded.save,
  player: {x: loaded.save.x, y: loaded.save.y, dir: FACING.south},
  world: {map: null, tiles: [], objects: []},
  battle: loaded.save.battle ? {...loaded.save.battle, busy: false, over: false} : null,
  phase: 'explore',
  firedTriggers: new Set(),
  trail: [],
  pacing: {steps: 0, encounterAt: 4, encounterCooldown: 2},
};
const ui = {
  modalMode: '',
  modalFocus: null,
  keys: {},
  touch: null,
  touchRun: false,
  paused: false,
  ready: false,
  zoom: settings.zoom ?? 1.45,
  camera: {x: game.player.x, y: game.player.y},
  now: 0,
};
const app = {
  game,
  ui,
  rng,
  canvas,
  actions: {},
  maps: [],
  mapsById: {},
  objectives: [],
  eventObjectives: [],
  story: undefined,
  inventoryRules: undefined,
  skipPremise: (debug && !params.has('premise')) || !!editorPreviewId, // tests start in play; add &premise to see the opening card
  objCtx: {speciesCount: species.length, regions, speciesIds: species.map(item => item.id)},
  audio: createAudio(),
  settings,
  dashboardUrl: window.MOSSVALE_CONFIG?.dashboardUrl ?? '',
  build: null,
  buildLabel: () => describeBuild(app.build),
  motionReduced: () => settings.motion === 'reduced' || motionQuery.matches,
  projectWorld: (x, y) => renderer.worldToScreen(x, y),
  adventures: {list: parseCatalog(DEFAULT_CATALOG).adventures, current: parseCatalog(DEFAULT_CATALOG).adventures[0], note: ''},
  peekAdventure: id => ({...peekProgress(storage, id)}),
  describeProgress,
  archive: () => readArchive(storage, codec),
  checkpoint: () => readCheckpoint(storage, codec),
  canStartOver: () => loaded.writable,
  persist,
  events: eventLog,
  combatTrace,
  testClock,
};
app.menus = createMenus(app);
app.renderBattle = createBattleView(app);
const actions = createController(app);
installInput(app);
const renderer = createWorldRenderer({canvas, miniCanvas: $('#minimap')});

// --- startup: world, loader, loop ---------------------------------------------------------------
const loading = $('#loading');
let attempt = 0;
let started = false;
const setBusy = busy => document.querySelectorAll('header,main').forEach(e => (e.inert = busy));

function showLoadError(message, detail) {
  loading.hidden = false;
  loading.classList.add('failed');
  $('#load-title').textContent = 'Mossvale could not start';
  $('#load-status').textContent = message;
  $('#load-detail').textContent = detail || '';
  $('#load-retry').hidden = false;
  $('#load-bar').hidden = true;
  // If another adventure is available, offer it: a broken or missing adventure never traps the player.
  const other = app.adventures.list.find(a => a.id !== app.adventures.current.id);
  $('#load-switch').hidden = !other;
  if (other) {
    $('#load-switch').textContent = `Open “${other.name}” instead`;
    $('#load-switch').onclick = () => actions.switchAdventure(other.id);
  }
  setBusy(true);
  $('#load-retry').focus();
}

/** Runs once the player has passed the title screen: welcome, resume an interrupted fight, recovery notices. */
function postStart() {
  canvas.focus({preventScroll: true});
  const rest = () => {
    actions.explore(); // reveal the camp area before the player first opens a map
    app.persist();
    toast(game.save.badges.length ? 'Your trail continues. Welcome back, explorer.' : 'The shrines are stirring. Find a new friend in the tall grass.');
    const resumed = actions.resumeBattle();
    if (!resumed && game.save.recap) {
      toast(game.save.recap);
      game.save.recap = '';
      app.persist();
    }
    if (app.adventures.note) toast(app.adventures.note); // last, so the explanation is the message left on screen
    if (['restored', 'recovered', 'future', 'foreign', 'incompatible', 'unavailable', 'transaction-recovered', 'transaction-pending'].includes(loaded.status))
      app.menus.saveNotice(loaded.status, loaded.message);
    if (!resumed) actions.checkEnding(); // a save that already earned every seal sees the ending once
  };
  if (!actions.showPremise(rest)) rest(); // the opening card comes first on a brand-new adventure
}

function applyTextSize() {
  document.body.classList.toggle('text-large', settings.text === 'large');
  document.body.classList.toggle('text-larger', settings.text === 'larger');
}

function applyMotion() {
  // The OS preference is already handled by the CSS media query. Mirroring it
  // into this class can leave CSS stuck in calm mode if a change event is lost.
  document.body.classList.toggle('reduce-motion', settings.motion === 'reduced');
}

Object.assign(actions, {
  startPlaying() {
    hideModal(ui, canvas);
    postStart();
  },
  menu() {
    if (!ui.ready || ui.modalMode || game.phase !== 'explore') return;
    app.menus.mainMenu();
  },
  setSetting(key, value) {
    if (!(key in settings)) return;
    settings[key] = value;
    if (key === 'sound') {
      app.audio.set(value);
      app.audio.unlock();
      $('#sound').textContent = value ? 'Sound on' : 'Sound off';
      $('#sound').setAttribute('aria-pressed', String(value));
      app.audio.play('confirm');
    }
    if (key === 'volume') {
      app.audio.setVolume(value);
      app.audio.play('confirm');
    }
    if (key === 'ambience') app.audio.setAmbienceEnabled(value);
    if (key === 'run') {
      ui.touchRun = value;
      $('#touch-run').setAttribute('aria-pressed', String(value));
    }
    if (key === 'motion') applyMotion();
    if (key === 'text') applyTextSize();
    saveSettings(storage, settings);
  },
  /** `null` goes back to the automatic zoom for the screen width. */
  setZoom(value) {
    settings.zoom = value === null ? null : Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value * 100) / 100));
    resize();
    saveSettings(storage, settings);
  },
  /** Remembers the chosen adventure and reloads, so one page never holds two adventures' registries or progress. */
  switchAdventure(id) {
    if (!app.adventures.list.some(a => a.id === id)) return toast('That adventure is not available.');
    if (id === app.adventures.current.id) return actions.close();
    app.persist(); // the adventure being left is saved first, under its own keys
    if (!writeSelection(storage, id))
      return toast('Could not switch adventures: this browser will not let Mossvale remember the choice. Your progress is unchanged.');
    app.persist.lock();
    location.reload();
  },
  newGame() {
    const result = startOver({storage, codec, save: game.save, rng});
    if (!result.ok) {
      toast('Could not start over. Your current adventure is unchanged; export it from Backup & restore before trying again.');
      return;
    }
    app.persist.lock();
    location.reload();
  },
  accountBackup() {
    app.persist();
    return JSON.parse(exportBackup(codec, game.save, app.build));
  },
  checkAccountBackup(backup) {
    return parseBackup(JSON.stringify(backup), codec, app.adventures.list);
  },
  exportSave() {
    if (loaded.status === 'incompatible' && loaded.raw) {
      downloadText(exportFileName(), loaded.raw.endsWith('\n') ? loaded.raw : `${loaded.raw}\n`);
      toast('Unmodified save copy downloaded. Restore the matching complete game build to continue this adventure.');
      return;
    }
    app.persist(); // so the file matches what is on screen
    downloadText(exportFileName(new Date(), codec.pack), exportBackup(codec, game.save, app.build));
    toast('Save file downloaded. Import it in another browser to continue there.');
  },
  async readBackup(file) {
    return readBackupFile(file, codec, app.adventures.list);
  },
  applyImport(incoming) {
    if (!importSave({storage, codec, save: game.save, incoming}).ok)
      return toast('Could not import. Your current adventure is unchanged; export it from Backup & restore before trying again.');
    app.persist.lock();
    location.reload();
  },
  restoreCheckpoint() {
    if (!restoreCheckpoint({storage, codec, save: game.save}).ok)
      return toast('Could not restore the checkpoint. Your current adventure is unchanged; export it from Backup & restore before trying again.');
    app.persist.lock();
    location.reload();
  },
  restoreAdventure() {
    const result = restoreArchive({storage, codec, save: game.save});
    if (!result.ok) {
      toast('Could not restore the earlier adventure. Your current adventure is unchanged; export it from Backup & restore before trying again.');
      return;
    }
    app.persist.lock();
    location.reload();
  },
});

async function boot() {
  if (!app.build) {
    fetchBuild().then(info => {
      app.build = info;
      const label = document.querySelector('#build-label');
      if (label) label.textContent = app.buildLabel();
    }); // for the menu; never blocks play
  }
  ui.ready = false;
  setBusy(true);
  loading.hidden = false;
  loading.classList.remove('failed');
  $('#load-retry').hidden = true;
  $('#load-bar').hidden = false;
  $('#load-detail').textContent = '';
  // Re-issue the short-lived gate ticket when this is the portal-hosted game.
  // This keeps lazy map/art requests private without exposing static assets.
  const refreshGate = async () => {
    if (!location.pathname.startsWith('/game/')) return false;
    try {
      const response = await fetch('/api/launch', {method: 'POST', credentials: 'same-origin'});
      return response.ok;
    } catch {
      return false;
    }
  };
  await refreshGate();
  if (!renderer.context || !renderer.miniContext) {
    showLoadError('This browser does not support the canvas features Mossvale needs.', 'Try a current version of Chrome, Edge, Firefox or Safari.');
    return;
  }
  if (!app.maps.length) {
    try {
      const rawCatalog = await fetchCatalog();
      const parsed = parseCatalog(rawCatalog ?? DEFAULT_CATALOG);
      if (parsed.errors.length) {
        showLoadError('The list of adventures is invalid.', parsed.errors.slice(0, 5).join(' · '));
        return;
      }
      relocateLegacyPacks(storage); // saves a pack-specific build left under the first adventure's keys move to their own
      const {entry, note} = chooseAdventure(parsed.adventures, {requested: params.get('adventure'), stored: readSelection(storage)});
      app.adventures.list = parsed.adventures;
      app.adventures.current = entry;
      app.adventures.note = note;
      const {maps: rawMaps, objectives: rawObjectives, story: rawStory, inventoryRules, registries, pack: rawPack} = await fetchAdventure(entry.path);
      if (rawCatalog === null && rawPack.id !== entry.id) {
        // No catalog (a build from before the chooser): whatever pack is in maps/ is the one adventure.
        Object.assign(entry, {id: rawPack.id, name: rawPack.name ?? entry.name, brief: rawPack.brief ?? ''});
      }
      if (rawPack.id !== entry.id) {
        showLoadError(
          `The adventure “${entry.name}” does not match its catalog entry.`,
          `The catalog says "${entry.id}", the adventure folder says "${rawPack.id}".`,
        );
        return;
      }
      if (editorPreviewMap) {
        const index = rawMaps.findIndex(map => map.id === editorPreviewId);
        if (index >= 0) rawMaps[index] = editorPreviewMap;
      }
      const registryErrors = configureRegistry({registries, packId: rawPack.id});
      if (registryErrors.length) {
        showLoadError('The adventure registries are invalid.', registryErrors.slice(0, 5).join(' · '));
        return;
      }
      Object.assign(
        mapBounds,
        Object.fromEntries(
          rawMaps.map(m => [
            m.id,
            {w: m.size?.w, h: m.size?.h, spawn: {x: m.spawns?.camp?.[0], y: m.spawns?.camp?.[1]}, region: regions.findIndex(r => r.biome === m.biome)},
          ]),
        ),
      );
      app.fieldLife = rawPack.fieldLife;
      app.inventoryRules = inventoryRules;
      codec = save.create({
        species,
        regions,
        size: MAX_MAP_SIZE,
        bounds: mapBounds,
        pack: rawPack.id,
        contentVersion: rawPack.contentVersion ?? 1,
        inventoryRules,
      });
      if (editorPreviewMap) {
        const region = rawMaps.findIndex(map => map.id === editorPreviewId);
        const fresh = codec.fresh();
        fresh.region = region;
        fresh.x = rawMaps[region].spawns.camp[0];
        fresh.y = rawMaps[region].spawns.camp[1];
        loaded = {save: fresh, status: 'new', message: '', writable: false, source: null};
      } else {
        loaded = codec.load(storage);
        if (loaded.status === 'new') loaded.save = codec.fresh(rng);
        if (readSelection(storage) !== entry.id) writeSelection(storage, entry.id); // an explicit ?adventure= or a fallback becomes the choice
      }
      $('#load-title').textContent = loaded.save.badges.length || loaded.save.caught.length > 1 ? 'Resuming your trail' : `Preparing ${rawPack.name}`;
      $('#load-switch').hidden = true;
      game.save = loaded.save;
      game.player.x = loaded.save.x;
      game.player.y = loaded.save.y;
      game.battle = loaded.save.battle ? {...loaded.save.battle, busy: false, over: false} : null;
      ui.camera.x = game.player.x;
      ui.camera.y = game.player.y;
      persistence = createPersistence({
        storage,
        codec,
        game,
        writable: loaded.writable,
        inventoryRules,
        onStatus: renderSaveStatus,
        onEvent: (type, data) => eventLog.emit(type, data),
      });
      if (loaded.status === 'transaction-pending') renderSaveStatus('unavailable', loaded.message);
      const {maps, mapsById, objectives, eventObjectives, story, errors} = buildAdventure(
        rawMaps,
        {assets, species, regions, packId: rawPack.id},
        rawObjectives,
        rawStory,
        rawPack,
        inventoryRules,
      );
      if (errors.length) {
        showLoadError('The adventure data is invalid.', errors.slice(0, 5).join(' · '));
        return;
      }
      app.maps.push(...maps);
      Object.assign(app.mapsById, mapsById);
      app.objectives.push(...objectives);
      app.eventObjectives.push(...eventObjectives);
      app.story = story;
      const boundedSave = codec.normalize(JSON.parse(codec.serialize(game.save)), false);
      game.save = boundedSave;
      game.player.x = boundedSave.x;
      game.player.y = boundedSave.y;
    } catch (e) {
      if (e instanceof PackCompatibilityError) {
        // No save has been read or written yet, and retrying cannot help: say whose version has to change.
        const headline = {
          'requires-newer-game': 'This adventure was made for a newer version of Mossvale. Update the game to play it.',
          'pack-too-old': 'This adventure was made for an older version of the game and is no longer supported.',
          invalid: 'This adventure does not say which version of the game it needs.',
        };
        showLoadError(headline[e.status] ?? 'This adventure cannot be loaded by this version of the game.', e.message);
        return;
      }
      if (e instanceof PackIntegrityUnavailableError) {
        showLoadError(
          'This address cannot verify the adventure pack safely.',
          'Pack verification needs Web Crypto, which browsers provide on localhost or HTTPS. On this computer, open Mossvale at localhost. To play from another device, serve it over HTTPS. Pack verification stays required.',
        );
        return;
      }
      showLoadError('Could not load the map data. Check your connection, then try again.', String(e.message || e));
      return;
    }
  }
  let missing = await loadAssets({
    manifest: assets,
    sprites,
    attempt,
    timeoutMs: debug && Number(params.get('assetTimeout')) > 0 ? Number(params.get('assetTimeout')) : undefined, // tests shorten the 20 s wait
    onProgress(done, total) {
      $('#load-bar').value = total ? (done / total) * 100 : 100;
      $('#load-status').textContent = `Loading artwork… ${done} / ${total}`;
    },
  });
  missing = await refreshMissingAssets({
    missing,
    sprites,
    manifest: assets,
    attempt,
    onRefresh: refreshGate,
    timeoutMs: debug && Number(params.get('assetTimeout')) > 0 ? Number(params.get('assetTimeout')) : undefined,
  });
  if (missing.length) {
    attempt++;
    showLoadError('Some required artwork did not load. Check your connection, then try again.', 'Missing: ' + missing.map(a => a.src).join(', '));
    return;
  }
  if (!game.world.map) {
    actions.enterRegion(game.save.region);
    if (!isWalkable(game.world, game.player.x, game.player.y)) Object.assign(game.player, nearestWalkable(game.world, game.player.x, game.player.y));
    actions.resetCamera();
  }
  ui.ready = true;
  loading.hidden = true;
  setBusy(false);
  actions.refresh();
  canvas.focus({preventScroll: true});
  if (debug) postStart();
  else app.menus.mainMenu({title: true});
  if (!started) {
    started = true;
    requestAnimationFrame(loop);
  }
}

const BASE_WIDTH = 960;
const MAX_WIDTH = 1800;

function resize() {
  const bounds = canvas.getBoundingClientRect();
  // Wider windows show more of the world (one canvas pixel per CSS pixel above the 960 px baseline) instead of magnifying it.
  const width = bounds.width > BASE_WIDTH ? Math.min(MAX_WIDTH, Math.round(bounds.width)) : BASE_WIDTH;
  const height = Math.round((width * bounds.height) / bounds.width);
  if (Number.isFinite(height) && height > 0 && canvas.height !== height) canvas.height = height;
  if (canvas.width !== width) canvas.width = width;
  ui.zoom = settings.zoom ?? (innerWidth < 760 ? 1.9 : 1.45);
}

let last = 0;
let frame = 0;
// Frame timings for scripts/measure-perf.mjs; collected only with ?debug (the sample is a ring of the last 600 frames).
const perf = debug ? {draw: [], mini: [], visibleTiles: [], worldTiles: [], visibleObjects: [], worldObjects: [], frames: 0, started: performance.now()} : null;
const sample = (list, ms) => (list.push(ms), list.length > 600 && list.shift());
function loop(t) {
  const dt = Math.min((t - last) / 1000, 0.04) || 0;
  last = t;
  uiClock = testClock ? testClock.now() : t;
  ui.now = uiClock;
  frame++;
  if (!document.hidden) {
    const {pacing} = game;
    pacing.encounterCooldown = Math.max(0, pacing.encounterCooldown - dt);
    if (!ui.paused && !ui.modalMode && !ui.speechActive && !ui.sceneBusy) {
      game.save.playTime += dt;
      const [sx, sy] = direction(ui);
      const run = ui.keys.shift || ui.touchRun;
      const zone = movePlayer({world: game.world, player: game.player, pacing, trail: game.trail}, sx, sy, run, dt);
      if (game.field) {
        const contact = game.field.step(game.player, dt, pacing.encounterCooldown <= 0 && !!(sx || sy));
        if (frame % 15 === 0) app.audio.setWeather(game.field.weather.strength);
        if (contact) actions.beginBattle(contact);
        else if (zone && !game.field.actors.some(a => a.zone === zone)) actions.startWild(zone);
      } else if (zone) actions.startWild(zone);
      actions.checkTriggers();
      actions.explore();
      if (!isWalkable(game.world, game.player.x, game.player.y)) Object.assign(game.player, nearestWalkable(game.world, game.player.x, game.player.y)); // stuck recovery
      const nearest = actions.nearest();
      // A sign toast or character bubble owns the reading area. Keep the
      // contextual prompt out of both overlays until the text is dismissed.
      $('#interact').style.display =
        nearest && !ui.speechActive && $('#toast').dataset.active !== 'true' && $('#environment-message').hidden ? 'block' : 'none';
      if (nearest) $('#interact').textContent = 'E · ' + nearest.label;
      document.querySelector('.viewport').classList.toggle('has-interaction', $('#interact').style.display === 'block');
    }
    const smoothing = app.motionReduced() ? 1 : Math.min(1, dt * 7);
    ui.camera.x += (game.player.x - ui.camera.x) * smoothing;
    ui.camera.y += (game.player.y - ui.camera.y) * smoothing;
    const view = {
      save: game.save,
      world: game.world,
      player: game.player,
      follower: followerPoint(game.world, game.player, game.trail),
      camera: ui.camera,
      zoom: ui.zoom,
      now: ui.now,
      paused: ui.paused,
      phase: game.phase,
      moving: (isMoving(ui) || ui.sceneMoving) && !ui.modalMode && !ui.paused,
      reducedMotion: app.motionReduced(),
    };
    const t0 = perf ? performance.now() : 0;
    renderer.drawWorld({...view, field: game.field});
    actions.positionSpeech();
    const t1 = perf ? performance.now() : 0;
    if (frame % 4 === 0) renderer.drawMinimap(view);
    if (perf) {
      sample(perf.draw, t1 - t0);
      sample(perf.visibleTiles, renderer.stats.visibleTiles);
      sample(perf.worldTiles, renderer.stats.worldTiles);
      sample(perf.visibleObjects, renderer.stats.visibleObjects);
      sample(perf.worldObjects, renderer.stats.worldObjects);
      if (frame % 4 === 0) sample(perf.mini, performance.now() - t1);
      perf.frames++;
    }
  }
  requestAnimationFrame(loop);
}

$('#load-retry').onclick = boot;
$('#worldmap').onclick = actions.worldMap;
$('#quest-map').onclick = actions.worldMap;
$('#journal').onclick = actions.journal;
$('#party').onclick = actions.party;
$('#help').onclick = () => app.menus.help();
$('#camp').onclick = actions.returnToCamp;
$('#interact').onclick = actions.interact;
$('#touch-e').onclick = actions.interact;
$('#sound').onclick = () => actions.setSetting('sound', !app.audio.enabled);
$('#menu').onclick = () => actions.menu();
const fullscreenButton = $('#fullscreen');
const gameFrame = document.querySelector('.game-frame');
function syncFullscreenButton() {
  const active = document.fullscreenElement === gameFrame;
  fullscreenButton.textContent = active ? 'Exit fullscreen' : 'Fullscreen';
  fullscreenButton.setAttribute('aria-label', active ? 'Exit fullscreen play' : 'Enter fullscreen play');
  fullscreenButton.setAttribute('aria-pressed', String(active));
  requestAnimationFrame(resize);
}
if (!document.fullscreenEnabled || typeof gameFrame.requestFullscreen !== 'function') fullscreenButton.hidden = true;
fullscreenButton.onclick = async () => {
  try {
    if (document.fullscreenElement === gameFrame) await document.exitFullscreen();
    else await gameFrame.requestFullscreen({navigationUI: 'hide'});
  } catch {
    toast('Fullscreen is unavailable in this browser.');
  }
};
document.addEventListener('fullscreenchange', syncFullscreenButton);
$('#pause').onclick = () => {
  if (game.battle || ui.modalMode) return;
  actions.cancelSceneMotion();
  ui.paused = !ui.paused;
  app.audio.hold(ui.paused);
  $('#pause').textContent = ui.paused ? 'Resume' : 'Pause';
  ui.keys = {};
  ui.touch = null;
  toast(ui.paused ? 'Taking a breather. Resume when you’re ready.' : 'Back to the adventure.');
};
$('#zoom-in').onclick = () => actions.setZoom(ui.zoom + 0.2);
$('#zoom-out').onclick = () => actions.setZoom(ui.zoom - 0.2);
window.addEventListener('resize', resize);
motionQuery.addEventListener?.('change', applyMotion);

app.audio.set(settings.sound);
app.audio.setVolume(settings.volume);
app.audio.setAmbienceEnabled(settings.ambience);
// Browsers keep audio locked until a gesture: unlock on every one (cheap), which also resumes after an interruption.
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => app.audio.unlock(), {capture: true});
document.addEventListener('visibilitychange', () => app.audio.hold(document.hidden || ui.paused));
if (settings.sound) {
  $('#sound').textContent = 'Sound on';
  $('#sound').setAttribute('aria-pressed', 'true');
}
ui.touchRun = settings.run;
$('#touch-run').setAttribute('aria-pressed', String(settings.run));
applyMotion();
applyTextSize();
resize();
renderHud(game.save);
boot();
setInterval(app.persist, 6000);

// Test/debug hook: only available with ?debug (optionally ?seed=N for deterministic encounters).
if (debug) {
  window.mossvale = {
    getState: () => ({
      player: game.player,
      save: game.save,
      battle: game.battle,
      paused: ui.paused,
      phase: game.phase,
      modalMode: ui.modalMode,
      sceneBusy: ui.sceneBusy,
      sceneMoving: ui.sceneMoving,
      now: ui.now,
      field: game.field,
      followerMotion: renderer.followerMotion,
      trail: game.trail,
      world: game.world,
      zoom: ui.zoom,
    }),
    encounter: id => actions.beginBattle({id, level: game.world.map.zones[0]?.level[0] ?? 5}),
    valid: (x, y) => isWalkable(game.world, x, y),
    grass: (x, y) => !!zoneAt(game.world, x, y),
    travel: actions.travel,
    interact: actions.interact,
    nearest: actions.nearest,
    explore: actions.explore,
    selectCompanion: actions.selectCompanion,
    objective: () => currentObjective(game.save, app.objectives, app.objCtx),
    previewSpeech: actions.previewSpeech,
    level: id => level(game.save, id),
    maxHP: id => maxHP(game.save, id),
    effectiveness,
    perf: () => perf,
    areaMap: () => app.areaMap.state,
    events: () => eventLog.read(),
    combatTrace: () => combatTrace?.read() ?? [],
    exportCombatTrace: () => {
      if (!combatTrace) return false;
      downloadText(
        `mossvale-combat-trace-${new Date().toISOString().replaceAll(':', '-')}.json`,
        combatTrace.export({
          packId: app.adventures.current?.id ?? 'mossvale',
          packContentVersion: app.build?.pack?.contentVersion ?? null,
          build: app.build ?? {label: app.buildLabel()},
          seed: traceSeed,
        }),
      );
      return true;
    },
    clearCombatTrace: () => combatTrace?.clear() ?? false,
    advanceClock: milliseconds => testClock?.advance(milliseconds) ?? null,
  };
}
