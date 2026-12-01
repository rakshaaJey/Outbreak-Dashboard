"use client";

import { useState, useEffect, useCallback } from "react";

/** Which bucket a record belongs to: general documentation or lab results. */
export type RecordScope = "docs" | "labs";

export type InteractionType = "telephone" | "written" | "in-person";
export type LabResult = "positive" | "negative" | "pending" | "inconclusive";

export interface OutbreakDocument {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  dataUrl: string;
  /** Date/time of the interaction (documentation) or of the result (labs) */
  interactionDate: string;
  interactionTime: string;
  /** Documentation scope only */
  interactionType?: InteractionType;
  /** Labs scope only */
  testName?: string;
  labResult?: LabResult;
  /** Legacy flag from before the Labs tab existed — flagged records are moved to the labs scope on load */
  isLabResult?: boolean;
  uploadedAt: string;
}

export const DOCS_KEY = (id: string, scope: RecordScope = "docs") =>
  scope === "labs" ? `trace-lab-docs-${id}` : `trace-docs-${id}`;

function readDocs(key: string): OutbreakDocument[] {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

function writeDocs(key: string, list: OutbreakDocument[]) {
  try { localStorage.setItem(key, JSON.stringify(list)); } catch {}
}

/** One-time migration: documents flagged "Lab Result" before the Labs tab existed move to the labs bucket. */
function migrateLegacyLabDocs(outbreakId: string) {
  const general = readDocs(DOCS_KEY(outbreakId, "docs"));
  const flagged = general.filter((d) => d.isLabResult);
  if (flagged.length === 0) return;
  const labs = readDocs(DOCS_KEY(outbreakId, "labs"));
  const known = new Set(labs.map((d) => d.id));
  const moved = flagged
    .filter((d) => !known.has(d.id))
    .map((d) => ({ ...d, labResult: d.labResult ?? ("pending" as LabResult) }));
  writeDocs(DOCS_KEY(outbreakId, "labs"), [...moved, ...labs]);
  writeDocs(DOCS_KEY(outbreakId, "docs"), general.filter((d) => !d.isLabResult));
}

/**
 * Files attached to an outbreak.
 * `scope` picks the bucket: "docs" (general documentation) or "labs" (lab results).
 */
export function useDocuments(outbreakId: string, scope: RecordScope = "docs") {
  const [documents, setDocuments] = useState<OutbreakDocument[]>([]);
  const [loaded, setLoaded] = useState(false);
  const key = DOCS_KEY(outbreakId, scope);

  useEffect(() => {
    migrateLegacyLabDocs(outbreakId);
    setDocuments(readDocs(key));
    setLoaded(true);
  }, [outbreakId, key]);

  const addDocument = useCallback((doc: Omit<OutbreakDocument, "id" | "uploadedAt">) => {
    const entry: OutbreakDocument = {
      ...doc,
      id: crypto.randomUUID(),
      uploadedAt: new Date().toISOString(),
    };
    setDocuments((prev) => {
      const next = [entry, ...prev];
      writeDocs(key, next);
      return next;
    });
  }, [key]);

  const removeDocument = useCallback((id: string) => {
    setDocuments((prev) => {
      const next = prev.filter((d) => d.id !== id);
      writeDocs(key, next);
      return next;
    });
  }, [key]);

  return { documents, loaded, addDocument, removeDocument };
}
