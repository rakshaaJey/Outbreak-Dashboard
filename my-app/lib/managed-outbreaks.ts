"use client";

import { useState, useEffect, useCallback } from "react";

export interface ManagedOutbreak {
  id: string;
  /** Randomly generated URL extension — the outbreak lives at /outbreaks/{slug} */
  slug: string;
  institutionName: string;
  address: string;
  setting: string;
  type: string;
  causativeAgent: string;
  startDate: string;
  endDate: string;
  agentIdentifiedDate: string;
  active: boolean;
  createdAt: string;
  outbreakNumber: string;
  investigator: string;
  facilityContact: string;
  affectedFloors: string;
  /** false = submitted via intake form, awaiting investigator assignment */
  assigned: boolean;
  /** Symptoms reported for the outbreak (optional — absent on records saved before this field existed) */
  symptoms?: string[];
  /** Free-text note about the symptoms (severity, progression, anything not in the list) */
  symptomsNote?: string;
}

export const SYMPTOM_OPTIONS = [
  "Fever",
  "Cough",
  "Sore Throat",
  "Runny Nose",
  "Congestion",
  "Shortness of Breath",
  "Headache",
  "Fatigue",
  "Myalgia",
  "Chills",
  "Nausea",
  "Vomiting",
  "Diarrhea",
  "Abdominal Pain",
];

/** Fields supplied by the forms — id, slug and createdAt are generated */
export type OutbreakInput = Omit<ManagedOutbreak, "id" | "slug" | "createdAt">;

const STORAGE_KEY = "trace-managed-outbreaks";

function generateSlug(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 12);
}

/** Gives a slug to any record that lacks one (seeds, and records saved before slugs existed). */
function ensureSlugs(list: Array<Omit<ManagedOutbreak, "slug"> & { slug?: string }>): {
  outbreaks: ManagedOutbreak[];
  changed: boolean;
} {
  let changed = false;
  const outbreaks = list.map((o) => {
    if (o.slug) return o as ManagedOutbreak;
    changed = true;
    return { ...o, slug: generateSlug() };
  });
  return { outbreaks, changed };
}

