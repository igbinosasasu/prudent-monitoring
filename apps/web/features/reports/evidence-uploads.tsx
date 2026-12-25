"use client";

import { Button } from "@prudent/ui/components/button";
import { formatFileSize } from "@prudent/ui/lib/format";
import { CircleCheck, RotateCw, Upload, X } from "lucide-react";
import { useRef } from "react";

export type QueuedFile = {
  key: number;
  file: File;
  state: "queued" | "uploading" | "done" | "failed";
  /** 0 to 1 while uploading. */
  progress: number;
  problem: string | null;
};

let nextKey = 0;

export const queue = (files: readonly File[]): QueuedFile[] =>
  files.map((file) => ({
    key: nextKey++,
    file,
    state: "queued",
    progress: 0,
    problem: null,
  }));

/** Files chosen on the form; they upload once the draft is saved. */
export function EvidenceUploads({
  files,
  onAdd,
  onRemove,
  onRetry,
  canRetry,
}: {
  files: readonly QueuedFile[];
  onAdd: (files: File[]) => void;
  onRemove: (key: number) => void;
  onRetry: (key: number) => void;
  /** Retry needs a saved draft to upload to. */
  canRetry: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={input}
        type="file"
        multiple
        accept="application/pdf,image/jpeg,image/png,image/webp"
        className="sr-only"
        id="evidence-files"
        aria-describedby="evidence-help"
        onChange={(event) => {
          onAdd(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
      <div className="flex flex-col gap-1">
        <Button
          type="button"
          variant="secondary"
          className="w-fit"
          onClick={() => input.current?.click()}
        >
          <Upload aria-hidden className="size-4" />
          Choose files
        </Button>
        <p id="evidence-help" className="text-caption text-muted-foreground">
          Photos or documents from the visit: PDF, JPEG, PNG or WebP, up to 4 MB
          each. They upload when the draft is saved.
        </p>
      </div>
      {files.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Files to upload">
          {files.map((queued) => (
            <li
              key={queued.key}
              className="flex flex-col gap-2 rounded-inner bg-background p-3"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-body">{queued.file.name}</span>
                  <span
                    className="text-caption text-muted-foreground"
                    aria-live="polite"
                  >
                    {formatFileSize(queued.file.size)} · {stateText(queued)}
                  </span>
                </span>
                <span className="flex shrink-0 gap-1">
                  {queued.state === "failed" && canRetry && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => onRetry(queued.key)}
                    >
                      <RotateCw aria-hidden className="size-4" />
                      Retry
                    </Button>
                  )}
                  {queued.state === "done" ? (
                    <CircleCheck
                      aria-hidden
                      className="m-3 size-4 text-success"
                    />
                  ) : (
                    <Button
                      type="button"
                      variant="quiet"
                      className="size-10 px-0"
                      disabled={queued.state === "uploading"}
                      aria-label={`Remove ${queued.file.name}`}
                      onClick={() => onRemove(queued.key)}
                    >
                      <X aria-hidden className="size-4" />
                    </Button>
                  )}
                </span>
              </div>
              {queued.state === "uploading" && (
                <progress
                  className="h-1.5 w-full overflow-hidden rounded-full accent-primary"
                  value={queued.progress}
                  max={1}
                  aria-label={`Uploading ${queued.file.name}`}
                />
              )}
              {queued.problem && (
                <p role="alert" className="text-caption text-destructive">
                  {queued.problem}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function stateText(queued: QueuedFile): string {
  switch (queued.state) {
    case "queued":
      return "Uploads when saved";
    case "uploading":
      return `Uploading, ${Math.floor(queued.progress * 100)}%`;
    case "done":
      return "Uploaded";
    case "failed":
      return "Not uploaded";
  }
}
