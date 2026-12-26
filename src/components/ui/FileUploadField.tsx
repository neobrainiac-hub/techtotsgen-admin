import { useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { uploadToSupabaseStorage } from '../../lib/supabase';
import { UPLOAD_LIMITS, type StorageBucketKey } from '../../lib/supabaseConfig';

interface FileUploadFieldProps {
  label: string;
  value: string;
  onChange: (url: string, meta?: { sizeLabel?: string }) => void;
  bucket: StorageBucketKey;
  folder: string;
  placeholder?: string;
  accept?: string;
  required?: boolean;
}

export function FileUploadField({
  label,
  value,
  onChange,
  bucket,
  folder,
  placeholder = 'https://...',
  accept,
  required = false,
}: FileUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const result = await uploadToSupabaseStorage(bucket, folder, file);
      onChange(result.url, { sizeLabel: result.sizeLabel });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-ink">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="url"
          value={value}
          onChange={(e) => {
            setError(null);
            onChange(e.target.value);
          }}
          placeholder={placeholder}
          required={required}
          className="h-10 flex-1 rounded-lg border border-border bg-surface px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
        />
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => handleFileChange(e.target.files?.[0])}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:bg-surface-low disabled:opacity-60"
        >
          {uploading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              Uploading…
            </>
          ) : (
            <>
              <Upload className="h-4 w-4 text-primary" />
              Upload file
            </>
          )}
        </button>
      </div>
      <p className="text-xs text-ink-subtle">
        Paste a URL or upload directly to Supabase Storage ({UPLOAD_LIMITS[bucket].label}).
      </p>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs font-medium text-danger-ink"
        >
          {error}
        </p>
      )}
    </div>
  );
}
