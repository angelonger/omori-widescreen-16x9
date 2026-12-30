//=============================================================================
// OmoriWidescreen.js (OneLoader pre_window_onload mod)
// v1.2.7 — True 16:9 widescreen (854x480) for OMORI (Steam)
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

    var OVERLAY_PIC_RE = /(black_screen|white_screen|red_screen|bs_black_screen|dark_overlay|white_overlay|lighting_overlay|perfect_overlay|fear_hands_effect|fear_spiders_effect|fear-water-spotlight|bs_mari_window_overlay|!battle_fear_of_dark|dark_road_path_gradient|photo_shadow|!red_space|fear_hair|vignette|shadow_overlay|dim_overlay|lighting|sunlight|moonlight|ambience|sw_thorns|something_border|red_hands_attack|something_attack|fog|mist|haze|glow|aura|bloom|tint|shade|gradient|lens|ambient|atmosphere|rain|snow|dust|noise|static|glitch|dusk|sunset|dawn|darkness|blackout|flash|fade)/i;
    var NON_STRETCH_PIC_RE = /^(bs_omori_face_shadow|hero_introlI?|aubrey_intro|kel_intro_small|sw_movie_)/i;
    var LETTERBOX_RE   = /((black|white|red|dark)_?(bar|bars|border|strip|band)|letterbox|cinema|widescreen|wide_top|wide_bottom)/i;
    var FEAR_ENEMY_RE  = /!battle_(something|fear)/i;
    var INDOOR_MAP_RE  = /(house|home|room|interior|bedroom|living|kitchen|bathroom|memory|church|basil.*plea|stay for basil|photo frame|theater|theatre|stage|foyer|\bhall(way)?\b|castle|ballroom|shoe|dungeon|library|gallery|quarter)/i;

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
        patchHangmanWindows();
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
    Spriteset_Map.prototype.updateTilemap = function() {
        _Spriteset_Map_updateTilemap.call(this);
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
                if (Math.abs(dx) >= 4 && Math.abs(dx) < 400) { sw.x += dx; sw.__wsCentered = true; }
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
        if (NON_STRETCH_PIC_RE.test(base)) return false;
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
        if (typeof pic.isPinnedToMap === 'function' && pic.isPinnedToMap()) return true;
        if (typeof pic.isParallax === 'function' && pic.isParallax()) return true;
        if (pic._isParallax || pic._parallax || pic._parallaxPic) return true;
        if (typeof pic.x === 'function' && Math.abs(pic.x()) > TARGET_WIDTH) return true;
        return false;
    }

    // lighting_overlay.png is 1920x960, BUT only [0..640] (or the current 640px frame) has painted lighting!
    // Widening frame.width to 854 still left [640..854] empty/dark (verified on BASIL'S MEADOW screenshot!).
    // Fix: keep frame.width at its painted 640px width and scale X smoothly to fill 854px (1.334x).
    function stretchWideOverlayFrame(spr, pic) {
        if (!spr || !pic || !spr.bitmap || !spr.bitmap.isReady()) return;
        if (!isOverlayPicture(pic, spr)) return;
        var bw = spr.bitmap.width;
        if (bw < TARGET_WIDTH || !spr._frame) return;
        var fw = spr._frame.width || 0;
        if (fw >= 600 && fw < TARGET_WIDTH) {
            spr.scale.x = Math.max(spr.scale.x, TARGET_WIDTH / fw);
        }
    }

    var BATTLE_TRANSITION_RE = /^(battle_transition_curtain|bt_[a-z0-9_]+|humphrey_border)/i;

    var _Sprite_Picture_updatePosition = Sprite_Picture.prototype.updatePosition;
    Sprite_Picture.prototype.updatePosition = function() {
        _Sprite_Picture_updatePosition.call(this);
        var pic = this.picture && this.picture();
        if (!pic || !this.bitmap || !this.bitmap.isReady() || this.bitmap.width <= 0) return;
        var bw = this.bitmap.width;
        var pname = pic.name && pic.name();
        var base = pname ? pname.split('/').pop() : '';
        var parentX = (this.parent && typeof this.parent.x === 'number') ? this.parent.x : 0;
        if (isWorldParallaxPicture(pic, this)) {
            this.x -= parentX;
            this.__wsWpAppliedX = this.x;
            return;
        }
        // Encounter transitions (battle_transition_curtain, bt_faraway, bt_general, bt_serious, etc.):
        // Y animates vertically off-screen -> only fix X and scale.x!
        if (BATTLE_TRANSITION_RE.test(base)) {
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
        // 2) Fallback: undo _pictureContainer's +107 shift if a plugin overwrote x outside updatePosition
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
        var isCurtainDrop = BATTLE_TRANSITION_RE.test(base);
        var isEscapePic = /^battle_run/i.test(base);
        // NOTE: battle_run is NOT stretched anymore (keeps crisp native aspect ratio; black side bars cover x=0..107 / 747..854!)
        var ov = !isWorldPic && !isEscapePic && bw < TARGET_WIDTH && isOverlayPicture(pic, this);
        var lb = !isWorldPic && !isEscapePic && !ov && bw < TARGET_WIDTH && isLetterboxPicture(pic, this);
        if (isCurtainDrop && bw < TARGET_WIDTH) {
            this.scale.x = Math.max(this.scale.x, TARGET_WIDTH / bw);
        } else if (ov) {
            this.scale.x = Math.max(this.scale.x, TARGET_WIDTH / bw);
            this.scale.y = Math.max(this.scale.y, TARGET_HEIGHT / bh);
        } else if (!isWorldPic && !isEscapePic && /^fear_hair/i.test(base) && bw >= TARGET_WIDTH) {
            // M90 / M324 zoom fear_hair (1024x1024) down to 65% (666px) -> clamp minimum cover to 854x480 keeping native 1:1 ratio!
            var fhMin = Math.max(TARGET_WIDTH / bw, TARGET_HEIGHT / bh);
            this.scale.x = Math.max(this.scale.x, fhMin);
            this.scale.y = Math.max(this.scale.y, fhMin);
        } else if (lb) {
            this.scale.x = Math.max(this.scale.x, TARGET_WIDTH / bw);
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

        // 2) Opaque 4:3 (and 630..730px) cutscene CG pictures (e.g. White Egret Orchid #10, hero_introl 640x835,
        //    eyes_open[5x4] 640x480 frame, 04_stargazing 720x480, bs_mari_parallax 676x815, 640x461 sheets!)
        var cgOp = 0;
        var cgBarW = OFFSET_X + 1;
        var checkNode = function(node) {
            if (cgOp >= 255 || !node || !node.children) return;
            for (var i = 0; i < node.children.length; i++) {
                var ch = node.children[i];
                if (!ch || !ch.visible) continue;
                if (typeof Sprite_Picture !== 'undefined' && ch instanceof Sprite_Picture) {
                    var pc = ch.picture && ch.picture();
                    if (pc && pc.name && pc.name() && ch.bitmap && ch.bitmap.isReady()) {
                        var fx = (ch._frame && ch._frame.width > 0) ? ch._frame.x : 0;
                        var fy = (ch._frame && ch._frame.height > 0) ? ch._frame.y : 0;
                        var bw = (ch._frame && ch._frame.width > 0) ? ch._frame.width : ch.bitmap.width;
                        var bh = (ch._frame && ch._frame.height > 0) ? ch._frame.height : ch.bitmap.height;
                        if (bw >= 630 && bw <= 730 && bh >= 455 && pc.opacity() > 0 && pc.blendMode() === 0 && !isOverlayPicture(pc, ch) && !isLetterboxPicture(pc, ch) && !isWorldParallaxPicture(pc, ch) && !BATTLE_TRANSITION_RE.test(pc.name().split('/').pop())) {
                            try {
                                var cyTop = Math.max(0, Math.min(ch.bitmap.height - 1, Math.round(fy + Math.max(0, -ch.y) + 4)));
                                var cyBot = Math.max(0, Math.min(ch.bitmap.height - 1, Math.round(fy + Math.max(0, -ch.y) + Math.min(bh, 455) - 5)));
                                if (ch.bitmap.getAlphaPixel(fx + 4, cyTop) >= 220 && ch.bitmap.getAlphaPixel(fx + bw - 5, cyBot) >= 220) {
                                    var bwDraw = bw * Math.abs((ch.scale && ch.scale.x) || 1);
                                    if (bwDraw < TARGET_WIDTH) {
                                        var desiredBarW = Math.max(0, Math.floor((TARGET_WIDTH - bwDraw) / 2)) + 1;
                                        if (bw > 650 && pc.origin() === 0 && Math.abs(pc.x()) <= 10) {
                                            var pX = (ch.parent && typeof ch.parent.x === 'number') ? ch.parent.x : 0;
                                            ch.x = Math.round((TARGET_WIDTH - bwDraw) / 2) - pX;
                                        }
                                        if (pc.opacity() > cgOp) { cgOp = Math.round(pc.opacity()); cgBarW = desiredBarW; }
                                        else if (pc.opacity() === cgOp && desiredBarW < cgBarW) { cgBarW = desiredBarW; }
                                    }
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
                scene.__wsPillarLeft.x = 0;
                scene.__wsPillarLeft.scale.x = cgBarW;
                scene.__wsPillarLeft.scale.y = TARGET_HEIGHT;
                scene.__wsPillarLeft.opacity = cgOp;
                scene.__wsPillarRight.x = TARGET_WIDTH - cgBarW;
                scene.__wsPillarRight.scale.x = cgBarW;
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

    function centerVideosContainer(vc) {
        if (!vc || !vc.children) return;
        var hasNarrowPlaying = false;
        var minSideBar = OFFSET_X;
        var maxOp = 0;
        for (var i = 0; i < vc.children.length; i++) {
            var v = vc.children[i];
            if (!v || v === vc.__wsVidBarL || v === vc.__wsVidBarR) continue;
            var vw = v.width || (v.texture && v.texture.baseTexture ? v.texture.baseTexture.width : 0);
            if (vw > 0 && vw < TARGET_WIDTH) {
                var vx = Math.round((TARGET_WIDTH - vw) / 2);
                v.x = vx;
                if (v.visible !== false && (v.alpha === undefined || v.alpha > 0) && (v.opacity === undefined || v.opacity > 0)) {
                    var src = v.texture && v.texture.baseTexture ? v.texture.baseTexture.source : null;
                    var ready = !src || !src.readyState || src.readyState >= 2;
                    if (ready) {
                        hasNarrowPlaying = true;
                        minSideBar = Math.max(0, vx + 1);
                        var op = (v.opacity !== undefined ? v.opacity : 255) * (v.alpha !== undefined ? v.alpha : 1);
                        if (op > maxOp) maxOp = op;
                    }
                }
            } else if (vw >= TARGET_WIDTH) {
                v.x = 0;
            }
        }
        if (hasNarrowPlaying && !vc.__wsVidBarL) {
            var bmp = new Bitmap(1, 1);
            bmp.fillAll('#000000');
            var bl = new Sprite(bmp); bl.x = 0; bl.y = 0;
            var br = new Sprite(bmp); br.y = 0;
            vc.addChildAt(bl, 0);
            vc.addChildAt(br, 0);
            vc.__wsVidBarL = bl;
            vc.__wsVidBarR = br;
        }
        if (vc.__wsVidBarL) {
            vc.__wsVidBarL.visible = hasNarrowPlaying && minSideBar > 0;
            vc.__wsVidBarR.visible = hasNarrowPlaying && minSideBar > 0;
            if (hasNarrowPlaying) {
                vc.__wsVidBarL.x = 0;
                vc.__wsVidBarL.scale.x = minSideBar;
                vc.__wsVidBarL.scale.y = TARGET_HEIGHT;
                vc.__wsVidBarL.opacity = Math.round(maxOp);
                vc.__wsVidBarR.x = TARGET_WIDTH - minSideBar;
                vc.__wsVidBarR.scale.x = minSideBar;
                vc.__wsVidBarR.scale.y = TARGET_HEIGHT;
                vc.__wsVidBarR.opacity = Math.round(maxOp);
            }
        }
    }

    var _Spriteset_Base_update = Spriteset_Base.prototype.update;
    Spriteset_Base.prototype.update = function() {
        _Spriteset_Base_update.call(this);
        if (this._videosContainer) centerVideosContainer(this._videosContainer);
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

    // Scale screen-space (position === 3) battle animations cleanly to 854x480 without changing duration:
    // - Portrait-on-black fullscreen animations (CALM DOWN, FOCUS, PERSIST, OVERCOME, BROKEN ..., ENGULF OMORI):
    //   keep native crisp 1:1 proportions (scale.x = 1) and fill the side bars pure black (0..854)!
    // - Multi-tile fullscreen effects (SPIDER WEBS, BLAST MUSIC, ACS RELEASE ENERGY, etc.):
    //   stretch container scale.x = 854/640 (1.334x) so tiles stay seamless edge-to-edge!
    // - Single/dual projectile & portrait-hit animations (REBOUND, CURVEBALL, SWING MACE, SPROUTMOLE RUN):
    //   scale cell X positions by 356/249 (1.430x) so hits land dead-center on portraits (x=71 & x=783)
    //   while keeping the ball/mace/character unstretched and crisp!
    var ANIM_SCREEN_SCALE_X = TARGET_WIDTH / SAFE_WIDTH;                    // 1.334375
    var ANIM_PORTRAIT_SCALE_X = (TARGET_WIDTH / 2 - 71) / (SAFE_WIDTH / 2 - 71); // 356 / 249 = 1.429719

    function isPortraitBlackBgAnim(anim) {
        if (!anim) return false;
        var b1 = String(anim.animation1Name || '');
        var b2 = String(anim.animation2Name || '');
        var nm = String(anim.name || '');
        if (/^(o_facesets|e_engulf_omori)/i.test(b1) || /^(o_facesets|e_engulf_omori)/i.test(b2)) return true;
        if (/^(BROKEN\s+)?(CALM\s+DOWN|FOCUS|PERSIST|OVERCOME)\b/i.test(nm)) return true;
        return false;
    }

    function ensureAnimBlackBackdrop(animSpr, show) {
        if (!animSpr) return;
        if (show && !animSpr.__wsBlackL) {
            var bmp = new Bitmap(1, 1);
            bmp.fillAll('#000000');
            var l = new Sprite(bmp);
            var r = new Sprite(bmp);
            l.x = -TARGET_WIDTH / 2;
            l.y = -TARGET_HEIGHT / 2;
            l.scale.x = OFFSET_X + 2;
            l.scale.y = TARGET_HEIGHT;
            r.x = SAFE_WIDTH / 2 - 2;
            r.y = -TARGET_HEIGHT / 2;
            r.scale.x = OFFSET_X + 2;
            r.scale.y = TARGET_HEIGHT;
            animSpr.addChildAt(l, 0);
            animSpr.addChildAt(r, 0);
            animSpr.__wsBlackL = l;
            animSpr.__wsBlackR = r;
        }
        if (animSpr.__wsBlackL) {
            var vis = !!(show && animSpr.visible !== false);
            animSpr.__wsBlackL.visible = vis;
            animSpr.__wsBlackR.visible = vis;
        }
    }

    function getAnimationMaxCells(anim) {
        if (!anim || !anim.frames) return 0;
        if (typeof anim.__wsMaxCells === 'number') return anim.__wsMaxCells;
        var mc = 0;
        for (var fi = 0; fi < anim.frames.length; fi++) {
            var fr = anim.frames[fi];
            if (!fr) continue;
            var cnt = 0;
            for (var ci = 0; ci < fr.length; ci++) {
                if (fr[ci] && fr[ci][0] >= 0) cnt++;
            }
            if (cnt > mc) mc = cnt;
        }
        anim.__wsMaxCells = mc;
        return mc;
    }

    if (typeof Sprite_Animation !== 'undefined') {
        var _Sprite_Animation_updatePosition = Sprite_Animation.prototype.updatePosition;
        Sprite_Animation.prototype.updatePosition = function() {
            _Sprite_Animation_updatePosition.call(this);
            if (this._animation && this._animation.position === 3) {
                if (typeof Sprite_Battle_Animation === 'undefined' || !(this instanceof Sprite_Battle_Animation)) {
                    var px = (this.parent && typeof this.parent.x === 'number') ? this.parent.x : 0;
                    this.x = (TARGET_WIDTH / 2) - px;
                }
                if (isPortraitBlackBgAnim(this._animation)) {
                    if (this.scale) this.scale.x = 1;
                    ensureAnimBlackBackdrop(this, true);
                } else {
                    ensureAnimBlackBackdrop(this, false);
                    if (this.scale) {
                        var mc = getAnimationMaxCells(this._animation);
                        this.scale.x = (mc >= 3) ? ANIM_SCREEN_SCALE_X : 1;
                    }
                }
            } else {
                ensureAnimBlackBackdrop(this, false);
                if (this.scale && this.scale.x !== 1) this.scale.x = 1;
            }
        };

        var _Sprite_Animation_updateCellSprite = Sprite_Animation.prototype.updateCellSprite;
        Sprite_Animation.prototype.updateCellSprite = function(sprite, cell) {
            _Sprite_Animation_updateCellSprite.call(this, sprite, cell);
            if (cell && cell[0] >= 0 && this._animation && this._animation.position === 3) {
                if (isPortraitBlackBgAnim(this._animation)) return; // keep exact 1:1 native art inside black pillarbox!
                var mc = getAnimationMaxCells(this._animation);
                if (mc < 3) {
                    sprite.x *= ANIM_PORTRAIT_SCALE_X;
                }
                if (cell[3] >= 250 && mc < 3 && sprite.scale) {
                    sprite.scale.x *= ANIM_SCREEN_SCALE_X;
                }
            }
        };
    }

    if (typeof Sprite_Battle_Animation !== 'undefined' && Sprite_Battle_Animation.prototype.updatePosition) {
        var _SBA_updatePosition = Sprite_Battle_Animation.prototype.updatePosition;
        Sprite_Battle_Animation.prototype.updatePosition = function() {
            _SBA_updatePosition.call(this);
            if (this._animation && this._animation.position === 3) {
                if (isPortraitBlackBgAnim(this._animation)) {
                    if (this.scale) this.scale.x = 1;
                    ensureAnimBlackBackdrop(this, true);
                } else {
                    ensureAnimBlackBackdrop(this, false);
                    if (this.scale) {
                        var mc = getAnimationMaxCells(this._animation);
                        this.scale.x = (mc >= 3) ? ANIM_SCREEN_SCALE_X : 1;
                    }
                }
            } else {
                ensureAnimBlackBackdrop(this, false);
                if (this.scale && this.scale.x !== 1) this.scale.x = 1;
            }
        };
    }

    // Patch Hangman right-body & bottom-word windows to build inside the 640px safe box (no gap or right clip)!
    function patchHangmanWindows() {
        if (typeof Scene_OmoBlackLetterMenu === 'undefined') return;
        ['createHangmanBodyWindow', 'createHangmanWordWindow'].forEach(function(fnName) {
            var orig = Scene_OmoBlackLetterMenu.prototype[fnName];
            if (typeof orig !== 'function' || orig.__wsHmPatched) return;
            var wrapped = function() {
                var savedW = Graphics._width;
                var savedBox = Graphics.boxWidth;
                try {
                    Graphics._width = SAFE_WIDTH;
                    Graphics.boxWidth = SAFE_WIDTH;
                    return orig.apply(this, arguments);
                } finally {
                    Graphics._width = savedW;
                    Graphics.boxWidth = savedBox;
                }
            };
            wrapped.__wsHmPatched = true;
            Scene_OmoBlackLetterMenu.prototype[fnName] = wrapped;
        });
    }

    function fixBlackLetterMenuScene(scene) {
        if (!scene) return;
        patchHangmanWindows();
        if (scene._windowContainer) scene._windowContainer.x = OFFSET_X;
        if (scene._hangmanBodyWindow) {
            scene._hangmanBodyWindow.x = SAFE_WIDTH - scene._hangmanBodyWindow.width;
        }
        if (scene._hangmanWordWindow) {
            scene._hangmanWordWindow.x = 0;
            if (scene._hangmanWordWindow.width > SAFE_WIDTH) scene._hangmanWordWindow.width = SAFE_WIDTH;
        }
    }

    function fixBlackLetterMapScene(scene) {
        if (scene && scene._mapSprite) {
            var mw = scene._mapSprite.width || SAFE_WIDTH;
            if (mw > 0 && mw <= SAFE_WIDTH + 10) scene._mapSprite.x = OFFSET_X;
        }
    }

    function fixOmoriQuestScene(scene) {
        if (!scene) return;
        if (scene._questHeaderWindow) scene._questHeaderWindow.x = OFFSET_X;
        if (scene._questTypesWindows) scene._questTypesWindows.x = OFFSET_X;
        if (scene._questListWindow) scene._questListWindow.x = OFFSET_X + (scene._questTypesWindows ? (scene._questTypesWindows.width + 2) : 0);
        fixDialogueWindows(scene);
    }

    function fixOmoriBestiaryScene(scene) {
        if (!scene) return;
        if (scene._enemyWindow) scene._enemyWindow.x = OFFSET_X;
        var safeRight = TARGET_WIDTH - OFFSET_X;
        if (scene._enemyNameWindow) scene._enemyNameWindow.x = safeRight - scene._enemyNameWindow.width;
        if (scene._enemyListWindow) scene._enemyListWindow.x = safeRight - scene._enemyListWindow.width;
        if (scene._enemyTextWindow) scene._enemyTextWindow.x = safeRight - scene._enemyTextWindow.width;
    }

    // All 4 minigames forgot `.prototype.constructor = ...`, so `constructor.name` is 'Scene_MenuBase'!
    // Detect with `instanceof`, shift the entire scene container by +OFFSET_X (keeping WindowLayer at 0 local = 107 world),
    // and add opaque black pillarbox bars covering [-107..0] and [640..747] so dynamic sprites & frames stay crisp and centered!
    function isMinigameScene(scene) {
        if (!scene) return false;
        if (typeof Scene_Snake !== 'undefined' && scene instanceof Scene_Snake) return true;
        if (typeof Scene_SpaceInvader !== 'undefined' && scene instanceof Scene_SpaceInvader) return true;
        if (typeof Scene_PetRocks !== 'undefined' && scene instanceof Scene_PetRocks) return true;
        if (typeof Scene_BlackJack !== 'undefined' && scene instanceof Scene_BlackJack) return true;
        return false;
    }

    function fixMinigameScene(scene) {
        if (!scene) return;
        scene.x = OFFSET_X;
        if (scene._windowLayer && scene._windowLayer.x !== 0) scene._windowLayer.x = 0;
        if (scene._fadeSprite) scene._fadeSprite.x = -OFFSET_X;
        if (scene.children) {
            for (var i = 0; i < scene.children.length; i++) {
                var ch = scene.children[i];
                if (ch && ch.constructor && ch.constructor.name === 'ScreenSprite') {
                    ch.x = -OFFSET_X;
                }
            }
        }
        if (!scene.__wsMgBarL) {
            var bmp = new Bitmap(1, 1);
            bmp.fillAll('#000000');
            var bl = new Sprite(bmp); bl.x = -OFFSET_X; bl.y = 0;
            bl.scale.x = OFFSET_X + 1; bl.scale.y = TARGET_HEIGHT;
            var br = new Sprite(bmp); br.x = SAFE_WIDTH - 1; br.y = 0;
            br.scale.x = OFFSET_X + 2; br.scale.y = TARGET_HEIGHT;
            var fadeIdx = scene._fadeSprite ? scene.children.indexOf(scene._fadeSprite) : -1;
            var insertAt = fadeIdx >= 0 ? fadeIdx : scene.children.length;
            scene.addChildAt(bl, insertAt);
            scene.addChildAt(br, insertAt);
            scene.__wsMgBarL = bl;
            scene.__wsMgBarR = br;
        } else if (scene.children) {
            var fIdx = scene._fadeSprite ? scene.children.indexOf(scene._fadeSprite) : -1;
            var topIdx = fIdx >= 0 ? fIdx - 1 : scene.children.length - 1;
            if (scene.children.indexOf(scene.__wsMgBarL) < topIdx - 1) {
                scene.removeChild(scene.__wsMgBarL);
                scene.removeChild(scene.__wsMgBarR);
                var ins = scene._fadeSprite ? scene.children.indexOf(scene._fadeSprite) : scene.children.length;
                scene.addChildAt(scene.__wsMgBarL, ins);
                scene.addChildAt(scene.__wsMgBarR, ins);
            }
        }
    }

    function fixOmoriShopScene(scene) {
        if (!scene) return;
        var safeLeft = 16 + OFFSET_X;                    // 123 (flush with centered message window)
        var safeRight = TARGET_WIDTH - 16 - OFFSET_X;    // 731 (flush with centered message window)
        if (scene._shopHeaderWindow) scene._shopHeaderWindow.x = safeLeft;
        if (scene._itemListWindow) scene._itemListWindow.x = safeLeft;
        if (scene._goldWindow) scene._goldWindow.x = safeRight - scene._goldWindow.width;
        if (scene._totalWindow) scene._totalWindow.x = safeRight - scene._totalWindow.width;
        if (scene._messageWindow) {
            scene._messageWindow.x = safeLeft;
            if (scene._shopKeeperSprite) {
                scene._shopKeeperSprite.x = (scene._messageWindow.x + scene._messageWindow.width) - scene._shopKeeperSprite.width - 50;
            }
            var nb = scene._messageWindow._nameWindow || scene._messageWindow._nameBoxWindow;
            if (nb && nb.parent === scene && nb.visible && nb.openness > 0) {
                var maxNbX = TARGET_WIDTH - (nb.width || 0);
                if (nb.x > maxNbX) nb.x = maxNbX;
                if (nb.x < safeLeft && nb.x >= -10) nb.x = safeLeft;
            }
        }
        fixDialogueWindows(scene);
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
        40:  'church',       // CHURCH (DAY)           20x32 (640px) — clean trees, wires, bushes; no duplicated signs/cones/poles!
        43:  'church',       // CHURCH (SUNSET)        20x32 (640px)
        85:  'church',       // CHURCH (NIGHT)         20x32 (640px)
        41:  'clamp',        // CHURCH INTERIOR (DAY)  21x37 (672px)
        75:  'smart',        // CROSSROADS (DAY)       21x53 (672px)
        76:  'smart',        // CROSSROADS (SUNSET)    21x53 (672px)
        89:  'smart',        // STUMP ENTRANCE         21x30 (672px)
        90:  'north_coast',  // NORTH COAST            20x57 (640px) — clean ocean + beach + aligned forest (no sliced trees/rocks!)
        97:  'smart',        // OLD SHOE ENTRANCE      24x33 (768px)
        178: 'clamp',        // BALLROOM               25x43 (800px)
        179: 'clamp',        // KITCHEN                26x29 (832px) — clean black side walls
        190: 'clamp_ground', // DEEP WELL ENTRANCE     25x27 (800px) — clamp water+waterfall, skip sparse edge trees!
        211: 'underwater_hwy', // UNDERWATER HIGHWAY   24x50 (768px) — seamless vertical bridge + clean horizontal highway/sand (no dup taxi/corals!)
        212: 'trench',       // TRENCH                 22x64 (704px) — dark ocean edge-to-edge (no black bars, no dup coral walls!)
        309: 'pillarbox',    // SOMETHING BATTLE STAGE 23x19 (736px) — pure black sides
        310: 'smart',        // BASIL'S MEADOW         25x120 (800px)
        311: 'pillarbox',    // PLAYERS LIVING ROOM    20x25 (640px) — avoid cloning floating ceiling fan
        313: 'clamp',        // LONG STAIRCASE         21x60 (672px)
        322: 'pillarbox',    // FEAR OF HEIGHTS        21x114 (672px) — clean black abyss sides (no cloned stair rails)
        324: 'pillarbox',    // FEAR OF DROWNING       21x114 (672px) — clean black abyss sides
        387: 'pillarbox',    // MEMORY - LIVING ROOM   20x25 (640px) — match PLAYERS LIVING ROOM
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
        if (mode === 'smart' || mode === 'repeat2' || mode === 'mirror' || mode === 'church' || mode === 'north_coast' || mode === 'underwater_hwy' || mode === 'trench') {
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
            var lname = String(ly.name || '').trim().toUpperCase();
            var isCollision = (ly.visible === false) || !!(ly.properties && ly.properties.collision);
            var isBaseGround = (li === 0);
            var isWaterGround = isBaseGround || (mode === 'clamp_ground' && /^GROUND\s*-\s*II$/i.test(lname));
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
                if (mode === 'trench' && !isCollision) {
                    // M212 TRENCH: y=0..16 keeps bubbles + smooth fade gradient (215/247/279) edge-to-edge;
                    // y>=17 fills pure black abyss (6784) with zero vertical bubble cutout & zero floating cliff ledge (y=43..45)!
                    for (var tx = 0; tx < pad; tx++) {
                        var tlg = 0, trg = 0;
                        if (isBaseGround) {
                            if (y <= 16) {
                                tlg = ly.data[srcRow];
                                trg = ly.data[srcRow + origW - 1];
                            } else {
                                tlg = 6784;
                                trg = 6784;
                            }
                        }
                        newData[dstRow + tx] = tlg;
                        newData[dstRow + pad + origW + tx] = trg;
                    }
                    continue;
                }
                if (mode === 'church' && !isCollision) {
                    // Hand-tuned clean extension for CHURCH (40/43/85) matched by layer name (85 has 16 layers):
                    for (var cx = 0; cx < pad; cx++) {
                        var lg = 0, rg = 0;
                        if (lname === 'GROUND - I') {
                            lg = ly.data[srcRow];
                            rg = ly.data[srcRow + origW - 1];
                        } else if (lname === 'GROUND - II') {
                            if ((y >= 5 && y <= 11) || (y >= 14 && y <= 21)) {
                                // Use clean symmetric left tree pair [c0, c1] on both left & right!
                                lg = ly.data[srcRow + (cx % 2)];
                                rg = ly.data[srcRow + (cx % 2)];
                            } else if (y === 12) { lg = 393; rg = 393; }
                            else if (y === 24) { lg = 53; rg = 53; }
                            else if (y === 27) { lg = 50; rg = 50; }
                        } else if (lname === 'ABOVE ALL - I') {
                            // Extend rounded treetops [75, 76] directly above y=14 [171, 172] — removes flat horizontal cut!
                            if (y === 13) {
                                lg = ly.data[srcRow + (cx % 2)];
                                rg = ly.data[srcRow + (cx % 2)];
                            }
                        } else if (lname === 'GROUND - V') {
                            if (y === 28) {
                                // Left col 0 is 734 (full leafy crown); end pad on 699 (exact matching full crown height!) — zero vertical step!
                                var bL = [696, 699, 734, 697, 696, 699];
                                lg = bL[cx % 6];
                                // Right col 18..19 are 0 on y=28 -> leave y=28 empty (no stair cliff!), slope smoothly on y=29!
                                rg = 0;
                            } else if (y === 29) {
                                lg = 727;
                                // Right col 19 is 702 (right slope down); rise back up smoothly with 696 -> 699 -> 734 -> 697 -> 696 -> 699!
                                var bR = [696, 699, 734, 697, 696, 699];
                                rg = bR[cx % 6];
                            } else if (y >= 30 && y <= 31) {
                                lg = 727; rg = 727;
                            }
                        } else if (lname === 'ABOVE ALL - II') {
                            // Continuous horizontal power lines across road; omit signs/cones (y=22..23) & poles (y=27..31)!
                            if (y === 25) { lg = 477; rg = 477; }
                            else if (y === 26) { lg = 509; rg = 509; }
                        }
                        newData[dstRow + cx] = lg;
                        newData[dstRow + pad + origW + cx] = rg;
                    }
                    continue;
                }
                if (mode === 'underwater_hwy' && !isCollision) {
                    // M211 UNDERWATER HIGHWAY: keep seamless vertical purple bridge on y<=30,
                    // extend clean road asphalt/curb/lane lines/sand on y>=31 with ZERO duplicated TAXI or sliced corals!
                    for (var ux = 0; ux < pad; ux++) {
                        var ulg = 0, urg = 0;
                        if (y <= 30) {
                            if (isBaseGround) {
                                ulg = ly.data[srcRow];
                                urg = ly.data[srcRow + origW - 1];
                            } else {
                                ulg = ly.data[srcRow + (ux % 2)];
                                urg = ly.data[srcRow + origW - 2 + (ux % 2)];
                            }
                        } else {
                            if (lname === 'GROUND - I') {
                                ulg = ly.data[srcRow];
                                urg = ly.data[srcRow + origW - 1];
                            } else if (lname === 'GROUND - II') {
                                if ((y >= 31 && y <= 34) || (y >= 39 && y <= 41) || y === 45) {
                                    ulg = ly.data[srcRow];
                                    urg = ly.data[srcRow + origW - 1];
                                }
                            } else if (lname === 'TILE LAYER 15') {
                                ulg = ly.data[srcRow];
                                urg = ly.data[srcRow + origW - 1];
                            }
                        }
                        newData[dstRow + ux] = ulg;
                        newData[dstRow + pad + origW + ux] = urg;
                    }
                    continue;
                }
                if (mode === 'north_coast' && !isCollision) {
                    // Hand-tuned seamless extension for NORTH COAST (90):
                    //  - y=0..12: phase-locked interlocking 2x2 water rocks (379/380 above, 411/412 ground) + base (441/442, 473/474)
                    //  - y=13..16: continuous wave shoreline, completed edge rock bases (L y=13..14), completed right edge tree (R y=13..15)
                    //  - y=17+: dense seamless 2x2 teal forest matching orig phase exactly
                    for (var nx = 0; nx < pad; nx++) {
                        var nlg = 0, nrg = 0;
                        if (lname === 'GROUND - I') {
                            nlg = ly.data[srcRow];
                            nrg = ly.data[srcRow + origW - 1];
                        } else if (lname === 'GROUND - II') {
                            if (y <= 3 || y === 13 || y === 14) {
                                nlg = ly.data[srcRow + (nx % 2)];
                                nrg = ly.data[srcRow + origW - 2 + (nx % 2)];
                            } else if (y === 10 || y === 11) {
                                var rbL0 = ly.data[srcRow], rbL1 = ly.data[srcRow + 1];
                                var rbR0 = ly.data[srcRow + origW - 2], rbR1 = ly.data[srcRow + origW - 1];
                                nlg = (nx % 2 === 0) ? rbL0 : rbL1;
                                nrg = (nx % 2 === 0) ? rbR0 : rbR1;
                            } else if (y === 15 || y === 16) {
                                nlg = 1366;
                                nrg = 1366;
                            } else if (y >= 17) {
                                nlg = (y % 2 === 0) ? ((nx % 2 === 0) ? 1229 : 1228) : ((nx % 2 === 0) ? 1228 : 1229);
                                nrg = nlg;
                            }
                        } else if (lname === 'GROUND - III') {
                            if (y <= 12) {
                                nlg = (y % 2 === 0) ? ((nx % 2 === 0) ? 412 : 411) : ((nx % 2 === 0) ? 411 : 412);
                                nrg = nlg;
                                if (y === 10 || y === 11) { nlg = 0; nrg = 0; }
                            } else if (y === 13) {
                                // Finish bottom rock lip cleanly onto the shoreline wave on BOTH sides!
                                nlg = (nx % 2 === 0) ? 409 : 410;
                                nrg = (nx % 2 === 0) ? 409 : 410;
                            } else if (y === 14) {
                                // Left col 0 is 410 (right half of rock) -> finish it cleanly with 409 at nx=pad-1;
                                // Right sits directly under y=13 ABOVE ALL (1197/1196) -> use exact matching 1229/1228 bottoms!
                                nlg = (nx === pad - 1) ? 409 : 0;
                                nrg = (nx % 2 === 0) ? 1229 : 1228;
                            } else if (y >= 15) {
                                nlg = (y % 2 === 0) ? ((nx % 2 === 0) ? 1229 : 1228) : ((nx % 2 === 0) ? 1228 : 1229);
                                nrg = nlg;
                            }
                        } else if (lname === 'ABOVE ALL - I') {
                            if (y <= 12) {
                                nlg = (y % 2 === 0) ? ((nx % 2 === 0) ? 379 : 380) : ((nx % 2 === 0) ? 380 : 379);
                                nrg = nlg;
                                if (y === 10 || y === 11) { nlg = 0; nrg = 0; }
                            } else if (y === 13) {
                                // Left col 0 is 380 (rock top-right) -> complete rock top with 379 at pad-1;
                                // Right col 19 is 1196 (tree top-left) -> complete tree top with 1197 at nx=0!
                                nlg = (nx === pad - 1) ? 379 : 0;
                                nrg = (nx % 2 === 0) ? 1197 : 1196;
                            } else if (y === 14) {
                                nlg = (nx % 2 === 0) ? 1196 : 1197;
                                // Alternate parity with y=13/15 (1197, 1196) to match GROUND - III y=15 (1228, 1229) cleanly!
                                nrg = (nx % 2 === 0) ? 1196 : 1197;
                            } else if (y === 15) {
                                nlg = (nx % 2 === 0) ? 1197 : 1196;
                                nrg = (nx % 2 === 0) ? 1197 : 1196;
                            } else if (y >= 16) {
                                nlg = (y % 2 === 0) ? ((nx % 2 === 0) ? 1196 : 1197) : ((nx % 2 === 0) ? 1197 : 1196);
                                nrg = nlg;
                            }
                        }
                        newData[dstRow + nx] = nlg;
                        newData[dstRow + pad + origW + nx] = nrg;
                    }
                    continue;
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
        } catch (e) { extInfo = null; }
        try {
            _Spriteset_Map_createTilemap.call(this);
        } finally {
            if (shadowed && typeof $gameMap !== 'undefined' && $gameMap) {
                try {
                    if (origDesc) Object.defineProperty($gameMap, 'tiledData', origDesc);
                    else delete $gameMap.tiledData;
                } catch (e) {}
            }
        }
        if (this._tilemap) {
            this._tilemap.width  = TARGET_WIDTH + (this._tilemap._margin || 20) * 2;
            this._tilemap.height = TARGET_HEIGHT + (this._tilemap._margin || 20) * 2;
            if (extInfo) {
                this._tilemap.__wsPadTiles = extInfo.pad;
                this._tilemap.__wsPadPx = extInfo.padPx;
                this._tilemap.__wsExtW = extInfo.extW;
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
        }
    }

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
        fixFullScreenTransitionSprites(scene);
        updateBattleEscapePillarbox(scene);
        fixDialogueWindows(scene);
        if (scene._spriteset) {
            fixBattlebacks(scene._spriteset);
            fixFearEnemyOverlays(scene._spriteset);
            if (scene._spriteset._battleField) lockContainerOffset(scene._spriteset._battleField, OFFSET_X);
        }
    }

    var _Scene_Base_start = Scene_Base.prototype.start;
    Scene_Base.prototype.start = function() {
        _Scene_Base_start.call(this);
        var cname = (this.constructor && this.constructor.name) || '';
        if (cname === 'Scene_OmoriTitleScreen') fixTitleScreen(this);
        else if (cname === 'Scene_OmoriFile') fixOmoriFileScene(this);
        else if (cname === 'Scene_Menu') fixMenuScene(this);
        else if (/^Scene_OmoMenu(Item|Skill|Equip|Options)$/.test(cname)) fixOmoSubMenuScene(this);
        else if (cname === 'Scene_OmoriItemShop') fixOmoriShopScene(this);
        else if (cname === 'Scene_OmoBlackLetterMenu') fixBlackLetterMenuScene(this);
        else if (cname === 'Scene_OmoriBlackLetterMap') fixBlackLetterMapScene(this);
        else if (cname === 'Scene_OmoriQuest') fixOmoriQuestScene(this);
        else if (cname === 'Scene_OmoriBestiary') fixOmoriBestiaryScene(this);
        else if (isMinigameScene(this)) fixMinigameScene(this);
        else if (cname === 'Scene_Battle') fixBattleScene(this);
        else if (cname === 'Scene_OmoriPhotoAlbum') fixPhotoAlbumScene(this);
        else if (/Gameover|GameOver|Death/i.test(cname)) fixGameoverScene(this);
        else fixDialogueWindows(this);
    };

    var _Scene_Base_update = Scene_Base.prototype.update;
    Scene_Base.prototype.update = function() {
        _Scene_Base_update.call(this);
        var cname = (this.constructor && this.constructor.name) || '';
        if (cname === 'Scene_OmoriTitleScreen') fixTitleScreen(this);
        else if (cname === 'Scene_Menu') fixMenuScene(this);
        else if (/^Scene_OmoMenu(Item|Skill|Equip|Options)$/.test(cname)) fixOmoSubMenuScene(this);
        else if (cname === 'Scene_OmoriItemShop') fixOmoriShopScene(this);
        else if (cname === 'Scene_OmoBlackLetterMenu') fixBlackLetterMenuScene(this);
        else if (cname === 'Scene_OmoriBlackLetterMap') fixBlackLetterMapScene(this);
        else if (cname === 'Scene_OmoriQuest') fixOmoriQuestScene(this);
        else if (cname === 'Scene_OmoriBestiary') fixOmoriBestiaryScene(this);
        else if (isMinigameScene(this)) fixMinigameScene(this);
        else if (cname === 'Scene_Battle') fixBattleScene(this);
        else if (cname === 'Scene_OmoriPhotoAlbum') fixPhotoAlbumScene(this);
        else if (/Gameover|GameOver|Death/i.test(cname)) fixGameoverScene(this);
        else fixDialogueWindows(this);
        if (this instanceof Scene_Map) {
            updateCutscenePillarbox(this);
        }
    };

})();
