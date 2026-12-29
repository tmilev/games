import { WALL_DECOR_KEYS } from './data/render_constants.js';

/**
 * Returns the bundled data URI for `filename`.
 * @param {string} filename
 * @return {string}
 */
export function getBundledImageSrc(filename) {
  return require(filename).default;
}

export class SpriteCache {
  constructor() {
    this.sprites = {};
    this.iconImages = {};
    /** @type {!Set<!HTMLImageElement>} */
    this.pendingImages = new Set();
    this.buildAll();
  }

  /**
   * Returns true while any bundled image is still decoding.
   * @return {boolean}
   */
  hasPendingImageLoads() {
    return this.pendingImages.size > 0;
  }

  /**
   * Loads a bundled PNG into a new `Image` (or returns `null` when `Image` is unavailable).
   * @param {string} filename
   * @return {?HTMLImageElement}
   */
  loadBundledImage(filename) {
    if (typeof Image === 'undefined') {
      return null;
    }
    const img = new Image();
    this.pendingImages.add(img);
    const cache = this;
    function onSettled() {
      cache.pendingImages.delete(img);
    }
    img.addEventListener('load', onSettled, { once: true });
    img.addEventListener('error', onSettled, { once: true });
    img.src = getBundledImageSrc(filename);
    if (img.complete && img.naturalWidth > 0) {
      this.pendingImages.delete(img);
    }
    return img;
  }

  getItemIconImage(iconName) {
    if (!this.iconImages[iconName]) {
      this.iconImages[iconName] = this.loadBundledImage(iconName);
    }
    return this.iconImages[iconName];
  }

  /**
   * Loads `filename` into `this.sprites[spriteKey]`, using `fallback` until loaded.
   * @param {string} spriteKey
   * @param {string} filename
   * @param {!HTMLCanvasElement} fallback
   */
  loadSpriteWithFallback(spriteKey, filename, fallback) {
    const img = this.loadBundledImage(filename);
    if (!img) {
      this.sprites[spriteKey] = fallback;
      return;
    }
    this.sprites[spriteKey] = img.complete && img.naturalWidth > 0 ? img : fallback;
    img.onload = () => {
      this.sprites[spriteKey] = img;
    };
  }

  createPixelSprite(size, drawFn) {
    const c = /** @type {!HTMLCanvasElement} */ (document.createElement('canvas'));
    c.width = size;
    c.height = size;
    const ctx = /** @type {!CanvasRenderingContext2D} */ (c.getContext('2d'));
    ctx.imageSmoothingEnabled = false;
    drawFn(ctx, size);
    return c;
  }

