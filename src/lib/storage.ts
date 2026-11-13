import fs from "node:fs/promises";
import path from "node:path";

/**
 * طبقة تخزين قابلة للتبديل.
 * المسارات تبدأ بـ public/ (صور المنتجات والشعارات) أو private/ (صور العملاء والتصاميم).
 * الملفات الخاصة لا تُخدم إلا عبر /api/files بعد التحقق من الملكية أو صلاحية الموظف.
 */
export interface StorageDriver {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  remove(key: string): Promise<void>;
}

class LocalDriver implements StorageDriver {
  constructor(private root: string) {}
  private resolve(key: string) {
    const p = path.resolve(this.root, key);
    if (!p.startsWith(path.resolve(this.root) + path.sep)) throw new Error("مسار غير صالح");
    return p;
  }
  async put(key: string, data: Buffer) {
    const p = this.resolve(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, data);
  }
  async get(key: string) {
    try {
      return await fs.readFile(this.resolve(key));
    } catch {
      return null;
    }
  }
  async remove(key: string) {
    await fs.rm(this.resolve(key), { force: true });
  }
}

class S3Driver implements StorageDriver {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private clientP: Promise<any>;
  constructor(private bucket: string) {
    this.clientP = import("@aws-sdk/client-s3").then(
      (m) =>
        new m.S3Client({
          region: process.env.S3_REGION || "auto",
          endpoint: process.env.S3_ENDPOINT || undefined,
          forcePathStyle: true,
          credentials: {
            accessKeyId: process.env.S3_ACCESS_KEY_ID!,
            secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
          },
        }),
    );
  }
  async put(key: string, data: Buffer, contentType: string) {
    const m = await import("@aws-sdk/client-s3");
    const c = await this.clientP;
    await c.send(new m.PutObjectCommand({ Bucket: this.bucket, Key: key, Body: data, ContentType: contentType }));
  }
  async get(key: string) {
    const m = await import("@aws-sdk/client-s3");
    const c = await this.clientP;
    try {
      const r = await c.send(new m.GetObjectCommand({ Bucket: this.bucket, Key: key }));
      return Buffer.from(await r.Body.transformToByteArray());
    } catch {
      return null;
    }
  }
  async remove(key: string) {
    const m = await import("@aws-sdk/client-s3");
    const c = await this.clientP;
    await c.send(new m.DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}

let driver: StorageDriver | null = null;
export function storage(): StorageDriver {
  if (!driver) {
    driver =
      process.env.STORAGE_DRIVER === "s3"
        ? new S3Driver(process.env.S3_BUCKET!)
        : new LocalDriver(path.resolve(process.env.STORAGE_LOCAL_DIR || "./storage"));
  }
  return driver;
}

/** رابط عرض ملف مخزّن */
export function fileUrl(key?: string | null) {
  if (!key) return "";
  return `/api/files/${key}`;
}
