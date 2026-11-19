// Weapons and weapon customisation: the data a designer edits in the editor
// and an agent writes with `forge edit` / JSON.
//
// Three document asset types and one save state:
//   fpssandbox.weapon      (.weapon.json)     base stats, fire / feed rules, slots
//   fpssandbox.attachment  (.attachment.json) one part for one slot, as modifiers
//   fpssandbox.camo        (.camo.json)       a finish and its unlock rule
//   fpssandbox.loadouts    (save state)       the player's builds and weapon progress
//
// Rules the runtime applies (see resolve.ts):
//   - A modifier changes one stat: result = (base + sum of adds) * product of multiplies.
//   - A weapon lists, per slot, the attachments it accepts; the first is the
//     default, or nothing when the slot allows it to stay empty.
//     An option may carry its own modifiers, which replace the attachment's for
//     that weapon only (a tube-fed shotgun's extended mag adds rounds instead of
//     scaling them).
//   - A camo fits every weapon; its unlock counts that weapon's progress.
import {
  array, assetRef, bool, defineFeature, defineJsonAssetType, defineSaveState,
  enumOf, num, object, text,
  type FieldValues, type JsonAssetDoc,
} from "@forge/sdk";

// ---------------------------------------------------------------- vocabulary

export const WEAPON_CLASSES = ["assaultRifle", "smg", "shotgun", "pistol", "marksman", "sniper", "lmg"] as const;
export type WeaponClass = (typeof WEAPON_CLASSES)[number];

export const SLOTS = ["optic", "muzzle", "underbarrel", "magazine", "stock"] as const;
export type Slot = (typeof SLOTS)[number];

/** Every stat a modifier may change. Each name is a field of `WeaponStatsFields`. */
export const STATS = [
  "damageNear", "damageFar", "rangeNear", "rangeFar", "headMultiplier", "limbMultiplier",
  "fireRate", "pellets", "magazine", "reserve", "reloadTime", "reloadEmptyTime",
  "adsTime", "sprintOutTime", "zoom", "hipSpreadStill", "hipSpreadMoving", "adsSpread",
  "recoilVertical", "recoilHorizontal", "recoilRecovery", "mobility", "adsMoveSpeed", "muzzleFlash",
] as const;
export type Stat = (typeof STATS)[number];

export const TRAITS = ["suppressed", "laser"] as const;
export type Trait = (typeof TRAITS)[number];

const MODEL = "forge.model";
const TEXTURE = "forge.texture";
const MATERIAL = "forge.material";
export const WEAPON = "fpssandbox.weapon";
export const ATTACHMENT = "fpssandbox.attachment";
export const CAMO = "fpssandbox.camo";

// ---------------------------------------------------------------- shared parts

export const ModifierFields = {
  stat: enumOf(STATS, { default: "adsTime", label: "Stat", hint: "Değiştirilen silah değeri." }),
  op: enumOf(["multiply", "add"] as const, {
    default: "multiply", label: "Operation",
    labels: { multiply: "Multiply", add: "Add" },
    hint: "Multiply: değeri çarpar (0,9 = %10 az). Add: değere ekler (+2 mermi).",
  }),
  value: num({ default: 1, step: 0.01, label: "Value", hint: "Çarpan ya da eklenen miktar." }),
};
const modifiers = (hint: string) => array(object(ModifierFields), { label: "Modifiers", hint });

// ---------------------------------------------------------------- weapon

