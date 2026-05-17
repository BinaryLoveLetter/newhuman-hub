import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("Crypto");

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;
const _TAG_LENGTH = 16; // AES-GCM auth tag is always 16 bytes.
const KEY_LENGTH = 32;

function getEncryptionKey(): Buffer | null {
  const secret = process.env.CONFIG_ENCRYPTION_KEY;
  if (!secret || secret === "your-encryption-key-here") return null;
  const salt = process.env.CONFIG_ENCRYPTION_SALT;
  if (!salt) {
    log.error("CONFIG_ENCRYPTION_SALT 未设置，加密不可用。请配置 CONFIG_ENCRYPTION_KEY 和 CONFIG_ENCRYPTION_SALT");
    return null;
  }
  return scryptSync(secret, salt, KEY_LENGTH);
}

export function encrypt(plaintext: string): string {
  const key = getEncryptionKey();
  if (!key) {
    log.error("CONFIG_ENCRYPTION_KEY 未配置，敏感数据将以明文存储！请立即配置 CONFIG_ENCRYPTION_KEY");
    return plaintext;
  }

  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `enc:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decrypt(ciphertext: string): string {
  if (!ciphertext.startsWith("enc:")) return ciphertext;

  const key = getEncryptionKey();
  if (!key) return ciphertext;

  const parts = ciphertext.split(":");
  if (parts.length !== 4) return ciphertext;

  const iv = Buffer.from(parts[1], "hex");
  const tag = Buffer.from(parts[2], "hex");
  const encrypted = Buffer.from(parts[3], "hex");

  try {
    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return ciphertext;
  }
}

export function isEncrypted(value: string): boolean {
  if (!value.startsWith("enc:")) return false;
  const parts = value.split(":");
  if (parts.length !== 4) return false;
  // Verify IV (32 hex chars = 16 bytes) and auth tag (32 hex chars = 16 bytes)
  if (parts[1].length !== 32 || parts[2].length !== 32) return false;
  if (!/^[0-9a-f]{32}$/i.test(parts[1]) || !/^[0-9a-f]{32}$/i.test(parts[2])) return false;
  // Verify ciphertext is non-empty hex
  if (parts[3].length === 0 || !/^[0-9a-f]+$/i.test(parts[3])) return false;
  return true;
}

export function maskKey(value: string): string {
  if (!value || value.length <= 8) return "****";
  return value.slice(0, 4) + "****" + value.slice(-4);
}
