"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import type { OutbreakHome } from "@/lib/outbreak-data";

const MAX_ROWS = 60;

interface HomePickerProps {
  homes: OutbreakHome[];
  /** Keys of the selected homes — empty means "all homes" */
  selected: string[];
  onChange: (selected: string[]) => void;
}

/** Searchable multi-select for filtering the dashboard down to one or more homes. */
export function HomePicker({ homes, selected, onChange }: HomePickerProps) {
  const [query, setQuery] = useState("");

  const selectedHomes = useMemo(() => {
    const byKey = new Map(homes.map((h) => [h.key, h]));
    return selected.map((key) => byKey.get(key)).filter((h): h is OutbreakHome => !!h);
  }, [homes, selected]);

  const matches = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return homes;
    return homes.filter((h) => terms.every((t) => h.search.includes(t)));
  }, [homes, query]);

  function toggle(key: string) {
    onChange(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label htmlFor="home-search" className="text-sm font-medium text-muted-foreground">
          Homes
        </label>
        {selected.length > 0 && (
          <button
            onClick={() => onChange([])}
            className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
          >
            Clear ({selected.length})
          </button>
        )}
      </div>

      {selectedHomes.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {selectedHomes.map((h) => (
            <span
              key={h.key}
              title={`${h.label} — ${h.setting}`}
              className="inline-flex items-center gap-1 max-w-full rounded-full border border-primary bg-primary text-primary-foreground pl-2.5 pr-1 py-0.5 text-xs"
            >
              <span className="truncate">{h.label}</span>
              <button
                onClick={() => toggle(h.key)}
                aria-label={`Remove ${h.label}`}
                className="shrink-0 rounded-full p-0.5 hover:bg-primary-foreground/20"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
        <input
          id="home-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name or address"
          className="w-full pl-8 pr-3 py-2 border rounded-md bg-background text-foreground text-sm"
        />
      </div>

      <div className="mt-2 max-h-56 overflow-y-auto rounded-md border divide-y">
        {matches.length === 0 ? (
          <p className="px-3 py-3 text-xs text-muted-foreground">
            {homes.length === 0 ? "Loading homes…" : "No homes match your search."}
          </p>
        ) : (
          matches.slice(0, MAX_ROWS).map((h) => (
            <label
              key={h.key}
              className="flex items-start gap-2 px-2.5 py-1.5 cursor-pointer hover:bg-muted"
            >
              <input
                type="checkbox"
                checked={selected.includes(h.key)}
                onChange={() => toggle(h.key)}
                className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-primary cursor-pointer"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-medium leading-snug">{h.label}</span>
                <span className="block text-[11px] text-muted-foreground leading-snug">
                  {h.setting}
                  {h.address && ` · ${h.address}`}
                </span>
              </span>
              <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground" title="Outbreaks on record">
                {h.count}
              </span>
            </label>
          ))
        )}
        {matches.length > MAX_ROWS && (
          <p className="px-3 py-2 text-[11px] text-muted-foreground">
            Showing {MAX_ROWS} of {matches.length} — search to narrow down.
          </p>
        )}
      </div>
    </div>
  );
}
