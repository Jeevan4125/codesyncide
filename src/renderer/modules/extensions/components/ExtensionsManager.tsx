import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Blocks,
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  HardDrive,
  LoaderCircle,
  PackageCheck,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type {
  ExtensionListing,
  ExtensionProgress,
  ExtensionSignatureInfo,
  InstalledExtension,
  ExtensionLogEntry,
  ExtensionConfigurationSetting,
  ExtensionStorageInfo,
} from "../../../electron.d";
import { useSettingValue } from "../../settings";
import { EditorTabManager } from "../../../components/ide/EditorManager/EditorTabManager";

type Section =
  | "Marketplace"
  | "Featured"
  | "Popular"
  | "Recently Updated"
  | "Installed"
  | "Enabled"
  | "Disabled"
  | "Built-in"
  | "Updates"
  | "Recommended";

type ExtensionDetails = ExtensionListing & {
  readme: string;
  changelog: string;
  changelogUrl: string | null;
  licenseUrl: string | null;
  sha256Available: boolean;
  downloadAvailable: boolean;
  downloadEligibility: {
    allowed: boolean;
    reason: string | null;
    sourceAvailable: boolean;
    checksumAvailable: boolean;
  };
  downloadedVersion: string | null;
  signature: ExtensionSignatureInfo;
  compatibility: {
    classification: ExtensionListing["classification"];
    status: string;
    c2x: string;
    vscode: string | null;
    reasons: string[];
  };
  manifest?: Record<string, unknown>;
};

const SECTIONS: Section[] = [
  "Marketplace",
  "Featured",
  "Popular",
  "Recently Updated",
  "Installed",
  "Enabled",
  "Disabled",
  "Built-in",
  "Updates",
  "Recommended",
];

const API = () => window.electronAPI?.extensions;
const getErrorMessage = (error: unknown, fallback: string) => {
  const message = error instanceof Error ? error.message : fallback;
  if (
    message.includes("No handler registered for 'extensions:") ||
    message.includes("Error invoking remote method 'extensions:")
  ) {
    return "The Extensions backend is not loaded in this C2X process. Restart C2X so Electron can register the Extensions IPC handlers.";
  }
  return message;
};
const formatDownloads = (value: number | null) => {
  if (value === null) return null;
  return new Intl.NumberFormat(undefined, { notation: "compact" }).format(value);
};
const PERMISSION_DESCRIPTIONS: Record<string, string> = {
  commands: "Register commands in the C2X command palette.",
  "window.message": "Display messages through C2X notifications.",
  "workspace.read": "Read workspace paths, file metadata, and file contents.",
  "workspace.write": "Create or modify files inside the active workspace.",
  "editor.read": "Read active editor and document metadata.",
  "editor.write": "Change editor text, selections, and cursor position.",
  "languages.configure": "Register language editing configuration in Monaco.",
  "diagnostics.publish": "Publish diagnostics through the C2X editor.",
  "terminal.create": "Create an extension-owned terminal process.",
  "terminal.write": "Write data to an extension-owned terminal.",
  "debug.output": "Write extension messages to the debug output.",
  "git.read": "Read Git status for the workspace.",
  "git.write": "Stage files or create commits.",
  "settings.read": "Read C2X or declared extension settings.",
  "settings.write": "Change C2X or declared extension settings.",
  "extensions.manage": "Enable or disable other installed extensions.",
  storage: "Persist extension-owned data in its isolated storage namespace.",
};

interface ExtensionsManagerProps {
  workspacePath: string | null;
}

