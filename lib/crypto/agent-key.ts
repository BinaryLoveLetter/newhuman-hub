import { createHash } from "crypto";

/**
 * Compute the canonical SHA-256 hex digest used to look up Agent API keys
 * in the database. The hash must be deterministic across processes so the
 * column index can be used, and it must NEVER be reversible from the
 * stored value — SHA-256 of the key with no salt is sufficient because the
 * keys themselves carry 32 bytes (256 bits) of cryptographic entropy from
 * `randomBytes(32).toString("hex")`.
 *
 * Why not include a salt? Hashing serves two purposes here:
 *  1. Make the DB column un-replayable if leaked — true regardless of salt,
 *     since the input space is 2^256.
 *  2. Allow O(1) lookup of an incoming key — REQUIRES the digest to be
 *     deterministic, which excludes salting.
 *
 * If the entropy source ever changes (shorter keys, predictable prefixes)
 * we'd need to revisit this — track in SECURITY.md.
 */
export function hashAgentApiKey(plaintextKey: string): string {
  return createHash("sha256").update(plaintextKey, "utf8").digest("hex");
}
