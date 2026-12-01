"use client";

import { useState, useEffect, useCallback } from "react";
import type { RecordScope } from "@/lib/use-documents";

export interface OutbreakNote {
  id: string;
  body: string;
  contactDate: string;
  contactTime: string;
  createdAt: string;
  lastEditedAt: string;
}

export const NOTES_KEY = (id: string, scope: RecordScope = "docs") =>
  scope === "labs" ? `trace-lab-notes-${id}` : `trace-notes-${id}`;

/**
 * Notes attached to an outbreak.
 * `scope` picks the bucket: "docs" (general documentation) or "labs" (lab-result notes).
 */
export function useNotes(outbreakId: string, scope: RecordScope = "docs") {
  const [notes, setNotes] = useState<OutbreakNote[]>([]);
  const [loaded, setLoaded] = useState(false);
  const key = NOTES_KEY(outbreakId, scope);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(key);
      setNotes(stored ? JSON.parse(stored) : []);
    } catch {}
    setLoaded(true);
  }, [key]);

  const addNote = useCallback(
    (data: Pick<OutbreakNote, "body" | "contactDate" | "contactTime">) => {
      setNotes((prev) => {
        const now = new Date().toISOString();
        const next = [
          { ...data, id: crypto.randomUUID(), createdAt: now, lastEditedAt: now },
          ...prev,
        ];
        try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
        return next;
      });
    },
    [key],
  );

  const updateNote = useCallback(
    (id: string, data: Pick<OutbreakNote, "body" | "contactDate" | "contactTime">) => {
      setNotes((prev) => {
        const next = prev.map((n) =>
          n.id === id ? { ...n, ...data, lastEditedAt: new Date().toISOString() } : n,
        );
        try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
        return next;
      });
    },
    [key],
  );

  const removeNote = useCallback(
    (id: string) => {
      setNotes((prev) => {
        const next = prev.filter((n) => n.id !== id);
        try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
        return next;
      });
    },
    [key],
  );

  return { notes, loaded, addNote, updateNote, removeNote };
}