const ExtensionsManager: React.FC<ExtensionsManagerProps> = ({ workspacePath }) => {
  const isDevelopmentBuild = import.meta.env.DEV;
  const registryUrl = String(useSettingValue("extensions.registryUrl"));
  const maximumPackageSizeMB = Number(useSettingValue("extensions.maxPackageSizeMB"));
  const autoUpdate = Boolean(useSettingValue("extensions.autoUpdate"));
  const [section, setSection] = useState<Section>("Marketplace");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [category, setCategory] = useState("");
  const [extensions, setExtensions] = useState<ExtensionListing[]>([]);
  const [installed, setInstalled] = useState<InstalledExtension[]>([]);
  const [updates, setUpdates] = useState<
    Array<{ id: string; currentVersion: string; availableVersion: string; releaseNotesUrl: string | null }>
  >([]);
  const [recommendations, setRecommendations] = useState<ExtensionListing[]>([]);
  const [totalSize, setTotalSize] = useState(0);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<ExtensionDetails | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [operationId, setOperationId] = useState<string | null>(null);
  const [progress, setProgress] = useState<ExtensionProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [extensionLogs, setExtensionLogs] = useState<ExtensionLogEntry[]>([]);
  const [storageInfo, setStorageInfo] = useState<ExtensionStorageInfo | null>(null);
  const [extensionConfiguration, setExtensionConfiguration] = useState<ExtensionConfigurationSetting[]>([]);
  const searchRequestVersion = useRef(0);
  const lastAutoUpdateBatch = useRef("");

  const installedById = useMemo(
    () => new Map(installed.map((extension) => [extension.id, extension])),
    [installed],
  );
  const updateById = useMemo(
    () => new Map(updates.map((update) => [update.id, update])),
    [updates],
  );
  const visibleExtensions = useMemo(() => {
    const filter = (items: ExtensionListing[]) =>
      query.trim()
        ? items.filter((item) =>
            `${item.displayName} ${item.name} ${item.publisher} ${item.description} ${item.id} ${item.categories.join(" ")} ${item.tags.join(" ")}`
              .toLowerCase()
              .includes(query.trim().toLowerCase()),
          )
        : items;

    switch (section) {
      case "Installed":
        return filter(installed);
      case "Enabled":
        return filter(installed.filter((item) => item.enabled));
      case "Disabled":
        return filter(installed.filter((item) => !item.enabled));
      case "Built-in":
        return [];
      case "Updates":
        return filter(updates
          .map((update) => installedById.get(update.id))
          .filter((item): item is InstalledExtension => Boolean(item)));
      case "Recommended":
        return filter(recommendations);
      case "Featured":
        return filter(extensions.filter((item) => item.featured === true));
      default:
        return filter(extensions);
    }
  }, [extensions, installed, installedById, query, recommendations, section, updates]);

  const availableCategories = useMemo(
    () => [...new Set(extensions.flatMap((extension) => extension.categories))].sort((a, b) => a.localeCompare(b)),
    [extensions],
  );

  const refreshInstalled = useCallback(async () => {
    const api = API();
    if (!api) throw new Error("Extension management is available in the C2X desktop application.");
    const registryResult = await api.setRegistry(registryUrl);
    if (!registryResult.success) throw new Error(registryResult.error || "Could not configure the extension registry.");
    const [installedResult, updatesResult, recommendationsResult] = await Promise.all([
      api.installed(),
      api.updates(),
      api.recommendations(workspacePath),
    ]);
    if (!installedResult.success) throw new Error(installedResult.error || "Could not load installed extensions.");
    if (!updatesResult.success) throw new Error(updatesResult.error || "Could not check for extension updates.");
    if (!recommendationsResult.success) {
      throw new Error(recommendationsResult.error || "Could not load workspace recommendations.");
    }
    setInstalled(installedResult.extensions || []);
    setUpdates(updatesResult.updates || []);
    setRecommendations(recommendationsResult.extensions || []);
  }, [registryUrl, workspacePath]);

  const refreshMarketplace = useCallback(
    async (searchText: string, startAt = 0, append = false) => {
      const api = API();
      if (!api) throw new Error("The extension marketplace is available in the C2X desktop application.");
      const registryResult = await api.setRegistry(registryUrl);
      if (!registryResult.success) throw new Error(registryResult.error || "Could not configure the extension registry.");
      const requestVersion = ++searchRequestVersion.current;
      const sortBy = section === "Popular"
        ? "downloadCount"
        : section === "Recently Updated"
          ? "timestamp"
          : "relevance";
      const result = await api.search({
        query: searchText,
        offset: startAt,
        size: 30,
        sortBy,
        ...(category ? { category } : {}),
      });
      if (!result.success) throw new Error(result.error || "Marketplace search failed.");
      if (requestVersion !== searchRequestVersion.current) return;
      setExtensions((previous) =>
        append ? [...previous, ...(result.extensions || [])] : result.extensions || [],
      );
      setTotalSize(result.totalSize || 0);
      setOffset(startAt);
    },
    [category, registryUrl, section],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await Promise.all([
        refreshInstalled(),
        refreshMarketplace(debouncedQuery),
      ]);
    } catch (refreshError) {
      setError(getErrorMessage(refreshError, "Could not refresh extensions."));
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, refreshInstalled, refreshMarketplace]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([refreshInstalled(), refreshMarketplace(debouncedQuery)])
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError, "Could not load extensions."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedQuery, refreshInstalled, refreshMarketplace]);

  useEffect(() => {
    const api = API();
    if (!api) return;
    return api.onProgress((nextProgress) => setProgress(nextProgress));
  }, []);

  useEffect(() => {
    let active = true;
    const installedExtension = selected ? installedById.get(selected.id) : undefined;
    setExtensionConfiguration([]);
    if (!selected || !installedExtension?.native) return () => { active = false; };
    void API()?.configuration(selected.id).then((result) => {
      if (!active) return;
      if (!result.success || !result.configuration) {
        setError(result.error || "Could not load extension settings.");
        return;
      }
      setExtensionConfiguration(result.configuration.settings);
    }).catch((configurationError: unknown) => {
      if (active) setError(getErrorMessage(configurationError, "Could not load extension settings."));
    });
    return () => { active = false; };
  }, [installedById, selected]);

  useEffect(() => {
    const api = API();
    if (!api) return;
    void api.logs().then((result) => {
      if (result.success && result.logs) setExtensionLogs(result.logs.slice(-200));
    }).catch((loadError: unknown) => {
      console.error("[Extensions] Could not load runtime logs:", loadError);
    });
    const removeLogListener = api.onLog((entry) => {
      setExtensionLogs((previous) => [...previous.slice(-199), entry]);
    });
    const removeStatusListener = api.onRuntimeStatus(({ id, status }) => {
      setInstalled((previous) => previous.map((extension) =>
        extension.id === id ? { ...extension, runtimeStatus: status } : extension,
      ));
    });
    return () => {
      removeLogListener();
      removeStatusListener();
    };
  }, []);

  const openDetails = useCallback(
    async (extension: ExtensionListing) => {
      const api = API();
      if (!api) return;
      setSelected(null);
      setDetailsLoading(true);
      setError(null);
      try {
        const installedExtension = installedById.has(extension.id);
        const hasUpdate = updateById.has(extension.id);
        const result = installedExtension && !hasUpdate
          ? await api.installedDetails(extension.id)
          : await api.details(extension.id);
        if (!result.success || !result.extension) {
          throw new Error(result.error || `Could not load details for ${extension.displayName}.`);
        }
        const detail = result.extension;
        if ("compatibility" in detail) {
          setSelected(detail);
        } else {
          setSelected({
            ...detail,
            changelog: "",
            changelogUrl: null,
            licenseUrl: null,
            sha256Available: Boolean(detail.integrity),
            downloadAvailable: false,
            downloadEligibility: {
              allowed: false,
              reason: "Installed package; marketplace download metadata is not available in the installed record.",
              sourceAvailable: false,
              checksumAvailable: false,
            },
            downloadedVersion: null,
            signature: detail.signatureVerification
              ? {
                  status: "trusted",
                  message: "Registry signature was verified during package validation.",
                  format: detail.signatureVerification.signatureFormat,
                  keyId: detail.signatureVerification.keyId,
                  fingerprint: detail.signatureVerification.keyFingerprint,
                }
              : { status: "unsigned", message: "No persisted registry signature verification result." },
            compatibility: {
              classification: detail.classification || (detail.native ? "native-c2x" : "unsupported"),
              status: detail.native ? "Partially Compatible" : "Unsupported",
              c2x: detail.native
                ? `Legacy C2X Native API ${String(detail.manifest?.c2xApiVersion || "")}; requires migration to the VS Code Extension API.`
                : "This package is not a supported C2X-native extension.",
              vscode: detail.engines.vscode || null,
              reasons: detail.native
                ? ["Runs through the legacy C2X host; it is not a VS Code extension."]
                : ["This package is not a supported C2X-native extension."],
            },
          });
        }
      } catch (detailError) {
        setError(getErrorMessage(detailError, "Could not load extension details."));
      } finally {
        setDetailsLoading(false);
      }
    },
    [installedById, updateById],
  );

  const runOperation = useCallback(
    async (
      id: string,
      operation: () => Promise<{ success: boolean; error?: string; warning?: string }>,
      successMessage: string,
    ) => {
      setOperationId(id);
      setError(null);
      setNotice(null);
      setProgress({ id, phase: "starting" });
      try {
        const result = await operation();
        if (!result.success) throw new Error(result.error || "Extension operation failed.");
        await refreshInstalled();
        setNotice(result.warning || successMessage);
        if (selected) {
          const next = await API()?.installedDetails(id);
          if (next?.success && next.extension) {
            setSelected({
              ...next.extension,
              changelog: selected.changelog,
              changelogUrl: selected.changelogUrl,
              licenseUrl: selected.licenseUrl,
              sha256Available: Boolean(next.extension.integrity),
              downloadAvailable: false,
              downloadEligibility: {
                allowed: false,
                reason: "Installed package; marketplace download metadata is not available in the installed record.",
                sourceAvailable: false,
                checksumAvailable: false,
              },
              downloadedVersion: null,
              signature: selected.signature,
              compatibility: selected.compatibility,
            });
          }
        }
      } catch (operationError) {
        setError(getErrorMessage(operationError, "Extension operation failed."));
      } finally {
        setOperationId(null);
        setProgress(null);
      }
    },
    [refreshInstalled, selected],
  );

  const install = (extension: ExtensionListing) =>
    runOperation(
      extension.id,
      () => API()!.install(extension.id, { maximumPackageSizeMB }),
      `${extension.displayName} installation completed. Review its C2X runtime status and permissions.`,
    );

  const downloadVsix = async (extension: ExtensionDetails) => {
    setOperationId(extension.id);
    setProgress({ id: extension.id, phase: "starting" });
    setError(null);
    setNotice(null);
    try {
      const api = API();
      if (!api) throw new Error("VSIX downloads are available in the C2X desktop application.");
      const result = await api.downloadVsix(extension.id, { maximumPackageSizeMB });
      if (!result.success || !result.downloadedPackage) {
        throw new Error(result.error || "VSIX download did not complete.");
      }
      setSelected({
        ...extension,
        downloadedVersion: result.downloadedPackage.version,
      });
      setNotice(
        `Downloaded and verified ${extension.id}@${result.downloadedPackage.version}. ` +
        `The VSIX is saved at ${result.downloadedPackage.path}. It is not installed or activated; ` +
        "this build does not include the Code OSS Extension Host.",
      );
    } catch (downloadError) {
      setError(getErrorMessage(downloadError, "VSIX download failed."));
    } finally {
      setOperationId(null);
      setProgress(null);
    }
  };

  const manageSigningKey = async (
    extension: ExtensionDetails,
    action: "trust" | "revoke",
    requestedFingerprint = extension.signature.fingerprint,
    requestedKeyId = extension.signature.keyId,
  ) => {
    const signature = extension.signature;
    if (!requestedFingerprint || !requestedKeyId || !signature.registry) return;
    const prompt = action === "trust"
      ? `Trust the registry signing key for ${extension.id}?\n\nRegistry: ${signature.registry}\nKey ID: ${requestedKeyId}\nSHA-256 fingerprint: ${requestedFingerprint}\n\nThis trusts the registry key on this device for 365 days. It does not approve the release or verify publisher identity.`
      : `Revoke this registry signing key on this device?\n\nKey ID: ${requestedKeyId}\nSHA-256 fingerprint: ${requestedFingerprint}`;
    if (!window.confirm(prompt)) return;
    setError(null);
    setNotice(null);
    try {
      const api = API();
      if (!api) throw new Error("Extension management is available in the C2X desktop application.");
      const result = action === "trust"
        ? await api.trustSigningKey(extension.id, requestedFingerprint)
        : await api.revokeSigningKey(extension.id, requestedFingerprint);
      if (!result.success) throw new Error(result.error || `Could not ${action} registry signing key.`);
      setNotice(action === "trust"
        ? `Trusted registry key ${requestedKeyId} locally for 365 days. This is registry verification, not publisher verification.`
        : `Revoked registry key ${requestedKeyId} on this device.`);
      const updated = await api.details(extension.id);
      if (!updated.success || !updated.extension) {
        throw new Error(updated.error || "Key policy changed, but refreshed extension details could not be loaded.");
      }
      setSelected(updated.extension);
    } catch (actionError) {
      setError(getErrorMessage(actionError, `Could not ${action} registry signing key.`));
    }
  };

  const uninstall = (extension: ExtensionListing) => {
    if (!window.confirm(`Uninstall ${extension.displayName}?`)) return;
    void runOperation(
      extension.id,
      () => API()!.uninstall(extension.id),
      `${extension.displayName} uninstalled.`,
    );
  };

  const setEnabled = (extension: InstalledExtension, enabled: boolean) =>
    runOperation(
      extension.id,
      () => API()!.setEnabled(extension.id, enabled),
      `${extension.displayName} marked ${enabled ? "enabled" : "disabled"}.`,
    );

  const reload = (extension: InstalledExtension) =>
    runOperation(
      extension.id,
      () => API()!.reload(extension.id),
      `${extension.displayName} reloaded.`,
    );

  const openExtensionFolder = async (extension: InstalledExtension) => {
    try {
      const result = await API()?.openFolder(extension.id);
      if (!result?.success) throw new Error(result?.error || "Could not open extension folder.");
      setNotice(`Opened the installed folder for ${extension.displayName}.`);
    } catch (actionError) {
      setError(getErrorMessage(actionError, "Could not open extension folder."));
    }
  };

  const copyExtensionId = async (extension: InstalledExtension) => {
    try {
      const result = await API()?.copyId(extension.id);
      if (!result?.success) throw new Error(result?.error || "Could not copy extension ID.");
      setNotice(`Copied ${result.id} to the clipboard.`);
    } catch (actionError) {
      setError(getErrorMessage(actionError, "Could not copy extension ID."));
    }
  };

  const loadStorageInfo = async (extension: InstalledExtension) => {
    try {
      const result = await API()?.storageInfo(extension.id);
      if (!result?.success || !result.storage) {
        throw new Error(result?.error || "Could not read extension storage usage.");
      }
      setStorageInfo(result.storage);
      return true;
    } catch (actionError) {
      setError(getErrorMessage(actionError, "Could not read extension storage usage."));
      return false;
    }
  };

  const clearExtensionData = async (extension: InstalledExtension) => {
    if (!window.confirm(
      `Clear ${extension.displayName}'s persistent data and reset its individual settings? Installed extension files will be preserved.${extension.enabled ? " The extension will be disabled and left disabled." : ""}`,
    )) return;
    try {
      if (extension.enabled) {
        const disabled = await API()?.setEnabled(extension.id, false);
        if (!disabled?.success) throw new Error(disabled?.error || "Could not safely disable the extension.");
      }
      const result = await API()?.clearData(extension.id);
      if (!result?.success) throw new Error(result?.error || "Could not clear extension data.");
      await refreshInstalled();
      if (!await loadStorageInfo(extension)) throw new Error("Data was cleared, but updated storage usage could not be loaded.");
      setNotice(`Cleared persistent data and individual settings for ${extension.displayName}.`);
    } catch (actionError) {
      setError(getErrorMessage(actionError, "Could not clear extension data."));
    }
  };

  const setExtensionSetting = async (setting: ExtensionConfigurationSetting, value: string | number | boolean) => {
    if (!selected) return;
    try {
      const result = await API()?.setConfiguration(selected.id, setting.id, value);
      if (!result?.success || !result.result) {
        throw new Error(result?.error || `Could not update ${setting.label}.`);
      }
      const updatedValue = result.result.value;
      setExtensionConfiguration((current) => current.map((item) =>
        item.id === setting.id ? { ...item, value: updatedValue, configured: true } : item,
      ));
      setNotice(`Updated ${setting.label}; the extension will read the new value immediately.`);
    } catch (settingError) {
      setError(getErrorMessage(settingError, `Could not update ${setting.label}.`));
    }
  };

  const resetExtensionSetting = async (setting: ExtensionConfigurationSetting) => {
    if (!selected) return;
    try {
      const result = await API()?.resetConfiguration(selected.id, setting.id);
      if (!result?.success || !result.result) {
        throw new Error(result?.error || `Could not reset ${setting.label}.`);
      }
      const defaultValue = result.result.value;
      setExtensionConfiguration((current) => current.map((item) =>
        item.id === setting.id
          ? { ...item, value: defaultValue, configured: false }
          : item,
      ));
      setNotice(`Reset ${setting.label} to its default value.`);
    } catch (settingError) {
      setError(getErrorMessage(settingError, `Could not reset ${setting.label}.`));
    }
  };

  const reportExtensionIssue = async (extension: InstalledExtension) => {
    try {
      const prepared = await API()?.issueReport(extension.id);
      if (!prepared?.success || !prepared.report) {
        throw new Error(prepared?.error || "Could not prepare an extension issue report.");
      }
      const reviewed = window.prompt(
        `Review or edit this sanitized report before copying it and opening the extension support page. No files, secrets, logs, or source code are attached.\nSupport destination: ${prepared.supportURL || "not configured"}`,
        prepared.report,
      );
      if (reviewed === null) return;
      const submitted = await API()?.submitIssueReport(extension.id, reviewed);
      if (!submitted?.success) {
        throw new Error(submitted?.error || "Could not copy the reviewed issue report.");
      }
      setNotice(submitted.openedSupport
        ? "Copied the reviewed report and opened the extension support page. Submit it there when ready."
        : "Copied the reviewed report. No support URL is configured for this extension.");
    } catch (actionError) {
      setError(getErrorMessage(actionError, "Could not prepare the issue report."));
    }
  };

  const loadDevelopmentExtension = async () => {
    setOperationId("development");
    setError(null);
    setNotice(null);
    try {
      const result = await API()?.loadDevelopment();
      if (!result?.success) throw new Error(result?.error || "Could not load unpacked extension.");
      if (result.canceled) return;
      await refreshInstalled();
      setNotice(`${result.extension?.displayName || "Development extension"} loaded. Review and grant its requested permissions before activation.`);
      if (result.extension) await openDetails(result.extension);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Could not load unpacked extension."));
    } finally {
      setOperationId(null);
    }
  };

  const updatePermissions = async (extension: ExtensionDetails, permissions: string[]) => {
    const requested = Array.isArray(extension.manifest?.permissions)
      ? extension.manifest.permissions.filter((permission): permission is string => typeof permission === "string")
      : [];
    if (permissions.some((permission) => !requested.includes(permission))) {
      setError("Only permissions declared by the extension can be granted.");
      return;
    }
    const granted = installedById.get(extension.id)?.grantedPermissions || [];
    const added = permissions.filter((permission) => !granted.includes(permission));
    const removed = granted.filter((permission) => !permissions.includes(permission));
    if (!added.length && !removed.length) return;
    if (!window.confirm(
      `${added.length ? `Grant to ${extension.displayName}:\n${added.map((permission) => `• ${permission}: ${PERMISSION_DESCRIPTIONS[permission] || "C2X API access."}`).join("\n")}` : ""}${added.length && removed.length ? "\n\n" : ""}${removed.length ? `Revoke from ${extension.displayName}:\n${removed.join(", ")}` : ""}\n\nPermission changes take effect in the extension host.`,
    )) return;
    try {
      const result = await API()?.grantPermissions(extension.id, permissions);
      if (!result?.success) throw new Error(result?.error || "Could not update extension permissions.");
      await refreshInstalled();
      setNotice(`Updated permissions for ${extension.displayName}.`);
    } catch (permissionError) {
      setError(getErrorMessage(permissionError, "Could not update extension permissions."));
    }
  };

  const updateAll = async () => {
    let updatedCount = 0;
    let failed = false;
    setError(null);
    setNotice(null);
    for (const update of updates) {
      const extension = installedById.get(update.id);
      if (!extension?.native) continue;
      setOperationId(update.id);
      setProgress({ id: update.id, phase: "starting" });
      try {
        const result = await API()!.install(update.id, { maximumPackageSizeMB });
        if (!result.success) throw new Error(result.error || `Update failed for ${update.id}.`);
        updatedCount += 1;
      } catch (updateError) {
        setError(getErrorMessage(updateError, `Update failed for ${update.id}.`));
        failed = true;
        break;
      }
    }
    setOperationId(null);
    setProgress(null);
    try {
      await refreshInstalled();
      if (!failed && updatedCount) {
        setNotice(`Updated ${updatedCount} extension${updatedCount === 1 ? "" : "s"}.`);
      }
    } catch (refreshError) {
      setError(getErrorMessage(refreshError, "Could not refresh extension updates."));
    }
  };

  useEffect(() => {
    if (!autoUpdate) {
      lastAutoUpdateBatch.current = "";
      return;
    }
    if (!updates.length || operationId) return;
    const batch = updates
      .filter((update) => installedById.get(update.id)?.native)
      .map((update) => `${update.id}@${update.availableVersion}`)
      .sort()
      .join(",");
    if (!batch || batch === lastAutoUpdateBatch.current) return;
    lastAutoUpdateBatch.current = batch;
    void updateAll();
  }, [autoUpdate, installedById, operationId, updates]);

  const loadMore = async () => {
    setLoading(true);
    setError(null);
    try {
      await refreshMarketplace(debouncedQuery, offset + extensions.length, true);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Could not load more extensions."));
    } finally {
      setLoading(false);
    }
  };

  const counts: Partial<Record<Section, number>> = {
    Installed: installed.length,
    Enabled: installed.filter((extension) => extension.enabled).length,
    Disabled: installed.filter((extension) => !extension.enabled).length,
    Updates: updates.length,
    Recommended: recommendations.length,
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-primary">
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-3">
        <Blocks size={18} className="text-secondary" />
        <h1 className="text-sm font-semibold">Extensions</h1>
        <div className="ml-auto flex items-center gap-2">
          {isDevelopmentBuild && (
            <button
              type="button"
              onClick={() => void loadDevelopmentExtension()}
              disabled={operationId !== null}
              title="Load an unpacked C2X extension and watch its source files"
              className="inline-flex items-center gap-1.5 rounded border border-border px-2.5 py-1 text-xs hover:bg-btn-hover disabled:opacity-50"
            >
              {operationId === "development"
                ? <LoaderCircle size={13} className="animate-spin" />
                : <FolderOpen size={13} />}
              Load Unpacked
            </button>
          )}
          {section === "Updates" && updates.some((update) => {
            const extension = installedById.get(update.id);
            return extension?.native;
          }) && (
            <button
              type="button"
              onClick={() => void updateAll()}
              disabled={operationId !== null}
              title="Update all enabled C2X-native extensions with available updates"
              className="rounded border border-border px-2.5 py-1 text-xs hover:bg-btn-hover disabled:opacity-50"
            >
              Update All
            </button>
          )}
          <button
            type="button"
            title="Refresh extensions"
            aria-label="Refresh extensions"
            onClick={() => void refresh()}
            disabled={loading}
            className="rounded p-1.5 text-secondary hover:bg-btn-hover hover:text-primary disabled:opacity-50"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav className="w-48 shrink-0 overflow-y-auto border-r border-border p-2" aria-label="Extension sections">
          {SECTIONS.map((item) => (
            <button
              type="button"
              key={item}
              onClick={() => {
                setSection(item);
                setSelected(null);
              }}
              aria-current={section === item ? "page" : undefined}
              className={`mb-0.5 flex w-full items-center justify-between rounded px-2.5 py-2 text-left text-xs ${
                section === item
                  ? "bg-btn-hover text-primary"
                  : "text-secondary hover:bg-btn-hover/70 hover:text-primary"
              }`}
            >
              <span>{item}</span>
              {counts[item] !== undefined && (
                <span className="text-[10px] text-secondary">{counts[item]}</span>
              )}
            </button>
          ))}
        </nav>

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-3">
            {selected ? (
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded p-1 text-secondary hover:bg-btn-hover hover:text-primary"
                aria-label="Back to extensions"
              >
                <ArrowLeft size={16} />
              </button>
            ) : (
              <div className="relative min-w-0 flex-1">
                <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-secondary" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setOffset(0);
                  }}
                  placeholder={`Search ${section.toLowerCase()}`}
                  aria-label={`Search ${section.toLowerCase()} extensions`}
                  className="h-8 w-full rounded border border-border bg-background pl-8 pr-8 text-xs text-primary outline-none focus:border-[var(--vsc-focusBorder)]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-secondary hover:text-primary"
                    aria-label="Clear search"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            )}
            {!selected && ["Marketplace", "Featured", "Popular", "Recently Updated"].includes(section) && (
              <select
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value);
                  setOffset(0);
                }}
                aria-label="Filter marketplace by category"
                className="h-8 max-w-40 rounded border border-border bg-background px-2 text-xs text-secondary outline-none focus:border-[var(--vsc-focusBorder)]"
              >
                <option value="">All categories</option>
                {availableCategories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            )}
            {selected && <span className="truncate text-xs text-secondary">{selected.id}</span>}
          </div>

          {(error || notice) && (
            <div
              role={error ? "alert" : "status"}
              className={`mx-4 mt-3 flex items-start gap-2 rounded border px-3 py-2 text-xs ${
                error ? "border-red-500/40 bg-red-500/10 text-red-300" : "border-green-500/40 bg-green-500/10 text-green-300"
              }`}
            >
              {error ? <AlertCircle size={14} className="mt-0.5 shrink-0" /> : <Check size={14} className="mt-0.5 shrink-0" />}
              <span>{error || notice}</span>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setNotice(null);
                }}
                aria-label="Dismiss message"
                className="ml-auto"
              >
                <X size={13} />
              </button>
            </div>
          )}

          {selected ? (
            <ExtensionDetailsView
              extension={selected}
              installed={installedById.get(selected.id)}
              update={updateById.get(selected.id)}
              busy={operationId === selected.id}
              progress={operationId === selected.id ? progress : null}
              onViewSettings={() => EditorTabManager.openEditor("settings")}
              onInstall={() => void install(selected)}
              onDownloadVsix={() => void downloadVsix(selected)}
              onTrustSigningKey={() => void manageSigningKey(selected, "trust")}
              onRevokeSigningKey={(fingerprint, keyId) => void manageSigningKey(selected, "revoke", fingerprint, keyId)}
              onUninstall={() => uninstall(selected)}
              onCancel={() => void API()?.cancelInstall(selected.id)}
              onEnable={(enabled) => {
                const item = installedById.get(selected.id);
                if (item) void setEnabled(item, enabled);
              }}
              onReload={() => {
                const item = installedById.get(selected.id);
                if (item) void reload(item);
              }}
              onPermissionsChange={(permissions) => void updatePermissions(selected, permissions)}
              logs={extensionLogs.filter((entry) => entry.id === selected.id)}
              onUpdate={() => void install(selected)}
              storageInfo={storageInfo?.id === selected.id ? storageInfo : null}
              extensionConfiguration={extensionConfiguration}
              onSetExtensionSetting={(setting, value) => void setExtensionSetting(setting, value)}
              onResetExtensionSetting={(setting) => void resetExtensionSetting(setting)}
              onOpenFolder={() => {
                const item = installedById.get(selected.id);
                if (item) void openExtensionFolder(item);
              }}
              onCopyId={() => {
                const item = installedById.get(selected.id);
                if (item) void copyExtensionId(item);
              }}
              onLoadStorage={() => {
                const item = installedById.get(selected.id);
                if (item) void loadStorageInfo(item);
              }}
              onClearData={() => {
                const item = installedById.get(selected.id);
                if (item) void clearExtensionData(item);
              }}
              onReportIssue={() => {
                const item = installedById.get(selected.id);
                if (item) void reportExtensionIssue(item);
              }}
            />
          ) : detailsLoading ? (
            <div className="flex flex-1 items-center justify-center gap-2 text-xs text-secondary">
              <LoaderCircle size={16} className="animate-spin" />
              Loading extension details…
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto">
              {loading && visibleExtensions.length === 0 ? (
                <div className="flex h-full items-center justify-center gap-2 text-xs text-secondary">
                  <LoaderCircle size={16} className="animate-spin" />
                  Loading {section.toLowerCase()}…
                </div>
              ) : visibleExtensions.length > 0 ? (
                <div className="divide-y divide-border">
                  {visibleExtensions.map((extension) => (
                    <ExtensionRow
                      key={extension.id}
                      extension={extension}
                      installed={installedById.get(extension.id)}
                      update={updateById.get(extension.id)}
                      busy={operationId === extension.id}
                      onOpen={() => void openDetails(extension)}
                    />
                  ))}
                </div>
              ) : (
                <div className="flex h-full min-h-56 flex-col items-center justify-center px-6 text-center">
                  <Blocks size={28} className="mb-3 text-secondary/60" />
                  <p className="text-sm font-medium">
                    {section === "Built-in"
                      ? "No built-in extensions"
                      : section === "Recommended"
                        ? "No workspace recommendations"
                        : section === "Marketplace" && !API()
                          ? "Marketplace unavailable"
                          : `No ${section.toLowerCase()} extensions found`}
                  </p>
                  <p className="mt-1 max-w-md text-xs text-secondary">
                    {section === "Built-in"
                      ? "This C2X installation does not bundle built-in extensions."
                      : section === "Recommended"
                        ? "Add extension IDs to .vscode/extensions.json in this workspace to see recommendations here."
                        : "Try another search or refresh the extension registry."}
                  </p>
                </div>
              )}

              {["Marketplace", "Featured", "Popular", "Recently Updated"].includes(section) &&
                extensions.length < totalSize &&
                visibleExtensions.length > 0 && (
                  <div className="flex justify-center border-t border-border p-3">
                    <button
                      type="button"
                      onClick={() => void loadMore()}
                      disabled={loading}
                      className="rounded border border-border px-3 py-1.5 text-xs text-secondary hover:bg-btn-hover hover:text-primary disabled:opacity-50"
                    >
                      {loading ? "Loading…" : "Load More"}
                    </button>
                  </div>
                )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

interface ExtensionRowProps {
  extension: ExtensionListing;
  installed?: InstalledExtension;
  update?: { availableVersion: string };
  busy: boolean;
  onOpen: () => void;
}

const ExtensionRow: React.FC<ExtensionRowProps> = ({ extension, installed, update, busy, onOpen }) => (
  <button
    type="button"
    onClick={onOpen}
    className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-btn-hover/40"
  >
    <ExtensionIcon extension={extension} />
    <span className="min-w-0 flex-1">
      <span className="flex items-center gap-2">
        <span className="truncate text-xs font-semibold">{extension.displayName}</span>
        <span className="shrink-0 text-[10px] text-secondary">{extension.version}</span>
        <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] ${
          extension.classification === "native-c2x"
            ? "bg-green-500/15 text-green-300"
            : "bg-amber-500/15 text-amber-200"
        }`}>{extension.classification || (installed?.native ? "native-c2x" : "unsupported")}</span>
        {extension.verifiedPublisher === true && <span className="shrink-0 rounded bg-blue-500/15 px-1.5 py-0.5 text-[9px] text-blue-300">Verified</span>}
        {installed && <PackageCheck size={13} className="shrink-0 text-green-400" aria-label="Installed" />}
        {update && <span className="shrink-0 rounded bg-blue-500/15 px-1.5 py-0.5 text-[9px] text-blue-300">Update to {update.availableVersion}</span>}
      </span>
      <span className="mt-0.5 block text-[10px] text-secondary">{extension.publisher}</span>
      <span className="mt-1 line-clamp-2 block text-[11px] leading-4 text-secondary">{extension.description || "No description provided."}</span>
      <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-secondary">
        {extension.categories.slice(0, 3).map((category) => <span key={category}>{category}</span>)}
        {extension.downloadCount !== null && <span>{formatDownloads(extension.downloadCount)} downloads</span>}
        {extension.rating !== null && <span className="inline-flex items-center gap-1"><Star size={10} />{extension.rating.toFixed(1)}</span>}
        {extension.updatedAt && <span>Updated {new Date(extension.updatedAt).toLocaleDateString()}</span>}
      </span>
    </span>
    {busy ? <LoaderCircle size={14} className="mt-1 animate-spin text-secondary" /> : <ChevronRight size={14} className="mt-1 text-secondary" />}
  </button>
);

interface ExtensionDetailsViewProps {
  extension: ExtensionDetails;
  installed?: InstalledExtension;
  update?: { availableVersion: string; releaseNotesUrl: string | null };
  busy: boolean;
  progress: ExtensionProgress | null;
  onViewSettings: () => void;
  onInstall: () => void;
  onDownloadVsix: () => void;
  onTrustSigningKey: () => void;
  onRevokeSigningKey: (fingerprint: string, keyId: string) => void;
  onCancel: () => void;
  onUninstall: () => void;
  onEnable: (enabled: boolean) => void;
  onReload: () => void;
  onPermissionsChange: (permissions: string[]) => void;
  onUpdate: () => void;
  logs: ExtensionLogEntry[];
  storageInfo: ExtensionStorageInfo | null;
  extensionConfiguration: ExtensionConfigurationSetting[];
  onSetExtensionSetting: (setting: ExtensionConfigurationSetting, value: string | number | boolean) => void;
  onResetExtensionSetting: (setting: ExtensionConfigurationSetting) => void;
  onOpenFolder: () => void;
  onCopyId: () => void;
  onLoadStorage: () => void;
  onClearData: () => void;
  onReportIssue: () => void;
}

const ExtensionDetailsView: React.FC<ExtensionDetailsViewProps> = ({
  extension,
  installed,
  update,
  busy,
  progress,
  onViewSettings,
  onInstall,
  onDownloadVsix,
  onTrustSigningKey,
  onRevokeSigningKey,
  onCancel,
  onUninstall,
  onEnable,
  onReload,
  onPermissionsChange,
  onUpdate,
  logs,
  storageInfo,
  extensionConfiguration,
  onSetExtensionSetting,
  onResetExtensionSetting,
  onOpenFolder,
  onCopyId,
  onLoadStorage,
  onClearData,
  onReportIssue,
}) => {
  const runtimeStatus = installed?.runtimeStatus;
  const runtimeActive = runtimeStatus?.state === "active" ||
    runtimeStatus?.state === "running" ||
    installed?.execution === "active";
  const signatureTrusted = extension.signature.status === "trusted";
  const signatureNeedsTrust = extension.signature.status === "untrusted" || extension.signature.status === "expired";
  const vscodeOnly = extension.compatibility.classification === "vscode-only";
  const packageSourceAvailable = extension.packageSourceAvailable === true;
  const downloadBlockedReason = extension.downloadEligibility.reason;
  const legacyNativePackage = extension.compatibility.classification === "native-c2x" &&
    extension.compatibility.status === "Partially Compatible";
  const nativeCompatible = legacyNativePackage ||
    (extension.compatibility.classification === "native-c2x" &&
      extension.compatibility.status === "Fully Compatible");
  const releaseNotApproved = extension.approvalStatus !== undefined &&
    extension.approvalStatus !== null &&
    extension.approvalStatus !== "approved";
  const signingKeyFingerprint = extension.signature.fingerprint;
  const signingKeyId = extension.signature.keyId;
  const [stringDrafts, setStringDrafts] = useState<Record<string, string>>({});

  return (
  <div className="min-h-0 flex-1 overflow-y-auto">
    <section className="border-b border-border px-5 py-5">
      <div className="flex items-start gap-4">
        <ExtensionIcon extension={extension} large />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold">{extension.displayName}</h2>
            {installed && <span className="rounded bg-green-500/15 px-2 py-0.5 text-[10px] text-green-300">Installed {installed.version}</span>}
            {extension.downloadedVersion === extension.version && (
              <span className="rounded bg-blue-500/15 px-2 py-0.5 text-[10px] text-blue-300">
                Downloaded · integrity verified {extension.downloadedVersion}
              </span>
            )}
            {extension.verifiedPublisher && <span className="rounded bg-blue-500/15 px-2 py-0.5 text-[10px] text-blue-300">Verified publisher</span>}
            {extension.approvalStatus && (
              <span className={`rounded px-2 py-0.5 text-[10px] ${
                extension.approvalStatus === "approved"
                  ? "bg-green-500/15 text-green-300"
                  : extension.approvalStatus === "rejected"
                    ? "bg-red-500/15 text-red-300"
                    : "bg-amber-500/15 text-amber-200"
              }`}>
                Registry release {extension.approvalStatus}
              </span>
            )}
            <span className={`rounded px-2 py-0.5 text-[10px] ${
              extension.compatibility.status === "Fully Compatible"
                ? "bg-green-500/15 text-green-300"
                : extension.compatibility.status === "Partially Compatible"
                  ? "bg-amber-500/15 text-amber-200"
                  : "bg-red-500/15 text-red-300"
            }`}>{extension.compatibility.status}</span>
            <span className="rounded border border-border px-2 py-0.5 text-[10px] text-secondary">{extension.compatibility.classification}</span>
          </div>
          <p className="mt-1 text-xs text-secondary">{extension.publisher} · {extension.version}</p>
          <p className="mt-3 max-w-3xl text-xs leading-5 text-secondary">{extension.description || "No description provided."}</p>
          {runtimeStatus?.error && (
            <p role="alert" className="mt-3 rounded border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {runtimeStatus.error}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {!installed ? (
              <>
              {packageSourceAvailable && (
                <>
                  <button
                    type="button"
                    onClick={onDownloadVsix}
                    disabled={busy || Boolean(downloadBlockedReason)}
                    title={downloadBlockedReason || "Download the VSIX after checksum and trusted registry-signature verification."}
                    className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-3 py-1.5 text-xs text-white hover:bg-blue-500 disabled:opacity-50"
                  >
                    {busy ? <LoaderCircle size={13} className="animate-spin" /> : <Download size={13} />}
                    {extension.downloadedVersion === extension.version ? "Download VSIX again" : "Download VSIX"}
                  </button>
                  {(vscodeOnly || !nativeCompatible) && (
                    <button
                      type="button"
                      disabled
                      title={extension.compatibility.c2x}
                      className="inline-flex items-center gap-1.5 rounded border border-border px-3 py-1.5 text-xs text-secondary disabled:opacity-60"
                    >
                      Install unavailable
                    </button>
                  )}
                </>
              )}
              {!vscodeOnly && (
              <button type="button" onClick={onInstall} disabled={busy || !nativeCompatible || !extension.sha256Available || !signatureTrusted || releaseNotApproved} title={!nativeCompatible ? extension.compatibility.c2x : releaseNotApproved ? `Registry release is ${extension.approvalStatus}.` : !signatureTrusted ? extension.signature.message : extension.compatibility.c2x} className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-3 py-1.5 text-xs text-white hover:bg-blue-500 disabled:opacity-50">
                {busy ? <LoaderCircle size={13} className="animate-spin" /> : <Download size={13} />}
                {!nativeCompatible
                  ? extension.compatibility.classification === "vscode-only"
                    ? "VS Code-only · not installable"
                    : extension.compatibility.classification === "standalone-tool"
                      ? "Standalone tool · not installable"
                      : "Unsupported package · not installable"
                  : !extension.sha256Available
                  ? "Install blocked: no checksum"
                  : releaseNotApproved
                    ? `Install blocked: release ${extension.approvalStatus}`
                  : signatureTrusted
                    ? "Install legacy C2X package"
                    : signatureNeedsTrust
                      ? "Trust signing key below to install"
                      : "Install blocked: signature unavailable"}
              </button>
              )}
              {packageSourceAvailable && downloadBlockedReason && (
                <p role="status" className="basis-full text-xs text-amber-200">
                  Download blocked: {downloadBlockedReason}
                </p>
              )}
              </>
            ) : (
              <>
                {update && installed.native && (
                  <button type="button" onClick={onUpdate} disabled={busy} title={extension.compatibility.c2x} className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-3 py-1.5 text-xs text-white hover:bg-blue-500 disabled:opacity-50">
                    {busy ? <LoaderCircle size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                    {`Update to ${update.availableVersion}`}
                  </button>
                )}
                <button type="button" onClick={() => onEnable(!installed.enabled)} disabled={busy} className="rounded border border-border px-3 py-1.5 text-xs hover:bg-btn-hover disabled:opacity-50">
                  {installed.enabled ? "Disable" : "Enable"}
                </button>
                <span className="rounded border border-border px-2 py-1.5 text-[10px] text-secondary">
                  {runtimeStatus?.state || (runtimeActive ? "active" : installed.enabled ? "inactive" : "disabled")}
                </span>
                {installed.native && (
                  <button type="button" onClick={onReload} disabled={busy || !installed.enabled} className="inline-flex items-center gap-1 rounded border border-border px-3 py-1.5 text-xs hover:bg-btn-hover disabled:opacity-50">
                    <RefreshCw size={12} /> Reload
                  </button>
                )}
                <button type="button" onClick={onUninstall} disabled={busy} className="inline-flex items-center gap-1.5 rounded border border-border px-3 py-1.5 text-xs text-secondary hover:bg-btn-hover hover:text-primary disabled:opacity-50">
                  <Trash2 size={13} /> Uninstall
                </button>
                <button type="button" onClick={onOpenFolder} disabled={busy} className="inline-flex items-center gap-1.5 rounded border border-border px-3 py-1.5 text-xs text-secondary hover:bg-btn-hover hover:text-primary disabled:opacity-50">
                  <FolderOpen size={13} /> Open Folder
                </button>
                <button type="button" onClick={onCopyId} disabled={busy} className="inline-flex items-center gap-1.5 rounded border border-border px-3 py-1.5 text-xs text-secondary hover:bg-btn-hover hover:text-primary disabled:opacity-50">
                  <Copy size={13} /> Copy ID
                </button>
                <button type="button" onClick={onLoadStorage} disabled={busy} className="inline-flex items-center gap-1.5 rounded border border-border px-3 py-1.5 text-xs text-secondary hover:bg-btn-hover hover:text-primary disabled:opacity-50">
                  <HardDrive size={13} /> Storage
                </button>
                <button type="button" onClick={onReportIssue} disabled={busy} className="inline-flex items-center gap-1.5 rounded border border-border px-3 py-1.5 text-xs text-secondary hover:bg-btn-hover hover:text-primary disabled:opacity-50">
                  <AlertCircle size={13} /> Report Issue
                </button>
              </>
            )}
            {extension.homepage && (
              <a href={extension.homepage} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded border border-border px-3 py-1.5 text-xs text-secondary hover:bg-btn-hover hover:text-primary">
                <ExternalLink size={12} /> Homepage
              </a>
            )}
            {extension.documentation && extension.documentation !== extension.homepage && (
              <a href={extension.documentation} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded border border-border px-3 py-1.5 text-xs text-secondary hover:bg-btn-hover hover:text-primary">
                <ExternalLink size={12} /> Documentation
              </a>
            )}
            {extension.repository && (
              <a href={extension.repository} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded border border-border px-3 py-1.5 text-xs text-secondary hover:bg-btn-hover hover:text-primary">
                <ExternalLink size={12} /> Repository
              </a>
            )}
            {extension.support && (
              <a href={extension.support} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded border border-border px-3 py-1.5 text-xs text-secondary hover:bg-btn-hover hover:text-primary">
                <ExternalLink size={12} /> Support
              </a>
            )}
            <button type="button" onClick={onViewSettings} className="rounded border border-border px-3 py-1.5 text-xs text-secondary hover:bg-btn-hover hover:text-primary">
              Open Settings
            </button>
          </div>
          {busy && progress && (
            <div className="mt-3 space-y-1.5 text-[11px] text-secondary" role="status" aria-live="polite">
              <div className="flex items-center gap-2">
                <span>
                  {progress.phase}
                  {progress.percent !== undefined ? ` · ${progress.percent}%` : ""}
                  {progress.error ? ` · ${progress.error}` : ""}
                  {progress.bytesDownloaded !== undefined
                    ? ` · ${(progress.bytesDownloaded / (1024 * 1024)).toFixed(1)} MB${progress.totalBytes !== undefined
                      ? ` / ${(progress.totalBytes / (1024 * 1024)).toFixed(1)} MB`
                      : " downloaded"}`
                    : ""}
                  {progress.bytesPerSecond
                    ? ` · ${(progress.bytesPerSecond / (1024 * 1024)).toFixed(1)} MB/s`
                    : ""}
                </span>
                {(progress.phase === "downloading" || progress.phase === "retrying") && (
                  <button type="button" onClick={onCancel} className="rounded border border-border px-2 py-0.5 hover:bg-btn-hover">
                    Cancel
                  </button>
                )}
              </div>
              {progress.totalBytes !== undefined && (
                <progress className="h-1 w-full accent-blue-500" max={progress.totalBytes} value={progress.bytesDownloaded || 0} />
              )}
            </div>
          )}
        </div>
      </div>
    </section>

    <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_250px]">
      <section>
        <h3 className="mb-2 text-xs font-semibold">Description</h3>
        <p className="whitespace-pre-wrap text-xs leading-5 text-secondary">{extension.description || "No description provided."}</p>
        {extension.screenshots && extension.screenshots.length > 0 && (
          <div className="mt-5">
            <h3 className="mb-2 text-xs font-semibold">Screenshots</h3>
            <div className="flex gap-3 overflow-x-auto">
              {extension.screenshots.map((screenshot) => (
                <a key={screenshot} href={screenshot} target="_blank" rel="noreferrer" className="shrink-0">
                  <img src={screenshot} alt={`${extension.displayName} screenshot`} loading="lazy" className="max-h-64 max-w-xl rounded border border-border object-contain" />
                </a>
              ))}
            </div>
          </div>
        )}
        {extension.changelog && (
          <div className="mt-6">
            <h3 className="mb-2 text-xs font-semibold">Release notes</h3>
            <pre className="whitespace-pre-wrap break-words rounded border border-border bg-topbar p-3 font-sans text-xs leading-5 text-secondary">{extension.changelog}</pre>
          </div>
        )}
        {extension.readme && (
          <div className="mt-6">
            <h3 className="mb-2 text-xs font-semibold">README</h3>
            <pre className="whitespace-pre-wrap break-words rounded border border-border bg-topbar p-3 font-sans text-xs leading-5 text-secondary">{extension.readme}</pre>
          </div>
        )}
        {installed?.native && (
          <div className="mt-6">
            <h3 className="mb-2 text-xs font-semibold">Native C2X permissions</h3>
            <div className="space-y-2">
              {(Array.isArray(extension.manifest?.permissions) ? extension.manifest.permissions : []).map((permission) => (
                <div key={String(permission)} className="flex items-start gap-2 rounded border border-border p-2">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium">{String(permission)}</span>
                    <span className="mt-0.5 block text-[10px] text-secondary">
                      {PERMISSION_DESCRIPTIONS[String(permission)] || "Access to the corresponding C2X API."}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const granted = installed.grantedPermissions || [];
                      const next = granted.includes(String(permission))
                        ? granted.filter((item) => item !== permission)
                        : [...granted, String(permission)];
                      onPermissionsChange(next);
                    }}
                    className={`shrink-0 rounded px-2 py-1 text-[10px] disabled:opacity-50 ${
                      installed.grantedPermissions?.includes(String(permission))
                        ? "bg-green-500/15 text-green-300"
                        : "bg-amber-500/15 text-amber-200"
                    }`}
                  >
                    {installed.grantedPermissions?.includes(String(permission)) ? "Revoke" : "Grant"}
                  </button>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[10px] text-secondary">Extensions run in a sandboxed renderer with no Node.js integration. These permissions gate access to C2X services.</p>
          </div>
        )}
        {installed?.native && (
          <div className="mt-6">
            <h3 className="mb-2 text-xs font-semibold">Extension settings</h3>
            {extensionConfiguration.length ? (
              <div className="space-y-3">
                {extensionConfiguration.map((setting) => {
                  const draft = stringDrafts[setting.id];
                  const inputValue = draft ?? String(setting.value);
                  return (
                    <div key={setting.id} className="rounded border border-border p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <label htmlFor={`extension-setting-${setting.id}`} className="text-[11px] font-medium">{setting.label}</label>
                          {setting.description && <p className="mt-1 text-[10px] text-secondary">{setting.description}</p>}
                          <p className="mt-1 break-all font-mono text-[9px] text-secondary">{setting.id}</p>
                        </div>
                        {setting.configured && (
                          <button type="button" onClick={() => onResetExtensionSetting(setting)} className="shrink-0 rounded border border-border px-2 py-1 text-[10px] hover:bg-btn-hover">
                            Reset
                          </button>
                        )}
                      </div>
                      <div className="mt-2">
                        {setting.type === "boolean" ? (
                          <label className="inline-flex items-center gap-2 text-[11px]">
                            <input
                              id={`extension-setting-${setting.id}`}
                              type="checkbox"
                              checked={Boolean(setting.value)}
                              onChange={(event) => onSetExtensionSetting(setting, event.currentTarget.checked)}
                            />
                            {setting.value ? "Enabled" : "Disabled"}
                          </label>
                        ) : setting.options?.length ? (
                          <select
                            id={`extension-setting-${setting.id}`}
                            value={String(setting.value)}
                            onChange={(event) => onSetExtensionSetting(setting, event.currentTarget.value)}
                            className="w-full rounded border border-border bg-topbar px-2 py-1.5 text-[11px] text-primary"
                          >
                            {setting.options.map((option) => <option key={option} value={option}>{option}</option>)}
                          </select>
                        ) : (
                          <input
                            id={`extension-setting-${setting.id}`}
                            type={setting.type === "number" ? "number" : "text"}
                            min={setting.minimum}
                            max={setting.maximum}
                            value={inputValue}
                            onChange={(event) => setStringDrafts((drafts) => ({ ...drafts, [setting.id]: event.currentTarget.value }))}
                            onBlur={(event) => {
                              const raw = event.currentTarget.value;
                              if (setting.type === "number") {
                                const numericValue = Number(raw);
                                if (raw && Number.isFinite(numericValue)) onSetExtensionSetting(setting, numericValue);
                              } else {
                                onSetExtensionSetting(setting, raw);
                              }
                              setStringDrafts((drafts) => {
                                const next = { ...drafts };
                                delete next[setting.id];
                                return next;
                              });
                            }}
                            className="w-full rounded border border-border bg-topbar px-2 py-1.5 text-[11px] text-primary"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : <p className="text-[10px] text-secondary">This extension declares no settings.</p>}
          </div>
        )}
        {installed && storageInfo && (
          <div className="mt-6 rounded border border-border p-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-xs font-semibold">Extension storage</h3>
              <button type="button" onClick={onClearData} disabled={busy} className="rounded border border-border px-2 py-1 text-[10px] text-secondary hover:bg-btn-hover disabled:opacity-50">
                Clear storage and settings
              </button>
            </div>
            <p className="mt-2 text-[10px] text-secondary">
              Persistent data: {(storageInfo.storageBytes / 1024).toFixed(1)} KB · Installed files: {(storageInfo.installedBytes / (1024 * 1024)).toFixed(2)} MB
            </p>
            <p className="mt-1 break-all text-[10px] text-secondary">Storage location: {storageInfo.storageDirectory}</p>
            <p className="mt-2 text-[10px] font-medium">Stored data files</p>
            {storageInfo.files.length ? storageInfo.files.map((file) => (
              <p key={file.name} className="break-all text-[10px] text-secondary">{file.name} · {(file.sizeBytes / 1024).toFixed(1)} KB</p>
            )) : <p className="text-[10px] text-secondary">No persistent files.</p>}
            <p className="mt-2 text-[10px] font-medium">Individual settings</p>
            {storageInfo.settings.length ? storageInfo.settings.map((setting) => (
              <p key={setting.id} className="break-all text-[10px] text-secondary">
                {setting.id} · {setting.type} · {setting.configured ? "customized" : "default"}
              </p>
            )) : <p className="text-[10px] text-secondary">No declared settings.</p>}
          </div>
        )}
      </section>

      <aside className="space-y-4 text-xs">
        {installed?.native && (
          <div>
            <h3 className="mb-2 font-semibold">Extension runtime logs</h3>
            <div className="max-h-48 space-y-1 overflow-y-auto rounded border border-border bg-topbar p-2 font-mono text-[10px]" aria-live="polite">
              {logs.length ? logs.slice(-30).map((entry, index) => (
                <div key={`${entry.timestamp}-${index}`} className={entry.level === "error" ? "text-red-300" : "text-secondary"}>
                  <p>{new Date(entry.timestamp).toLocaleTimeString()} {entry.message}</p>
                  {entry.stack && (
                    <details className="mt-1 whitespace-pre-wrap break-words text-[9px] text-secondary">
                      <summary className="cursor-pointer">Stack trace</summary>
                      {entry.stack}
                    </details>
                  )}
                </div>
              )) : <p className="text-secondary">No extension runtime messages.</p>}
            </div>
          </div>
        )}
        <div>
          <h3 className="mb-2 font-semibold">Details</h3>
          <dl className="space-y-2 text-secondary">
            <div className="flex justify-between gap-3"><dt>Identifier</dt><dd className="break-all text-right text-primary">{extension.id}</dd></div>
            <div className="flex justify-between gap-3"><dt>Version</dt><dd className="text-primary">{extension.version}</dd></div>
            <div className="flex justify-between gap-3"><dt>Registry</dt><dd className="text-primary">{extension.registry}</dd></div>
            {extension.updatedAt && <div className="flex justify-between gap-3"><dt>Updated</dt><dd className="text-right text-primary">{new Date(extension.updatedAt).toLocaleDateString()}</dd></div>}
            {extension.packageSizeBytes !== null && extension.packageSizeBytes !== undefined && <div className="flex justify-between gap-3"><dt>Package size</dt><dd className="text-primary">{(extension.packageSizeBytes / (1024 * 1024)).toFixed(2)} MB</dd></div>}
            {extension.downloadCount !== null && <div className="flex justify-between gap-3"><dt>Downloads</dt><dd className="text-primary">{formatDownloads(extension.downloadCount)}</dd></div>}
            {extension.rating !== null && <div className="flex justify-between gap-3"><dt>Rating</dt><dd className="text-primary">{extension.rating.toFixed(1)} / 5{extension.ratingCount ? ` (${extension.ratingCount})` : ""}</dd></div>}
            <div className="flex justify-between gap-3"><dt>Publisher</dt><dd className="text-right text-primary">{extension.publisher}{extension.verifiedPublisher === true ? " · Verified" : extension.verifiedPublisher === false ? " · Unverified" : " · Status not reported"}</dd></div>
            <div className="flex justify-between gap-3"><dt>C2X API</dt><dd className="text-right text-primary">{extension.c2xApiVersion || extension.manifest?.c2xApiVersion?.toString() || "Not declared in registry metadata"}</dd></div>
            <div><dt className="mb-1">Categories</dt><dd className="text-primary">{extension.categories.length ? extension.categories.join(", ") : "Not provided"}</dd></div>
            <div><dt className="mb-1">Dependencies</dt><dd className="text-primary">{extension.dependencies.length ? extension.dependencies.join(", ") : "None declared"}</dd></div>
            {extension.engines.vscode && <div><dt className="mb-1">VS Code engine</dt><dd className="text-primary">{extension.engines.vscode}</dd></div>}
          </dl>
        </div>

        <div>
          <h3 className="mb-2 font-semibold">Compatibility & security</h3>
          <p className={`mb-2 font-medium ${
            extension.compatibility.status === "Fully Compatible"
              ? "text-green-300"
              : extension.compatibility.status === "Partially Compatible"
                ? "text-amber-200"
                : "text-red-300"
          }`}>
            {extension.compatibility.classification} · {extension.compatibility.status}
          </p>
          <p className="mb-2 text-secondary">C2X: {extension.compatibility?.c2x || "Extension execution is not available in this build."}</p>
          <p className="mb-2 text-secondary">VS Code: {extension.compatibility?.vscode || extension.engines.vscode || "Not specified"}</p>
          {extension.compatibility.reasons.map((reason) => <p key={reason} className="mb-2 text-secondary">{reason}</p>)}
          <p className="flex items-start gap-1.5 text-secondary">
            <ShieldCheck size={13} className="mt-0.5 shrink-0 text-green-400" />
            {installed?.native
              ? "C2X-native code runs in an isolated renderer with only permission-checked C2X APIs."
              : "SHA-256 integrity and registry signature are checked independently before extraction."}
          </p>
          <div className="mt-3 rounded border border-border p-2.5">
            <p className="font-medium text-primary">Registry signing-key trust: {extension.signature.status}</p>
            <p className="mt-1 break-words text-secondary">{extension.signature.message}</p>
            <p className="mt-1 text-secondary">
              Registry release approval: {extension.approvalStatus || "not reported"}.
              Local signing-key trust is a separate per-device decision.
            </p>
            <p className="mt-1 text-secondary">
              Package SHA-256 checksum: {extension.sha256Available ? "provided; checked on download" : "missing; download blocked"}.
              Package signature: checked against this key only after download.
            </p>
            {extension.signature.format && <p className="mt-1 text-secondary">Format: {extension.signature.format}</p>}
            {extension.signature.fingerprint && <p className="mt-1 break-all text-secondary">SHA-256 key fingerprint: {extension.signature.fingerprint}</p>}
            {signatureNeedsTrust && extension.signature.fingerprint && (
              <button type="button" onClick={onTrustSigningKey} disabled={busy} className="mt-2 rounded border border-border px-2.5 py-1 text-[11px] text-primary hover:bg-btn-hover disabled:opacity-50">
                {extension.signature.status === "expired" ? "Trust this key again" : "Review and trust registry key"}
              </button>
            )}
            {signatureTrusted && signingKeyFingerprint && signingKeyId && (
              <button type="button" onClick={() => onRevokeSigningKey(signingKeyFingerprint, signingKeyId)} disabled={busy} className="mt-2 rounded border border-border px-2.5 py-1 text-[11px] text-secondary hover:bg-btn-hover disabled:opacity-50">
                Revoke key on this device
              </button>
            )}
            {extension.signature.knownKeys?.filter((key) => key.fingerprint !== extension.signature.fingerprint).map((key) => (
              <div key={key.fingerprint} className="mt-2 border-t border-border pt-2">
                <p className="break-all text-secondary">{key.status}: {key.keyId} · {key.fingerprint}</p>
                {(key.status === "trusted" || key.status === "expired") && (
                  <button type="button" onClick={() => onRevokeSigningKey(key.fingerprint, key.keyId)} disabled={busy} className="mt-1 rounded border border-border px-2 py-1 text-[10px] text-secondary hover:bg-btn-hover disabled:opacity-50">
                    Revoke stored key
                  </button>
                )}
              </div>
            ))}
            <p className="mt-2 text-secondary">Trust is local to this device, expires after 365 days, and authenticates the registry’s package assertion—not the extension publisher or its release approval.</p>
          </div>
          {installed?.native ? (
            <div className="mt-2 space-y-1 text-secondary">
              <p>Granted permissions: {installed.grantedPermissions?.length ? installed.grantedPermissions.join(", ") : "None"}</p>
              <p>Dependencies:</p>
              {installed.dependencyStatus?.length ? installed.dependencyStatus.map((dependency) => (
                <p key={dependency.id} className={dependency.enabled ? "text-green-300" : "text-amber-200"}>
                  {dependency.id}: {dependency.active ? "active" : dependency.enabled ? "enabled, inactive" : dependency.installed ? "disabled" : "missing"}
                </p>
              )) : <p>None declared</p>}
              {installed.development && <p className="text-blue-300">Unpacked development extension · source changes reload automatically</p>}
            </div>
          ) : (
            <>
              <p className="mt-2 text-secondary">Permissions: none granted; third-party code is not activated.</p>
              <p className="mt-2 text-secondary">Dependencies: {extension.dependencies.length ? extension.dependencies.join(", ") : "None declared"}</p>
            </>
          )}
        </div>

        {(extension.changelogUrl || extension.licenseUrl) && (
          <div className="flex flex-col gap-2">
            {extension.changelogUrl && <a href={extension.changelogUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-300 hover:underline">Release notes <ExternalLink size={11} /></a>}
            {extension.licenseUrl && <a href={extension.licenseUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-300 hover:underline">License <ExternalLink size={11} /></a>}
          </div>
        )}

        {installed?.native && runtimeStatus?.error && (
          <div className="rounded border border-red-500/30 bg-red-500/10 p-3 text-red-200">
            <p className="font-medium">Runtime error</p>
            <p className="mt-1 break-words leading-4">{runtimeStatus.error}</p>
          </div>
        )}
      </aside>
    </div>
  </div>
  );
};

const ExtensionIcon: React.FC<{ extension: ExtensionListing; large?: boolean }> = ({ extension, large = false }) => (
  <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-topbar ${large ? "h-14 w-14" : "h-9 w-9"}`}>
    {extension.iconUrl ? (
      <img src={extension.iconUrl} alt="" className="h-full w-full object-contain" loading="lazy" />
    ) : (
      <Blocks size={large ? 24 : 18} className="text-secondary" />
    )}
  </span>
);

export default ExtensionsManager;
