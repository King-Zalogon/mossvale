# Shared API inventory

This table is generated from `dist/src/**/*.js` by the existing module-boundary check. It lists the checked-in ES-module paths and their named exports; it is a navigation aid, not a promise that every export is stable. `npm run validate` fails when a module or export is added, removed, or renamed without refreshing the table. After an intentional API change, run `node scripts/check-boundaries.mjs --write-api-inventory`, review the diff, then run `npm run validate`.

## Canonical contracts and extension points

| Change area | Reuse or extend | Contract |
| --- | --- | --- |
| Save schema, migrations, serialization | `dist/src/save.js`; storage adapter in `dist/src/services/persistence.js` | [Save format](SAVE_FORMAT.md) |
| Seeded randomness | `dist/src/domain/rng.js`; inject its function into domain operations | [Architecture](ARCHITECTURE.md#state) |
| Sprite and map loading | `dist/src/services/loader.js` and `dist/src/services/maps.js` | [Assets](ASSETS.md), [map format](MAP_FORMAT.md) |
| Adventure content and pack validation | `dist/src/domain/pack.js`, `dist/src/domain/registries.js`, `dist/src/domain/adventure.js` | [Packs](PACKS.md), [content integration](CONTENT_INTEGRATION.md) |
| Map geometry and authored events | `dist/src/domain/mapdata.js`, `dist/src/domain/scenes.js`, `dist/src/domain/objectives.js`, `dist/src/domain/story.js` | [Map format](MAP_FORMAT.md), [objectives](OBJECTIVES.md), [story](STORY.md) |
| Game flow and player actions | `dist/src/controller.js`; rules stay in `dist/src/domain/` | [Architecture](ARCHITECTURE.md), [battle](BATTLE.md) |

Before adding a persistence codec, RNG, sprite loader, or map loader, check these modules and the live issue/claim links in [Agent start here](AGENT_START_HERE.md). Extend the owning API and its tests instead of creating a parallel implementation.

## Export and module inventory

<!-- BEGIN GENERATED MODULE INVENTORY -->
| Module | Layer | Named exports |
| --- | --- | --- |
| `build-config.js` | root | `PORTAL_RETURN_URL` |
| `character-preview.js` | root | — |
| `compatibility.js` | root | `ENGINE_VERSION`, `READABLE_SAVE_SCHEMAS`, `SAVE_SCHEMA_VERSION`, `SUPPORT`, `assessPackRequirements`, `checkLevel`, `classifySaveSchema` |
| `config.js` | root | `BASE_LEVEL`, `BENCH_SHARE`, `CATCH_UP_BONUS`, `CATCH_UP_GAP`, `ELEMENT_COST`, `ELEMENT_POWER`, `FOCUS_GAIN`, `FOCUS_MAX`, `FOCUS_START`, `FOLLOW_GAP`, `GRACE_AFTER_BATTLE`, `GRACE_ON_ARRIVAL`, `GUARD_FACTOR`, `MAX_LEVEL`, `MAX_MAP_SIZE`, `MAX_XP`, `MOVE_STEP`, `MOVE_UPGRADE_LEVEL`, `OBJECTIVE_MAX_TURNS`, `OBJECTIVE_REWARD_CAP`, `PARTY_SIZE`, `PLAYER_RADIUS`, `RELAY_DURATION`, `RELAY_ELEMENT_FACTOR`, `RELAY_FOCUS_COST`, `TILE_H`, `TILE_W`, `TYPE_ADVANTAGE`, `TYPE_DISADVANTAGE`, `UNSEEN_PREFERENCE`, `UPGRADED_ELEMENT_POWER`, `XP_PER_LEVEL`, `configurePackRules` |
| `controller.js` | root | `createController` |
| `creature-combat-preview.js` | root | — |
| `creature-follower-preview.js` | root | — |
| `creature-preview-resources.js` | root | `PREPARED_CREATURE_IDS`, `loadPreparedCreaturePreviews` |
| `data/assets.js` | data | `assets`, `spriteId` |
| `data/biomes.js` | data | `biomes` |
| `data/economy.js` | data | `CAPS`, `REST_FLOOR`, `REWARDS`, `SHOP`, `replaceEconomy` |
| `data/moves.js` | data | `moves` |
| `data/pack.js` | data | `PACK_ID`, `setPackId` |
| `data/regions.js` | data | `regions`, `replaceRegions` |
| `data/registry.js` | data | `configureRegistry` |
| `data/sounds.js` | data | `AMBIENCE`, `SFX`, `VOLUMES` |
| `data/species.js` | data | `replaceSpecies`, `species` |
| `data/tactics.js` | data | `BRACE_FACTOR`, `DEFAULT_PATTERN`, `GUARDIAN_HP_BONUS`, `HEAVY_FACTOR`, `INTENT_TEXT`, `TACTICS`, `planOf`, `replaceTactics` |
| `domain/adventure.js` | domain | `buildAdventure` |
| `domain/atlas.js` | domain | `STATES`, `buildAtlas`, `exitDirection`, `routeBetween` |
| `domain/battle.js` | domain | `POTION_HEAL`, `battleCheckpoint`, `captureChance`, `combatChoices`, `createBattle`, `encounterDistance`, `enemyAttack`, `enemyDamageRange`, `ensureHealthyCompanion`, `guardianForecast`, `guardianLevel`, `lastEnemyAction`, `nextEnemyAction`, `playerStrike`, `resolveCapture`, `resolveFaint`, `resolveLoss`, `resolveTurn`, `resolveWin`, `rollWild`, `throwOrb`, `usePotion`, `validateEncounterObjective` |
| `domain/clock.js` | domain | `createTestClock` |
| `domain/combat-trace.js` | domain | `COMBAT_TRACE_SCHEMA`, `COMBAT_TRACE_VERSION`, `createCombatTrace` |
| `domain/companion-routes.js` | domain | `approachedWithinRadius`, `availableCompanionRoutes`, `companionCanUseRoute`, `companionRouteDiscovered`, `companionRouteEventId`, `companionRouteVisible`, `validateCompanionRoutes` |
| `domain/composition.js` | domain | `compileComposition`, `createCompositionArtBrief`, `validateBodyPlan` |
| `domain/creature-behavior.js` | domain | `FIELD_BEHAVIORS`, `fieldBehavior`, `fieldObservation` |
| `domain/dialogue-choices.js` | domain | `availableDialogueChoices`, `selectDialogueChoice`, `validateDialogueChoices` |
| `domain/discovery.js` | domain | `CELL`, `MAX_SEEN`, `SECRET_RANGE`, `VISION`, `cellGrid`, `compass`, `decodeEntry`, `discover`, `discoveryNotice`, `encodeEntry`, `entryFor`, `exploredShare`, `isKnown`, `isRevealed`, `landmarkLabel`, `reveal`, `toHex` |
| `domain/economy.js` | domain | `buy`, `canBuy`, `claimChest`, `grant`, `restAtCamp` |
| `domain/events.js` | domain | `GAME_EVENT_SCHEMA`, `GAME_EVENT_VERSION`, `createEventLog` |
| `domain/exploration.js` | domain | `DIRECTIONS`, `FACING`, `FOLLOWER_FRAME_DISTANCE`, `RUN_SPEED`, `WALK_FRAME_DISTANCE`, `WALK_SPEED`, `directionPose`, `facing`, `followerFrame`, `followerPoint`, `movePlayer`, `movementFacing`, `playerFrame`, `playerSpritePose`, `pushTrail` |
| `domain/field-life.js` | domain | `bond`, `bondLevel`, `climates`, `createField`, `observe`, `restoreNotes`, `weatherAt` |
| `domain/hints.js` | domain | `hintKey`, `hintState`, `nextHint`, `validateHints` |
| `domain/inventory.js` | domain | `buyInventory`, `claimInventory`, `commitInventory`, `createInventory`, `deposit`, `gatherInventory`, `inventoryToSupplies`, `moveInventory`, `rollDrop`, `sellInventory`, `suppliesToInventory`, `syncInventorySupplies`, `useInventory`, `validateInventoryRules`, `withdraw` |
| `domain/mapdata.js` | domain | `LANDMARK_KINDS`, `MAP_FORMAT`, `MAX_CELLS`, `MAX_SIZE`, `TERRAIN`, `compileMap`, `validateMaps`, `walkableAt`, `zoneMatches` |
| `domain/objective-events.js` | domain | `applyObjectiveEvent`, `createObjectiveState`, `objectiveStageEventId`, `recordObjectiveEvent`, `restoreObjectiveState`, `validateObjectiveEvents`, `validateObjectiveState` |
| `domain/objectives.js` | domain | `OBJECTIVES_FORMAT`, `collectFlags`, `currentObjective`, `holds`, `pickLine`, `validateLines`, `validateObjectives` |
| `domain/pack.js` | domain | `PACK_FORMAT`, `milestonesOf`, `packFileEntries`, `validatePack`, `validatePackMetadata` |
| `domain/phase.js` | domain | `PHASES`, `transition` |
| `domain/prefabs.js` | domain | `expandMapPrefabs` |
| `domain/registries.js` | domain | `resolveRegistries`, `validateRegistries` |
| `domain/rng.js` | domain | `seededRng` |
| `domain/rules.js` | domain | `addToParty`, `addXP`, `awardXP`, `clampHealth`, `companion`, `effectiveness`, `elementPower`, `flagDone`, `healTeam`, `healthyParty`, `inParty`, `level`, `maxHP`, `moveName`, `moveUpgraded`, `normalizeParty`, `removeFromParty`, `reserve`, `setActive`, `setFlag`, `unlocked`, `xpProgress` |
| `domain/scene-path.js` | domain | `findScenePath` |
| `domain/scenes.js` | domain | `MAX_SCENE_ACTIONS`, `MAX_SCENE_EVENTS`, `SCENE_ACTIONS`, `applySceneActions`, `markSceneRun`, `sceneConditionHolds`, `sceneEventKey`, `sceneHasRun`, `validateSceneEvent`, `validateSceneGraph` |
| `domain/story.js` | domain | `HINT_EVENTS`, `MAX_HINTS`, `STORY_FORMAT`, `endingDue`, `markSeen`, `pendingHint`, `validateStory` |
| `domain/terrain-family.js` | domain | `bakeTerrainFamily`, `chooseTerrainVariant`, `resolveTerrainFamilyCell`, `serializeTerrainFamilyBake`, `terrainSeed`, `terrainVariant`, `validateTerrainFamilyFixture` |
| `domain/world.js` | domain | `INTERACTIVE_KINDS`, `buildWorld`, `isLand`, `isQuiet`, `isWalkable`, `nearestInteractive`, `nearestWalkable`, `objectsInBounds`, `rnd`, `spawnOf`, `terrainAt`, `tilesInBounds`, `triggersAt`, `zoneAt` |
| `guardian-combat-preview.js` | root | — |
| `input.js` | root | `direction`, `installInput`, `isMoving` |
| `main.js` | root | — |
| `map-editor.js` | root | — |
| `parrocket-preview.js` | root | — |
| `render/battle-art.js` | render | `guardianCombatSprite` |
| `render/chest-art.js` | render | `chestPairs`, `chestSprite` |
| `render/elemental-effects.js` | render | `drawElementalEffect`, `effectPose` |
| `render/sprites.js` | render | `drawCreature`, `drawCreatureAnimated`, `drawSprite`, `drawSpriteFrame`, `sprites` |
| `render/terrain.js` | render | `createTerrainPainter`, `mix`, `patchNoise`, `terrainColors` |
| `render/weather.js` | render | `paintWeather` |
| `render/world.js` | render | `createWorldRenderer` |
| `save.js` | root | `KEYS`, `LEGACY_PACK`, `VERSION`, `commitSaveTransaction`, `create`, `keysFor`, `packOf`, `readSaveItem`, `recoverSaveTransaction` |
| `services/account.js` | services | `createAccountClient` |
| `services/adventures.js` | services | `ADVENTURE_KEY`, `CATALOG_FORMAT`, `DEFAULT_CATALOG`, `chooseAdventure`, `describeProgress`, `parseCatalog`, `peekProgress`, `readSelection`, `relocateLegacyPacks`, `writeSelection` |
| `services/audio.js` | services | `createAudio` |
| `services/backup.js` | services | `BACKUP_FORMAT`, `BACKUP_KIND`, `MAX_BACKUP_BYTES`, `exportBackup`, `exportFileName`, `importSave`, `parseBackup`, `readBackupFile`, `readCheckpoint`, `restoreCheckpoint` |
| `services/loader.js` | services | `TIMEOUT_MS`, `loadAssets`, `loadImage`, `refreshMissingAssets` |
| `services/maps.js` | services | `PackCompatibilityError`, `PackIntegrityUnavailableError`, `fetchAdventure`, `fetchCatalog` |
| `services/persistence.js` | services | `createPersistence` |
| `services/profile.js` | services | `hasProgress`, `readArchive`, `restoreArchive`, `startOver`, `summarize` |
| `services/settings.js` | services | `DEFAULTS`, `MOTION`, `SETTINGS_KEY`, `TEXT_SIZES`, `VOLUME_STEPS`, `ZOOM_MAX`, `ZOOM_MIN`, `loadSettings`, `normalizeSettings`, `saveSettings` |
| `services/timeline.js` | services | `createTimeline` |
| `services/version.js` | services | `describeBuild`, `fetchBuild` |
| `ui/account.js` | ui | `createAccountMenus` |
| `ui/areamap.js` | ui | `createAreaMap` |
| `ui/atlas.js` | ui | `createAtlas`, `wrapLabel` |
| `ui/battle-fx.js` | ui | `TEAM_TRANSITIONS`, `burstMarkup`, `captureBeats`, `fxForEvent`, `hpPercent`, `levelUpFx`, `orbMarkup`, `popMarkup`, `rewardPops` |
| `ui/battle-view.js` | ui | `createBattleView` |
| `ui/dom.js` | ui | `$`, `downloadText`, `environmentalMessage`, `header`, `hideModal`, `openModal`, `setBackgroundInert`, `toast` |
| `ui/elemental-beats.js` | ui | `elementalBeats` |
| `ui/hud.js` | ui | `renderHud`, `renderObjectiveLines`, `renderRegion`, `renderSaveStatus` |
| `ui/menus.js` | ui | `createMenus` |
| `ui/speech.js` | ui | `createSpeech` |
| `ui/terrain-family-preview.js` | ui | `drawTerrainFamilyFixture` |
<!-- END GENERATED MODULE INVENTORY -->
