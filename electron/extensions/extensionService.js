const crypto = require('crypto');
const nodeFs = require('fs');
const fs = require('fs/promises');
const path = require('path');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');
const yauzl = require('yauzl');
const { ed25519 } = require('@noble/curves/ed25519');
const {
  MANIFEST_FILE: NATIVE_MANIFEST_FILE,
  validateNativeExtensionManifest,
} = require('./nativeExtensionManifest');

const DEFAULT_REGISTRY = 'https://open-vsx.org/api';
const DEFAULT_MAX_PACKAGE_SIZE_MB = 500;
const MIN_MAX_PACKAGE_SIZE_MB = 1;
const MAX_MAX_PACKAGE_SIZE_MB = 2048;
const BYTES_PER_MEGABYTE = 1024 * 1024;
const MAX_README_BYTES = 2 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 10000;
const MAX_EXPANDED_BYTES = 200 * 1024 * 1024;
const MAX_DOWNLOAD_RETRIES = 2;
const MAX_SIGNATURE_ARCHIVE_BYTES = 1024 * 1024;
const MAX_SIGNATURE_ARCHIVE_ENTRIES = 16;
const MAX_SIGNATURE_ENTRY_BYTES = 128;
const SIGNATURE_TRUST_DAYS = 365;
const OPENVSX_KEY_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EXTENSION_HOST_UNAVAILABLE =
  'C2X runs only C2X-native extensions; this VS Code extension cannot activate.';
const CODE_OSS_RUNTIME_UNAVAILABLE =
  'Code OSS workbench and its VS Code Extension Host are not integrated in this build.';

function getExtensionCompatibility(vscodeEngine, c2xApiVersion, extensionType, files, downloads) {
  if (typeof c2xApiVersion === 'string' && c2xApiVersion.trim()) {
    const compatible = /^(?:\^|~)?1\.\d+\.\d+$/.test(c2xApiVersion);
    const message = compatible
      ? `This package uses the legacy C2X Native API ${c2xApiVersion}; it runs only in the legacy C2X host and requires migration to the VS Code Extension API.`
      : `This package requires unsupported C2X Native API ${c2xApiVersion}.`;
    return {
      classification: 'native-c2x',
      status: compatible ? 'Partially Compatible' : 'Unsupported',
      c2x: message,
      vscode: vscodeEngine || null,
      reasons: [message],
    };
  }
  if ((typeof vscodeEngine === 'string' && vscodeEngine.trim()) ||
      hasVsixDownload(files, downloads)) {
    return {
      classification: 'vscode-only',
      status: 'Unsupported',
      c2x: CODE_OSS_RUNTIME_UNAVAILABLE,
      vscode: typeof vscodeEngine === 'string' && vscodeEngine.trim() ? vscodeEngine : null,
      reasons: [CODE_OSS_RUNTIME_UNAVAILABLE],
    };
  }
  if (extensionType === 'standalone-tool' || extensionType === 'language-server') {
    const message = 'Standalone tools and language servers are not VS Code extensions; integrate them through a supported language or tool service.';
    return {
      classification: 'standalone-tool',
      status: 'Unsupported',
      c2x: message,
      vscode: vscodeEngine || null,
      reasons: [message],
    };
  }
  const message = 'Registry metadata does not identify a VS Code extension or a supported integration type.';
  return {
    classification: 'unsupported',
    status: 'Unsupported',
    c2x: message,
    vscode: null,
    reasons: [message],
  };
}

function assertExtensionHostAvailable() {
  throw new Error(`Installation blocked: ${EXTENSION_HOST_UNAVAILABLE}`);
}

function validateMaximumPackageSizeMB(value = DEFAULT_MAX_PACKAGE_SIZE_MB) {
  if (!Number.isInteger(value) || value < MIN_MAX_PACKAGE_SIZE_MB || value > MAX_MAX_PACKAGE_SIZE_MB) {
    throw new TypeError(
      `Maximum extension package size must be an integer between ${MIN_MAX_PACKAGE_SIZE_MB} and ${MAX_MAX_PACKAGE_SIZE_MB} MB.`,
    );
  }
  return value;
}

function parseContentLength(value, label = 'Content-Length') {
  if (value === null || value === undefined || value === '') return null;
  if (!/^\d+$/.test(String(value))) throw new Error(`Registry returned an invalid ${label} header.`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new Error(`Registry returned an invalid ${label} header.`);
  return parsed;
}

function isOpenVSXPublicKeyUrl(value) {
  try {
    const match = /\/-\/public-key\/([^/]+)\/?$/i.exec(new URL(value).pathname);
    return Boolean(match && OPENVSX_KEY_ID_PATTERN.test(match[1]));
  } catch {
    return false;
  }
}

async function getAvailableDiskSpace(directory) {
  const stats = await fs.statfs(directory);
  return stats.bavail * stats.bsize;
}

async function downloadPackage({
  registryProvider,
  url,
  destination,
  maximumBytes,
  reportProgress = () => {},
  signal,
  diskSpace = getAvailableDiskSpace,
  retries = MAX_DOWNLOAD_RETRIES,
}) {
  const parentDirectory = path.dirname(destination);
  const availableBytes = await diskSpace(parentDirectory);
  const requiredBytes = maximumBytes + MAX_EXPANDED_BYTES;
  if (availableBytes < requiredBytes) {
    throw new Error(
      `Insufficient disk space: ${Math.ceil(requiredBytes / BYTES_PER_MEGABYTE)} MB is required, but only ${Math.floor(availableBytes / BYTES_PER_MEGABYTE)} MB is available.`,
    );
  }

  const requestWithRetries = async (offset) => {
    for (let requestAttempt = 0; ; requestAttempt += 1) {
      try {
        return await registryProvider.request(url, {
          headers: {
            Accept: 'application/octet-stream',
            ...(offset > 0 ? { Range: `bytes=${offset}-` } : {}),
          },
          signal,
        });
      } catch (error) {
        if (signal?.aborted) throw new Error('Extension download was cancelled.');
        if (requestAttempt >= retries) {
          throw new Error(`Extension download request failed: ${error.message}`);
        }
        reportProgress({ phase: 'retrying', bytesDownloaded: offset, error: error.message });
      }
    }
  };
  const initialResponse = await requestWithRetries(0);
  const declaredSize = parseContentLength(initialResponse.headers.get('content-length'));
  if (declaredSize !== null && declaredSize > maximumBytes) {
    await initialResponse.body?.cancel();
    throw new Error(
      `Extension package is ${declaredSize} bytes, exceeding the configured ${Math.floor(maximumBytes / BYTES_PER_MEGABYTE)} MB maximum.`,
    );
  }

  let response = initialResponse;
  let downloadedBytes = 0;
  let totalBytes = declaredSize;
  let attempt = 0;
  let lastReportedAt = Date.now();
  let lastReportedBytes = 0;
  let bytesPerSecond = 0;

  while (true) {
    if (signal?.aborted) throw new Error('Extension download was cancelled.');
    if (response.status === 416 && downloadedBytes > 0) {
      await response.body?.cancel();
      await fs.truncate(destination, 0);
      downloadedBytes = 0;
      totalBytes = null;
      response = await requestWithRetries(0);
      continue;
    }
    const responseLength = parseContentLength(response.headers.get('content-length'));
    const rangeHeader = response.headers.get('content-range');
    let append = false;
    if (downloadedBytes > 0) {
      const expectedRange = new RegExp(`^bytes ${downloadedBytes}-(\\d+)/(\\d+|\\*)$`);
      const rangeMatch = response.status === 206 && rangeHeader && expectedRange.exec(rangeHeader);
      if (rangeMatch) {
        append = true;
        const rangeEnd = Number(rangeMatch[1]);
        if (rangeEnd < downloadedBytes ||
            (responseLength !== null && rangeEnd - downloadedBytes + 1 !== responseLength)) {
          throw new Error('Registry returned an invalid Content-Range length.');
        }
        if (rangeMatch[2] !== '*' && totalBytes !== null && Number(rangeMatch[2]) !== totalBytes) {
          throw new Error('Registry returned a mismatched Content-Range total.');
        }
        if (rangeMatch[2] !== '*') {
          totalBytes = Number(rangeMatch[2]);
          if (rangeEnd >= totalBytes) throw new Error('Registry returned an invalid Content-Range end.');
        }
      } else {
        downloadedBytes = 0;
        totalBytes = responseLength;
      }
    } else if (response.status === 206) {
      const rangeMatch = /^bytes 0-(\d+)\/(\d+|\*)$/.exec(rangeHeader || '');
      if (!rangeMatch) throw new Error('Registry returned an invalid Content-Range header.');
      if (responseLength !== null && Number(rangeMatch[1]) + 1 !== responseLength) {
        throw new Error('Registry returned an invalid Content-Range length.');
      }
      if (rangeMatch[2] !== '*') {
        totalBytes = Number(rangeMatch[2]);
        if (Number(rangeMatch[1]) >= totalBytes) throw new Error('Registry returned an invalid Content-Range end.');
      }
    } else {
      totalBytes = responseLength;
    }

    if (response.status !== 200 && response.status !== 206) {
      await response.body?.cancel();
      throw new Error(`Extension download failed (${response.status} ${response.statusText}).`);
    }
    if (totalBytes !== null && totalBytes > maximumBytes) {
      await response.body?.cancel();
      throw new Error(
        `Extension package is ${totalBytes} bytes, exceeding the configured ${Math.floor(maximumBytes / BYTES_PER_MEGABYTE)} MB maximum.`,
      );
    }
    if (!response.body) throw new Error('Registry returned an empty extension package.');

    const chunkLength = responseLength;
    const chunkStart = downloadedBytes;
    let chunkBytes = 0;
    let fileHandle;
    try {
      fileHandle = await fs.open(destination, append ? 'a' : 'w');
      for await (const rawChunk of response.body) {
        if (signal?.aborted) throw new Error('Extension download was cancelled.');
        const chunk = Buffer.from(rawChunk);
        chunkBytes += chunk.length;
        const currentBytes = chunkStart + chunkBytes;
        if (currentBytes > maximumBytes) {
          throw new Error(
            `Extension package exceeded the configured ${Math.floor(maximumBytes / BYTES_PER_MEGABYTE)} MB maximum.`,
          );
        }
        let writtenBytes = 0;
        while (writtenBytes < chunk.length) {
          const result = await fileHandle.write(chunk, writtenBytes, chunk.length - writtenBytes);
          if (result.bytesWritten === 0) throw new Error('Could not write extension package data to disk.');
          writtenBytes += result.bytesWritten;
        }
        const now = Date.now();
        const elapsed = now - lastReportedAt;
        if (elapsed >= 250) {
          bytesPerSecond = ((currentBytes - lastReportedBytes) * 1000) / elapsed;
          lastReportedAt = now;
          lastReportedBytes = currentBytes;
        }
        reportProgress({
          phase: 'downloading',
          bytesDownloaded: currentBytes,
          totalBytes: totalBytes ?? undefined,
          bytesPerSecond,
          percent: totalBytes ? Math.min(100, Math.floor((currentBytes / totalBytes) * 100)) : undefined,
        });
      }
      downloadedBytes = chunkStart + chunkBytes;
      if (chunkLength !== null && chunkBytes !== chunkLength) {
        if (chunkBytes > chunkLength) {
          throw new Error('Extension download exceeded the registry Content-Length.');
        }
        throw new Error(`INCOMPLETE_DOWNLOAD:${downloadedBytes}`);
      }
      if (totalBytes !== null && downloadedBytes > totalBytes) {
        throw new Error('Extension download exceeded the registry Content-Length.');
      }
      if (totalBytes !== null && downloadedBytes === totalBytes) return downloadedBytes;
      if (totalBytes === null && response.status === 200) return downloadedBytes;
      if (totalBytes !== null && downloadedBytes > totalBytes) {
        throw new Error('Extension download size did not match the registry Content-Length.');
      }
      if (attempt >= retries) {
        throw new Error(
          totalBytes === null
            ? 'Extension download ended before completion.'
            : `Extension download was incomplete: expected ${totalBytes} bytes but received ${downloadedBytes}.`,
        );
      }
      attempt += 1;
      reportProgress({ phase: 'retrying', bytesDownloaded: downloadedBytes, totalBytes: totalBytes ?? undefined });
      response = await requestWithRetries(downloadedBytes);
    } catch (error) {
      if (fileHandle) await fileHandle.close();
      fileHandle = null;
      if (signal?.aborted || error.name === 'AbortError') throw new Error('Extension download was cancelled.');
      if (String(error.message).includes('configured') ||
          (String(error.message).includes('Content-Length') && !String(error.message).startsWith('INCOMPLETE_DOWNLOAD:')) ||
          String(error.message).includes('Content-Range')) {
        throw error;
      }
      downloadedBytes = (await fs.stat(destination).catch(() => ({ size: 0 }))).size;
      if (downloadedBytes > maximumBytes) {
        throw new Error(
          `Extension package exceeded the configured ${Math.floor(maximumBytes / BYTES_PER_MEGABYTE)} MB maximum.`,
        );
      }
      if (String(error.message).startsWith('INCOMPLETE_DOWNLOAD:')) {
        downloadedBytes = Number(String(error.message).split(':')[1]);
      }
      if (attempt >= retries) throw new Error(`Extension download failed after ${attempt + 1} attempts: ${error.message}`);
      attempt += 1;
      reportProgress({
        phase: 'retrying',
        bytesDownloaded: downloadedBytes,
        totalBytes: totalBytes ?? undefined,
        error: error.message,
      });
      response = await requestWithRetries(downloadedBytes);
    } finally {
      if (fileHandle) await fileHandle.close();
    }
  }
}

function normalizeRegistryUrl(value = DEFAULT_REGISTRY) {
  let url;
  try {
    url = new URL(value);
  } catch {
    const error = new TypeError('Registry URL must be a valid HTTPS URL.');
    error.code = 'REGISTRY_CONFIGURATION_ERROR';
    throw error;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    const error = new TypeError('Registry URL must use HTTPS and cannot include credentials or query parameters.');
    error.code = 'REGISTRY_CONFIGURATION_ERROR';
    throw error;
  }
  return url.toString().replace(/\/+$/, '');
}

function normalizeExtensionId(value) {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,127}$/i.test(value)) {
    throw new TypeError('Invalid extension identifier.');
  }
  return value.toLowerCase();
}

