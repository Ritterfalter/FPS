/**
 * SaveSystem.js - Local persistence via IndexedDB with LocalStorage fallback.
 * Stores player profile, progression, loadout, settings, match history.
 */

export class SaveSystem {
  constructor() {
    this.db = null;
    this.ready = false;
    this.useLocalStorage = false;
    this.profile = {
      level: 1, xp: 0, xpToNext: 1000,
      stats: { kills:0, deaths:0, shots:0, hits:0, captures:0, revives:0, matches:0, wins:0 },
      unlocks: { weapons: ['rifle','pistol','knife'], attachments: {}, classes: ['assault'] },
      loadout: ['rifle','pistol','knife'],
      settings: { sensitivity: 1.0, fov: 75, graphics: 'high', masterVolume: 0.7, sfxVolume: 0.8 },
    };
  }

  async init() {
    try {
      const req = indexedDB.open('UltimateFPS', 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('profile')) db.createObjectStore('profile', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('matches')) db.createObjectStore('matches', { keyPath: 'id', autoIncrement: true });
      };
      req.onsuccess = (e) => {
        this.db = e.target.result;
        this.ready = true;
        this._load();
      };
      req.onerror = () => this._fallbackLS();
    } catch (e) {
      this._fallbackLS();
    }
  }

  _fallbackLS() {
    this.useLocalStorage = true;
    this.ready = true;
    this._load();
  }

  _load() {
    const raw = this.useLocalStorage ? localStorage.getItem('uf_profile') : null;
    if (raw) {
      try { this.profile = JSON.parse(raw); } catch (e) {}
    } else if (this.db) {
      const tx = this.db.transaction(['profile'], 'readonly');
      const store = tx.objectStore('profile');
      const get = store.get('main');
      get.onsuccess = () => {
        if (get.result) this.profile = get.result;
      };
    }
  }

  save() {
    const data = JSON.stringify(this.profile);
    if (this.useLocalStorage) {
      localStorage.setItem('uf_profile', data);
    } else if (this.db && this.ready) {
      const tx = this.db.transaction(['profile'], 'readwrite');
      tx.objectStore('profile').put({ id: 'main', ...this.profile });
    }
  }

  get profileData() { return this.profile; }

  addXP(amount) {
    this.profile.xp += amount;
    while (this.profile.xp >= this.profile.xpToNext) {
      this.profile.xp -= this.profile.xpToNext;
      this.profile.level++;
      this.profile.xpToNext = Math.floor(this.profile.xpToNext * 1.4);
    }
    this.save();
  }

  setStat(key, value) {
    this.profile.stats[key] = value;
  }

  incStat(key, amount = 1) {
    this.profile.stats[key] = (this.profile.stats[key] || 0) + amount;
  }

  unlockWeapon(id) {
    if (!this.profile.unlocks.weapons.includes(id)) {
      this.profile.unlocks.weapons.push(id);
      this.save();
    }
  }

  isUnlocked(id) {
    return this.profile.unlocks.weapons.includes(id);
  }

  setLoadout(ids) {
    this.profile.loadout = ids;
    this.save();
  }

  getLoadout() {
    return this.profile.loadout;
  }

  setSetting(key, value) {
    this.profile.settings[key] = value;
    this.save();
  }

  getSetting(key) {
    return this.profile.settings[key];
  }

  addMatch(result) {
    const m = { id: Date.now(), ...result, date: new Date().toISOString() };
    this.profile.stats.matches = (this.profile.stats.matches || 0) + 1;
    if (result.won) this.profile.stats.wins = (this.profile.stats.wins || 0) + 1;
    if (this.useLocalStorage) {
      const arr = JSON.parse(localStorage.getItem('uf_matches') || '[]');
      arr.unshift(m);
      if (arr.length > 50) arr.pop();
      localStorage.setItem('uf_matches', JSON.stringify(arr));
    } else if (this.db) {
      const tx = this.db.transaction(['matches'], 'readwrite');
      tx.objectStore('matches').add(m);
    }
    this.save();
  }
}

/**
 * Progression.js - XP, levels, challenges, statistics, weapon attachments.
 */

export class Progression {
  constructor(save) {
    this.save = save;
    this.xpEvents = {
      kill: 100,
      headshot: 50,
      assist: 30,
      capture: 150,
      defend: 75,
      revive: 100,
      resupply: 25,
      repair: 40,
      win: 300,
    };
  }

  award(event, amount = 1) {
    const xp = (this.xpEvents[event] || 10) * amount;
    this.save.addXP(xp);
    return xp;
  }

  recordKill(victim, hitPart, weapon) {
    this.save.incStat('kills');
    if (hitPart === 'head') this.award('headshot');
    else this.award('kill');
    // weapon progression (per-weapon xp) - stub
  }

  recordDeath() {
    this.save.incStat('deaths');
  }

  recordCapture() {
    this.save.incStat('captures');
    this.award('capture');
  }

  recordRevive() {
    this.save.incStat('revives');
    this.award('revive');
  }

  getLevelInfo() {
    const p = this.save.profile;
    return { level: p.level, xp: p.xp, xpToNext: p.xpToNext, pct: (p.xp / p.xpToNext * 100) || 0 };
  }

  getStats() {
    return this.save.profile.stats;
  }
}
