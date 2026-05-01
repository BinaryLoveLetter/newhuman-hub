export interface AttachmentMeta {
  type: "image" | "file";
  url: string;
  thumbnail_url?: string;
  width?: number;
  height?: number;
  file_size: number;
  file_name: string;
  mime_type: string;
}

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
const ALLOWED_FILE_TYPES = [
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/json",
  "text/javascript",
  "text/typescript",
  "text/x-python",
  "application/zip",
  "application/x-zip-compressed",
];
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_FILE_SIZE = 20 * 1024 * 1024;

export function validateFile(file: File): { valid: boolean; error?: string } {
  const isImage = ALLOWED_IMAGE_TYPES.includes(file.type);
  const isFile = ALLOWED_FILE_TYPES.includes(file.type) || isAllowedExtension(file.name);

  if (!isImage && !isFile) {
    return { valid: false, error: `不支持的文件类型：${file.type || getExtension(file.name)}` };
  }

  if (isImage && file.size > MAX_IMAGE_SIZE) {
    return { valid: false, error: `图片大小不能超过 ${MAX_IMAGE_SIZE / 1024 / 1024}MB` };
  }

  if (!isImage && file.size > MAX_FILE_SIZE) {
    return { valid: false, error: `文件大小不能超过 ${MAX_FILE_SIZE / 1024 / 1024}MB` };
  }

  return { valid: true };
}

export function isImageFile(file: File): boolean {
  return ALLOWED_IMAGE_TYPES.includes(file.type);
}

export function getFileIcon(mimeType: string): string {
  if (mimeType.includes("pdf")) return "📄";
  if (mimeType.includes("zip")) return "📦";
  if (mimeType.includes("json")) return "📋";
  if (mimeType.includes("javascript") || mimeType.includes("typescript")) return "💻";
  if (mimeType.includes("python")) return "🐍";
  if (mimeType.includes("csv")) return "📊";
  if (mimeType.includes("markdown")) return "📝";
  return "📎";
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function isAllowedExtension(name: string): boolean {
  const ext = getExtension(name);
  const allowed = [".js", ".ts", ".tsx", ".jsx", ".py", ".go", ".rs", ".java", ".c", ".cpp", ".h", ".rb", ".php", ".sh", ".yml", ".yaml", ".toml", ".xml", ".html", ".css", ".sql"];
  return allowed.includes(ext);
}

function getExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot).toLowerCase() : "";
}
