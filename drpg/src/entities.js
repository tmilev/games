export class Entity {
  constructor(x, y, radius, footOffsetY = 0) {
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.footOffsetY = footOffsetY;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.hitFlash = 0;
  }

  moveWithCollision(dx, dy, map) {
    const fy = this.y + this.footOffsetY;
    const nextX = this.x + dx;
    if (!map.isSolidAtPixel(nextX - this.radius, fy) &&
        !map.isSolidAtPixel(nextX + this.radius, fy)) {
      this.x = nextX;
    }
    const nextY = this.y + dy;
    const nextFy = nextY + this.footOffsetY;
    if (!map.isSolidAtPixel(this.x, nextFy - this.radius) &&
        !map.isSolidAtPixel(this.x, nextFy + this.radius)) {
      this.y = nextY;
    }
  }
}

export class Player extends Entity {
  constructor(x, y) {
    super(x, y, 7, 12);
    this.maxHp = 100;
    this.hp = 100;
    this.maxMp = 60;
    this.mp = 60;
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 50;
    this.gold = 0;
    this.kills = 0;
    this.potions = 2;
    this.speed = 210;
    this.attackCooldown = 0;
    this.moveTarget = null;
    this.slashTimer = 0;
    this.slashAngle = 0;
    this.moveAngle = 0;
    this.walkTimer = 0;
    this.isMoving = false;
  }

  gainXp(amount) {
    this.xp += amount;
    let leveledUp = false;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = Math.floor(this.xpToNext * 1.45);
      this.maxHp += 20;
      this.hp = this.maxHp;
      this.maxMp += 10;
      this.mp = this.maxMp;
      leveledUp = true;
    }
    return leveledUp;
  }
}

export class Enemy extends Entity {
  constructor(x, y, kind, floor) {
    super(x, y, kind === 'boss' ? 18 : 13);
    this.kind = kind;
    const scale = 1 + (floor - 1) * 0.35;
    if (kind === 'boss') {
      this.maxHp = Math.floor(130 * scale);
      this.damage = Math.floor(18 * scale);
      this.speed = 95;
      this.xpValue = 60;
    } else if (kind === 'goblin') {
      this.maxHp = Math.floor(35 * scale);
      this.damage = Math.floor(9 * scale);
      this.speed = 130;
      this.xpValue = 18;
    } else {
      this.maxHp = Math.floor(48 * scale);
      this.damage = Math.floor(12 * scale);
      this.speed = 105;
      this.xpValue = 22;
    }
    this.hp = this.maxHp;
    this.attackCooldown = 0;
    this.chillTimer = 0;
  }
}

export class Projectile {
  constructor(x, y, vx, vy, damage, color) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.damage = damage;
    this.color = color;
    this.radius = 7;
    this.life = 1.6;
  }
}

export class LootItem {
  constructor(x, y, kind, amount) {
    this.x = x;
    this.y = y;
    this.kind = kind;
    this.amount = amount;
    this.bobTimer = Math.random() * Math.PI * 2;
  }
}

export class FloatingText {
  constructor(x, y, text, color) {
    this.x = x;
    this.y = y;
    this.text = text;
    this.color = color;
    this.life = 0.9;
  }
}
