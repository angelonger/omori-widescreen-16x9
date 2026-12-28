//=============================================================================
// OmoriWidescreen.js (OneLoader pre_window_onload mod)
// True 16:9 widescreen patch (854x480) for OMORI (Steam / RPG Maker MV).
// - Keeps native 480p vertical height/zoom (1:1 vertical scale with 640x480).
// - Expands canvas, maps, tilemaps, parallax, weather, tone filters, fades,
//   and battlebacks to full 854x480 edge-to-edge.
// - Centers the 640x480 WindowLayer, picture cutscenes, NameBox, FaceBox,
//   Title logo/buttons, Save/Load menu, battle field, and Energy bar.
// - Fixes RPG Maker MV 1.6.1 WindowLayer._maskWindow Y-offset bug (this.x -> this.y).
// - Scales cleanly to fill 16:9 displays edge-to-edge in fullscreen.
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
        if (this._video && this._video.style) {
            this._video.style.objectFit = 'contain';
        }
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

    // Fix RPG Maker MV 1.6.1 WindowLayer._maskWindow bug (this.x -> this.y)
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

    var _Scene_Base_createWindowLayer = Scene_Base.prototype.createWindowLayer;
    Scene_Base.prototype.createWindowLayer = function() {
        _Scene_Base_createWindowLayer.call(this);
        if (this._windowLayer) {
            this._windowLayer.x = Math.floor((Graphics.width - Graphics.boxWidth) / 2);
            this._windowLayer.y = Math.floor((Graphics.height - Graphics.boxHeight) / 2);
        }
    };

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
            if (this._battleField) {
                lockContainerOffset(this._battleField, OFFSET_X);
            }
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
        }
    }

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
            var hw = scene._commandHints.width || 229;
            scene._commandHints.x = TARGET_WIDTH - hw;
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
                var hw = this._commandHints.width || 229;
                this._commandHints.x = TARGET_WIDTH - hw;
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

    function fixDialogueWindows(scene) {
        if (!scene) return;
        var wl = scene._windowLayer;
        var mw = scene._messageWindow;
        if (!wl || !mw) return;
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
            var targetX = wl.x + mw.x + mw.width + 2; // 733 -> right edge = 731
            if (mw._faceBoxWindowContainer.x !== targetX && mw._faceBoxWindowContainer.x > 750) {
                mw._faceBoxWindowContainer.x = targetX;
            }
        }
    }

    function fixBattleScene(scene) {
        if (!scene) return;
        if (scene._stressBar) {
            scene._stressBar.x = 140 + OFFSET_X; // 247
        }
        if (scene._lowHpOverlay && scene._lowHpOverlay.bitmap && scene._lowHpOverlay.bitmap.width > 0 && scene._lowHpOverlay.bitmap.width < TARGET_WIDTH) {
            scene._lowHpOverlay.scale.x = TARGET_WIDTH / scene._lowHpOverlay.bitmap.width;
        }
        fixDialogueWindows(scene);
        if (scene._spriteset) {
            fixBattlebacks(scene._spriteset);
            if (scene._spriteset._battleField) {
                lockContainerOffset(scene._spriteset._battleField, OFFSET_X);
            }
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
        } else if (this instanceof Scene_Map) {
            fixDialogueWindows(this);
        } else if (cname === 'Scene_Battle') {
            fixBattleScene(this);
        }
    };

    var _Scene_Base_update = Scene_Base.prototype.update;
    Scene_Base.prototype.update = function() {
        _Scene_Base_update.call(this);
        var cname = (this.constructor && this.constructor.name) || '';
        if (cname === 'Scene_OmoriTitleScreen') {
            fixTitleScreen(this);
        } else if (this instanceof Scene_Map) {
            fixDialogueWindows(this);
        } else if (cname === 'Scene_Battle') {
            fixBattleScene(this);
        }
    };
})();