function isPathInside(parent, target) {
  const relative = path.relative(parent, target);
  return relative !== '' && relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function secureHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
}

function getOpenVSXTargetPlatform(platform = process.platform, architecture = process.arch) {
  const arch = {
    x64: 'x64',
    arm64: 'arm64',
    ia32: 'ia32',
    arm: 'armhf',
  }[architecture];
  if (!arch) return null;
  if (platform === 'win32') return `win32-${arch}`;
  if (platform === 'darwin' && (arch === 'x64' || arch === 'arm64')) return `darwin-${arch}`;
  if (platform === 'linux') return `linux-${arch}`;
  return null;
}

function hasVsixDownload(files, downloads) {
  const candidates = [
    files?.download,
    ...Object.values(downloads && typeof downloads === 'object' && !Array.isArray(downloads)
      ? downloads
      : {}),
  ];
  return candidates.some((candidate) => {
    const url = secureHttpsUrl(candidate);
    if (!url) return false;
    return /\.vsix$/i.test(new URL(url).pathname);
  });
}

function getVsixDownloadEligibility({
  files,
  downloads,
  signatureStatus,
  signatureMessage,
  approvalStatus,
}) {
  const sourceAvailable = hasVsixDownload(files, downloads) &&
    Boolean(secureHttpsUrl(files?.download));
  const checksumAvailable = typeof files?.sha256 === 'string' &&
    (/^[a-f0-9]{64}$/i.test(files.sha256) || Boolean(secureHttpsUrl(files.sha256)));
  if (!sourceAvailable) {
    return { sourceAvailable, checksumAvailable, allowed: false, reason: 'Registry did not provide a safe HTTPS VSIX URL.' };
  }
  if (!checksumAvailable) {
    return { sourceAvailable, checksumAvailable, allowed: false, reason: 'Registry did not provide a valid SHA-256 checksum.' };
  }
  if (signatureStatus !== 'trusted') {
    let signatureReason;
    if (signatureStatus === 'unsigned') {
      signatureReason = 'Registry did not provide a supported package signature.';
    } else if (signatureStatus === 'untrusted' || signatureStatus === 'expired') {
      signatureReason = 'Review and explicitly trust the registry signing key before downloading.';
    } else if (signatureStatus === 'revoked') {
      signatureReason = 'The registry signing key is revoked on this device.';
    } else {
      signatureReason = signatureMessage || 'Registry package signature could not be verified.';
    }
    return {
      sourceAvailable,
      checksumAvailable,
      allowed: false,
      reason: signatureReason,
    };
  }
  if (approvalStatus && approvalStatus !== 'approved') {
    return {
      sourceAvailable,
      checksumAvailable,
      allowed: false,
      reason: `Registry release approval is ${approvalStatus}.`,
    };
  }
  return { sourceAvailable, checksumAvailable, allowed: true, reason: null };
}

async function readLimitedText(response, maximumBytes, label) {
  const declaredSize = parseContentLength(response.headers.get('content-length'), `${label} Content-Length`);
  if (declaredSize !== null && declaredSize > maximumBytes) {
    throw new Error(`${label} exceeds the display size limit.`);
  }
  const chunks = [];
  let total = 0;
  if (!response.body) return '';
  for await (const chunk of response.body) {
    const buffer = Buffer.from(chunk);
    total += buffer.length;
    if (total > maximumBytes) throw new Error(`${label} exceeds the display size limit.`);
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function getOpenVSXKeyId(publicKeyUrl, registryUrl) {
  const url = secureHttpsUrl(publicKeyUrl);
  if (!url) throw new Error('Unsupported signature format: public key URL must use HTTPS.');
  const registryOrigin = new URL(registryUrl).origin;
  const keyUrl = new URL(url);
  if (keyUrl.origin !== registryOrigin) {
    throw new Error('Unsupported signature format: the public key must be served by the configured registry.');
  }
  const match = /\/-\/public-key\/([^/]+)\/?$/i.exec(keyUrl.pathname);
  if (!match || !OPENVSX_KEY_ID_PATTERN.test(match[1])) {
    throw new Error('Unsupported signature format: registry public key identifier is not recognized.');
  }
  return match[1].toLowerCase();
}

function getOpenVSXSignatureUrl(signatureUrl, registryUrl) {
  const url = secureHttpsUrl(signatureUrl);
  if (!url) throw new Error('Unsupported signature format: signature URL must use HTTPS.');
  const parsedUrl = new URL(url);
  if (parsedUrl.origin !== new URL(registryUrl).origin || !/\.sigzip$/i.test(parsedUrl.pathname)) {
    throw new Error('Unsupported signature format: expected an Open VSX .sigzip archive on the configured registry.');
  }
  return url;
}

async function loadOpenVSXPublicKey(registryProvider, publicKeyUrl, registryUrl) {
  const keyId = getOpenVSXKeyId(publicKeyUrl, registryUrl);
  const response = await registryProvider.request(publicKeyUrl, {
    headers: { Accept: 'text/plain' },
    redirect: 'error',
  });
  if (response.url && new URL(response.url).origin !== new URL(registryUrl).origin) {
    throw new Error('Registry public key response did not come from the configured registry.');
  }
  const pem = (await readLimitedText(response, 16 * 1024, 'Registry public key')).trim();
  let publicKey;
  try {
    publicKey = crypto.createPublicKey({ key: pem, format: 'pem' });
  } catch (error) {
    throw new Error(`Unsupported signature format: registry public key is not valid PEM (${error.message}).`);
  }
  if (publicKey.asymmetricKeyType !== 'ed25519') {
    throw new Error(`Unsupported signature format: Open VSX keys must be Ed25519, received ${publicKey.asymmetricKeyType || 'unknown'}.`);
  }
  const publicKeyDer = publicKey.export({ type: 'spki', format: 'der' });
  return {
    keyId,
    publicKey,
    publicKeyDer,
    fingerprint: crypto.createHash('sha256').update(publicKeyDer).digest('hex'),
    registryOrigin: new URL(registryUrl).origin,
  };
}

async function readOpenVSXSignature(signatureUrl, registryProvider, registryUrl) {
  const validatedUrl = getOpenVSXSignatureUrl(signatureUrl, registryUrl);
  const response = await registryProvider.request(validatedUrl, {
    headers: { Accept: 'application/octet-stream' },
    redirect: 'error',
  });
  if (response.url && new URL(response.url).origin !== new URL(registryUrl).origin) {
    throw new Error('Registry signature response did not come from the configured registry.');
  }
  const archiveBytes = parseContentLength(response.headers.get('content-length'), 'signature Content-Length');
  if (archiveBytes !== null && archiveBytes > MAX_SIGNATURE_ARCHIVE_BYTES) {
    await response.body?.cancel();
    throw new Error('Open VSX signature archive exceeds the 1 MB verification limit.');
  }
  if (!response.body) throw new Error('Open VSX returned an empty signature archive.');
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.length;
    if (total > MAX_SIGNATURE_ARCHIVE_BYTES) {
      throw new Error('Open VSX signature archive exceeds the 1 MB verification limit.');
    }
    chunks.push(Buffer.from(chunk));
  }
  if (archiveBytes !== null && total !== archiveBytes) {
    throw new Error(`Open VSX signature archive size mismatch: expected ${archiveBytes} bytes, received ${total}.`);
  }

  const archivePath = path.join(require('os').tmpdir(), `c2x-signature-${crypto.randomUUID()}.sigzip`);
  try {
    await fs.writeFile(archivePath, Buffer.concat(chunks), { flag: 'wx' });
    return await new Promise((resolve, reject) => {
      yauzl.open(archivePath, { lazyEntries: true, autoClose: true }, (openError, zipFile) => {
        if (openError || !zipFile) {
          reject(openError || new Error('Could not open Open VSX signature archive.'));
          return;
        }
        let entries = 0;
        let expandedBytes = 0;
        let signature = null;
        let settled = false;
        const fail = (error) => {
          if (settled) return;
          settled = true;
          zipFile.close();
          reject(error);
        };
        zipFile.on('error', fail);
        zipFile.on('end', () => {
          if (settled) return;
          settled = true;
          if (!signature) reject(new Error('Open VSX signature archive has no .signature.sig entry.'));
          else if (signature.length !== 64) reject(new Error('Open VSX Ed25519 signature must be exactly 64 bytes.'));
          else resolve(signature);
        });
        zipFile.on('entry', (entry) => {
          if (settled) return;
          entries += 1;
          expandedBytes += entry.uncompressedSize || 0;
          if (entries > MAX_SIGNATURE_ARCHIVE_ENTRIES || expandedBytes > 64 * 1024) {
            fail(new Error('Open VSX signature archive exceeds safe entry limits.'));
            return;
          }
          const allowedEntries = new Set(['.signature.sig', '.signature.manifest', '.signature.p7s']);
          if (!allowedEntries.has(entry.fileName)) {
            fail(new Error(`Unsupported Open VSX signature archive entry: ${entry.fileName}.`));
            return;
          }
          const unixMode = (entry.externalFileAttributes >>> 16) & 0xffff;
          const fileType = unixMode & 0xf000;
          if (entry.generalPurposeBitFlag & 1 ||
              (fileType !== 0 && fileType !== 0x8000)) {
            fail(new Error('Open VSX signature archives cannot contain encrypted or non-regular files.'));
            return;
          }
          if (entry.fileName !== '.signature.sig') {
            zipFile.readEntry();
            return;
          }
          if (signature) {
            fail(new Error('Open VSX signature archive contains duplicate signature entries.'));
            return;
          }
          if (entry.uncompressedSize > MAX_SIGNATURE_ENTRY_BYTES) {
            fail(new Error('Open VSX Ed25519 signature entry exceeds the 128-byte limit.'));
            return;
          }
          zipFile.openReadStream(entry, (streamError, stream) => {
            if (streamError || !stream) {
              fail(streamError || new Error('Could not read Open VSX signature entry.'));
              return;
            }
            const signatureChunks = [];
            let size = 0;
            stream.on('data', (chunk) => {
              size += chunk.length;
              if (size > MAX_SIGNATURE_ENTRY_BYTES) {
                stream.destroy(new Error('Open VSX Ed25519 signature entry exceeds the 128-byte limit.'));
                return;
              }
              signatureChunks.push(Buffer.from(chunk));
            });
            stream.on('error', fail);
            stream.on('end', () => {
              signature = Buffer.concat(signatureChunks);
              zipFile.readEntry();
            });
          });
        });
        zipFile.readEntry();
      });
    });
  } finally {
    await fs.rm(archivePath, { force: true });
  }
}

function bytesToLittleEndianNumber(bytes) {
  let value = 0n;
  for (let index = bytes.length - 1; index >= 0; index -= 1) {
    value = (value << 8n) | BigInt(bytes[index]);
  }
  return value;
}

async function verifyOpenVSXPackageSignature(packagePath, publicKey, signature) {
  if (!Buffer.isBuffer(signature) || signature.length !== 64) return false;
  const publicKeyDer = publicKey.export({ type: 'spki', format: 'der' });
  const publicKeyBytes = publicKeyDer.subarray(-32);
  const encodedR = signature.subarray(0, 32);
  const scalarS = bytesToLittleEndianNumber(signature.subarray(32));
  if (scalarS >= ed25519.CURVE.n) return false;

  try {
    const pointA = ed25519.Point.fromBytes(publicKeyBytes, false);
    const pointR = ed25519.Point.fromBytes(encodedR, false);
    if (pointA.isSmallOrder() || pointR.isSmallOrder()) return false;
    const hash = crypto.createHash('sha512').update(encodedR).update(publicKeyBytes);
    await pipeline(nodeFs.createReadStream(packagePath), hash);
    const challenge = bytesToLittleEndianNumber(hash.digest()) % ed25519.CURVE.n;
    const right = pointR.add(pointA.multiplyUnsafe(challenge));
    const left = ed25519.Point.BASE.multiplyUnsafe(scalarS);
    return right.subtract(left).clearCofactor().is0();
  } catch {
    return false;
  }
}

class SignatureAdapterRegistry {
  constructor() {
    this.adapters = new Map();
  }

  register(id, adapter) {
    if (!id || !adapter || typeof adapter.matches !== 'function' ||
        typeof adapter.loadKey !== 'function' || typeof adapter.verify !== 'function') {
      throw new TypeError('Signature adapters require an identifier, matcher, key loader, and verifier.');
    }
    this.adapters.set(id, adapter);
  }

  resolve(files) {
    if (!files?.signature && !files?.publicKey) return null;
    const matches = [...this.adapters.values()].filter((adapter) => adapter.matches(files));
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
      throw new Error('Unsupported signature format: multiple registry adapters match this package signature.');
    }
    throw new Error('Unsupported signature format: no verification adapter is registered for this registry signature.');
  }
}

