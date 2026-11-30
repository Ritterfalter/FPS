/**
 * WeaponTypes.js - Weapon definitions. Each weapon has its own stats, model
 * builder, sounds, and animation parameters.
 */

export const WEAPON_SLOTS = {
  PRIMARY: 'primary',
  SECONDARY: 'secondary',
  MELEE: 'melee',
};

// Base fire modes
export const FIRE_MODE = {
  AUTO: 'auto',
  SEMI: 'semi',
  BURST: 'burst',
};

// Weapon template factory
export function makeWeaponDef(id, override = {}) {
  const base = {
    id,
    name: 'Weapon',
    slot: WEAPON_SLOTS.PRIMARY,
    fireMode: FIRE_MODE.AUTO,
    rpm: 600,
    damage: 25,
    range: 200,
    accuracy: 0.02,          // spread in radians
    recoil: 0.5,
    recoilRecovery: 10,
    spreadIncrease: 0.005,
    spreadMax: 0.1,
    spreadDecay: 4,
    magSize: 30,
    mag: 30,
    reserve: 90,
    reloadTime: 2.2,
    reloadEmptyAdd: 0.5,     // extra after empty reload
    aimSway: 0.015,
    moveSway: 0.03,
    fireSound: 'shot_rifle',
    reloadSound: 'reload_rifle',
    impactSound: 'impact_concrete',
    tracer: true,
    bulletSpeed: 1200,       // tracer visual speed
    kickPitch: 0.12,
    kickYaw: 0.06,
    hipSpreadMultiplier: 2.0,
    adsSpreadMultiplier: 0.35,
    adsSpeed: 8,
    ...override,
  };
  // derived
  base.fireInterval = 60 / base.rpm;
  return base;
}

export const WEAPONS = {
  // Assault Rifle
  m4a1: makeWeaponDef('rifle', {
    id: 'rifle',
    name: 'M4A1 Carbine',
    slot: WEAPON_SLOTS.PRIMARY,
    fireMode: FIRE_MODE.AUTO,
    rpm: 750,
    damage: 28,
    range: 220,
    accuracy: 0.018,
    recoil: 0.45,
    magSize: 30,
    mag: 30,
    reserve: 120,
    reloadTime: 2.0,
    kickPitch: 0.11,
    kickYaw: 0.05,
    model: 'rifle',
  }),

  ak12: makeWeaponDef('ak', {
    id: 'ak',
    name: 'AK-12',
    slot: WEAPON_SLOTS.PRIMARY,
    fireMode: FIRE_MODE.AUTO,
    rpm: 650,
    damage: 36,
    range: 200,
    accuracy: 0.025,
    recoil: 0.65,
    magSize: 30,
    mag: 30,
    reserve: 90,
    reloadTime: 2.4,
    kickPitch: 0.16,
    kickYaw: 0.08,
    model: 'rifle',
  }),

  // SMG
  mp5: makeWeaponDef('smg', {
    id: 'smg',
    name: 'MP5',
    slot: WEAPON_SLOTS.PRIMARY,
    fireMode: FIRE_MODE.AUTO,
    rpm: 850,
    damage: 18,
    range: 120,
    accuracy: 0.03,
    recoil: 0.35,
    magSize: 30,
    mag: 30,
    reserve: 120,
    reloadTime: 1.8,
    kickPitch: 0.09,
    kickYaw: 0.04,
    model: 'smg',
  }),

  // LMG
  lmg: makeWeaponDef('lmg', {
    id: 'lmg',
    name: 'M249 SAW',
    slot: WEAPON_SLOTS.PRIMARY,
    fireMode: FIRE_MODE.AUTO,
    rpm: 850,
    damage: 24,
    range: 260,
    accuracy: 0.04,
    recoil: 0.7,
    magSize: 100,
    mag: 100,
    reserve: 200,
    reloadTime: 4.5,
    kickPitch: 0.18,
    kickYaw: 0.09,
    model: 'lmg',
  }),

  // DMR
  dmr: makeWeaponDef('dmr', {
    id: 'dmr',
    name: 'M14 DMR',
    slot: WEAPON_SLOTS.PRIMARY,
    fireMode: FIRE_MODE.SEMI,
    rpm: 350,
    damage: 55,
    range: 300,
    accuracy: 0.012,
    recoil: 0.5,
    magSize: 20,
    mag: 20,
    reserve: 60,
    reloadTime: 2.6,
    kickPitch: 0.22,
    kickYaw: 0.1,
    model: 'rifle',
  }),

  // Sniper
  sniper: makeWeaponDef('sniper', {
    id: 'sniper',
    name: 'AWP Sniper',
    slot: WEAPON_SLOTS.PRIMARY,
    fireMode: FIRE_MODE.SEMI,
    rpm: 90,
    damage: 110,
    range: 400,
    accuracy: 0.006,
    recoil: 0.9,
    magSize: 5,
    mag: 5,
    reserve: 30,
    reloadTime: 3.4,
    kickPitch: 0.45,
    kickYaw: 0.2,
    adsSpreadMultiplier: 0.1,
    model: 'sniper',
  }),

  // Shotgun
  shotgun: makeWeaponDef('shotgun', {
    id: 'shotgun',
    name: '870 Shotgun',
    slot: WEAPON_SLOTS.PRIMARY,
    fireMode: FIRE_MODE.SEMI,
    rpm: 180,
    damage: 12,          // per pellet
    range: 60,
    accuracy: 0.12,
    recoil: 1.1,
    pellets: 8,
    magSize: 6,
    mag: 6,
    reserve: 24,
    reloadTime: 3.0,
    reloadShell: true,   // shell-by-shell
    kickPitch: 0.35,
    kickYaw: 0.15,
    model: 'shotgun',
    fireSound: 'shot_shotgun',
  }),

  // Pistol
  pistol: makeWeaponDef('pistol', {
    id: 'pistol',
    name: 'M1911',
    slot: WEAPON_SLOTS.SECONDARY,
    fireMode: FIRE_MODE.SEMI,
    rpm: 300,
    damage: 38,
    range: 100,
    accuracy: 0.04,
    recoil: 0.5,
    magSize: 12,
    mag: 12,
    reserve: 48,
    reloadTime: 1.6,
    kickPitch: 0.18,
    kickYaw: 0.09,
    model: 'pistol',
    fireSound: 'shot_pistol',
    reloadSound: 'reload_pistol',
  }),

  // Melee knife
  knife: makeWeaponDef('knife', {
    id: 'knife',
    name: 'Tactical Knife',
    slot: WEAPON_SLOTS.MELEE,
    fireMode: FIRE_MODE.SEMI,
    rpm: 120,
    damage: 60,
    range: 2.2,
    accuracy: 0,
    recoil: 0,
    magSize: 0,
    mag: 0,
    reserve: 0,
    reloadTime: 0,
    kickPitch: 0.1,
    kickYaw: 0.05,
    model: 'knife',
    melee: true,
  }),
};

export const DEFAULT_LOADOUT = ['rifle', 'pistol', 'knife'];
