const path = require('node:path');

const C2X_API_VERSION = '1.0.0';
const MANIFEST_FILE = 'c2x-extension.json';
const PERMISSIONS = new Set([
  'commands',
  'window.message',
  'workspace.read',
  'workspace.write',
  'editor.read',
  'editor.write',
  'languages.configure',
  'diagnostics.publish',
  'terminal.create',
  'terminal.write',
  'debug.output',
  'git.read',
  'git.write',
  'settings.read',
  'settings.write',
  'extensions.manage',
  'storage',
]);
const ACTIVATION_EVENTS = new Set([
  'onStartup',
  'onStartupFinished',
  'workspaceFolderOpen',
  'onWorkspaceOpen',
  'onFileOpen',
]);
const ACTIVATION_EVENT_PATTERNS = [
  /^onCommand:[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/,
  /^onLanguage:[a-zA-Z0-9][a-zA-Z0-9._+-]{0,63}$/,
  /^onView:[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/,
];
const EXTENSION_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}\.[a-z0-9][a-z0-9_-]{0,63}$/;
const COMMAND_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateNativeExtensionManifest(value) {
  const errors = [];
  if (!isPlainObject(value)) {
    throw new TypeError('C2X extension manifest must be a JSON object.');
  }

  const stringField = (name, { required = true, maxLength = 256 } = {}) => {
    const field = value[name];
    if (typeof field !== 'string' || (required && !field.trim()) || field.length > maxLength) {
      errors.push(`${name} must be a ${required ? 'non-empty ' : ''}string no longer than ${maxLength} characters.`);
      return '';
    }
    return field.trim();
  };

  const id = stringField('id', { maxLength: 129 }).toLowerCase();
  if (id && !EXTENSION_ID_PATTERN.test(id)) errors.push('id must use publisher.name format.');

  const name = stringField('name', { maxLength: 100 });
  const publisher = stringField('publisher', { maxLength: 64 }).toLowerCase();
  if (id && publisher && id.split('.')[0] !== publisher) {
    errors.push('publisher must match the first segment of id.');
  }

  const version = stringField('version', { maxLength: 64 });
  if (version && !SEMVER_PATTERN.test(version)) errors.push('version must be a valid semantic version.');

  const description = stringField('description', { required: false, maxLength: 2000 });
  const main = stringField('main', { maxLength: 256 });
  if (main) {
    const normalized = main.replace(/\\/g, '/');
    const resolved = path.posix.normalize(normalized);
    if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized) ||
        resolved === '..' || resolved.startsWith('../') || resolved !== normalized ||
        !/\.(?:mjs|js)$/.test(normalized)) {
      errors.push('main must be a normalized relative .js or .mjs entry point within the extension package.');
    }
  }

  const c2xApiVersion = stringField('c2xApiVersion', { maxLength: 64 });
  if (c2xApiVersion && !/^(?:\^|~)?1\.\d+\.\d+$/.test(c2xApiVersion)) {
    errors.push(`c2xApiVersion must be compatible with C2X Extension API ${C2X_API_VERSION}.`);
  }

  const activationEvents = value.activationEvents;
  if (!Array.isArray(activationEvents) ||
      activationEvents.some((event) => typeof event !== 'string' ||
        (!ACTIVATION_EVENTS.has(event) &&
          !ACTIVATION_EVENT_PATTERNS.some((pattern) => pattern.test(event))))) {
    errors.push('activationEvents must contain supported C2X activation events.');
  }

  const dependencies = value.dependencies ?? [];
  if (!Array.isArray(dependencies) ||
      dependencies.some((dependency) => typeof dependency !== 'string' || !EXTENSION_ID_PATTERN.test(dependency)) ||
      new Set(dependencies).size !== dependencies.length) {
    errors.push('dependencies must be a unique array of publisher.name extension identifiers.');
  }

  const permissions = value.permissions;
  if (!Array.isArray(permissions) ||
      permissions.some((permission) => typeof permission !== 'string' || !PERMISSIONS.has(permission)) ||
      new Set(permissions).size !== permissions.length) {
    errors.push(`permissions must be a unique array of supported permissions: ${[...PERMISSIONS].join(', ')}.`);
  }

  const contributes = value.contributes ?? {};
  if (!isPlainObject(contributes)) {
    errors.push('contributes must be an object.');
  } else {
    const commands = contributes.commands ?? [];
    if (!Array.isArray(commands)) {
      errors.push('contributes.commands must be an array.');
    } else {
      const commandIds = new Set();
      for (const command of commands) {
        if (!isPlainObject(command) ||
            typeof command.command !== 'string' ||
            !COMMAND_ID_PATTERN.test(command.command) ||
            typeof command.title !== 'string' ||
            !command.title.trim() ||
            command.title.length > 120 ||
            (id && !command.command.startsWith(`${id}.`)) ||
            commandIds.has(command.command)) {
          errors.push('Each contributed command needs a unique id prefixed by the extension id and a non-empty title.');
          break;
        }
        commandIds.add(command.command);
      }
      if (Array.isArray(activationEvents)) {
        for (const event of activationEvents) {
          if (typeof event === 'string' && event.startsWith('onCommand:') &&
              !commandIds.has(event.slice('onCommand:'.length))) {
            errors.push(`Activation event ${event} must reference a contributed command.`);
          }
        }
      }
    }
    const extensionSettings = contributes.extensionSettings ?? [];
    const invalidExtensionSettings = !Array.isArray(extensionSettings) ||
      extensionSettings.some((setting) => !isPlainObject(setting) ||
        typeof setting.id !== 'string' ||
        !setting.id.startsWith(`${id}.`) ||
        typeof setting.type !== 'string' ||
        !['boolean', 'string', 'number'].includes(setting.type) ||
        typeof setting.label !== 'string' ||
        !setting.label.trim() ||
        setting.label.length > 120 ||
        (setting.description !== undefined &&
          (typeof setting.description !== 'string' || setting.description.length > 500)) ||
        (setting.type === 'boolean' && typeof setting.default !== 'boolean') ||
        (setting.type === 'string' && typeof setting.default !== 'string') ||
        (setting.type === 'number' &&
          (typeof setting.default !== 'number' || !Number.isFinite(setting.default) ||
            (setting.minimum !== undefined && !Number.isFinite(setting.minimum)) ||
            (setting.maximum !== undefined && !Number.isFinite(setting.maximum)) ||
            (setting.minimum !== undefined && setting.maximum !== undefined && setting.minimum > setting.maximum) ||
            (setting.minimum !== undefined && setting.default < setting.minimum) ||
            (setting.maximum !== undefined && setting.default > setting.maximum))) ||
        (setting.options !== undefined &&
          (setting.type !== 'string' ||
            !Array.isArray(setting.options) ||
            setting.options.length < 1 ||
            setting.options.length > 50 ||
            setting.options.some((option) => typeof option !== 'string' || !option.trim() || option.length > 120) ||
            new Set(setting.options).size !== setting.options.length ||
            !setting.options.includes(setting.default))));
    if (contributes.extensionSettings !== undefined && invalidExtensionSettings) {
      errors.push('contributes.extensionSettings must contain namespaced typed setting definitions.');
    }
  }

  if (errors.length) throw new TypeError(`Invalid C2X extension manifest: ${errors.join(' ')}`);
  return Object.freeze({
    id,
    name,
    publisher,
    version,
    description,
    main,
    c2xApiVersion,
    activationEvents: [...activationEvents],
    dependencies: dependencies.map((dependency) => dependency.toLowerCase()),
    permissions: [...permissions],
    contributes: {
      ...contributes,
      commands: [...(contributes.commands ?? [])].map((command) => ({ ...command })),
      extensionSettings: [...(contributes.extensionSettings ?? [])].map((setting) => ({ ...setting })),
    },
  });
}

module.exports = {
  ACTIVATION_EVENT_PATTERNS,
  ACTIVATION_EVENTS,
  C2X_API_VERSION,
  EXTENSION_ID_PATTERN,
  MANIFEST_FILE,
  PERMISSIONS,
  validateNativeExtensionManifest,
};
