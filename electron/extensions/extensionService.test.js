const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const crypto = require('node:crypto');
const {
  DEFAULT_MAX_PACKAGE_SIZE_MB,
  ExtensionService,
  OpenVSXRegistryProvider,
  SignatureAdapterRegistry,
  compareVersions,
  downloadPackage,
  extractVsix,
  getOpenVSXTargetPlatform,
  getVsixDownloadEligibility,
  getExtensionCompatibility,
  normalizeExtensionId,
  normalizeRegistryUrl,
  readOpenVSXSignature,
  safeArchivePath,
  validateMaximumPackageSizeMB,
  validateVsixPackage,
  verifyOpenVSXPackageSignature,
} = require('./extensionService');

test('registry URLs must use HTTPS and cannot include credentials or query values', () => {
  assert.equal(normalizeRegistryUrl('https://open-vsx.org/api/'), 'https://open-vsx.org/api');
  assert.throws(() => normalizeRegistryUrl('http://registry.example/api'), /HTTPS/);
  assert.throws(() => normalizeRegistryUrl('https://user:pass@registry.example/api'), /credentials/);
  assert.throws(() => normalizeRegistryUrl('https://registry.example/api?token=secret'), /query parameters/);
});

test('extension identifiers are normalized and validated', () => {
  assert.equal(normalizeExtensionId('Publisher.Sample_Extension'), 'publisher.sample_extension');
  assert.throws(() => normalizeExtensionId('../outside'), /Invalid extension identifier/);
});

test('Open VSX target platform selection is explicit for supported operating systems', () => {
  assert.equal(getOpenVSXTargetPlatform('win32', 'x64'), 'win32-x64');
  assert.equal(getOpenVSXTargetPlatform('darwin', 'arm64'), 'darwin-arm64');
  assert.equal(getOpenVSXTargetPlatform('linux', 'x64'), 'linux-x64');
  assert.equal(getOpenVSXTargetPlatform('freebsd', 'x64'), null);
});

test('Open VSX platform-specific metadata is requested for the exact extension version and target', async () => {
  let requestedUrl;
  const provider = new OpenVSXRegistryProvider({
    fetchImpl: async (url) => {
      requestedUrl = url;
      return {
        ok: true,
        url,
        json: async () => ({
          namespace: 'publisher',
          name: 'sample',
          version: '1.0.0',
          targetPlatform: 'win32-x64',
          files: { download: 'https://registry.example/sample-win.vsix' },
        }),
      };
    },
  });
  const result = await provider.getPlatformVersion(
    'publisher',
    'sample',
    'win32-x64',
    '1.0.0',
    'https://registry.example/api',
  );
  assert.equal(requestedUrl, 'https://registry.example/api/publisher/sample/win32-x64/1.0.0');
  assert.equal(result.targetPlatform, 'win32-x64');
});

test('archive paths stay within the extraction directory', () => {
  const root = path.resolve('test-extension');
  assert.equal(safeArchivePath('extension/package.json', root), path.join(root, 'extension', 'package.json'));
  assert.throws(() => safeArchivePath('../outside.txt', root), /path traversal/);
  assert.throws(() => safeArchivePath('C:\\outside.txt', root), /absolute archive path/);
});

