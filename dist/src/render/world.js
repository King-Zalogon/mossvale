/* Canvas rendering of the isometric world and minimap. Reads state; never mutates game rules. */
import {paintWeather} from './weather.js';
import {species} from '../data/species.js';
import {assets, spriteId} from '../data/assets.js';
import {regions} from '../data/regions.js';
import {TILE_H, TILE_W} from '../config.js';
import {FACING, directionPose, followerFrame, movementFacing, playerFrame, playerSpritePose} from '../domain/exploration.js';
import {flagDone, unlocked} from '../domain/rules.js';
import {holds} from '../domain/objectives.js';
import {isLand, objectsInBounds, rnd, tilesInBounds} from '../domain/world.js';
import {isKnown, isRevealed} from '../domain/discovery.js';
import {companionRouteDiscovered, companionRouteVisible} from '../domain/companion-routes.js';
import {drawSprite, drawSpriteFrame, sprites} from './sprites.js';
import {createTerrainPainter, terrainColors} from './terrain.js';
import {chestSprite} from './chest-art.js';

const conditionContext = {speciesCount: species.length, speciesIds: species.map(item => item.id), regions};

const raw = (x, y) => ({x: ((x - y) * TILE_W) / 2, y: ((x + y) * TILE_H) / 2});

export function createWorldRenderer({canvas, miniCanvas}) {
  const ctx = canvas.getContext('2d');
  const mini = miniCanvas.getContext('2d');
  let view;
  let stats = {visibleTiles: 0, worldTiles: 0, visibleObjects: 0, worldObjects: 0};
  let followerMotion = null;
  const terrain = createTerrainPainter();

  const visibleBounds = () => {
    const centerY = canvas.height * 0.49;
    const corners = [
      [0, 0],
      [canvas.width, 0],
      [0, canvas.height],
      [canvas.width, canvas.height],
    ].map(([sx, sy]) => {
      const u = (sx - canvas.width / 2) / (14 * view.zoom);
      const v = (sy - centerY) / (7 * view.zoom);
      return {x: view.camera.x + (u + v) / 2, y: view.camera.y + (v - u) / 2};
    });
    return {
      minX: Math.min(...corners.map(p => p.x)) - 12,
      maxX: Math.max(...corners.map(p => p.x)) + 12,
      minY: Math.min(...corners.map(p => p.y)) - 12,
      maxY: Math.max(...corners.map(p => p.y)) + 12,
    };
  };

  const point = (x, y) => {
    const a = raw(x, y);
    const b = raw(view.camera.x, view.camera.y);
    return {x: canvas.width / 2 + (a.x - b.x) * view.zoom, y: canvas.height * 0.49 + (a.y - b.y) * view.zoom};
  };
  const worldToScreen = (x, y) => {
    const p = point(x, y);
    const rect = canvas.getBoundingClientRect();
    const viewport = canvas.parentElement.getBoundingClientRect();
    return {x: rect.left - viewport.left + (p.x / canvas.width) * rect.width, y: rect.top - viewport.top + (p.y / canvas.height) * rect.height};
  };
  const poly = (points, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
  };
  const shadow = (s, w = 16) => {
    ctx.fillStyle = '#17372538';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, w * view.zoom, 5 * view.zoom, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const spriteHeight = o => {
    const frames = assets[o.id]?.frames;
    const ratio = frames ? frames.frameHeight / frames.frameWidth : sprites[o.id]?.height / sprites[o.id]?.width;
    return o.w * view.zoom * (ratio || 1);
  };
  const occludesPlayer = (o, s) => {
    if (!['scenery', 'cottage'].includes(o.kind)) return false;
    const characters = [view.player, ...(view.follower ? [view.follower] : [])];
    return characters.some(character => {
      if (o.x + o.y <= character.x + character.y) return false;
      const p = point(character.x, character.y);
      return Math.abs(s.x - p.x) < o.w * view.zoom * 0.48 && p.y > s.y - spriteHeight(o) && p.y - 30 * view.zoom < s.y;
    });
  };

  /** Name tags are drawn after every sprite so nothing covers them, outlined for contrast, and nudged upward when two would overlap. */
  function drawLabels(labels) {
    const size = Math.round(13 * view.zoom);
    ctx.font = `bold ${size}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.5 * view.zoom;
    const placed = [];
    for (const label of labels.sort((a, b) => b.y - a.y)) {
      const half = ctx.measureText(label.text).width / 2 + 3;
      let y = label.y;
      for (let attempt = 0; attempt < 4; attempt++) {
        const clash = placed.find(r => Math.abs(r.x - label.x) < r.half + half && Math.abs(r.y - y) < size + 2);
        if (!clash) break;
        y = clash.y - size - 3;
      }
      if (placed.some(r => Math.abs(r.x - label.x) < r.half + half && Math.abs(r.y - y) < size)) continue;
      placed.push({x: label.x, y, half});
      ctx.strokeStyle = '#102a1ccc';
      ctx.strokeText(label.text, label.x, y);
      ctx.fillStyle = label.color;
      ctx.fillText(label.text, label.x, y);
    }
  }

  /** `v` = {save, world, player, follower, camera, zoom, now, paused, moving}. */
  function drawWorld(v) {
    view = v;
    const {save, world, player, zoom, now} = v;
    const region = save.region;
    const palette = regions[region].palette;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = palette[0];
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const colors = terrainColors(palette);
    const bounds = visibleBounds();
    const tiles = tilesInBounds(world, {...bounds, minX: bounds.minX + 8, maxX: bounds.maxX - 8, minY: bounds.minY + 8, maxY: bounds.maxY - 8});
    for (const t of tiles) {
      const s = point(t.x, t.y);
      if (s.x < -100 || s.x > canvas.width + 100 || s.y < -120 || s.y > canvas.height + 120) continue;
      const w = 28 * zoom;
      const h = 14 * zoom;
      if (!isLand(world, t.x, t.y + 1) || !isLand(world, t.x + 1, t.y)) {
        poly(
          [
            {x: s.x - w, y: s.y},
            {x: s.x, y: s.y + h},
            {x: s.x + w, y: s.y},
            {x: s.x + w, y: s.y + 20 * zoom},
            {x: s.x, y: s.y + 34 * zoom},
            {x: s.x - w, y: s.y + 20 * zoom},
          ],
          palette[5],
        );
      }
      terrain.drawTile(ctx, world, t, s, zoom, now, region, colors);
    }
    const baseId = species[save.active].sprite;
    const followerName = `${assets[baseId].name}-follower`;
    const followerSheetId = assets.findIndex(asset => asset.name === followerName);
    const followerImage = sprites[followerSheetId];
    const followerId = followerSheetId >= 0 && followerImage?.complete && followerImage.naturalWidth ? followerSheetId : baseId;
    if (!followerMotion || followerMotion.id !== followerId)
      followerMotion = {id: followerId, x: v.follower.x, y: v.follower.y, distance: 0, dir: FACING.south};
    const dx = v.follower.x - followerMotion.x;
    const dy = v.follower.y - followerMotion.y;
    const moved = Math.hypot(dx, dy);
    if (moved > 1e-4) {
      // A map/spawn discontinuity is a reset; real follower steps are short, discrete trail samples.
      if (moved > 4) followerMotion.distance = 0;
      else {
        followerMotion.distance += moved;
        followerMotion.dir = movementFacing(dx, dy) ?? followerMotion.dir;
      }
    }
    followerMotion.x = v.follower.x;
    followerMotion.y = v.follower.y;
    const followerPose = {
      ...directionPose(assets[followerId]?.frames, followerMotion.dir),
      column: followerFrame(followerMotion.distance, moved > 1e-4, v.reducedMotion),
    };
    const follow = {x: v.follower.x, y: v.follower.y, id: followerId, w: 37, kind: 'companion', frame: followerPose, moving: moved > 1e-4};
    const playerPose = {
      column: playerFrame(player.walkDistance, v.moving, v.reducedMotion),
      ...playerSpritePose(player.dir),
    };
    const visibleObjects = objectsInBounds(world, bounds).filter(
      object => companionRouteVisible(save, world.map.id, object) && holds(object.when, save, conditionContext),
    );
    stats = {visibleTiles: tiles.length, worldTiles: world.tiles.length, visibleObjects: visibleObjects.length, worldObjects: world.objects.length};
    const playerActor = {
      x: player.x,
      y: player.y,
      id: spriteId('person-red-cap-motion'),
      w: 36,
      kind: 'player',
      frame: playerPose,
      sceneReaction: player.sceneReaction,
      sceneReactionUntil: player.sceneReactionUntil,
    };
    const residents = [];
    for (const actor of v.field?.actors ?? []) {
      if (actor.hiddenUntil || Math.hypot(actor.x - player.x, actor.y - player.y) > 16) continue;
      const portrait = species[actor.spec.id].sprite;
      const sheet = assets.findIndex(asset => asset.name === assets[portrait].name + '-follower');
      const id = sprites[sheet]?.naturalWidth ? sheet : portrait;
      const frame = {...directionPose(assets[id]?.frames, actor.dir), column: followerFrame(actor.distance, actor.moving, v.reducedMotion)};
      residents.push({x: actor.x, y: actor.y, id, w: 34, kind: 'companion', moving: actor.moving, frame});
    }
    const all = [...visibleObjects, ...residents, follow, playerActor].sort((a, b) => a.x + a.y - b.x - b.y);
    const labels = [];
    for (const o of all) {
      const s = point(o.x, o.y);
      if (s.x < -180 || s.x > canvas.width + 180 || s.y < -100 || s.y > canvas.height + 230) continue;
      if (o.kind === 'player' || o.kind === 'companion') shadow(s, o.kind === 'player' ? 12 : 15);
      if (o.kind === 'player') {
        ctx.strokeStyle = '#e9efadbb';
        ctx.lineWidth = 1.4 * zoom;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, 13 * zoom, 5 * zoom, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (o.kind === 'shrine') {
        ctx.fillStyle = save.badges.includes(region) ? '#e8df964d' : '#76dbf048';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y - 10 * zoom, 34 * zoom, 13 * zoom, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const openedChest = o.kind === 'chest' && flagDone(save, o.flag);
      // These poses belong to the traveler. Other ranger identities retain their own art and the cue fallback.
      const reactionId =
        o.kind === 'ranger' && o.id === spriteId('person-traveler') && o.sceneReaction && o.sceneReactionUntil > now
          ? spriteId(`person-scene-reaction-${o.sceneReaction}`)
          : -1;
      const hasReactionSprite = reactionId >= 0 && sprites[reactionId]?.complete && sprites[reactionId]?.naturalWidth > 0;
      if (openedChest) drawSprite(ctx, chestSprite(o, true), s.x, s.y, o.w * zoom);
      else {
        // Walking cells carry the gait. Keep feet anchored to the ground instead of adding a distance-driven
        // subpixel bob that makes this small pixel-art sprite pop at every zoom level.
        const bob = o.kind === 'companion' && !o.moving && !v.reducedMotion ? Math.sin(now / 950) * 0.45 * zoom : 0;
        const tint = region === 2 && o.kind === 'grass' ? 'saturate(.3) brightness(1.35)' : region === 1 && o.kind === 'grass' ? 'sepia(.5)' : 'none';
        const options = {tint, alpha: occludesPlayer(o, s) ? 0.24 : 1};
        if (hasReactionSprite) drawSprite(ctx, reactionId, s.x, s.y + bob, o.w * zoom, options);
        else if (o.kind === 'player') drawSpriteFrame(ctx, o.id, o.frame.column, o.frame.row, s.x, s.y + bob, o.w * zoom, {...options, flip: o.frame.flip});
        else if (o.kind === 'companion' && assets[o.id]?.frames)
          drawSpriteFrame(ctx, o.id, o.frame.column, o.frame.row, s.x, s.y + bob, o.w * zoom, {...options, flip: o.frame.flip});
        else if (o.kind === 'ranger' && assets[o.id]?.frames?.columns === 4) {
          const cardinalColumn = Math.round((o.sceneDir ?? FACING.south) / 2) % 4;
          drawSpriteFrame(ctx, o.id, cardinalColumn, 0, s.x, s.y + bob, o.w * zoom, options);
        } else drawSprite(ctx, o.id, s.x, s.y + bob, o.w * zoom, options);
      }
      if (o.sceneReaction && o.sceneReactionUntil > now && !hasReactionSprite) {
        const mark = o.sceneReaction === 'happy' ? '♥' : o.sceneReaction === 'surprise' ? '!' : '…';
        ctx.font = `bold ${Math.round(17 * zoom)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff8d9';
        ctx.strokeStyle = '#244632';
        ctx.lineWidth = 3 * zoom;
        const y = s.y - spriteHeight(o) - 15 * zoom;
        ctx.strokeText(mark, s.x, y);
        ctx.fillText(mark, s.x, y);
      }
      if (['ranger', 'shrine', 'chest', 'gate'].includes(o.kind) && !openedChest) {
        const text =
          o.kind === 'ranger'
            ? (o.tag ?? 'RANGER')
            : o.kind === 'shrine'
              ? save.badges.includes(region)
                ? 'AWAKENED'
                : 'SHRINE'
              : o.kind === 'chest'
                ? 'TREASURE'
                : o.targetName.toUpperCase() + (unlocked(save, o.targetRegion) ? '' : ' · LOCKED');
        const color = o.kind === 'shrine' ? '#a2ddf8' : o.kind === 'chest' ? '#f4ce81' : '#eef2c0';
        labels.push({text, color, x: s.x, y: s.y - spriteHeight(o) - 7 * zoom});
      }
    }
    if (v.field) paintWeather(ctx, v.field.weather, save.playTime, v.reducedMotion);
    drawLabels(labels);
    if (!v.field && !v.reducedMotion)
      if (region === 2) {
        ctx.fillStyle = '#edf6f0aa';
        for (let i = 0; i < 34; i++) {
          const x = (rnd(i, 92, region) * canvas.width + now * 0.014 * (i % 2 ? 1 : -1) + canvas.width * 10) % canvas.width;
          const y = (rnd(i, 48, region) * canvas.height + now * 0.022) % canvas.height;
          ctx.fillRect(x, y, 2.5, 2.5);
        }
      } else {
        ctx.fillStyle = '#f7ecb488';
        for (let i = 0; i < 11; i++)
          ctx.fillRect(
            rnd(i, 40, region) * canvas.width + Math.sin(now / 2100 + i) * 9,
            rnd(i, 32, region) * canvas.height + Math.cos(now / 2600 + i) * 8,
            2,
            2,
          );
      }
    if (v.paused) {
      ctx.fillStyle = '#0b231477';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.textAlign = 'center';
      ctx.font = '24px sans-serif';
      ctx.fillStyle = '#ecf0d4';
      ctx.fillText('Adventure paused', canvas.width / 2, canvas.height / 2);
    }
  }

  // The minimap shows only what has been explored (domain/discovery.js) and only landmarks that have been found. The
  // explored terrain is drawn into a cached layer that is rebuilt only when new ground is revealed.
  const miniLayer = document.createElement('canvas');
  miniLayer.width = 120;
  miniLayer.height = 100;
  let miniKey = '';
  const MINI_U = 2.2;
  const MINI_V = 1.55;

  /** Minimap projection fitted to the map: the 25x25 maps keep their original scale; larger maps shrink to fit. */
  function miniProjection(w, h) {
    const f = Math.min(1, 56 / (Math.max(w, h) * MINI_U), 82 / ((w + h) * MINI_V));
    const top = (100 - (w + h) * MINI_V * f) / 2;
    return {f, point: (x, y) => ({x: 60 + (x - y - (w - h) / 2) * MINI_U * f, y: top + (x + y) * MINI_V * f})};
  }

  function drawMinimap({save, world, player}) {
    const {w, h} = world.map.size;
    const entry = save.explored?.[world.map.id];
    const {f, point: mp} = miniProjection(w, h);
    const key = `${world.map.id}|${save.region}|${entry?.rev ?? 0}`;
    if (key !== miniKey) {
      miniKey = key;
      const layer = miniLayer.getContext('2d');
      layer.clearRect(0, 0, 120, 100);
      const tw = Math.max(1.2, 4 * f);
      const th = Math.max(1, 2.4 * f);
      for (const t of world.tiles) {
        if (!isRevealed(entry, w, h, t.x, t.y)) continue;
        const s = mp(t.x, t.y);
        layer.fillStyle = t.water ? '#70b6c3' : t.path ? '#e7d79e' : t.grass ? '#5e8549' : save.region === 2 ? '#aec7c7' : '#8caf6b';
        layer.fillRect(s.x - tw / 2, s.y - th / 2, tw, th);
      }
    }
    mini.clearRect(0, 0, 120, 100);
    mini.drawImage(miniLayer, 0, 0);
    for (const o of world.objects) {
      if (!['shrine', 'ranger', 'chest', 'gate'].includes(o.kind) || !companionRouteVisible(save, world.map.id, o)) continue;
      if (!isKnown(entry, o) && !(o.route && companionRouteDiscovered(save, world.map.id, o.route.id))) continue;
      if (o.kind === 'chest' && flagDone(save, o.flag)) continue;
      const s = mp(o.x, o.y);
      mini.fillStyle = o.kind === 'shrine' ? '#80dcff' : o.kind === 'chest' ? '#f6c25b' : '#eff3d5';
      mini.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    const s = mp(player.x, player.y);
    mini.fillStyle = '#e85d48';
    mini.beginPath();
    mini.arc(s.x, s.y, 2.7, 0, Math.PI * 2);
    mini.fill();
    mini.strokeStyle = '#fff4cc';
    mini.lineWidth = 1;
    mini.stroke();
  }

  return {
    drawWorld,
    drawMinimap,
    worldToScreen,
    context: ctx,
    miniContext: mini,
    get stats() {
      return {...stats};
    },
    get followerMotion() {
      return followerMotion ? {...followerMotion} : null;
    },
  };
}
