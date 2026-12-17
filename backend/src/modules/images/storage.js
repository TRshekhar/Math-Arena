const fs = require('node:fs/promises');
const path = require('node:path');
const { env } = require('../../config/env');

/**
 * Where image files live. A driver has three methods:
 *   put(key, buffer, mime)   store a file
 *   remove(key)              delete a file (a missing file is not an error)
 *   url(key)                 the address browsers load it from
 * IMAGE_STORAGE=local keeps files in a folder (development, small setups);
 * IMAGE_STORAGE=r2 uses a Cloudflare R2 bucket (any S3-compatible bucket works the same way).
 */

const CACHE_CONTROL = 'public, max-age=31536000, immutable'; // keys are random and never reused

const localRoot = path.resolve(__dirname, '../../../', env.IMAGE_LOCAL_DIR);
const baseUrl = env.IMAGE_PUBLIC_BASE_URL.replace(/\/+$/, '');

function localDriver() {
  const fileOf = (key) => {
    const file = path.resolve(localRoot, key);
    if (!file.startsWith(localRoot + path.sep)) throw new Error('Invalid storage key');
    return file;
  };
  return {
    name: 'local',
    async put(key, buffer) {
      const file = fileOf(key);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, buffer);
    },
    async remove(key) {
      await fs.unlink(fileOf(key)).catch((err) => {
        if (err.code !== 'ENOENT') throw err;
      });
    },
    // No IMAGE_PUBLIC_BASE_URL -> a relative address, served by this backend under /media
    url: (key) => `${baseUrl || '/media'}/${key}`,
  };
}

function r2Driver() {
  const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
  });
  return {
    name: 'r2',
    async put(key, buffer, mime) {
      await client.send(new PutObjectCommand({
        Bucket: env.R2_BUCKET, Key: key, Body: buffer, ContentType: mime, CacheControl: CACHE_CONTROL,
      }));
    },
    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET, Key: key }));
    },
    url: (key) => `${baseUrl}/${key}`,
  };
}

let driver = null;
const get = () => (driver ??= env.IMAGE_STORAGE === 'r2' ? r2Driver() : localDriver());
/** Replaces the driver (used by tests). */
const setDriver = (d) => { driver = d; };

module.exports = { get, setDriver, localRoot, CACHE_CONTROL };