export const WeaponStatsFields = {
  damageNear: num({ min: 0, default: 30, slider: [0, 150], label: "Damage Near", hint: "Yakın menzildeki hasar (saçma başına)." }),
  damageFar: num({ min: 0, default: 20, slider: [0, 150], label: "Damage Far", hint: "Uzak menzildeki hasar (saçma başına)." }),
  rangeNear: num({ min: 0, default: 20, slider: [0, 100], label: "Range Near", hint: "Hasarın düşmeye başladığı uzaklık (m)." }),
  rangeFar: num({ min: 0, default: 45, slider: [0, 150], label: "Range Far", hint: "Hasarın en düşüğe indiği uzaklık (m)." }),
  headMultiplier: num({ min: 0, default: 1.5, slider: [1, 3], step: 0.05, label: "Head Multiplier", hint: "Kafa isabetinde hasar çarpanı." }),
  limbMultiplier: num({ min: 0, default: 0.9, slider: [0.5, 1], step: 0.05, label: "Limb Multiplier", hint: "Bacak isabetinde hasar çarpanı." }),
  fireRate: num({ min: 1, default: 700, slider: [30, 1200], step: 1, label: "Fire Rate", hint: "Dakikadaki atış (rpm)." }),
  pellets: num({ min: 1, default: 1, slider: [1, 16], step: 1, label: "Pellets", hint: "Bir atıştaki saçma sayısı." }),
  magazine: num({ min: 1, default: 30, slider: [1, 100], step: 1, label: "Magazine", hint: "Şarjör kapasitesi." }),
  reserve: num({ min: 0, default: 150, slider: [0, 400], step: 1, label: "Reserve", hint: "Yedek mermi (temel şarjörle)." }),
  reloadTime: num({ min: 0, default: 2, slider: [0.5, 5], step: 0.05, label: "Reload Time", hint: "Şarjör değiştirme süresi (sn)." }),
  reloadEmptyTime: num({ min: 0, default: 2.4, slider: [0.5, 5], step: 0.05, label: "Reload Empty Time", hint: "Boş şarjörle değiştirme süresi (sn)." }),
  adsTime: num({ min: 0, default: 0.22, slider: [0.05, 0.6], step: 0.01, label: "ADS Time", hint: "Nişan almaya geçiş süresi (sn)." }),
  sprintOutTime: num({ min: 0, default: 0.18, slider: [0.05, 0.5], step: 0.01, label: "Sprint Out Time", hint: "Koşudan ateşe hazır olma süresi (sn)." }),
  zoom: num({ min: 1, default: 1.3, slider: [1, 4], step: 0.01, label: "Zoom", hint: "Nişanlıyken görüş büyütmesi." }),
  hipSpreadStill: num({ min: 0, default: 1.5, slider: [0, 8], step: 0.05, label: "Hip Spread Still", hint: "Dururken kalçadan dağılma (derece)." }),
  hipSpreadMoving: num({ min: 0, default: 5, slider: [0, 12], step: 0.05, label: "Hip Spread Moving", hint: "Hareket ederken kalçadan dağılma (derece)." }),
  adsSpread: num({ min: 0, default: 0.05, slider: [0, 4], step: 0.01, label: "ADS Spread", hint: "Nişanlıyken dağılma (derece)." }),
  recoilVertical: num({ min: 0, default: 1, slider: [0, 6], step: 0.05, label: "Recoil Vertical", hint: "Atış başına dikey geri tepme." }),
  recoilHorizontal: num({ min: 0, default: 0.4, slider: [0, 3], step: 0.05, label: "Recoil Horizontal", hint: "Atış başına yatay sapma." }),
  recoilRecovery: num({ min: 0, default: 6.5, slider: [0, 12], step: 0.1, label: "Recoil Recovery", hint: "Geri tepmenin toparlanma hızı." }),
  mobility: num({ min: 0, default: 1, slider: [0.7, 1.3], step: 0.01, label: "Mobility", hint: "Silah elde yürüme hızı çarpanı." }),
  adsMoveSpeed: num({ min: 0, default: 1, slider: [0.5, 1.5], step: 0.01, label: "ADS Move Speed", hint: "Nişanlı yürüme hızı çarpanı." }),
  muzzleFlash: num({ min: 0, default: 1, slider: [0, 2], step: 0.05, label: "Muzzle Flash", hint: "Namlu alevinin büyüklüğü (0 = görünmez)." }),
};

