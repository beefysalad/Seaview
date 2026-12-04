"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { FileText, UploadCloud } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MAX_PDF_BYTES, type KnowledgeState } from "@/lib/knowledge/contracts";
import { useToast } from "./Toaster";

export function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function KnowledgeBaseCard() {
  const toast = useToast();
  const busy = useRef(false);
  const [state, setState] = useState<KnowledgeState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const refresh = useCallback((signal?: AbortSignal) => {
    return fetch("/api/admin/knowledge", { cache: "no-store", signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const next: KnowledgeState = await response.json();
        if (!signal?.aborted) { setState(next); setLoadError(false); }
      })
      .catch(() => { if (!signal?.aborted) setLoadError(true); });
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    const timer = setInterval(() => void refresh(controller.signal), 3000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [refresh]);

  const processing = state?.latest?.status === "PROCESSING";
  const disabled = uploading || processing || !state || loadError;
  async function accept(selected: File | undefined) {
    if (!selected || busy.current || disabled) return;
    if (!/\.pdf$/i.test(selected.name)) return setError("Only PDF files are accepted.");
    if (!selected.size || selected.size > MAX_PDF_BYTES) return setError("Choose a non-empty PDF up to 10 MB.");
    busy.current = true;
    setUploading(true);
    setError(null);
    try {
      const form = new FormData(); form.append("file", selected);
      const response = await fetch("/api/admin/knowledge", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Upload failed. Please try again.");
      setState(result);
      toast(`${selected.name} is indexed and ready.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection lost. Check the status below before trying again.");
    } finally {
      await refresh();
      busy.current = false;
      setUploading(false);
    }
  }
  function onDrop(event: DragEvent) {
    event.preventDefault(); setDragging(false);
    if (disabled) return;
    if (event.dataTransfer.files.length !== 1) return setError("Please drop a single PDF.");
    void accept(event.dataTransfer.files[0]);
  }
  const file = state?.active;
  const failed = state?.latest?.status === "FAILED" ? state.latest : null;
  return <Card id="knowledge-base" aria-busy={uploading || processing} className="scroll-mt-6 gap-4 rounded-2xl px-6 py-6">
    <div><h2 className="text-base font-semibold tracking-tight">Knowledge base</h2>
      <p className="text-sm text-muted-foreground">Upload one hotel information PDF. The current version stays active until its replacement is ready.</p></div>
    <label htmlFor="kb-upload" onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop}
      className={`flex flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center text-sm transition-colors focus-within:ring-3 focus-within:ring-ring/50 ${disabled ? "cursor-wait opacity-60" : "cursor-pointer hover:bg-muted"} ${dragging ? "border-chart-1 bg-accent" : "border-input"}`}>
      <UploadCloud className="size-7 text-chart-1" aria-hidden="true" />
      <span><span className="font-medium text-chart-1">Choose a PDF</span> or drag it here</span>
      <span className="text-sm text-muted-foreground">Text-based PDF · Up to 10 MB and 100 pages</span>
      <input id="kb-upload" type="file" accept="application/pdf,.pdf" disabled={disabled} className="sr-only"
        aria-describedby="kb-status kb-error"
        onChange={(e) => { void accept(e.target.files?.[0]); e.target.value = ""; }} />
    </label>
    <p id="kb-status" role="status" className="text-sm text-muted-foreground">
      {processing ? `Processing ${state.latest!.filename}… You can leave this page and return to check its status.` : uploading ? "Uploading and indexing your PDF…" : !state && !loadError ? "Loading knowledge base…" : file ? "PDF indexed and ready for guest questions." : "No active document yet. Upload a PDF to get started."}
    </p>
    {loadError && <div className="space-y-2"><p role="alert" className="text-sm text-destructive">Could not refresh the knowledge base.</p><Button variant="outline" onClick={() => void refresh()}>Try again</Button></div>}
    <p id="kb-error" role="alert" className="break-words text-sm text-destructive empty:hidden">{error ?? failed?.error}</p>
    {file && <div className="flex items-center gap-3 rounded-xl bg-muted p-3 text-sm">
      <FileText className="size-8 shrink-0 text-chart-1" aria-hidden="true" />
      <dl className="min-w-0">
        <dt className="sr-only">Active file</dt><dd className="break-words font-medium">{file.filename}</dd>
        <dt className="sr-only">Details</dt><dd className="text-muted-foreground">{formatSize(file.sizeBytes)} · {file._count.chunks} indexed passages · Active</dd>
      </dl>
    </div>}
  </Card>;
}