const SEED_OUTBREAKS: Array<Omit<ManagedOutbreak, "slug">> = [
  {
    id: "seed-001",
    institutionName: "Sunnybrook Health Sciences Centre",
    address: "2075 Bayview Ave, Toronto, ON M4N 3M5",
    setting: "Hospital-Acute",
    type: "Respiratory",
    causativeAgent: "Influenza A",
    startDate: "2026-06-02",
    endDate: "",
    agentIdentifiedDate: "2026-06-04",
    active: true,
    createdAt: "2026-06-02T09:00:00.000Z",
    outbreakNumber: "ON-2026-0041",
    investigator: "Dr. Sarah Chen",
    facilityContact: "416-480-6100",
    affectedFloors: "4W, 4E",
    assigned: true,
  },
  {
    id: "seed-002",
    institutionName: "Lakeside Long Term Care",
    address: "145 Lake Promenade, Toronto, ON M8W 1A9",
    setting: "LTCH",
    type: "Gastroenteric",
    causativeAgent: "Norovirus",
    startDate: "2026-06-08",
    endDate: "",
    agentIdentifiedDate: "2026-06-10",
    active: true,
    createdAt: "2026-06-08T13:30:00.000Z",
    outbreakNumber: "ON-2026-0044",
    investigator: "James Okafor",
    facilityContact: "416-251-2391",
    affectedFloors: "2nd Floor",
    assigned: true,
  },
  {
    id: "seed-003",
    institutionName: "Baycrest Health Sciences",
    address: "3560 Bathurst St, Toronto, ON M6A 2E1",
    setting: "LTCH",
    type: "Respiratory",
    causativeAgent: "COVID-19",
    startDate: "2025-11-14",
    endDate: "2025-12-01",
    agentIdentifiedDate: "2025-11-16",
    active: false,
    createdAt: "2025-11-14T10:00:00.000Z",
    outbreakNumber: "ON-2025-0091",
    investigator: "Dr. Sarah Chen",
    facilityContact: "416-785-2500",
    affectedFloors: "3rd Floor",
    assigned: true,
  },
  {
    id: "seed-004",
    institutionName: "St. Joseph's Health Centre",
    address: "30 The Queensway, Toronto, ON M6R 1B5",
    setting: "Hospital-Acute",
    type: "Respiratory",
    causativeAgent: "Respiratory syncytial virus",
    startDate: "2026-06-10",
    endDate: "",
    agentIdentifiedDate: "",
    active: true,
    createdAt: "2026-06-10T08:45:00.000Z",
    outbreakNumber: "ON-2026-0046",
    investigator: "Marcus Webb",
    facilityContact: "416-530-6000",
    affectedFloors: "6 North",
    assigned: true,
  },
  {
    id: "seed-005",
    institutionName: "Kensington Gardens Retirement Residence",
    address: "251 Manning Ave, Toronto, ON M6J 2K6",
    setting: "Retirement Home",
    type: "Gastroenteric",
    causativeAgent: "Norovirus",
    startDate: "2026-06-12",
    endDate: "",
    agentIdentifiedDate: "2026-06-14",
    active: true,
    createdAt: "2026-06-12T11:20:00.000Z",
    outbreakNumber: "ON-2026-0047",
    investigator: "Priya Nair",
    facilityContact: "416-588-4441",
    affectedFloors: "1st Floor, 2nd Floor",
    assigned: true,
  },
  {
    id: "seed-006",
    institutionName: "Runnymede Healthcare Centre",
    address: "625 Runnymede Rd, Toronto, ON M6S 3A3",
    setting: "LTCH",
    type: "Gastroenteric",
    causativeAgent: "Norovirus",
    startDate: "2025-12-03",
    endDate: "2025-12-19",
    agentIdentifiedDate: "2025-12-05",
    active: false,
    createdAt: "2025-12-03T14:00:00.000Z",
    outbreakNumber: "ON-2025-0098",
    investigator: "James Okafor",
    facilityContact: "416-762-7316",
    affectedFloors: "2nd Floor, 3rd Floor",
    assigned: true,
  },
  {
    id: "seed-007",
    institutionName: "Cedar Ridge Manor",
    address: "1580 Midland Ave, Scarborough, ON M1P 3C3",
    setting: "Retirement Home",
    type: "Respiratory",
    causativeAgent: "",
    startDate: "2026-06-15",
    endDate: "",
    agentIdentifiedDate: "",
    active: true,
    createdAt: "2026-06-15T16:00:00.000Z",
    outbreakNumber: "",
    investigator: "",
    facilityContact: "416-759-3321",
    affectedFloors: "3rd Floor",
    assigned: false,
    symptoms: ["Fever", "Cough", "Sore Throat"],
    symptomsNote: "Four residents on the 3rd floor with onset over two days; one with worsening cough.",
  },
  {
    id: "seed-008",
    institutionName: "North York General Hospital",
    address: "4001 Leslie St, North York, ON M2K 1E1",
    setting: "Hospital-Acute",
    type: "Gastroenteric",
    causativeAgent: "",
    startDate: "2026-06-16",
    endDate: "",
    agentIdentifiedDate: "",
    active: true,
    createdAt: "2026-06-16T09:15:00.000Z",
    outbreakNumber: "",
    investigator: "",
    facilityContact: "416-756-6000",
    affectedFloors: "7th Floor",
    assigned: false,
    symptoms: ["Vomiting", "Diarrhea", "Nausea"],
    symptomsNote: "Sudden onset among patients and two staff after the weekend.",
  },
  {
    id: "seed-009",
    institutionName: "Toronto General Hospital",
    address: "200 Elizabeth St, Toronto, ON M5G 2C4",
    setting: "Hospital-Acute",
    type: "Respiratory",
    causativeAgent: "Influenza A (H3N2)",
    startDate: "2026-09-11",
    endDate: "",
    agentIdentifiedDate: "2026-09-13",
    active: true,
    createdAt: "2026-09-11T08:30:00.000Z",
    outbreakNumber: "ON-2026-0112",
    investigator: "Dr. Sarah Chen",
    facilityContact: "416-340-4800",
    affectedFloors: "6 East, 6 West",
    assigned: true,
    symptoms: ["Fever", "Cough", "Myalgia", "Fatigue"],
    symptomsNote: "Cluster of five patients on 6 East with onset over 48 hours; two staff symptomatic.",
  },
  {
    id: "seed-010",
    institutionName: "Castleview Wychwood Towers",
    address: "351 Christie St, Toronto, ON M6G 3C3",
    setting: "LTCH",
    type: "Gastroenteric",
    causativeAgent: "Norovirus",
    startDate: "2026-09-14",
    endDate: "",
    agentIdentifiedDate: "2026-09-16",
    active: true,
    createdAt: "2026-09-14T10:15:00.000Z",
    outbreakNumber: "ON-2026-0115",
    investigator: "James Okafor",
    facilityContact: "416-392-5500",
    affectedFloors: "4th Floor",
    assigned: true,
    symptoms: ["Vomiting", "Diarrhea", "Nausea", "Abdominal Pain"],
    symptomsNote: "Rapid spread across the 4th floor dining room cohort; kitchen staff screened.",
  },
  {
    id: "seed-011",
    institutionName: "Chartwell Scarlett Heights Retirement Residence",
    address: "1 Eva Rd, Etobicoke, ON M9C 4Z5",
    setting: "Retirement Home",
    type: "Respiratory",
    causativeAgent: "Rhinovirus",
    startDate: "2026-09-16",
    endDate: "",
    agentIdentifiedDate: "2026-09-18",
    active: true,
    createdAt: "2026-09-16T14:00:00.000Z",
    outbreakNumber: "ON-2026-0118",
    investigator: "Priya Nair",
    facilityContact: "416-620-1000",
    affectedFloors: "2nd Floor, 3rd Floor",
    assigned: true,
    symptoms: ["Runny Nose", "Congestion", "Sore Throat", "Cough"],
  },
  {
    id: "seed-012",
    institutionName: "Centre for Addiction and Mental Health",
    address: "1001 Queen St W, Toronto, ON M6J 1H4",
    setting: "Hospital-Psych",
    type: "Respiratory",
    causativeAgent: "COVID-19",
    startDate: "2026-08-28",
    endDate: "2026-09-12",
    agentIdentifiedDate: "2026-08-30",
    active: false,
    createdAt: "2026-08-28T09:45:00.000Z",
    outbreakNumber: "ON-2026-0104",
    investigator: "Marcus Webb",
    facilityContact: "416-535-8501",
    affectedFloors: "Unit 3-2",
    assigned: true,
    symptoms: ["Fever", "Cough", "Fatigue", "Headache"],
    symptomsNote: "Declared over after 14 days with no new cases.",
  },
  {
    id: "seed-013",
    institutionName: "Bendale Acres",
    address: "2920 Lawrence Ave E, Scarborough, ON M1P 2T8",
    setting: "LTCH",
    type: "Respiratory",
    causativeAgent: "",
    startDate: "2026-09-19",
    endDate: "",
    agentIdentifiedDate: "",
    active: true,
    createdAt: "2026-09-19T11:30:00.000Z",
    outbreakNumber: "",
    investigator: "",
    facilityContact: "416-397-7000",
    affectedFloors: "3 South",
    assigned: false,
    symptoms: ["Fever", "Cough", "Shortness of Breath"],
    symptomsNote: "Three residents on 3 South with fever and cough since Friday; swabs sent to PHOL, results pending.",
  },
  {
    id: "seed-014",
    institutionName: "Amica on the Avenue",
    address: "1066 Avenue Rd, Toronto, ON M5N 2C6",
    setting: "Retirement Home",
    type: "Gastroenteric",
    causativeAgent: "",
    startDate: "2026-09-21",
    endDate: "",
    agentIdentifiedDate: "",
    active: true,
    createdAt: "2026-09-21T16:20:00.000Z",
    outbreakNumber: "",
    investigator: "",
    facilityContact: "416-487-2700",
    affectedFloors: "5th Floor",
    assigned: false,
    symptoms: ["Vomiting", "Diarrhea", "Chills"],
    symptomsNote: "Six residents ill within 24 hours of a group dinner on the 5th floor; two staff also reporting symptoms.",
  },
];

