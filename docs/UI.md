# Interface, readability and accessibility

Issues [#33](https://github.com/King-Zalogon/mossvale/issues/33) and [#34](https://github.com/King-Zalogon/mossvale/issues/34). This is a personal-use target: practical, keyboard- and touch-friendly, no formal certification and no spatial screen-reader redesign of the world.

## What the interface does

- **Always-visible essentials.** The side panel shows the companion (level, HP, XP or MAX LEVEL), supplies, the current goal with its checklist, and the pin telling you where to go next ([OBJECTIVES.md](OBJECTIVES.md)). A prompt appears next to the landmark you can use (`E`). Journal entries show habitats; team cards show level, move and HP ([BATTLE.md](BATTLE.md), [ENCOUNTERS.md](ENCOUNTERS.md)).
- **Battle information is text.** The log is a polite live region; buttons say what they do and what they cost ("costs 1 Focus", "Take 65% less next hit"); the matchup line says strong/weak; Focus is shown as pips with a text label; a guardian's post-choice forecast gives turn timing, current-target damage range, Guard effect and configured counterplay. Nothing relies on colour or sound alone (HP has numbers, effectiveness has words).
- **Dialogs are real dialogs.** While a menu or battle is open, the page behind it is inert: Tab cannot leave the dialog and clicks cannot reach the world. Escape or the × closes it (a title screen asks for a choice, and a fight in progress only leaves by the leave button).
- **Stable re-rendering.** Battle rounds and menu views redraw their HTML; the dialog keeps its scroll position and keyboard focus on the same control (or the first usable button if that control is disabled for a moment). A temporarily shorter animation frame clamps to its bottom without erasing the requested reading position; scrolling away from that edge selects a new position. Dismissed or replaced dialogs ignore stale scheduled focus callbacks.
- **Keyboard everywhere.** WASD/arrows, Shift run, `E` interact, `M/J/Q` menus, `1–8` battle actions (the number printed on each action button), `Esc` menu/back, visible 2 px focus outlines. Touch has the eight-direction pad, Run and an interaction prompt, with controls at least 44 px on touch screens.
- **Motion.** The system "reduce motion" preference is honoured, and Settings → Motion → Calm forces it: CSS animations stop, the camera snaps instead of gliding and the arrival fade is skipped.
- **Text size.** Settings → Text size (Normal / Large / Larger) scales menus and side panels by 1.15× / 1.3×; the world is scaled with Zoom. The browser tests check that menus do not overflow a 390 px phone or a laptop at the largest size.
- **Contrast.** The colour tokens used for text pass 4.5:1 on the backgrounds they are used on (`tests/contrast.test.mjs`).

## Dynamic HTML audit

Audited for #443 at commit `1a42162` (branch `claude/443-api-hardening`). Searched `dist/`, `app/` and `components/` for `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `dangerouslySetInnerHTML`, `eval` and `new Function`.

Rule: untrusted data (feedback text, account email, server error messages, save or import data) reaches the DOM through `textContent` or DOM construction. Where a template string is unavoidable, every interpolated untrusted value goes through `esc()`.

Findings:

- `app/` and `components/`: no uses. No `eval`, `new Function` or `document.write` anywhere in the audited trees.
- `dist/src/ui/dom.js` (`m.innerHTML = content` in the modal renderer): the single sink for all menus. Callers build `content` from templates.
- `dist/src/ui/account.js`: the account email, the feedback draft and server error text are all wrapped in `esc()` before `insertAdjacentHTML` and the feedback form. No change needed.
- `dist/src/ui/atlas.js` (`#atlas-detail`): place names, trail text and node ids are wrapped in `esc()`.
- `dist/src/ui/menus.js`: adventure names, briefs and ids use `esc()`. Map, region and species names (for example `species[i].name`, `game.world.map.name` in `areamap.js`) are interpolated without `esc()`. They come from the same-origin adventure catalogue and pack JSON that ship with the site, not from players, so there is no user-controlled path today.
- Dev preview pages (`dist/chest-preview.html`, `dist/player-idle-review.html`, `dist/src/creature-combat-preview.js`, `dist/src/guardian-combat-preview.js`) set `innerHTML` from constant labels and species data. They are review tools and belong out of production (#448).

No sink was changed, so no test was added. If packs ever become player-supplied (import or upload), escape every pack-derived name in `menus.js` and `areamap.js` first and add a test that a `<img onerror>` name renders as text.

Still open from #443: an enforced Content-Security-Policy for `/game` and keeping dev pages out of production (see #448).

## Known limits

- The isometric world is Canvas-only; objectives and tips are mirrored as text, but there is no description of the map itself.
- Text size uses the CSS `zoom` property (Chrome, Edge, Safari, and Firefox 126+).
- Contrast is verified for the shared tokens, not for every one-off colour in the stylesheet.
- Nothing here has been tried on your actual devices yet; that is #35.

Fullscreen fills the available height on desktop, portrait and landscape viewports, including resize/orientation changes. The existing short-landscape footer and touch-control safe area remain in effect. `tests/quality-followup.browser.mjs` covers real Guard turns with keyboard/touch input, deliberate scroll changes, and viewport/fullscreen resizing. Emulation is technical evidence, not physical-device or owner visual acceptance.

The speech advance button has a dedicated column beside the prose. In constrained panels, readers can scroll the complete text while the advance button remains visible in its own column, without covering any text.
