import { randomUUID } from "crypto";
import fs from "fs/promises";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import { config } from "./env";

const hasSupabaseConfig = Boolean(
  config.supabaseUrl && config.supabaseServiceRoleKey
);

const supabase = hasSupabaseConfig
  ? createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    })
  : null;

function ensureSupabase() {
  if (!supabase) {
    throw new Error("Supabase storage is not configured.");
  }
  return supabase;
}

export const storageConfig = {
  bucket: config.supabaseStorageBucket,
  signedUrlTtlSeconds: config.supabaseSignedUrlTtlSeconds,
};

export function buildSafeFilename(originalName: string) {
  const ext = path.extname(originalName || "").toLowerCase();
  const safeExt = ext && /^[.a-z0-9]+$/.test(ext) ? ext : "";
  return `${randomUUID()}${safeExt}`;
}

export async function cleanupTempFile(filePath?: string | null) {
  if (!filePath) return;
  try {
    await fs.unlink(filePath);
  } catch {
    // Ignore cleanup failures.
  }
}

export function getStorageBucket() {
  return config.supabaseStorageBucket;
}

export async function uploadStorageObject(
  filePath: string,
  buffer: Buffer,
  contentType?: string | null
) {
  const client = ensureSupabase();
  const { error } = await client.storage
    .from(config.supabaseStorageBucket)
    .upload(filePath, buffer, {
      contentType: contentType || undefined,
      upsert: false,
    });

  if (error) {
    throw new Error(error.message);
  }
}

export async function downloadStorageObject(
  filePath: string
): Promise<{ buffer: Buffer; contentType: string | null }> {
  const client = ensureSupabase();
  const { data, error } = await client.storage
    .from(config.supabaseStorageBucket)
    .download(filePath);

  if (error || !data) {
    throw new Error(error?.message || "Failed to download storage object");
  }

  const arrayBuffer = await data.arrayBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    contentType: (data as Blob).type || null,
  };
}

export async function createSignedUrl(
  filePath: string,
  expiresInSeconds = config.supabaseSignedUrlTtlSeconds
) {
  const client = ensureSupabase();
  const { data, error } = await client.storage
    .from(config.supabaseStorageBucket)
    .createSignedUrl(filePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || "Failed to create signed URL");
  }

  return data.signedUrl;
}

export async function removeStorageObjects(paths: string[]) {
  if (!paths.length) return;
  const client = ensureSupabase();
  const { error } = await client.storage
    .from(config.supabaseStorageBucket)
    .remove(paths);

  if (error) {
    throw new Error(error.message);
  }
}
