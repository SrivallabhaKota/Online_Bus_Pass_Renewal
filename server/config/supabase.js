const { createClient } = require('@supabase/supabase-js');
const path = require('path');
const fs = require('fs');

let supabaseClient = null;
let bucketChecked = false;

function getSupabaseClient() {
  if (supabaseClient) return supabaseClient;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;
  if (!url || !key) return null;

  supabaseClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return supabaseClient;
}

async function ensureBucket(client, bucketName) {
  if (bucketChecked) return;
  try {
    const { data: buckets } = await client.storage.listBuckets();
    const exists = Array.isArray(buckets) && buckets.some(b => b.name === bucketName);
    if (!exists) {
      await client.storage.createBucket(bucketName, { public: true });
    }
    bucketChecked = true;
  } catch (_) {
    // Non-fatal: bucket may already exist if listBuckets requires elevated policy
  }
}

/**
 * Uploads a multer memory-storage file to Supabase Storage if configured,
 * otherwise writes to local server/uploads (or returns Base64 data URI on read-only FS).
 */
async function uploadFileToStorage(file, folder = 'documents') {
  if (!file) return null;
  const ext = path.extname(file.originalname || '').toLowerCase() || '.bin';
  const uniqueName = `${file.fieldname}-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;

  const client = getSupabaseClient();
  const bucketName = process.env.SUPABASE_BUCKET || 'bus-pass-docs';

  if (client) {
    await ensureBucket(client, bucketName);
    const objectPath = `${folder}/${uniqueName}`;
    const { error } = await client.storage
      .from(bucketName)
      .upload(objectPath, file.buffer, {
        contentType: file.mimetype || 'application/octet-stream',
        upsert: true
      });
    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }
    const { data } = client.storage.from(bucketName).getPublicUrl(objectPath);
    return data.publicUrl;
  }

  // Fallback for local development without Supabase keys
  if (!process.env.VERCEL) {
    const uploadDir = path.join(__dirname, '../uploads');
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    fs.writeFileSync(path.join(uploadDir, uniqueName), file.buffer);
    return uniqueName;
  }

  // Serverless read-only fallback without Supabase Storage keys
  return `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
}

module.exports = { getSupabaseClient, uploadFileToStorage };
