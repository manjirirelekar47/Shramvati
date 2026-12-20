"use client";

import React, { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";

const MAX_RAW_UPLOAD_BYTES = 15 * 1024 * 1024; // Accept up to 15 MB phone photos and compress client-side
const MAX_DIMENSION_PX = 1280;
const JPEG_QUALITY = 0.78;

interface ReferencePhotoFieldProps {
  idPrefix: string;
  value: string;
  onChange: (nextValue: string) => void;
  urlLabel: string;
  uploadLabel: string;
  removeLabel: string;
  hintLabel: string;
  compact?: boolean;
}

function estimateDataUrlKb(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  if (comma === -1) return 0;
  const b64Len = dataUrl.length - comma - 1;
  return Math.max(1, Math.round((b64Len * 3) / 4 / 1024));
}

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width <= 0 || height <= 0) {
          throw new Error("Invalid image dimensions.");
        }
        const scale = Math.min(1, MAX_DIMENSION_PX / Math.max(width, height));
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          throw new Error("Could not initialize image compressor.");
        }
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
        resolve(dataUrl);
      } catch (err) {
        reject(err instanceof Error ? err : new Error("Could not compress image."));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read this image file. Please pick a PNG, JPG, or WebP photo."));
    };
    img.src = objectUrl;
  });
}

export function ReferencePhotoField({
  idPrefix,
  value,
  onChange,
  urlLabel,
  uploadLabel,
  removeLabel,
  hintLabel,
  compact = false,
}: ReferencePhotoFieldProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [compressing, setCompressing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const isDataUrl = value.startsWith("data:image/");

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setUploadError("Please select a valid PNG, JPG, or WebP image file.");
      return;
    }
    if (file.size > MAX_RAW_UPLOAD_BYTES) {
      setUploadError("This photo is larger than 15 MB. Please choose a smaller image.");
      return;
    }
    setUploadError(null);
    setCompressing(true);
    try {
      const compressed = await compressImageFile(file);
      onChange(compressed);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : "Could not process the selected image. Try another photo or paste an image URL."
      );
    } finally {
      setCompressing(false);
    }
  };

  return (
    <div className="min-w-0 space-y-2 sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`${idPrefix}-photo-url`} className="block text-xs font-semibold text-ink-plum">
          {urlLabel}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            id={`${idPrefix}-photo-file`}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={compressing}
            onClick={() => fileRef.current?.click()}
            data-testid={`${idPrefix}-upload-photo-btn`}
            className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border-warm bg-canvas-peach/70 px-3 text-xs font-semibold text-ink-plum transition-colors hover:bg-canvas-peach disabled:opacity-60"
          >
            {compressing ? (
              <Loader2 className="size-3.5 animate-spin text-accent-terracotta" aria-hidden="true" />
            ) : (
              <ImagePlus className="size-3.5 text-accent-terracotta" aria-hidden="true" />
            )}
            <span>{compressing ? "Compressing…" : uploadLabel}</span>
          </button>
          {value && (
            <button
              type="button"
              onClick={() => {
                setUploadError(null);
                onChange("");
              }}
              data-testid={`${idPrefix}-remove-photo-btn`}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full border border-border-warm bg-white px-2.5 text-xs font-semibold text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="size-3" aria-hidden="true" />
              <span>{removeLabel}</span>
            </button>
          )}
        </div>
      </div>

      {!isDataUrl && (
        <input
          id={`${idPrefix}-photo-url`}
          type="url"
          value={value}
          onChange={(e) => {
            setUploadError(null);
            onChange(e.target.value);
          }}
          placeholder="https://..."
          className={
            compact
              ? "h-10 w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-ink-plum focus:border-accent-terracotta focus:outline-none"
              : "h-11 w-full rounded-xl border border-border-warm bg-white px-3 text-sm text-ink-plum focus:border-accent-terracotta focus:outline-none"
          }
        />
      )}

      {uploadError && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {uploadError}
        </p>
      )}

      {value ? (
        <div
          data-testid={`${idPrefix}-photo-preview`}
          className="flex min-w-0 items-center gap-3 rounded-2xl border border-border-warm bg-canvas-peach/45 p-2.5"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt="Reference preview"
            className="size-16 shrink-0 rounded-xl border border-border-warm bg-white object-cover"
          />
          <div className="min-w-0 text-xs text-ink-body">
            <p className="font-semibold text-ink-plum">
              {isDataUrl
                ? `Compressed image ready (~${estimateDataUrlKb(value)} KB)`
                : "Image URL attached"}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">{hintLabel}</p>
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground">
          {hintLabel} · Auto-resized up to 1280px
        </p>
      )}
    </div>
  );
}
