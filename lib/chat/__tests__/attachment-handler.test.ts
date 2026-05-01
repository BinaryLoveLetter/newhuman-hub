import { describe, it, expect } from "vitest";
import { validateFile, isImageFile, getFileIcon, formatFileSize } from "../attachment-handler";

function createFile(name: string, type: string, size: number): File {
  return new File([new ArrayBuffer(size)], name, { type });
}

describe("validateFile", () => {
  it("应接受有效的 JPEG 图片", () => {
    const file = createFile("photo.jpg", "image/jpeg", 1024);
    const result = validateFile(file);
    expect(result.valid).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it("应接受有效的 PNG 图片", () => {
    const file = createFile("icon.png", "image/png", 512 * 1024);
    expect(validateFile(file).valid).toBe(true);
  });

  it("应接受有效的 GIF 图片", () => {
    const file = createFile("anim.gif", "image/gif", 1024);
    expect(validateFile(file).valid).toBe(true);
  });

  it("应接受有效的 WebP 图片", () => {
    const file = createFile("img.webp", "image/webp", 1024);
    expect(validateFile(file).valid).toBe(true);
  });

  it("应拒绝超过 10MB 的图片", () => {
    const file = createFile("big.jpg", "image/jpeg", 11 * 1024 * 1024);
    const result = validateFile(file);
    expect(result.valid).toBe(false);
    expect(result.error).toContain("10");
  });

  it("应接受有效的 PDF 文件", () => {
    const file = createFile("doc.pdf", "application/pdf", 1024);
    expect(validateFile(file).valid).toBe(true);
  });

  it("应接受有效的 JSON 文件", () => {
    const file = createFile("data.json", "application/json", 1024);
    expect(validateFile(file).valid).toBe(true);
  });

  it("应接受有效的 ZIP 文件", () => {
    const file = createFile("archive.zip", "application/zip", 1024);
    expect(validateFile(file).valid).toBe(true);
  });

  it("应通过扩展名接受 .ts 文件", () => {
    const file = createFile("index.ts", "", 1024);
    expect(validateFile(file).valid).toBe(true);
  });

  it("应通过扩展名接受 .py 文件", () => {
    const file = createFile("main.py", "", 512);
    expect(validateFile(file).valid).toBe(true);
  });

  it("应拒绝超过 20MB 的文件", () => {
    const file = createFile("big.pdf", "application/pdf", 21 * 1024 * 1024);
    const result = validateFile(file);
    expect(result.valid).toBe(false);
    expect(result.error).toContain("20");
  });

  it("应拒绝不支持的文件类型", () => {
    const file = createFile("evil.exe", "application/x-msdownload", 1024);
    const result = validateFile(file);
    expect(result.valid).toBe(false);
    expect(result.error).toContain("不支持");
  });

  it("应拒绝无类型无扩展名的文件", () => {
    const file = createFile("unknown", "", 1024);
    expect(validateFile(file).valid).toBe(false);
  });
});

describe("isImageFile", () => {
  it("应识别 JPEG 为图片", () => {
    expect(isImageFile(createFile("a.jpg", "image/jpeg", 0))).toBe(true);
  });

  it("应识别 PNG 为图片", () => {
    expect(isImageFile(createFile("a.png", "image/png", 0))).toBe(true);
  });

  it("应识别 GIF 为图片", () => {
    expect(isImageFile(createFile("a.gif", "image/gif", 0))).toBe(true);
  });

  it("应识别 WebP 为图片", () => {
    expect(isImageFile(createFile("a.webp", "image/webp", 0))).toBe(true);
  });

  it("不应识别 PDF 为图片", () => {
    expect(isImageFile(createFile("a.pdf", "application/pdf", 0))).toBe(false);
  });

  it("不应识别未知类型为图片", () => {
    expect(isImageFile(createFile("a.txt", "text/plain", 0))).toBe(false);
  });
});

describe("getFileIcon", () => {
  it("应返回 PDF 图标", () => {
    expect(getFileIcon("application/pdf")).toBe("📄");
  });

  it("应返回 ZIP 图标", () => {
    expect(getFileIcon("application/zip")).toBe("📦");
  });

  it("应返回 JSON 图标", () => {
    expect(getFileIcon("application/json")).toBe("📋");
  });

  it("应返回代码图标 for JavaScript", () => {
    expect(getFileIcon("text/javascript")).toBe("💻");
  });

  it("应返回代码图标 for TypeScript", () => {
    expect(getFileIcon("text/typescript")).toBe("💻");
  });

  it("应返回 Python 图标", () => {
    expect(getFileIcon("text/x-python")).toBe("🐍");
  });

  it("应返回 CSV 图标", () => {
    expect(getFileIcon("text/csv")).toBe("📊");
  });

  it("应返回 Markdown 图标", () => {
    expect(getFileIcon("text/markdown")).toBe("📝");
  });

  it("应返回默认图标 for 未知类型", () => {
    expect(getFileIcon("application/unknown")).toBe("📎");
  });
});

describe("formatFileSize", () => {
  it("应格式化字节", () => {
    expect(formatFileSize(500)).toBe("500 B");
  });

  it("应格式化 KB", () => {
    expect(formatFileSize(1536)).toBe("1.5 KB");
  });

  it("应格式化 MB", () => {
    expect(formatFileSize(1572864)).toBe("1.5 MB");
  });

  it("应处理 0 字节", () => {
    expect(formatFileSize(0)).toBe("0 B");
  });

  it("应处理刚好 1 KB", () => {
    expect(formatFileSize(1024)).toBe("1.0 KB");
  });

  it("应处理刚好 1 MB", () => {
    expect(formatFileSize(1048576)).toBe("1.0 MB");
  });
});
