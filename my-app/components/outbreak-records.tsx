"use client";

import { useRef, useState } from "react";
import {
  Check,
  Download,
  FileText,
  FlaskConical,
  Paperclip,
  Pencil,
  Phone,
  Plus,
  StickyNote,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useOutbreak } from "@/lib/outbreak-context";
import { useNotes, type OutbreakNote } from "@/lib/use-notes";
import {
  useDocuments,
  type InteractionType,
  type LabResult,
  type OutbreakDocument,
  type RecordScope,
} from "@/lib/use-documents";

// ─── per-scope copy ─────────────────────────────────────────────────────────

const COPY: Record<
  RecordScope,
  {
    uploadsTitle: string;
    uploadsEmpty: string;
    newUpload: string;
    notesTitle: string;
    notesEmpty: string;
    newNote: string;
    firstNote: string;
    dateLabel: string;
    timeLabel: string;
    notePrefix: string;
  }
> = {
  docs: {
    uploadsTitle: "Uploads",
    uploadsEmpty: "No documents uploaded yet.",
    newUpload: "New Document",
    notesTitle: "Notes",
    notesEmpty: "No notes yet.",
    newNote: "New Note",
    firstNote: "Add the first note",
    dateLabel: "Contact Date",
    timeLabel: "Contact Time",
    notePrefix: "Contact",
  },
  labs: {
    uploadsTitle: "Lab Results",
    uploadsEmpty: "No lab results uploaded yet.",
    newUpload: "New Lab Result",
    notesTitle: "Lab Notes",
    notesEmpty: "No lab notes yet.",
    newNote: "New Lab Note",
    firstNote: "Add the first lab note",
    dateLabel: "Result Date",
    timeLabel: "Result Time",
    notePrefix: "Result",
  },
};

