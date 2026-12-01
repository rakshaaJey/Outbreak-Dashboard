"use client";

import { SYMPTOM_OPTIONS } from "@/lib/managed-outbreaks";

interface SymptomPickerProps {
  value: string[];
  onChange: (next: string[]) => void;
}

export function SymptomPicker({ value, onChange }: SymptomPickerProps) {
  function toggle(symptom: string) {
    onChange(value.includes(symptom) ? value.filter((s) => s !== symptom) : [...value, symptom]);
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {SYMPTOM_OPTIONS.map((s) => {
        const selected = value.includes(s);
        return (
          <button
            key={s}
            type="button"
            aria-pressed={selected}
            onClick={() => toggle(s)}
            className={`text-xs font-medium px-2.5 py-1 rounded-full border transition-colors ${
              selected
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {s}
          </button>
        );
      })}
    </div>
  );
}
