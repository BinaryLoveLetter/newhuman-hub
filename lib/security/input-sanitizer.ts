export function escapeLike(str: string): string {
  return str.replace(/[%_\\]/g, "\\$&");
}

export function sanitizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return url;
  } catch {
    return "";
  }
}
