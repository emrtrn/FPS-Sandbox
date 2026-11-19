// Build resolution: weapon + chosen attachments -> the stats the game fires
// with. Pure and DOM-free, so the game, the editor's preview and an agent's
// check all get the same numbers.
import type { AssetId } from "@forge/sdk";
import {
  STATS,
  type AttachmentDoc, type CamoDoc, type Modifier, type Slot, type Trait, type WeaponDoc, type WeaponStats,
} from "./schema.ts";

export interface ResolvedWeapon {
  readonly stats: WeaponStats;
  /** Resolved / base reload time; scales the single-round load timings too. */
  readonly reloadScale: number;
  readonly traits: ReadonlySet<Trait>;
  readonly equipped: Readonly<Partial<Record<Slot, AssetId>>>;
  /** Why a choice was ignored or the data disagrees; empty when all is well. */
  readonly problems: readonly string[];
}

const WHOLE: ReadonlySet<keyof WeaponStats> = new Set(["pellets", "magazine", "reserve", "fireRate"]);

export function resolveWeapon(
  weapon: WeaponDoc,
  chosen: readonly (AssetId | null)[],
  attachmentOf: (id: AssetId) => AttachmentDoc | undefined,
): ResolvedWeapon {
  const problems: string[] = [];
  const equipped: Partial<Record<Slot, AssetId>> = {};
  const applied: Modifier[] = [];
  const traits = new Set<Trait>();
  const picks = new Map<Slot, AssetId>();

  for (const id of chosen) {
    if (id === null) continue;
    const doc = attachmentOf(id);
    if (!doc) { problems.push(`attachment ${id} not found`); continue; }
    if (picks.has(doc.slot)) { problems.push(`two attachments chosen for ${doc.slot}; kept the first`); continue; }
    picks.set(doc.slot, id);
  }

  const seenSlots = new Set<Slot>();
  for (const entry of weapon.slots) {
    if (seenSlots.has(entry.slot)) { problems.push(`slot ${entry.slot} listed twice; the second is ignored`); continue; }
    seenSlots.add(entry.slot);
    const options = entry.options.filter((o) => o.attachment !== null);
    if (options.length === 0) continue;
    const wanted = picks.get(entry.slot);
    let option = options.find((o) => o.attachment === wanted);
    if (wanted !== undefined && !option) problems.push(`${wanted} does not fit ${entry.slot} on this weapon; default used`);
    if (!option && entry.allowEmpty) continue;
    option ??= options[0]!;
    const id = option.attachment!;
    const doc = attachmentOf(id);
    if (!doc) { problems.push(`attachment ${id} not found`); continue; }
    if (doc.slot !== entry.slot) { problems.push(`${id} is a ${doc.slot} part but listed under ${entry.slot}`); continue; }
    equipped[entry.slot] = id;
    applied.push(...(option.override.length > 0 ? option.override : doc.modifiers));
    for (const trait of doc.traits) traits.add(trait);
  }
  for (const [slot, id] of picks) {
    if (!seenSlots.has(slot)) problems.push(`this weapon has no ${slot} slot; ${id} ignored`);
  }

  const base = weapon.stats;
  const stats = applyModifiers(base, applied);
  if (weapon.reserveFollowsMagazine && base.magazine > 0) {
    stats.reserve = Math.round(stats.reserve * (stats.magazine / base.magazine));
  }
  return {
    stats,
    reloadScale: base.reloadTime > 0 ? stats.reloadTime / base.reloadTime : 1,
    traits,
    equipped,
    problems,
  };
}

/** result = (base + sum of adds) * product of multiplies, per stat; never below zero. */
export function applyModifiers(base: WeaponStats, modifiers: readonly Modifier[]): WeaponStats {
  const add = new Map<keyof WeaponStats, number>();
  const mul = new Map<keyof WeaponStats, number>();
  for (const m of modifiers) {
    if (m.op === "add") add.set(m.stat, (add.get(m.stat) ?? 0) + m.value);
    else mul.set(m.stat, (mul.get(m.stat) ?? 1) * m.value);
  }
  const out = { ...base };
  for (const stat of STATS) {
    let v = (base[stat] + (add.get(stat) ?? 0)) * (mul.get(stat) ?? 1);
    if (WHOLE.has(stat)) v = Math.round(v);
    if (stat === "pellets" || stat === "magazine" || stat === "fireRate") v = Math.max(1, v);
    out[stat] = Math.max(0, v);
  }
  return out;
}

/** Damage of one pellet at `distance` metres: smooth fall from near to far. */
export function damageAt(stats: WeaponStats, distance: number, part: "body" | "head" | "limb" = "body"): number {
  const span = stats.rangeFar - stats.rangeNear;
  const t = span <= 0 ? (distance <= stats.rangeNear ? 0 : 1) : Math.min(1, Math.max(0, (distance - stats.rangeNear) / span));
  const s = t * t * (3 - 2 * t);
  const d = stats.damageNear + (stats.damageFar - stats.damageNear) * s;
  return d * (part === "head" ? stats.headMultiplier : part === "limb" ? stats.limbMultiplier : 1);
}

// ---------------------------------------------------------------- camos

export interface WeaponProgress { readonly kills: number; readonly headshots: number; }

export interface CamoContext {
  readonly weapons: readonly AssetId[];
  camo(id: AssetId): CamoDoc | undefined;
  progress(weapon: AssetId): WeaponProgress;
}

export function camoUnlocked(camoId: AssetId, weapon: AssetId, ctx: CamoContext, visiting: Set<AssetId> = new Set()): boolean {
  const camo = ctx.camo(camoId);
  if (!camo || visiting.has(camoId)) return false;
  const p = ctx.progress(weapon);
  if (p.kills < camo.unlock.kills || p.headshots < camo.unlock.headshots) return false;
  const prerequisite = camo.unlock.camoOnAllWeapons;
  if (prerequisite === null) return true;
  visiting.add(camoId);
  const ok = ctx.weapons.every((w) => camoUnlocked(prerequisite, w, ctx, visiting));
  visiting.delete(camoId);
  return ok;
}