test('VSIX validation binds both manifests to the registry identity and preserves VS Code metadata', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-vsix-manifest-test-'));
  const extensionDirectory = path.join(root, 'extension');
  await fs.mkdir(extensionDirectory, { recursive: true });
  await fs.writeFile(path.join(root, 'extension.vsixmanifest'), [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<PackageManifest><Metadata><Identity Language="en-US" Id="sample" Version="1.0.0" Publisher="publisher"/></Metadata></PackageManifest>',
  ].join(''));
  const manifest = {
    publisher: 'publisher',
    name: 'sample',
    version: '1.0.0',
    engines: { vscode: '^1.80.0' },
    activationEvents: ['onCommand:sample.run'],
    extensionDependencies: ['publisher.core'],
    main: './index.js',
    contributes: { commands: [{ command: 'sample.run', title: 'Run sample' }] },
  };
  await fs.writeFile(path.join(extensionDirectory, 'package.json'), JSON.stringify(manifest));
  await fs.writeFile(path.join(extensionDirectory, 'index.js'), 'exports.activate = () => {};');
  try {
    assert.deepEqual(
      await validateVsixPackage(root, {
        version: '1.0.0',
        engines: { vscode: '^1.80.0' },
      }, 'publisher.sample'),
      manifest,
    );
    await fs.writeFile(path.join(extensionDirectory, 'package.json'), JSON.stringify({
      ...manifest,
      contributes: { commands: [{ command: 'sample.run' }] },
    }));
    await assert.rejects(
      validateVsixPackage(root, {
        version: '1.0.0',
        engines: { vscode: '^1.80.0' },
      }, 'publisher.sample'),
      /command contributions must declare/,
    );
    await fs.writeFile(path.join(extensionDirectory, 'package.json'), JSON.stringify(manifest));
    await fs.writeFile(
      path.join(root, 'extension.vsixmanifest'),
      '<PackageManifest><!-- <Identity Id="wrong" Version="1.0.0" Publisher="attacker"/> --><Metadata><Identity Id="sample" Version="1.0.0" Publisher="publisher"/></Metadata></PackageManifest>',
    );
    assert.deepEqual(
      await validateVsixPackage(root, {
        version: '1.0.0',
        engines: { vscode: '^1.80.0' },
      }, 'publisher.sample'),
      manifest,
    );
    await fs.writeFile(
      path.join(root, 'extension.vsixmanifest'),
      '<PackageManifest><Identity Id="sample" Version="1.0.0" Publisher="publisher"/><Identity Id="sample" Version="1.0.0" Publisher="publisher"/></PackageManifest>',
    );
    await assert.rejects(
      validateVsixPackage(root, { version: '1.0.0' }, 'publisher.sample'),
      /exactly one extension identity/,
    );
    await fs.writeFile(
      path.join(root, 'extension.vsixmanifest'),
      '<PackageManifest><Metadata><Identity Language="en-US" Id="sample" Version="1.0.0" Publisher="publisher"/></Metadata></PackageManifest>',
    );
    await assert.rejects(
      validateVsixPackage(root, {
        version: '1.0.0',
        engines: { vscode: '^1.70.0' },
      }, 'publisher.sample'),
      /engines\.vscode does not match/,
    );
    await fs.writeFile(path.join(root, 'extension.vsixmanifest'), '<!DOCTYPE x [<!ENTITY x SYSTEM "file:///secret">]><Identity/>');
    await assert.rejects(
      validateVsixPackage(root, { version: '1.0.0' }, 'publisher.sample'),
      /forbidden XML declaration/,
    );
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('ten VSIX manifest fixtures validate without C2X Native API metadata', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-vsix-fixtures-'));
  const fixtures = [
    ['alpha.command', '1.0.0', '^1.75.0'],
    ['bravo.theme', '2.1.0', '^1.75.0'],
    ['charlie.language', '0.8.1', '^1.80.0'],
    ['delta.formatter', '1.4.0', '^1.80.0'],
    ['echo.linter', '3.0.2', '^1.85.0'],
    ['foxtrot.snippets', '0.2.0', '^1.90.0'],
    ['golf.debug-tools', '2.0.0', '^1.90.0'],
    ['hotel.git-helper', '1.3.2', '^1.95.0'],
    ['india.python-tool', '1.4.0', '^1.103.0'],
    ['juliet.webview-demo', '0.1.0', '^1.103.0'],
  ];
  try {
    for (const [id, version, vscodeEngine] of fixtures) {
      const [publisher, name] = id.split('.');
      const packageRoot = path.join(root, id);
      const extensionDirectory = path.join(packageRoot, 'extension');
      await fs.mkdir(extensionDirectory, { recursive: true });
      await fs.writeFile(
        path.join(packageRoot, 'extension.vsixmanifest'),
        `<PackageManifest><Metadata><Identity Id="${name}" Version="${version}" Publisher="${publisher}"/></Metadata></PackageManifest>`,
      );
      await fs.writeFile(path.join(extensionDirectory, 'package.json'), JSON.stringify({
        publisher,
        name,
        version,
        engines: { vscode: vscodeEngine },
        activationEvents: [`onCommand:${id}.run`],
        extensionDependencies: [],
        main: 'index.js',
        contributes: { commands: [{ command: `${id}.run`, title: `Run ${name}` }] },
      }));
      await fs.writeFile(path.join(extensionDirectory, 'index.js'), 'exports.activate = () => {};');
      const result = await validateVsixPackage(
        packageRoot,
        { version, engines: { vscode: vscodeEngine } },
        id,
      );
      assert.equal(result.publisher, publisher);
      assert.equal(result.name, name);
      assert.equal(Object.hasOwn(result, 'c2xApiVersion'), false);
    }
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('version comparison detects updates without guessing malformed versions', () => {
  assert.equal(compareVersions('1.10.0', '1.9.9'), 1);
  assert.equal(compareVersions('2.0.0-beta.2', '2.0.0'), -1);
  assert.equal(compareVersions('2.0.0-beta.10', '2.0.0-beta.2'), 1);
  assert.equal(compareVersions('1.2.3+build.2', '1.2.3+build.1'), 0);
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0);
  assert.equal(compareVersions('unknown', '1.2.3'), null);
  assert.equal(compareVersions('1.2.3garbage', '1.2.3'), null);
  assert.equal(compareVersions('1.2.3-01', '1.2.3'), null);
});

test('marketplace package classification distinguishes native, VS Code-only, standalone, and unknown packages', () => {
  const native = getExtensionCompatibility(undefined, '^1.0.0');
  assert.equal(native.classification, 'native-c2x');
  assert.equal(native.status, 'Partially Compatible');
  assert.match(native.c2x, /requires migration to the VS Code Extension API/);
  const vscode = getExtensionCompatibility('^1.107.0');
  assert.equal(vscode.classification, 'vscode-only');
  const compatibility = getExtensionCompatibility('^1.107.0');
  assert.equal(compatibility.status, 'Unsupported');
  assert.equal(compatibility.vscode, '^1.107.0');
  assert.match(compatibility.c2x, /Code OSS.*not integrated/);
  assert.equal(compatibility.reasons.length, 1);
  assert.equal(getExtensionCompatibility(undefined, undefined, 'language-server').classification, 'standalone-tool');
  assert.equal(getExtensionCompatibility(undefined).classification, 'unsupported');
  assert.equal(getExtensionCompatibility(undefined, '^2.0.0').status, 'Unsupported');
});

test('ten marketplace VSIX metadata fixtures classify and download independently from runtime compatibility', () => {
  const fixtures = [
    { namespace: 'publisher1', name: 'command', engine: '^1.75.0', file: 'publisher1.command-1.0.0.vsix' },
    { namespace: 'publisher2', name: 'theme', engine: undefined, file: 'publisher2.theme-2.1.0.vsix' },
    { namespace: 'publisher3', name: 'language', engine: '^1.80.0', file: 'publisher3.language-0.8.1.vsix' },
    { namespace: 'publisher4', name: 'formatter', engine: undefined, file: 'publisher4.formatter-1.4.0.vsix' },
    { namespace: 'publisher5', name: 'linter', engine: '^1.90.0', file: 'publisher5.linter-3.0.2.vsix' },
    { namespace: 'publisher6', name: 'snippet-pack', engine: undefined, file: 'publisher6.snippet-pack-0.2.0.vsix' },
    { namespace: 'publisher7', name: 'debug-tools', engine: '^1.85.0', file: 'publisher7.debug-tools-2.0.0.vsix' },
    { namespace: 'publisher8', name: 'git-helper', engine: undefined, file: 'publisher8.git-helper-1.3.2.vsix' },
    { namespace: 'publisher9', name: 'python-tool', engine: '^1.103.0', file: 'publisher9.python-tool-1.4.0.vsix' },
    { namespace: 'publisher10', name: 'webview-demo', engine: undefined, file: 'publisher10.webview-demo-0.1.0.vsix' },
  ];
  for (const fixture of fixtures) {
    const files = {
      download: `https://open-vsx.org/api/${fixture.namespace}/${fixture.name}/1.0.0/file/${fixture.file}`,
      sha256: 'a'.repeat(64),
      signature: `https://open-vsx.org/api/${fixture.namespace}/${fixture.name}/1.0.0/file/${fixture.file.replace(/\.vsix$/, '.sigzip')}`,
      publicKey: 'https://open-vsx.org/api/-/public-key/123e4567-e89b-12d3-a456-426614174000',
    };
    const classification = getExtensionCompatibility(fixture.engine, undefined, undefined, files);
    assert.equal(classification.classification, 'vscode-only', fixture.name);
    assert.equal(classification.status, 'Unsupported', fixture.name);
    const eligibility = getVsixDownloadEligibility({
      files,
      signatureStatus: 'trusted',
      approvalStatus: undefined,
    });
    assert.equal(eligibility.allowed, true, fixture.name);
  }
  assert.equal(getVsixDownloadEligibility({
    files: { download: 'http://untrusted.example/file.vsix', sha256: 'a'.repeat(64) },
    signatureStatus: 'trusted',
  }).allowed, false);
  assert.equal(getVsixDownloadEligibility({
    files: {
      download: 'https://registry.example/file.vsix',
      sha256: 'a'.repeat(64),
    },
    signatureStatus: 'unsigned',
  }).allowed, false);
  assert.match(getVsixDownloadEligibility({
    files: {
      download: 'https://registry.example/file.vsix',
      sha256: 'a'.repeat(64),
    },
    signatureStatus: 'trusted',
    approvalStatus: 'pending',
  }).reason, /approval is pending/);
});

test('native C2X metadata is classified separately and is not required to recognize a VSIX', () => {
  const files = {
    download: 'https://open-vsx.org/api/publisher/sample/1.0.0/file/publisher.sample-1.0.0.vsix',
  };
  assert.equal(getExtensionCompatibility(undefined, undefined, undefined, files).classification, 'vscode-only');
  assert.equal(getExtensionCompatibility('^1.75.0', undefined, 'language-server').classification, 'vscode-only');
  assert.equal(getExtensionCompatibility(undefined, '^1.0.0').classification, 'native-c2x');
  assert.equal(getExtensionCompatibility(undefined, undefined, 'language-server').classification, 'standalone-tool');
});

function responseFrom(chunks, { status = 200, headers = {} } = {}) {
  return {
    status,
    statusText: status === 206 ? 'Partial Content' : 'OK',
    headers: new Headers(headers),
    body: Readable.toWeb(Readable.from(chunks)),
  };
}

function createSignatureFixture({
  tamperedSignature = false,
  packageBytes = Buffer.from('exact extension package bytes'),
} = {}) {
  const keyPair = crypto.generateKeyPairSync('ed25519');
  const signature = tamperedSignature
    ? Buffer.alloc(64)
    : crypto.sign(null, packageBytes, keyPair.privateKey);
  const signatureArchive = makeStoredZip([
    ['.signature.sig', signature],
    ['.signature.manifest', Buffer.from('Open VSX signature manifest')],
    ['.signature.p7s', Buffer.alloc(0)],
  ]);
  const keyId = '123e4567-e89b-12d3-a456-426614174000';
  const files = {
    download: 'https://registry.example/sample.vsix',
    sha256: crypto.createHash('sha256').update(packageBytes).digest('hex'),
    signature: 'https://registry.example/sample.sigzip',
    publicKey: `https://registry.example/api/-/public-key/${keyId}`,
  };
  const keyDer = keyPair.publicKey.export({ type: 'spki', format: 'der' });
  const fingerprint = crypto.createHash('sha256').update(keyDer).digest('hex');
  const data = {};
  data.registryUrl = 'https://registry.example/api';
  const provider = {
    async getLatest() {
      return {
        namespace: 'publisher',
        name: 'sample',
        version: '1.0.0',
        c2xApiVersion: '^1.0.0',
        approvalStatus: 'approved',
        files,
      };
    },
    mapExtension(extension) {
      return {
        id: `${extension.namespace}.${extension.name}`.toLowerCase(),
        namespace: extension.namespace,
        name: extension.name,
        displayName: extension.name,
        publisher: extension.namespace,
        description: extension.description || '',
        registry: 'Test Registry',
      };
    },
    async request(url) {
      if (url === files.publicKey) {
        return responseFrom([keyPair.publicKey.export({ type: 'spki', format: 'pem' })]);
      }
      if (url === files.signature) return responseFrom([signatureArchive]);
      throw new Error(`Unexpected registry request: ${url}`);
    },
  };
  const service = new ExtensionService({
    app: { getPath: () => os.tmpdir() },
    store: {
      get: (key, fallback) => Object.prototype.hasOwnProperty.call(data, key) ? data[key] : fallback,
      set: (key, value) => { data[key] = value; },
      delete: (key) => { delete data[key]; },
    },
    registryProvider: provider,
  });
  return {
    service,
    data,
    files,
    keyPair,
    keyId,
    fingerprint,
    packageBytes,
    signatureArchive,
  };
}

async function* repeatedChunks(chunk, count) {
  for (let index = 0; index < count; index += 1) yield chunk;
}

function crc32(buffer) {
  let value = 0xffffffff;
  for (const byte of buffer) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
    }
  }
  return (value ^ 0xffffffff) >>> 0;
}

function makeZipWithDeclaredExpansion(declaredSize = 200 * 1024 * 1024 + 1) {
  const filename = Buffer.from('extension/large.txt');
  const data = require('node:zlib').deflateRawSync(Buffer.from('x'));
  const checksum = crc32(Buffer.from('x'));
  const localHeader = Buffer.alloc(30);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(8, 8);
  localHeader.writeUInt32LE(checksum, 14);
  localHeader.writeUInt32LE(data.length, 18);
  localHeader.writeUInt32LE(declaredSize, 22);
  localHeader.writeUInt16LE(filename.length, 26);

  const centralHeader = Buffer.alloc(46);
  centralHeader.writeUInt32LE(0x02014b50, 0);
  centralHeader.writeUInt16LE(20, 4);
  centralHeader.writeUInt16LE(20, 6);
  centralHeader.writeUInt16LE(8, 10);
  centralHeader.writeUInt32LE(checksum, 16);
  centralHeader.writeUInt32LE(data.length, 20);
  centralHeader.writeUInt32LE(declaredSize, 24);
  centralHeader.writeUInt16LE(filename.length, 28);

  const localRecord = Buffer.concat([localHeader, filename, data]);
  const centralRecord = Buffer.concat([centralHeader, filename]);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(1, 8);
  endRecord.writeUInt16LE(1, 10);
  endRecord.writeUInt32LE(centralRecord.length, 12);
  endRecord.writeUInt32LE(localRecord.length, 16);
  return Buffer.concat([localRecord, centralRecord, endRecord]);
}

function makeStoredZip(entries) {
  const localRecords = [];
  const centralRecords = [];
  let localOffset = 0;
  for (const [filename, value] of entries) {
    const name = Buffer.from(filename);
    const data = Buffer.from(value);
    const checksum = crc32(data);
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(name.length, 26);
    localRecords.push(localHeader, name, data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(name.length, 28);
    centralHeader.writeUInt32LE(localOffset, 42);
    centralRecords.push(centralHeader, name);
    localOffset += localHeader.length + name.length + data.length;
  }
  const centralDirectory = Buffer.concat(centralRecords);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(centralDirectory.length, 12);
  endRecord.writeUInt32LE(localOffset, 16);
  return Buffer.concat([...localRecords, centralDirectory, endRecord]);
}

test('maximum package size defaults to 500 MB and validates configured values', () => {
  assert.equal(DEFAULT_MAX_PACKAGE_SIZE_MB, 500);
  assert.equal(validateMaximumPackageSizeMB(700), 700);
  assert.throws(() => validateMaximumPackageSizeMB(0), /between 1 and 2048 MB/);
  assert.throws(() => validateMaximumPackageSizeMB(2049), /between 1 and 2048 MB/);
  assert.throws(() => validateMaximumPackageSizeMB(1.5), /between 1 and 2048 MB/);
});

test('download streams packages smaller than 100 MB to disk and reports progress', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-download-small-'));
  const destination = path.join(directory, 'package.vsix');
  const body = Buffer.alloc(1024 * 1024, 0x2a);
  const progress = [];
  try {
    const bytes = await downloadPackage({
      registryProvider: {
        request: async () => responseFrom(repeatedChunks(body, 3), {
          headers: { 'content-length': String(body.length * 3) },
        }),
      },
      url: 'https://registry.example/package.vsix',
      destination,
      maximumBytes: 120 * 1024 * 1024,
      diskSpace: async () => 400 * 1024 * 1024,
      reportProgress: (item) => progress.push(item),
    });
    assert.equal(bytes, body.length * 3);
    assert.equal((await fs.stat(destination)).size, body.length * 3);
    assert.ok(progress.some((item) => item.bytesDownloaded === body.length * 3));
    assert.equal(progress.at(-1).percent, 100);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('download reports observed transfer speed for active transfers', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-download-speed-'));
  const destination = path.join(directory, 'package.vsix');
  const chunk = Buffer.alloc(1024 * 1024, 0x22);
  async function* delayedChunks() {
    yield chunk;
    await new Promise((resolve) => setTimeout(resolve, 300));
    yield chunk;
  }
  const progress = [];
  try {
    await downloadPackage({
      registryProvider: {
        request: async () => responseFrom(delayedChunks(), {
          headers: { 'content-length': String(chunk.length * 2) },
        }),
      },
      url: 'https://registry.example/speed.vsix',
      destination,
      maximumBytes: 120 * 1024 * 1024,
      diskSpace: async () => 400 * 1024 * 1024,
      reportProgress: (item) => progress.push(item),
    });
    assert.ok(progress.some((item) => item.bytesPerSecond > 0));
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('download streams packages above 100 MB without buffering the package in memory', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-download-large-'));
  const destination = path.join(directory, 'package.vsix');
  const chunk = Buffer.alloc(1024 * 1024, 0x4a);
  try {
    const bytes = await downloadPackage({
      registryProvider: {
        request: async () => responseFrom(repeatedChunks(chunk, 101), {
          headers: { 'content-length': String(chunk.length * 101) },
        }),
      },
      url: 'https://registry.example/large.vsix',
      destination,
      maximumBytes: 150 * 1024 * 1024,
      diskSpace: async () => 500 * 1024 * 1024,
    });
    assert.equal(bytes, chunk.length * 101);
    assert.equal((await fs.stat(destination)).size, chunk.length * 101);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('download resumes an interrupted response with HTTP Range', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-download-resume-'));
  const destination = path.join(directory, 'package.vsix');
  const first = Buffer.alloc(4096, 0x31);
  const second = Buffer.alloc(4096, 0x32);
  const calls = [];
  let callCount = 0;
  try {
    const bytes = await downloadPackage({
      registryProvider: {
        async request(_url, options) {
          calls.push(options.headers);
          callCount += 1;
          if (callCount === 1) {
            const body = new ReadableStream({
              start(controller) {
                controller.enqueue(first);
                setTimeout(() => controller.error(new Error('connection interrupted')), 25);
              },
            });
            return {
              status: 200,
              statusText: 'OK',
              headers: new Headers({ 'content-length': String(first.length + second.length) }),
              body,
            };
          }
          return responseFrom([second], {
            status: 206,
            headers: {
              'content-length': String(second.length),
              'content-range': `bytes ${first.length}-${first.length + second.length - 1}/${first.length + second.length}`,
            },
          });
        },
      },
      url: 'https://registry.example/resume.vsix',
      destination,
      maximumBytes: 1024 * 1024,
      diskSpace: async () => 300 * 1024 * 1024,
    });
    assert.equal(bytes, first.length + second.length);
    assert.equal(calls[1].Range, `bytes=${first.length}-`);
    assert.deepEqual(await fs.readFile(destination), Buffer.concat([first, second]));
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('download rejects insufficient disk space before writing package bytes', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-download-disk-'));
  const destination = path.join(directory, 'package.vsix');
  try {
    await assert.rejects(downloadPackage({
      registryProvider: {
        request: async () => responseFrom([Buffer.from('package')], {
          headers: { 'content-length': '7' },
        }),
      },
      url: 'https://registry.example/package.vsix',
      destination,
      maximumBytes: 10 * 1024 * 1024,
      diskSpace: async () => 100,
    }), /Insufficient disk space/);
    await assert.rejects(fs.stat(destination), { code: 'ENOENT' });
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('download rejects packages that exceed the configured limit and mismatched Content-Length', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-download-limit-'));
  const destination = path.join(directory, 'package.vsix');
  try {
    await assert.rejects(downloadPackage({
      registryProvider: {
        request: async () => responseFrom([Buffer.from('x')], {
          headers: { 'content-length': String(2 * 1024 * 1024) },
        }),
      },
      url: 'https://registry.example/package.vsix',
      destination,
      maximumBytes: 1024 * 1024,
      diskSpace: async () => 300 * 1024 * 1024,
    }), /exceeding the configured 1 MB maximum/);

    await assert.rejects(downloadPackage({
      registryProvider: {
        request: async () => responseFrom([Buffer.from('short')], {
          headers: { 'content-length': '20' },
        }),
      },
      url: 'https://registry.example/package.vsix',
      destination,
      maximumBytes: 1024 * 1024,
      retries: 0,
      diskSpace: async () => 300 * 1024 * 1024,
    }), /Extension download failed after 1 attempts/);

    await assert.rejects(downloadPackage({
      registryProvider: {
        request: async () => responseFrom([Buffer.alloc(1024 * 1024 + 1)], {
          headers: { 'content-length': '10' },
        }),
      },
      url: 'https://registry.example/package.vsix',
      destination,
      maximumBytes: 1024 * 1024,
      diskSpace: async () => 300 * 1024 * 1024,
    }), /exceeded the configured 1 MB maximum/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('invalid archives are rejected during extraction', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-invalid-archive-'));
  const packagePath = path.join(directory, 'invalid.vsix');
  try {
    await fs.writeFile(packagePath, 'not a zip archive');
    await assert.rejects(extractVsix(packagePath, path.join(directory, 'extracted')), /central directory/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('archive extraction rejects entries exceeding the expanded-size limit', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-zip-bomb-'));
  const packagePath = path.join(directory, 'expanded.vsix');
  try {
    await fs.writeFile(packagePath, makeZipWithDeclaredExpansion());
    await assert.rejects(
      extractVsix(packagePath, path.join(directory, 'extracted')),
      /safe extraction limits/,
    );
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('archive extraction rejects bytes that do not match an entry size header', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-archive-size-mismatch-'));
  const packagePath = path.join(directory, 'mismatched.vsix');
  try {
    await fs.writeFile(packagePath, makeZipWithDeclaredExpansion(0));
    await assert.rejects(
      extractVsix(packagePath, path.join(directory, 'extracted')),
      /entry size does not match/,
    );
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('Open VSX search requests real registry data and maps metadata', async () => {
  let requestedUrl = '';
  const provider = new OpenVSXRegistryProvider({
    fetchImpl: async (url) => {
      requestedUrl = url;
      return {
        ok: true,
        json: async () => ({
          totalSize: 1,
          extensions: [{
            namespace: 'publisher',
            name: 'sample',
            displayName: 'Sample Extension',
            description: 'A real registry result',
            version: '1.2.3',
            downloadCount: 123,
            averageRating: 4.5,
            ratingCount: 12,
            categories: ['Themes'],
            timestamp: '2026-11-09T12:00:00.000Z',
            verifiedPublisher: true,
            featured: true,
            screenshots: ['https://open-vsx.org/sample-screenshot.png'],
            files: {
              icon: 'https://open-vsx.org/sample.png',
              size: 1234,
              download: 'https://open-vsx.org/api/publisher/sample/1.2.3/file/publisher.sample-1.2.3.vsix',
              sha256: 'a'.repeat(64),
            },
          }],
        }),
      };
    },
  });
  const result = await provider.search(
    'sample code',
    'https://open-vsx.org/api',
    0,
    30,
    { sortBy: 'timestamp', category: 'Themes' },
  );
  const url = new URL(requestedUrl);
  assert.equal(url.origin, 'https://open-vsx.org');
  assert.equal(url.pathname, '/api/-/search');
  assert.equal(url.searchParams.get('query'), 'sample code');
  assert.equal(url.searchParams.get('sortBy'), 'timestamp');
  assert.equal(url.searchParams.get('category'), 'Themes');
  assert.equal(result.totalSize, 1);
  assert.equal(result.extensions[0].id, 'publisher.sample');
  assert.equal(result.extensions[0].downloadCount, 123);
  assert.equal(result.extensions[0].rating, 4.5);
  assert.equal(result.extensions[0].ratingCount, 12);
  assert.equal(result.extensions[0].updatedAt, '2026-11-09T12:00:00.000Z');
  assert.equal(result.extensions[0].verifiedPublisher, true);
  assert.equal(result.extensions[0].featured, true);
  assert.equal(result.extensions[0].packageSizeBytes, 1234);
  assert.deepEqual(result.extensions[0].screenshots, ['https://open-vsx.org/sample-screenshot.png']);
  assert.equal(result.extensions[0].classification, 'vscode-only');
  assert.equal(result.extensions[0].packageSourceAvailable, true);
  assert.equal(result.extensions[0].downloadAvailable, true);
});

test('registry and integrity failures remain explicit', async () => {
  const failingProvider = new OpenVSXRegistryProvider({
    fetchImpl: async () => ({
      ok: false,
      status: 503,
      statusText: 'Unavailable',
      text: async () => '',
    }),
  });
  await assert.rejects(
    failingProvider.search('sample', 'https://open-vsx.org/api'),
    /503 Unavailable/,
  );
  const service = new ExtensionService({
    app: { getPath: () => os.tmpdir() },
    store: { get: () => undefined, set() {}, delete() {} },
    registryProvider: failingProvider,
  });
  await assert.rejects(service.getExpectedHash(null), /did not provide a SHA-256 checksum/);
});

function createUpdateCheck({ registry = 'https://registry.example/api', fetchImpl, installed = {} }) {
  const data = { registryUrl: registry, installed };
  const service = new ExtensionService({
    app: { getPath: () => os.tmpdir() },
    store: {
      get: (key, fallback) => Object.prototype.hasOwnProperty.call(data, key) ? data[key] : fallback,
      set: (key, value) => { data[key] = value; },
      delete: (key) => { delete data[key]; },
    },
    registryProvider: new OpenVSXRegistryProvider({ fetchImpl }),
  });
  return service;
}

function installedNativeExtension(overrides = {}) {
  return {
    id: 'publisher.sample',
    version: '1.2.3',
    native: true,
    integrity: 'sha256',
    ...overrides,
  };
}

function registryResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('update checks request the encoded latest endpoint and return newer extension versions', async () => {
  let request;
  const service = createUpdateCheck({
    fetchImpl: async (url, options) => {
      request = { url: String(url), options };
      return registryResponse({
        namespace: 'publisher',
        name: 'sample',
        version: '1.3.0',
        files: { changelog: 'https://registry.example/changelog' },
      });
    },
    installed: { 'publisher.sample': installedNativeExtension() },
  });

  assert.deepEqual(await service.getUpdates(), [{
    id: 'publisher.sample',
    currentVersion: '1.2.3',
    availableVersion: '1.3.0',
    releaseNotesUrl: 'https://registry.example/changelog',
  }]);
  assert.equal(request.url, 'https://registry.example/api/publisher/sample/latest');
  assert.equal(request.options.method, 'GET');
  assert.equal(request.options.headers.Accept, 'application/json');
});

test('update checks return an empty result when the registry version is not newer', async () => {
  const service = createUpdateCheck({
    fetchImpl: async () => registryResponse({
      namespace: 'publisher',
      name: 'sample',
      version: '1.2.3',
    }),
    installed: { 'publisher.sample': installedNativeExtension() },
  });

  assert.deepEqual(await service.getUpdates(), []);
});

test('update checks exclude bundled and local-development extensions', async () => {
  let requests = 0;
  const service = createUpdateCheck({
    fetchImpl: async () => {
      requests += 1;
      return registryResponse({});
    },
    installed: {
      'c2x.hello': installedNativeExtension({ id: 'c2x.hello', integrity: 'bundled' }),
      'local.sample': installedNativeExtension({ id: 'local.sample', development: true }),
    },
  });

  assert.deepEqual(await service.getUpdates(), []);
  assert.equal(requests, 0);
});

test('update checks distinguish an unregistered extension from a missing registry route', async () => {
  const missingExtension = createUpdateCheck({
    fetchImpl: async () => registryResponse({ error: 'Extension not found: publisher.sample latest' }, 404),
    installed: { 'publisher.sample': installedNativeExtension() },
  });
  await assert.rejects(missingExtension.getUpdates(), (error) => {
    assert.equal(error.code, 'REGISTRY_EXTENSION_NOT_FOUND');
    assert.match(error.message, /publisher\.sample.*not found/i);
    return true;
  });

  const missingRoute = createUpdateCheck({
    fetchImpl: async () => registryResponse({ success: false, message: 'Route not found' }, 404),
    installed: { 'publisher.sample': installedNativeExtension() },
  });
  await assert.rejects(missingRoute.getUpdates(), (error) => {
    assert.equal(error.code, 'REGISTRY_ENDPOINT_NOT_FOUND');
    assert.match(error.message, /endpoint was not found/i);
    return true;
  });
});

test('update checks report invalid registry configuration and rejected request methods', async () => {
  const invalidRegistry = createUpdateCheck({
    registry: 'http://registry.example/api',
    fetchImpl: async () => { throw new Error('must not fetch'); },
    installed: { 'publisher.sample': installedNativeExtension() },
  });
  await assert.rejects(invalidRegistry.getUpdates(), (error) => {
    assert.equal(error.code, 'REGISTRY_CONFIGURATION_ERROR');
    assert.match(error.message, /must use HTTPS/i);
    return true;
  });

  const wrongMethod = createUpdateCheck({
    fetchImpl: async (_url, options) => {
      assert.equal(options.method, 'GET');
      return registryResponse({ message: 'Method not allowed' }, 405);
    },
    installed: { 'publisher.sample': installedNativeExtension() },
  });
  await assert.rejects(wrongMethod.getUpdates(), (error) => {
    assert.equal(error.code, 'REGISTRY_METHOD_NOT_ALLOWED');
    return true;
  });
});

test('update checks reject invalid metadata instead of treating it as no update', async () => {
  const service = createUpdateCheck({
    fetchImpl: async () => registryResponse({
      namespace: 'publisher',
      name: 'sample',
      version: 'not-semver',
    }),
    installed: { 'publisher.sample': installedNativeExtension() },
  });

  await assert.rejects(service.getUpdates(), (error) => {
    assert.equal(error.code, 'REGISTRY_INVALID_RESPONSE');
    assert.match(error.message, /invalid extension metadata/i);
    return true;
  });
});

test('update checks report network interruption and registry unavailability', async () => {
  const interrupted = createUpdateCheck({
    fetchImpl: async () => { throw new TypeError('fetch failed'); },
    installed: { 'publisher.sample': installedNativeExtension() },
  });
  await assert.rejects(interrupted.getUpdates(), (error) => {
    assert.equal(error.code, 'REGISTRY_NETWORK_ERROR');
    assert.match(error.message, /Could not connect/i);
    return true;
  });

  const unavailable = createUpdateCheck({
    fetchImpl: async () => registryResponse({ message: 'temporarily unavailable' }, 503),
    installed: { 'publisher.sample': installedNativeExtension() },
  });
  await assert.rejects(unavailable.getUpdates(), (error) => {
    assert.equal(error.code, 'REGISTRY_UNAVAILABLE');
    assert.match(error.message, /unavailable \(503/i);
    return true;
  });
});

test('extension package downloads are cleaned when package validation fails', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-extension-host-test-'));
  const packageBytes = Buffer.from('not a VSIX archive');
  const fixture = createSignatureFixture({ packageBytes });
  let downloadRequests = 0;
  fixture.service.app = { getPath: () => userData };
  fixture.service.diskSpaceProvider = async () => 300 * 1024 * 1024;
  const identity = `https://registry.example|${fixture.keyId}|${fixture.fingerprint}`;
  fixture.data.signatureTrust = {
    trusted: {
      [identity]: {
        registryOrigin: 'https://registry.example',
        keyId: fixture.keyId,
        fingerprint: fixture.fingerprint,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      },
    },
    revoked: {},
  };
  fixture.service.registryProvider.request = async (url) => {
    if (url === fixture.files.publicKey) {
      return responseFrom([fixture.keyPair.publicKey.export({ type: 'spki', format: 'pem' })]);
    }
    if (url === fixture.files.signature) return responseFrom([fixture.signatureArchive]);
    downloadRequests += 1;
    return responseFrom([packageBytes], {
      headers: { 'content-length': String(packageBytes.length) },
    });
  };

  try {
    await assert.rejects(fixture.service.install('publisher.sample', { maximumPackageSizeMB: 10 }), /central directory/);
    assert.equal(downloadRequests, 1);
    assert.equal(fixture.data.maxPackageSizeMB, 10);
    assert.deepEqual(fixture.service.listInstalled(), []);
    assert.deepEqual(await fs.readdir(path.join(userData, 'extensions')), []);
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
  }
});

test('checksum mismatch prevents extension extraction and cleans the package', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-extension-checksum-test-'));
  const packageBytes = Buffer.from('bad checksum');
  const fixture = createSignatureFixture({ packageBytes });
  fixture.service.app = { getPath: () => userData };
  fixture.service.diskSpaceProvider = async () => 300 * 1024 * 1024;
  fixture.files.sha256 = '0'.repeat(64);
  const identity = `https://registry.example|${fixture.keyId}|${fixture.fingerprint}`;
  fixture.data.signatureTrust = {
    trusted: {
      [identity]: {
        registryOrigin: 'https://registry.example',
        keyId: fixture.keyId,
        fingerprint: fixture.fingerprint,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      },
    },
    revoked: {},
  };
  fixture.service.registryProvider.request = async (url) => {
    if (url === fixture.files.publicKey) {
      return responseFrom([fixture.keyPair.publicKey.export({ type: 'spki', format: 'pem' })]);
    }
    if (url === fixture.files.signature) return responseFrom([fixture.signatureArchive]);
    return responseFrom([packageBytes], { headers: { 'content-length': String(packageBytes.length) } });
  };

  try {
    await assert.rejects(
      fixture.service.install('publisher.sample', { maximumPackageSizeMB: 10 }),
      /SHA-256 integrity check failed/,
    );
    assert.deepEqual(await fs.readdir(path.join(userData, 'extensions')), []);
    assert.deepEqual(fixture.service.listInstalled(), []);
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
  }
});

test('unknown registry signing keys block package downloads until explicitly trusted', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-extension-signature-test-'));
  const fixture = createSignatureFixture();
  let downloadRequests = 0;
  fixture.service.app = { getPath: () => userData };
  fixture.service.registryProvider.request = async (url) => {
    if (url === fixture.files.publicKey) {
      return responseFrom([fixture.keyPair.publicKey.export({ type: 'spki', format: 'pem' })]);
    }
    if (url === fixture.files.signature) return responseFrom([fixture.signatureArchive]);
    downloadRequests += 1;
    throw new Error('Package download should not begin for an untrusted key.');
  };

  try {
    await assert.rejects(
      fixture.service.install('publisher.sample'),
      (error) => error.code === 'SIGNATURE_KEY_UNTRUSTED' && /explicitly trust this key/.test(error.message),
    );
    assert.equal(downloadRequests, 0);
    assert.deepEqual(fixture.service.listInstalled(), []);
    const approval = await fixture.service.trustSigningKey('publisher.sample', fixture.fingerprint);
    assert.equal(approval.status, 'trusted');
    assert.equal((await fixture.service.signatureInfo({
      files: fixture.files,
    })).status, 'trusted');
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
  }
});

test('unapproved registry releases block downloads before package or signature requests', async () => {
  const fixture = createSignatureFixture();
  let downloadRequests = 0;
  fixture.service.registryProvider.getLatest = async () => ({
    namespace: 'publisher',
    name: 'sample',
    version: '1.0.0',
    c2xApiVersion: '^1.0.0',
    approvalStatus: 'pending',
    files: fixture.files,
  });
  fixture.service.registryProvider.request = async () => {
    downloadRequests += 1;
    throw new Error('Unapproved package must not be requested.');
  };

  await assert.rejects(
    fixture.service.install('publisher.sample'),
    (error) => error.code === 'REGISTRY_RELEASE_NOT_APPROVED' &&
      /approval is pending/.test(error.message),
  );
  assert.equal(downloadRequests, 0);
  assert.deepEqual(fixture.service.listInstalled(), []);
});

test('native packages without explicit registry approval metadata are blocked', async () => {
  const fixture = createSignatureFixture();
  let requests = 0;
  fixture.service.registryProvider.getLatest = async () => ({
    namespace: 'publisher',
    name: 'sample',
    version: '1.0.0',
    c2xApiVersion: '^1.0.0',
    files: fixture.files,
  });
  fixture.service.registryProvider.request = async () => {
    requests += 1;
    throw new Error('Unapproved package must not be requested.');
  };

  await assert.rejects(
    fixture.service.install('publisher.sample'),
    (error) => error.code === 'REGISTRY_RELEASE_NOT_APPROVED' &&
      /approval is missing/.test(error.message),
  );
  assert.equal(requests, 0);
});

test('Open VSX signature verification accepts exact package bytes using the registry Ed25519 key', async () => {
  const fixture = createSignatureFixture();
  const packagePath = path.join(os.tmpdir(), `c2x-signed-package-${crypto.randomUUID()}.vsix`);
  const identity = `https://registry.example|${fixture.keyId}|${fixture.fingerprint}`;
  fixture.data.signatureTrust = {
    trusted: {
      [identity]: {
        registryOrigin: 'https://registry.example',
        keyId: fixture.keyId,
        fingerprint: fixture.fingerprint,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        trustedAt: new Date().toISOString(),
      },
    },
    revoked: {},
  };
  try {
    await fs.writeFile(packagePath, fixture.packageBytes);
    const result = await fixture.service.verifyPackageSignature(
      { files: fixture.files },
      packagePath,
    );
    assert.equal(result.status, 'verified');
    assert.equal(result.verification, 'registry-signature');
    assert.equal(result.keyFingerprint, fixture.fingerprint);
  } finally {
    await fs.rm(packagePath, { force: true });
  }
});

test('legacy install action blocks VS Code-only packages before its package download', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-signed-install-test-'));
  const packageBytes = makeStoredZip([
    ['extension/package.json', Buffer.from(JSON.stringify({
      publisher: 'publisher',
      name: 'sample',
      version: '1.0.0',
      main: 'index.js',
    }))],
    ['extension/index.js', Buffer.from('module.exports = {};')],
  ]);
  const fixture = createSignatureFixture({ packageBytes });
  fixture.service.registryProvider.getLatest = async () => ({
    namespace: 'publisher',
    name: 'sample',
    version: '1.0.0',
    engines: { vscode: '^1.0.0' },
    files: fixture.files,
  });
  fixture.service.app = { getPath: () => userData };
  fixture.service.diskSpaceProvider = async () => 300 * 1024 * 1024;
  let downloadRequests = 0;
  const identity = `https://registry.example|${fixture.keyId}|${fixture.fingerprint}`;
  fixture.data.signatureTrust = {
    trusted: {
      [identity]: {
        registryOrigin: 'https://registry.example',
        keyId: fixture.keyId,
        fingerprint: fixture.fingerprint,
        trustedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      },
    },
    revoked: {},
  };
  fixture.service.registryProvider.request = async (url) => {
    if (url === fixture.files.publicKey) {
      return responseFrom([fixture.keyPair.publicKey.export({ type: 'spki', format: 'pem' })]);
    }
    if (url === fixture.files.signature) return responseFrom([fixture.signatureArchive]);
    downloadRequests += 1;
    return responseFrom([packageBytes], { headers: { 'content-length': String(packageBytes.length) } });
  };
  const phases = [];
  try {
    await assert.rejects(
      fixture.service.install('publisher.sample', { maximumPackageSizeMB: 10 }, ({ phase }) => phases.push(phase)),
      (error) => error.code === 'CODE_OSS_RUNTIME_UNAVAILABLE' &&
        /Code OSS.*not integrated/.test(error.message),
    );
    assert.equal(downloadRequests, 0);
    assert.deepEqual(phases, ['error']);
    assert.deepEqual(fixture.service.listInstalled(), []);
    await assert.rejects(fs.access(path.join(userData, 'extensions')), { code: 'ENOENT' });
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
  }
});

test('trusted, checksum-matched VSIX downloads are verified, extracted for validation, and persisted separately from installation', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-vsix-download-test-'));
  const packageBytes = makeStoredZip([
    ['extension.vsixmanifest', Buffer.from(
      '<PackageManifest><Metadata><Identity Language="en-US" Id="sample" Version="1.0.0" Publisher="publisher"/></Metadata></PackageManifest>',
    )],
    ['extension/package.json', Buffer.from(JSON.stringify({
      publisher: 'publisher',
      name: 'sample',
      version: '1.0.0',
      engines: { vscode: '^1.0.0' },
      activationEvents: ['onCommand:sample.run'],
      extensionDependencies: [],
      main: 'index.js',
      contributes: { commands: [{ command: 'sample.run', title: 'Run sample' }] },
    }))],
    ['extension/index.js', Buffer.from('exports.activate = () => {};')],
  ]);
  const fixture = createSignatureFixture({ packageBytes });
  fixture.service.app = { getPath: () => userData };
  fixture.service.diskSpaceProvider = async () => 300 * 1024 * 1024;
  const identity = `https://registry.example|${fixture.keyId}|${fixture.fingerprint}`;
  fixture.data.signatureTrust = {
    trusted: {
      [identity]: {
        registryOrigin: 'https://registry.example',
        keyId: fixture.keyId,
        fingerprint: fixture.fingerprint,
        trustedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      },
    },
    revoked: {},
  };
  fixture.service.registryProvider.getLatest = async () => ({
    namespace: 'publisher',
    name: 'sample',
    version: '1.0.0',
    engines: { vscode: '^1.0.0' },
    files: fixture.files,
  });
  const registryRequest = fixture.service.registryProvider.request.bind(fixture.service.registryProvider);
  let downloadRequests = 0;
  fixture.service.registryProvider.request = async (url, options) => {
    if (url === fixture.files.download) {
      downloadRequests += 1;
      return responseFrom([packageBytes], { headers: { 'content-length': String(packageBytes.length) } });
    }
    return registryRequest(url, options);
  };
  const phases = [];
  try {
    const result = await fixture.service.downloadVsix(
      'publisher.sample',
      { maximumPackageSizeMB: 10 },
      ({ phase }) => phases.push(phase),
    );
    assert.equal(result.id, 'publisher.sample');
    assert.equal(result.version, '1.0.0');
    assert.equal(result.signatureVerification.status, 'verified');
    assert.deepEqual(await fs.readFile(result.path), packageBytes);
    assert.equal(downloadRequests, 1);
    assert.deepEqual(phases, ['downloading', 'downloading', 'verifying', 'verifying-signature', 'extracting', 'complete']);
    assert.deepEqual(fixture.service.listInstalled(), []);
    assert.equal(fixture.data.downloadedPackages['publisher.sample'].version, '1.0.0');
    assert.equal((await fixture.service.getDetails('publisher.sample')).downloadedVersion, '1.0.0');
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
  }
});

test('VSIX download rejects untrusted signing keys and checksum mismatches before retaining a package', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-vsix-download-security-test-'));
  const packageBytes = makeStoredZip([
    ['extension.vsixmanifest', Buffer.from(
      '<PackageManifest><Metadata><Identity Id="sample" Version="1.0.0" Publisher="publisher"/></Metadata></PackageManifest>',
    )],
    ['extension/package.json', Buffer.from(JSON.stringify({
      publisher: 'publisher',
      name: 'sample',
      version: '1.0.0',
      engines: { vscode: '^1.0.0' },
    }))],
  ]);
  const fixture = createSignatureFixture({ packageBytes });
  fixture.service.app = { getPath: () => userData };
  fixture.service.registryProvider.getLatest = async () => ({
    namespace: 'publisher',
    name: 'sample',
    version: '1.0.0',
    engines: { vscode: '^1.0.0' },
    files: fixture.files,
  });
  const registryRequest = fixture.service.registryProvider.request.bind(fixture.service.registryProvider);
  let downloadRequests = 0;
  fixture.service.registryProvider.request = async (url, options) => {
    if (url === fixture.files.download) {
      downloadRequests += 1;
      return responseFrom([packageBytes], { headers: { 'content-length': String(packageBytes.length) } });
    }
    return registryRequest(url, options);
  };
  try {
    await assert.rejects(fixture.service.downloadVsix('publisher.sample'), /explicitly trust this key/);
    assert.equal(downloadRequests, 0);

    fixture.data.signatureTrust = {
      trusted: {
        [`https://registry.example|${fixture.keyId}|${fixture.fingerprint}`]: {
          registryOrigin: 'https://registry.example',
          keyId: fixture.keyId,
          fingerprint: fixture.fingerprint,
          trustedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
      },
      revoked: {},
    };
    fixture.files.sha256 = '0'.repeat(64);
    await assert.rejects(
      fixture.service.downloadVsix('publisher.sample'),
      /SHA-256 integrity check failed/,
    );
    assert.equal(downloadRequests, 1);
    assert.deepEqual(fixture.data.downloadedPackages || {}, {});
    const downloads = await fs.readdir(path.join(userData, 'extensions', 'downloads'));
    assert.deepEqual(downloads, []);
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
  }
});

test('valid signed C2X-native packages install after manifest and dependency validation', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-native-install-test-'));
  const packageBytes = makeStoredZip([
    ['extension/c2x-extension.json', Buffer.from(JSON.stringify({
      id: 'publisher.sample',
      name: 'C2X Sample',
      publisher: 'publisher',
      version: '1.0.0',
      description: 'Native test extension',
      main: 'index.mjs',
      c2xApiVersion: '^1.0.0',
      activationEvents: ['onStartupFinished'],
      dependencies: [],
      permissions: ['commands'],
      contributes: { commands: [] },
    }))],
    ['extension/index.mjs', Buffer.from('export async function activate() {}')],
  ]);
  const fixture = createSignatureFixture({ packageBytes });
  fixture.service.app = { getPath: () => userData };
  fixture.service.diskSpaceProvider = async () => 300 * 1024 * 1024;
  const identity = `https://registry.example|${fixture.keyId}|${fixture.fingerprint}`;
  fixture.data.signatureTrust = {
    trusted: {
      [identity]: {
        registryOrigin: 'https://registry.example',
        keyId: fixture.keyId,
        fingerprint: fixture.fingerprint,
        trustedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      },
    },
    revoked: {},
  };
  fixture.service.registryProvider.request = async (url) => {
    if (url === fixture.files.publicKey) {
      return responseFrom([fixture.keyPair.publicKey.export({ type: 'spki', format: 'pem' })]);
    }
    if (url === fixture.files.signature) return responseFrom([fixture.signatureArchive]);
    return responseFrom([packageBytes], { headers: { 'content-length': String(packageBytes.length) } });
  };

  try {
    const installed = await fixture.service.install('publisher.sample', { maximumPackageSizeMB: 10 });
    assert.equal(installed.native, true);
    assert.equal(installed.execution, 'inactive');
    assert.deepEqual(installed.grantedPermissions, []);
    assert.equal(installed.signatureVerification.status, 'verified');
    assert.equal(await fs.readFile(path.join(installed.installationPath, 'index.mjs'), 'utf8'), 'export async function activate() {}');
    fixture.service.setInstalledRecord('publisher.sample', {
      ...installed,
      grantedPermissions: ['commands'],
    });
    const staged = await fixture.service.install(
      'publisher.sample',
      { maximumPackageSizeMB: 10, deferFinalize: true },
    );
    assert.deepEqual(staged.grantedPermissions, ['commands']);
    assert.equal(await fixture.service.rollbackInstall('publisher.sample'), true);
    assert.deepEqual(fixture.service.getInstalledRecord('publisher.sample').grantedPermissions, ['commands']);
    assert.equal(
      await fs.readFile(path.join(installed.installationPath, 'index.mjs'), 'utf8'),
      'export async function activate() {}',
    );
    await fixture.service.install('publisher.sample', {
      maximumPackageSizeMB: 10,
      deferFinalize: true,
    });
    assert.equal(await fixture.service.commitInstall('publisher.sample'), true);
    await fixture.service.uninstall('publisher.sample');
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
  }
});

test('Open VSX signature verification rejects invalid signatures and modified package bytes', async () => {
  for (const tamperedSignature of [true, false]) {
    const fixture = createSignatureFixture({ tamperedSignature });
    const packagePath = path.join(os.tmpdir(), `c2x-signed-package-${crypto.randomUUID()}.vsix`);
    const identity = `https://registry.example|${fixture.keyId}|${fixture.fingerprint}`;
    fixture.data.signatureTrust = {
      trusted: {
        [identity]: {
          registryOrigin: 'https://registry.example',
          keyId: fixture.keyId,
          fingerprint: fixture.fingerprint,
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
          trustedAt: new Date().toISOString(),
        },
      },
      revoked: {},
    };
    try {
      const packageBytes = tamperedSignature
        ? fixture.packageBytes
        : Buffer.concat([fixture.packageBytes, Buffer.from('tampered')]);
      await fs.writeFile(packagePath, packageBytes);
      await assert.rejects(
        fixture.service.verifyPackageSignature({ files: fixture.files }, packagePath),
        /signature verification failed/,
      );
    } finally {
      await fs.rm(packagePath, { force: true });
    }
  }
});

test('Open VSX signature archive parser rejects unrecognized entries and duplicate signatures', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-signature-archive-test-'));
  try {
    for (const entries of [
      [['.signature.sig', Buffer.alloc(64)], ['../outside', Buffer.from('bad')]],
      [['.signature.sig', Buffer.alloc(64)], ['.signature.sig', Buffer.alloc(64)]],
    ]) {
      const archive = makeStoredZip(entries);
      const archivePath = path.join(directory, `signature-${crypto.randomUUID()}.sigzip`);
      await fs.writeFile(archivePath, archive);
      const url = `https://registry.example/${path.basename(archivePath)}.sigzip`;
      const provider = { request: async () => responseFrom([archive]) };
      await assert.rejects(readOpenVSXSignature(url, provider, 'https://registry.example/api'));
    }
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('registry signing keys expire, revoke, and rotate through explicit local trust decisions', async () => {
  const fixture = createSignatureFixture();
  const packagePath = path.join(os.tmpdir(), `c2x-signed-package-${crypto.randomUUID()}.vsix`);
  const identity = `https://registry.example|${fixture.keyId}|${fixture.fingerprint}`;
  try {
    await fs.writeFile(packagePath, fixture.packageBytes);
    fixture.data.signatureTrust = {
      trusted: {
        [identity]: {
          registryOrigin: 'https://registry.example',
          keyId: fixture.keyId,
          fingerprint: fixture.fingerprint,
          expiresAt: new Date(Date.now() - 1).toISOString(),
        },
      },
      revoked: {},
    };
    await assert.rejects(
      fixture.service.verifyPackageSignature({ files: fixture.files }, packagePath),
      (error) => error.code === 'SIGNATURE_KEY_UNTRUSTED' && /approval expired/.test(error.message),
    );

    fixture.data.signatureTrust.trusted[identity] = {
      registryOrigin: 'https://registry.example',
      keyId: fixture.keyId,
      fingerprint: fixture.fingerprint,
      trustedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
    const rotated = crypto.generateKeyPairSync('ed25519');
    const rotatedFingerprint = crypto.createHash('sha256')
      .update(rotated.publicKey.export({ type: 'spki', format: 'der' }))
      .digest('hex');
    fixture.service.registryProvider.request = async (url) => url === fixture.files.publicKey
      ? responseFrom([rotated.publicKey.export({ type: 'spki', format: 'pem' })])
      : responseFrom([fixture.signatureArchive]);
    assert.equal((await fixture.service.signatureInfo({ files: fixture.files })).status, 'untrusted');
    await assert.rejects(
      fixture.service.trustSigningKey('publisher.sample', fixture.fingerprint),
      /key changed while approving/,
    );
    const approval = await fixture.service.trustSigningKey('publisher.sample', rotatedFingerprint);
    assert.equal(approval.status, 'trusted');
    const revocation = await fixture.service.revokeSigningKey('publisher.sample', rotatedFingerprint);
    assert.equal(revocation.status, 'revoked');

    await fixture.service.revokeSigningKey('publisher.sample', fixture.fingerprint);
    fixture.service.registryProvider.request = async (url) => url === fixture.files.publicKey
      ? responseFrom([fixture.keyPair.publicKey.export({ type: 'spki', format: 'pem' })])
      : responseFrom([fixture.signatureArchive]);
    await assert.rejects(
      fixture.service.verifyPackageSignature({ files: fixture.files }, packagePath),
      (error) => error.code === 'SIGNATURE_KEY_REVOKED',
    );
  } finally {
    await fs.rm(packagePath, { force: true });
  }
});

test('unsupported registry signature formats are reported instead of downgraded', async () => {
  const fixture = createSignatureFixture();
  const signature = await fixture.service.signatureInfo({
    files: {
      signature: 'https://registry.example/sample.sig',
      publicKey: fixture.files.publicKey,
    },
  });
  assert.equal(signature.status, 'unsupported');
  assert.match(signature.message, /no verification adapter is registered/);
  await assert.rejects(
    fixture.service.requireTrustedSigningKey({
      signature: 'https://registry.example/sample.sig',
      publicKey: fixture.files.publicKey,
    }),
    /Unsupported signature format/,
  );
});

test('missing or non-Ed25519 registry keys fail closed', async () => {
  const fixture = createSignatureFixture();
  fixture.service.registryProvider.request = async () => {
    throw new Error('Registry key endpoint is unavailable.');
  };
  await assert.rejects(
    fixture.service.requireTrustedSigningKey(fixture.files),
    /Registry key endpoint is unavailable/,
  );
  assert.equal((await fixture.service.signatureInfo({ files: fixture.files })).status, 'unavailable');

  const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  fixture.service.registryProvider.request = async () =>
    responseFrom([rsa.publicKey.export({ type: 'spki', format: 'pem' })]);
  const unsupportedKey = await fixture.service.signatureInfo({ files: fixture.files });
  assert.equal(unsupportedKey.status, 'unsupported');
  assert.match(unsupportedKey.message, /keys must be Ed25519/);
});

test('registry signature adapter registry supports additional registry-specific formats', () => {
  const adapters = new SignatureAdapterRegistry();
  const adapter = {
    matches: (files) => files.signatureFormat === 'test-registry-v1',
    loadKey: async () => ({}),
    verify: async () => ({ valid: true }),
  };
  adapters.register('test-registry-v1', adapter);
  assert.equal(adapters.resolve({
    signature: 'https://registry.example/sample.test-signature',
    publicKey: 'https://registry.example/sample.test-key',
    signatureFormat: 'test-registry-v1',
  }), adapter);
  assert.throws(() => adapters.register('incomplete', { verify: async () => ({ valid: true }) }), /matcher/);
});

test('cancelling an active download aborts it and removes the partial package', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-extension-cancel-test-'));
  const packageBytes = Buffer.from('unused checksum fixture');
  const fixture = createSignatureFixture({ packageBytes });
  fixture.service.app = { getPath: () => userData };
  fixture.service.diskSpaceProvider = async () => 300 * 1024 * 1024;
  const identity = `https://registry.example|${fixture.keyId}|${fixture.fingerprint}`;
  fixture.data.signatureTrust = {
    trusted: {
      [identity]: {
        registryOrigin: 'https://registry.example',
        keyId: fixture.keyId,
        fingerprint: fixture.fingerprint,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      },
    },
    revoked: {},
  };
  fixture.service.registryProvider.request = async (url) => {
    if (url === fixture.files.publicKey) {
      return responseFrom([fixture.keyPair.publicKey.export({ type: 'spki', format: 'pem' })]);
    }
    if (url === fixture.files.signature) return responseFrom([fixture.signatureArchive]);
    let timer;
    const body = new ReadableStream({
      start(controller) {
        timer = setInterval(() => controller.enqueue(Buffer.alloc(64 * 1024, 0x55)), 1);
      },
      cancel() {
        clearInterval(timer);
      },
    });
    return {
      status: 200,
      statusText: 'OK',
      headers: new Headers({ 'content-length': String(1024 * 1024) }),
      body,
    };
  };

  try {
    let reportStarted;
    const started = new Promise((resolve) => { reportStarted = resolve; });
    const installation = fixture.service.install('publisher.sample', { maximumPackageSizeMB: 10 }, (progress) => {
      if (progress.phase === 'downloading' && progress.bytesDownloaded > 0) reportStarted();
    });
    await started;
    assert.equal(fixture.service.cancelInstall('publisher.sample'), true);
    await assert.rejects(installation, /cancelled/i);
    assert.deepEqual(await fs.readdir(path.join(userData, 'extensions')), []);
    assert.deepEqual(fixture.service.listInstalled(), []);
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
  }
});

test('installed extension state is stored by full identifier and survives state changes', async () => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'c2x-extension-test-'));
  const data = {};
  const store = {
    get(key, fallback) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : fallback;
    },
    set(key, value) {
      data[key] = value;
    },
    delete(key) {
      delete data[key];
    },
  };
  const service = new ExtensionService({
    app: { getPath: () => userData },
    store,
    registryProvider: {},
  });
  const installedPath = path.join(userData, 'extensions', 'publisher.sample');
  await fs.mkdir(installedPath, { recursive: true });
  store.set('installed', {
    'publisher.sample': {
      id: 'publisher.sample',
      displayName: 'Sample',
      version: '1.0.0',
      enabled: true,
      installationPath: installedPath,
    },
  });

  try {
    assert.equal(service.listInstalled()[0].id, 'publisher.sample');
    const updated = await service.setEnabled('publisher.sample', false);
    assert.equal(updated.enabled, false);
    assert.equal(store.get('installed')['publisher.sample'].enabled, false);
    await service.uninstall('publisher.sample');
    assert.deepEqual(service.listInstalled(), []);
    await assert.rejects(fs.stat(installedPath), { code: 'ENOENT' });
  } finally {
    await fs.rm(userData, { recursive: true, force: true });
  }
});
