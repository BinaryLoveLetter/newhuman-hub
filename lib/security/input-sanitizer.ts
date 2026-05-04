export function escapeLike(str: string): string {
  return str.replace(/[%_\\]/g, "\\$&");
}

export function sanitizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    if (isPrivateHostname(parsed.hostname)) return "";
    return url;
  } catch {
    return "";
  }
}

export function isPrivateHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();

  if (lower === "localhost" || lower === "0.0.0.0") return true;

  const ipv6Match = lower.match(/^\[?([0-9a-f:]+)\]?$/i);
  if (ipv6Match) {
    const addr = ipv6Match[1].toLowerCase();
    if (addr === "::1" || addr === "::") return true;
    if (addr.startsWith("fe80:") || addr.startsWith("fc") || addr.startsWith("fd")) return true;
    if (addr.includes("ffff:127.") || addr.includes("ffff:10.") || addr.includes("ffff:192.168.") || addr.includes("ffff:172.")) return true;
    return false;
  }

  const blockedHosts = ["127.", "10.", "169.254.", "0.0.0.0"];
  for (const blocked of blockedHosts) {
    if (lower.startsWith(blocked)) return true;
  }

  const parts = lower.split(".");
  if (parts.length === 4) {
    const octets = parts.map(p => {
      if (p.startsWith("0x") || p.startsWith("0X")) return NaN;
      if (p.length > 1 && p.startsWith("0") && /^[0-7]+$/.test(p)) return NaN;
      const n = Number(p);
      return Number.isInteger(n) && n >= 0 && n <= 255 ? n : NaN;
    });
    if (octets.length === 4 && octets.every(o => !isNaN(o))) {
      if (octets[0] === 127 || octets[0] === 10 || octets[0] === 0) return true;
      if (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) return true;
      if (octets[0] === 192 && octets[1] === 168) return true;
      if (octets[0] === 169 && octets[1] === 254) return true;
    }
  }

  const privateSuffixes = [".internal", ".local", ".localhost", ".intranet", ".corp", ".home", ".lan", ".test"];
  if (privateSuffixes.some(s => lower.endsWith(s))) return true;

  const decimalOnly = /^\d{1,10}$/;
  if (decimalOnly.test(lower)) {
    const num = parseInt(lower, 10);
    if (!isNaN(num) && num > 0) {
      const b1 = (num >>> 24) & 0xff;
      const b2 = (num >>> 16) & 0xff;
      if (b1 === 127 || b1 === 10 || b1 === 0) return true;
      if (b1 === 172 && b2 >= 16 && b2 <= 31) return true;
      if (b1 === 192 && b2 === 168) return true;
      if (b1 === 169 && b2 === 254) return true;
    }
  }

  return false;
}

export function sanitizeWsUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "ws:" && parsed.protocol !== "wss:") return "";
    if (isPrivateHostname(parsed.hostname)) return "";
    return url;
  } catch {
    return "";
  }
}

export function sanitizeRedirectPath(path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) return "/";
  return path;
}
