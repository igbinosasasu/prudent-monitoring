"use client";

import { Button } from "@prudent/ui/components/button";
import { Modal } from "@prudent/ui/components/modal";
import { formatFileSize } from "@prudent/ui/lib/format";
import { ChevronDown, Download, FileText, Trash2 } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import {
  evidenceDownloadPath,
  evidenceViewPath,
  type ReportVersion,
} from "./reports-queries";

type Evidence = ReportVersion["evidence"][number];

const FILE_TYPES: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPEG",
  "image/png": "PNG",
  "image/webp": "WebP",
};

const isImage = (file: Evidence) => file.contentType.startsWith("image/");

/**
 * Attached files: a photo shows a thumbnail and opens in a viewer, a PDF opens
 * in a new tab. Every file goes through the API's access check.
 */
export function EvidenceList({
  files,
  onRemove,
  removing = false,
}: {
  files: readonly Evidence[];
  /** Given only where the files can still change. */
  onRemove?: (file: Evidence) => void;
  removing?: boolean;
}) {
  const [viewing, setViewing] = useState<Evidence | null>(null);

  if (files.length === 0) {
    return (
      <p className="text-body text-muted-foreground">No files attached.</p>
    );
  }

  return (
    <>
      <ul className="flex flex-col gap-2">
        {files.map((file) => (
          <li
            key={file.id}
            className="flex flex-col gap-3 rounded-inner bg-secondary p-3 sm:flex-row sm:items-start"
          >
            <Preview file={file} onView={() => setViewing(file)} />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate text-body">{file.fileName}</span>
              <span className="text-caption text-muted-foreground">
                {FILE_TYPES[file.contentType] ?? file.contentType} ·{" "}
                {formatFileSize(file.sizeBytes)}
              </span>
              <FileDetails sha256={file.sha256} />
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                variant="quiet"
                render={<a href={evidenceDownloadPath(file.id)} download />}
                aria-label={`Download ${file.fileName}`}
              >
                <Download aria-hidden className="size-4" />
                Download
              </Button>
              {onRemove && (
                <Button
                  type="button"
                  variant="destructive"
                  disabled={removing}
                  aria-label={`Remove ${file.fileName}`}
                  onClick={() => onRemove(file)}
                >
                  <Trash2 aria-hidden className="size-4" />
                  Remove
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <Modal
        size="wide"
        open={viewing !== null}
        onOpenChange={(open) => !open && setViewing(null)}
        title={viewing?.fileName ?? ""}
        footer={
          viewing && (
            <Button
              variant="secondary"
              render={<a href={evidenceDownloadPath(viewing.id)} download />}
            >
              <Download aria-hidden className="size-4" />
              Download
            </Button>
          )
        }
      >
        {viewing && (
          <div className="relative h-[65dvh] w-full">
            {/* Unoptimised: the optimiser would fetch and cache a private
                file on the server, outside the access check. */}
            <Image
              src={evidenceViewPath(viewing.id)}
              alt={viewing.fileName}
              fill
              unoptimized
              sizes="48rem"
              className="rounded-inner object-contain"
            />
          </div>
        )}
      </Modal>
    </>
  );
}

/** A photo's own pixels, scaled down; a PDF's icon and type. */
function Preview({ file, onView }: { file: Evidence; onView: () => void }) {
  const box =
    "relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-inner bg-card";
  if (isImage(file)) {
    return (
      <button
        type="button"
        className={`${box} cursor-zoom-in focus-visible:outline-2 focus-visible:outline-ring`}
        aria-label={`View ${file.fileName}`}
        onClick={onView}
      >
        <Image
          src={evidenceViewPath(file.id)}
          alt=""
          width={64}
          height={64}
          unoptimized
          className="size-full object-cover"
        />
      </button>
    );
  }
  return (
    <a
      href={evidenceViewPath(file.id)}
      target="_blank"
      rel="noreferrer"
      className={`${box} flex-col gap-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring`}
      aria-label={`Open ${file.fileName} in a new tab`}
    >
      <FileText aria-hidden className="size-6" />
      <span className="text-caption">
        {FILE_TYPES[file.contentType] ?? "File"}
      </span>
    </a>
  );
}

/** The fingerprint, kept out of the way until someone needs to check it. */
function FileDetails({ sha256 }: { sha256: string }) {
  return (
    <details className="group text-caption text-muted-foreground">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1 rounded-inner hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        File details
        <ChevronDown
          aria-hidden
          className="size-3.5 transition-transform group-open:rotate-180"
        />
      </summary>
      <p className="mt-1">
        A fingerprint of the exact file the server stored. If a copy gives the
        same SHA-256, it has not been changed.
      </p>
      <p className="mt-1 font-mono break-all">SHA-256 {sha256}</p>
    </details>
  );
}
