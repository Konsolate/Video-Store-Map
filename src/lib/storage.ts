/**
 * Image storage helper.
 *
 * - In production (when BLOB_READ_WRITE_TOKEN is set): uses Vercel Blob,
 *   which is the only writable storage on Vercel's serverless runtime.
 * - In local dev (no token): writes to public/uploads/[storeId]/file.ext
 *   and serves via the static file server.
 *
 * Both paths return a public URL that gets stored in the DB.
 */
import { writeFile, mkdir, unlink } from "fs/promises";
import path from "path";
import { put, del } from "@vercel/blob";

export interface StoredFile {
  url: string;        // public URL to store in DB
  pathname: string;   // internal key for deletion
}

export function isUsingBlob() {
  return !!process.env.BLOB_READ_WRITE_TOKEN;
}

export async function saveImage(
  storeId: string,
  filename: string,
  bytes: Buffer,
  contentType: string,
): Promise<StoredFile> {
  if (isUsingBlob()) {
    // Vercel Blob — store under a stores/<id>/ prefix
    const pathname = `stores/${storeId}/${filename}`;
    const blob = await put(pathname, bytes, {
      access: "public",
      contentType,
      addRandomSuffix: true,
    });
    return { url: blob.url, pathname: blob.pathname };
  }

  // Local filesystem (dev)
  const subdir = path.join(process.cwd(), "public", "uploads", storeId);
  await mkdir(subdir, { recursive: true });
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const filepath = path.join(subdir, safeName);
  await writeFile(filepath, bytes);
  return {
    url: `/uploads/${storeId}/${safeName}`,
    pathname: filepath,
  };
}

export async function deleteImage(storedUrl: string): Promise<void> {
  if (isUsingBlob()) {
    // Vercel Blob deletion by URL
    try {
      await del(storedUrl);
    } catch {
      // ignore — file may already be gone
    }
    return;
  }

  // Local FS delete
  if (storedUrl.startsWith("/uploads/")) {
    const filepath = path.join(process.cwd(), "public", storedUrl);
    try {
      await unlink(filepath);
    } catch {
      // ignore
    }
  }
}