const signatureAdapterRegistry = new SignatureAdapterRegistry();
signatureAdapterRegistry.register('open-vsx-ed25519-sigzip', {
  id: 'open-vsx-ed25519-sigzip',
  matches(files) {
    try {
      return Boolean(files?.signature && files?.publicKey &&
        /\.sigzip$/i.test(new URL(files.signature).pathname) &&
        isOpenVSXPublicKeyUrl(files.publicKey));
    } catch {
      return false;
    }
  },
  async loadKey(registryProvider, publicKeyUrl, registryUrl) {
    return loadOpenVSXPublicKey(registryProvider, publicKeyUrl, registryUrl);
  },
  async verify(registryProvider, files, packagePath, key, registryUrl) {
    const signature = await readOpenVSXSignature(files.signature, registryProvider, registryUrl);
    const valid = await verifyOpenVSXPackageSignature(packagePath, key.publicKey, signature);
    return { valid, signatureFormat: 'Open VSX Ed25519 .sigzip' };
  },
});

function safeArchivePath(name, destination) {
  if (typeof name !== 'string' || !name || name.includes('\0')) {
    throw new Error('Extension package contains an invalid archive path.');
  }
  const normalized = name.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[a-z]:/i.test(normalized)) {
    throw new Error('Extension package contains an absolute archive path.');
  }
  const segments = normalized.split('/');
  if (segments.some((segment) => segment === '..' || segment === '.' || /[<>:"|?*]/.test(segment))) {
    throw new Error('Extension package contains a path traversal entry.');
  }
  const outputPath = path.resolve(destination, ...segments);
  const relativePath = path.relative(destination, outputPath);
  if (!relativePath || relativePath === '..' || relativePath.startsWith(`..${path.sep}`) || path.isAbsolute(relativePath)) {
    throw new Error('Extension package contains an unsafe archive path.');
  }
  return outputPath;
}

function extractVsix(zipPath, destination) {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, {
      lazyEntries: true,
      autoClose: true,
      validateEntrySizes: false,
    }, (openError, zipFile) => {
      if (openError || !zipFile) {
        reject(openError || new Error('Could not open extension package.'));
        return;
      }

      let entryCount = 0;
      let expandedBytes = 0;
      let actualExpandedBytes = 0;
      let settled = false;
      const fail = (error) => {
        if (settled) return;
        settled = true;
        zipFile.close();
        reject(error);
      };

      zipFile.on('error', fail);
      zipFile.on('end', () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      });
      zipFile.on('entry', (entry) => {
        if (settled) return;
        entryCount += 1;
        expandedBytes += entry.uncompressedSize || 0;
        if (entryCount > MAX_ARCHIVE_ENTRIES || expandedBytes > MAX_EXPANDED_BYTES) {
          fail(new Error('Extension package exceeds safe extraction limits.'));
          return;
        }

        let outputPath;
        try {
          outputPath = safeArchivePath(entry.fileName, destination);
          const unixMode = (entry.externalFileAttributes >>> 16) & 0xffff;
          const fileType = unixMode & 0xf000;
          if (fileType === 0xa000) {
            throw new Error('Extension packages cannot contain symbolic links.');
          }
          if (fileType && fileType !== 0x8000 && fileType !== 0x4000) {
            throw new Error('Extension packages cannot contain special filesystem entries.');
          }
        } catch (error) {
          fail(error);
          return;
        }

        if (entry.fileName.endsWith('/') || entry.fileName.endsWith('\\')) {
          fs.mkdir(outputPath, { recursive: true })
            .then(() => zipFile.readEntry())
            .catch(fail);
          return;
        }

        zipFile.openReadStream(entry, (streamError, readStream) => {
          if (streamError || !readStream) {
            fail(streamError || new Error('Could not read extension package entry.'));
            return;
          }
          let actualEntryBytes = 0;
          const expansionGuard = new Transform({
            transform(chunk, encoding, callback) {
              actualEntryBytes += chunk.length;
              actualExpandedBytes += chunk.length;
              if (actualExpandedBytes > MAX_EXPANDED_BYTES) {
                callback(new Error('Extension package exceeds safe extraction limits.'));
                return;
              }
              callback(null, chunk);
            },
          });
          fs.mkdir(path.dirname(outputPath), { recursive: true })
            .then(() => pipeline(
              readStream,
              expansionGuard,
              require('fs').createWriteStream(outputPath, { flags: 'wx' }),
            ))
            .then(() => {
              if (actualEntryBytes !== entry.uncompressedSize) {
                throw new Error('Extension archive entry size does not match its header.');
              }
              if (!settled) zipFile.readEntry();
            })
            .catch(fail);
        });
      });
      zipFile.readEntry();
    });
  });
}

