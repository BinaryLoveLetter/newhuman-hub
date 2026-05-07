import sharp from "sharp";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("ThumbnailGenerator");

const THUMB_MAX_WIDTH = 300;
const THUMB_MAX_HEIGHT = 300;

export async function generateThumbnail(
  buffer: Buffer,
  maxWidth = THUMB_MAX_WIDTH,
  maxHeight = THUMB_MAX_HEIGHT
): Promise<Buffer | null> {
  try {
    return await sharp(buffer)
      .resize(maxWidth, maxHeight, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 75 })
      .toBuffer();
  } catch (err) {
    log.warn("缩略图生成失败", { error: err instanceof Error ? err.message : String(err) });
    return null;
  }
}
