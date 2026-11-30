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
    this.sprites.hero = this.createPixelSprite(16, (ctx) => {
      // Cloak & armor
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(4, 6, 8, 8);
      // Head
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(5, 2, 6, 4);
      // Helmet/hood
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(4, 1, 8, 2);
      // Eyes
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(6, 3, 1, 1);
      ctx.fillRect(9, 3, 1, 1);
      // Sword
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(12, 4, 2, 7);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(11, 10, 4, 1);
      // Boots
      ctx.fillStyle = '#451a03';
      ctx.fillRect(5, 14, 2, 2);
      ctx.fillRect(9, 14, 2, 2);
    });

    this.sprites.skeleton = this.createPixelSprite(16, (ctx) => {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(5, 2, 6, 5);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(6, 4, 1, 1);
      ctx.fillRect(9, 4, 1, 1);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(6, 7, 4, 6);
      ctx.fillRect(4, 8, 2, 4);
      ctx.fillRect(10, 8, 2, 4);
      ctx.fillRect(5, 13, 2, 3);
      ctx.fillRect(9, 13, 2, 3);
    });

    this.sprites.goblin = this.createPixelSprite(16, (ctx) => {
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(5, 3, 6, 4);
      ctx.fillRect(3, 4, 2, 2);
      ctx.fillRect(11, 4, 2, 2);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(6, 4, 1, 1);
      ctx.fillRect(9, 4, 1, 1);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(4, 7, 8, 6);
      ctx.fillStyle = '#15803d';
      ctx.fillRect(5, 13, 2, 3);
      ctx.fillRect(9, 13, 2, 3);
    });

    this.sprites.boss = this.createPixelSprite(16, (ctx) => {
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(3, 5, 10, 9);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(4, 2, 8, 4);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(3, 1, 2, 2);
      ctx.fillRect(11, 1, 2, 2);
      ctx.fillRect(6, 3, 1, 1);
      ctx.fillRect(9, 3, 1, 1);
      ctx.fillStyle = '#450a0a';
      ctx.fillRect(4, 14, 3, 2);
      ctx.fillRect(9, 14, 3, 2);
    });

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
