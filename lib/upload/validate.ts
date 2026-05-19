/**
 * Centralized file upload validation: size, MIME allow-list, magic number sniff.
 * Use one of the preset validators per route (image / document / audio), or
 * build a custom one via `validateUpload({ allowedTypes, maxSize })`.
 *
 * All validators are async because magic-number sniffing reads the file head.
 */

const MAGIC_NUMBERS: Record<string, number[]> = {
  "image/jpeg": [0xFF, 0xD8, 0xFF],
  "image/png": [0x89, 0x50, 0x4E, 0x47],
  "image/gif": [0x47, 0x49, 0x46, 0x38],
  "image/webp": [0x52, 0x49, 0x46, 0x46], // RIFF — also catches WAV/AVI; type-aware caller still narrows.
  "application/pdf": [0x25, 0x50, 0x44, 0x46],
  "application/zip": [0x50, 0x4B, 0x03, 0x04],
  "application/x-zip-compressed": [0x50, 0x4B, 0x03, 0x04],
};

export interface UploadValidationResult {
  valid: boolean;
  error?: string;
}

export interface UploadValidationOptions {
  /** MIME types accepted. Empty array disables the type check (not recommended). */
  allowedTypes: string[];
  /** Extra extensions accepted when MIME is empty/unknown (e.g. ".md"). */
  allowedExtensions?: string[];
  /** Max byte count. */
  maxSize: number;
  /** Skip magic-number sniff when true. Default false. */
  skipMagicCheck?: boolean;
}

function getExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot).toLowerCase() : "";
}

export async function validateUpload(
  file: File,
  opts: UploadValidationOptions,
): Promise<UploadValidationResult> {
  const ext = getExtension(file.name);
  const typeOk =
    opts.allowedTypes.includes(file.type) ||
    (opts.allowedExtensions?.includes(ext) ?? false);

  if (!typeOk) {
    return {
      valid: false,
      error: `不支持的文件类型：${file.type || ext || "未知"}`,
    };
  }

  if (file.size > opts.maxSize) {
    return {
      valid: false,
      error: `文件大小不能超过 ${(opts.maxSize / 1024 / 1024).toFixed(1)}MB`,
    };
  }

  if (file.size === 0) {
    return { valid: false, error: "文件为空" };
  }

  if (!opts.skipMagicCheck) {
    const signature = MAGIC_NUMBERS[file.type];
    if (signature) {
      const header = new Uint8Array(await file.slice(0, signature.length).arrayBuffer());
      for (let i = 0; i < signature.length; i++) {
        if (header[i] !== signature[i]) {
          return {
            valid: false,
            error: "文件内容与声明类型不匹配（疑似伪装）",
          };
        }
      }
    }
  }

  return { valid: true };
}

// ─── Presets ──────────────────────────────────────────────────────────────

const ONE_MB = 1024 * 1024;

export const KNOWLEDGE_DOC_PRESET: UploadValidationOptions = {
  allowedTypes: [
    "text/plain",
    "text/markdown",
    "text/csv",
    "application/json",
    "application/pdf",
  ],
  allowedExtensions: [".txt", ".md", ".csv", ".json", ".pdf"],
  maxSize: 5 * ONE_MB,
};

export const TASK_ATTACHMENT_PRESET: UploadValidationOptions = {
  allowedTypes: [
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "application/pdf",
    "text/plain",
    "text/markdown",
    "text/csv",
    "application/json",
    "application/zip",
    "application/x-zip-compressed",
  ],
  allowedExtensions: [".txt", ".md", ".csv", ".json", ".pdf", ".zip", ".png", ".jpg", ".jpeg", ".gif", ".webp"],
  maxSize: 5 * ONE_MB,
};

export const VOICE_PRESET: UploadValidationOptions = {
  allowedTypes: [
    "audio/webm",
    "audio/mp3",
    "audio/mpeg",
    "audio/wav",
    "audio/ogg",
    "audio/m4a",
    "audio/mp4",
    "audio/x-m4a",
  ],
  allowedExtensions: [".webm", ".mp3", ".wav", ".ogg", ".m4a", ".mp4"],
  maxSize: 25 * ONE_MB,
  // Audio formats have varied magic numbers; sniff is unreliable here.
  skipMagicCheck: true,
};