const INTERACTION_META: Record<InteractionType, { label: string; className: string; icon: React.ReactNode }> = {
  telephone:   { label: "Telephone", className: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",     icon: <Phone    className="h-3 w-3" /> },
  written:     { label: "Written",   className: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300", icon: <FileText className="h-3 w-3" /> },
  "in-person": { label: "In-Person", className: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300", icon: <Users    className="h-3 w-3" /> },
};

const LAB_RESULT_META: Record<LabResult, { label: string; className: string }> = {
  positive:     { label: "Positive",     className: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300" },
  negative:     { label: "Negative",     className: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300" },
  pending:      { label: "Pending",      className: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300" },
  inconclusive: { label: "Inconclusive", className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
};

// ─── helpers ────────────────────────────────────────────────────────────────

const fieldClass =
  "w-full border border-border rounded-md px-3 py-2 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-ring";
const smallFieldClass =
  "w-full border border-border rounded-md px-2 py-1.5 text-xs bg-background focus:outline-none focus:ring-2 focus:ring-ring";

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-CA", {
    year: "numeric", month: "short", day: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function nowDateTime() {
  const now = new Date();
  return { date: now.toISOString().slice(0, 10), time: now.toTimeString().slice(0, 5) };
}

// ─── Uploads ────────────────────────────────────────────────────────────────

type DocumentStore = ReturnType<typeof useDocuments>;
type NoteStore = ReturnType<typeof useNotes>;

function UploadsSection({ scope, store }: { scope: RecordScope; store: DocumentStore }) {
  const record = useOutbreak();
  const copy = COPY[scope];
  const isLabs = scope === "labs";
  const { documents, loaded, addDocument, removeDocument } = store;

  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [interactionType, setInteractionType] = useState<InteractionType>("telephone");
  const [testName, setTestName] = useState("");
  const [labResult, setLabResult] = useState<LabResult>("pending");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function openForm() {
    const now = nowDateTime();
    setDate(now.date);
    setTime(now.time);
    setInteractionType("telephone");
    setTestName("");
    setLabResult("pending");
    setFile(null);
    setError(null);
    setOpen(true);
  }

  function closeForm() {
    setOpen(false);
    setFile(null);
    setError(null);
  }

  async function handleSave() {
    if (!file || !date || !time) {
      setError("Please select a file and fill in the date and time.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError("File must be under 4 MB.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const dataUrl = await readFileAsDataURL(file);
      addDocument({
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type,
        dataUrl,
        interactionDate: date,
        interactionTime: time,
        ...(isLabs
          ? { testName: testName.trim() || undefined, labResult }
          : { interactionType }),
      });
      closeForm();
    } catch {
      setError("Failed to read the file.");
    } finally {
      setSaving(false);
    }
  }

  function download(doc: OutbreakDocument) {
    const a = document.createElement("a");
    a.href = doc.dataUrl;
    const prefix = record.outbreakNumber ? `${record.outbreakNumber}_` : "";
    a.download = `${prefix}${doc.fileName}`;
    a.click();
  }

  const HeaderIcon = isLabs ? FlaskConical : Paperclip;

  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      {/* Header */}
      <div className="px-4 pt-3 pb-2 border-b flex items-center justify-between">
        <div className="flex items-center gap-2">
          <HeaderIcon className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold">{copy.uploadsTitle}</h2>
          {documents.length > 0 && (
            <span className="text-xs text-muted-foreground">({documents.length})</span>
          )}
        </div>
        {!open && (
          <button
            onClick={openForm}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-md border border-border bg-background hover:bg-muted transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Upload
          </button>
        )}
      </div>

      {/* Upload form */}
      {open && (
        <div className="px-4 py-4 border-b bg-muted/20 space-y-3">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{copy.newUpload}</p>

          <div>
            <label className="text-xs text-muted-foreground block mb-1">File *</label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="text-xs px-3 py-1.5 rounded-md border border-border bg-background hover:bg-muted transition-colors flex items-center gap-1.5"
              >
                <Paperclip className="h-3.5 w-3.5" />
                {file ? "Change file" : "Choose file"}
              </button>
              {file && (
                <span className="text-xs text-muted-foreground truncate max-w-[240px]">
                  {file.name}{" "}
                  <span className="text-muted-foreground/60">({formatBytes(file.size)})</span>
                </span>
              )}
              <input
                ref={inputRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setError(null);
                  e.target.value = "";
                }}
              />
            </div>
          </div>

          <div className={`grid gap-3 ${isLabs ? "grid-cols-2" : "grid-cols-3"}`}>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">{copy.dateLabel} *</label>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={smallFieldClass} />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">{copy.timeLabel} *</label>
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={smallFieldClass} />
            </div>
            {isLabs ? (
              <>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Test / Specimen</label>
                  <input
                    type="text"
                    value={testName}
                    onChange={(e) => setTestName(e.target.value)}
                    placeholder="e.g. Respiratory PCR panel"
                    className={smallFieldClass}
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Result *</label>
                  <select
                    value={labResult}
                    onChange={(e) => setLabResult(e.target.value as LabResult)}
                    className={smallFieldClass}
                  >
                    {(Object.keys(LAB_RESULT_META) as LabResult[]).map((r) => (
                      <option key={r} value={r}>{LAB_RESULT_META[r].label}</option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Interaction Type *</label>
                <select
                  value={interactionType}
                  onChange={(e) => setInteractionType(e.target.value as InteractionType)}
                  className={smallFieldClass}
                >
                  {(Object.keys(INTERACTION_META) as InteractionType[]).map((t) => (
                    <option key={t} value={t}>{INTERACTION_META[t].label}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex justify-end gap-2">
            <button
              onClick={closeForm}
              className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted transition-colors"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors font-medium disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {saving ? "Saving…" : isLabs ? "Save Lab Result" : "Save Document"}
            </button>
          </div>
        </div>
      )}

      {/* List */}
      {!loaded ? (
        <div className="flex h-24 items-center justify-center text-xs text-muted-foreground">Loading…</div>
      ) : documents.length === 0 && !open ? (
        <div className="flex flex-col items-center justify-center h-32 gap-2 text-xs text-muted-foreground">
          <HeaderIcon className="h-6 w-6 opacity-30" />
          {copy.uploadsEmpty}
        </div>
      ) : (
        <div className="divide-y">
          {documents.map((doc) => {
            const interaction = doc.interactionType ? INTERACTION_META[doc.interactionType] : null;
            const result = doc.labResult ? LAB_RESULT_META[doc.labResult] : null;
            return (
              <div
                key={doc.id}
                className="flex items-center gap-3 px-4 py-3 group hover:bg-muted/30 transition-colors"
              >
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="flex-1 min-w-0">
                  <button
                    onClick={() => download(doc)}
                    className="text-xs font-medium hover:underline underline-offset-2 truncate block text-left max-w-full"
                    title={doc.fileName}
                  >
                    {doc.fileName}
                  </button>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[10px] text-muted-foreground">
                      {doc.interactionDate} · {doc.interactionTime}
                    </span>
                    {doc.testName && (
                      <>
                        <span className="text-[10px] text-muted-foreground/40">·</span>
                        <span className="text-[10px] text-muted-foreground truncate">{doc.testName}</span>
                      </>
                    )}
                    <span className="text-[10px] text-muted-foreground/40">·</span>
                    <span className="text-[10px] text-muted-foreground">{formatBytes(doc.fileSize)}</span>
                  </div>
                </div>
                {result && (
                  <span className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0 ${result.className}`}>
                    <FlaskConical className="h-3 w-3" />
                    {result.label}
                  </span>
                )}
                {interaction && (
                  <span className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0 ${interaction.className}`}>
                    {interaction.icon}
                    {interaction.label}
                  </span>
                )}
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                  <button
                    onClick={() => download(doc)}
                    title="Download"
                    className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => removeDocument(doc.id)}
                    title="Remove"
                    className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-destructive transition-colors"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Notes ──────────────────────────────────────────────────────────────────

type NoteData = { body: string; contactDate: string; contactTime: string };

interface NoteEditorProps {
  scope: RecordScope;
  initial: NoteData;
  onSave: (data: NoteData) => void;
  onCancel: () => void;
  saveLabel?: string;
}

function NoteEditor({ scope, initial, onSave, onCancel, saveLabel = "Save Note" }: NoteEditorProps) {
  const copy = COPY[scope];
  const [body, setBody] = useState(initial.body);
  const [contactDate, setContactDate] = useState(initial.contactDate);
  const [contactTime, setContactTime] = useState(initial.contactTime);
  const [error, setError] = useState("");

  function handleSave() {
    if (!body.trim()) { setError("Note cannot be empty."); return; }
    if (!contactDate) { setError(`${copy.dateLabel} is required.`); return; }
    if (!contactTime) { setError(`${copy.timeLabel} is required.`); return; }
    onSave({ body: body.trim(), contactDate, contactTime });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-muted-foreground block mb-1">{copy.dateLabel} *</label>
          <input
            type="date"
            value={contactDate}
            onChange={(e) => { setContactDate(e.target.value); setError(""); }}
            className={fieldClass}
          />
        </div>
        <div>
          <label className="text-xs text-muted-foreground block mb-1">{copy.timeLabel} *</label>
          <input
            type="time"
            value={contactTime}
            onChange={(e) => { setContactTime(e.target.value); setError(""); }}
            className={fieldClass}
          />
        </div>
      </div>

      <div>
        <label className="text-xs text-muted-foreground block mb-1">Note *</label>
        <textarea
          value={body}
          onChange={(e) => { setBody(e.target.value); setError(""); }}
          rows={5}
          placeholder={scope === "labs" ? "Specimen details, interpretation, follow-up…" : "Type your note here…"}
          className={`${fieldClass} resize-y min-h-[100px]`}
          autoFocus
        />
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-border hover:bg-muted transition-colors"
        >
          <X className="h-3.5 w-3.5" />
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors font-medium"
        >
          <Check className="h-3.5 w-3.5" />
          {saveLabel}
        </button>
      </div>
    </div>
  );
}

interface NoteCardProps {
  scope: RecordScope;
  note: OutbreakNote;
  onUpdate: (data: NoteData) => void;
  onRemove: () => void;
}

function NoteCard({ scope, note, onUpdate, onRemove }: NoteCardProps) {
  const copy = COPY[scope];
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (editing) {
    return (
      <div className="rounded-xl border bg-card p-4">
        <NoteEditor
          scope={scope}
          initial={{ body: note.body, contactDate: note.contactDate, contactTime: note.contactTime }}
          onSave={(data) => { onUpdate(data); setEditing(false); }}
          onCancel={() => setEditing(false)}
          saveLabel="Save Changes"
        />
      </div>
    );
  }

  return (
    <div className="rounded-xl border bg-card p-4 group">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold">
            {copy.notePrefix}:{" "}
            <span className="font-normal">
              {formatDateTime(`${note.contactDate}T${note.contactTime}`)}
            </span>
          </p>
          <p className="text-[11px] text-muted-foreground">
            Last edited: {formatDateTime(note.lastEditedAt)}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={() => setEditing(true)}
            className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            title="Edit note"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          {confirmDelete ? (
            <>
              <span className="text-xs text-destructive font-medium px-1">Delete?</span>
              <button
                onClick={onRemove}
                className="p-1.5 rounded-md bg-destructive/10 hover:bg-destructive/20 text-destructive transition-colors"
                title="Confirm delete"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setConfirmDelete(false)}
                className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                title="Cancel"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <button
              onClick={() => setConfirmDelete(true)}
              className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-destructive transition-colors"
              title="Delete note"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <p className="text-sm whitespace-pre-wrap leading-relaxed">{note.body}</p>
    </div>
  );
}

function NotesSection({ scope, store }: { scope: RecordScope; store: NoteStore }) {
  const copy = COPY[scope];
  const { notes, loaded, addNote, updateNote, removeNote } = store;
  const [composing, setComposing] = useState(false);

  function handleAdd(data: NoteData) {
    addNote(data);
    setComposing(false);
  }

  const now = nowDateTime();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <StickyNote className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold">{copy.notesTitle}</h2>
          {notes.length > 0 && (
            <span className="text-xs text-muted-foreground">({notes.length})</span>
          )}
        </div>
        {!composing && (
          <button
            onClick={() => setComposing(true)}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md border border-border bg-background hover:bg-muted transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            {copy.newNote}
          </button>
        )}
      </div>

      {composing && (
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
            {copy.newNote}
          </p>
          <NoteEditor
            scope={scope}
            initial={{ body: "", contactDate: now.date, contactTime: now.time }}
            onSave={handleAdd}
            onCancel={() => setComposing(false)}
          />
        </div>
      )}

      {!loaded ? (
        <div className="flex h-24 items-center justify-center text-sm text-muted-foreground">Loading…</div>
      ) : notes.length === 0 && !composing ? (
        <div className="flex flex-col items-center justify-center h-32 gap-3 text-center rounded-xl border border-dashed">
          <StickyNote className="h-8 w-8 text-muted-foreground/30" />
          <p className="text-sm text-muted-foreground">{copy.notesEmpty}</p>
          <button
            onClick={() => setComposing(true)}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md border border-border hover:bg-muted transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            {copy.firstNote}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {notes.map((note) => (
            <NoteCard
              key={note.id}
              scope={scope}
              note={note}
              onUpdate={(data) => updateNote(note.id, data)}
              onRemove={() => removeNote(note.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Combined view ──────────────────────────────────────────────────────────

/**
 * Uploads + notes for one bucket, shown as two sub-tabs.
 * Documentation uses scope "docs"; the Labs tab uses "labs".
 */
export function OutbreakRecords({ scope }: { scope: RecordScope }) {
  const record = useOutbreak();
  const copy = COPY[scope];
  const docStore = useDocuments(record.id, scope);
  const noteStore = useNotes(record.id, scope);
  const UploadsIcon = scope === "labs" ? FlaskConical : Paperclip;

  return (
    <Tabs defaultValue="uploads" className="flex flex-col gap-4">
      <TabsList className="shrink-0 w-fit">
        <TabsTrigger value="uploads" className="gap-2">
          <UploadsIcon className="h-4 w-4" />
          {copy.uploadsTitle}
          {docStore.documents.length > 0 && (
            <span className="text-xs text-muted-foreground">({docStore.documents.length})</span>
          )}
        </TabsTrigger>
        <TabsTrigger value="notes" className="gap-2">
          <StickyNote className="h-4 w-4" />
          {copy.notesTitle}
          {noteStore.notes.length > 0 && (
            <span className="text-xs text-muted-foreground">({noteStore.notes.length})</span>
          )}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="uploads">
        <UploadsSection scope={scope} store={docStore} />
      </TabsContent>
      <TabsContent value="notes">
        <NotesSection scope={scope} store={noteStore} />
      </TabsContent>
    </Tabs>
  );
}