function decodeXmlAttribute(value) {
  const decoded = value.replace(/&(#x[0-9a-f]+|#\d+|amp|apos|quot|lt|gt);/gi, (entity, value) => {
    if (value[0] !== '#') {
      return {
        amp: '&',
        apos: "'",
        quot: '"',
        lt: '<',
        gt: '>',
      }[value.toLowerCase()];
    }
    const codePoint = value[1].toLowerCase() === 'x'
      ? Number.parseInt(value.slice(2), 16)
      : Number.parseInt(value.slice(1), 10);
    if (!Number.isInteger(codePoint) || codePoint <= 0 || codePoint > 0x10ffff ||
        (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
      throw new Error('VSIX manifest contains an invalid XML character reference.');
    }
    return String.fromCodePoint(codePoint);
  });
  if (decoded.includes('&')) throw new Error('VSIX manifest contains an unsupported XML entity.');
  return decoded;
}

function parseVsixIdentity(xml) {
  if (xml.length > 2 * 1024 * 1024 || /<!DOCTYPE|<!ENTITY/i.test(xml)) {
    throw new Error('VSIX manifest is oversized or contains a forbidden XML declaration.');
  }
  const sanitizedXml = xml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  const identityElements = [...sanitizedXml.matchAll(/<(?:[A-Za-z_][\w.-]*:)?Identity\b/gi)];
  if (identityElements.length !== 1) {
    throw new Error('VSIX manifest must declare exactly one extension identity.');
  }
  const identityStart = identityElements[0];
  const tagStart = identityStart.index;
  let quote = null;
  let tagEnd = -1;
  for (let index = tagStart; index < sanitizedXml.length; index += 1) {
    const character = sanitizedXml[index];
    if (quote) {
      if (character === quote) quote = null;
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === '>') {
      tagEnd = index;
      break;
    }
  }
  if (tagEnd < 0 || quote) throw new Error('VSIX manifest identity element is malformed.');
  const tag = sanitizedXml.slice(tagStart + identityStart[0].length, tagEnd);
  const attributes = {};
  const attributePattern = /([A-Za-z_][\w.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let remainder = tag;
  let match;
  while ((match = attributePattern.exec(tag))) {
    const key = match[1].toLowerCase();
    if (Object.prototype.hasOwnProperty.call(attributes, key)) {
      throw new Error('VSIX manifest identity has duplicate attributes.');
    }
    attributes[key] = decodeXmlAttribute(match[2] ?? match[3]);
    remainder = remainder.replace(match[0], '');
  }
  if (remainder.replace(/^\s*\/?\s*$/, '').trim()) {
    throw new Error('VSIX manifest identity has malformed attributes.');
  }
  const identity = {
    publisher: attributes.publisher,
    id: attributes.id,
    version: attributes.version,
  };
  if (!identity.publisher || !identity.id || !identity.version) {
    throw new Error('VSIX manifest identity is missing publisher, ID, or version.');
  }
  return identity;
}

async function validateVsixPackage(extractedPath, registryDetails, expectedId) {
  const extensionDirectory = path.join(extractedPath, 'extension');
  const manifestPath = path.join(extensionDirectory, 'package.json');
  const vsixManifestPath = path.join(extractedPath, 'extension.vsixmanifest');
  const [packageManifestStats, vsixManifestStats] = await Promise.all([
    fs.stat(manifestPath),
    fs.stat(vsixManifestPath),
  ]);
  if (packageManifestStats.size > 2 * 1024 * 1024 || vsixManifestStats.size > 2 * 1024 * 1024) {
    throw new Error('VSIX package manifests exceed the 2 MB validation limit.');
  }
  const packageManifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  const vsixIdentity = parseVsixIdentity(await fs.readFile(vsixManifestPath, 'utf8'));
  if (!packageManifest || typeof packageManifest !== 'object' || Array.isArray(packageManifest)) {
    throw new Error('VSIX package.json must contain a JSON object.');
  }
  const manifestId = normalizeExtensionId(`${packageManifest.publisher}.${packageManifest.name}`);
  const vsixId = normalizeExtensionId(`${vsixIdentity.publisher}.${vsixIdentity.id}`);
  if (manifestId !== expectedId || vsixId !== expectedId ||
      packageManifest.version !== registryDetails.version ||
      vsixIdentity.version !== registryDetails.version) {
    throw new Error('VSIX publisher, extension ID, or version does not match the registry metadata.');
  }
  if (typeof packageManifest.engines?.vscode !== 'string' ||
      !packageManifest.engines.vscode.trim() ||
      packageManifest.engines.vscode.length > 256) {
    throw new Error('VSIX package.json must declare a valid engines.vscode range.');
  }
  const registryEngine = registryDetails.engines?.vscode;
  if (typeof registryEngine === 'string' &&
      packageManifest.engines.vscode.trim() !== registryEngine.trim()) {
    throw new Error('VSIX engines.vscode does not match the registry metadata.');
  }
  if (packageManifest.activationEvents !== undefined &&
      (!Array.isArray(packageManifest.activationEvents) ||
       packageManifest.activationEvents.some((event) => typeof event !== 'string' || !event.trim()))) {
    throw new Error('VSIX activationEvents must be an array of non-empty strings.');
  }
  if (packageManifest.extensionDependencies !== undefined &&
      (!Array.isArray(packageManifest.extensionDependencies) ||
       packageManifest.extensionDependencies.some((dependency) => {
         try {
           normalizeExtensionId(dependency);
           return false;
         } catch {
           return true;
         }
       }))) {
    throw new Error('VSIX extensionDependencies must contain valid publisher.extension identifiers.');
  }
  if (packageManifest.contributes !== undefined &&
      (!packageManifest.contributes || typeof packageManifest.contributes !== 'object' ||
       Array.isArray(packageManifest.contributes))) {
    throw new Error('VSIX contributions must be a JSON object.');
  }
  const contributions = packageManifest.contributes || {};
  if (contributions.commands !== undefined &&
      (!Array.isArray(contributions.commands) ||
       contributions.commands.some((item) =>
         !item || typeof item !== 'object' || Array.isArray(item) ||
         typeof item.command !== 'string' || !item.command.trim() ||
         typeof item.title !== 'string' || !item.title.trim()))) {
    throw new Error('VSIX command contributions must declare command IDs and titles.');
  }
  if (contributions.keybindings !== undefined &&
      (!Array.isArray(contributions.keybindings) ||
       contributions.keybindings.some((item) =>
         !item || typeof item !== 'object' || Array.isArray(item) ||
         typeof item.command !== 'string' || !item.command.trim() ||
         typeof item.key !== 'string' || !item.key.trim()))) {
    throw new Error('VSIX keybinding contributions must declare command IDs and key expressions.');
  }
  if (contributions.languages !== undefined &&
      (!Array.isArray(contributions.languages) ||
       contributions.languages.some((item) =>
         !item || typeof item !== 'object' || Array.isArray(item) ||
         typeof item.id !== 'string' || !item.id.trim()))) {
    throw new Error('VSIX language contributions must declare language IDs.');
  }
  if (contributions.grammars !== undefined &&
      (!Array.isArray(contributions.grammars) ||
       contributions.grammars.some((item) =>
         !item || typeof item !== 'object' || Array.isArray(item) ||
         typeof item.scopeName !== 'string' || !item.scopeName.trim() ||
         typeof item.path !== 'string' || !item.path.trim()))) {
    throw new Error('VSIX grammar contributions must declare scope names and file paths.');
  }
  for (const grammar of contributions.grammars || []) {
    const grammarPath = path.resolve(extensionDirectory, grammar.path);
    if (!isPathInside(extensionDirectory, grammarPath) || !(await fs.stat(grammarPath)).isFile()) {
      throw new Error('VSIX grammar contribution points outside the extension or to a missing file.');
    }
  }
  for (const entryPoint of [packageManifest.main, packageManifest.browser].filter(Boolean)) {
    if (typeof entryPoint !== 'string' || entryPoint.includes('\0')) {
      throw new Error('VSIX entry point is invalid.');
    }
    const resolved = path.resolve(extensionDirectory, entryPoint);
    if (!isPathInside(extensionDirectory, resolved)) {
      throw new Error('VSIX entry point is outside the extension directory.');
    }
    const stat = await fs.stat(resolved);
    if (!stat.isFile()) throw new Error('VSIX entry point is not a file.');
  }
  return packageManifest;
}

function compareVersions(left, right) {
  const parse = (value) => {
    const match = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.exec(value || '');
    if (!match) return null;
    const prerelease = match[4] ? match[4].split('.') : [];
    if (prerelease.some((identifier) => /^\d+$/.test(identifier) && identifier.length > 1 && identifier.startsWith('0'))) {
      return null;
    }
    return { numbers: match.slice(1, 4), prerelease };
  };
  const a = parse(left);
  const b = parse(right);
  if (!a || !b) return null;
  for (let index = 0; index < 3; index += 1) {
    if (a.numbers[index] !== b.numbers[index]) {
      if (a.numbers[index].length !== b.numbers[index].length) {
        return a.numbers[index].length > b.numbers[index].length ? 1 : -1;
      }
      return a.numbers[index] > b.numbers[index] ? 1 : -1;
    }
  }
  if (!a.prerelease.length && !b.prerelease.length) return 0;
  if (!a.prerelease.length) return 1;
  if (!b.prerelease.length) return -1;
  for (let index = 0; index < Math.min(a.prerelease.length, b.prerelease.length); index += 1) {
    const leftIdentifier = a.prerelease[index];
    const rightIdentifier = b.prerelease[index];
    if (leftIdentifier === rightIdentifier) continue;
    const leftNumeric = /^\d+$/.test(leftIdentifier);
    const rightNumeric = /^\d+$/.test(rightIdentifier);
    if (leftNumeric && rightNumeric) {
      if (leftIdentifier.length !== rightIdentifier.length) {
        return leftIdentifier.length > rightIdentifier.length ? 1 : -1;
      }
      return leftIdentifier > rightIdentifier ? 1 : -1;
    }
    if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
    return leftIdentifier > rightIdentifier ? 1 : -1;
  }
  if (a.prerelease.length === b.prerelease.length) return 0;
  return a.prerelease.length > b.prerelease.length ? 1 : -1;
}

function registryError(message, code, status) {
  const error = new Error(message);
  error.code = code;
  if (status !== undefined) error.status = status;
  return error;
}

function parseRegistryErrorBody(body) {
  try {
    const payload = JSON.parse(body);
    return typeof payload?.error === 'string'
      ? payload.error
      : typeof payload?.message === 'string'
        ? payload.message
        : '';
  } catch {
    return '';
  }
}

class OpenVSXRegistryProvider {
  constructor({ fetchImpl = global.fetch } = {}) {
    this.fetchImpl = fetchImpl;
  }

  async request(url, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    const requestSignal = options.signal
      ? AbortSignal.any([controller.signal, options.signal])
      : controller.signal;
    try {
      let response;
      try {
        response = await this.fetchImpl(url, {
          ...options,
          method: options.method || 'GET',
          signal: requestSignal,
          headers: { Accept: 'application/json', ...options.headers },
        });
      } catch (error) {
        const message = requestSignal.aborted
          ? 'Registry request timed out or was interrupted.'
          : `Could not connect to the extension registry: ${error.message}`;
        throw registryError(message, 'REGISTRY_NETWORK_ERROR');
      }
      if (!response.ok) {
        const body = await response.text();
        const detail = parseRegistryErrorBody(body);
        const suffix = detail ? ` ${detail}` : '';
        if (response.status === 404) {
          if (/extension (?:version )?not found/i.test(detail)) {
            throw registryError(
              `Extension was not found in the registry (${response.status} ${response.statusText}).${suffix}`,
              'REGISTRY_EXTENSION_NOT_FOUND',
              response.status,
            );
          }
          throw registryError(
            `Registry endpoint was not found (${response.status} ${response.statusText}).${suffix}`,
            'REGISTRY_ENDPOINT_NOT_FOUND',
            response.status,
          );
        }
        if (response.status === 405) {
          throw registryError(
            `Registry rejected the request method (${response.status} ${response.statusText}).${suffix}`,
            'REGISTRY_METHOD_NOT_ALLOWED',
            response.status,
          );
        }
        if (response.status >= 500) {
          throw registryError(
            `Extension registry is unavailable (${response.status} ${response.statusText}).${suffix}`,
            'REGISTRY_UNAVAILABLE',
            response.status,
          );
        }
        throw registryError(
          `Registry request failed (${response.status} ${response.statusText}).${suffix}`,
          'REGISTRY_REQUEST_FAILED',
          response.status,
        );
      }
      if (response.url && !secureHttpsUrl(response.url)) {
        throw registryError('Registry requests cannot redirect away from HTTPS.', 'REGISTRY_INVALID_REDIRECT');
      }
      return response;
    } finally {
      clearTimeout(timeout);
    }
  }

  async search(query, registry, offset = 0, size = 30, { sortBy = 'relevance', category } = {}) {
    if (!['relevance', 'downloadCount', 'timestamp', 'averageRating'].includes(sortBy)) {
      throw new TypeError('Unsupported extension registry sort order.');
    }
    const base = normalizeRegistryUrl(registry);
    const url = new URL(`${base}/-/search`);
    if (query.trim()) url.searchParams.set('query', query.trim());
    if (typeof category === 'string' && category.trim()) {
      if (category.length > 100) throw new TypeError('Extension category must be 100 characters or fewer.');
      url.searchParams.set('category', category.trim());
    }
    url.searchParams.set('size', String(Math.min(Math.max(size, 1), 50)));
    url.searchParams.set('offset', String(Math.max(offset, 0)));
    url.searchParams.set('sortBy', sortBy);
    const response = await this.request(url.toString());
    const payload = await response.json();
    return {
      totalSize: Number(payload.totalSize) || 0,
      extensions: Array.isArray(payload.extensions)
        ? payload.extensions.map((extension) => this.mapExtension(extension))
        : [],
    };
  }

  async getLatest(namespace, name, registry) {
    const base = normalizeRegistryUrl(registry);
    const response = await this.request(
      `${base}/${encodeURIComponent(namespace)}/${encodeURIComponent(name)}/latest`,
    );
    let extension;
    try {
      extension = await response.json();
    } catch (error) {
      throw registryError(`Registry returned invalid extension metadata: ${error.message}`, 'REGISTRY_INVALID_RESPONSE');
    }
    if (!extension || typeof extension !== 'object' || Array.isArray(extension) ||
        typeof extension.namespace !== 'string' || typeof extension.name !== 'string' ||
        typeof extension.version !== 'string' ||
        extension.namespace.toLowerCase() !== namespace.toLowerCase() ||
        extension.name.toLowerCase() !== name.toLowerCase() ||
        compareVersions(extension.version, extension.version) !== 0 ||
        (extension.files !== undefined && (!extension.files || typeof extension.files !== 'object' || Array.isArray(extension.files)))) {
      throw registryError('Registry returned invalid extension metadata.', 'REGISTRY_INVALID_RESPONSE');
    }
    return extension;
  }

  async getPlatformVersion(namespace, name, targetPlatform, version, registry) {
    const base = normalizeRegistryUrl(registry);
    const response = await this.request(
      `${base}/${encodeURIComponent(namespace)}/${encodeURIComponent(name)}/${encodeURIComponent(targetPlatform)}/${encodeURIComponent(version)}`,
    );
    let extension;
    try {
      extension = await response.json();
    } catch (error) {
      throw registryError(`Registry returned invalid platform-specific metadata: ${error.message}`, 'REGISTRY_INVALID_RESPONSE');
    }
    if (!extension || typeof extension !== 'object' || Array.isArray(extension) ||
        typeof extension.namespace !== 'string' || typeof extension.name !== 'string' ||
        extension.namespace.toLowerCase() !== namespace.toLowerCase() ||
        extension.name.toLowerCase() !== name.toLowerCase() ||
        extension.version !== version || extension.targetPlatform !== targetPlatform ||
        !extension.files || typeof extension.files !== 'object' || Array.isArray(extension.files)) {
      throw registryError('Registry returned invalid platform-specific metadata.', 'REGISTRY_INVALID_RESPONSE');
    }
    return extension;
  }

  mapExtension(extension) {
    return {
      id: `${extension.namespace}.${extension.name}`.toLowerCase(),
      namespace: extension.namespace,
      name: extension.name,
      displayName: extension.displayName || extension.name,
      publisher: extension.namespace,
      description: extension.description || '',
      version: extension.version || '',
      iconUrl: secureHttpsUrl(extension.files?.icon),
      downloadCount: Number.isFinite(extension.downloadCount) ? extension.downloadCount : null,
      rating: Number.isFinite(extension.averageRating) ? extension.averageRating : null,
      ratingCount: Number.isFinite(extension.ratingCount) ? extension.ratingCount : null,
      categories: Array.isArray(extension.categories) ? extension.categories : [],
      tags: Array.isArray(extension.tags) ? extension.tags : [],
      updatedAt: typeof extension.timestamp === 'string' ? extension.timestamp : null,
      verifiedPublisher: typeof extension.verifiedPublisher === 'boolean'
        ? extension.verifiedPublisher
        : typeof extension.publisher?.verified === 'boolean'
          ? extension.publisher.verified
          : null,
      approvalStatus: ['pending', 'approved', 'rejected'].includes(extension.approvalStatus)
        ? extension.approvalStatus
        : null,
      featured: extension.featured === true,
      packageSizeBytes: Number.isSafeInteger(extension.files?.size) && extension.files.size >= 0
        ? extension.files.size
        : null,
      c2xApiVersion: typeof extension.c2xApiVersion === 'string' ? extension.c2xApiVersion : null,
      classification: getExtensionCompatibility(
        extension.engines?.vscode,
        extension.c2xApiVersion,
        extension.extensionType,
        extension.files,
        extension.downloads,
      ).classification,
      screenshots: Array.isArray(extension.screenshots)
        ? extension.screenshots
          .map((screenshot) => secureHttpsUrl(typeof screenshot === 'string' ? screenshot : screenshot?.url))
          .filter((url) => url !== null)
        : [],
      engines: extension.engines || {},
      packageSourceAvailable: hasVsixDownload(extension.files, extension.downloads),
      downloadAvailable: Boolean(secureHttpsUrl(extension.files?.download) &&
        hasVsixDownload(extension.files, extension.downloads)),
      dependencies: Array.isArray(extension.extensionDependencies) ? extension.extensionDependencies : [],
      homepage: secureHttpsUrl(extension.homepage || extension.repository),
      repository: secureHttpsUrl(extension.repository),
      documentation: secureHttpsUrl(extension.documentation || extension.homepage),
      support: secureHttpsUrl(extension.bugs?.url || extension.support),
      registry: 'Open VSX',
    };
  }
}

class ExtensionService {
  constructor({
    app,
    store,
    registryProvider = new OpenVSXRegistryProvider(),
    diskSpaceProvider = getAvailableDiskSpace,
    signatureAdapters = signatureAdapterRegistry,
  }) {
    this.app = app;
    this.store = store;
    this.registryProvider = registryProvider;
    this.diskSpaceProvider = diskSpaceProvider;
    this.signatureAdapters = signatureAdapters;
    this.installLocks = new Set();
    this.installControllers = new Map();
    this.installTransactions = new Map();
    this.downloadLocks = new Set();
  }

  get maxPackageSizeMB() {
    return validateMaximumPackageSizeMB(
      this.store.get('maxPackageSizeMB', DEFAULT_MAX_PACKAGE_SIZE_MB),
    );
  }

  setMaximumPackageSizeMB(value) {
    const maximum = validateMaximumPackageSizeMB(value);
    this.store.set('maxPackageSizeMB', maximum);
    return maximum;
  }

  cancelInstall(id) {
    const extensionId = normalizeExtensionId(id);
    const controller = this.installControllers.get(extensionId);
    if (!controller) return false;
    controller.abort();
    return true;
  }

  getSignatureTrust() {
    const trust = this.store.get('signatureTrust', { trusted: {}, revoked: {} });
    if (!trust || typeof trust !== 'object' || Array.isArray(trust) ||
        !trust.trusted || typeof trust.trusted !== 'object' ||
        Array.isArray(trust.trusted) ||
        !trust.revoked || typeof trust.revoked !== 'object' ||
        Array.isArray(trust.revoked)) {
      throw new Error('Stored registry signing-key trust policy is invalid.');
    }
    for (const [identity, record] of Object.entries(trust.trusted)) {
      if (!this.isStoredSignatureKeyRecordValid(identity, record) || trust.revoked[identity]) {
        throw new Error('Stored registry signing-key approval is invalid.');
      }
    }
    for (const [identity, record] of Object.entries(trust.revoked)) {
      if (!this.isStoredSignatureKeyRecordValid(identity, record)) {
        throw new Error('Stored registry signing-key revocation is invalid.');
      }
    }
    return trust;
  }

  isStoredSignatureKeyRecordValid(identity, record) {
    if (!record || typeof record !== 'object' ||
        typeof record.registryOrigin !== 'string' ||
        typeof record.keyId !== 'string' ||
        !OPENVSX_KEY_ID_PATTERN.test(record.keyId) ||
        typeof record.fingerprint !== 'string' ||
        !/^[a-f0-9]{64}$/i.test(record.fingerprint)) {
      return false;
    }
    try {
      const origin = new URL(record.registryOrigin);
      return origin.protocol === 'https:' &&
        origin.origin === record.registryOrigin &&
        identity === this.signatureKeyIdentity(record);
    } catch {
      return false;
    }
  }

  signatureKeyIdentity(key) {
    return `${key.registryOrigin}|${key.keyId}|${key.fingerprint}`;
  }

  getSignatureKeyStatus(key) {
    const trust = this.getSignatureTrust();
    const identity = this.signatureKeyIdentity(key);
    const revoked = trust.revoked[identity];
    if (revoked) {
      if (revoked.registryOrigin !== key.registryOrigin ||
          revoked.keyId !== key.keyId ||
          revoked.fingerprint !== key.fingerprint) {
        throw new Error('Stored registry signing-key revocation record is invalid.');
      }
      return { status: 'revoked', revokedAt: revoked.revokedAt };
    }
    const trusted = trust.trusted[identity];
    if (!trusted) return { status: 'untrusted' };
    if (trusted.registryOrigin !== key.registryOrigin ||
        trusted.keyId !== key.keyId ||
        trusted.fingerprint !== key.fingerprint) {
      throw new Error('Stored registry signing-key approval is invalid.');
    }
    const expiresAt = Date.parse(trusted.expiresAt);
    if (!Number.isFinite(expiresAt)) throw new Error('Stored registry signing-key approval has an invalid expiry.');
    if (expiresAt <= Date.now()) {
      return { status: 'expired', expiresAt: trusted.expiresAt };
    }
    return { status: 'trusted', expiresAt: trusted.expiresAt, trustedAt: trusted.trustedAt };
  }

  listKnownSigningKeys(registryOrigin) {
    const trust = this.getSignatureTrust();
    const records = [];
    for (const [identity, record] of Object.entries(trust.trusted)) {
      if (record?.registryOrigin !== registryOrigin) continue;
      const expiry = Date.parse(record.expiresAt);
      if (!Number.isFinite(expiry)) throw new Error('Stored registry signing-key approval has an invalid expiry.');
      records.push({
        keyId: record.keyId,
        fingerprint: record.fingerprint,
        status: expiry <= Date.now() ? 'expired' : 'trusted',
        expiresAt: record.expiresAt,
      });
    }
    for (const [identity, record] of Object.entries(trust.revoked)) {
      if (record?.registryOrigin !== registryOrigin) continue;
      records.push({
        keyId: record.keyId,
        fingerprint: record.fingerprint,
        status: 'revoked',
        expiresAt: null,
      });
    }
    return records;
  }

  async resolveSignatureKey(files) {
    const adapter = this.signatureAdapters.resolve(files);
    if (!adapter) return null;
    const key = await adapter.loadKey(this.registryProvider, files.publicKey, this.registry);
    return { adapter, key, ...this.getSignatureKeyStatus(key) };
  }

  async signatureInfo(details) {
    if (!details.files?.signature && !details.files?.publicKey) {
      return { status: 'unsigned', message: 'Registry did not provide a package signature.' };
    }
    try {
      const signatureKey = await this.resolveSignatureKey(details.files);
      if (!signatureKey) return { status: 'unsigned', message: 'Registry did not provide a package signature.' };
      return {
        status: signatureKey.status,
        format: signatureKey.adapter.id,
        keyId: signatureKey.key.keyId,
        fingerprint: signatureKey.key.fingerprint,
        registry: signatureKey.key.registryOrigin,
        expiresAt: signatureKey.expiresAt || null,
        knownKeys: this.listKnownSigningKeys(signatureKey.key.registryOrigin),
        message: signatureKey.status === 'trusted'
          ? 'Registry signing key is trusted on this device.'
          : signatureKey.status === 'revoked'
            ? 'Registry signing key was revoked by this device administrator.'
            : signatureKey.status === 'expired'
              ? 'Local approval for this registry signing key has expired.'
              : 'Registry signing key needs explicit local trust on this device.',
      };
    } catch (error) {
      return {
        status: error.message.startsWith('Unsupported signature format:') ? 'unsupported' : 'unavailable',
        message: error.message,
      };
    }
  }

  async getVersionDetails(extensionId) {
    const separator = extensionId.indexOf('.');
    if (separator <= 0 || separator === extensionId.length - 1) {
      throw new TypeError('Extension identifier must use publisher.name format.');
    }
    const details = await this.registryProvider.getLatest(
      extensionId.slice(0, separator),
      extensionId.slice(separator + 1),
      this.registry,
    );
    if (`${details.namespace}.${details.name}`.toLowerCase() !== extensionId) {
      throw new Error('Registry metadata publisher identity does not match the requested extension.');
    }
    const targetPlatform = getOpenVSXTargetPlatform();
    if (targetPlatform && details.downloads?.[targetPlatform] &&
        details.targetPlatform !== targetPlatform &&
        typeof this.registryProvider.getPlatformVersion === 'function') {
      return this.registryProvider.getPlatformVersion(
        details.namespace,
        details.name,
        targetPlatform,
        details.version,
        this.registry,
      );
    }
    return details;
  }

  async trustSigningKey(id, expectedFingerprint) {
    const extensionId = normalizeExtensionId(id);
    const details = await this.getVersionDetails(extensionId);
    const signatureKey = await this.resolveSignatureKey(details.files);
    if (!signatureKey) throw new Error('This registry did not provide a signing key to trust.');
    const { key } = signatureKey;
    if (key.fingerprint !== expectedFingerprint) {
      throw new Error('Registry signing key changed while approving it. Review the new fingerprint before trusting.');
    }
    const trust = this.getSignatureTrust();
    const identity = this.signatureKeyIdentity(key);
    if (trust.revoked[identity]) {
      throw new Error('This registry signing key was revoked by the administrator and cannot be trusted again.');
    }
    const trustedAt = new Date();
    const expiresAt = new Date(trustedAt.getTime() + SIGNATURE_TRUST_DAYS * 24 * 60 * 60 * 1000).toISOString();
    trust.trusted[identity] = {
      registryOrigin: key.registryOrigin,
      keyId: key.keyId,
      fingerprint: key.fingerprint,
      trustedAt: trustedAt.toISOString(),
      expiresAt,
    };
    this.store.set('signatureTrust', trust);
    return {
      status: 'trusted',
      keyId: key.keyId,
      fingerprint: key.fingerprint,
      expiresAt,
      trustDurationDays: SIGNATURE_TRUST_DAYS,
    };
  }

  async revokeSigningKey(id, expectedFingerprint) {
    const extensionId = normalizeExtensionId(id);
    const trust = this.getSignatureTrust();
    const registryOrigin = new URL(this.registry).origin;
    let identity = Object.entries(trust.trusted)
      .find(([, record]) => record?.registryOrigin === registryOrigin &&
        record.fingerprint === expectedFingerprint)?.[0];
    let keyRecord;
    if (identity) {
      keyRecord = trust.trusted[identity];
    } else {
      const details = await this.getVersionDetails(extensionId);
      const signatureKey = await this.resolveSignatureKey(details.files);
      if (!signatureKey) throw new Error('This registry did not provide a signing key to revoke.');
      const { key } = signatureKey;
      if (key.fingerprint !== expectedFingerprint) {
        throw new Error('Registry signing key changed; refusing to revoke a different key.');
      }
      identity = this.signatureKeyIdentity(key);
      keyRecord = {
        registryOrigin: key.registryOrigin,
        keyId: key.keyId,
        fingerprint: key.fingerprint,
      };
    }
    delete trust.trusted[identity];
    trust.revoked[identity] = {
      registryOrigin: keyRecord.registryOrigin,
      keyId: keyRecord.keyId,
      fingerprint: keyRecord.fingerprint,
      revokedAt: new Date().toISOString(),
    };
    this.store.set('signatureTrust', trust);
    return { status: 'revoked', keyId: keyRecord.keyId, fingerprint: keyRecord.fingerprint };
  }

  async verifyPackageSignature(details, packagePath, progress = () => {}, signatureKey) {
    const resolvedKey = signatureKey || await this.requireTrustedSigningKey(details.files);
    const { status, key, adapter } = resolvedKey;
    if (status !== 'trusted') {
      const error = new Error(
        status === 'revoked'
          ? `Registry signing key ${key.keyId} is revoked on this device; package verification was blocked.`
          : status === 'expired'
            ? `Registry signing-key approval expired on ${resolvedKey.expiresAt}; approve the key again to continue.`
            : `Untrusted registry signing key ${key.keyId} (SHA-256 ${key.fingerprint}). Review and explicitly trust this key before installing.`,
      );
      error.code = status === 'untrusted' || status === 'expired'
        ? 'SIGNATURE_KEY_UNTRUSTED'
        : 'SIGNATURE_KEY_REVOKED';
      error.signingKey = {
        registry: key.registryOrigin,
        keyId: key.keyId,
        fingerprint: key.fingerprint,
        status,
        expiresAt: resolvedKey.expiresAt || null,
      };
      throw error;
    }
    progress({ phase: 'verifying-signature', signatureFormat: adapter.id });
    const result = await adapter.verify(
      this.registryProvider,
      details.files,
      packagePath,
      key,
      this.registry,
    );
    if (!result.valid) throw new Error('Open VSX Ed25519 signature verification failed; package may be tampered with.');
    return {
      status: 'verified',
      signatureFormat: result.signatureFormat,
      keyId: key.keyId,
      keyFingerprint: key.fingerprint,
      verification: 'registry-signature',
    };
  }

  async requireTrustedSigningKey(files) {
    if (!files?.signature || !files?.publicKey) {
      throw new Error('Registry did not provide both a package signature and public key; installation was blocked.');
    }
    const signatureKey = await this.resolveSignatureKey(files);
    if (!signatureKey) throw new Error('Registry did not provide a supported package signature; installation was blocked.');
    if (signatureKey.status !== 'trusted') {
      const { key } = signatureKey;
      const error = new Error(
        signatureKey.status === 'revoked'
          ? `Registry signing key ${key.keyId} is revoked on this device; package verification was blocked.`
          : signatureKey.status === 'expired'
            ? `Registry signing-key approval expired on ${signatureKey.expiresAt}; approve the key again to continue.`
            : `Untrusted registry signing key ${key.keyId} (SHA-256 ${key.fingerprint}). Review and explicitly trust this key before downloading.`,
      );
      error.code = signatureKey.status === 'revoked'
        ? 'SIGNATURE_KEY_REVOKED'
        : 'SIGNATURE_KEY_UNTRUSTED';
      error.signingKey = {
        registry: key.registryOrigin,
        keyId: key.keyId,
        fingerprint: key.fingerprint,
        status: signatureKey.status,
        expiresAt: signatureKey.expiresAt || null,
      };
      throw error;
    }
    return signatureKey;
  }

  get registry() {
    return normalizeRegistryUrl(this.store.get('registryUrl', DEFAULT_REGISTRY));
  }

  get extensionsDirectory() {
    return path.join(this.app.getPath('userData'), 'extensions');
  }

  get downloadsDirectory() {
    return path.join(this.extensionsDirectory, 'downloads');
  }

  async search({ query = '', offset = 0, size = 30, sortBy = 'relevance', category } = {}) {
    if (typeof query !== 'string' || query.length > 200) {
      throw new TypeError('Search query must be 200 characters or fewer.');
    }
    return this.registryProvider.search(query, this.registry, offset, size, { sortBy, category });
  }

  async getDetails(id) {
    const extensionId = normalizeExtensionId(id);
    const separator = extensionId.indexOf('.');
    if (separator <= 0 || separator === extensionId.length - 1) {
      throw new TypeError('Extension identifier must use publisher.name format.');
    }
    const details = await this.getVersionDetails(extensionId);
    const extension = this.registryProvider.mapExtension(details);
    let readme = '';
    let changelog = '';
    for (const [field, label, assign] of [
      [details.files?.readme, 'Extension README', (text) => { readme = text; }],
      [details.files?.changelog, 'Extension changelog', (text) => { changelog = text; }],
    ]) {
      if (!field) continue;
      const fileUrl = secureHttpsUrl(field);
      if (!fileUrl) continue;
      const response = await this.registryProvider.request(fileUrl, {
        headers: { Accept: 'text/plain, text/markdown, */*' },
      });
      assign(await readLimitedText(response, MAX_README_BYTES, label));
    }
    const downloadedPackages = this.store.get('downloadedPackages', {});
    if (!downloadedPackages || typeof downloadedPackages !== 'object' || Array.isArray(downloadedPackages)) {
      throw new Error('Stored downloaded extension package records are invalid.');
    }
    const downloaded = downloadedPackages[extensionId];
    let downloadedVersion = null;
    if (downloaded?.version === details.version && typeof downloaded.integrity === 'string') {
      try {
        const downloadedPath = this.downloadedPackagePath(extensionId, details.version);
        const stat = await fs.lstat(downloadedPath);
        if (stat.isFile() && !stat.isSymbolicLink() &&
            await this.hashFile(downloadedPath) === downloaded.integrity) {
          downloadedVersion = details.version;
        }
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
    const signature = await this.signatureInfo(details);
    const downloadEligibility = getVsixDownloadEligibility({
      files: details.files,
      downloads: details.downloads,
      signatureStatus: signature.status,
      signatureMessage: signature.message,
      approvalStatus: details.approvalStatus,
    });
    return {
      ...extension,
      readme,
      changelog,
      changelogUrl: details.files?.changelog || null,
      licenseUrl: details.files?.license || null,
      sha256Available: downloadEligibility.checksumAvailable,
      downloadAvailable: downloadEligibility.sourceAvailable,
      downloadedVersion,
      downloadEligibility,
      signature,
      compatibility: getExtensionCompatibility(
        details.engines?.vscode,
        details.c2xApiVersion,
        details.extensionType,
        details.files,
        details.downloads,
      ),
    };
  }

  downloadedPackagePath(extensionId, version) {
    if (compareVersions(version, version) !== 0) {
      throw new TypeError('Extension package version is invalid.');
    }
    const fileName = `${extensionId}-${version}.vsix`;
    const packagePath = path.resolve(this.downloadsDirectory, fileName);
    if (!isPathInside(this.downloadsDirectory, packagePath)) {
      throw new Error('Extension download path is invalid.');
    }
    return packagePath;
  }

  async downloadVsix(id, options = {}, reportProgress = () => {}) {
    const extensionId = normalizeExtensionId(id);
    if (this.downloadLocks.has(extensionId)) throw new Error('This extension is already being downloaded.');
    this.downloadLocks.add(extensionId);
    const downloadedPackages = this.store.get('downloadedPackages', {});
    if (!downloadedPackages || typeof downloadedPackages !== 'object' || Array.isArray(downloadedPackages)) {
      this.downloadLocks.delete(extensionId);
      throw new Error('Stored downloaded extension package records are invalid.');
    }
    const workDirectory = path.join(this.downloadsDirectory, `.download-${crypto.randomUUID()}`);
    const packagePath = path.join(workDirectory, 'extension.vsix');
    const extractedPath = path.join(workDirectory, 'extracted');
    let backupPath = null;
    let finalPath = null;
    const progress = (update) => reportProgress({ id: extensionId, ...update });

    try {
      if (options?.maximumPackageSizeMB !== undefined) {
        this.setMaximumPackageSizeMB(options.maximumPackageSizeMB);
      }
      const details = await this.getVersionDetails(extensionId);
      if (!hasVsixDownload(details.files, details.downloads)) {
        throw registryError(
          'Download blocked: registry metadata does not identify a VSIX package.',
          'EXTENSION_PACKAGE_UNSUPPORTED',
        );
      }
      if (details.approvalStatus && details.approvalStatus !== 'approved') {
        throw registryError(
          `Download blocked: registry release approval is ${details.approvalStatus}.`,
          'REGISTRY_RELEASE_NOT_APPROVED',
        );
      }
      if (!details.files?.download) throw new Error('Registry did not provide an extension package.');
      const downloadUrl = secureHttpsUrl(details.files.download);
      if (!downloadUrl) throw new Error('Extension package URL must use HTTPS.');
      if (!/\.vsix$/i.test(new URL(downloadUrl).pathname)) {
        throw new Error('Registry package URL does not identify a VSIX file.');
      }
      const signatureKey = await this.requireTrustedSigningKey(details.files);
      const expectedHash = await this.getExpectedHash(details.files.sha256);
      const maximumBytes = this.maxPackageSizeMB * BYTES_PER_MEGABYTE;

      await fs.mkdir(this.extensionsDirectory, { recursive: true });
      const extensionDirectoryStat = await fs.lstat(this.extensionsDirectory);
      if (!extensionDirectoryStat.isDirectory() || extensionDirectoryStat.isSymbolicLink()) {
        throw new Error('Extension storage root must be a real directory.');
      }
      await fs.mkdir(this.downloadsDirectory, { recursive: true });
      const downloadsDirectoryStat = await fs.lstat(this.downloadsDirectory);
      if (!downloadsDirectoryStat.isDirectory() || downloadsDirectoryStat.isSymbolicLink()) {
        throw new Error('VSIX download storage must be a real directory.');
      }
      await fs.mkdir(workDirectory, { recursive: true });
      progress({ phase: 'downloading', bytesDownloaded: 0 });
      await downloadPackage({
        registryProvider: this.registryProvider,
        url: downloadUrl,
        destination: packagePath,
        maximumBytes,
        reportProgress: progress,
        diskSpace: this.diskSpaceProvider,
      });
      progress({ phase: 'verifying' });
      const actualHash = await this.hashFile(packagePath);
      if (actualHash !== expectedHash) {
        throw new Error('VSIX SHA-256 integrity check failed; the downloaded package was rejected.');
      }
      const signatureVerification = await this.verifyPackageSignature(
        details,
        packagePath,
        progress,
        signatureKey,
      );
      progress({ phase: 'extracting' });
      await fs.mkdir(extractedPath, { recursive: true });
      await extractVsix(packagePath, extractedPath);
      const packageManifest = await validateVsixPackage(extractedPath, details, extensionId);

      finalPath = this.downloadedPackagePath(extensionId, details.version);
      await fs.mkdir(path.dirname(finalPath), { recursive: true });
      try {
        const existing = await fs.lstat(finalPath);
        if (!existing.isFile() || existing.isSymbolicLink()) {
          throw new Error('Refusing to replace a non-file at the extension download path.');
        }
        backupPath = `${finalPath}.backup-${crypto.randomUUID()}`;
        await fs.rename(finalPath, backupPath);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      try {
        await fs.rename(packagePath, finalPath);
      } catch (error) {
        if (backupPath) {
          await fs.rename(backupPath, finalPath);
          backupPath = null;
        }
        throw error;
      }
      const downloadedAt = new Date().toISOString();
      const record = {
        version: details.version,
        integrity: actualHash,
        downloadedAt,
        signatureVerification,
      };
      try {
        this.store.set('downloadedPackages', { ...downloadedPackages, [extensionId]: record });
      } catch (error) {
        await fs.rm(finalPath, { force: true });
        if (backupPath) {
          await fs.rename(backupPath, finalPath);
          backupPath = null;
        }
        throw error;
      }
      if (backupPath) {
        await fs.rm(backupPath, { force: true });
        backupPath = null;
      }
      progress({ phase: 'complete' });
      return {
        id: extensionId,
        version: details.version,
        integrity: actualHash,
        downloadedAt,
        path: finalPath,
        displayName: packageManifest.displayName || packageManifest.name,
        signatureVerification,
      };
    } catch (error) {
      progress({ phase: 'error', error: error.message });
      throw error;
    } finally {
      if (backupPath) {
        try {
          await fs.rename(backupPath, finalPath);
        } catch (restoreError) {
          console.error(`[Extensions] Failed to restore downloaded VSIX ${extensionId}:`, restoreError);
        }
      }
      await fs.rm(workDirectory, { recursive: true, force: true });
      this.downloadLocks.delete(extensionId);
    }
  }

  listInstalled() {
    const installed = this.store.get('installed', {});
    if (!installed || typeof installed !== 'object' || Array.isArray(installed)) {
      throw new Error('Stored extension records are invalid.');
    }
    const records = Object.values(installed);
    if (records.some((record) => !record || typeof record !== 'object' || typeof record.id !== 'string')) {
      throw new Error('Stored extension records contain invalid entries.');
    }
    return records.sort((a, b) => String(a.displayName || a.id).localeCompare(String(b.displayName || b.id)));
  }

  getInstalledRecord(id) {
    const installed = this.store.get('installed', {});
    return installed && typeof installed === 'object' && !Array.isArray(installed)
      ? installed[id] || null
      : null;
  }

  setInstalledRecord(id, record) {
    const installed = this.store.get('installed', {});
    if (!installed || typeof installed !== 'object' || Array.isArray(installed)) {
      throw new Error('Stored extension records are invalid.');
    }
    this.store.set('installed', { ...installed, [id]: record });
  }

  deleteInstalledRecord(id) {
    const installed = this.store.get('installed', {});
    if (!installed || typeof installed !== 'object' || Array.isArray(installed)) {
      throw new Error('Stored extension records are invalid.');
    }
    const next = { ...installed };
    delete next[id];
    this.store.set('installed', next);
  }

  async getUpdates() {
    const updates = [];
    for (const installed of this.listInstalled()) {
      if (!installed.native || installed.development === true || installed.integrity === 'bundled') continue;
      const separator = installed.id.indexOf('.');
      if (separator <= 0) continue;
      try {
        const latest = await this.registryProvider.getLatest(
          installed.id.slice(0, separator),
          installed.id.slice(separator + 1),
          this.registry,
        );
        const comparison = compareVersions(latest.version, installed.version);
        if (comparison === null) {
          throw registryError('Installed extension has an invalid semantic version.', 'REGISTRY_INVALID_RESPONSE');
        }
        if (comparison === 1) {
          updates.push({
            id: installed.id,
            currentVersion: installed.version,
            availableVersion: latest.version,
            releaseNotesUrl: latest.files?.changelog || null,
          });
        }
      } catch (error) {
        const wrapped = new Error(`Could not check for updates to ${installed.id}: ${error.message}`, { cause: error });
        if (error.code) wrapped.code = error.code;
        if (error.status !== undefined) wrapped.status = error.status;
        throw wrapped;
      }
    }
    return updates;
  }

  async getRecommendations(workspacePath) {
    if (!workspacePath) return [];
    const workspaceRoot = await fs.realpath(path.resolve(workspacePath));
    const recommendationsPath = path.join(workspaceRoot, '.vscode', 'extensions.json');
    let resolvedRecommendationsPath;
    try {
      resolvedRecommendationsPath = await fs.realpath(recommendationsPath);
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
    const relativePath = path.relative(workspaceRoot, resolvedRecommendationsPath);
    if (relativePath === '..' || relativePath.startsWith(`..${path.sep}`) || path.isAbsolute(relativePath)) {
      throw new Error('Workspace recommendations must be inside the workspace.');
    }
    const stats = await fs.stat(resolvedRecommendationsPath);
    if (stats.size > 1024 * 1024) throw new Error('Workspace extension recommendations file is too large.');
    const configuration = JSON.parse(await fs.readFile(resolvedRecommendationsPath, 'utf8'));
    if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)) {
      throw new Error('Workspace extension recommendations must be a JSON object.');
    }
    const recommendations = Array.isArray(configuration.recommendations)
      ? configuration.recommendations.slice(0, 100)
      : [];
    const unwanted = new Set(
      Array.isArray(configuration.unwantedRecommendations)
        ? configuration.unwantedRecommendations.map((id) => String(id).toLowerCase())
        : [],
    );
    const ids = [...new Set(recommendations
      .filter((id) => typeof id === 'string')
      .map((id) => normalizeExtensionId(id))
      .filter((id) => !unwanted.has(id)))];
    return Promise.all(ids.map(async (id) => {
      const separator = id.indexOf('.');
      if (separator <= 0) throw new TypeError(`Invalid workspace extension recommendation: ${id}`);
      const details = await this.registryProvider.getLatest(
        id.slice(0, separator),
        id.slice(separator + 1),
        this.registry,
      );
      return this.registryProvider.mapExtension(details);
    }));
  }

  async install(id, options = {}, reportProgress = () => {}) {
    const extensionId = normalizeExtensionId(id);
    if (this.installLocks.has(extensionId)) throw new Error('This extension is already being installed.');
    this.installLocks.add(extensionId);
    const controller = new AbortController();
    this.installControllers.set(extensionId, controller);
    const workDirectory = path.join(this.extensionsDirectory, `.install-${crypto.randomUUID()}`);
    const packagePath = path.join(workDirectory, 'extension.vsix');
    const extractedPath = path.join(workDirectory, 'extracted');
    const finalPath = path.join(this.extensionsDirectory, extensionId);
    const backupPath = `${finalPath}.backup`;

    try {
      if (options?.maximumPackageSizeMB !== undefined) {
        this.setMaximumPackageSizeMB(options.maximumPackageSizeMB);
      }
      const maximumBytes = this.maxPackageSizeMB * BYTES_PER_MEGABYTE;
      const separator = extensionId.indexOf('.');
      if (separator <= 0) throw new TypeError('Extension identifier must use publisher.name format.');
      const details = await this.getVersionDetails(extensionId);
      const compatibility = getExtensionCompatibility(
        details.engines?.vscode,
        details.c2xApiVersion,
        details.extensionType,
      );
      if (compatibility.classification !== 'native-c2x' ||
          compatibility.status === 'Unsupported') {
        throw registryError(
          `Installation blocked: ${compatibility.c2x}`,
          compatibility.classification === 'vscode-only'
            ? 'CODE_OSS_RUNTIME_UNAVAILABLE'
            : 'EXTENSION_UNSUPPORTED',
        );
      }
      if ((details.c2xApiVersion && details.approvalStatus !== 'approved') ||
          (details.approvalStatus !== undefined && details.approvalStatus !== 'approved')) {
        throw registryError(
          `Registry release approval is ${String(details.approvalStatus || 'missing')}; package download was blocked.`,
          'REGISTRY_RELEASE_NOT_APPROVED',
        );
      }
      if (!details.files?.download) throw new Error('Registry did not provide an extension package.');
      const downloadUrl = secureHttpsUrl(details.files.download);
      if (!downloadUrl) throw new Error('Extension package URL must use HTTPS.');
      const signatureKey = await this.requireTrustedSigningKey(details.files);
      const expectedHash = await this.getExpectedHash(details.files.sha256);

      await fs.mkdir(workDirectory, { recursive: true });
      const progress = (update) => reportProgress({ id: extensionId, ...update });
      progress({ phase: 'downloading', bytesDownloaded: 0 });
      await downloadPackage({
        registryProvider: this.registryProvider,
        url: downloadUrl,
        destination: packagePath,
        maximumBytes,
        reportProgress: progress,
        signal: controller.signal,
        diskSpace: this.diskSpaceProvider,
      });
      progress({ phase: 'verifying' });
      const actualHash = await this.hashFile(packagePath);
      if (actualHash !== expectedHash) throw new Error('Extension package SHA-256 integrity check failed.');
      const signatureVerification = await this.verifyPackageSignature(
        details,
        packagePath,
        progress,
        signatureKey,
      );

      progress({ phase: 'extracting' });
      await fs.mkdir(extractedPath, { recursive: true });
      await extractVsix(packagePath, extractedPath);
      const extensionDirectory = path.join(extractedPath, 'extension');
      const nativeManifestPath = path.join(extensionDirectory, NATIVE_MANIFEST_FILE);
      let nativeManifest;
      try {
        await fs.access(nativeManifestPath);
        nativeManifest = validateNativeExtensionManifest(
          JSON.parse(await fs.readFile(nativeManifestPath, 'utf8')),
        );
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }

      let manifest;
      if (nativeManifest) {
        if (nativeManifest.id !== extensionId || nativeManifest.version !== details.version) {
          throw new Error('C2X extension manifest identity or version does not match the registry metadata.');
        }
        const entryPath = path.resolve(extensionDirectory, nativeManifest.main);
        const relativeEntryPath = path.relative(extensionDirectory, entryPath);
        if (!relativeEntryPath || relativeEntryPath.startsWith('..') || path.isAbsolute(relativeEntryPath)) {
          throw new Error('C2X extension entry point is outside the package directory.');
        }
        await fs.access(entryPath);
        const missingDependencies = nativeManifest.dependencies.filter((dependency) => {
          const record = this.getInstalledRecord(dependency);
          return !record || !record.enabled || !record.native;
        });
        if (missingDependencies.length) {
          throw new Error(`Missing enabled C2X extension dependencies: ${missingDependencies.join(', ')}.`);
        }
        manifest = nativeManifest;
      } else {
        const manifestPath = path.join(extensionDirectory, 'package.json');
        const manifestContent = await fs.readFile(manifestPath, 'utf8');
        manifest = JSON.parse(manifestContent);
        const manifestId = normalizeExtensionId(`${manifest.publisher}.${manifest.name}`);
        if (manifestId !== extensionId || manifest.version !== details.version) {
          throw new Error('Extension manifest identity or version does not match the registry metadata.');
        }
        const entryPoint = manifest.main || manifest.browser;
        if (entryPoint) {
          const resolvedEntryPoint = path.resolve(extensionDirectory, entryPoint);
          const relativeEntryPoint = path.relative(extensionDirectory, resolvedEntryPoint);
          if (!relativeEntryPoint || relativeEntryPoint.startsWith('..') || path.isAbsolute(relativeEntryPoint)) {
            throw new Error('Extension manifest entry point is outside the package directory.');
          }
          await fs.access(resolvedEntryPoint);
        }
        if (manifest.extensionDependencies !== undefined && !Array.isArray(manifest.extensionDependencies)) {
          throw new Error('Extension manifest dependencies must be an array.');
        }
        const missingDependencies = (manifest.extensionDependencies || [])
          .filter((dependency) => !this.getInstalledRecord(normalizeExtensionId(dependency)));
        if (missingDependencies.length) {
          throw new Error(`Missing extension dependencies: ${missingDependencies.join(', ')}.`);
        }
        assertExtensionHostAvailable();
      }

      const previous = this.getInstalledRecord(extensionId);
      await fs.rm(backupPath, { recursive: true, force: true });
      let hadPreviousFiles = false;
      try {
        await fs.rename(finalPath, backupPath);
        hadPreviousFiles = true;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      try {
        await fs.rename(path.join(extractedPath, 'extension'), finalPath);
      } catch (error) {
        try {
          await fs.rename(backupPath, finalPath);
        } catch (restoreError) {
          console.error(`[Extensions] Failed to restore ${extensionId} after installation error:`, restoreError);
        }
        throw error;
      }

      const record = {
        ...this.registryProvider.mapExtension(details),
        id: extensionId,
        version: details.version,
        installedAt: previous?.installedAt || new Date().toISOString(),
        enabled: previous?.enabled ?? true,
        integrity: actualHash,
        signatureVerification,
        installationPath: finalPath,
        execution: nativeManifest ? 'inactive' : 'unavailable',
        ...(nativeManifest ? {
          native: true,
          grantedPermissions: (previous?.grantedPermissions || [])
            .filter((permission) => nativeManifest.permissions.includes(permission)),
          dependencies: nativeManifest.dependencies,
        } : {}),
      };
      try {
        this.setInstalledRecord(extensionId, record);
      } catch (error) {
        await fs.rm(finalPath, { recursive: true, force: true });
        try {
          await fs.rename(backupPath, finalPath);
        } catch (restoreError) {
          if (restoreError.code !== 'ENOENT') {
            console.error(`[Extensions] Failed to restore ${extensionId} after persistence error:`, restoreError);
          }
        }
        throw error;
      }
      if (options?.deferFinalize === true) {
        this.installTransactions.set(extensionId, {
          finalPath,
          backupPath,
          previous,
          hadPreviousFiles,
        });
      } else {
        await fs.rm(backupPath, { recursive: true, force: true });
      }
      reportProgress({ id: extensionId, phase: 'complete', percent: 100 });
      return record;
    } catch (error) {
      reportProgress({ id: extensionId, phase: 'error', error: error.message });
      throw error;
    } finally {
      this.installLocks.delete(extensionId);
      this.installControllers.delete(extensionId);
      await fs.rm(workDirectory, { recursive: true, force: true });
    }
  }

  async commitInstall(id) {
    const extensionId = normalizeExtensionId(id);
    const transaction = this.installTransactions.get(extensionId);
    if (!transaction) return false;
    await fs.rm(transaction.backupPath, { recursive: true, force: true });
    this.installTransactions.delete(extensionId);
    return true;
  }

  async rollbackInstall(id) {
    const extensionId = normalizeExtensionId(id);
    const transaction = this.installTransactions.get(extensionId);
    if (!transaction) return false;
    await fs.rm(transaction.finalPath, { recursive: true, force: true });
    if (transaction.hadPreviousFiles) {
      await fs.rename(transaction.backupPath, transaction.finalPath);
    } else {
      await fs.rm(transaction.backupPath, { recursive: true, force: true });
    }
    if (transaction.previous) {
      this.setInstalledRecord(extensionId, transaction.previous);
    } else {
      this.deleteInstalledRecord(extensionId);
    }
    this.installTransactions.delete(extensionId);
    return true;
  }

  async hashFile(filePath) {
    const hash = crypto.createHash('sha256');
    await pipeline(nodeFs.createReadStream(filePath), hash);
    return hash.digest('hex');
  }

  async getExpectedHash(hashSource) {
    if (!hashSource) throw new Error('Registry did not provide a SHA-256 checksum; installation was blocked.');
    if (/^[a-f0-9]{64}$/i.test(hashSource)) return hashSource.toLowerCase();
    const checksumUrl = secureHttpsUrl(hashSource);
    if (!checksumUrl) throw new Error('Checksum URL must use HTTPS.');
    const response = await this.registryProvider.request(checksumUrl, {
      headers: { Accept: 'text/plain' },
    });
    const text = (await readLimitedText(response, 1024, 'Registry checksum')).trim();
    const match = /^([a-f0-9]{64})(?:\s+[*]?.*)?$/i.exec(text);
    if (!match) throw new Error('Registry returned an invalid SHA-256 checksum.');
    return match[1].toLowerCase();
  }

  async setEnabled(id, enabled) {
    const extensionId = normalizeExtensionId(id);
    if (typeof enabled !== 'boolean') throw new TypeError('Enabled state must be boolean.');
    const installed = this.getInstalledRecord(extensionId);
    if (!installed) throw new Error('Extension is not installed.');
    const updated = { ...installed, enabled };
    this.setInstalledRecord(extensionId, updated);
    return updated;
  }

  async registerDevelopmentExtension(directory) {
    if (typeof directory !== 'string' || !path.isAbsolute(directory)) {
      throw new TypeError('Development extension directory must be an absolute path.');
    }
    const installationPath = await fs.realpath(directory);
    if (!(await fs.stat(installationPath)).isDirectory()) {
      throw new Error('Development extension path must be a directory.');
    }
    const manifestPath = path.join(installationPath, NATIVE_MANIFEST_FILE);
    const manifest = validateNativeExtensionManifest(JSON.parse(await fs.readFile(manifestPath, 'utf8')));
    const entryPath = path.resolve(installationPath, manifest.main);
    if (!isPathInside(installationPath, entryPath)) {
      throw new Error('C2X extension entry point is outside its development directory.');
    }
    const realEntryPath = await fs.realpath(entryPath);
    if (!isPathInside(installationPath, realEntryPath) || !(await fs.stat(realEntryPath)).isFile()) {
      throw new Error('C2X extension entry point is not a file inside its development directory.');
    }
    const existing = this.getInstalledRecord(manifest.id);
    if (existing && (!existing.development || path.resolve(existing.installationPath) !== installationPath)) {
      throw new Error(`Extension ${manifest.id} is already installed from another source.`);
    }
    const record = {
      id: manifest.id,
      name: manifest.name,
      displayName: manifest.name,
      publisher: manifest.publisher,
      description: manifest.description,
      version: manifest.version,
      registry: 'Local Development',
      installedAt: existing?.installedAt || new Date().toISOString(),
      enabled: true,
      integrity: 'local-development',
      installationPath,
      execution: 'inactive',
      native: true,
      development: true,
      grantedPermissions: existing?.grantedPermissions || [],
      dependencies: manifest.dependencies,
    };
    this.setInstalledRecord(manifest.id, record);
    return record;
  }

  async uninstall(id) {
    const extensionId = normalizeExtensionId(id);
    const installed = this.getInstalledRecord(extensionId);
    if (!installed) throw new Error('Extension is not installed.');
    if (installed.development === true) {
      this.deleteInstalledRecord(extensionId);
      return { id: extensionId };
    }
    const directory = path.resolve(this.extensionsDirectory, extensionId);
    if (directory !== path.resolve(installed.installationPath) ||
        path.dirname(directory) !== path.resolve(this.extensionsDirectory)) {
      throw new Error('Stored extension installation path is invalid.');
    }
    const quarantinePath = `${directory}.uninstall-${crypto.randomUUID()}`;
    await fs.rename(directory, quarantinePath);
    try {
      this.deleteInstalledRecord(extensionId);
    } catch (error) {
      await fs.rename(quarantinePath, directory);
      throw error;
    }
    let warning;
    try {
      await fs.rm(quarantinePath, { recursive: true, force: false });
    } catch (error) {
      console.error(`[Extensions] Uninstalled ${extensionId}, but cleanup failed:`, error);
      warning = `Extension removed from C2X, but package cleanup failed: ${error.message}`;
    }
    return { id: extensionId, warning };
  }

  async readInstalledManifest(id) {
    const extensionId = normalizeExtensionId(id);
    const installed = this.getInstalledRecord(extensionId);
    if (!installed) throw new Error('Extension is not installed.');
    const installationPath = path.resolve(installed.installationPath);
    const manifestPath = path.join(
      installationPath,
      installed.native ? NATIVE_MANIFEST_FILE : 'package.json',
    );
    const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
    let readme = '';
    if (typeof manifest.readme === 'string') {
      const readmePath = path.resolve(installationPath, manifest.readme);
      const relativePath = path.relative(installationPath, readmePath);
      if (relativePath && !relativePath.startsWith('..') && !path.isAbsolute(relativePath)) {
        try {
          const stat = await fs.stat(readmePath);
          if (stat.size <= MAX_README_BYTES) readme = await fs.readFile(readmePath, 'utf8');
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
      }
    }
    return { ...installed, manifest, readme };
  }
}

module.exports = {
  DEFAULT_MAX_PACKAGE_SIZE_MB,
  DEFAULT_REGISTRY,
  ExtensionService,
  OpenVSXRegistryProvider,
  SignatureAdapterRegistry,
  compareVersions,
  downloadPackage,
  extractVsix,
  getOpenVSXTargetPlatform,
  getVsixDownloadEligibility,
  getExtensionCompatibility,
  getAvailableDiskSpace,
  normalizeExtensionId,
  normalizeRegistryUrl,
  parseContentLength,
  readOpenVSXSignature,
  safeArchivePath,
  validateMaximumPackageSizeMB,
  validateVsixPackage,
  verifyOpenVSXPackageSignature,
};
