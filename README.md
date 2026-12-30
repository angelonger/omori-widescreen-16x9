# OMORI Widescreen 16:9 (854×480)

A true **16:9 widescreen** mod for the Steam version of **OMORI** using [OneLoader](https://github.com/rphsoftware/OneLoader).

Instead of stretching 4:3, it expands the rendered viewport horizontally from `640×480` to **`854×480`** (keeping native 480p vertical zoom 1:1) while centering all 4:3 UI, dialogue boxes, cutscenes, menus, and battles cleanly.

## Features
- **Edge-to-edge 16:9 maps**: tilemaps, parallaxes, weather, WebGL tone filters, fades, and camera center (`Game_Map` / `Game_Player`) expanded to `854×480`.
- **Fullscreen scaling**: fills 16:9 monitors (e.g., `1920×1080`) edge-to-edge without locking to 2× integer scale.
- **Windowed mode**: converts 4:3 NW.js window resize requests to 16:9 while keeping vertical height.
- **Title Screen**: centers the `OMORI` logo/lightbulb, anchors command hints flush top-right, and re-centers command buttons (including wider translated labels such as **OMORI [RUS]**).
- **Dialogue & cutscenes**:
  - Centers `Window_Message` (`608px` wide inside the `640×480` safe area).
  - Reparents `Window_NameBox` into `WindowLayer` so speaker names sit flush left above the message box.
  - Aligns `Window_MessageFaceBox` (`_faceBoxWindowContainer`) flush right with `Window_Message`.
  - Centers all `640×480` picture cutscenes (`_pictureContainer`) with a recursive `worldTransform` lock and sets `object-fit: contain` on `.webm` video cutscenes.
  - Fixes the **RPG Maker MV 1.6.1 `WindowLayer._maskWindow` bug** (`this.x` → `this.y`) that cuts holes into overlapping windows (e.g., `YES/NO` over `Window_Message`).
- **Battle UI**:
  - Reparents and scales `640×480` battlebacks onto `_baseSprite` (including extra `Sprite_ImprovedBattleback` layers inside `_battleField` such as `battleback_bs_fear_heights.png`) so they fill `0..854 × 0..480` cleanly with no vertical seam or right black bar.
  - Stretches full-screen `640×480` fear/something enemy overlays (`!battle_something*`, `!battle_fear*`) and screen overlay pictures (`dark_overlay`, `black_screen`, etc.) edge-to-edge.
  - Keeps `battle_run` escape animation at crisp native `640×480` resolution with dynamic lockstep black side bars synced to its zoom.
  - Scales all `bt_*` encounter transitions (`bt_faraway`, `bt_general`, `bt_serious`, `bt_blackspace`, `bt_planets`, etc.) and `humphrey_border` / `battle_transition_curtain` horizontally to `854px` while preserving their vertical slide animations.
  - Fixes screen-space (`position === 3`) battle animations: multi-tile effects (e.g. `SPIDER WEBS`, `BLAST MUSIC`, `ACS RELEASE ENERGY`) fill `0..854` seamlessly, single/dual projectiles (`REBOUND`, `CURVEBALL`, `SWING MACE`, `BREAD ROLL ALL`) target the corner party portraits accurately at crisp native proportions, and portrait-on-black skills (`CALM DOWN`, `FOCUS`, `PERSIST`, `OVERCOME`, `BROKEN ...`) stay unstretched inside pure black side bars.
  - Centers both `_helpWindow` and `_logWindow` at the top of the battle screen to eliminate overlapping/doubled description boxes.
  - Centers `_battleField` (enemies/effects) and `Sprite_StressBar` (Energy bar), keeps `WindowLayer` centered on victory/rewards (prevents reset to `x = 0`), and aligns enemy damage popups directly over enemies when attached to `Scene_Battle`.
  - Anchors the 4 party status boxes cleanly in the four corners and scales `Sprite_BattleLowHpOverlay` to full width.
- **Main Menu (Esc) & Sub-menus**: expands `WindowLayer` for wide command bars (so all buttons including **Options** remain visible), aligns `Window_Gold` flush right, centers party status cards, and cleanly sizes/positions **Skills** and **Equip** help/list windows (patching move animation targets directly so cancelling exits smoothly).
- **Game Over / Retry Screen**: scales the backdrop edge-to-edge, centers the retry question, and shifts the **YES / NO** retry buttons and custom cursor to match `854×480`.
- **Photo Album**: extends the `640×480` trees background seamlessly to `854×480` via `TilingSprite` (`origin.x = -107`) and keeps direct-attached dialogue windows centered every frame.
- **Video Cutscenes & CGs**:
  - Centers all `YSP_VideoPlayer` (`_videosContainer`) `640×480` `.webm` cutscenes and ending credits with black side bars so they never hug the left edge or reveal map edges underneath.
  - Frame-aware `4:3` CG pillarbox covering standard `640×480` CGs, tall scrolling CGs (e.g. `hero_introl` `640×835`), and spritesheet CGs (e.g. `eyes_open[5x4]`).
- **Shop, Hangman, Quests, Bestiary & Minigames**:
  - Centers `Scene_OmoriItemShop` (header, item list, gold, total, message box, shopkeeper, and speaker name box).
  - Centers `Scene_OmoBlackLetterMenu` (Hangman), `Scene_OmoriBlackLetterMap`, `Scene_OmoriQuest`, `Scene_OmoriBestiary`, and arcade minigames (`Scene_Snake`, `Scene_SpaceInvader`, `Scene_PetRocks`, `Scene_BlackJack`).
- **Narrow maps & lighting overlays**:
  - Zero-shift runtime `TiledTilemap` edge extension (without modifying map files, events, collisions, or saves) with per-map smart/clamp/pillarbox handling for narrow outdoor and indoor rooms (Church, Basil's Meadow, Deep Well, Secret Lake, Theater, Sweetheart's Castle, etc.).
  - Distinguishes true map-pinned (`isPinnedToMap()`) and parallax (`isParallax()`) pictures from screen-space overlays (`SW_Spotlight`, `SW_Ambience`, `SW_Thorns1/2`, `SW_Wide_Top/Bottom`) so spotlights, thorns fences, and widescreen bars sit in exact position.
  - Masks out-of-bounds parallax space below the tilemap/lighting layer so room edges stay clean without clipping overlays.
  - Scales `640×480` frames inside `lighting_overlay.png` spritesheets edge-to-edge and fixes ambience padding flicker (`320` → `427`) in Supermarket and Basil's House.
  - Centers narrow indoor rooms and handles `GALV_CamControl` (`camNorm=false`) scroll limits and `TDS` parallax picture offsets cleanly.
- **Save/Load screen**: centers `Window_OmoriFileCommand` and `Window_OmoriFileInformation`.

## Requirements
- **OMORI** (Steam)
- **[OneLoader](https://github.com/rphsoftware/OneLoader) v1.5** (v1.4+ required for automatic `package.json` patching)

## Installation
1. Install **OneLoader** into your OMORI game directory (`steamapps/common/OMORI/`).
2. Download `widescreen_16x9-1.2.7.zip` from the [Releases](../../releases) page (or copy the `widescreen_16x9/` folder from this repo) into:
   ```
   OMORI/www/mods/widescreen_16x9/
   ```
   (Verify `OMORI/www/mods/widescreen_16x9/mod.json` exists directly inside that folder.)
3. Launch OMORI through Steam. On the first launch, OneLoader automatically patches `OMORI/package.json` (`"window.width": 854`, backing up the original) and prompts you to restart once so the window starts directly in 16:9 before boot. You can toggle the mod anytime under **Options → Mods**.
   - *(Note: If you previously edited `OMORI/package.json` manually, revert `"width"` to `640` before launching so OneLoader backs up the original value.)*

## Uninstallation
- Disable **Widescreen 16:9 (854x480)** under **Options → Mods**, or delete `OMORI/www/mods/widescreen_16x9/`.
- On the next launch, OneLoader automatically restores `OMORI/package.json` from its backup and prompts you to restart once. (If you had manually edited `package.json` before installing, change `"width": 854` back to `"width": 640`.)

## Notes
- No copyrighted game assets, encrypted `.OMORI` files, or third-party translations are included in this repository.
- Tested with vanilla Steam OMORI v1.0.8, OneLoader v1.5, and OMORI [RUS] v2.0.0.
- Licensed under the [MIT License](LICENSE).