export const WeaponFields = {
  displayName: text({ default: "New Weapon", required: true, label: "Display Name", hint: "Oyunda görünen ad." }),
  weaponClass: enumOf(WEAPON_CLASSES, {
    default: "assaultRifle", label: "Class",
    labels: { assaultRifle: "Assault Rifle", smg: "SMG", shotgun: "Shotgun", pistol: "Pistol", marksman: "Marksman", sniper: "Sniper", lmg: "LMG" },
    hint: "Silah sınıfı: menü gruplaması ve nişangâh biçimi.",
  }),
  fireMode: enumOf(["auto", "semi", "burst"] as const, {
    default: "auto", label: "Fire Mode", labels: { auto: "Auto", semi: "Semi", burst: "Burst" },
    hint: "Tetik basılıyken: sürekli, tek ya da seri atış.",
  }),
  burstCount: num({ min: 2, default: 3, slider: [2, 6], step: 1, label: "Burst Count", hint: "Seri atıştaki mermi (yalnız Burst)." }),
  feed: enumOf(["magazine", "single"] as const, {
    default: "magazine", label: "Feed", labels: { magazine: "Magazine", single: "Single Rounds" },
    hint: "Magazine: şarjör bütün değişir. Single: mermiler tek tek girer (pompalı).",
  }),
  singleLoad: object({
    start: num({ min: 0, default: 0.45, slider: [0, 2], step: 0.05, label: "Start", hint: "Doldurmaya başlama süresi (sn)." }),
    perRound: num({ min: 0, default: 0.5, slider: [0.1, 2], step: 0.05, label: "Per Round", hint: "Mermi başına süre (sn)." }),
    end: num({ min: 0, default: 0.45, slider: [0, 2], step: 0.05, label: "End", hint: "Bitirme süresi (sn)." }),
  }, { label: "Single Load", hint: "Yalnız Feed = Single iken kullanılır." }),
  reserveFollowsMagazine: bool({
    default: true, label: "Reserve Follows Magazine",
    hint: "Açıkken yedek mermi şarjör büyüdükçe aynı oranda artar.",
  }),
  stats: object(WeaponStatsFields, { label: "Stats", hint: "Eklentisiz temel değerler." }),
  feel: object({
    viewKick: num({ min: 0, default: 1.3, slider: [0, 4], step: 0.05, label: "View Kick", hint: "Silah modelinin atıştaki geri savrulması." }),
    recoilClimb: num({ min: 0, default: 0.5, slider: [0, 1.5], step: 0.05, label: "Recoil Climb", hint: "Sürekli ateşte namlunun yükselme eğilimi." }),
    firstShotKick: num({ min: 0, default: 1.2, slider: [0.5, 2], step: 0.05, label: "First Shot Kick", hint: "İlk atışın geri tepme çarpanı." }),
    cameraShake: num({ min: 0, default: 0.1, slider: [0, 0.6], step: 0.01, label: "Camera Shake", hint: "Atışta kamera sarsıntısı." }),
    impactImpulse: num({ min: 0, default: 6, slider: [0, 20], step: 0.5, label: "Impact Impulse", hint: "Vurulan fizik nesnesine verilen itme." }),
    casing: enumOf(["rifle", "pistol", "shell", "none"] as const, {
      default: "rifle", label: "Casing", labels: { rifle: "Rifle", pistol: "Pistol", shell: "Shell", none: "None" },
      hint: "Atılan kovanın türü.",
    }),
  }, { label: "Feel", hint: "Yalnız his ve görüntü; oynanış değerlerini değiştirmez." }),
  slots: array(object({
    slot: enumOf(SLOTS, {
      default: "optic", label: "Slot",
      labels: { optic: "Optic", muzzle: "Muzzle", underbarrel: "Underbarrel", magazine: "Magazine", stock: "Stock" },
      hint: "Eklenti yuvası. Listede olmayan yuva bu silahta yoktur.",
    }),
    allowEmpty: bool({ default: false, label: "Allow Empty", hint: "Açıkken yuva boş kalabilir ve varsayılan boştur." }),
    options: array(object({
      attachment: assetRef({ assetType: ATTACHMENT, label: "Attachment", hint: "Bu yuvaya takılabilen eklenti." }),
      override: modifiers("Doluysa eklentinin kendi değişkenlerinin yerine bu silahta bunlar uygulanır."),
    }), { label: "Options", hint: "Kabul edilen eklentiler; ilki varsayılan." }),
  }), { label: "Slots", hint: "Silahın eklenti yuvaları ve her yuvada seçilebilenler." }),
  viewModel: assetRef({ assetType: MODEL, label: "View Model", hint: "Birinci şahıs silah modeli." }),
  worldModel: assetRef({ assetType: MODEL, label: "World Model", hint: "Yerdeki / başkasının elindeki model." }),
  icon: assetRef({ assetType: TEXTURE, label: "Icon", hint: "Menü ve kill feed silueti." }),
};

export const WeaponAssetType = defineJsonAssetType(WEAPON, 1, { suffix: ".weapon.json", fields: WeaponFields }, {
  label: "Weapon",
  hint: "Silah: temel değerler, atış ve doldurma kuralı, eklenti yuvaları.",
});

// ---------------------------------------------------------------- attachment

