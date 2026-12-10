"use client";
/**
 * apps/frontend/lib/ScopeSelect.tsx
 *
 * Picker for what chat / quiz should draw from: all materials, one subject,
 * or one uploaded file. Value is encoded as "", "subject:<s>" or "file:<name>".
 */

import { useFiles } from "./useFiles";

export interface Scope {
  fileName?: string;
  subject?: string;
}

export function parseScope(value: string): Scope {
  if (value.startsWith("file:")) return { fileName: value.slice(5) };
  if (value.startsWith("subject:")) return { subject: value.slice(8) };
  return {};
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** Label of the "" option; omit to force a choice */
  allLabel?: string;
  className?: string;
  disabled?: boolean;
}

export function ScopeSelect({ value, onChange, allLabel, className, disabled }: Props) {
  const { files } = useFiles();
  const subjects = [...new Set(files.map((f) => f.subject))].sort();

  return (
    <select
      className={className ?? "input-field w-full"}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      aria-label="Study material scope"
    >
      <option value="" disabled={!allLabel}>{allLabel ?? "Choose a PDF or subject…"}</option>
      {subjects.length > 0 && (
        <optgroup label="Subjects">
          {subjects.map((s) => (
            <option key={s} value={`subject:${s}`}>{s}</option>
          ))}
        </optgroup>
      )}
      {files.length > 0 && (
        <optgroup label="Files">
          {files.map((f) => (
            <option key={f.fileName} value={`file:${f.fileName}`}>{f.fileName}</option>
          ))}
        </optgroup>
      )}
    </select>
  );
}
