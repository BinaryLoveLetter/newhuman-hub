import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { encrypt, decrypt, isEncrypted, maskKey } from "../encrypt";

const TEST_KEY = "test-encryption-key-for-unit-tests";
const TEST_SALT = "test-salt-for-unit-tests";

describe("encrypt / decrypt", () => {
  const originalKey = process.env.CONFIG_ENCRYPTION_KEY;
  const originalSalt = process.env.CONFIG_ENCRYPTION_SALT;

  beforeEach(() => {
    process.env.CONFIG_ENCRYPTION_KEY = TEST_KEY;
    process.env.CONFIG_ENCRYPTION_SALT = TEST_SALT;
  });

  afterEach(() => {
    if (originalKey !== undefined) {
      process.env.CONFIG_ENCRYPTION_KEY = originalKey;
    } else {
      delete process.env.CONFIG_ENCRYPTION_KEY;
    }
    if (originalSalt !== undefined) {
      process.env.CONFIG_ENCRYPTION_SALT = originalSalt;
    } else {
      delete process.env.CONFIG_ENCRYPTION_SALT;
    }
  });

  describe("encrypt", () => {
    it("should encrypt plaintext and return enc: prefixed string", () => {
      const result = encrypt("my-secret-api-key");
      expect(result).toMatch(/^enc:[0-9a-f]+:[0-9a-f]+:[0-9a-f]+$/);
    });

    it("should produce different ciphertext each time due to random IV", () => {
      const a = encrypt("same-input");
      const b = encrypt("same-input");
      expect(a).not.toBe(b);
    });

    it("should return plaintext when CONFIG_ENCRYPTION_KEY is not set", () => {
      delete process.env.CONFIG_ENCRYPTION_KEY;
      const result = encrypt("my-secret");
      expect(result).toBe("my-secret");
    });

    it("should return plaintext when CONFIG_ENCRYPTION_SALT is not set", () => {
      delete process.env.CONFIG_ENCRYPTION_SALT;
      const result = encrypt("my-secret");
      expect(result).toBe("my-secret");
    });

    it("should return plaintext when CONFIG_ENCRYPTION_KEY is placeholder", () => {
      process.env.CONFIG_ENCRYPTION_KEY = "your-encryption-key-here";
      const result = encrypt("my-secret");
      expect(result).toBe("my-secret");
    });

    it("should handle empty string", () => {
      const result = encrypt("");
      expect(result).toMatch(/^enc:/);
    });

    it("should handle unicode content", () => {
      const result = encrypt("中文密钥🔑");
      expect(result).toMatch(/^enc:/);
    });
  });

  describe("decrypt", () => {
    it("should decrypt encrypted text back to original", () => {
      const original = "sk-1234567890abcdef";
      const encrypted = encrypt(original);
      const decrypted = decrypt(encrypted);
      expect(decrypted).toBe(original);
    });

    it("should return plaintext as-is when not enc: prefixed", () => {
      const result = decrypt("plain-text-value");
      expect(result).toBe("plain-text-value");
    });

    it("should return ciphertext when CONFIG_ENCRYPTION_KEY is not set", () => {
      const encrypted = encrypt("test-value");
      delete process.env.CONFIG_ENCRYPTION_KEY;
      const result = decrypt(encrypted);
      expect(result).toBe(encrypted);
    });

    it("should return ciphertext when format is invalid (wrong parts count)", () => {
      const result = decrypt("enc:onlytwo");
      expect(result).toBe("enc:onlytwo");
    });

    it("should return ciphertext when decryption fails (wrong key)", () => {
      const encrypted = encrypt("test-value");
      process.env.CONFIG_ENCRYPTION_KEY = "different-key-that-produces-different-derived-key";
      const result = decrypt(encrypted);
      expect(result).toBe(encrypted);
    });

    it("should handle round-trip for long strings", () => {
      const longValue = "a".repeat(1000);
      const encrypted = encrypt(longValue);
      const decrypted = decrypt(encrypted);
      expect(decrypted).toBe(longValue);
    });

    it("should handle round-trip for unicode", () => {
      const unicode = "中文密钥🔑日本語한국어";
      const encrypted = encrypt(unicode);
      const decrypted = decrypt(encrypted);
      expect(decrypted).toBe(unicode);
    });
  });

  describe("isEncrypted", () => {
    it("should return true for valid encrypted strings", () => {
      expect(isEncrypted(encrypt("my-secret"))).toBe(true);
    });

    it("should return false for malformed enc: prefixed strings", () => {
      expect(isEncrypted("enc:abc:def:123")).toBe(false);
    });

    it("should return false for non-enc: prefixed strings", () => {
      expect(isEncrypted("plain-text")).toBe(false);
    });

    it("should return false for empty string", () => {
      expect(isEncrypted("")).toBe(false);
    });

    it("should return false for strings that merely contain enc:", () => {
      expect(isEncrypted("something enc: in the middle")).toBe(false);
    });
  });

  describe("maskKey", () => {
    it("should mask middle portion of long keys", () => {
      expect(maskKey("sk-1234567890abcdef")).toBe("sk-1****cdef");
    });

    it("should return **** for short keys (<=8 chars)", () => {
      expect(maskKey("short")).toBe("****");
    });

    it("should return **** for exactly 8-char keys", () => {
      expect(maskKey("12345678")).toBe("****");
    });

    it("should return **** for empty string", () => {
      expect(maskKey("")).toBe("****");
    });

    it("should handle 9-char key (just above threshold)", () => {
      expect(maskKey("123456789")).toBe("1234****6789");
    });
  });
});
