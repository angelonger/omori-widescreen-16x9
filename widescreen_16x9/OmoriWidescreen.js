//=============================================================================
// OmoriWidescreen.js (OneLoader pre_window_onload mod)
// v1.1.0 — True 16:9 widescreen (854x480) for OMORI (Steam)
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

    var OVERLAY_PIC_RE = /(black_screen|white_screen|red_screen|bs_black_screen|dark_overlay|white_overlay|lighting_overlay|perfect_overlay|fear_hands_effect|fear_spiders_effect|fear-water-spotlight|bs_mari_window_overlay|!battle_fear_of_dark|dark_road_path_gradient|photo_shadow|!red_space|fear_hair|vignette|shadow_overlay|dim_overlay)/i;
    var FEAR_ENEMY_RE  = /!battle_(something|fear)/i;
    var INDOOR_MAP_RE  = /(house|home|room|interior|bedroom|living|kitchen|bathroom|memory|church|basil.*plea|stay for basil|photo frame)/i;

    function shiftWorldTransformX(node, dx) {
        if (!node || !dx) return;
        if (node.worldTransform) node.worldTransform.tx += dx;
        if (node.children) {
            for (var i = 0; i < node.children.length; i++) {
                shiftWorldTransformX(node.children[i], dx);
            }
        }
    }

    function lockContainerOffset(c, offsetX) {
        if (!c) return;
        c.x = offsetX;
        c.y = 0;
        if (c.position) {
            c.position.x = offsetX;
            c.position.y = 0;
        }
        if (c.__wsLocked) return;
        c.__wsLocked = true;
        if (typeof c.setFrame === 'function') {
            c.setFrame(0, 0, TARGET_WIDTH, TARGET_HEIGHT);
        }
        var origUT = c.updateTransform;
        c.updateTransform = function() {
            this.x = offsetX;
            this.y = 0;
            if (this.position) {
                this.position.x = offsetX;
                this.position.y = 0;
            }
            var ret = origUT ? origUT.apply(this, arguments) : undefined;
            if (this.worldTransform) {
                var parentTx = (this.parent && this.parent.worldTransform) ? this.parent.worldTransform.tx : 0;
                var expected = parentTx + offsetX;
                var diff = expected - this.worldTransform.tx;
                if (Math.abs(diff) > 20) {
                    shiftWorldTransformX(this, diff);
                }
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
                var innerW = w - dw;
                var innerH = h - dh;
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
            var iw = window.innerWidth;
            var ih = window.innerHeight;
            if (ih > 0 && Math.abs((iw / ih) - OLD_ASPECT) < 0.08) {
                var dw = win.width - iw;
                var dh = win.height - ih;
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
        if (Utils.isNwjs()) {
            try { patchNwWindow(require('nw.gui').Window.get()); } catch (e) {}
        }
    };

    var _Scene_Boot_start = Scene_Boot.prototype.start;
    Scene_Boot.prototype.start = function() {
        _Scene_Boot_start.call(this);
        ensureWidescreenWindow();
    };

    // Fix RPG Maker MV 1.6.1 bug where rect.y used this.x instead of this.y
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
        return !!(info && info.name && INDOOR_MAP_RE.test(info.name));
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
                var minX = -halfExtra;
                var maxX = this.width() - this.screenTileX() + halfExtra;
                this._displayX = x.clamp(minX, maxX);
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
            var maxX = this.width() - this.screenTileX() + halfExtra;
            var lastX = this._displayX;
            this._displayX = Math.min(this._displayX + distance, maxX);
            this._parallaxX += this._displayX - lastX;
            return;
        }
        _Game_Map_scrollRight.call(this, distance);
    };

    var _Spriteset_Map_updateTilemap = Spriteset_Map.prototype.updateTilemap;
    Spriteset_Map.prototype.updateTilemap = function() {
        _Spriteset_Map_updateTilemap.call(this);
        if (this._tilemap && typeof $gameMap !== 'undefined' && $gameMap && !($gameMap.isLoopHorizontal && $gameMap.isLoopHorizontal())) {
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
    };

    var _Scene_Base_createWindowLayer = Scene_Base.prototype.createWindowLayer;
    Scene_Base.prototype.createWindowLayer = function() {
        _Scene_Base_createWindowLayer.call(this);
        if (this._windowLayer) {
            this._windowLayer.x = Math.floor((Graphics.width - Graphics.boxWidth) / 2);
            this._windowLayer.y = Math.floor((Graphics.height - Graphics.boxHeight) / 2);
        }
    };

    function fixWideWindowLayer(scene) {
        if (!scene || !scene._windowLayer || !scene._windowLayer.children) return;
        var wl = scene._windowLayer;
        if (wl.__wsExpanded) return;
        var hasWide = false;
        for (var i = 0; i < wl.children.length; i++) {
            var w = wl.children[i];
            if (w && w.width && w.width > SAFE_WIDTH + 10) {
                hasWide = true;
                break;
            }
        }
        if (hasWide) {
            wl.__wsExpanded = true;
            wl.x = 0;
            wl.width = TARGET_WIDTH;
            for (var j = 0; j < wl.children.length; j++) {
                var ch = wl.children[j];
                if (!ch || !ch.width) continue;
                var cn = (ch.constructor && ch.constructor.name) || '';
                if (ch.width > SAFE_WIDTH + 10) {
                    if (cn === 'Window_MenuCommand') ch.x = Math.round((TARGET_WIDTH - ch.width) / 2);
                } else if (cn === 'Window_Gold') {
                    ch.x = TARGET_WIDTH - 10 - ch.width;
                } else if (/Window_(Message|ScrollText|EventItem|NameBox|OmoriNameInputName)|VirtualKeyboard/.test(cn)) {
                    ch.x += OFFSET_X;
                }
            }
        }
    }

    function fixMenuScene(scene) {
        if (!scene) return;
        fixWideWindowLayer(scene);
        if (scene._commandWindow) {
            scene._commandWindow.x = Math.round((TARGET_WIDTH - scene._commandWindow.width) / 2);
        }
        if (scene._goldWindow) {
            scene._goldWindow.x = TARGET_WIDTH - 10 - scene._goldWindow.width;
        }
        if (scene._statusWindow && !scene._statusWindow.__wsCentered) {
            var sw = scene._statusWindow;
            var minX = Infinity, maxX = -Infinity;
            if (sw.children) {
                for (var i = 0; i < sw.children.length; i++) {
                    var ch = sw.children[i];
                    if (!ch || !ch.visible || !ch.width || ch.width < 60 || ch.width > 300) continue;
                    if (ch.x < minX) minX = ch.x;
                    if (ch.x + ch.width > maxX) maxX = ch.x + ch.width;
                }
            }
            if (isFinite(minX) && isFinite(maxX) && (maxX - minX) > 100 && (maxX - minX) < TARGET_WIDTH) {
                var center = sw.x + (minX + maxX) / 2;
                var dx = Math.round(TARGET_WIDTH / 2 - center);
                if (Math.abs(dx) >= 4 && Math.abs(dx) < 200) {
                    sw.x += dx;
                    sw.__wsCentered = true;
                }
            }
        }
    }

    function centerPictureContainers(spriteset) {
        if (!spriteset) return;
        if (spriteset._pictureContainer) lockContainerOffset(spriteset._pictureContainer, OFFSET_X);
        var roots = [spriteset];
        if (spriteset._baseSprite) roots.push(spriteset._baseSprite);
        for (var r = 0; r < roots.length; r++) {
            var chs = roots[r].children;
            if (!chs) continue;
            for (var i = 0; i < chs.length; i++) {
                var c = chs[i];
                if (!c || !c.children || !c.children.length) continue;
                var first = c.children[0];
                if (first && typeof Sprite_Picture !== 'undefined' && first instanceof Sprite_Picture) {
                    lockContainerOffset(c, OFFSET_X);
                }
            }
        }
    }

    function isOverlayPicture(pic) {
        if (!pic || !pic.name) return false;
        var name = pic.name();
        if (!name) return false;
        return OVERLAY_PIC_RE.test(name.split('/').pop());
    }

    var _Sprite_Picture_updatePosition = Sprite_Picture.prototype.updatePosition;
    Sprite_Picture.prototype.updatePosition = function() {
        _Sprite_Picture_updatePosition.call(this);
        var pic = this.picture && this.picture();
        if (pic && isOverlayPicture(pic) && this.bitmap && this.bitmap.isReady() && this.bitmap.width > 0 && this.bitmap.width < TARGET_WIDTH) {
            var parentX = (this.parent && typeof this.parent.x === 'number') ? this.parent.x : 0;
            if (pic.origin() === 0) {
                this.x = -parentX;
                this.y = 0;
            } else {
                this.x = TARGET_WIDTH / 2 - parentX;
                this.y = TARGET_HEIGHT / 2;
            }
        }
    };

    var _Sprite_Picture_updateScale = Sprite_Picture.prototype.updateScale;
    Sprite_Picture.prototype.updateScale = function() {
        _Sprite_Picture_updateScale.call(this);
        var pic = this.picture && this.picture();
        if (pic && isOverlayPicture(pic) && this.bitmap && this.bitmap.isReady() && this.bitmap.width > 0 && this.bitmap.width < TARGET_WIDTH) {
            this.scale.x = Math.max(this.scale.x, TARGET_WIDTH / this.bitmap.width);
            this.scale.y = Math.max(this.scale.y, TARGET_HEIGHT / this.bitmap.height);
        }
    };

    var _Spriteset_Base_createPictures = Spriteset_Base.prototype.createPictures;
    Spriteset_Base.prototype.createPictures = function() {
        _Spriteset_Base_createPictures.call(this);
        centerPictureContainers(this);
    };

    var _Spriteset_Base_update = Spriteset_Base.prototype.update;
    Spriteset_Base.prototype.update = function() {
        _Spriteset_Base_update.call(this);
        if (this instanceof Spriteset_Map) {
            centerPictureContainers(this);
        } else if (this instanceof Spriteset_Battle) {
            fixBattlebacks(this);
            fixFearEnemyOverlays(this);
            if (this._battleField) lockContainerOffset(this._battleField, OFFSET_X);
        }
    };

    function fixBattlebackSprite(spr, spriteset, insertIdx) {
        if (!spr || !spriteset._baseSprite) return;
        if (spr.parent !== spriteset._baseSprite) {
            var idx = Math.min(insertIdx, spriteset._baseSprite.children.length);
            spriteset._baseSprite.addChildAt(spr, idx);
        }
        if (!spr.bitmap || !spr.bitmap.isReady()) return;
        var bw = spr.bitmap.width;
        var bh = spr.bitmap.height;
        if (bw <= 1 || bh <= 1) return;
        if (bw < TARGET_WIDTH) {
            spr.x = 0;
            spr.y = 0;
            if (spr.anchor) { spr.anchor.x = 0; spr.anchor.y = 0; }
            if (spr.origin) { spr.origin.x = 0; spr.origin.y = 0; }
            if (spr.tilePosition) { spr.tilePosition.x = 0; spr.tilePosition.y = 0; }
            spr.width  = bw;
            spr.height = bh;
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
        // Catch extra Sprite_ImprovedBattleback instances added directly inside _battleField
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
        // Keep already-reparented extra Sprite_ImprovedBattleback instances locked on _baseSprite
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
                    if (ch.scale && Math.abs(ch.scale.x - sx) > 0.01) {
                        ch.scale.x = sx;
                    }
                }
            }
        }
    }

    // OMORI attaches enemy Sprite_Damage directly to Scene_Battle (not _battleField at x=+107)
    var _Sprite_Battler_setupDamagePopup = Sprite_Battler.prototype.setupDamagePopup;
    Sprite_Battler.prototype.setupDamagePopup = function() {
        var wasReq = this._battler && this._battler.isDamagePopupRequested && this._battler.isDamagePopupRequested();
        var prevLen = this._damages ? this._damages.length : 0;
        _Sprite_Battler_setupDamagePopup.call(this);
        if (wasReq && this._damages && this._damages.length > prevLen) {
            var sp = this._damages[this._damages.length - 1];
            if (sp && sp.parent && sp.parent !== this.parent && this.parent && typeof this.parent.x === 'number' && this.parent.x !== 0) {
                if (this._battler && this._battler.isEnemy && this._battler.isEnemy()) {
                    sp.x += this.parent.x;
                }
            }
        }
    };

    var _Spriteset_Map_createParallax = Spriteset_Map.prototype.createParallax;
    Spriteset_Map.prototype.createParallax = function() {
        _Spriteset_Map_createParallax.call(this);
        if (this._parallax) {
            this._parallax.width  = TARGET_WIDTH;
            this._parallax.height = TARGET_HEIGHT;
        }
    };

    var _Spriteset_Map_createTilemap = Spriteset_Map.prototype.createTilemap;
    Spriteset_Map.prototype.createTilemap = function() {
        _Spriteset_Map_createTilemap.call(this);
        if (this._tilemap) {
            this._tilemap.width  = TARGET_WIDTH + (this._tilemap._margin || 20) * 2;
            this._tilemap.height = TARGET_HEIGHT + (this._tilemap._margin || 20) * 2;
        }
    };

    var _Spriteset_Base_createWebGLToneChanger = Spriteset_Base.prototype.createWebGLToneChanger;
    Spriteset_Base.prototype.createWebGLToneChanger = function() {
        _Spriteset_Base_createWebGLToneChanger.call(this);
        if (this._baseSprite && this._baseSprite.filterArea) {
            var margin = 48;
            this._baseSprite.filterArea = new Rectangle(
                -margin, -margin,
                TARGET_WIDTH + margin * 2,
                TARGET_HEIGHT + margin * 2
            );
        }
    };

    function centerTitleButtons(scene) {
        if (!scene || !scene.children) return;
        var btns = [];
        var minX = Infinity, maxX = -Infinity;
        for (var i = 0; i < scene.children.length; i++) {
            var c = scene.children[i];
            if (c && c.constructor && c.constructor.name === 'Window_OmoTitleScreenBox') {
                btns.push(c);
                if (c.x < minX) minX = c.x;
                if (c.x + c.width > maxX) maxX = c.x + c.width;
            }
        }
        if (btns.length > 0 && isFinite(minX) && isFinite(maxX)) {
            var center = (minX + maxX) / 2;
            var dx = Math.round(TARGET_WIDTH / 2 - center);
            if (Math.abs(dx) >= 2 && Math.abs(dx) < 200) {
                for (var j = 0; j < btns.length; j++) btns[j].x += dx;
            }
        }
    }

    function fixTitleScreen(scene) {
        if (!scene) return;
        if (scene._titleTextContainerSprite && !scene._titleTextContainerSprite.__wsFixed) {
            scene._titleTextContainerSprite.__wsFixed = true;
            if (Math.abs(scene._titleTextContainerSprite.x - 167) < 5) {
                scene._titleTextContainerSprite.x += OFFSET_X;
            }
        }
        if (scene._commandHints) {
            scene._commandHints.x = TARGET_WIDTH - (scene._commandHints.width || 229);
        }
        if (!scene.__wsButtonsCentered) {
            scene.__wsButtonsCentered = true;
            centerTitleButtons(scene);
        }
    }

    if (typeof Scene_OmoriTitleScreen !== 'undefined' && Scene_OmoriTitleScreen.prototype.refreshCommandHints) {
        var _Title_refreshCommandHints = Scene_OmoriTitleScreen.prototype.refreshCommandHints;
        Scene_OmoriTitleScreen.prototype.refreshCommandHints = function() {
            _Title_refreshCommandHints.call(this);
            if (this._commandHints) {
                this._commandHints.x = TARGET_WIDTH - (this._commandHints.width || 229);
            }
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

    function fixPhotoAlbumScene(scene) {
        if (!scene) return;
        // Extend 640x480 trees background seamlessly to 854x480 (origin -107 keeps center pixel-identical)
        var bg = scene._backgroundSprite;
        if (bg && bg.bitmap && bg.bitmap.isReady() && bg.bitmap.width > 0 && bg.bitmap.width < TARGET_WIDTH) {
            if (!bg.__wsTiled && bg.parent) {
                bg.__wsTiled = true;
                var ts = new TilingSprite(bg.bitmap);
                ts.move(0, 0, TARGET_WIDTH, TARGET_HEIGHT);
                ts.origin.x = -OFFSET_X;
                ts.origin.y = 0;
                ts.opacity = bg.opacity;
                var bgIdx = bg.parent.children.indexOf(bg);
                bg.parent.addChildAt(ts, bgIdx >= 0 ? bgIdx : 0);
                bg.visible = false;
                scene.__wsBgTiling = ts;
            }
        }
        if (scene.__wsBgTiling && bg) {
            scene.__wsBgTiling.opacity = bg.opacity;
        }
        fixDialogueWindows(scene);
    }

    function fixDialogueWindows(scene) {
        if (!scene) return;
        var wl = scene._windowLayer;
        var mw = scene._messageWindow;
        if (!mw) return;
        // Scenes like Scene_OmoriPhotoAlbum attach _messageWindow directly to the scene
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
                if (child && child.constructor && child.constructor.name === 'Window_NameBox' && child.parent === scene) {
                    wl.addChild(child);
                }
            }
        }
        if (mw._faceBoxWindowContainer) {
            var targetX = wl.x + mw.x + mw.width + 2;
            if (mw._faceBoxWindowContainer.x !== targetX && mw._faceBoxWindowContainer.x > 750) {
                mw._faceBoxWindowContainer.x = targetX;
            }
        }
    }

    function fixBattleScene(scene) {
        if (!scene) return;
        // Keep WindowLayer locked at 107 (OMORI resets it to 0 on battle victory/rewards)
        if (scene._windowLayer && !scene._windowLayer.__wsExpanded && scene._windowLayer.x !== OFFSET_X) {
            scene._windowLayer.x = OFFSET_X;
        }
        if (scene._stressBar) scene._stressBar.x = 140 + OFFSET_X;
        if (scene._lowHpOverlay && scene._lowHpOverlay.bitmap && scene._lowHpOverlay.bitmap.width > 0 && scene._lowHpOverlay.bitmap.width < TARGET_WIDTH) {
            scene._lowHpOverlay.scale.x = TARGET_WIDTH / scene._lowHpOverlay.bitmap.width;
        }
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
        if (cname === 'Scene_OmoriTitleScreen') {
            fixTitleScreen(this);
        } else if (cname === 'Scene_OmoriFile') {
            fixOmoriFileScene(this);
        } else if (cname === 'Scene_Menu') {
            fixMenuScene(this);
        } else if (cname === 'Scene_Battle') {
            fixBattleScene(this);
        } else if (cname === 'Scene_OmoriPhotoAlbum') {
            fixPhotoAlbumScene(this);
        } else {
            fixWideWindowLayer(this);
            fixDialogueWindows(this);
        }
    };

    var _Scene_Base_update = Scene_Base.prototype.update;
    Scene_Base.prototype.update = function() {
        _Scene_Base_update.call(this);
        var cname = (this.constructor && this.constructor.name) || '';
        if (cname === 'Scene_OmoriTitleScreen') {
            fixTitleScreen(this);
        } else if (cname === 'Scene_Menu') {
            fixMenuScene(this);
        } else if (cname === 'Scene_Battle') {
            fixBattleScene(this);
        } else if (cname === 'Scene_OmoriPhotoAlbum') {
            fixPhotoAlbumScene(this);
        } else {
            fixDialogueWindows(this);
        }
    };
})();
