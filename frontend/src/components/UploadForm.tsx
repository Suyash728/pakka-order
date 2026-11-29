"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Camera, ImagePlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GESTURE_LABEL, TARGET_LABEL } from "@/lib/labels";

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export function validatePhoto(file: File | null | undefined): string | null {
  if (!file) return null;
  if (!TYPES.includes(file.type)) return "Use a JPG, PNG or WebP photo.";
  if (file.size > MAX_BYTES) return "Photo is over 5 MB. Retake it or pick a smaller one.";
  return null;
}

interface UploadFormProps {
  gesture: string;
  target: string;
  disabled?: boolean;
  busy?: boolean;
  samples?: { whole: string; tag: string } | null;
  onSubmit: (whole: File, tag: File) => void;
}

function PhotoField({
  label,
  hint,
  file,
  error,
  onPick,
  disabled,
}: {
  label: string;
  hint: string;
  file: File | null;
  error: string | null;
  onPick: (f: File | null) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const preview = useMemo(
    () => (file && typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : null),
    [file],
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="mb-1 block text-xs font-semibold">
        {label}
      </label>
      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-dashed border-input bg-card focus-within:ring-2 focus-within:ring-ring">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt={`${label} preview`} className="h-full w-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-1 px-2 text-center text-[11px] text-muted-foreground">
            <Camera aria-hidden className="h-5 w-5" />
            {hint}
          </span>
        )}
        <input
          id={id}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          disabled={disabled}
          aria-describedby={error ? `${id}-err` : undefined}
          onChange={(e) => onPick(e.target.files?.[0] ?? null)}
          className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
        />
      </div>
      {error && (
        <p id={`${id}-err`} className="mt-1 text-[11px] font-medium text-madder">
          {error}
        </p>
      )}
    </div>
  );
}

async function fetchAsFile(url: string, name: string): Promise<File> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Sample photo missing");
  const blob = await res.blob();
  return new File([blob], name, { type: blob.type || "image/jpeg" });
}

export function UploadForm({
  gesture,
  target,
  disabled,
  busy,
  samples,
  onSubmit,
}: UploadFormProps) {
  const [whole, setWhole] = useState<File | null>(null);
  const [tag, setTag] = useState<File | null>(null);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const wholeErr = validatePhoto(whole);
  const tagErr = validatePhoto(tag);
  const ready = !!whole && !!tag && !wholeErr && !tagErr;

  const useSamples = async () => {
    if (!samples) return;
    setSampleError(null);
    try {
      const [w, t] = await Promise.all([
        fetchAsFile(samples.whole, "whole.jpg"),
        fetchAsFile(samples.tag, "tag.jpg"),
      ]);
      setWhole(w);
      setTag(t);
    } catch {
      setSampleError("Sample photos are not available. Pick photos from your device.");
    }
  };

  return (
    <form
      aria-label="Upload return photos"
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && whole && tag) onSubmit(whole, tag);
      }}
    >
      <div className="flex gap-2">
        <PhotoField
          label="Whole item"
          hint="Full garment, laid flat"
          file={whole}
          error={wholeErr}
          onPick={setWhole}
          disabled={disabled}
        />
        <PhotoField
          label={`${TARGET_LABEL[target] ?? "Tag"} with gesture`}
          hint={`Close-up with ${GESTURE_LABEL[gesture] ?? "the gesture"}`}
          file={tag}
          error={tagErr}
          onPick={setTag}
          disabled={disabled}
        />
      </div>
      {sampleError && <p className="text-[11px] font-medium text-madder">{sampleError}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={!ready || disabled || busy} className="flex-1">
          {busy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : null}
          {busy ? "Checking photos…" : "Send photos"}
        </Button>
        {samples && (
          <Button type="button" variant="outline" onClick={useSamples} disabled={disabled || busy}>
            <ImagePlus aria-hidden className="h-4 w-4" />
            Use sample photos
          </Button>
        )}
      </div>
    </form>
  );
}