  buildAll() {
    // 32x32 pure top-down GTA-style hero (viewed from above, facing +X / right)
    const drawHeroBase = (ctx, stride) => {
      // Soft ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(6, 7, 20, 18);
      // Alternating boots peeking out during stride
      ctx.fillStyle = '#451a03';
      ctx.fillRect(stride > 0 ? 18 : 8, 6, 6, 4);
      ctx.fillRect(stride < 0 ? 18 : 8, 22, 6, 4);
      // Cloak / shoulders from above
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(8, 5, 13, 22);
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(5, 8, 5, 16);
      // Helmet / head from above
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(10, 8, 12, 16);
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(12, 10, 8, 12);
      ctx.fillStyle = '#93c5fd';
      ctx.fillRect(14, 12, 4, 8);
      // Face / visor edge looking +X
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(20, 11, 4, 10);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(22, 12, 2, 2);
      ctx.fillRect(22, 18, 2, 2);
      // Sword arm + blade pointing forward (+X) or swinging
      if (stride === 10) {
        // Attack frame 1: sword swung wide to upper-right
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(19, 4, 4, 4);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(22, 1, 8, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(23, 2, 6, 2);
      } else if (stride === 11) {
        // Attack frame 2: sword follow-through across front-left
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(21, 14, 4, 4);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(23, 15, 9, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(24, 16, 7, 2);
      } else {
        const armOffset = stride > 0 ? 2 : (stride < 0 ? -2 : 0);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(18 + armOffset, 24, 5, 3);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(22 + armOffset, 23, 9, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(23 + armOffset, 24, 7, 2);
      }
    };
    // Load 32x32 hero PNGs (with procedural fallback)
    const heroFrames = ['hero', 'hero_walk1', 'hero_walk2', 'hero_atk1', 'hero_atk2', 'hero_corpse'];
    const heroPoses = [0, 1, -1, 10, 11];
    for (let i = 0; i < heroFrames.length; i++) {
      const key = heroFrames[i];
      const pose = heroPoses[i];
      const fallback = this.createPixelSprite(32, (ctx) => drawHeroBase(ctx, pose));
      this.loadSpriteWithFallback(key, `${key}.png`, fallback);
    }

    const loadHeroShield = (key, drawFallback) => {
      const fallback = this.createPixelSprite(32, drawFallback);
      this.loadSpriteWithFallback(key, `${key}.png`, fallback);
    };
    loadHeroShield('hero_shield_small', (ctx) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(12, 4, 5, 4);
      ctx.fillRect(16, 2, 7, 5);
      ctx.fillRect(22, 3, 4, 5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(13, 5, 4, 2);
      ctx.fillRect(22, 4, 3, 3);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(16, 3, 6, 3);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(15, 4, 8, 2);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(18, 4, 3, 2);
    });
    loadHeroShield('hero_shield_large', (ctx) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(7, 2, 7, 6);
      ctx.fillRect(13, 0, 12, 7);
      ctx.fillRect(24, 1, 7, 7);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(8, 3, 6, 4);
      ctx.fillRect(24, 2, 6, 5);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(13, 1, 12, 5);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(10, 3, 18, 3);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(16, 2, 6, 4);
    });

    const loadPotionSprite = (key, iconName, fallback) => {
      if (typeof Image !== 'undefined') {
        const img = this.getItemIconImage(iconName);
        this.sprites[key] = img.complete && img.naturalWidth > 0 ? img : fallback;
        img.onload = () => {
          this.sprites[key] = img;
        };
      } else {
        this.sprites[key] = fallback;
      }
    };

    loadPotionSprite('potion', 'potion.png', this.createPixelSprite(12, (ctx) => {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(5, 1, 2, 2);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(3, 4, 6, 6);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(4, 5, 2, 2);
    }));

    loadPotionSprite('mana_potion', 'mana_potion.png', this.createPixelSprite(12, (ctx) => {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(5, 1, 2, 2);
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(3, 4, 6, 6);
      ctx.fillStyle = '#93c5fd';
      ctx.fillRect(4, 5, 2, 2);
    }));

    this.sprites.gold = this.createPixelSprite(12, (ctx) => {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(3, 3, 6, 6);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(4, 4, 2, 2);
    });

    const drawTorch = (ctx, flicker) => {
      // Top-down wall bracket attaching the sconce ring to the north wall
      ctx.fillStyle = '#334155';
      ctx.fillRect(6, 0, 4, 5);
      // Circular iron sconce ring
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(8, 8, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(8, 8, 3.5, 0, Math.PI * 2);
      ctx.fill();
      // Flickering circular flame dot in the center
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.arc(8, 8, flicker ? 3.2 : 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(8, 8, flicker ? 1.8 : 1.4, 0, Math.PI * 2);
      ctx.fill();
    };
    this.sprites.torch1 = this.createPixelSprite(16, (ctx) => drawTorch(ctx, false));
    this.sprites.torch2 = this.createPixelSprite(16, (ctx) => drawTorch(ctx, true));

    // Table (top-down wooden table with plank lines and shadow)
    this.sprites.table = this.createPixelSprite(32, (ctx) => {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(4, 7, 24, 20);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(3, 5, 26, 20);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(4, 6, 24, 18);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(5, 7, 22, 16);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(5, 12, 22, 1);
      ctx.fillRect(5, 18, 22, 1);
    });

    // Bed (top-down wooden frame, headboard, pillow, blanket, and shadow)
    this.sprites.bed = this.createPixelSprite(32, (ctx) => {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(5, 4, 22, 26);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(4, 2, 24, 27);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(5, 3, 22, 4);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(7, 7, 18, 6);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(7, 12, 18, 1);
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(6, 13, 20, 15);
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(7, 14, 18, 12);
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(8, 14, 16, 3);
    });

    // Chair (top-down wooden chair with backrest)
    this.sprites.chair = this.createPixelSprite(32, (ctx) => {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(9, 9, 14, 15);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(9, 7, 14, 16);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(10, 11, 12, 11);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(9, 7, 14, 4);
    });

    // Crafting & workshop objects (32x32 bundled PNGs)
    this.sprites.anvil = this.loadBundledImage('anvil.png');
    this.sprites.brazier = this.loadBundledImage('brazier.png');
    this.sprites.alchemy_table = this.loadBundledImage('alchemy_table.png');
    this.sprites.barrel = this.loadBundledImage('barrel.png');
    this.sprites.coal_bin = this.loadBundledImage('coal_bin.png');
    this.sprites.weapon_rack = this.loadBundledImage('weapon_rack.png');
    this.sprites.dropcloth = this.loadBundledImage('dropcloth.png');
    this.sprites.chalk_diagram = this.loadBundledImage('chalk_diagram.png');
    this.sprites.scorch_mark = this.loadBundledImage('scorch_mark.png');
    this.sprites.acid_stain = this.loadBundledImage('acid_stain.png');
    this.sprites.grass_tile = this.loadBundledImage('grass_tile.png');
    this.sprites.dirt_floor = this.loadBundledImage('dirt_floor.png');
    this.sprites.corridor_floor = this.loadBundledImage('corridor_floor.png');
    this.sprites.dungeon_dirt_floor = this.loadBundledImage('dungeon_dirt_floor.png');
    for (let i = 1; i < WALL_DECOR_KEYS.length; i++) {
      const decorKey = WALL_DECOR_KEYS[i];
      if (decorKey) {
        this.sprites[decorKey] = this.loadBundledImage(decorKey + '.png');
      }
    }

    // Full-height block front wall sprites (32x32 bundled PNGs)
    const fullHeightSideKinds = [
      'bookshelf', 'bookshelf_empty',
      'wardrobe', 'wardrobe_empty',
      'cupboard', 'cupboard_empty',
      'apothecary_cabinet', 'apothecary_cabinet_empty',
      'tool_cabinet', 'tool_cabinet_empty',
      'furnace', 'furnace_empty'
    ];
    for (let i = 0; i < fullHeightSideKinds.length; i++) {
      const kind = fullHeightSideKinds[i];
      this.sprites[kind + '_side'] = this.loadBundledImage(kind + '_side.png');
    }

    // Stone lore lectern with an open glowing tome (Diablo 1 style)
    this.sprites.lectern = this.loadBundledImage('lectern.png');

    // Dungeon floor levers (rectangular T-shaped plunger cap)
    const makeLeverSprite = () => this.createPixelSprite(32, (ctx) => {
      // Outer rim
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, 9, 24, 14);
      // Bevelled stone/iron cap
      ctx.fillStyle = '#64748b';
      ctx.fillRect(5, 10, 22, 12);
      ctx.fillStyle = '#475569';
      ctx.fillRect(6, 11, 20, 10);
      ctx.fillStyle = '#334155';
      ctx.fillRect(7, 12, 18, 8);
    });
    this.sprites.lever_off = makeLeverSprite();
    this.sprites.lever_on = makeLeverSprite();

    // Bookshelf (top-down wooden top shelf with paper-colored books & thin colorful covers sticking out)
    this.sprites.bookshelf = this.createPixelSprite(32, (ctx) => {
      // Drop shadow
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(2, 8, 28, 19);

      // Books sticking out the front (bottom) edge: thin colorful cover + paper-colored pages
      const coverColors = ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#0284c7'];
      const bookX = [3, 7, 12, 16, 21, 25];
      const bookH = [6, 7, 5, 7, 6, 5];
      for (let i = 0; i < coverColors.length; i++) {
        const bx = bookX[i];
        const bh = bookH[i];
        ctx.fillStyle = coverColors[i];
        ctx.fillRect(bx, 18, 4, bh);
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(bx + 1, 18, 2, bh - 1);
      }

      // Large brown wooden top shelf blocking the top side of the books
      ctx.fillStyle = '#451a03';
      ctx.fillRect(2, 6, 28, 14);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(3, 7, 26, 12);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(4, 8, 24, 10);
    });

    // Closed wooden door flush with top edge (swings CCW 90deg to left edge when open)
    this.sprites.door_closed = this.createPixelSprite(32, (ctx) => {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(0, 0, 32, 8);
      ctx.fillStyle = '#334155';
      ctx.fillRect(4, 0, 3, 8);
      ctx.fillRect(25, 0, 3, 8);
      ctx.strokeStyle = '#451a03';
      ctx.strokeRect(0.25, 0.25, 31.5, 7.5);
    });

    // Town NPCs (loaded from assets/npcs/*.png with canvas fallback)
    const npcConfigs = [
      { key: 'npc_buy', cloak: '#0284c7', trim: '#075985', hat: '#38bdf8' },
      { key: 'npc_sell', cloak: '#d97706', trim: '#78350f', hat: '#fbbf24' },
      { key: 'npc_chill', cloak: '#7c3aed', trim: '#4c1d95', hat: '#a78bfa' }
    ];
    for (let i = 0; i < npcConfigs.length; i++) {
      const cfg = npcConfigs[i];
      const fallback = this.createPixelSprite(32, (ctx) => {
        ctx.fillStyle = cfg.cloak;
        ctx.beginPath();
        ctx.ellipse(14, 16, 8, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = cfg.hat;
        ctx.beginPath();
        ctx.arc(15, 16, 6, 0, Math.PI * 2);
        ctx.fill();
      });
      this.loadSpriteWithFallback(cfg.key, `${cfg.key}.png`, fallback);
    }

    // Open wooden door swung aside (full tile height, with iron reinforcement bands)
    this.sprites.door_open = this.createPixelSprite(32, (ctx) => {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(0, 0, 8, 32);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 5, 8, 3);
      ctx.fillRect(0, 24, 8, 3);
      ctx.strokeStyle = '#451a03';
      ctx.strokeRect(0.25, 0.25, 7.5, 31.5);
    });

    // Door front wall sprite (wood planks + matching vertical iron bars + brass doorknob)
    this.sprites.door_side = this.createPixelSprite(32, (ctx) => {
      ctx.fillStyle = '#5c280a';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#334155';
      ctx.fillRect(4, 0, 3, 32);
      ctx.fillRect(25, 0, 3, 32);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(21, 14, 3, 4);
    });

    // Spellbook sprites (glowing tome with colored cover + gold clasp)
    const drawSpellbook = (ctx, coverColor, trimColor) => {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(6, 7, 20, 20);
      ctx.fillStyle = coverColor;
      ctx.fillRect(6, 5, 20, 20);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(23, 7, 3, 16);
      ctx.fillStyle = trimColor;
      ctx.fillRect(9, 8, 11, 14);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(13, 12, 4, 6);
    };
    this.sprites.spellbook_fireball = this.createPixelSprite(32, (ctx) => drawSpellbook(ctx, '#b91c1c', '#ef4444'));
    this.sprites.spellbook_frostnova = this.createPixelSprite(32, (ctx) => drawSpellbook(ctx, '#0369a1', '#38bdf8'));
    this.sprites.spellbook_townportal = this.createPixelSprite(32, (ctx) => drawSpellbook(ctx, '#6d28d9', '#c084fc'));
    this.sprites.spellbook_destroywalls = this.createPixelSprite(32, (ctx) => drawSpellbook(ctx, '#92400e', '#f59e0b'));

    this.sprites['emini_crystal'] = this.loadBundledImage('emini_crystal.png');
    this.sprites['ember_core'] = this.loadBundledImage('ember_core.png');
    this.sprites['venom_vial'] = this.loadBundledImage('venom_vial.png');
    this.sprites['sanctum_key'] = this.loadBundledImage('sanctum_key.png');
    this.sprites['broken_floor'] = this.loadBundledImage('broken_floor.png');
  }

  get(name) {
    return this.sprites[name];
  }
}
