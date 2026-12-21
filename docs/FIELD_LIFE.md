# Field life

Enable per biome in the pack index with `"fieldLife": {"meadow":"rain","badlands":"wind","snowy-forest":"snow","wetland":"mist"}`. Omitted biomes retain distance encounters. Unknown climates fail metadata validation. Journal and party extensions appear when the pack opts in.

- Weather builds and clears every 90 seconds of saved exploration time. A 360 second daylight cycle includes dusk. The existing ambience swells, and reduced motion removes particles. At peak weather new residents favor Water, Air, Ice and Mire respectively (double the normal weight). Dusk favors wary residents by 1.5. Unseen preference still applies.
- Up to 32 residents use authored encounter tiles outside quiet areas. They roam within two tiles, approach, retreat or defend home according to their field profile. Watch within two tiles, then walk within 0.78 in their zone to fight. Distance encounters remain for unpopulated zones. A new roll follows nine seconds of exploration after contact. Distant patches refresh on 45 second boundaries. Returning or reloading rebuilds positions.
- Open J to review the last visited habitat, observation counts, day and dusk tasks, and collection progress. Observing counts toward seen conditions. The same resident counts once per period until it changes period or respawns.
- Open Q to check the active friend's bond. Discover a landmark, win, or rest with an injured active friend. Each activity gives one stamp per map per species, capped at six. Two stamps give nearby secret hints within five tiles, four extend the radius to eight. Hints do not reveal secrets automatically or change locks.

Optional save field `fieldNotes` stores stable species IDs, up to 999 observations, periods, last map and unique activity/map stamps. Missing notes start empty. Unknown species and unvisited locations are filtered at load. Older versions can drop these optional notes. No new required progression flags.
