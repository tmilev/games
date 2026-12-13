export class SpriteCache {
  constructor() {
    this.sprites = {};
    this.buildAll();
  }

  createPixelSprite(size, drawFn) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    drawFn(ctx, size);
    return c;
  }

  loadPngSprite(src) {
    const img = new Image();
    img.src = src;
    return img;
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
    this.sprites.hero = this.createPixelSprite(32, (ctx) => drawHeroBase(ctx, 0));
    this.sprites.hero_walk1 = this.createPixelSprite(32, (ctx) => drawHeroBase(ctx, 1));
    this.sprites.hero_walk2 = this.createPixelSprite(32, (ctx) => drawHeroBase(ctx, -1));
    this.sprites.hero_atk1 = this.createPixelSprite(32, (ctx) => drawHeroBase(ctx, 10));
    this.sprites.hero_atk2 = this.createPixelSprite(32, (ctx) => drawHeroBase(ctx, 11));

    // 32x32 pure top-down GTA-style monsters (viewed from above, facing +X / right)
    const drawSkeletonBase = (ctx, stride) => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(7, 7, 18, 18);
      // Bony shoulders from above
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(9, 6, 10, 20);
      // Skull from above
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(12, 9, 11, 14);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(20, 11, 3, 3);
      ctx.fillRect(20, 18, 3, 3);
      // Bony arms reaching forward or swinging
      ctx.fillStyle = '#e2e8f0';
      if (stride === 10) {
        ctx.fillRect(19, 3, 10, 4);
        ctx.fillRect(18, 22, 7, 3);
      } else if (stride === 11) {
        ctx.fillRect(18, 6, 7, 3);
        ctx.fillRect(19, 25, 10, 4);
      } else {
        ctx.fillRect(19 + (stride > 0 ? 2 : -1), 5, 8, 3);
        ctx.fillRect(19 + (stride < 0 ? 2 : -1), 24, 8, 3);
      }
    };
    // Procedural skeleton (commented out for reference):
    // this.sprites.skeleton = this.createPixelSprite(32, (ctx) => drawSkeletonBase(ctx, 0));
    // this.sprites.skeleton_walk1 = this.createPixelSprite(32, (ctx) => drawSkeletonBase(ctx, 1));
    // this.sprites.skeleton_walk2 = this.createPixelSprite(32, (ctx) => drawSkeletonBase(ctx, -1));
    // this.sprites.skeleton_atk1 = this.createPixelSprite(32, (ctx) => drawSkeletonBase(ctx, 10));
    // this.sprites.skeleton_atk2 = this.createPixelSprite(32, (ctx) => drawSkeletonBase(ctx, 11));
    this.sprites.skeleton = this.loadPngSprite(require('skeleton.png').default);
    this.sprites.skeleton_walk1 = this.loadPngSprite(require('skeleton_walk1.png').default);
    this.sprites.skeleton_walk2 = this.loadPngSprite(require('skeleton_walk2.png').default);
    this.sprites.skeleton_atk1 = this.loadPngSprite(require('skeleton_atk1.png').default);
    this.sprites.skeleton_atk2 = this.loadPngSprite(require('skeleton_atk2.png').default);

    const drawGoblinBase = (ctx, stride) => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(7, 7, 18, 18);
      // Leather shoulders from above
      ctx.fillStyle = '#78350f';
      ctx.fillRect(8, 7, 11, 18);
      // Green head + pointed ears from above
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(12, 9, 11, 14);
      ctx.fillRect(13, 4, 4, 5);
      ctx.fillRect(13, 23, 4, 5);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(20, 11, 3, 2);
      ctx.fillRect(20, 19, 3, 2);
      // Dagger pointing forward or slashing
      ctx.fillStyle = '#cbd5e1';
      if (stride === 10) {
        ctx.fillRect(21, 5, 8, 4);
      } else if (stride === 11) {
        ctx.fillRect(23, 14, 9, 3);
      } else {
        ctx.fillRect(21 + (stride !== 0 ? 2 : 0), 22, 8, 3);
      }
    };
    // Procedural goblin (commented out for reference):
    // this.sprites.goblin = this.createPixelSprite(32, (ctx) => drawGoblinBase(ctx, 0));
    // this.sprites.goblin_walk1 = this.createPixelSprite(32, (ctx) => drawGoblinBase(ctx, 1));
    // this.sprites.goblin_walk2 = this.createPixelSprite(32, (ctx) => drawGoblinBase(ctx, -1));
    // this.sprites.goblin_atk1 = this.createPixelSprite(32, (ctx) => drawGoblinBase(ctx, 10));
    // this.sprites.goblin_atk2 = this.createPixelSprite(32, (ctx) => drawGoblinBase(ctx, 11));
    this.sprites.goblin = this.loadPngSprite(require('goblin.png').default);
    this.sprites.goblin_walk1 = this.loadPngSprite(require('goblin_walk1.png').default);
    this.sprites.goblin_walk2 = this.loadPngSprite(require('goblin_walk2.png').default);
    this.sprites.goblin_atk1 = this.loadPngSprite(require('goblin_atk1.png').default);
    this.sprites.goblin_atk2 = this.loadPngSprite(require('goblin_atk2.png').default);

    const drawBossBase = (ctx, stride) => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(5, 5, 22, 22);
      // Broad dark-red armor shoulders from above
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(6, 4, 14, 24);
      // Demon head + horns from above
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(11, 8, 13, 16);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(13, 4, 5, 4);
      ctx.fillRect(13, 24, 5, 4);
      ctx.fillRect(21, 11, 3, 3);
      ctx.fillRect(21, 18, 3, 3);
      // Heavy axe
      ctx.fillStyle = '#e2e8f0';
      if (stride === 10) {
        ctx.fillRect(20, 3, 9, 6);
      } else if (stride === 11) {
        ctx.fillRect(23, 13, 9, 6);
      } else {
        ctx.fillRect(21 + (stride !== 0 ? 2 : 0), 23, 9, 5);
      }
    };
    // Procedural boss (commented out for reference):
    // this.sprites.boss = this.createPixelSprite(32, (ctx) => drawBossBase(ctx, 0));
    // this.sprites.boss_walk1 = this.createPixelSprite(32, (ctx) => drawBossBase(ctx, 1));
    // this.sprites.boss_walk2 = this.createPixelSprite(32, (ctx) => drawBossBase(ctx, -1));
    // this.sprites.boss_atk1 = this.createPixelSprite(32, (ctx) => drawBossBase(ctx, 10));
    // this.sprites.boss_atk2 = this.createPixelSprite(32, (ctx) => drawBossBase(ctx, 11));
    this.sprites.boss = this.loadPngSprite(require('boss.png').default);
    this.sprites.boss_walk1 = this.loadPngSprite(require('boss_walk1.png').default);
    this.sprites.boss_walk2 = this.loadPngSprite(require('boss_walk2.png').default);
    this.sprites.boss_atk1 = this.loadPngSprite(require('boss_atk1.png').default);
    this.sprites.boss_atk2 = this.loadPngSprite(require('boss_atk2.png').default);

    this.sprites.potion = this.createPixelSprite(12, (ctx) => {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(5, 1, 2, 2);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(3, 4, 6, 6);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(4, 5, 2, 2);
    });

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

    // Bookshelf front wall sprite (wooden shelves + colorful book spines)
    this.sprites.bookshelf_side = this.createPixelSprite(32, (ctx) => {
      ctx.fillStyle = '#451a03';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(1, 1, 30, 30);
      const bookColors = ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#0284c7', '#b91c1c'];
      for (let shelf = 0; shelf < 2; shelf++) {
        const sy = 3 + shelf * 15;
        ctx.fillStyle = '#291002';
        ctx.fillRect(2, sy, 28, 12);
        for (let b = 0; b < 7; b++) {
          ctx.fillStyle = bookColors[(b + shelf * 3) % bookColors.length];
          ctx.fillRect(3 + b * 4, sy + 1, 3, 10);
        }
      }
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
  }

  get(name) {
    return this.sprites[name];
  }
}