export function useManagedOutbreaks() {
  const [outbreaks, setOutbreaks] = useState<ManagedOutbreak[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      // First visit — seed demo outbreaks
      const existing: Array<Omit<ManagedOutbreak, "slug"> & { slug?: string }> = stored ? JSON.parse(stored) : [];
      // Add any seed outbreaks not yet present (new samples added after a previous visit)
      const known = new Set(existing.map((o) => o.id));
      const missing = SEED_OUTBREAKS.filter((seed) => !known.has(seed.id));
      const { outbreaks: list, changed } = ensureSlugs([...existing, ...missing]);
      if (!stored || changed || missing.length > 0) localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      setOutbreaks(list);
    } catch {
      // ignore — localStorage unavailable or corrupt
    }
    setLoaded(true);
  }, []);

  const addOutbreak = useCallback((data: OutbreakInput) => {
    const entry: ManagedOutbreak = {
      ...data,
      id: crypto.randomUUID(),
      slug: generateSlug(),
      createdAt: new Date().toISOString(),
    };
    setOutbreaks((prev) => {
      const next = [entry, ...prev];
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
    return entry;
  }, []);

  const removeOutbreak = useCallback((id: string) => {
    setOutbreaks((prev) => {
      const next = prev.filter((o) => o.id !== id);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  const updateOutbreak = useCallback((id: string, data: OutbreakInput) => {
    setOutbreaks((prev) => {
      const next = prev.map((o) => o.id === id ? { ...o, ...data } : o);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  return { outbreaks, loaded, addOutbreak, removeOutbreak, updateOutbreak };
}
