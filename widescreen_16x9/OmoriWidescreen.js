//=============================================================================
// OmoriWidescreen.js (OneLoader pre_window_onload mod)
// v1.5.15-exp (branch exp/map-edge-extension) — F3 triggers real battle party-wipe -> authentic GameOver Retry YES/NO + cursor centering & full retry dump
//
// HOTKEYS (F4 left untouched for fullscreen toggle!):
//   F1  -> Toggle clickable Debug Toolbox panel (ALL 17 bug spots!)
//   F2  -> Battle test: start SproutMole x1 (#5 transition) / escape (#4)
//   F3  -> Open Game Over / Death screen (#16)
//   F5  -> Cycle Photo Albums (DW 876 / FA 914 / BS 889) (#9)
//   F6  -> Open Escape Menu / cycle sub-menus (Item / Skill / Equip) (#3, #6)
//   F7  -> Full scene dump to OMORI\ws_debug.log
//   F8  -> Cycle all matched bug maps (#1,#7,#8,#11,#12,#13,#14,#15,Garden,WS)
//   F9  -> Return to original map/position
//   F10 -> AUTO-SWEEP all menus + albums + matched maps into ws_debug.log
//=============================================================================

(function() {
    'use strict';

    var TARGET_WIDTH  = 854;
    var TARGET_HEIGHT = 480;
    var SAFE_WIDTH    = 640;
    var SAFE_HEIGHT   = 480;
    var OFFSET_X      = Math.floor((TARGET_WIDTH - SAFE_WIDTH) / 2); // 107
    var TARGET_ASPECT = TARGET_WIDTH / TARGET_HEIGHT;
    var OLD_ASPECT    = SAFE_WIDTH / SAFE_HEIGHT;

    var OVERLAY_PIC_RE = /(black_screen|white_screen|red_screen|bs_black_screen|dark_overlay|white_overlay|lighting_overlay|perfect_overlay|fear_hands_effect|fear_spiders_effect|fear-water-spotlight|bs_mari_window_overlay|!battle_fear_of_dark|dark_road_path_gradient|photo_shadow|!red_space|fear_hair|vignette|shadow_overlay|dim_overlay|lighting|sunlight|moonlight|spotlight|fog|mist|haze|glow|aura|bloom|tint|shade|gradient|lens|ambient|atmosphere|rain|snow|dust|noise|static|glitch|dusk|sunset|dawn|darkness|blackout|flash|fade)/i;
    var LETTERBOX_RE   = /((black|white|red|dark)_?(bar|bars|border|strip|band)|letterbox|cinema|widescreen)/i;
    var FEAR_ENEMY_RE  = /!battle_(something|fear)/i;
    var INDOOR_MAP_RE  = /(house|home|room|interior|bedroom|living|kitchen|bathroom|memory|church|basil.*plea|stay for basil|photo frame|theater|theatre|stage|foyer|hall|castle|ballroom|shoe|dungeon|library|gallery|quarter)/i;

    // --- Persistent diagnostic logger (latest.log + OMORI\ws_debug.log) ---
    var _wsLogPath = null;
    var _wsFs = null;
    try {
        if (typeof require === 'function') {
            _wsFs = require('fs');
            var _path = require('path');
            var _base = (typeof process !== 'undefined' && process.cwd) ? process.cwd() : '.';
            if (_path.basename(_base).toLowerCase() === 'www') _base = _path.dirname(_base);
            _wsLogPath = _path.join(_base, 'ws_debug.log');
            _wsFs.appendFileSync(_wsLogPath, '\n\n===== SESSION v1.3.0-dbg ' + new Date().toISOString() + ' =====\n');
        }
    } catch (e) { _wsLogPath = null; _wsFs = null; }

    function logLine(text) {
        var line = '[WS_DBG] ' + text;
        try { if (typeof window._logLine === 'function') window._logLine(line); } catch (e) {}
        try {
            if (_wsFs && _wsLogPath) {
                _wsFs.appendFileSync(_wsLogPath, '[' + new Date().toTimeString().slice(0, 8) + '] ' + line + '\n');
            }
        } catch (e) {}
    }

    function showToast(msg, ms) {
        try {
            var el = document.getElementById('wsDebugToast');
            if (!el) {
                el = document.createElement('div');
                el.id = 'wsDebugToast';
                el.style.cssText = 'position:fixed;bottom:8px;left:8px;z-index:100001;background:rgba(0,0,0,0.88);color:#fff;font:12px monospace;padding:4px 8px;border:1px solid #fff;pointer-events:none;max-width:95vw;';
                document.body.appendChild(el);
            }
            el.textContent = msg;
            el.style.display = 'block';
            clearTimeout(el.__t);
            el.__t = setTimeout(function() { el.style.display = 'none'; }, ms || 2600);
        } catch (e) {}
    }

    function wtStr(o) {
        if (!o || !o.worldTransform) return 'noWT';
        return 'tx=' + Math.round(o.worldTransform.tx) + ',ty=' + Math.round(o.worldTransform.ty);
    }

    function describeObj(v) {
        if (!v || typeof v !== 'object') return String(v);
        var cn = (v.constructor && v.constructor.name) || typeof v;
        var s = '(' + cn + ') x=' + Math.round((v.x || 0) * 10) / 10 +
            ' y=' + Math.round((v.y || 0) * 10) / 10 +
            ' w=' + (v.width !== undefined ? Math.round(v.width) : '?') +
            ' h=' + (v.height !== undefined ? Math.round(v.height) : '?');
        if (v.visible !== undefined) s += ' v=' + (v.visible ? 1 : 0);
        if (v.openness !== undefined) s += ' o=' + v.openness;
        if (v.opacity !== undefined) s += ' op=' + Math.round(v.opacity);
        if (v.blendMode) s += ' bm=' + v.blendMode;
        if (v.bitmap) {
            var burl = '';
            try { if (v.bitmap._url) burl = ' url=' + decodeURIComponent(String(v.bitmap._url)).split('/').pop(); } catch (e) {}
            s += ' bmp=' + v.bitmap.width + 'x' + v.bitmap.height + burl;
        }
        if (v.scale && (v.scale.x !== 1 || v.scale.y !== 1)) s += ' sc=' + v.scale.x.toFixed(2) + 'x' + v.scale.y.toFixed(2);
        if (v.worldTransform) s += ' ' + wtStr(v);
        if (v.children && v.children.length) s += ' k=' + v.children.length;
        return s;
    }

    function dumpFullScene(reason) {
        try {
            var scene = SceneManager._scene;
            var cname = (scene && scene.constructor && scene.constructor.name) || 'null';
            var lines = ['=== ' + reason + ' scene=' + cname + ' ==='];
            if (typeof $gameMap !== 'undefined' && $gameMap && $gameMap._mapId) {
                var mid = $gameMap.mapId();
                var minfo = ($dataMapInfos && $dataMapInfos[mid]) ? $dataMapInfos[mid].name : '?';
                var pxy = $gamePlayer ? ($gamePlayer.x + ',' + $gamePlayer.y + ' scr=' + $gamePlayer.screenX() + ',' + $gamePlayer.screenY()) : '?';
                var tm = scene && scene._spriteset && scene._spriteset._tilemap;
                var px = scene && scene._spriteset && scene._spriteset._parallax;
                var pInfo = px ? ((scene._spriteset._parallaxName || '') + ' ox=' + Math.round(px.origin.x) + ' oy=' + Math.round(px.origin.y) + ' w=' + Math.round(px.width) + (px.bitmap ? ' bmp=' + px.bitmap.width + 'x' + px.bitmap.height : '')) : '?';
                lines.push('MAP id=' + mid + ' name="' + minfo + '" sz=' + $gameMap.width() + 'x' + $gameMap.height() +
                    ' tw=' + $gameMap.tileWidth() + ' loop=' + $gameMap.isLoopHorizontal() + '/' + $gameMap.isLoopVertical() +
                    ' center=' + isCenterRoomMap($gameMap) + ' disp=' + $gameMap.displayX().toFixed(2) + ',' + $gameMap.displayY().toFixed(2) +
                    ' pl=' + pxy + ' tm=' + (tm ? ('x=' + tm.x + ',ox=' + Math.round(tm.origin.x) + ',oy=' + Math.round(tm.origin.y)) : '?') +
                    ' px=' + pInfo);
                // Narrow map Tiled layer inspection (for exp/map-edge-extension)
                if ($gameMap.width() * $gameMap.tileWidth() < TARGET_WIDTH && tm) {
                    try {
                        var td = tm._tiledData || tm.tiledData || $gameMap._tiledData || ($gameMap.tiledData && $gameMap.tiledData());
                        if (!td && typeof DataManager !== 'undefined' && DataManager._tiledMapData) td = DataManager._tiledMapData;
                        var tmKeys = Object.keys(tm).filter(function(k) { return /tile|data|layer|width|height|map|margin/i.test(k); });
                        lines.push('  TTM_KEYS: ' + tmKeys.join(', '));
                        if (td && td.layers) {
                            var tw = td.width || $gameMap.width(), th = td.height || $gameMap.height();
                            lines.push('  TILED: ' + tw + 'x' + th + ' tw=' + td.tilewidth + ' layers=' + td.layers.length + ' tilesets=' + (td.tilesets ? td.tilesets.length : 0));
                            for (var li = 0; li < td.layers.length; li++) {
                                var ly = td.layers[li];
                                if (!ly) continue;
                                if (ly.type === 'tilelayer' && ly.data) {
                                    var counts = [0, 0, 0, 0, 0, 0];
                                    var cols = [0, 1, 2, tw - 3, tw - 2, tw - 1];
                                    for (var ry = 0; ry < th; ry++) {
                                        for (var ci = 0; ci < cols.length; ci++) {
                                            var cx = cols[ci];
                                            if (cx >= 0 && cx < tw && ly.data[ry * tw + cx] > 0) counts[ci]++;
                                        }
                                    }
                                    lines.push('    L[' + li + '] "' + ly.name + '" v=' + ly.visible + ' op=' + ly.opacity + ' edgeNz=[' + counts.join(',') + '] props=' + JSON.stringify(ly.properties || {}));
                                } else {
                                    lines.push('    L[' + li + '] "' + ly.name + '" type=' + ly.type + ' v=' + ly.visible);
                                }
                            }
                        } else {
                            lines.push('  TILED: <not found directly on tm/$gameMap>');
                        }
                    } catch (e) { lines.push('  TILED ERR: ' + e); }
                }
            }
            if (typeof $gameScreen !== 'undefined' && $gameScreen && $gameScreen._pictures) {
                var pics = [];
                for (var pi = 1; pi < $gameScreen._pictures.length; pi++) {
                    var pic = $gameScreen._pictures[pi];
                    if (pic && pic.name && pic.name()) {
                        pics.push('#' + pi + ':' + pic.name() + '@' + Math.round(pic.x()) + ',' + Math.round(pic.y()) + ' sc=' + pic.scaleX() + 'x' + pic.scaleY() + ' op=' + Math.round(pic.opacity()) + ' bm=' + pic.blendMode() + ' o=' + pic.origin());
                    }
                }
                if (pics.length) lines.push('PICS: ' + pics.join(' | '));
            }
            if (scene && scene.children) {
                for (var i = 0; i < scene.children.length; i++) {
                    var c = scene.children[i];
                    if (!c) continue;
                    var cn = (c.constructor && c.constructor.name) || '';
                    lines.push('  c[' + i + '] ' + describeObj(c));
                    if (cn === 'WindowLayer' && c.children) {
                        for (var j = 0; j < c.children.length; j++) {
                            var wc = c.children[j];
                            if (wc) lines.push('    wl[' + j + '] ' + describeObj(wc));
                        }
                    } else if (/OmoMainMenuPartyStatus|OmoriAlbum|OmoriPictureAlbum|Spriteset_Map|Spriteset_Battle|BattleIntro/i.test(cn) && c.children && c.children.length <= 25) {
                        for (var m = 0; m < c.children.length; m++) {
                            if (c.children[m]) lines.push('    sub[' + m + '] ' + describeObj(c.children[m]));
                        }
                    }
                }
            }
            function scanPics(node, pth) {
                if (!node || !node.children) return;
                for (var si = 0; si < node.children.length; si++) {
                    var ch = node.children[si];
                    if (!ch) continue;
                    if (typeof Sprite_Picture !== 'undefined' && ch instanceof Sprite_Picture) {
                        var pc = ch.picture && ch.picture();
                        if (pc && pc.name && pc.name()) {
                            lines.push('  ACT_PIC ' + pth + '[' + si + '] #' + (ch._pictureId || '?') + ' "' + pc.name() + '" ' + describeObj(ch) + ' p.x=' + (ch.parent ? Math.round(ch.parent.x || 0) : '?'));
                        }
                    } else if (ch.children && ch.children.length) {
                        scanPics(ch, pth + '[' + si + ']');
                    }
                }
            }
            if (scene) scanPics(scene, 'S');
            logLine('\n' + lines.join('\n'));
        } catch (e) {
            logLine('DUMP ERR: ' + e);
        }
    }

    var _catalogLogged = false;
    function dumpFullCatalog() {
        if (_catalogLogged) return;
        _catalogLogged = true;
        try {
            var allMaps = [];
            if (typeof $dataMapInfos !== 'undefined' && $dataMapInfos) {
                for (var i = 1; i < $dataMapInfos.length; i++) {
                    var m = $dataMapInfos[i];
                    if (m && m.name && m.name.trim()) allMaps.push(i + ':' + m.name.trim());
                }
            }
            logLine('ALL_MAPS(' + allMaps.length + '): ' + allMaps.join(' | '));
            var scKeys = Object.keys(window).filter(function(k) { return /^(Scene_|Window_).*(Menu|Item|Skill|Equip|Status|Gameover|GameOver|Death|PhotoAlbum|Album)/i.test(k); });
            logLine('MENU_GO_CLASSES: ' + scKeys.join(', '));
            function lf(name, fn) {
                try {
                    if (typeof fn === 'function') logLine('FN ' + name + ': ' + fn.toString().replace(/\s+/g, ' ').slice(0, 600));
                    else logLine('FN ' + name + ': <missing>');
                } catch (e) {}
            }
            lf('Scene_Map.startEncounter', Scene_Map.prototype.startEncounterEffect);
            lf('Scene_Map.updateEncounter', Scene_Map.prototype.updateEncounterEffect);
            if (typeof BattleManager !== 'undefined') lf('BM.processEscape', BattleManager.processEscape);
            if (typeof Scene_Gameover !== 'undefined') {
                lf('Scene_Gameover.create', Scene_Gameover.prototype.create);
                lf('Scene_Gameover.createBg', Scene_Gameover.prototype.createBackground);
                lf('Scene_Gameover.createRetry', Scene_Gameover.prototype.createRetryWindows);
                if (Scene_Gameover.prototype.createRetryWindows) {
                    logLine('FULL GO.createRetry: ' + Scene_Gameover.prototype.createRetryWindows.toString().replace(/\s+/g, ' '));
                }
                if (Scene_Gameover.prototype.update) {
                    logLine('FULL GO.update: ' + Scene_Gameover.prototype.update.toString().replace(/\s+/g, ' ').slice(0, 1200));
                }
            }
            if (typeof Scene_OmoriPhotoAlbum !== 'undefined') {
                lf('PhotoAlbum.createLegend', Scene_OmoriPhotoAlbum.prototype.createLegendWindow);
                lf('PhotoAlbum.createViewing', Scene_OmoriPhotoAlbum.prototype.createViewingSprites);
                lf('PhotoAlbum.createPicAlbum', Scene_OmoriPhotoAlbum.prototype.createPictureAlbum);
            }
            if (typeof Scene_OmoMenuItem !== 'undefined') {
                lf('OmoMenuItem.create', Scene_OmoMenuItem.prototype.create);
            }
            if (typeof Scene_OmoMenuSkill !== 'undefined') {
                lf('OmoMenuSkill.create', Scene_OmoMenuSkill.prototype.create);
            }
            if (typeof Window_OmoMenuHelp !== 'undefined') {
                lf('WinOmoMenuHelp.init', Window_OmoMenuHelp.prototype.initialize);
            }
            if (typeof Sprite_BattleIntroContainer !== 'undefined') {
                lf('BattleIntro.init', Sprite_BattleIntroContainer.prototype.initialize);
            }
            if (typeof Scene_Battle !== 'undefined') {
                lf('Scene_Battle.start', Scene_Battle.prototype.start);
                lf('Scene_Battle.terminate', Scene_Battle.prototype.terminate);
            }
            if (typeof Scene_Map !== 'undefined') {
                lf('Scene_Map.startFadeOut', Scene_Map.prototype.startFadeOut);
                lf('Scene_Map.createFadeSprite', Scene_Map.prototype.createFadeSprite);
            }
            if (typeof BattleManager !== 'undefined') {
                lf('BM.endBattle', BattleManager.endBattle);
                lf('BM.processAbort', BattleManager.processAbort);
            }
            // --- Camera / Tilemap / Galv inspection (for disp=0.51,3.32 & tm.x=107 bugs) ---
            try {
                var camGlobals = Object.keys(window).filter(function(k) { return /Galv|Cam|YED|Tiled|Parallax|Fog/i.test(k); });
                logLine('CAM_GLOBALS: ' + camGlobals.join(', '));
                if (typeof Galv !== 'undefined' && Galv) {
                    logLine('GALV_KEYS: ' + Object.keys(Galv).join(', '));
                    if (Galv.CC) {
                        logLine('GALV_CC: ' + JSON.stringify(Object.keys(Galv.CC)));
                        logLine('GALV_CC.size: ' + JSON.stringify(Galv.CC.size));
                        lf('Galv.CC.Game_Map_updateScroll', Galv.CC.Game_Map_updateScroll);
                        lf('Galv.CC.Game_Player_center', Galv.CC.Game_Player_center);
                        lf('Galv.CC.Game_Player_updateScroll', Galv.CC.Game_Player_updateScroll);
                        lf('Galv.CC.Scene_Map_onMapLoaded', Galv.CC.Scene_Map_onMapLoaded);
                        lf('Galv.CC.Game_Map_setup', Galv.CC.Game_Map_setup);
                    }
                }
                try {
                    if (typeof $dataCommonEvents !== 'undefined' && $dataCommonEvents && $dataCommonEvents[87]) {
                        logLine('CE87 name="' + $dataCommonEvents[87].name + '" cmds=' + JSON.stringify($dataCommonEvents[87].list.slice(0, 60)));
                    }
                } catch (e) {}
                // Full untruncated dumps of LightAmbience, ScenePA.createViewingSprites, PicAlbum.refreshPage
                try {
                    if (Spriteset_Map.prototype.updateLightAmbienceOverlay) {
                        logLine('FULL SS_Map.updateLightAmb: ' + Spriteset_Map.prototype.updateLightAmbienceOverlay.toString().replace(/\s+/g, ' '));
                    }
                    if (typeof Scene_OmoriPhotoAlbum !== 'undefined' && Scene_OmoriPhotoAlbum.prototype.createViewingSprites) {
                        var cv = Scene_OmoriPhotoAlbum.prototype.createViewingSprites.toString().replace(/\s+/g, ' ');
                        logLine('FULL ScenePA.createViewing[tail]: ' + cv.slice(1200));
                    }
                    if (typeof _TDS_ !== 'undefined' && _TDS_.OmoriBASE && _TDS_.OmoriBASE.Game_Map_updateScroll) {
                        logLine('TDS_Map_updateScroll: ' + _TDS_.OmoriBASE.Game_Map_updateScroll.toString().replace(/\s+/g, ' '));
                    }
                    if (typeof Game_Map !== 'undefined' && Game_Map.prototype.updateLerpScrolling) {
                        logLine('Map_updateLerpScrolling: ' + Game_Map.prototype.updateLerpScrolling.toString().replace(/\s+/g, ' '));
                    }
                    if (typeof Game_Picture !== 'undefined') {
                        logLine('GamePic.proto: ' + Object.getOwnPropertyNames(Game_Picture.prototype).join(', '));
                    }
                    // --- YED_Tiled / TiledTilemap inspector for zero-shift edge extension ---
                    lf('SS_Map.createTilemap', Spriteset_Map.prototype.createTilemap);
                    lf('SS_Map.loadTileset', Spriteset_Map.prototype.loadTileset);
                    lf('SS_Map.updateTilemap', Spriteset_Map.prototype.updateTilemap);
                    if (typeof YED !== 'undefined' && YED.Tiled) {
                        logLine('YED.Tiled keys: ' + Object.keys(YED.Tiled).join(', '));
                    }
                    if (typeof TiledTilemap !== 'undefined') {
                        var ttmKeys = Object.getOwnPropertyNames(TiledTilemap.prototype);
                        logLine('TTM.proto: ' + ttmKeys.join(', '));
                        ttmKeys.forEach(function(k) {
                            if (/init|create|setup|layer|build|refresh|update|paint|draw|origin|data|tile|z|sort/i.test(k)) {
                                lf('TTM.' + k, TiledTilemap.prototype[k]);
                            }
                        });
                    }
                    if (typeof Tilemap !== 'undefined') {
                        logLine('GameMap.tiledKeys: ' + Object.keys($gameMap || {}).filter(function(k) { return /tile|yed|layer|map/i.test(k); }).join(', '));
                    }
                } catch (e) {}
                lf('SS_Map.updateLightAmb', Spriteset_Map.prototype.updateLightAmbienceOverlay);
                lf('SS_Map.createLightAmb', Spriteset_Map.prototype.createLightAmbienceOverlay);
                // Escape Common Event 997 (#4!)
                try {
                    if (typeof $dataCommonEvents !== 'undefined' && $dataCommonEvents && $dataCommonEvents[997]) {
                        var ce = $dataCommonEvents[997];
                        logLine('CE997 name="' + ce.name + '" cmds=' + JSON.stringify(ce.list.slice(0, 60)));
                    } else {
                        logLine('CE997: <missing>');
                    }
                } catch (e) { logLine('CE997 ERR: ' + e); }
                try {
                    if (typeof $dataCommonEvents !== 'undefined' && $dataCommonEvents) {
                        var ceHits = [];
                        for (var ci = 1; ci < $dataCommonEvents.length; ci++) {
                            var cm = $dataCommonEvents[ci];
                            if (cm && cm.name && /(escape|battle|trans|intro|letterbox|cinema|fade|curtain|black)/i.test(cm.name)) {
                                ceHits.push(ci + ':' + cm.name);
                            }
                        }
                        logLine('CE_HITS: ' + ceHits.join(' | '));
                    }
                } catch (e) {}
                // Photo Album full methods (#9 Faraway captions!)
                if (typeof Scene_OmoMenuBase !== 'undefined') {
                    var smbKeys = Object.getOwnPropertyNames(Scene_OmoMenuBase.prototype);
                    logLine('OmoMenuBase.proto: ' + smbKeys.join(', '));
                    smbKeys.forEach(function(k) {
                        if (/help|info|queue|wait|show|hide|move/i.test(k)) {
                            lf('MenuBase.' + k, Scene_OmoMenuBase.prototype[k]);
                        }
                    });
                }
                if (typeof Scene_OmoMenuSkill !== 'undefined') {
                    var skKeys = Object.getOwnPropertyNames(Scene_OmoMenuSkill.prototype);
                    logLine('OmoMenuSkill.proto: ' + skKeys.join(', '));
                    skKeys.forEach(function(k) {
                        if (/help|cancel|ok|list|update|show|hide|move|pop|exit/i.test(k)) {
                            lf('Skill.' + k, Scene_OmoMenuSkill.prototype[k]);
                        }
                    });
                }
                if (typeof Scene_OmoriPhotoAlbum !== 'undefined') {
                    var spaKeys = Object.getOwnPropertyNames(Scene_OmoriPhotoAlbum.prototype);
                    logLine('ScenePhotoAlbum.proto: ' + spaKeys.join(', '));
                    spaKeys.forEach(function(k) {
                        if (/create|title|caption|text|name|legend|pic|view|album|list|position|refresh/i.test(k)) {
                            lf('ScenePA.' + k, Scene_OmoriPhotoAlbum.prototype[k]);
                        }
                    });
                }
                if (typeof Sprite_OmoriAlbumBigPicture !== 'undefined') {
                    var sbpKeys = Object.getOwnPropertyNames(Sprite_OmoriAlbumBigPicture.prototype);
                    logLine('BigPic.proto: ' + sbpKeys.join(', '));
                    sbpKeys.forEach(function(k) { lf('BigPic.' + k, Sprite_OmoriAlbumBigPicture.prototype[k]); });
                }
                // Battle intro/transition & ImprovedBattleback (#5 + Something seam!)
                if (typeof Scene_Battle !== 'undefined') {
                    lf('Battle._defaultStart', Scene_Battle.prototype._defaultStart);
                    lf('Battle.create', Scene_Battle.prototype.create);
                }
                if (typeof Sprite_ImprovedBattleback !== 'undefined') {
                    lf('ImpBB.setup', Sprite_ImprovedBattleback.prototype.setup);
                    lf('ImpBB.update', Sprite_ImprovedBattleback.prototype.update);
                    lf('ImpBB.adjustPosition', Sprite_ImprovedBattleback.prototype.adjustPosition);
                }
            } catch (e) { logLine('GALV ERR: ' + e); }
            lf('Player.center', Game_Player.prototype.center);
            lf('Player.centerX', Game_Player.prototype.centerX);
            lf('Player.centerY', Game_Player.prototype.centerY);
            lf('Player.updateScroll', Game_Player.prototype.updateScroll);
            lf('Map.setDisplayPos', Game_Map.prototype.setDisplayPos);
            lf('Map.updateScroll', Game_Map.prototype.updateScroll);
            lf('Map.scrolledX', Game_Map.prototype.scrolledX);
            lf('Map.screenTileX', Game_Map.prototype.screenTileX);
            lf('Spriteset_Map.updateTilemap', Spriteset_Map.prototype.updateTilemap);
            lf('Spriteset_Map.updateParallax', Spriteset_Map.prototype.updateParallax);
            lf('Spriteset_Map.update', Spriteset_Map.prototype.update);
            // --- Album #9 caption/title inspection ---
            if (typeof Sprite_OmoriPictureAlbum !== 'undefined') {
                var paKeys = Object.getOwnPropertyNames(Sprite_OmoriPictureAlbum.prototype);
                logLine('PicAlbum.proto: ' + paKeys.join(', '));
                paKeys.forEach(function(k) {
                    if (/title|caption|text|name|draw|refresh|page|create|update|desc|label/i.test(k)) {
                        lf('PicAlbum.' + k, Sprite_OmoriPictureAlbum.prototype[k]);
                    }
                });
            }
            if (typeof Window_OmoriPictureList !== 'undefined') {
                var plKeys = Object.getOwnPropertyNames(Window_OmoriPictureList.prototype);
                logLine('PicList.proto: ' + plKeys.join(', '));
                plKeys.forEach(function(k) {
                    if (/title|caption|text|name|draw|refresh|item|width|rect|init/i.test(k)) {
                        lf('PicList.' + k, Window_OmoriPictureList.prototype[k]);
                    }
                });
            }
            // --- Menu #3/#6 inspection ---
            if (typeof Scene_OmoMenuItem !== 'undefined') {
                lf('Item.createHelp', Scene_OmoMenuItem.prototype.createHelpWindow);
                lf('Item.createCategory', Scene_OmoMenuItem.prototype.createCategoryWindow);
                lf('Item.createStatus', Scene_OmoMenuItem.prototype.createStatusWindows);
                lf('Item.createItemList', Scene_OmoMenuItem.prototype.createItemListWindow);
            }
            if (typeof Scene_OmoMenuSkill !== 'undefined') {
                lf('Skill.createHelp', Scene_OmoMenuSkill.prototype.createHelpWindow);
                lf('Skill.createEquip', Scene_OmoMenuSkill.prototype.createActorSkillEquipWindow);
                lf('Skill.createList', Scene_OmoMenuSkill.prototype.createActorSkillListWindow);
            }
            if (typeof Scene_Menu !== 'undefined') {
                lf('Menu.createStatus', Scene_Menu.prototype.createStatusWindow);
                lf('Menu.onPersonalOk', Scene_Menu.prototype.onPersonalOk);
            }
            // --- Battle transition/escape #4/#5 inspection ---
            if (typeof Scene_Battle !== 'undefined') {
                lf('Battle.startFadeIn', Scene_Battle.prototype.startFadeIn);
                lf('Battle.startFadeOut', Scene_Battle.prototype.startFadeOut);
                lf('Battle.createFade', Scene_Battle.prototype.createFadeSprite);
                lf('Battle.createBg', Scene_Battle.prototype.createDisplayObjects);
            }
            if (typeof Spriteset_Battle !== 'undefined') {
                lf('SS_Battle.createBB', Spriteset_Battle.prototype.createBattleback);
                lf('SS_Battle.update', Spriteset_Battle.prototype.update);
            }
            // --- Print exact current Graphics/SceneManager dims ---
            logLine('DIMS: G=' + Graphics.width + 'x' + Graphics.height + ' box=' + Graphics.boxWidth + 'x' + Graphics.boxHeight +
                ' SM=' + SceneManager._screenWidth + 'x' + SceneManager._screenHeight + ' box=' + SceneManager._boxWidth + 'x' + SceneManager._boxHeight);
        } catch (e) { logLine('CAT ERR: ' + e); }
    }

    // --- Core transform & dimension helpers ---
    function shiftWorldTransformX(node, dx) {
        if (!node || !dx) return;
        if (node.worldTransform) node.worldTransform.tx += dx;
        if (node.children) {
            for (var i = 0; i < node.children.length; i++) shiftWorldTransformX(node.children[i], dx);
        }
    }

    function lockContainerOffset(c, offsetX) {
        if (!c) return;
        c.x = offsetX;
        c.y = 0;
        if (c.position) { c.position.x = offsetX; c.position.y = 0; }
        if (c.__wsLocked) return;
        c.__wsLocked = true;
        if (typeof c.setFrame === 'function') c.setFrame(0, 0, TARGET_WIDTH, TARGET_HEIGHT);
        var origUT = c.updateTransform;
        c.updateTransform = function() {
            this.x = offsetX;
            this.y = 0;
            if (this.position) { this.position.x = offsetX; this.position.y = 0; }
            var ret = origUT ? origUT.apply(this, arguments) : undefined;
            if (this.worldTransform) {
                var parentTx = (this.parent && this.parent.worldTransform) ? this.parent.worldTransform.tx : 0;
                var diff = (parentTx + offsetX) - this.worldTransform.tx;
                if (Math.abs(diff) > 20) shiftWorldTransformX(this, diff);
            }
            return ret;
        };
    }

    function enforceDimensions() {
        SceneManager._screenWidth  = TARGET_WIDTH;
        SceneManager._screenHeight = TARGET_HEIGHT;
        SceneManager._boxWidth     = SAFE_WIDTH;
        SceneManager._boxHeight    = SAFE_HEIGHT;
        if (typeof Yanfly !== 'undefined' && Yanfly.Param) {
            Yanfly.Param.ScreenWidth  = TARGET_WIDTH;
            Yanfly.Param.ScreenHeight = TARGET_HEIGHT;
        }
    }

    function isNwFullscreen() {
        try {
            if (Graphics._isFullScreen && Graphics._isFullScreen()) return true;
            if (Utils.isNwjs()) {
                var nwWin = require('nw.gui').Window.get();
                if (nwWin && nwWin.isFullscreen) return true;
            }
        } catch (e) {}
        return false;
    }

    function patchNwWindow(win) {
        if (!win || win.__omoriWidescreenResizePatched || typeof win.resizeTo !== 'function') return;
        win.__omoriWidescreenResizePatched = true;
        var origResizeTo = win.resizeTo.bind(win);
        win.resizeTo = function(w, h) {
            if (!isNwFullscreen() && typeof w === 'number' && typeof h === 'number' && w > 0 && h > 0) {
                var dw = win.width - window.innerWidth;
                var dh = win.height - window.innerHeight;
                if (dw < 0 || dw > 120) dw = 0;
                if (dh < 0 || dh > 120) dh = 0;
                var innerW = w - dw, innerH = h - dh;
                if (innerH > 0 && Math.abs((innerW / innerH) - OLD_ASPECT) < 0.08) {
                    w = Math.round(innerH * TARGET_ASPECT) + dw;
                }
            }
            return origResizeTo(w, h);
        };
    }

    function ensureWidescreenWindow() {
        if (!Utils.isNwjs()) return;
        try {
            var win = require('nw.gui').Window.get();
            if (!win) return;
            patchNwWindow(win);
            if (isNwFullscreen()) {
                if (typeof Graphics._updateAllElements === 'function') Graphics._updateAllElements();
                return;
            }
            var iw = window.innerWidth, ih = window.innerHeight;
            if (ih > 0 && Math.abs((iw / ih) - OLD_ASPECT) < 0.08) {
                var dw = win.width - iw, dh = win.height - ih;
                if (dw < 0 || dw > 120) dw = 0;
                if (dh < 0 || dh > 120) dh = 0;
                win.resizeTo(Math.round(ih * TARGET_ASPECT) + dw, ih + dh);
                if (typeof win.setPosition === 'function') win.setPosition('center');
            }
            if (typeof Graphics._updateAllElements === 'function') Graphics._updateAllElements();
        } catch (e) {}
    }

    enforceDimensions();

    var _Graphics_initialize = Graphics.initialize;
    Graphics.initialize = function(width, height, type) {
        return _Graphics_initialize.call(this, TARGET_WIDTH, TARGET_HEIGHT, type);
    };

    var _Graphics_updateVideo = Graphics._updateVideo;
    Graphics._updateVideo = function() {
        _Graphics_updateVideo.call(this);
        if (this._video && this._video.style) this._video.style.objectFit = 'contain';
    };

    var _SceneManager_initGraphics = SceneManager.initGraphics;
    SceneManager.initGraphics = function() {
        enforceDimensions();
        _SceneManager_initGraphics.call(this);
        if (Graphics.width !== TARGET_WIDTH) Graphics._width = TARGET_WIDTH;
        if (Graphics.height !== TARGET_HEIGHT) Graphics._height = TARGET_HEIGHT;
        Graphics.boxWidth = SAFE_WIDTH;
        Graphics.boxHeight = SAFE_HEIGHT;
        Graphics._updateAllElements();
    };

    var _Graphics_updateRealScale = Graphics._updateRealScale;
    Graphics._updateRealScale = function() {
        _Graphics_updateRealScale.call(this);
        if (isNwFullscreen() && this._width > 0 && this._height > 0) {
            this._realScale = Math.min(window.innerWidth / this._width, window.innerHeight / this._height);
        }
    };

    var _SceneManager_initNwjs = SceneManager.initNwjs;
    SceneManager.initNwjs = function() {
        _SceneManager_initNwjs.call(this);
        if (Utils.isNwjs()) { try { patchNwWindow(require('nw.gui').Window.get()); } catch (e) {} }
    };

    var _Scene_Boot_start = Scene_Boot.prototype.start;
    Scene_Boot.prototype.start = function() {
        _Scene_Boot_start.call(this);
        enforceDimensions();
        patchOmoSkillEquipWidths();
        ensureWidescreenWindow();
    };

    WindowLayer.prototype._maskWindow = function(win, shift) {
        this._windowMask._currentBounds = null;
        this._windowMask.boundsDirty = true;
        var rect = this._windowRect;
        rect.x = this.x + shift.x + win.x;
        rect.y = this.y + shift.y + win.y + win.height / 2 * (1 - win._openness / 255);
        rect.width = win.width;
        rect.height = win.height * win._openness / 255;
    };

    Game_Map.prototype.screenTileX = function() { return Graphics.width / this.tileWidth(); };
    Game_Map.prototype.screenTileY = function() { return Graphics.height / this.tileHeight(); };
    Game_Player.prototype.centerX = function() { return (Graphics.width / $gameMap.tileWidth() - 1) / 2.0; };
    Game_Player.prototype.centerY = function() { return (Graphics.height / $gameMap.tileHeight() - 1) / 2.0; };

    function isCenterRoomMap(map) {
        if (!map || !map._mapId) return false;
        if (map.isLoopHorizontal && map.isLoopHorizontal()) return false;
        if (map.width() < map.screenTileX()) return true;
        var info = (typeof $dataMapInfos !== 'undefined' && $dataMapInfos) ? $dataMapInfos[map._mapId] : null;
        if (!info || !info.name) return false;
        // Outdoor memory maps wider than 854px (e.g. 384 MEMORY - SECRET LAKE = 31x44) should fill 0..854 with zero black bars!
        if (/(secret lake|beach|rainy)/i.test(info.name)) return false;
        return INDOOR_MAP_RE.test(info.name);
    }

    var _Game_Map_setDisplayPos = Game_Map.prototype.setDisplayPos;
    Game_Map.prototype.setDisplayPos = function(x, y) {
        _Game_Map_setDisplayPos.call(this, x, y);
        if (!this.isLoopHorizontal()) {
            if (this.width() < this.screenTileX()) {
                this._displayX = (this.width() - this.screenTileX()) / 2;
                this._parallaxX = this._displayX;
            } else if (isCenterRoomMap(this)) {
                var halfExtra = (this.screenTileX() - SAFE_WIDTH / this.tileWidth()) / 2;
                this._displayX = x.clamp(-halfExtra, this.width() - this.screenTileX() + halfExtra);
                this._parallaxX = this._displayX;
            }
        }
        if (!this.isLoopVertical() && this.height() < this.screenTileY()) {
            this._displayY = (this.height() - this.screenTileY()) / 2;
            this._parallaxY = this._displayY;
        }
    };

    var _Game_Map_scrollLeft = Game_Map.prototype.scrollLeft;
    Game_Map.prototype.scrollLeft = function(distance) {
        if (!this.isLoopHorizontal() && this.width() >= this.screenTileX() && isCenterRoomMap(this)) {
            var halfExtra = (this.screenTileX() - SAFE_WIDTH / this.tileWidth()) / 2;
            var lastX = this._displayX;
            this._displayX = Math.max(this._displayX - distance, -halfExtra);
            this._parallaxX += this._displayX - lastX;
            return;
        }
        _Game_Map_scrollLeft.call(this, distance);
    };

    var _Game_Map_scrollRight = Game_Map.prototype.scrollRight;
    Game_Map.prototype.scrollRight = function(distance) {
        if (!this.isLoopHorizontal() && this.width() >= this.screenTileX() && isCenterRoomMap(this)) {
            var halfExtra = (this.screenTileX() - SAFE_WIDTH / this.tileWidth()) / 2;
            var lastX = this._displayX;
            this._displayX = Math.min(this._displayX + distance, this.width() - this.screenTileX() + halfExtra);
            this._parallaxX += this._displayX - lastX;
            return;
        }
        _Game_Map_scrollRight.call(this, distance);
    };

    // Fix #12/#13/#14/#15 & White Space #2: when GALV_CamControl sets camNorm=false (triggered by map 314 PLAYERS ROOM),
    // it drives _displayX toward 4:3 center (320px) instead of 16:9 center (427px = +3.34375 tiles).
    // Guard camTarget.screenX in case camTarget points to an unloaded/erased event during map transfer!
    var _Game_Map_updateScroll = Game_Map.prototype.updateScroll;
    Game_Map.prototype.updateScroll = function() {
        if (this.camNorm === false) {
            if (!this.camTarget || typeof this.camTarget.screenX !== 'function') {
                this.camTarget = (typeof $gamePlayer !== 'undefined') ? $gamePlayer : null;
                this.camNorm = true;
            } else if (!this.isScrolling()) {
                var halfExtra = OFFSET_X / this.tileWidth(); // 107 / 32 = 3.34375 tiles
                var prevDispX = this._displayX;
                this._displayX += halfExtra;
                try {
                    _Game_Map_updateScroll.call(this);
                } catch (e) {
                    this.camNorm = true;
                    this.camTarget = (typeof $gamePlayer !== 'undefined') ? $gamePlayer : null;
                }
                this._displayX -= halfExtra;
                if (!this.isLoopHorizontal()) {
                    if (this.width() < this.screenTileX()) {
                        this._displayX = (this.width() - this.screenTileX()) / 2;
                    } else if (isCenterRoomMap(this)) {
                        this._displayX = this._displayX.clamp(-halfExtra, this.width() - this.screenTileX() + halfExtra);
                    } else {
                        this._displayX = this._displayX.clamp(0, this.width() - this.screenTileX());
                    }
                }
                this._parallaxX += (this._displayX - prevDispX);
                return;
            }
        }
        try { _Game_Map_updateScroll.call(this); } catch (e) {}
    };

    var _Spriteset_Map_updateTilemap = Spriteset_Map.prototype.updateTilemap;
    var _tmXLogCount = 0;
    Spriteset_Map.prototype.updateTilemap = function() {
        _Spriteset_Map_updateTilemap.call(this);
        if (this._tilemap && !this._tilemap.__wsXTrapped) {
            this._tilemap.__wsXTrapped = true;
            try {
                var tmRef = this._tilemap;
                var _val = tmRef.x || 0;
                Object.defineProperty(tmRef, 'x', {
                    configurable: true,
                    enumerable: true,
                    get: function() { return _val; },
                    set: function(v) {
                        if (Math.abs(v) > 5 && _tmXLogCount < 12) {
                            _tmXLogCount++;
                            var mid = (typeof $gameMap !== 'undefined' && $gameMap) ? $gameMap.mapId() : '?';
                            logLine('TM_X_SET map=' + mid + ' ' + _val + ' -> ' + v + ' | ' + String((new Error()).stack || '').replace(/\s+/g, ' ').slice(0, 350));
                        }
                        _val = v;
                    }
                });
            } catch (e) { logLine('TM_TRAP ERR: ' + e); }
        }
        if (this._tilemap && typeof $gameMap !== 'undefined' && $gameMap && !($gameMap.isLoopHorizontal && $gameMap.isLoopHorizontal())) {
            if (this._tilemap.__wsPadPx > 0) {
                // Zero-shift extended tilemap: shift ONLY tilemap.origin.x by +padPx so orig col 0 stays aligned with all events/NPCs!
                this._tilemap.x = 0;
                this._tilemap.origin.x = Math.round($gameMap.displayX() * $gameMap.tileWidth()) + this._tilemap.__wsPadPx;
            } else {
                var mapPxW = $gameMap.width() * $gameMap.tileWidth();
                if (mapPxW > 0 && mapPxW < TARGET_WIDTH) {
                    var desiredOriginX = $gameMap.displayX() * $gameMap.tileWidth();
                    if (Math.abs(this._tilemap.origin.x - desiredOriginX) > 2) {
                        this._tilemap.x = Math.round((TARGET_WIDTH - mapPxW) / 2);
                        this._tilemap.origin.x = 0;
                    } else {
                        this._tilemap.x = 0;
                    }
                } else {
                    this._tilemap.x = 0;
                }
            }
        }
    };

    function logCamState(tag) {
        try {
            if (!$gameMap) return;
            var camKeys = Object.keys($gameMap).filter(function(k) { return /cam|zoom|off|disp|focus|lock|shift|galv/i.test(k); });
            var kv = [];
            for (var i = 0; i < camKeys.length; i++) {
                var v = $gameMap[camKeys[i]];
                if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string' || v === null || v === undefined) {
                    kv.push(camKeys[i] + '=' + v);
                } else {
                    kv.push(camKeys[i] + '={' + (v.constructor ? v.constructor.name : typeof v) + '}');
                }
            }
            var cx = $gamePlayer && $gamePlayer.centerX ? $gamePlayer.centerX() : '?';
            var cy = $gamePlayer && $gamePlayer.centerY ? $gamePlayer.centerY() : '?';
            logLine('CAM_STATE[' + tag + '] map=' + $gameMap.mapId() + ' pl.cX=' + cx + ' pl.cY=' + cy + ' | ' + kv.join(', '));
        } catch (e) {}
    }

    var _Scene_Base_createWindowLayer = Scene_Base.prototype.createWindowLayer;
    Scene_Base.prototype.createWindowLayer = function() {
        _Scene_Base_createWindowLayer.call(this);
        if (this._windowLayer) {
            this._windowLayer.x = Math.floor((Graphics.width - Graphics.boxWidth) / 2);
            this._windowLayer.y = Math.floor((Graphics.height - Graphics.boxHeight) / 2);
        }
    };

    // Patch Skill & Equip target Help/List widths cleanly (455px = 630 - 175) so right white border sits at x=737 (117px symmetric margin)!
    function patchOmoSkillEquipWidths() {
        function wrapWithWidth(proto, name, targetGW) {
            if (!proto || typeof proto[name] !== 'function' || proto[name].__wsPatched) return;
            var orig = proto[name];
            var wrapped = function() {
                var savedW = Graphics._width;
                var savedBox = Graphics.boxWidth;
                try {
                    if (this && (this.constructor.name === 'Scene_OmoMenuSkill' || this.constructor.name === 'Scene_OmoMenuEquip')) {
                        Graphics._width = targetGW;
                    }
                    return orig.apply(this, arguments);
                } finally {
                    Graphics._width = savedW;
                    Graphics.boxWidth = savedBox;
                }
            };
            wrapped.__wsPatched = true;
            proto[name] = wrapped;
        }
        if (typeof Scene_OmoMenuSkill !== 'undefined') {
            wrapWithWidth(Scene_OmoMenuSkill.prototype, 'createHelpWindow', SAFE_WIDTH - 10); // 630 - 175 = 455!
            wrapWithWidth(Scene_OmoMenuSkill.prototype, 'showSkillListWindow', SAFE_WIDTH - 10);
            if (typeof Scene_OmoMenuSkill.prototype.onActorEquipSkillWindowCancel === 'function' && !Scene_OmoMenuSkill.prototype.onActorEquipSkillWindowCancel.__wsTraced) {
                var origCancel = Scene_OmoMenuSkill.prototype.onActorEquipSkillWindowCancel;
                var tracedCancel = function() {
                    logLine('SKILL_CANCEL_START q=' + (this._queue ? this._queue.length : '?') + ' wm=' + this._waitMode +
                        ' stAct=' + (this._statusWindow ? this._statusWindow.active : '?') +
                        ' eqAct=' + (this._actorSkillEquipWindow ? this._actorSkillEquipWindow.active : '?') +
                        ' lsAct=' + (this._actorSkillListWindow ? this._actorSkillListWindow.active : '?'));
                    try {
                        var ret = origCancel.apply(this, arguments);
                        logLine('SKILL_CANCEL_END q=' + (this._queue ? this._queue.length : '?') + ' wm=' + this._waitMode +
                            ' stAct=' + (this._statusWindow ? this._statusWindow.active : '?') +
                            ' eqAct=' + (this._actorSkillEquipWindow ? this._actorSkillEquipWindow.active : '?'));
                        return ret;
                    } catch (e) {
                        logLine('SKILL_CANCEL_ERR: ' + e + ' | ' + String((e && e.stack) || '').replace(/\s+/g, ' ').slice(0, 300));
                        throw e;
                    }
                };
                tracedCancel.__wsTraced = true;
                Scene_OmoMenuSkill.prototype.onActorEquipSkillWindowCancel = tracedCancel;
            }
        }
        if (typeof Scene_OmoMenuEquip !== 'undefined') {
            wrapWithWidth(Scene_OmoMenuEquip.prototype, 'createHelpWindow', SAFE_WIDTH - 10);
            wrapWithWidth(Scene_OmoMenuEquip.prototype, 'showEquipItemListWindow', SAFE_WIDTH - 10);
        }
        function wrapInfoMove(proto, name, isShow) {
            if (!proto || typeof proto[name] !== 'function' || proto[name].__wsMovePatched) return;
            var orig = proto[name];
            var wrapped = function(obj, duration) {
                var sname = (this && this.constructor && this.constructor.name) || '';
                if ((sname !== 'Scene_OmoMenuSkill' && sname !== 'Scene_OmoMenuEquip') || !this.move || typeof this.move.startMove !== 'function') {
                    return orig.apply(this, arguments);
                }
                var dur = (typeof duration === 'number' && duration > 0) ? duration : 15;
                var origStartMove = this.move.startMove;
                this.move.startMove = function(data) {
                    if (data && data.to) {
                        if (isShow) {
                            if (typeof data.to.x === 'number') data.to.x = 175 + OFFSET_X; // 282 (10px gap right of actor card 117..272)
                            if (typeof data.to.width === 'number' && data.to.width > 0) data.to.width = SAFE_WIDTH - 185; // 455 (282..737)
                        } else {
                            if (typeof data.to.x === 'number') data.to.x = 10 + OFFSET_X; // 117 (clean slide back behind actor card!)
                        }
                        if (data.speeds && data.from) {
                            if (typeof data.to.x === 'number' && typeof data.from.x === 'number') data.speeds.x = Math.abs(data.from.x - data.to.x) / dur;
                            if (typeof data.to.width === 'number' && typeof data.from.width === 'number') data.speeds.width = Math.abs(data.from.width - data.to.width) / dur;
                        }
                    }
                    return origStartMove.call(this, data);
                };
                try {
                    return orig.apply(this, arguments);
                } finally {
                    this.move.startMove = origStartMove;
                }
            };
            wrapped.__wsMovePatched = true;
            proto[name] = wrapped;
        }
        if (typeof Scene_OmoMenuBase !== 'undefined') {
            wrapWithWidth(Scene_OmoMenuBase.prototype, 'showHelpWindow', SAFE_WIDTH - 10);
            wrapInfoMove(Scene_OmoMenuBase.prototype, 'showInfoWindow', true);
            wrapInfoMove(Scene_OmoMenuBase.prototype, 'hideInfoWindow', false);
        }
    }

    // Center ALL Omo sub-menu scenes (Item, Skill, Equip, Options) idempotently!
    // NOTE: Scene_Menu.onPersonalOk REUSES _commandWindow and _statusWindow (Window_OmoMainMenuPartyStatus),
    // which are ALREADY at x=10 and x=107. Using += OFFSET_X double-shifted them to x=214 (#3 bug!).
    function fixOmoSubMenuScene(scene) {
        if (!scene || !scene.children) return;
        patchOmoSkillEquipWidths();
        for (var i = 0; i < scene.children.length; i++) {
            var c = scene.children[i];
            if (!c) continue;
            var cn = (c.constructor && c.constructor.name) || '';
            if (/^Window_OmoMenuOptions/i.test(cn) && c.width > SAFE_WIDTH + 10) {
                c.x = Math.round((TARGET_WIDTH - c.width) / 2);
                continue;
            }
            if (cn === 'Window_MenuCommand') {
                c.x = Math.round((TARGET_WIDTH - c.width) / 2);
                continue;
            }
            if (cn === 'Window_OmoMainMenuPartyStatus') {
                c.x = OFFSET_X;
                continue;
            }
            if (cn === 'Window_OmoMenuItemConfirmation' || cn === 'Window_OmoMenuItemCategory' ||
                cn === 'Window_OmoMenuActorSkillEquip' || cn === 'Window_OmoMenuActorEquip') {
                c.x = 10 + OFFSET_X;
                continue;
            }
            if (cn === 'Window_OmoMenuHelp') {
                // Shift ONCE only! Never lock .x every frame — hideInfoWindow uses Object_Movement to animate x -> 117!
                if (!c.__wsOmoShifted) {
                    c.__wsOmoShifted = true;
                    c.x += OFFSET_X;
                }
                continue;
            }
            if (cn === 'Window_OmoMenuActorSkillList' || cn === 'Window_OmoMenuActorEquipItem') {
                // Shift ONCE only! Never lock .x every frame — hideInfoWindow animates x -> 117!
                if (!c.__wsOmoShifted) {
                    c.__wsOmoShifted = true;
                    c.x += OFFSET_X;
                }
                continue;
            }
            if (cn === 'Window_OmoMenuItemTrashPromptWindow' || cn === 'Window_OmoMenuSkillEquipControl' ||
                cn === 'Window_OmoMenuEquipStatus') {
                c.x = 180 + OFFSET_X;
                continue;
            }
            if (cn === 'Window_OmoMenuItemList') {
                c.x = 394 + OFFSET_X;
                continue;
            }
            if (/^Window_OmoMenu(Item|Skill|Equip|Actor)/i.test(cn) && !c.__wsOmoShifted && c.width <= SAFE_WIDTH + 10) {
                c.__wsOmoShifted = true;
                c.x += OFFSET_X;
            }
        }
    }

    function fixMenuScene(scene) {
        if (!scene) return;
        var wl = scene._windowLayer;
        if (wl && !wl.__wsExpanded && wl.children) {
            for (var i = 0; i < wl.children.length; i++) {
                var w = wl.children[i];
                if (w && w.width && w.width > SAFE_WIDTH + 10) {
                    wl.__wsExpanded = true;
                    wl.x = 0;
                    wl.width = TARGET_WIDTH;
                    break;
                }
            }
        }
        if (scene._commandWindow) scene._commandWindow.x = Math.round((TARGET_WIDTH - scene._commandWindow.width) / 2);
        if (scene._goldWindow) scene._goldWindow.x = TARGET_WIDTH - 10 - scene._goldWindow.width;
        if (scene._statusWindow && !scene._statusWindow.__wsCentered) {
            var sw = scene._statusWindow;
            var minX = Infinity, maxX = -Infinity;
            if (sw.children) {
                for (var k = 0; k < sw.children.length; k++) {
                    var ch = sw.children[k];
                    if (!ch || !ch.visible || !ch.width || ch.width < 60 || ch.width > 300) continue;
                    if (ch.x < minX) minX = ch.x;
                    if (ch.x + ch.width > maxX) maxX = ch.x + ch.width;
                }
            }
            if (isFinite(minX) && isFinite(maxX) && (maxX - minX) > 100 && (maxX - minX) < TARGET_WIDTH) {
                var dx = Math.round(TARGET_WIDTH / 2 - (sw.x + (minX + maxX) / 2));
                if (Math.abs(dx) >= 4 && Math.abs(dx) < 200) { sw.x += dx; sw.__wsCentered = true; }
            }
        }
    }

    function centerPictureContainers(spriteset) {
        if (!spriteset) return;
        if (spriteset._pictureContainer) lockContainerOffset(spriteset._pictureContainer, OFFSET_X);
        function scan(node, depth) {
            if (!node || !node.children || depth > 3) return;
            for (var i = 0; i < node.children.length; i++) {
                var c = node.children[i];
                if (!c || !c.children || !c.children.length) continue;
                var cn = (c.constructor && c.constructor.name) || '';
                // NEVER shift Tilemap / TiledTilemap / _baseSprite! (MAP 308 had a Sprite_Picture inside TiledTilemap!)
                if (c === spriteset._tilemap || c === spriteset._baseSprite || /Tilemap/i.test(cn)) {
                    if (depth < 3) scan(c, depth + 1);
                    continue;
                }
                var allPics = true;
                var hasPic = false;
                var checkLen = Math.min(c.children.length, 10);
                for (var j = 0; j < checkLen; j++) {
                    var ch = c.children[j];
                    if (!ch) continue;
                    if (typeof Sprite_Picture !== 'undefined' && ch instanceof Sprite_Picture) {
                        hasPic = true;
                    } else {
                        allPics = false;
                        break;
                    }
                }
                if (hasPic && allPics) lockContainerOffset(c, OFFSET_X);
                else if (depth < 3) scan(c, depth + 1);
            }
        }
        scan(spriteset, 0);
    }

    function isSolidBlackBarBitmap(bmp) {
        if (!bmp || !bmp.isReady || !bmp.isReady()) return false;
        if (bmp.width < 620 || bmp.width >= TARGET_WIDTH || bmp.height < 12 || bmp.height > 160) return false;
        try {
            if (typeof bmp.getAlphaPixel !== 'function' || typeof bmp.getPixel !== 'function') return false;
            var my = Math.floor(bmp.height / 2);
            if (bmp.getAlphaPixel(Math.floor(bmp.width / 2), my) < 200) return false;
            var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(bmp.getPixel(Math.floor(bmp.width / 2), my) || '');
            return !!(m && parseInt(m[1], 16) < 12 && parseInt(m[2], 16) < 12 && parseInt(m[3], 16) < 12);
        } catch (e) { return false; }
    }

    function isOverlayPicture(pic, spr) {
        if (!pic || !pic.name) return false;
        var base = pic.name().split('/').pop();
        if (!base) return false;
        if (OVERLAY_PIC_RE.test(base)) return true;
        if (spr && spr.bitmap && spr.bitmap.isReady() && spr.bitmap.width >= 600 && spr.bitmap.width < TARGET_WIDTH && spr.bitmap.height >= 400) {
            if (pic.blendMode && pic.blendMode() !== 0) return true;
        }
        return false;
    }

    function isLetterboxPicture(pic, spr) {
        if (!pic || !pic.name) return false;
        if (LETTERBOX_RE.test(pic.name().split('/').pop())) return true;
        return !!(spr && spr.bitmap && isSolidBlackBarBitmap(spr.bitmap));
    }

    function isWorldParallaxPicture(pic, spr) {
        if (!pic || !pic.name) return false;
        if (pic._isParallax || pic._parallax || pic._parallaxPic || (typeof pic.isParallax === 'function' && pic.isParallax())) return true;
        var base = pic.name().split('/').pop();
        if (/^SW_/i.test(base)) return true;
        if (typeof pic.x === 'function' && Math.abs(pic.x()) > TARGET_WIDTH) return true;
        return false;
    }

    // lighting_overlay.png is 1920x960, BUT only [0..640] (or the current 640px frame) has painted lighting!
    // Widening frame.width to 854 still left [640..854] empty/dark (verified on BASIL'S MEADOW screenshot!).
    // Fix: keep frame.width at its painted 640px width and scale X smoothly to fill 854px (1.334x).
    var _litAlphaLogged = false;
    function stretchWideOverlayFrame(spr, pic) {
        if (!spr || !pic || !spr.bitmap || !spr.bitmap.isReady()) return;
        if (!isOverlayPicture(pic, spr)) return;
        var bw = spr.bitmap.width;
        if (bw < TARGET_WIDTH || !spr._frame) return;
        var fw = spr._frame.width || 0;
        if (!_litAlphaLogged && typeof spr.bitmap.getAlphaPixel === 'function' && /lighting_overlay/i.test(pic.name ? pic.name() : '')) {
            _litAlphaLogged = true;
            try {
                logLine('LIGHT_ALPHA bmp=' + bw + 'x' + spr.bitmap.height + ' frame=' + spr._frame.x + ',' + spr._frame.y + ',' + fw + ',' + spr._frame.height +
                    ' a(100)=' + spr.bitmap.getAlphaPixel(100, 100) + ' a(600)=' + spr.bitmap.getAlphaPixel(600, 100) +
                    ' a(700)=' + spr.bitmap.getAlphaPixel(700, 100) + ' a(800)=' + spr.bitmap.getAlphaPixel(800, 100) +
                    ' px(100)=' + spr.bitmap.getPixel(100, 100) + ' px(700)=' + spr.bitmap.getPixel(700, 100));
            } catch (e) {}
        }
        if (fw >= 600 && fw < TARGET_WIDTH) {
            spr.scale.x = Math.max(spr.scale.x, TARGET_WIDTH / fw);
        }
    }

    var _picSeen = {};
    var _Sprite_Picture_updatePosition = Sprite_Picture.prototype.updatePosition;
    Sprite_Picture.prototype.updatePosition = function() {
        _Sprite_Picture_updatePosition.call(this);
        var pic = this.picture && this.picture();
        if (!pic || !this.bitmap || !this.bitmap.isReady() || this.bitmap.width <= 0) return;
        var bw = this.bitmap.width;
        var pname = pic.name && pic.name();
        var base = pname ? pname.split('/').pop() : '';
        var parentX = (this.parent && typeof this.parent.x === 'number') ? this.parent.x : 0;
        if (isWorldParallaxPicture(pic, this)) return; // Handled once after update() so TDS cannot overwrite it!
        // CE87 vertical curtain drop (y animates -1300 -> -250): only fix X
        if (/^battle_transition_curtain/i.test(base)) {
            this.x = -parentX;
            return;
        }
        var ov = isOverlayPicture(pic, this);
        var lb = !ov && bw < TARGET_WIDTH && isLetterboxPicture(pic, this);
        if (ov) {
            if (bw < TARGET_WIDTH) {
                if (pic.origin() === 0) { this.x = -parentX; this.y = 0; }
                else { this.x = TARGET_WIDTH / 2 - parentX; this.y = TARGET_HEIGHT / 2; }
            } else if (pic.origin() === 0 && Math.abs(pic.x()) <= 10) {
                // Wide overlays like lighting_overlay.png (1920x960) were trapped inside _pictureContainer (tx=+107)!
                this.x = -parentX;
            }
        } else if (lb) {
            if (pic.origin() === 0) this.x = -parentX;
            else this.x = TARGET_WIDTH / 2 - parentX;
        }
    };

    var _Sprite_Picture_update = Sprite_Picture.prototype.update;
    Sprite_Picture.prototype.update = function() {
        _Sprite_Picture_update.call(this);
        var pic = this.picture && this.picture();
        if (!pic) return;
        // 1) Stretch cropped 640px wide overlay frame (lighting_overlay.png) seamlessly to 854px
        stretchWideOverlayFrame(this, pic);
        // 2) Undo _pictureContainer's +107 shift on world-space / TDS Parallax Pictures (e.g. SW_Curtain) exactly once per change
        if (isWorldParallaxPicture(pic, this) && this.x !== this.__wsWpAppliedX) {
            var parentX = (this.parent && typeof this.parent.x === 'number') ? this.parent.x : 0;
            this.x -= parentX;
            this.__wsWpAppliedX = this.x;
        }
    };

    var _Sprite_Picture_updateScale = Sprite_Picture.prototype.updateScale;
    Sprite_Picture.prototype.updateScale = function() {
        _Sprite_Picture_updateScale.call(this);
        var pic = this.picture && this.picture();
        if (!pic || !this.bitmap || !this.bitmap.isReady() || this.bitmap.width <= 0) return;
        var bw = this.bitmap.width, bh = this.bitmap.height;
        var pname = pic.name && pic.name();
        var base = pname ? pname.split('/').pop() : '';
        var isWorldPic = isWorldParallaxPicture(pic, this);
        var isCurtainDrop = /^battle_transition_curtain/i.test(base);
        var isEscapePic = /^battle_run/i.test(base);
        // NOTE: battle_run is NOT stretched anymore (keeps crisp native aspect ratio; black side bars cover x=0..107 / 747..854!)
        var ov = !isWorldPic && !isEscapePic && bw < TARGET_WIDTH && isOverlayPicture(pic, this);
        var lb = !isWorldPic && !isEscapePic && !ov && bw < TARGET_WIDTH && isLetterboxPicture(pic, this);
        if (isCurtainDrop && bw < TARGET_WIDTH) {
            this.scale.x = Math.max(this.scale.x, TARGET_WIDTH / bw);
        } else if (ov) {
            this.scale.x = Math.max(this.scale.x, TARGET_WIDTH / bw);
            this.scale.y = Math.max(this.scale.y, TARGET_HEIGHT / bh);
        } else if (lb) {
            this.scale.x = Math.max(this.scale.x, TARGET_WIDTH / bw);
        }
        if (pname && !_picSeen[pname] && (bw >= 400 || ov || lb || isEscapePic || isCurtainDrop || isWorldPic)) {
            _picSeen[pname] = true;
            var pKeys = isWorldPic ? (' keys=' + Object.keys(pic).join(',')) : '';
            logLine('PIC "' + pname + '" id=' + (this._pictureId || '?') + ' bmp=' + bw + 'x' + bh +
                ' orig=' + pic.origin() + ' bm=' + pic.blendMode() + ' op=' + Math.round(pic.opacity()) +
                ' ov=' + ov + ' lb=' + lb + ' wp=' + isWorldPic + ' xy=' + Math.round(pic.x()) + ',' + Math.round(pic.y()) +
                ' sc=' + this.scale.x.toFixed(2) + 'x' + this.scale.y.toFixed(2) +
                ' p.x=' + (this.parent ? Math.round(this.parent.x || 0) : '?') + ' ' + wtStr(this) + pKeys);
        }
    };

    // Unified map-edge mask & cutscene pillarbox for Scene_Map:
    //  1) Map-edge mask (__wsMapMaskLeft/Right): sits inside spriteset._baseSprite RIGHT ABOVE _parallax
    //     and BELOW _tilemap & _pictureContainer — so it hides Space_parallax outside map edges (LEFT HALL 173!)
    //     WITHOUT cutting off lighting_overlay on THEATER (168) or any other lit room!
    //  2) Opaque 4:3 cutscene CG pillarbox (__wsPillarLeft/Right): sits above spriteset (below _windowLayer)
    //     synced to the CG's opacity (e.g. White Egret Orchid #10).
    function updateCutscenePillarbox(scene) {
        if (!scene || !scene._spriteset || !(scene instanceof Scene_Map)) return;
        var mapLeftW = 0, mapRightW = 0;

        // 1) Out-of-bounds map edges (exact tilemap screen edges)
        if (typeof $gameMap !== 'undefined' && $gameMap && !($gameMap.isLoopHorizontal && $gameMap.isLoopHorizontal())) {
            var mapPxW = $gameMap.width() * $gameMap.tileWidth();
            var tm = scene._spriteset._tilemap;
            if (mapPxW > 0 && tm && !(tm.__wsPadPx > 0)) {
                var isNarrow = mapPxW < TARGET_WIDTH;
                if (isNarrow || isCenterRoomMap($gameMap)) {
                    var mapLeftX = Math.round((tm.x || 0) - (tm.origin ? tm.origin.x : 0));
                    var mapRightX = mapLeftX + mapPxW;
                    mapLeftW = Math.max(0, Math.min(TARGET_WIDTH, mapLeftX));
                    mapRightW = Math.max(0, Math.min(TARGET_WIDTH, TARGET_WIDTH - mapRightX));
                }
            }
        }

        var base = scene._spriteset._baseSprite;
        var needMapMask = (mapLeftW > 0 || mapRightW > 0) && !!base;
        if (needMapMask && !scene._spriteset.__wsMapMaskLeft) {
            var mbmp = new Bitmap(1, 1);
            mbmp.fillAll('#000000');
            var ml = new Sprite(mbmp); ml.x = 0; ml.y = 0;
            var mr = new Sprite(mbmp); mr.y = 0;
            var pxIdx = scene._spriteset._parallax ? base.children.indexOf(scene._spriteset._parallax) : -1;
            var insertMaskAt = pxIdx >= 0 ? pxIdx + 1 : 0;
            base.addChildAt(ml, insertMaskAt);
            base.addChildAt(mr, insertMaskAt);
            scene._spriteset.__wsMapMaskLeft = ml;
            scene._spriteset.__wsMapMaskRight = mr;
        }
        if (scene._spriteset.__wsMapMaskLeft) {
            scene._spriteset.__wsMapMaskLeft.visible = needMapMask && mapLeftW > 0;
            scene._spriteset.__wsMapMaskRight.visible = needMapMask && mapRightW > 0;
            if (needMapMask) {
                scene._spriteset.__wsMapMaskLeft.x = 0;
                scene._spriteset.__wsMapMaskLeft.scale.x = mapLeftW;
                scene._spriteset.__wsMapMaskLeft.scale.y = TARGET_HEIGHT;
                scene._spriteset.__wsMapMaskRight.x = TARGET_WIDTH - mapRightW;
                scene._spriteset.__wsMapMaskRight.scale.x = mapRightW;
                scene._spriteset.__wsMapMaskRight.scale.y = TARGET_HEIGHT;
            }
        }

        // 2) Opaque 4:3 cutscene CG pictures (e.g. White Egret Orchid #10)
        var cgOp = 0;
        var checkNode = function(node) {
            if (cgOp >= 255 || !node || !node.children) return;
            for (var i = 0; i < node.children.length; i++) {
                var ch = node.children[i];
                if (!ch || !ch.visible) continue;
                if (typeof Sprite_Picture !== 'undefined' && ch instanceof Sprite_Picture) {
                    var pc = ch.picture && ch.picture();
                    if (pc && pc.name && pc.name() && ch.bitmap && ch.bitmap.isReady()) {
                        var bw = ch.bitmap.width, bh = ch.bitmap.height;
                        if (bw >= 630 && bw <= 650 && bh >= 470 && bh <= 490 && pc.opacity() > 0 && pc.blendMode() === 0 && !isOverlayPicture(pc, ch) && !isLetterboxPicture(pc, ch) && !isWorldParallaxPicture(pc, ch)) {
                            try {
                                if (ch.bitmap.getAlphaPixel(4, 4) >= 220 && ch.bitmap.getAlphaPixel(bw - 5, bh - 5) >= 220) {
                                    if (pc.opacity() > cgOp) cgOp = Math.round(pc.opacity());
                                }
                            } catch (e) {}
                        }
                    }
                } else if (ch.children && ch.children.length) checkNode(ch);
            }
        };
        checkNode(scene._spriteset);

        var needCgBars = cgOp > 0;
        if (needCgBars && !scene.__wsPillarLeft) {
            var lbmp = new Bitmap(1, 1);
            lbmp.fillAll('#000000');
            var left = new Sprite(lbmp); left.x = 0; left.y = 0;
            var right = new Sprite(lbmp); right.y = 0;
            var insertAt = scene._windowLayer ? scene.children.indexOf(scene._windowLayer) : scene.children.length;
            if (insertAt < 0) insertAt = scene.children.length;
            var sprIdx = scene.children.indexOf(scene._spriteset);
            if (sprIdx >= 0 && sprIdx + 1 < insertAt) insertAt = sprIdx + 1;
            scene.addChildAt(left, insertAt);
            scene.addChildAt(right, insertAt);
            scene.__wsPillarLeft = left;
            scene.__wsPillarRight = right;
        }
        if (scene.__wsPillarLeft) {
            scene.__wsPillarLeft.visible = needCgBars;
            scene.__wsPillarRight.visible = needCgBars;
            if (needCgBars) {
                var cgW = OFFSET_X + 1;
                scene.__wsPillarLeft.x = 0;
                scene.__wsPillarLeft.scale.x = cgW;
                scene.__wsPillarLeft.scale.y = TARGET_HEIGHT;
                scene.__wsPillarLeft.opacity = cgOp;
                scene.__wsPillarRight.x = TARGET_WIDTH - cgW;
                scene.__wsPillarRight.scale.x = cgW;
                scene.__wsPillarRight.scale.y = TARGET_HEIGHT;
                scene.__wsPillarRight.opacity = cgOp;
            }
        }
    }

    var _Spriteset_Base_createPictures = Spriteset_Base.prototype.createPictures;
    Spriteset_Base.prototype.createPictures = function() {
        _Spriteset_Base_createPictures.call(this);
        centerPictureContainers(this);
    };

    var _Spriteset_Base_update = Spriteset_Base.prototype.update;
    Spriteset_Base.prototype.update = function() {
        _Spriteset_Base_update.call(this);
        if (this instanceof Spriteset_Map) centerPictureContainers(this);
        else if (this instanceof Spriteset_Battle) {
            fixBattlebacks(this);
            fixFearEnemyOverlays(this);
            if (this._battleField) lockContainerOffset(this._battleField, OFFSET_X);
        }
    };

    function fixBattlebackSprite(spr, spriteset, insertIdx) {
        if (!spr || !spriteset._baseSprite) return;
        if (spr.parent !== spriteset._baseSprite) {
            spriteset._baseSprite.addChildAt(spr, Math.min(insertIdx, spriteset._baseSprite.children.length));
        }
        if (!spr.bitmap || !spr.bitmap.isReady()) return;
        var bw = spr.bitmap.width, bh = spr.bitmap.height;
        if (bw <= 1 || bh <= 1) return;
        if (bw < TARGET_WIDTH) {
            spr.x = 0; spr.y = 0;
            if (spr.anchor) { spr.anchor.x = 0; spr.anchor.y = 0; }
            if (spr.origin) { spr.origin.x = 0; spr.origin.y = 0; }
            if (spr.tilePosition) { spr.tilePosition.x = 0; spr.tilePosition.y = 0; }
            spr.width = bw; spr.height = bh;
            spr.scale.x = TARGET_WIDTH / bw;
            spr.scale.y = TARGET_HEIGHT / bh;
        }
    }

    function fixBattlebacks(spriteset) {
        if (!spriteset || !spriteset._baseSprite) return;
        var bfIdx = spriteset._battleField ? spriteset._baseSprite.children.indexOf(spriteset._battleField) : -1;
        if (bfIdx < 0) bfIdx = spriteset._baseSprite.children.length;
        if (spriteset._back1Sprite) {
            fixBattlebackSprite(spriteset._back1Sprite, spriteset, bfIdx);
            bfIdx = spriteset._baseSprite.children.indexOf(spriteset._battleField);
            if (bfIdx < 0) bfIdx = spriteset._baseSprite.children.length;
        }
        if (spriteset._back2Sprite) {
            fixBattlebackSprite(spriteset._back2Sprite, spriteset, bfIdx);
            bfIdx = spriteset._baseSprite.children.indexOf(spriteset._battleField);
            if (bfIdx < 0) bfIdx = spriteset._baseSprite.children.length;
        }
        if (spriteset._battleField && spriteset._battleField.children && typeof Sprite_ImprovedBattleback !== 'undefined') {
            for (var i = spriteset._battleField.children.length - 1; i >= 0; i--) {
                var ch = spriteset._battleField.children[i];
                if (ch && ch instanceof Sprite_ImprovedBattleback) {
                    fixBattlebackSprite(ch, spriteset, bfIdx);
                    bfIdx = spriteset._baseSprite.children.indexOf(spriteset._battleField);
                    if (bfIdx < 0) bfIdx = spriteset._baseSprite.children.length;
                }
            }
        }
        if (spriteset._baseSprite.children && typeof Sprite_ImprovedBattleback !== 'undefined') {
            for (var k = 0; k < spriteset._baseSprite.children.length; k++) {
                var bc = spriteset._baseSprite.children[k];
                if (bc && bc instanceof Sprite_ImprovedBattleback && bc !== spriteset._back1Sprite && bc !== spriteset._back2Sprite) {
                    fixBattlebackSprite(bc, spriteset, k);
                }
            }
        }
    }

    function fixFearEnemyOverlays(spriteset) {
        if (!spriteset || !spriteset._battleField || !spriteset._battleField.children) return;
        var bfs = spriteset._battleField.children;
        for (var i = 0; i < bfs.length; i++) {
            var b = bfs[i];
            if (!b || !b.children || !(typeof Sprite_Enemy !== 'undefined' && b instanceof Sprite_Enemy)) continue;
            for (var j = 0; j < b.children.length; j++) {
                var ch = b.children[j];
                if (!ch || !ch.bitmap || !ch.bitmap._url) continue;
                var fname = '';
                try { fname = decodeURIComponent(String(ch.bitmap._url)).split('/').pop(); } catch (e) {}
                if (FEAR_ENEMY_RE.test(fname) && ch.width >= 630 && ch.width <= 650 && ch.height >= 470 && ch.height <= 490) {
                    var sx = TARGET_WIDTH / ch.width;
                    if (ch.scale && Math.abs(ch.scale.x - sx) > 0.01) ch.scale.x = sx;
                }
            }
        }
    }

    function fixFullScreenTransitionSprites(node) {
        if (!node || !node.children) return;
        for (var i = 0; i < node.children.length; i++) {
            var ch = node.children[i];
            if (!ch || ch.visible === false) continue;
            var cn = (ch.constructor && ch.constructor.name) || '';
            if (ch.bitmap && ch.bitmap.isReady && ch.bitmap.isReady() && ch.bitmap.width >= 630 && ch.bitmap.width <= 650 && ch.bitmap.height >= 470 && ch.bitmap.height <= 490) {
                if (/Intro|Transition|Escape|Fade|Back/i.test(cn) || (ch.parent && /BattleIntro|Transition/i.test((ch.parent.constructor && ch.parent.constructor.name) || ''))) {
                    ch.x = 0; ch.y = 0;
                    ch.scale.x = Math.max(ch.scale.x, TARGET_WIDTH / ch.bitmap.width);
                    ch.scale.y = Math.max(ch.scale.y, TARGET_HEIGHT / ch.bitmap.height);
                }
            }
            if (/BattleIntroContainer/i.test(cn) && ch.children) fixFullScreenTransitionSprites(ch);
        }
    }

    var _Sprite_Battler_setupDamagePopup = Sprite_Battler.prototype.setupDamagePopup;
    Sprite_Battler.prototype.setupDamagePopup = function() {
        var wasReq = this._battler && this._battler.isDamagePopupRequested && this._battler.isDamagePopupRequested();
        var prevLen = this._damages ? this._damages.length : 0;
        _Sprite_Battler_setupDamagePopup.call(this);
        if (wasReq && this._damages && this._damages.length > prevLen) {
            var sp = this._damages[this._damages.length - 1];
            if (sp && sp.parent && sp.parent !== this.parent && this.parent && typeof this.parent.x === 'number' && this.parent.x !== 0) {
                if (this._battler && this._battler.isEnemy && this._battler.isEnemy()) sp.x += this.parent.x;
            }
        }
    };

    var _Spriteset_Map_createParallax = Spriteset_Map.prototype.createParallax;
    Spriteset_Map.prototype.createParallax = function() {
        _Spriteset_Map_createParallax.call(this);
        if (this._parallax) { this._parallax.width = TARGET_WIDTH; this._parallax.height = TARGET_HEIGHT; }
    };

    // Per-map visual edge-extension mode for narrow non-looping maps (< 854px wide).
    // Extends ONLY the rendered TiledTilemap left & right using the map's OWN tiles —
    // ZERO change to $gameMap.width(), events, NPCs, triggers, collisions, or saves!
    // Modes: 'smart' (clamp base ground layer + repeat2 upper layers), 'repeat2', 'clamp', 'mirror', 'pillarbox'
    var NARROW_EXTEND_MODES = {
        40:  'smart',     // CHURCH (DAY)           20x32 (640px)
        43:  'smart',     // CHURCH (SUNSET)        20x32 (640px)
        85:  'smart',     // CHURCH (NIGHT)         20x32 (640px)
        41:  'clamp',     // CHURCH INTERIOR (DAY)  21x37 (672px)
        75:  'smart',     // CROSSROADS (DAY)       21x53 (672px)
        76:  'smart',     // CROSSROADS (SUNSET)    21x53 (672px)
        89:  'smart',     // STUMP ENTRANCE         21x30 (672px)
        97:  'smart',     // OLD SHOE ENTRANCE      24x33 (768px)
        310: 'smart',     // BASIL'S MEADOW         25x120 (800px)
        178: 'clamp',        // BALLROOM               25x43 (800px)
        190: 'clamp_ground', // DEEP WELL ENTRANCE     25x27 (800px) — clamp water+waterfall, skip sparse edge trees!
        313: 'clamp',        // LONG STAIRCASE         21x60 (672px)
        322: 'pillarbox',    // FEAR OF HEIGHTS        21x114 (672px) — clean black abyss sides (no cloned stair rails)
        394: 'pillarbox'     // GARDEN EDGE            17x17 (544px)
    };

    function buildExtendedTiledData(origTd, mode) {
        if (!origTd || !origTd.layers || !origTd.width || !origTd.height) return null;
        var origW = origTd.width;
        var origH = origTd.height;
        var tw = origTd.tilewidth || 32;
        var needW = Math.ceil(TARGET_WIDTH / tw) + 2; // 27 + 2 = 29
        if (origW * tw >= TARGET_WIDTH) return null;
        var pad = Math.ceil((needW - origW) / 2);
        if (mode === 'smart' || mode === 'repeat2' || mode === 'mirror') {
            if (pad % 2 !== 0) pad++; // keep 2-tile trees/patterns phase-aligned!
        }
        var extW = origW + pad * 2;
        var layers = [];
        for (var li = 0; li < origTd.layers.length; li++) {
            var ly = origTd.layers[li];
            if (!ly) { layers.push(ly); continue; }
            if (ly.type !== 'tilelayer' || !Array.isArray(ly.data)) {
                layers.push(ly); // leave objectgroup/imagelayer untouched
                continue;
            }
            var isCollision = (ly.visible === false) || !!(ly.properties && ly.properties.collision);
            var isBaseGround = (li === 0);
            var isWaterGround = isBaseGround || (mode === 'clamp_ground' && /^GROUND\s*-\s*II$/i.test(ly.name || ''));
            var layerMode = isCollision ? 'empty'
                : (mode === 'clamp_ground' ? (isWaterGround ? 'clamp' : 'empty')
                : (mode === 'smart' ? (isBaseGround ? 'clamp' : 'repeat2') : mode));
            var newData = new Array(extW * origH);
            for (var y = 0; y < origH; y++) {
                var srcRow = y * origW;
                var dstRow = y * extW;
                // Middle: exact untouched original map
                for (var x = 0; x < origW; x++) {
                    newData[dstRow + pad + x] = ly.data[srcRow + x];
                }
                // Left pad [0 .. pad - 1]
                for (var lx = 0; lx < pad; lx++) {
                    var lgid = 0;
                    if (layerMode === 'clamp') {
                        lgid = ly.data[srcRow];
                    } else if (layerMode === 'repeat2') {
                        // Phase-aligned period 2: [c0, c1, c0, c1, | c0, c1, ...]
                        var p2 = Math.min(2, origW);
                        var lidx = (lx % p2);
                        lgid = ly.data[srcRow + lidx];
                    } else if (layerMode === 'mirror') {
                        var distL = pad - 1 - lx;
                        var mirL = origW > 1 ? (distL % origW) : 0;
                        lgid = ly.data[srcRow + mirL];
                    }
                    newData[dstRow + lx] = lgid;
                }
                // Right pad [pad + origW .. extW - 1]
                for (var rx = 0; rx < pad; rx++) {
                    var rgid = 0;
                    if (layerMode === 'clamp') {
                        rgid = ly.data[srcRow + origW - 1];
                    } else if (layerMode === 'repeat2') {
                        // Phase-aligned period 2: [..., c_{W-2}, c_{W-1} | c_{W-2}, c_{W-1}, ...]
                        var rp2 = Math.min(2, origW);
                        var ridx = origW - rp2 + (rx % rp2);
                        rgid = ly.data[srcRow + ridx];
                    } else if (layerMode === 'mirror') {
                        var mirR = origW > 1 ? (origW - 1 - (rx % origW)) : 0;
                        rgid = ly.data[srcRow + mirR];
                    }
                    newData[dstRow + pad + origW + rx] = rgid;
                }
            }
            var newLy = {};
            for (var pk in ly) { if (Object.prototype.hasOwnProperty.call(ly, pk)) newLy[pk] = ly[pk]; }
            newLy.width = extW;
            newLy.data = newData;
            layers.push(newLy);
        }
        var ext = {};
        for (var k in origTd) { if (Object.prototype.hasOwnProperty.call(origTd, k)) ext[k] = origTd[k]; }
        ext.width = extW;
        ext.layers = layers;
        return { data: ext, pad: pad, padPx: pad * tw, extW: extW };
    }

    var _Spriteset_Map_createTilemap = Spriteset_Map.prototype.createTilemap;
    Spriteset_Map.prototype.createTilemap = function() {
        var origDesc = null;
        var shadowed = false;
        var extInfo = null;
        try {
            if (typeof $gameMap !== 'undefined' && $gameMap && $gameMap.isTiledMap && $gameMap.isTiledMap() &&
                !$gameMap.isLoopHorizontal() && $gameMap.tiledData) {
                var mid = $gameMap.mapId();
                var mapPxW = $gameMap.width() * $gameMap.tileWidth();
                if (mapPxW > 0 && mapPxW < TARGET_WIDTH) {
                    var mode = NARROW_EXTEND_MODES[mid] || 'smart';
                    if (mode !== 'pillarbox') {
                        var origTd = $gameMap.tiledData;
                        extInfo = buildExtendedTiledData(origTd, mode);
                        if (extInfo) {
                            origDesc = Object.getOwnPropertyDescriptor($gameMap, 'tiledData') || null;
                            Object.defineProperty($gameMap, 'tiledData', {
                                configurable: true,
                                enumerable: true,
                                get: function() { return extInfo.data; }
                            });
                            shadowed = true;
                        }
                    }
                }
            }
        } catch (e) { logLine('EXT_TD ERR: ' + e); extInfo = null; }
        try {
            _Spriteset_Map_createTilemap.call(this);
        } finally {
            if (shadowed && typeof $gameMap !== 'undefined' && $gameMap) {
                try {
                    if (origDesc) Object.defineProperty($gameMap, 'tiledData', origDesc);
                    else delete $gameMap.tiledData;
                } catch (e) { logLine('EXT_RESTORE ERR: ' + e); }
            }
        }
        if (this._tilemap) {
            this._tilemap.width  = TARGET_WIDTH + (this._tilemap._margin || 20) * 2;
            this._tilemap.height = TARGET_HEIGHT + (this._tilemap._margin || 20) * 2;
            if (extInfo) {
                this._tilemap.__wsPadTiles = extInfo.pad;
                this._tilemap.__wsPadPx = extInfo.padPx;
                this._tilemap.__wsExtW = extInfo.extW;
                logLine('EXT_TILEMAP map=' + $gameMap.mapId() + ' origW=' + $gameMap.width() + ' pad=' + extInfo.pad + ' extW=' + extInfo.extW + ' mode=' + (NARROW_EXTEND_MODES[$gameMap.mapId()] || 'smart'));
            }
        }
    };

    var _Spriteset_Base_createWebGLToneChanger = Spriteset_Base.prototype.createWebGLToneChanger;
    Spriteset_Base.prototype.createWebGLToneChanger = function() {
        _Spriteset_Base_createWebGLToneChanger.call(this);
        if (this._baseSprite && this._baseSprite.filterArea) {
            var margin = 48;
            this._baseSprite.filterArea = new Rectangle(-margin, -margin, TARGET_WIDTH + margin * 2, TARGET_HEIGHT + margin * 2);
        }
    };

    // Fix #7 (Supermarket) & #11 (Basil's House) flicker: Omori hardcoded 320 (640/2) for _ambienceLightPadding2Sprite!
    var _ambLogged = false;
    if (typeof Spriteset_Map !== 'undefined' && typeof Spriteset_Map.prototype.updateLightAmbienceOverlay === 'function') {
        var _SS_Map_updateLightAmb = Spriteset_Map.prototype.updateLightAmbienceOverlay;
        Spriteset_Map.prototype.updateLightAmbienceOverlay = function() {
            _SS_Map_updateLightAmb.call(this);
            if (this._ambienceLightOverlaySprite && this._ambienceLightOverlaySprite.bitmap) {
                var p1 = this._ambienceLightPadding1Sprite;
                var p2 = this._ambienceLightPadding2Sprite;
                if (p2) {
                    p2.anchor.x = this._ambienceLightOverlaySprite.x >= (TARGET_WIDTH / 2) ? 2 : -1;
                    if (p2.bitmap && p2.bitmap.width > 0 && p2.width < TARGET_WIDTH) p2.scale.x = Math.max(p2.scale.x, TARGET_WIDTH / p2.bitmap.width);
                }
                if (p1 && p1.bitmap && p1.bitmap.width > 0 && p1.width < TARGET_WIDTH) {
                    p1.scale.x = Math.max(p1.scale.x, TARGET_WIDTH / p1.bitmap.width);
                }
                if (!_ambLogged) {
                    _ambLogged = true;
                    logLine('AMB_OVERLAY: ov=' + describeObj(this._ambienceLightOverlaySprite) + ' p1=' + describeObj(p1) + ' p2=' + describeObj(p2));
                }
            }
        };
    }

    function centerTitleButtons(scene) {
        if (!scene || !scene.children) return;
        var btns = [], minX = Infinity, maxX = -Infinity;
        for (var i = 0; i < scene.children.length; i++) {
            var c = scene.children[i];
            if (c && c.constructor && c.constructor.name === 'Window_OmoTitleScreenBox') {
                btns.push(c);
                if (c.x < minX) minX = c.x;
                if (c.x + c.width > maxX) maxX = c.x + c.width;
            }
        }
        if (btns.length > 0 && isFinite(minX) && isFinite(maxX)) {
            var dx = Math.round(TARGET_WIDTH / 2 - (minX + maxX) / 2);
            if (Math.abs(dx) >= 2 && Math.abs(dx) < 200) {
                for (var j = 0; j < btns.length; j++) btns[j].x += dx;
            }
        }
    }

    function fixTitleScreen(scene) {
        if (!scene) return;
        if (scene._titleTextContainerSprite && !scene._titleTextContainerSprite.__wsFixed) {
            scene._titleTextContainerSprite.__wsFixed = true;
            if (Math.abs(scene._titleTextContainerSprite.x - 167) < 5) scene._titleTextContainerSprite.x += OFFSET_X;
        }
        if (scene._commandHints) scene._commandHints.x = TARGET_WIDTH - (scene._commandHints.width || 229);
        if (!scene.__wsButtonsCentered) { scene.__wsButtonsCentered = true; centerTitleButtons(scene); }
    }

    if (typeof Scene_OmoriTitleScreen !== 'undefined' && Scene_OmoriTitleScreen.prototype.refreshCommandHints) {
        var _Title_refreshCommandHints = Scene_OmoriTitleScreen.prototype.refreshCommandHints;
        Scene_OmoriTitleScreen.prototype.refreshCommandHints = function() {
            _Title_refreshCommandHints.call(this);
            if (this._commandHints) this._commandHints.x = TARGET_WIDTH - (this._commandHints.width || 229);
        };
    }

    function fixOmoriFileScene(scene) {
        if (!scene || !scene.children) return;
        for (var i = 0; i < scene.children.length; i++) {
            var c = scene.children[i];
            if (!c || c.__wsFixed) continue;
            var cn = (c.constructor && c.constructor.name) || '';
            if (cn === 'Window_OmoriFileCommand' || cn === 'Window_OmoriFileInformation') {
                c.__wsFixed = true;
                c.x += OFFSET_X;
            }
        }
    }

    var _goLogged = false;
    function fixGameoverScene(scene) {
        if (!scene) return;
        if (scene._backSprite && scene._backSprite.bitmap && scene._backSprite.bitmap.width > 0 && scene._backSprite.bitmap.width < TARGET_WIDTH) {
            if (scene._backSprite.anchor) scene._backSprite.anchor.set(0, 0);
            scene._backSprite.x = 0;
            scene._backSprite.y = 0;
            scene._backSprite.scale.x = TARGET_WIDTH / scene._backSprite.bitmap.width;
            scene._backSprite.scale.y = TARGET_HEIGHT / scene._backSprite.bitmap.height;
        }
        if (scene._retryQuestion && !scene._retryQuestion.__wsGoFixed) {
            scene._retryQuestion.__wsGoFixed = true;
            scene._retryQuestion.x = Math.round((TARGET_WIDTH - scene._retryQuestion.width) / 2);
        }
        if (!scene.children) return;
        for (var i = 0; i < scene.children.length; i++) {
            var c = scene.children[i];
            if (!c) continue;
            var cn = (c.constructor && c.constructor.name) || '';
            if (cn === 'Sprite_WindowCustomCursor') {
                if (!c.__wsGoLogged && c.x > 0) {
                    c.__wsGoLogged = true;
                    logLine('GO_CUR raw x=' + Math.round(c.x) + ' y=' + Math.round(c.y));
                }
                // Shift only once if still in 640px space (below shifted YES button at ~353)
                if (!c.__wsGoFixed && c.x > 0 && c.x < 330) {
                    c.__wsGoFixed = true;
                    c.x += OFFSET_X;
                }
                continue;
            }
            if (c.__wsGoFixed) continue;
            if (/^Window_/i.test(cn) && c.width > 0 && c.width <= SAFE_WIDTH) {
                c.__wsGoFixed = true;
                if (c === scene._retryQuestion || c.width >= 400) {
                    c.x = Math.round((TARGET_WIDTH - c.width) / 2);
                } else {
                    // YES (x=246) / NO (x=346) retry buttons were designed in 640px coordinates -> shift by +107!
                    c.x += OFFSET_X;
                }
            } else if (cn === 'Sprite' && c.bitmap && c.bitmap.width === SAFE_WIDTH && c.bitmap.height === SAFE_HEIGHT && c !== scene._backSprite) {
                c.__wsGoFixed = true;
                c.x = OFFSET_X;
            }
        }
        if (!_goLogged && scene._retryQuestion) {
            _goLogged = true;
            var gKeys = Object.keys(scene).filter(function(k) { return /retry|yes|no|cursor|question|select|text/i.test(k); });
            logLine('GO_KEYS: ' + gKeys.map(function(k) {
                var v = scene[k];
                return k + '=' + (v && typeof v === 'object' ? (v.constructor.name + '@' + Math.round(v.x || 0) + ',' + Math.round(v.y || 0) + ' w=' + (v.width || '?')) : String(v));
            }).join(' | '));
        }
    }

    function fixPhotoAlbumScene(scene) {
        if (!scene) return;
        var bg = scene._backgroundSprite;
        if (bg && bg.bitmap && bg.bitmap.isReady() && bg.bitmap.width > 0 && bg.bitmap.width < TARGET_WIDTH) {
            if (!bg.__wsTiled && bg.parent) {
                bg.__wsTiled = true;
                var ts = new TilingSprite(bg.bitmap);
                ts.move(0, 0, TARGET_WIDTH, TARGET_HEIGHT);
                ts.origin.x = -OFFSET_X; ts.origin.y = 0;
                ts.opacity = bg.opacity;
                var bgIdx = bg.parent.children.indexOf(bg);
                bg.parent.addChildAt(ts, bgIdx >= 0 ? bgIdx : 0);
                bg.visible = false;
                scene.__wsBgTiling = ts;
            }
        }
        if (scene.__wsBgTiling && bg) scene.__wsBgTiling.opacity = bg.opacity;
        fixDialogueWindows(scene);
    }

    function fixDialogueWindows(scene) {
        if (!scene) return;
        var wl = scene._windowLayer;
        var mw = scene._messageWindow;
        if (!mw) return;
        if (!wl || mw.parent === scene) {
            if (mw.width > 0 && mw.width < TARGET_WIDTH) {
                var targetMwX = Math.round((TARGET_WIDTH - mw.width) / 2);
                if (Math.abs(mw.x - targetMwX) >= 2) {
                    var dx = targetMwX - mw.x;
                    mw.x = targetMwX;
                    var nb0 = mw._nameWindow || mw._nameBoxWindow;
                    if (nb0 && nb0.parent === scene) nb0.x += dx;
                    if (mw._faceBoxWindowContainer) mw._faceBoxWindowContainer.x += dx;
                    if (mw._choiceWindow && mw._choiceWindow.parent === scene) mw._choiceWindow.x += dx;
                    if (mw._numberWindow && mw._numberWindow.parent === scene) mw._numberWindow.x += dx;
                    if (mw._itemWindow && mw._itemWindow.parent === scene) mw._itemWindow.x += dx;
                }
            }
            return;
        }
        var nb = mw._nameWindow || mw._nameBoxWindow;
        if (nb && nb.parent === scene) wl.addChild(nb);
        if (scene.children) {
            for (var i = scene.children.length - 1; i >= 0; i--) {
                var child = scene.children[i];
                if (child && child.constructor && child.constructor.name === 'Window_NameBox' && child.parent === scene) wl.addChild(child);
            }
        }
        if (mw._faceBoxWindowContainer) {
            var targetX = wl.x + mw.x + mw.width + 2;
            if (mw._faceBoxWindowContainer.x !== targetX && mw._faceBoxWindowContainer.x > 750) mw._faceBoxWindowContainer.x = targetX;
        }
    }

    var _escLogged = false;
    function updateBattleEscapePillarbox(scene) {
        if (!scene) return;
        var runOpacity = 0;
        var runVisible = false;
        var runPic = null;
        // 1) Read $gameScreen directly (CE997 always uses picture #92 "battle_run")
        if (typeof $gameScreen !== 'undefined' && $gameScreen && $gameScreen._pictures) {
            for (var pi = 1; pi < $gameScreen._pictures.length; pi++) {
                var gp = $gameScreen._pictures[pi];
                if (gp && gp.name && /^battle_run/i.test(gp.name().split('/').pop())) {
                    runPic = gp;
                    var gop = gp.opacity ? gp.opacity() : 0;
                    if (gop > runOpacity) runOpacity = gop;
                    runVisible = true;
                    break;
                }
            }
        }
        // 2) Fallback: scan full scene tree for Sprite_Picture "battle_run"
        if (!runVisible || runOpacity <= 0) {
            var scanRun = function(node) {
                if (!node || !node.children) return;
                for (var i = 0; i < node.children.length; i++) {
                    var ch = node.children[i];
                    if (!ch || !ch.visible) continue;
                    if (typeof Sprite_Picture !== 'undefined' && ch instanceof Sprite_Picture) {
                        var pc = ch.picture && ch.picture();
                        if (pc && pc.name && /^battle_run/i.test(pc.name().split('/').pop())) {
                            var op = Math.max(pc.opacity ? pc.opacity() : 0, ch.opacity || 0);
                            if (op > runOpacity) runOpacity = op;
                            runVisible = true;
                        }
                    } else if (ch.children && ch.children.length) scanRun(ch);
                }
            };
            scanRun(scene);
        }
        // Compute exact left/right edges of battle_run (640x480 origin=1 centered at x=427) during zoom 800% -> 100%!
        // Side bars stay 0px wide until battle_run's real edge moves inside [0..854], then glide inward in exact lockstep!
        var scaleX = 1;
        if (runPic && typeof runPic.scaleX === 'function') scaleX = Math.abs(runPic.scaleX()) / 100;
        var halfDrawW = (SAFE_WIDTH / 2) * scaleX; // 320 * scale
        var edgeL = (TARGET_WIDTH / 2) - halfDrawW; // 427 - 320*s (negative while wider than 854!)
        var edgeR = (TARGET_WIDTH / 2) + halfDrawW; // 427 + 320*s
        var barL = edgeL > 0 ? Math.min(TARGET_WIDTH, Math.ceil(edgeL) + 2) : 0;
        var barR = edgeR < TARGET_WIDTH ? Math.min(TARGET_WIDTH, Math.ceil(TARGET_WIDTH - edgeR) + 2) : 0;
        var showBars = runVisible && runOpacity > 0 && (barL > 0 || barR > 0);
        // Keep bars ABOVE _spriteset AND _windowLayer (just below _fadeSprite) so neither battleback nor edge cards show!
        if (!scene.__wsEscLeft && showBars) {
            var bmp = new Bitmap(1, 1);
            bmp.fillAll('#000000');
            var l = new Sprite(bmp); l.x = 0; l.y = 0;
            var r = new Sprite(bmp); r.y = 0;
            var fadeIdx = scene._fadeSprite ? scene.children.indexOf(scene._fadeSprite) : -1;
            var insertAt = fadeIdx >= 0 ? fadeIdx : scene.children.length;
            scene.addChildAt(l, insertAt);
            scene.addChildAt(r, insertAt);
            scene.__wsEscLeft = l;
            scene.__wsEscRight = r;
        }
        if (scene.__wsEscLeft) {
            scene.__wsEscLeft.visible = showBars && barL > 0;
            scene.__wsEscRight.visible = showBars && barR > 0;
            if (showBars) {
                scene.__wsEscLeft.x = 0;
                scene.__wsEscLeft.scale.x = barL;
                scene.__wsEscLeft.scale.y = TARGET_HEIGHT;
                scene.__wsEscLeft.opacity = Math.round(Math.min(255, runOpacity));
                scene.__wsEscRight.x = TARGET_WIDTH - barR;
                scene.__wsEscRight.scale.x = barR;
                scene.__wsEscRight.scale.y = TARGET_HEIGHT;
                scene.__wsEscRight.opacity = Math.round(Math.min(255, runOpacity));
            }
            if (showBars && runOpacity >= 200 && !_escLogged) {
                _escLogged = true;
                logLine('ESC_BARS op=' + Math.round(runOpacity) + ' sc=' + scaleX.toFixed(2) + ' barL=' + barL + ' barR=' + barR);
            }
        }
    }

    var _battleHelpLogged = false;
    function centerBattleTopWindow(win, scene) {
        if (!win || !win.width || win.width <= 0 || win.width >= TARGET_WIDTH) return;
        var p = win.parent;
        var px = (p && p !== scene && typeof p.x === 'number') ? p.x : 0;
        var targetLocalX = Math.round((TARGET_WIDTH - win.width) / 2) - px;
        if (Math.abs(win.x - targetLocalX) >= 1) win.x = targetLocalX;
    }

    function fixBattleScene(scene) {
        if (!scene) return;
        if (scene._windowLayer && !scene._windowLayer.__wsExpanded && scene._windowLayer.x !== OFFSET_X) {
            scene._windowLayer.x = OFFSET_X;
        }
        if (scene._stressBar) scene._stressBar.x = 140 + OFFSET_X;
        if (scene._lowHpOverlay && scene._lowHpOverlay.bitmap && scene._lowHpOverlay.bitmap.width > 0 && scene._lowHpOverlay.bitmap.width < TARGET_WIDTH) {
            scene._lowHpOverlay.scale.x = TARGET_WIDTH / scene._lowHpOverlay.bitmap.width;
        }
        // Fix double top box in battle: center both _helpWindow (was at 142!) and _logWindow (at 247!) on x=427
        centerBattleTopWindow(scene._helpWindow, scene);
        centerBattleTopWindow(scene._logWindow, scene);
        if (!_battleHelpLogged && scene._helpWindow && scene._helpWindow.visible) {
            _battleHelpLogged = true;
            logLine('BATTLE_HELP help=' + describeObj(scene._helpWindow) + ' p=' + (scene._helpWindow.parent ? scene._helpWindow.parent.constructor.name : '?') +
                ' | log=' + describeObj(scene._logWindow) + ' p=' + (scene._logWindow && scene._logWindow.parent ? scene._logWindow.parent.constructor.name : '?') +
                ' | skill=' + describeObj(scene._skillWindow) + ' | item=' + describeObj(scene._itemWindow));
        }
        fixFullScreenTransitionSprites(scene);
        updateBattleEscapePillarbox(scene);
        fixDialogueWindows(scene);
        if (scene._spriteset) {
            fixBattlebacks(scene._spriteset);
            fixFearEnemyOverlays(scene._spriteset);
            if (scene._spriteset._battleField) lockContainerOffset(scene._spriteset._battleField, OFFSET_X);
        }
    }

    var _seenScenes = {};
    var _seenMaps = {};
    var _originSave = null;

    var _Scene_Base_start = Scene_Base.prototype.start;
    Scene_Base.prototype.start = function() {
        _Scene_Base_start.call(this);
        var cname = (this.constructor && this.constructor.name) || '';
        if (cname === 'Scene_OmoriTitleScreen') fixTitleScreen(this);
        else if (cname === 'Scene_OmoriFile') fixOmoriFileScene(this);
        else if (cname === 'Scene_Menu') fixMenuScene(this);
        else if (/^Scene_OmoMenu(Item|Skill|Equip|Options)$/.test(cname)) fixOmoSubMenuScene(this);
        else if (cname === 'Scene_Battle') fixBattleScene(this);
        else if (cname === 'Scene_OmoriPhotoAlbum') fixPhotoAlbumScene(this);
        else if (/Gameover|GameOver|Death/i.test(cname)) fixGameoverScene(this);
        else fixDialogueWindows(this);
        if (this instanceof Scene_Map) {
            dumpFullCatalog();
            if (!_originSave && $gameMap && $gameMap._mapId && $gamePlayer) {
                _originSave = { mapId: $gameMap.mapId(), x: $gamePlayer.x, y: $gamePlayer.y };
            }
        }
        if (/Menu|Item|Skill|Equip|Status|PhotoAlbum|Gameover|GameOver|Death/i.test(cname) && !_seenScenes[cname]) {
            _seenScenes[cname] = true;
            var s = this;
            setTimeout(function() { if (SceneManager._scene === s) dumpFullScene('AUTO_' + cname); }, 350);
        }
    };

    var _Scene_Base_update = Scene_Base.prototype.update;
    Scene_Base.prototype.update = function() {
        _Scene_Base_update.call(this);
        var cname = (this.constructor && this.constructor.name) || '';
        if (cname === 'Scene_OmoriTitleScreen') fixTitleScreen(this);
        else if (cname === 'Scene_Menu') fixMenuScene(this);
        else if (/^Scene_OmoMenu(Item|Skill|Equip|Options)$/.test(cname)) fixOmoSubMenuScene(this);
        else if (cname === 'Scene_Battle') fixBattleScene(this);
        else if (cname === 'Scene_OmoriPhotoAlbum') fixPhotoAlbumScene(this);
        else if (/Gameover|GameOver|Death/i.test(cname)) fixGameoverScene(this);
        else fixDialogueWindows(this);
        if (this instanceof Scene_Map) {
            updateCutscenePillarbox(this);
            if (typeof $gameMap !== 'undefined' && $gameMap && $gameMap._mapId) {
                var mid = $gameMap.mapId();
                if (!_seenMaps[mid]) {
                    _seenMaps[mid] = true;
                    var selfMap = this;
                    setTimeout(function() { if (SceneManager._scene === selfMap) dumpFullScene('AUTO_MAP_' + mid); }, 500);
                }
            }
        }
    };

    // =========================================================================
    // DEBUG TOOLBOX (F1 panel + F2/F3/F5/F6/F7/F8/F9/F10, F4 untouched!)
    // =========================================================================
    function findMaps(regex) {
        var res = [];
        if (typeof $dataMapInfos !== 'undefined' && $dataMapInfos) {
            for (var i = 1; i < $dataMapInfos.length; i++) {
                var m = $dataMapInfos[i];
                if (m && m.name && regex.test(m.name)) res.push(i);
            }
        }
        return res;
    }

    function mapLabel(id) {
        return id + ':' + (($dataMapInfos && $dataMapInfos[id]) ? $dataMapInfos[id].name.trim() : '?');
    }

    function saveOrigin() {
        if (!$gameMap || !$gamePlayer) return;
        if (!_originSave) _originSave = { mapId: $gameMap.mapId(), x: $gamePlayer.x, y: $gamePlayer.y };
    }

    var _wsDebugSpawnPending = false;
    function findGoodSpawnTile() {
        try {
            if (typeof $gameMap === 'undefined' || !$gameMap) return null;
            var w = $gameMap.width(), h = $gameMap.height();
            if (!w || !h) return null;
            var td = $gameMap.tiledData;
            var baseLayer = null;
            if (td && td.layers) {
                for (var li = 0; li < td.layers.length; li++) {
                    var ly = td.layers[li];
                    if (ly && ly.type === 'tilelayer' && ly.visible !== false && Array.isArray(ly.data)) {
                        baseLayer = ly; break;
                    }
                }
            }
            var cx = Math.floor(w / 2), cy = Math.floor(h / 2);
            var fallback = null;
            var maxR = Math.max(w, h);
            for (var r = 0; r <= maxR; r++) {
                for (var dy = -r; dy <= r; dy++) {
                    var y = cy + dy;
                    if (y < 1 || y >= h - 1) continue;
                    for (var dx = -r; dx <= r; dx++) {
                        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
                        var x = cx + dx;
                        if (x < 1 || x >= w - 1) continue;
                        var hasTile = true;
                        if (baseLayer && baseLayer.data) {
                            hasTile = baseLayer.data[y * w + x] > 0;
                        }
                        if (!hasTile) continue;
                        if (!fallback) fallback = { x: x, y: y };
                        if ($gameMap.isPassable(x, y, 2) || $gameMap.isPassable(x, y, 4) || $gameMap.isPassable(x, y, 6) || $gameMap.isPassable(x, y, 8)) {
                            return { x: x, y: y };
                        }
                    }
                }
            }
            return fallback;
        } catch (e) { return null; }
    }

    var _Scene_Map_onMapLoaded = Scene_Map.prototype.onMapLoaded;
    Scene_Map.prototype.onMapLoaded = function() {
        _Scene_Map_onMapLoaded.call(this);
        if (_wsDebugSpawnPending) {
            _wsDebugSpawnPending = false;
            try {
                if ($gameMap && $gameMap._interpreter) $gameMap._interpreter.clear();
                if ($gameMap) { $gameMap.camTarget = $gamePlayer; $gameMap.camNorm = true; }
                var spot = findGoodSpawnTile();
                if (spot && $gamePlayer) {
                    $gamePlayer.locate(spot.x, spot.y);
                    $gamePlayer.center(spot.x, spot.y);
                    logLine('DBG_SPAWN map=' + $gameMap.mapId() + ' -> ' + spot.x + ',' + spot.y);
                }
                if (typeof $gameScreen !== 'undefined' && $gameScreen) {
                    $gameScreen.clearPictures();
                    $gameScreen.startFadeIn(1);
                    $gameScreen.startTint([0, 0, 0, 0], 1);
                }
            } catch (e) { logLine('DBG_SPAWN ERR: ' + e); }
        }
    };

    function teleportTo(mapId, x, y) {
        if (!mapId || !$gamePlayer) return;
        saveOrigin();
        try {
            if ($gameMap && $gameMap._interpreter) $gameMap._interpreter.clear();
            if ($gameMap) { $gameMap.camTarget = $gamePlayer; $gameMap.camNorm = true; }
            if (typeof $gameScreen !== 'undefined' && $gameScreen) {
                $gameScreen.clearPictures();
                $gameScreen.startFadeIn(1);
                $gameScreen.startTint([0, 0, 0, 0], 1);
            }
        } catch (e) {}
        _wsDebugSpawnPending = (x === undefined || y === undefined);
        $gamePlayer.reserveTransfer(mapId, x !== undefined ? x : 10, y !== undefined ? y : 10, 2, 0);
        if (!(SceneManager._scene instanceof Scene_Map)) SceneManager.goto(Scene_Map);
        showToast('TP -> ' + mapLabel(mapId));
        logLine('TP -> ' + mapLabel(mapId));
    }

    function returnOrigin() {
        if (!_originSave) { showToast('No origin saved yet'); return; }
        $gamePlayer.reserveTransfer(_originSave.mapId, _originSave.x, _originSave.y, 2, 0);
        if (!(SceneManager._scene instanceof Scene_Map)) SceneManager.goto(Scene_Map);
        showToast('Returned -> ' + mapLabel(_originSave.mapId));
    }

    var _catIdx = {};
    function cycleGroup(key, ids) {
        if (!ids || !ids.length) { showToast(key + ': no maps'); return; }
        var idx = (_catIdx[key] || 0) % ids.length;
        _catIdx[key] = idx + 1;
        teleportTo(ids[idx]);
        showToast(key + ' (' + (idx + 1) + '/' + ids.length + '): ' + mapLabel(ids[idx]));
    }

    // Final verification batch: the 2 fixes from this round (384 Secret Lake, 322 Fear of Heights) + 324 Fear of Drowning + 168 Theater
    var MAP_GROUPS = [
        { key: 'Secret Lake Fix (384)',   ids: [384] },
        { key: 'Fear of Heights (322)',   ids: [322] },
        { key: 'Theater Check (168)',     ids: [168] },
        { key: 'Fear of Drowning (324)',  ids: [324] }
    ];

    var _menuCycle = 0;
    function openMenuCycle() {
        var targets = [
            { name: 'Scene_Menu',         cls: typeof Scene_Menu !== 'undefined' ? Scene_Menu : null },
            { name: 'Scene_OmoMenuItem',  cls: typeof Scene_OmoMenuItem !== 'undefined' ? Scene_OmoMenuItem : null },
            { name: 'Scene_OmoMenuSkill', cls: typeof Scene_OmoMenuSkill !== 'undefined' ? Scene_OmoMenuSkill : null },
            { name: 'Scene_OmoMenuEquip', cls: typeof Scene_OmoMenuEquip !== 'undefined' ? Scene_OmoMenuEquip : null }
        ].filter(function(t) { return !!t.cls; });
        if (!targets.length) { showToast('No menu classes found'); return; }
        var t = targets[_menuCycle % targets.length];
        _menuCycle++;
        SceneManager.push(t.cls);
        showToast('F6: ' + t.name + ' (' + _menuCycle + '/' + targets.length + ')');
    }

    var _albumIds = [876, 914, 889];
    var _albumIdx = 0;
    function openAlbum(idOverride) {
        var id = idOverride || _albumIds[_albumIdx % _albumIds.length];
        if (!idOverride) _albumIdx++;
        var item = $dataItems && $dataItems[id];
        if (!item || !item.meta || !item.meta.AlbumGroup) {
            showToast('Album item ' + id + ' missing'); return;
        }
        SceneManager.push(Scene_OmoriPhotoAlbum);
        SceneManager.prepareNextScene(item, 1, 0, 1);
        showToast('Album ' + id + ': ' + item.name);
    }

    function wipePartyForGameover() {
        try {
            $gameParty.members().forEach(function(m) {
                m.setHp(0);
                m.addState(1); // Death state
                if (typeof m.refresh === 'function') m.refresh();
            });
            if (typeof BattleManager !== 'undefined') {
                if (typeof BattleManager.checkGameover === 'function') BattleManager.checkGameover();
                if (typeof BattleManager.update === 'function' && $gameParty.isAllDead()) {
                    try { BattleManager.processDefeat(); } catch (e) {}
                }
            }
            showToast('F3: Party wiped -> real Game Over (Retry YES/NO)');
        } catch (e) { logLine('GO_WIPE ERR: ' + e); }
    }

    function openGameover() {
        if (SceneManager._scene instanceof Scene_Battle) {
            wipePartyForGameover();
            return;
        }
        if (SceneManager._scene instanceof Scene_Map && !SceneManager.isSceneChanging()) {
            BattleManager.setup(20, false, false); // SproutMole x1, canLose=false -> real Game Over with Retry
            BattleManager.setEventCallback(function() {});
            SceneManager.push(Scene_Battle);
            showToast('F3: Battle started -> wiping party for real Game Over...');
            var tries = 0;
            var timer = setInterval(function() {
                tries++;
                if (SceneManager._scene instanceof Scene_Battle && !SceneManager.isSceneChanging() &&
                    (tries >= 6 || (typeof BattleManager !== 'undefined' && (BattleManager._phase === 'input' || BattleManager._phase === 'turn')))) {
                    clearInterval(timer);
                    wipePartyForGameover();
                } else if (tries >= 20 || !(SceneManager._scene instanceof Scene_Battle || SceneManager.isSceneChanging())) {
                    clearInterval(timer);
                }
            }, 250);
            return;
        }
        var cls = (typeof Scene_OmoriGameOver !== 'undefined') ? Scene_OmoriGameOver : (typeof Scene_Gameover !== 'undefined' ? Scene_Gameover : null);
        if (cls) { SceneManager.push(cls); showToast('F3: Opening ' + cls.name); }
    }

    function battleTestOrEscape() {
        if (SceneManager._scene instanceof Scene_Battle) {
            try {
                if (typeof BattleManager !== 'undefined' && typeof BattleManager.processEscape === 'function') {
                    BattleManager._escapeRatio = 100;
                    BattleManager._escapeByCommand = true;
                    BattleManager._escapeAnimationPlayed = false;
                    BattleManager.processEscape();
                    showToast('F2: Forced Escape (#4)');
                }
            } catch (e) { logLine('ESC ERR: ' + e); }
        } else if (SceneManager._scene instanceof Scene_Map && !SceneManager.isSceneChanging()) {
            BattleManager.setup(20, true, true); // SproutMole x1
            BattleManager.setEventCallback(function() {});
            SceneManager.push(Scene_Battle);
            showToast('F2: Battle start (#5) — press F2 again to Escape (#4)');
        }
    }

    var SWEEP_MAPS = [
        75, 76, 88, 89,       // #1 Crossroads (Day/Sunset), Neighbour's Room, Stump Entrance
        40, 41, 43,           // #8 Church (Day/Interior/Sunset)
        55, 56,               // #7 Shopping Center, Othermart
        46, 50, 80,           // #11 Basil's House (Day/Sunset/Night)
        97, 98, 310,          // Old Shoe Entrance/Interior, Basil's Meadow
        14, 18, 313, 314,     // #12 Player's House, Long Staircase, Player's Room (BEFORE 78!)
        168, 171,             // #14 Theater, Sweetheart's Castle Stage
        172, 173, 177, 178,   // #15 Foyer, Left Hall, Right Hall, Ballroom
        169, 394,             // Garden, Garden Edge (3rd knight lighting)
        87, 308, 388          // #13 White Space 1/2/3
    ];

    var _sweepRunning = false;
    function runAutoSweep() {
        if (_sweepRunning) { showToast('Auto-sweep already running'); return; }
        _sweepRunning = true;
        saveOrigin();
        var steps = [];
        // 1) Real OMORI Menus (no unused vanilla Scene_Status!)
        var menuDefs = [
            { name: 'Scene_Menu',         cls: typeof Scene_Menu !== 'undefined' ? Scene_Menu : null },
            { name: 'Scene_OmoMenuItem',  cls: typeof Scene_OmoMenuItem !== 'undefined' ? Scene_OmoMenuItem : null },
            { name: 'Scene_OmoMenuSkill', cls: typeof Scene_OmoMenuSkill !== 'undefined' ? Scene_OmoMenuSkill : null },
            { name: 'Scene_OmoMenuEquip', cls: typeof Scene_OmoMenuEquip !== 'undefined' ? Scene_OmoMenuEquip : null }
        ];
        menuDefs.forEach(function(md) {
            if (typeof md.cls === 'function') {
                steps.push({ label: md.name, fn: function() { SceneManager.push(md.cls); } });
                steps.push({ label: 'dump ' + md.name, fn: function() { dumpFullScene('SWEEP_' + md.name); SceneManager.pop(); } });
            }
        });
        // 2) Photo Albums (DW 876, FA 914, BS 889)
        [876, 914, 889].forEach(function(aid) {
            if ($dataItems && $dataItems[aid] && $dataItems[aid].meta && $dataItems[aid].meta.AlbumGroup) {
                steps.push({ label: 'Album ' + aid, fn: function() { SceneManager.push(Scene_OmoriPhotoAlbum); SceneManager.prepareNextScene($dataItems[aid], 1, 0, 1); } });
                steps.push({ label: 'dump Album ' + aid, fn: function() { dumpFullScene('SWEEP_ALBUM_' + aid); SceneManager.pop(); } });
            }
        });
        // 3) Exact reported bug maps from ALL_MAPS
        SWEEP_MAPS.forEach(function(mid) {
            steps.push({ label: 'Map ' + mapLabel(mid), fn: function() {
                try { if ($gameMap && $gameMap._interpreter) $gameMap._interpreter.clear(); } catch (e) {}
                $gamePlayer.reserveTransfer(mid, 10, 10, 2, 0);
                if (!(SceneManager._scene instanceof Scene_Map)) SceneManager.goto(Scene_Map);
            } });
            steps.push({ label: 'dump Map ' + mid, fn: function() {
                dumpFullScene('SWEEP_MAP_' + mid);
                if (mid === 313 || mid === 314 || mid === 168 || mid === 308 || mid === 55 || mid === 46) {
                    logCamState('SWEEP_' + mid);
                }
            } });
        });
        // 4) Return to origin
        steps.push({ label: 'Restore origin', fn: function() { returnOrigin(); } });

        var idx = 0;
        function next() {
            if (idx >= steps.length) {
                _sweepRunning = false;
                showToast('AUTO-SWEEP DONE! Saved to latest.log', 5000);
                logLine('===== AUTO-SWEEP COMPLETE (' + steps.length + ' steps) =====');
                return;
            }
            var st = steps[idx++];
            showToast('SWEEP ' + idx + '/' + steps.length + ': ' + st.label, 900);
            try { st.fn(); } catch (e) { logLine('SWEEP ERR @' + st.label + ': ' + e); }
            var delay = /^Map /.test(st.label) ? 1200 : 750;
            setTimeout(next, delay);
        }
        logLine('===== AUTO-SWEEP START (' + steps.length + ' steps) =====');
        next();
    }

    function togglePanel() {
        var panel = document.getElementById('wsDebugPanel');
        if (panel) {
            panel.style.display = (panel.style.display === 'none') ? 'block' : 'none';
            return;
        }
        panel = document.createElement('div');
        panel.id = 'wsDebugPanel';
        panel.style.cssText = 'position:fixed;top:8px;left:8px;z-index:100000;background:rgba(10,10,16,0.92);color:#fff;font:12px monospace;padding:8px;border:2px solid #fff;max-height:92vh;overflow-y:auto;width:270px;pointer-events:auto;';
        panel.addEventListener('mousedown', function(e) { e.stopPropagation(); });
        panel.addEventListener('click', function(e) { e.stopPropagation(); });

        var title = document.createElement('div');
        title.style.cssText = 'font-weight:bold;margin-bottom:6px;border-bottom:1px solid #666;padding-bottom:4px;';
        title.textContent = 'OMORI 16:9 Debug Toolbox (F1 hide)';
        panel.appendChild(title);

        function addBtn(label, bg, fn) {
            var b = document.createElement('button');
            b.textContent = label;
            b.style.cssText = 'display:block;width:100%;text-align:left;margin:3px 0;padding:4px 6px;background:' + (bg || '#222') + ';color:#fff;border:1px solid #888;cursor:pointer;font:11px monospace;';
            b.onclick = function(e) { e.stopPropagation(); e.preventDefault(); try { fn(); } catch (err) { logLine('BTN ERR: ' + err); } };
            panel.appendChild(b);
        }

        addBtn('⚡ AUTO-SWEEP (all maps+menus -> log)', '#1a5a2a', function() { panel.style.display = 'none'; runAutoSweep(); });
        addBtn('F7: Dump Current Scene', '#2c3e66', function() { dumpFullScene('F7_BTN'); logCamState('F7_BTN'); showToast('Dumped to latest.log'); });
        addBtn('F2: Battle Start / Force Escape', '#5a2222', battleTestOrEscape);
        addBtn('F3: Game Over / Death Screen (#16)', '#5a2244', openGameover);
        addBtn('F6: Escape Menu / Sub-menus (#3,#6)', '#443366', openMenuCycle);
        addBtn('Album #1 Dreamworld (876)', '#224455', function() { openAlbum(876); });
        addBtn('Album #2 Faraway (914) (#9)', '#224455', function() { openAlbum(914); });
        addBtn('Album #3 BlackSpace (889)', '#224455', function() { openAlbum(889); });
        MAP_GROUPS.forEach(function(g) {
            addBtn('Map: ' + g.key, '#282828', function() { cycleGroup(g.key, g.ids); });
        });
        addBtn('F9: Return to Origin', '#444411', returnOrigin);
        addBtn('Close (F1)', '#333', function() { panel.style.display = 'none'; });

        document.body.appendChild(panel);
    }

    var _f8Idx = 0;
    window.addEventListener('keydown', function(ev) {
        try {
            var k = ev.key, kc = ev.keyCode;
            if (k === 'F1' || kc === 112) { ev.preventDefault(); togglePanel(); }
            else if (k === 'F2' || kc === 113) { ev.preventDefault(); battleTestOrEscape(); }
            else if (k === 'F3' || kc === 114) { ev.preventDefault(); openGameover(); }
            else if (k === 'F5' || kc === 116) { ev.preventDefault(); openAlbum(); }
            else if (k === 'F6' || kc === 117) { ev.preventDefault(); openMenuCycle(); }
            else if (k === 'F7' || kc === 118) { dumpFullScene('F7'); logCamState('F7'); showToast('F7: Saved to latest.log'); try { if (typeof SoundManager !== 'undefined') SoundManager.playOk(); } catch (e) {} }
            else if (k === 'F8' || kc === 119) {
                var g = MAP_GROUPS[_f8Idx % MAP_GROUPS.length];
                _f8Idx++;
                cycleGroup(g.key, g.ids);
            }
            else if (k === 'F9' || kc === 120) { returnOrigin(); }
            else if (k === 'F10' || kc === 121) { ev.preventDefault(); runAutoSweep(); }
        } catch (e) { logLine('KEY ERR: ' + e); }
    });
})();
