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

  buildAll() {
    // 32x32 3/4 angled view hero (top of helmet + face + cloak + alternating stride + sword)
    const drawHeroBase = (ctx, stride) => {
      // Soft ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(8, 26, 16, 4);

      // Cloak flowing behind
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(6, 14, 5, 11);

      // Helmet crown (seen from above) with highlight
      ctx.fillStyle = '#1e40af';
      ctx.fillRect(9, 2, 14, 7);
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(11, 3, 10, 4);
      ctx.fillStyle = '#93c5fd';
      ctx.fillRect(13, 3, 6, 2);

      // Face / visor opening
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(10, 9, 12, 4);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(14, 10, 2, 2);
      ctx.fillRect(19, 10, 2, 2);

      // Armor torso & shoulders
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(8, 13, 16, 10);
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(10, 14, 12, 6);
      // Belt
      ctx.fillStyle = '#78350f';
      ctx.fillRect(8, 21, 16, 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(15, 21, 2, 2);

      // Alternating legs/boots
      ctx.fillStyle = '#451a03';
      ctx.fillRect(10 + (stride > 0 ? 2 : 0), 23, 4, stride > 0 ? 6 : 4);
      ctx.fillRect(18 + (stride < 0 ? -2 : 0), 23, 4, stride < 0 ? 6 : 4);

      // Sword held at 3/4 angle
      const armY = stride !== 0 ? 16 : 17;
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(22, armY + 1, 5, 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(24, armY - 9, 3, 11);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(25, armY - 8, 1, 9);
    };
    this.sprites.hero = this.createPixelSprite(32, (ctx) => drawHeroBase(ctx, 0));
    this.sprites.hero_walk1 = this.createPixelSprite(32, (ctx) => drawHeroBase(ctx, 1));
    this.sprites.hero_walk2 = this.createPixelSprite(32, (ctx) => drawHeroBase(ctx, -1));

    // 32x32 3/4 angled view monsters (matching hero perspective, with 2-frame walk stride)
    const drawSkeletonBase = (ctx, stride) => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(9, 26, 14, 4);
      // Skull crown + face
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(10, 3, 12, 9);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(12, 4, 8, 4);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(12, 8, 3, 3);
      ctx.fillRect(17, 8, 3, 3);
      // Ribcage & spine
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(11, 13, 10, 10);
      ctx.fillStyle = '#475569';
      ctx.fillRect(13, 15, 6, 2);
      ctx.fillRect(13, 18, 6, 2);
      // Bony arms & alternating legs
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(7, 14 + (stride > 0 ? -1 : 1), 3, 7);
      ctx.fillRect(22, 14 + (stride < 0 ? -1 : 1), 3, 7);
      ctx.fillRect(11 + (stride > 0 ? 1 : 0), 23, 3, stride > 0 ? 6 : 4);
      ctx.fillRect(18 + (stride < 0 ? -1 : 0), 23, 3, stride < 0 ? 6 : 4);
    };
    this.sprites.skeleton = this.createPixelSprite(32, (ctx) => drawSkeletonBase(ctx, 0));
    this.sprites.skeleton_walk1 = this.createPixelSprite(32, (ctx) => drawSkeletonBase(ctx, 1));
    this.sprites.skeleton_walk2 = this.createPixelSprite(32, (ctx) => drawSkeletonBase(ctx, -1));

    const drawGoblinBase = (ctx, stride) => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(9, 26, 14, 4);
      // Pointed ears
      ctx.fillStyle = '#15803d';
      ctx.fillRect(6, 7, 4, 3);
      ctx.fillRect(22, 7, 4, 3);
      // Green head from 3/4 above
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(10, 4, 12, 9);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(12, 5, 8, 3);
      // Red eyes
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(12, 9, 2, 2);
      ctx.fillRect(18, 9, 2, 2);
      // Leather tunic
      ctx.fillStyle = '#78350f';
      ctx.fillRect(9, 13, 14, 10);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(11, 14, 10, 5);
      // Alternating legs & dagger
      ctx.fillStyle = '#15803d';
      ctx.fillRect(11 + (stride > 0 ? 1 : 0), 23, 3, stride > 0 ? 6 : 4);
      ctx.fillRect(18 + (stride < 0 ? -1 : 0), 23, 3, stride < 0 ? 6 : 4);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(23, 14 + (stride !== 0 ? -1 : 0), 3, 7);
    };
    this.sprites.goblin = this.createPixelSprite(32, (ctx) => drawGoblinBase(ctx, 0));
    this.sprites.goblin_walk1 = this.createPixelSprite(32, (ctx) => drawGoblinBase(ctx, 1));
    this.sprites.goblin_walk2 = this.createPixelSprite(32, (ctx) => drawGoblinBase(ctx, -1));

    const drawBossBase = (ctx, stride) => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(6, 26, 20, 5);
      // Horns
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(7, 1, 3, 5);
      ctx.fillRect(22, 1, 3, 5);
      // Demon head
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(9, 3, 14, 10);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(11, 4, 10, 4);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(12, 9, 3, 2);
      ctx.fillRect(17, 9, 3, 2);
      // Broad dark-red armor
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(6, 13, 20, 11);
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(8, 14, 16, 6);
      // Heavy boots & axe
      ctx.fillStyle = '#450a0a';
      ctx.fillRect(9 + (stride > 0 ? 1 : 0), 24, 5, stride > 0 ? 6 : 4);
      ctx.fillRect(18 + (stride < 0 ? -1 : 0), 24, 5, stride < 0 ? 6 : 4);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(25, 10 + (stride !== 0 ? -1 : 0), 4, 12);
    };
    this.sprites.boss = this.createPixelSprite(32, (ctx) => drawBossBase(ctx, 0));
    this.sprites.boss_walk1 = this.createPixelSprite(32, (ctx) => drawBossBase(ctx, 1));
    this.sprites.boss_walk2 = this.createPixelSprite(32, (ctx) => drawBossBase(ctx, -1));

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
  }

  get(name) {
    return this.sprites[name];
  }
}
