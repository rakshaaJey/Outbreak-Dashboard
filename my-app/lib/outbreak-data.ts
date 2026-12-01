"use client";

import { useEffect, useState } from "react";
import Papa from "papaparse";

/** A row of public/outbreaks.csv, plus the home it was grouped into. */
export interface OutbreakRecord {
  _id: string;
  "Institution Name": string;
  "Institution Address": string;
  "Outbreak Setting": string;
  "Type of Outbreak": string;
  "Causative Agent-1": string;
  "Causative Agent-2": string;
  "Date Outbreak Began": string;
  "Date Declared Over": string;
  Active: string;
  /** Key of the OutbreakHome this record belongs to */
  homeKey: string;
}

/** One facility ("home"), collecting every unit / floor / spelling it appears under in the source data. */
export interface OutbreakHome {
  key: string;
  label: string;
  setting: string;
  address: string;
  count: number;
  activeCount: number;
  /** Lower-cased text the picker searches: label, address and every name variant */
  search: string;
}

export function parseDate(s: string): Date | null {
  if (!s) return null;
  const d = new Date(`${s}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function recordMatchesFilter(
  r: OutbreakRecord,
  startDate: Date | null,
  endDate: Date | null,
  status: string,
  setting: string,
  outbreakType: string,
  agent: string,
  homes: readonly string[],
): boolean {
  const began = parseDate(r["Date Outbreak Began"]);
  if (!began) return false;
  if (startDate && began < startDate) return false;
  if (endDate && began > endDate) return false;
  if (status === "Active" && r.Active !== "Y") return false;
  if (status === "Inactive" && r.Active !== "N") return false;
  if (setting && r["Outbreak Setting"] !== setting) return false;
  if (outbreakType && r["Type of Outbreak"] !== outbreakType) return false;
  if (agent && r["Causative Agent-1"] !== agent && r["Causative Agent-2"] !== agent) return false;
  if (homes.length > 0 && !homes.includes(r.homeKey)) return false;
  return true;
}

// ── Grouping records into homes ──────────────────────────────────────────────
//
// The source data has no facility ID: "Institution Name" carries the unit or floor ("Kennedy Lodge - 3N")
// and both the name and the address are spelled inconsistently from year to year. Records are grouped by
// normalised address + setting (which absorbs name variants), each group is labelled with the name its
// records share, and groups that end up with the same label are merged (which absorbs address variants).

const ADDRESS_WORDS: Record<string, string> = {
  street: "st", avenue: "ave", road: "rd", drive: "dr", boulevard: "blvd", crescent: "cres",
  place: "pl", court: "crt", parkway: "pky", pkwy: "pky", east: "e", west: "w", north: "n", south: "s",
};

function normalizeAddress(address: string): string {
  return address
    .toLowerCase()
    .split(/\s+-\s+/)[0] // drop unit suffixes like "1001 Queen St W - Unit 1-2"
    .replace(/[.,]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => ADDRESS_WORDS[w] ?? w)
    .join(" ");
}

function nameParts(name: string): string[] {
  return name.split(/\s+-\s*|\s*-\s+/).map((p) => p.trim()).filter(Boolean);
}

function normalizeLabel(label: string): string {
  return label.toLowerCase().replace(/\s+/g, " ").trim();
}

function mostCommon(values: string[]): string {
  const counts = new Map<string, number>();
  let best = "";
  for (const v of values) {
    const n = (counts.get(v) ?? 0) + 1;
    counts.set(v, n);
    if (n > (counts.get(best) ?? 0)) best = v;
  }
  return best;
}

/** The longest "A - B - C" prefix shared by at least half of the names — the facility without its unit. */
function sharedName(names: string[]): string {
  const counts = new Map<string, number>();
  for (const name of names) {
    const parts = nameParts(name);
    for (let i = 1; i <= parts.length; i++) {
      const prefix = parts.slice(0, i).join(" - ");
      counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
    }
  }
  const max = Math.max(0, ...counts.values());
  let best = "";
  let bestDepth = 0;
  for (const [prefix, n] of counts) {
    if (n < max / 2) continue;
    const depth = nameParts(prefix).length;
    if (depth > bestDepth || (depth === bestDepth && n > (counts.get(best) ?? 0))) {
      best = prefix;
      bestDepth = depth;
    }
  }
  return best || "Unknown";
}

type RawRecord = Omit<OutbreakRecord, "homeKey">;

export function groupIntoHomes(raw: RawRecord[]): { records: OutbreakRecord[]; homes: OutbreakHome[] } {
  // Pass 1: group by address + setting
  const byAddress = new Map<string, RawRecord[]>();
  for (const r of raw) {
    const key = `${normalizeAddress(r["Institution Address"] ?? "")}|${r["Outbreak Setting"] ?? ""}`;
    const group = byAddress.get(key);
    if (group) group.push(r);
    else byAddress.set(key, [r]);
  }

  // Pass 2: merge groups that share a label within a setting
  const merged = new Map<string, { label: string; records: RawRecord[] }>();
  for (const group of byAddress.values()) {
    const label = sharedName(group.map((r) => (r["Institution Name"] ?? "").trim()));
    const key = `${normalizeLabel(label)}|${group[0]["Outbreak Setting"] ?? ""}`;
    const existing = merged.get(key);
    if (!existing) merged.set(key, { label, records: [...group] });
    else {
      // keep the spelling used by the larger group
      if (group.length > existing.records.length) existing.label = label;
      existing.records.push(...group);
    }
  }

  // Pass 3: a stray group labelled "Home - Unit" (e.g. a one-off address typo) folds into "Home"
  for (const [key, group] of [...merged]) {
    const setting = key.slice(key.lastIndexOf("|") + 1);
    const parts = nameParts(group.label);
    for (let i = parts.length - 1; i >= 1; i--) {
      const parentKey = `${normalizeLabel(parts.slice(0, i).join(" - "))}|${setting}`;
      const parent = merged.get(parentKey);
      if (parent && parent !== group && parent.records.length >= group.records.length) {
        parent.records.push(...group.records);
        merged.delete(key);
        break;
      }
    }
  }

  // Pass 4: a handful of records filed under a different setting than the home's usual one
  // (e.g. a retirement home logged once as "LTCH") fold into that much larger home
  const byLabel = new Map<string, { key: string; group: { label: string; records: RawRecord[] } }[]>();
  for (const [key, group] of merged) {
    const label = normalizeLabel(group.label);
    byLabel.set(label, [...(byLabel.get(label) ?? []), { key, group }]);
  }
  for (const [key, group] of [...merged]) {
    if (group.records.length > 3) continue;
    const parts = nameParts(group.label);
    for (let i = parts.length; i >= 1; i--) {
      const parent = (byLabel.get(normalizeLabel(parts.slice(0, i).join(" - "))) ?? [])
        .filter((c) => c.key !== key && merged.has(c.key) && c.group.records.length >= group.records.length * 4)
        .sort((a, b) => b.group.records.length - a.group.records.length)[0];
      if (parent) {
        parent.group.records.push(...group.records);
        merged.delete(key);
        break;
      }
    }
  }

  const records: OutbreakRecord[] = [];
  const homes: OutbreakHome[] = [];
  for (const [key, group] of merged) {
    const address = mostCommon(group.records.map((r) => (r["Institution Address"] ?? "").split(/\s+-\s+/)[0].trim()));
    const names = new Set(group.records.map((r) => (r["Institution Name"] ?? "").trim()));
    homes.push({
      key,
      label: group.label,
      setting: mostCommon(group.records.map((r) => r["Outbreak Setting"] ?? "")),
      address,
      count: group.records.length,
      activeCount: group.records.filter((r) => r.Active === "Y").length,
      search: [group.label, address, ...names].join(" ").toLowerCase(),
    });
    for (const r of group.records) records.push({ ...r, homeKey: key });
  }
  homes.sort((a, b) => a.label.localeCompare(b.label) || a.setting.localeCompare(b.setting));
  return { records, homes };
}

// ── Loading ──────────────────────────────────────────────────────────────────

interface OutbreakData {
  records: OutbreakRecord[];
  homes: OutbreakHome[];
}

let cache: Promise<OutbreakData> | null = null;

/** Fetches and parses outbreaks.csv once, shared by every component on the page. */
function loadOutbreakData(): Promise<OutbreakData> {
  if (!cache) {
    cache = (async () => {
      const res = await fetch("/outbreaks.csv");
      if (!res.ok) throw new Error(`Failed to load outbreaks.csv (${res.status})`);
      const { data } = Papa.parse<RawRecord>(await res.text(), { header: true, skipEmptyLines: true });
      return groupIntoHomes(data);
    })();
    // let a later mount retry after a failed load
    cache.catch(() => { cache = null; });
  }
  return cache;
}

const EMPTY: OutbreakData = { records: [], homes: [] };

export function useOutbreakData(): OutbreakData & { loading: boolean; error: string | null } {
  const [data, setData] = useState<OutbreakData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadOutbreakData()
      .then((d) => { if (!cancelled) setData(d); })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load outbreak data");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  return { ...data, loading, error };
}