export const AttachmentFields = {
  displayName: text({ default: "New Attachment", required: true, label: "Display Name", hint: "Oyunda görünen ad." }),
  description: text({ default: "", multiline: true, label: "Description", hint: "Menüde adın altındaki kısa açıklama." }),
  slot: enumOf(SLOTS, {
    default: "optic", label: "Slot",
    labels: { optic: "Optic", muzzle: "Muzzle", underbarrel: "Underbarrel", magazine: "Magazine", stock: "Stock" },
    hint: "Eklentinin takıldığı yuva.",
  }),
  modifiers: modifiers("Silah değerlerine uygulanan değişiklikler. Boş = yalnız görünüm."),
  traits: array(enumOf(TRAITS, {
    default: "suppressed", label: "Trait", labels: { suppressed: "Suppressed", laser: "Laser" },
    hint: "Davranış bayrağı: susturucu (haritada görünmez) ya da görünür lazer.",
  }), { label: "Traits", hint: "Sayıyla anlatılamayan etkiler." }),
  model: assetRef({ assetType: MODEL, label: "Model", hint: "Silaha takılan model; boşsa görünmez." }),
  socket: text({ default: "", label: "Socket", hint: "Silah modelindeki bağlanma noktasının adı; boşsa yuvanın adı." }),
};

export const AttachmentAssetType = defineJsonAssetType(ATTACHMENT, 1, { suffix: ".attachment.json", fields: AttachmentFields }, {
  label: "Weapon Attachment",
  hint: "Silah eklentisi: tek yuva, değer değişkenleri, bayraklar ve model.",
});

// ---------------------------------------------------------------- camo

export const CamoFields = {
  displayName: text({ default: "New Camo", required: true, label: "Display Name", hint: "Oyunda görünen ad." }),
  description: text({ default: "", multiline: true, label: "Description", hint: "Menüdeki kısa açıklama." }),
  tier: num({ min: 0, default: 0, slider: [0, 5], step: 1, label: "Tier", hint: "Menüdeki sıra ve çerçeve rengi." }),
  material: assetRef({ assetType: MATERIAL, label: "Material", hint: "Silah gövdesine uygulanan materyal." }),
  unlock: object({
    kills: num({ min: 0, default: 0, slider: [0, 500], step: 1, label: "Kills", hint: "Bu silahla gereken öldürme (0 = koşul yok)." }),
    headshots: num({ min: 0, default: 0, slider: [0, 200], step: 1, label: "Headshots", hint: "Bu silahla gereken kafa vuruşu (0 = koşul yok)." }),
    camoOnAllWeapons: assetRef({ assetType: CAMO, label: "Camo On All Weapons", hint: "Doluysa bu kamuflaj bütün silahlarda açılmış olmalı." }),
  }, { label: "Unlock", hint: "Bütün koşullar birlikte sağlanınca açılır; hepsi boşsa baştan açık." }),
};

export const CamoAssetType = defineJsonAssetType(CAMO, 1, { suffix: ".camo.json", fields: CamoFields }, {
  label: "Weapon Camo",
  hint: "Silah kaplaması ve açılma koşulu.",
});

// ---------------------------------------------------------------- save state

export const LoadoutsState = defineSaveState("fpssandbox.loadouts", 1, {
  builds: array(object({
    weapon: assetRef({ assetType: WEAPON, label: "Weapon" }),
    attachments: array(assetRef({ assetType: ATTACHMENT, label: "Attachment" }), { label: "Attachments", hint: "Yuva başına en çok bir eklenti; eksik yuva varsayılanı alır." }),
    camo: assetRef({ assetType: CAMO, label: "Camo" }),
  }), { label: "Builds", hint: "Oyuncunun silah başına kaydettiği build." }),
  progress: array(object({
    weapon: assetRef({ assetType: WEAPON, label: "Weapon" }),
    kills: num({ min: 0, default: 0, step: 1, label: "Kills" }),
    headshots: num({ min: 0, default: 0, step: 1, label: "Headshots" }),
  }), { label: "Progress", hint: "Silah başına sayaçlar; kamuflaj kilitleri bunlardan açılır." }),
}, { label: "Loadouts", hint: "Silah build'leri ve silah ilerlemesi." });

// ---------------------------------------------------------------- feature

export const WeaponsFeature = defineFeature({
  id: "fpssandbox.weapons",
  assetTypes: [WeaponAssetType, AttachmentAssetType, CamoAssetType],
  saveStates: [LoadoutsState],
});

export type WeaponStats = FieldValues<typeof WeaponStatsFields>;
export type Modifier = FieldValues<typeof ModifierFields>;
export type WeaponDoc = JsonAssetDoc<typeof WeaponFields>;
export type AttachmentDoc = JsonAssetDoc<typeof AttachmentFields>;
export type CamoDoc = JsonAssetDoc<typeof CamoFields>;
