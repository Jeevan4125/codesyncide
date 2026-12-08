import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  AlertCircle,
  Camera,
  Check,
  Cable,
  ChevronDown,
  Circle,
  Download,
  ExternalLink,
  Loader2,
  Home,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Pencil,
  Pause,
  Play,
  RefreshCw,
  RotateCw,
  Search,
  Settings,
  Smartphone,
  Square,
  Terminal,
  Trash2,
  Usb,
  X,
} from 'lucide-react';
import type {
  AndroidDeviceInfo,
  AndroidDeviceProfile,
  AndroidSdkInfo,
  AndroidSdkInstallEvent,
  AndroidSystemImage,
  FlutterEvent,
  FlutterProjectInfo,
  FlutterSdkInfo,
  ScrcpyEvent,
  ScrcpyInfo,
  ScrcpySession,
} from '../../electron.d';
import LoadingIndicator, { LoadingIndicatorStatus } from '../LoadingIndicator';

type PanelTab = 'devices' | 'mirror' | 'output' | 'preview' | 'logcat' | 'settings';
type LogLevel = 'all' | 'verbose' | 'debug' | 'info' | 'warning' | 'error';

interface AndroidEmulatorPanelProps {
  isOpen: boolean;
  initialTab: PanelTab;
  workspacePath: string | null;
  activeFilePath: string | null;
  width: number;
  onClose: () => void;
  onResizeStart: (event: React.MouseEvent<HTMLDivElement>) => void;
}

const LOG_LEVELS: Array<{ value: LogLevel; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'verbose', label: 'Verbose' },
  { value: 'debug', label: 'Debug' },
  { value: 'info', label: 'Info' },
  { value: 'warning', label: 'Warning' },
  { value: 'error', label: 'Error' },
];

const DEVICE_PROFILE_DETAILS: Record<string, { resolution: string; size: string }> = {
  pixel_6: { resolution: '1080 × 2400', size: '6.4 in' },
  pixel_6_pro: { resolution: '1440 × 3120', size: '6.7 in' },
  pixel_7: { resolution: '1080 × 2400', size: '6.3 in' },
  pixel_7_pro: { resolution: '1440 × 3120', size: '6.7 in' },
  pixel_8: { resolution: '1080 × 2400', size: '6.2 in' },
  pixel_8_pro: { resolution: '1344 × 2992', size: '6.7 in' },
  pixel_9: { resolution: '1080 × 2424', size: '6.3 in' },
  pixel_9_pro: { resolution: '1280 × 2856', size: '6.3 in' },
  pixel_fold: { resolution: '1840 × 2208', size: '7.6 in' },
};

const CUSTOM_PROFILE_ID = 'custom-device';
const GENERIC_CUSTOM_PROFILE_ID = 'pixel_8';
type SystemImageLoadStatus = 'idle' | 'loading' | 'loaded' | 'error';
const BUSY_ACTION_LABELS: Record<string, string> = {
  start: 'Starting Android Emulator...',
  stop: 'Stopping Android Emulator...',
  restart: 'Restarting Android Emulator...',
  'create-avd': 'Creating Android Virtual Device...',
  'delete-avd': 'Deleting Android Virtual Device...',
  'install-system-image': 'Downloading Android system image...',
  'sdk-license': 'Processing Android SDK license...',
  run: 'Building and launching Flutter application...',
  rebuild: 'Building Flutter application...',
  'flutter-hot-restart': 'Restarting Flutter application...',
  'flutter-hot-reload': 'Reloading Flutter application...',
  'flutter-stop': 'Stopping Flutter application...',
  doctor: 'Running Flutter doctor...',
  'mirror-start': 'Connecting to physical Android device...',
  'mirror-restart': 'Restarting physical device mirroring...',
  'save-android-paths': 'Saving Android SDK configuration...',
  'pick-android-sdk': 'Detecting Android SDK...',
  'pick-flutter-sdk': 'Detecting Flutter SDK...',
  'phone-back': 'Sending command to Android device...',
  'phone-home': 'Sending command to Android device...',
  'phone-recent': 'Sending command to Android device...',
  'phone-rotate': 'Rotating Android device...',
  screenshot: 'Capturing Android device screenshot...',
  terminal: 'Opening project terminal...',
};

const getBusyActionMessage = (action: string) =>
  BUSY_ACTION_LABELS[action] || `${action.replace(/-/g, ' ')}...`;
const SUPPORTED_PROFILE_IDS = [
  'pixel_6',
  'pixel_6_pro',
  'pixel_7',
  'pixel_7_pro',
  'pixel_8',
  'pixel_8_pro',
  'pixel_9',
  'pixel_9_pro',
  'pixel_fold',
];

function getElectronApi() {
  const api = window.electronAPI;
  if (!api) throw new Error('Android development IPC is unavailable. Restart CodeSync and try again.');
  return api;
}

function trimOutput(previous: string, chunk: string) {
  return `${previous}${chunk}`.slice(-250000);
}

const AndroidEmulatorPanel: React.FC<AndroidEmulatorPanelProps> = ({
  isOpen,
  initialTab,
  workspacePath,
  activeFilePath,
  width,
  onClose,
  onResizeStart,
}) => {
  const [tab, setTab] = useState<PanelTab>(initialTab);
  const [sdkInfo, setSdkInfo] = useState<AndroidSdkInfo | null>(null);
  const [flutterSdk, setFlutterSdk] = useState<FlutterSdkInfo | null>(null);
  const [scrcpyInfo, setScrcpyInfo] = useState<ScrcpyInfo | null>(null);
  const [project, setProject] = useState<FlutterProjectInfo | null>(null);
  const [devices, setDevices] = useState<AndroidDeviceInfo[]>([]);
  const [avds, setAvds] = useState<string[]>([]);
  const [deviceProfiles, setDeviceProfiles] = useState<AndroidDeviceProfile[]>([]);
  const [systemImages, setSystemImages] = useState<AndroidSystemImage[]>([]);
  const [systemImagesStatus, setSystemImagesStatus] = useState<SystemImageLoadStatus>('idle');
  const [systemImagesError, setSystemImagesError] = useState<string | null>(null);
  const [selectedSerial, setSelectedSerial] = useState(() => localStorage.getItem('c2x.android.selectedDevice') || '');
  const [selectedAvd, setSelectedAvd] = useState(() => localStorage.getItem('c2x.android.selectedAvd') || '');
  const [pendingAvdName, setPendingAvdName] = useState<string | null>(null);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [runStatus, setRunStatus] = useState<string | null>(null);
  const [flutterActivity, setFlutterActivity] = useState<{ message: string; status: LoadingIndicatorStatus } | null>(null);
  const [output, setOutput] = useState('');
  const [logs, setLogs] = useState('');
  const [logPaused, setLogPaused] = useState(false);
  const [logcatCaptureEnabled, setLogcatCaptureEnabled] = useState(false);
  const [createAvdOpen, setCreateAvdOpen] = useState(false);
  const [newAvdName, setNewAvdName] = useState('');
  const [newAvdProfileId, setNewAvdProfileId] = useState('pixel_8');
  const [newAvdApiLevel, setNewAvdApiLevel] = useState(36);
  const [newAvdVariant, setNewAvdVariant] = useState<'google_apis' | 'google_apis_playstore'>('google_apis_playstore');
  const [customResolution, setCustomResolution] = useState('1080x2400');
  const [customDensity, setCustomDensity] = useState('420');
  const [sdkInstallPackage, setSdkInstallPackage] = useState<string | null>(null);
  const [sdkInstallOutput, setSdkInstallOutput] = useState('');
  const [sdkInstallProgress, setSdkInstallProgress] = useState<number | null>(null);
  const [sdkLicenseRequired, setSdkLicenseRequired] = useState(false);
  const [logLevel, setLogLevel] = useState<LogLevel>('all');
  const [logSearch, setLogSearch] = useState('');
  const [packageFilter, setPackageFilter] = useState('');
  const [androidSdkPath, setAndroidSdkPath] = useState('');
  const [adbPath, setAdbPath] = useState('');
  const [emulatorPath, setEmulatorPath] = useState('');
  const [javaPath, setJavaPath] = useState('');
  const [flutterSdkPath, setFlutterSdkPath] = useState('');
  const [scrcpyPath, setScrcpyPath] = useState('');
  const [mirrorStatus, setMirrorStatus] = useState<'stopped' | 'starting' | 'running' | 'failed'>('stopped');
  const [mirrorFullscreen, setMirrorFullscreen] = useState(false);
  const [busyAction, setBusyAction] = useState('');
  const [isDetectingSdk, setIsDetectingSdk] = useState(false);
  const [isStartingLogcat, setIsStartingLogcat] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [embeddingError, setEmbeddingError] = useState<string | null>(null);
  const [selectedLogcatSerial, setSelectedLogcatSerial] = useState<string | null>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const outputRef = useRef<HTMLPreElement>(null);
  const logRef = useRef<HTMLPreElement>(null);
  const flutterActivityTimerRef = useRef<number | null>(null);
  const systemImageRequestId = useRef(0);
  const selectionRevision = useRef(0);
  const selectedDevice = useMemo(
    () => devices.find((device) => device.serial === selectedSerial) || null,
    [devices, selectedSerial],
  );
  const physicalDevices = useMemo(() => devices.filter((device) => device.kind === 'physical'), [devices]);
  const readyDevice = selectedDevice?.state === 'device' && selectedDevice.bootCompleted;
  const flutterPrerequisiteMessage = !project
    ? 'Open a Flutter project containing pubspec.yaml and lib/main.dart.'
    : !flutterSdk?.available
      ? 'Configure a valid Flutter SDK in the SDKs tab.'
      : !selectedDevice
        ? selectedAvd
          ? `Start ${selectedAvd} and wait for Android to finish booting.`
          : 'Select a running Android device or start a virtual device.'
        : selectedDevice.state !== 'device'
          ? `The selected device is ${selectedDevice.state}; reconnect or authorize it, then refresh.`
          : !readyDevice
            ? 'Wait for Android to finish booting, then refresh the device list.'
            : '';
  const runDisabledReason = flutterPrerequisiteMessage || (
    runStatus === 'running'
      ? 'Flutter is already running. Use Hot Restart or Stop in the Output tab.'
      : ['starting', 'preparing'].includes(runStatus || '')
        ? 'Flutter is already starting.'
        : busyAction
          ? `Wait for the current ${busyAction} operation to finish.`
          : ''
  );
  const mirrorActive = mirrorStatus === 'starting' || mirrorStatus === 'running';
  const selectedProfile = deviceProfiles.find((profile) => profile.id === newAvdProfileId);
  const selectedSystemImage = systemImages.filter((image) =>
    image.apiLevel === newAvdApiLevel && image.variant === newAvdVariant &&
    (newAvdApiLevel !== 36 || image.packageId.includes('android-36;') || image.packageId.includes('android-36.1;')),
  ).sort((left, right) => Number(right.installed) - Number(left.installed))[0];
  const activeAvdNames = devices
    .filter((device) => device.kind === 'emulator')
    .map((device) => device.emulatorName)
    .filter((name): name is string => Boolean(name));
  const selectedDeviceOption = selectedDevice?.serial ||
    (selectedAvd && !activeAvdNames.includes(selectedAvd) ? `avd:${selectedAvd}` : '');
  const filteredLogs = useMemo(() => logs.split(/\r?\n/).filter((line) => {
    if (!line) return false;
    const levelMatch = line.match(/\s([VDIWEF])(?:\/|\s)/);
    const normalizedLevel = levelMatch?.[1] || '';
    const requiredLevel: Record<Exclude<LogLevel, 'all'>, string[]> = {
      verbose: ['V', 'D', 'I', 'W', 'E', 'F'],
      debug: ['D', 'I', 'W', 'E', 'F'],
      info: ['I', 'W', 'E', 'F'],
      warning: ['W', 'E', 'F'],
      error: ['E', 'F'],
    };
    if (logLevel !== 'all' && !requiredLevel[logLevel].includes(normalizedLevel)) return false;
    if (logSearch && !line.toLowerCase().includes(logSearch.toLowerCase())) return false;
    return true;
  }).join('\n'), [logs, logLevel, logSearch, packageFilter]);

  const publishFlutterActivity = useCallback((activity: { message: string; status: LoadingIndicatorStatus } | null) => {
    if (flutterActivityTimerRef.current !== null) {
      window.clearTimeout(flutterActivityTimerRef.current);
      flutterActivityTimerRef.current = null;
    }
    setFlutterActivity(activity);
    if (activity && activity.status !== 'loading') {
      flutterActivityTimerRef.current = window.setTimeout(() => {
        setFlutterActivity(null);
        flutterActivityTimerRef.current = null;
      }, 2800);
    }
  }, []);

  useEffect(() => () => {
    if (flutterActivityTimerRef.current !== null) {
      window.clearTimeout(flutterActivityTimerRef.current);
    }
  }, []);

  const refresh = useCallback(async (forceRefresh = false) => {
    if (!isOpen) return;
    const showDetectionStatus = !sdkInfo || forceRefresh;
    if (showDetectionStatus) setIsDetectingSdk(true);
    const requestSelectionRevision = selectionRevision.current;
    if (forceRefresh) setError(null);
    let api: ReturnType<typeof getElectronApi>;
    try {
      api = getElectronApi();
    } catch (apiError) {
      if (showDetectionStatus) setIsDetectingSdk(false);
      setError(apiError instanceof Error ? apiError.message : 'Android development IPC is unavailable.');
      return;
    }
    try {
      const [androidResult, devicesResult, avdsResult, flutterResult, scrcpyResult, projectResult] = await Promise.allSettled([
        api.android.getSdkInfo(),
        api.android.listDevices(),
        api.android.listAvds(forceRefresh),
        api.flutter.getSdkInfo(),
        api.scrcpy.getInfo(),
        api.flutter.detectProject(workspacePath, activeFilePath),
      ]);

    if (androidResult.status === 'fulfilled') {
      setSdkInfo(androidResult.value);
      setAndroidSdkPath((current) => current || androidResult.value.sdkRoot || '');
    } else if (androidResult.status === 'rejected') {
      setError(androidResult.reason?.message || 'Unable to inspect the Android SDK.');
    }
    if (devicesResult.status === 'fulfilled') {
      setDevices(devicesResult.value);
      if (requestSelectionRevision === selectionRevision.current) {
        const startedDevice = pendingAvdName
          ? devicesResult.value.find((device) => device.kind === 'emulator' && device.emulatorName === pendingAvdName)
          : null;
        if (startedDevice) {
          setSelectedSerial(startedDevice.serial);
          setPendingAvdName(null);
        } else if (!devicesResult.value.some((device) => device.serial === selectedSerial)) {
          const selectedEmulator = selectedAvd
            ? devicesResult.value.find((device) =>
                device.kind === 'emulator' && device.emulatorName === selectedAvd,
              )
            : null;
          setSelectedSerial(selectedEmulator?.serial || '');
        }
        const currentDevice = devicesResult.value.find((device) => device.serial === selectedSerial);
        if (currentDevice?.emulatorName) setSelectedAvd(currentDevice.emulatorName);
      }
    } else if (sdkInfo?.adbAvailable) {
      setError(devicesResult.reason?.message || 'Unable to list Android devices.');
    }
    if (avdsResult.status === 'fulfilled') {
      setAvds(avdsResult.value);
      if (!avdsResult.value.includes(selectedAvd)) setSelectedAvd(avdsResult.value[0] || '');
    } else if (androidResult.status === 'fulfilled' && androidResult.value.emulatorAvailable) {
      setError(avdsResult.reason?.message || 'Unable to list Android Virtual Devices.');
    }
    if (flutterResult.status === 'fulfilled') {
      setFlutterSdk(flutterResult.value);
      setFlutterSdkPath((current) => current || flutterResult.value.flutterRoot || '');
    } else {
      setError(flutterResult.reason?.message || 'Unable to inspect the Flutter SDK.');
    }
    if (scrcpyResult.status === 'fulfilled') {
      setScrcpyInfo(scrcpyResult.value);
      setScrcpyPath((current) => current || scrcpyResult.value.executable || '');
    } else {
      setError(scrcpyResult.reason?.message || 'Unable to inspect the scrcpy installation.');
    }
    if (projectResult.status === 'fulfilled') setProject(projectResult.value);

      try {
        const currentRun = await api.flutter.getRunStatus();
        if (currentRun) {
          setActiveRunId(currentRun.id);
          setRunStatus(currentRun.status);
        }
      } catch (statusError) {
        setError(statusError instanceof Error ? statusError.message : 'Unable to inspect the Flutter run session.');
      }
    } finally {
      if (showDetectionStatus) setIsDetectingSdk(false);
    }
  }, [activeFilePath, isOpen, pendingAvdName, sdkInfo?.adbAvailable, selectedAvd, selectedSerial, workspacePath]);

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (!isOpen || tab !== 'logcat') setLogcatCaptureEnabled(false);
  }, [isOpen, tab]);

  useEffect(() => {
    if (tab !== 'mirror' || selectedDevice?.kind === 'physical') return;
    const nextPhysical = physicalDevices.find((device) => device.state === 'device') || physicalDevices[0];
    selectionRevision.current += 1;
    setSelectedSerial(nextPhysical?.serial || '');
  }, [physicalDevices, selectedDevice?.kind, tab]);

  useEffect(() => {
    if (!isOpen) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), 4000);
    return () => window.clearInterval(timer);
  }, [isOpen, refresh]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    void getElectronApi().flutter.detectProject(workspacePath, activeFilePath)
      .then((result) => { if (active) setProject(result); })
      .catch((projectError) => {
        if (active) setError(projectError instanceof Error ? projectError.message : 'Unable to detect the Flutter project.');
      });
    return () => { active = false; };
  }, [activeFilePath, isOpen, workspacePath]);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;
    return api.flutter.onEvent((event: FlutterEvent) => {
      if (event.type === 'output' && event.chunk) {
        const prefix = event.command === 'run' ? '' : `[${event.command}] `;
        setOutput((previous) => trimOutput(previous, `${prefix}${event.chunk}`));
        if (event.command === 'run' && /\binstall(?:ing)?\b.*(?:\bapp\b|\.apk\b)/i.test(event.chunk)) {
          publishFlutterActivity({ message: 'Installing Flutter application...', status: 'loading' });
        } else if (event.command === 'run' && /building|assemble(?:debug|release)/i.test(event.chunk)) {
          publishFlutterActivity({ message: 'Building Flutter application...', status: 'loading' });
        }
      } else if (event.type === 'error') {
        setError(event.error || 'Flutter command failed.');
        if (event.command === 'run') setRunStatus('failed');
        publishFlutterActivity({
          message: event.error || 'Flutter operation failed.',
          status: 'error',
        });
      } else if (event.type === 'status') {
        if (event.command === 'run') setRunStatus(event.status || null);
        const commandMessages: Record<string, string> = {
          'flutter:version': 'Checking Flutter SDK...',
          'pub:get': 'Resolving Flutter dependencies...',
          doctor: 'Running Flutter doctor...',
          run: 'Building and launching Flutter application...',
        };
        const message = commandMessages[event.command] || `Flutter ${event.command}...`;
        if (event.status === 'running' && event.command === 'run') {
          publishFlutterActivity({ message: 'Flutter application launched.', status: 'success' });
        } else if (['running', 'starting', 'preparing'].includes(event.status || '')) {
          publishFlutterActivity({ message, status: 'loading' });
        } else if (event.status === 'complete') {
          publishFlutterActivity({ message: `${message.replace(/\.\.\.$/, '')} complete.`, status: 'success' });
        } else if (event.status === 'failed') {
          publishFlutterActivity({ message: `${message.replace(/\.\.\.$/, '')} failed.`, status: 'error' });
        }
      }
    });
  }, [publishFlutterActivity]);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;
    return api.scrcpy.onEvent((event: ScrcpyEvent) => {
      if (event.type === 'output' && event.chunk) {
        setOutput((previous) => trimOutput(previous, `[scrcpy:${event.stream || 'output'}] ${event.chunk}`));
      } else if (event.type === 'error') {
        setError(event.error || 'scrcpy mirroring failed.');
        setMirrorStatus('failed');
      } else if (event.type === 'status') {
        setMirrorStatus(event.status || 'stopped');
      }
    });
  }, []);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;
    const unsubscribeData = api.android.onLogcatData(({ serial, data }) => {
      if (serial === selectedLogcatSerial && !logPaused) {
        setIsStartingLogcat(false);
        setLogs((previous) => trimOutput(previous, data));
      }
    });
    const unsubscribeError = api.android.onLogcatError(({ serial, error: logError }) => {
      if (serial === selectedLogcatSerial) setError(logError);
    });
    return () => {
      unsubscribeData();
      unsubscribeError();
    };
  }, [logPaused, selectedLogcatSerial]);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;
    return api.android.onProcessError(({ avdName, error: processError }) => {
      setError(`${avdName}: ${processError}`);
    });
  }, []);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;
    return api.android.onSdkInstallEvent((event: AndroidSdkInstallEvent) => {
      if (sdkInstallPackage && event.packageId !== sdkInstallPackage) return;
      if (event.type === 'output' && event.chunk) {
        setSdkInstallOutput((previous) => trimOutput(previous, event.chunk || ''));
        const progressMatches = [...(event.chunk || '').matchAll(/(\d{1,3}(?:\.\d+)?)\s*%/g)];
        const latestProgress = progressMatches[progressMatches.length - 1]?.[1];
        if (latestProgress !== undefined && Number(latestProgress) <= 100) {
          setSdkInstallProgress(Number(latestProgress));
        }
      } else if (event.type === 'license-required') {
        setSdkLicenseRequired(true);
      } else if (event.type === 'status' && event.status === 'complete') {
        setSdkLicenseRequired(false);
        setSdkInstallProgress(null);
        setSystemImagesStatus('loading');
      } else if (event.type === 'status' && event.status === 'failed') {
        setSdkLicenseRequired(false);
        setSdkInstallProgress(null);
        setError(event.error || 'Android system image installation failed.');
      }
    });
  }, [sdkInstallPackage]);

  useEffect(() => {
    if (!isOpen || tab !== 'logcat' || !logcatCaptureEnabled || !selectedDevice || selectedDevice.state !== 'device') return;
    const serial = selectedDevice.serial;
    setSelectedLogcatSerial(serial);
    setIsStartingLogcat(true);
    let active = true;
    void getElectronApi().android.startLogcat(serial, packageFilter)
      .then(() => {
        if (active) setIsStartingLogcat(false);
      })
      .catch((logError) => {
        if (active) {
          setIsStartingLogcat(false);
          setLogcatCaptureEnabled(false);
          setError(logError.message || 'Unable to start Android Logcat.');
        }
      });
    return () => {
      active = false;
      setIsStartingLogcat(false);
      void window.electronAPI?.android.stopLogcat(serial).catch((logError) => {
        setError(logError.message || 'Unable to stop Android Logcat.');
      });
    };
  }, [isOpen, logcatCaptureEnabled, packageFilter, selectedDevice?.serial, selectedDevice?.state, tab]);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api || !selectedDevice || selectedDevice.kind !== 'emulator' || !selectedDevice.emulatorName) return;
    const hide = () => api.android.attachEmulator({
      avdName: selectedDevice.emulatorName!,
      bounds: { x: 0, y: 0, width: 1, height: 1 },
      visible: false,
    }).catch((attachError) => {
      setEmbeddingError(attachError.message || 'Unable to hide the emulator window.');
    });
    if (!isOpen || !['devices', 'preview'].includes(tab) || !readyDevice) {
      void hide();
      return;
    }
    const element = screenRef.current;
    if (!element) return;
    let timer: number | undefined;
    let inFlight = false;
    let pendingAttach = false;
    let failedBounds = '';
    const attach = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(async () => {
        const bounds = element.getBoundingClientRect();
        if (bounds.width < 2 || bounds.height < 2) return;
        const targetBounds = {
          x: Math.round(bounds.left),
          y: Math.round(bounds.top),
          width: Math.round(bounds.width),
          height: Math.round(bounds.height),
        };
        const boundsKey = JSON.stringify(targetBounds);
        if (inFlight) {
          pendingAttach = true;
          return;
        }
        if (failedBounds === boundsKey) return;
        inFlight = true;
        try {
          await api.android.attachEmulator({
            avdName: selectedDevice.emulatorName!,
            bounds: targetBounds,
          });
          failedBounds = '';
          setEmbeddingError(null);
        } catch (attachError) {
          failedBounds = boundsKey;
          const message = attachError instanceof Error ? attachError.message : String(attachError);
          setEmbeddingError(message || 'Unable to embed the Android Emulator window.');
        } finally {
          inFlight = false;
          if (pendingAttach) {
            pendingAttach = false;
            attach();
          }
        }
      }, 120);
    };
    const observer = new ResizeObserver(attach);
    observer.observe(element);
    attach();
    return () => {
      observer.disconnect();
      if (timer) window.clearTimeout(timer);
      void hide();
    };
  }, [isOpen, readyDevice, selectedDevice?.emulatorName, selectedDevice?.kind, tab]);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api || !selectedDevice || selectedDevice.kind !== 'physical') return;
    const serial = selectedDevice.serial;
    const hide = () => api.scrcpy.attachWindow({
      serial,
      bounds: { x: 0, y: 0, width: 1, height: 1 },
      visible: false,
    }).catch((attachError) => {
      if (mirrorActive) setError(attachError.message || 'Unable to hide the scrcpy window.');
    });
    if (!isOpen || tab !== 'mirror' || !mirrorActive) {
      if (mirrorActive) void hide();
      return;
    }
    const element = screenRef.current;
    if (!element) return;
    let timer: number | undefined;
    let inFlight = false;
    const attach = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(async () => {
        if (inFlight) {
          attach();
          return;
        }
        const bounds = element.getBoundingClientRect();
        if (bounds.width < 2 || bounds.height < 2) return;
        inFlight = true;
        try {
          await api.scrcpy.attachWindow({
            serial,
            bounds: {
              x: Math.round(bounds.left),
              y: Math.round(bounds.top),
              width: Math.round(bounds.width),
              height: Math.round(bounds.height),
            },
          });
          setEmbeddingError(null);
        } catch (attachError) {
          const message = attachError instanceof Error ? attachError.message : String(attachError);
          setEmbeddingError(message || 'Unable to embed the live scrcpy window.');
          setError(message || 'Unable to embed the live scrcpy window.');
          setMirrorStatus('failed');
        } finally {
          inFlight = false;
        }
      }, 120);
    };
    const observer = new ResizeObserver(attach);
    observer.observe(element);
    attach();
    return () => {
      observer.disconnect();
      if (timer) window.clearTimeout(timer);
      void hide();
    };
  }, [isOpen, mirrorActive, mirrorFullscreen, selectedDevice?.kind, selectedDevice?.serial, tab]);

  useEffect(() => {
    if (outputRef.current) outputRef.current.scrollTop = outputRef.current.scrollHeight;
  }, [output]);
  useEffect(() => {
    if (logRef.current && !logPaused) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [filteredLogs, logPaused]);
  useEffect(() => {
    if (selectedSerial) localStorage.setItem('c2x.android.selectedDevice', selectedSerial);
    else localStorage.removeItem('c2x.android.selectedDevice');
  }, [selectedSerial]);
  useEffect(() => {
    if (selectedAvd) localStorage.setItem('c2x.android.selectedAvd', selectedAvd);
  }, [selectedAvd]);

  const perform = async (label: string, operation: () => Promise<unknown>) => {
    setBusyAction(label);
    setError(null);
    setNotice(null);
    try {
      await operation();
    } catch (operationError) {
      setError(operationError instanceof Error ? operationError.message : `${label} failed.`);
    } finally {
      setBusyAction('');
    }
  };

  const startEmulator = () => {
    if (!selectedAvd) {
      setError('Select an existing virtual device or create one with Create Emulator.');
      return;
    }
    void perform('start', async () => {
      setPendingAvdName(selectedAvd);
      try {
        const result = await getElectronApi().android.startEmulator(selectedAvd);
        if (result.serial) setSelectedSerial(result.serial);
        setNotice(`${selectedAvd} is running and Android has finished booting.`);
        await refresh(true);
      } finally {
        setPendingAvdName(null);
      }
    });
  };

  const stopEmulator = () => {
    if (!selectedDevice || selectedDevice.kind !== 'emulator') return;
    void perform('stop', async () => {
      await getElectronApi().android.stopEmulator(selectedDevice.serial);
      await refresh(true);
    });
  };

  const restartEmulator = () => {
    if (!selectedDevice || selectedDevice.kind !== 'emulator') {
      setError('Select a running virtual device to restart it.');
      return;
    }
    const avdName = selectedDevice.emulatorName || selectedAvd;
    void perform('restart', async () => {
      setPendingAvdName(avdName);
      try {
        const result = await getElectronApi().android.restartEmulator(selectedDevice.serial, avdName);
        if (result.serial) setSelectedSerial(result.serial);
        setNotice(`${avdName} restarted and Android has finished booting.`);
        await refresh(true);
      } finally {
        setPendingAvdName(null);
      }
    });
  };

  const loadAvdWizardData = () => {
    const requestId = ++systemImageRequestId.current;
    setSystemImagesStatus('loading');
    setSystemImagesError(null);
    setSystemImages([]);
    const withTimeout = <T,>(request: Promise<T>, label: string) => {
      let timeoutId: number;
      return Promise.race([
        request,
        new Promise<never>((_, reject) => {
          timeoutId = window.setTimeout(
            () => reject(new Error(`${label} did not respond within 90 seconds. Check the Android SDK tools and retry.`)),
            90000,
          );
        }),
      ]).finally(() => window.clearTimeout(timeoutId));
    };
    let api: ReturnType<typeof getElectronApi>['android'];
    try {
      api = getElectronApi().android;
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : String(loadError);
      setSystemImagesError(message);
      setSystemImagesStatus('error');
      return;
    }
    void withTimeout(api.listDeviceProfiles(), 'Android device profile loading')
      .then((profiles) => {
        if (requestId === systemImageRequestId.current) setDeviceProfiles(profiles);
      })
      .catch((profileError) => {
        if (requestId !== systemImageRequestId.current) return;
        const message = profileError instanceof Error ? profileError.message : String(profileError);
        setError(`Unable to load Android device profiles: ${message}`);
      });
    void withTimeout(api.listSystemImages(), 'Android system image loading')
      .then((images) => {
        if (requestId !== systemImageRequestId.current) return;
        setSystemImages(images);
        setSystemImagesStatus('loaded');
      })
      .catch((loadError) => {
        if (requestId !== systemImageRequestId.current) return;
        const message = loadError instanceof Error ? loadError.message : String(loadError);
        setSystemImagesError(message);
        setSystemImagesStatus('error');
      });
  };

  const openCreateAvdWizard = (profileId = newAvdProfileId) => {
    setError(null);
    setSdkInstallOutput('');
    setNewAvdProfileId(profileId);
    const profileName = deviceProfiles.find((profile) => profile.id === profileId)?.name
      || (profileId === CUSTOM_PROFILE_ID ? 'Custom Device' : profileId.replace(/_/g, ' '));
    setNewAvdName((current) => current || `${profileName.replace(/\s+/g, '_')}_API_${newAvdApiLevel}`);
    setCreateAvdOpen(true);
    void loadAvdWizardData();
  };

  const retrySystemImageLoading = () => {
    setError(null);
    void loadAvdWizardData();
  };

  const createAvd = () => {
    if (!selectedSystemImage?.installed) {
      setError('Install the selected Android system image before creating this virtual device.');
      return;
    }
    void perform('create-avd', async () => {
      const isCustom = newAvdProfileId === CUSTOM_PROFILE_ID;
      const result = await getElectronApi().android.createAvd({
        name: newAvdName.trim(),
        profileId: isCustom ? GENERIC_CUSTOM_PROFILE_ID : newAvdProfileId,
        packageId: selectedSystemImage.packageId,
        ...(isCustom ? { customResolution, customDensity } : {}),
      });
      setSelectedAvd(result.name);
      setCreateAvdOpen(false);
      await refresh(true);
      setNotice(`${result.name} was created using the Android SDK.`);
    });
  };

  const installSystemImage = () => {
    if (!selectedSystemImage || selectedSystemImage.installed) return;
    const packageId = selectedSystemImage.packageId;
    setSdkInstallPackage(packageId);
    setSdkInstallOutput(`Installing ${packageId}…\n`);
    setSdkInstallProgress(null);
    setSdkLicenseRequired(false);
    void perform('install-system-image', async () => {
      try {
        setSystemImagesStatus('loading');
        setSystemImagesError(null);
        await getElectronApi().android.installSystemImage(packageId);
        const images = await getElectronApi().android.listSystemImages();
        setSystemImages(images);
        setSystemImagesStatus('loaded');
        setSystemImagesError(null);
        setNotice(`${selectedSystemImage.androidVersion} system image installed.`);
      } catch (installError) {
        setSystemImagesStatus('error');
        setSystemImagesError(installError instanceof Error ? installError.message : String(installError));
        setSdkInstallPackage(null);
        throw installError;
      }
      setSdkInstallPackage(null);
    });
  };

  const respondToSdkLicense = (accepted: boolean) => {
    if (!sdkInstallPackage) return;
    void perform('sdk-license', async () => {
      await getElectronApi().android.respondToSdkInstall(sdkInstallPackage, accepted);
      setSdkLicenseRequired(false);
    });
  };

  const renameAvd = () => {
    if (!selectedAvd) return;
    const newName = window.prompt('New Android Virtual Device name', selectedAvd)?.trim();
    if (!newName || newName === selectedAvd) return;
    void perform('rename-avd', async () => {
      const result = await getElectronApi().android.renameAvd(selectedAvd, newName);
      setSelectedAvd(result.name);
      await refresh(true);
      setNotice(`AVD renamed to ${result.name}.`);
    });
  };

  const deleteAvd = () => {
    if (!selectedAvd || !window.confirm(`Delete the virtual device "${selectedAvd}" and its saved data?`)) return;
    void perform('delete-avd', async () => {
      await getElectronApi().android.deleteAvd(selectedAvd);
      setSelectedAvd('');
      setSelectedSerial('');
      await refresh(true);
      setNotice(`${selectedAvd} was deleted.`);
    });
  };

  const startMirroring = () => {
    if (!selectedDevice || selectedDevice.kind !== 'physical') {
      setError('Connect a physical Android phone by USB, authorize USB debugging, and select it before mirroring.');
      return;
    }
    if (selectedDevice.state === 'unauthorized') {
      setError('Unlock your phone and accept the USB debugging authorization prompt, then refresh devices.');
      return;
    }
    if (selectedDevice.state !== 'device') {
      setError(`The selected Android phone is not ready (ADB state: ${selectedDevice.state}). Reconnect USB and refresh.`);
      return;
    }
    if (!scrcpyInfo?.available) {
      setError('scrcpy is not installed or configured. Install it from the official Genymobile/scrcpy GitHub repository, then set the executable path in SDKs.');
      return;
    }
    void perform('mirror-start', async () => {
      const session: ScrcpySession = await getElectronApi().scrcpy.start(selectedDevice.serial);
      setMirrorStatus(session.status);
      setNotice(`Starting scrcpy for ${selectedDevice.model}. The live device screen will appear below.`);
    });
  };

  const stopMirroring = () => {
    if (!selectedDevice) return;
    void perform('mirror-stop', async () => {
      await getElectronApi().scrcpy.stop(selectedDevice.serial);
      setMirrorStatus('stopped');
      setNotice('Screen mirroring stopped. The USB device remains connected.');
    });
  };

  const restartMirroring = () => {
    if (!selectedDevice || selectedDevice.kind !== 'physical') return;
    void perform('mirror-restart', async () => {
      const session: ScrcpySession = await getElectronApi().scrcpy.restart(selectedDevice.serial);
      setMirrorStatus(session.status);
      setNotice(`Restarting scrcpy for ${selectedDevice.model}.`);
    });
  };

  const controlPhone = (action: 'back' | 'home' | 'recent' | 'rotate') => {
    if (!selectedDevice || selectedDevice.state !== 'device') return;
    void perform(`phone-${action}`, async () => {
      if (action === 'rotate') {
        const rotation = await getElectronApi().android.rotateDevice(selectedDevice.serial);
        setNotice(`${selectedDevice.model} rotated to ${(rotation * 90)} degrees.`);
      } else {
        await getElectronApi().android.navigateDevice(selectedDevice.serial, action);
      }
    });
  };

  const takeDeviceScreenshot = () => {
    if (!selectedDevice || selectedDevice.state !== 'device') return;
    void perform('screenshot', async () => {
      const result = await getElectronApi().android.saveScreenshot(selectedDevice.serial, selectedDevice.model);
      if (result.saved && result.path) setNotice(`Screenshot saved to ${result.path}`);
    });
  };

  const disconnectMirroring = () => {
    if (!selectedDevice) return;
    void perform('mirror-disconnect', async () => {
      await getElectronApi().scrcpy.stop(selectedDevice.serial);
      setMirrorStatus('stopped');
      setSelectedSerial('');
      setNotice('Mirroring disconnected. The Android phone remains connected by USB.');
    });
  };

  const runFlutter = (rebuild = false) => {
    if (!project) {
      setError('Open a Flutter project containing pubspec.yaml and lib/main.dart before running.');
      return;
    }
    if (!selectedDevice || !readyDevice) {
      setError('Select a connected, booted Android device before running the Flutter app.');
      return;
    }
    publishFlutterActivity(null);
    void perform(rebuild ? 'rebuild' : 'run', async () => {
      const options = {
        workspacePath,
        activeFilePath,
        deviceId: selectedDevice.serial,
        debug: true,
      };
      const result = rebuild
        ? await getElectronApi().flutter.rebuild(options)
        : await getElectronApi().flutter.run(options);
      setActiveRunId(result.id);
      setRunStatus((current) => current === 'running' ? current : 'starting');
      if (tab !== 'preview') setTab('output');
      setNotice(`Building and launching ${project.mainPath} on ${selectedDevice.model}.`);
    });
  };

  const controlRun = (label: 'reload' | 'restart' | 'stop') => {
    if (!activeRunId) return;
    const operationLabel = label === 'restart'
      ? 'flutter-hot-restart'
      : label === 'reload'
        ? 'flutter-hot-reload'
        : label === 'stop'
          ? 'flutter-stop'
          : label;
    void perform(operationLabel, async () => {
      const api = getElectronApi().flutter;
      if (label === 'reload') await api.hotReload(activeRunId);
      else if (label === 'restart') await api.hotRestart(activeRunId);
      else {
        await api.stop(activeRunId);
        setRunStatus('stopped');
      }
      if (label === 'reload' || label === 'restart') {
        publishFlutterActivity({
          message: label === 'restart' ? 'Flutter hot restart requested.' : 'Flutter hot reload requested.',
          status: 'success',
        });
      }
    });
  };

  const saveAndroidPaths = () => {
    void perform('save-android-paths', async () => {
      const info = await getElectronApi().android.setPaths({
        androidSdkPath: androidSdkPath || null,
        adbPath: adbPath || null,
        emulatorPath: emulatorPath || null,
        javaPath: javaPath || null,
      });
      setSdkInfo(info);
      setNotice('Android tool paths saved.');
    });
  };

  const pickAndroidSdk = () => {
    void perform('pick-android-sdk', async () => {
      const info = await getElectronApi().android.pickSdkRoot();
      if (info) {
        setSdkInfo(info);
        setAndroidSdkPath(info.sdkRoot || '');
      }
    });
  };

  const saveFlutterPath = () => {
    void perform('save-flutter-path', async () => {
      const info = await getElectronApi().flutter.setSdkPath(flutterSdkPath || null);
      setFlutterSdk(info);
      setNotice(info.available ? 'Flutter SDK path saved.' : 'Flutter SDK path saved, but no Flutter executable was found there.');
    });
  };

  const openProjectTerminal = () => {
    const directory = project?.root || workspacePath;
    if (!directory) return;
    void perform('terminal', async () => {
      const result = await getElectronApi().openInTerminal(directory);
      if (!result.success) throw new Error(result.error || 'Unable to open the project terminal.');
    });
  };

  const pickFlutterSdk = () => {
    void perform('pick-flutter-sdk', async () => {
      const info = await getElectronApi().flutter.pickSdkRoot();
      if (info) {
        setFlutterSdk(info);
        setFlutterSdkPath(info.flutterRoot || '');
      }
    });
  };

  const runFlutterDoctor = () => {
    publishFlutterActivity(null);
    setOutput('');
    setTab('output');
    void perform('doctor', async () => {
      await getElectronApi().flutter.doctor(workspacePath);
      setNotice('Flutter doctor completed.');
    });
  };

  const saveScrcpyPath = () => {
    void perform('save-scrcpy-path', async () => {
      const info = await getElectronApi().scrcpy.setPath(scrcpyPath || null);
      setScrcpyInfo(info);
      setNotice(info.available ? 'scrcpy executable path saved.' : 'Path saved, but scrcpy.exe was not found there.');
    });
  };

  const pickScrcpyPath = () => {
    void perform('pick-scrcpy-path', async () => {
      const info = await getElectronApi().scrcpy.pickPath();
      if (info) {
        setScrcpyInfo(info);
        setScrcpyPath(info.executable || '');
      }
    });
  };

  const openScrcpyInstructions = () => {
    void getElectronApi().openExternal('https://github.com/Genymobile/scrcpy')
      .then((result) => {
        if (!result.success) setError(result.error || 'Unable to open the official scrcpy installation page.');
      })
      .catch((openError) => setError(openError.message || 'Unable to open the official scrcpy installation page.'));
  };

  const openAndroidSdkInstructions = () => {
    void getElectronApi().openExternal('https://developer.android.com/tools')
      .then((result) => {
        if (!result.success) setError(result.error || 'Unable to open Android SDK command-line tools instructions.');
      })
      .catch((openError) => setError(openError.message || 'Unable to open Android SDK command-line tools instructions.'));
  };

  const tabs: Array<{ id: PanelTab; label: string }> = [
    { id: 'devices', label: 'Devices' },
    { id: 'mirror', label: 'Mirror' },
    { id: 'output', label: 'Output' },
    { id: 'preview', label: 'Preview' },
    { id: 'logcat', label: 'Logcat' },
    { id: 'settings', label: 'SDKs' },
  ];

  const isLoadingOperation = Boolean(busyAction || isDetectingSdk || flutterActivity?.status === 'loading' ||
    (systemImagesStatus === 'loading' && tab === 'settings') ||
    (isStartingLogcat && tab === 'logcat'));
  const operationMessage = busyAction
    ? BUSY_ACTION_LABELS[busyAction] || getBusyActionMessage(busyAction)
    : isDetectingSdk
      ? 'Detecting Android and Flutter SDKs and connected devices...'
      : error || notice || flutterActivity?.message ||
        (systemImagesStatus === 'loading' && tab === 'settings'
          ? 'Loading Android SDK system images...'
          : isStartingLogcat && tab === 'logcat'
            ? 'Starting Android Logcat...'
            : error || notice || '');
  const operationStatus: LoadingIndicatorStatus = isLoadingOperation
    ? 'loading'
    : error ? 'error' : notice ? 'success' : flutterActivity?.status || 'idle';

  return (
    <aside
      className={`${isOpen ? 'flex' : 'hidden'} relative h-full shrink-0 flex-col overflow-hidden border-l border-border bg-card text-primary ${mirrorFullscreen && (tab === 'mirror' || tab === 'devices' || tab === 'preview') ? 'fixed inset-0 z-[100] !h-screen !w-screen' : ''}`}
      style={{ width: mirrorFullscreen && (tab === 'mirror' || tab === 'devices' || tab === 'preview') ? '100vw' : width }}
      aria-label="Android development panel"
    >
      <div
        className="group absolute inset-y-0 left-0 z-20 w-1 cursor-col-resize"
        onMouseDown={onResizeStart}
        title="Drag to resize Android development panel"
      >
        <div className="absolute inset-0 group-hover:bg-blue-500/30" />
      </div>
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-3">
        <Smartphone size={14} className="text-secondary" />
        <span className="min-w-0 flex-1 truncate text-xs font-semibold">{tab === 'mirror' ? 'Physical Device Mirroring' : tab === 'preview' ? 'Android Preview' : 'Android Emulator'}</span>
        <span className="flex items-center gap-1 text-[9px] text-secondary/60">
          <Circle size={6} className={`fill-current ${tab === 'mirror' ? mirrorStatus === 'running' ? 'text-emerald-400' : mirrorStatus === 'starting' ? 'text-amber-300' : 'text-secondary/40' : readyDevice ? 'text-emerald-400' : 'text-secondary/40'}`} />
          {tab === 'mirror' ? mirrorStatus : readyDevice ? 'Connected' : 'No device'}
        </span>
        <button onClick={() => void refresh(true)} className="rounded p-1 text-secondary hover:bg-btn-hover hover:text-primary" title="Refresh devices">
          <RefreshCw size={13} className={busyAction || isDetectingSdk ? 'animate-spin' : ''} />
        </button>
        <button onClick={onClose} className="rounded p-1 text-secondary hover:bg-btn-hover hover:text-primary" title="Close Android panel">
          <X size={14} />
        </button>
      </header>

      <div className="flex shrink-0 items-center gap-1 border-b border-border px-2 py-1">
        {tabs.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`rounded px-2 py-1 text-[10px] ${tab === item.id ? 'bg-btn-hover text-primary' : 'text-secondary/70 hover:text-primary'}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="relative shrink-0 border-b border-border bg-background/30">
        <LoadingIndicator
          message={operationMessage}
          status={operationStatus}
          progress={busyAction === 'install-system-image' ? sdkInstallProgress : null}
          compact
        />
        {(error || notice) && (
          <button
            onClick={() => { setError(null); setNotice(null); }}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-secondary hover:text-primary"
            title="Dismiss status message"
            aria-label="Dismiss status message"
          >
            <X size={12} />
          </button>
        )}
      </div>

      {tab === 'devices' && (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3">
          <label className="flex flex-col gap-1 text-[10px] text-secondary">
            Connected Android device
            <span className="relative">
              <select
                value={selectedDeviceOption}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === '__create_avd__') {
                    openCreateAvdWizard();
                  } else if (value.startsWith('profile:')) {
                    openCreateAvdWizard(value.slice('profile:'.length));
                  } else if (value.startsWith('avd:')) {
                    const name = value.slice(4);
                    selectionRevision.current += 1;
                    setSelectedAvd(name);
                    const runningEmulator = devices.find((device) =>
                      device.kind === 'emulator' && device.emulatorName === name,
                    );
                    setSelectedSerial(runningEmulator?.serial || '');
                  } else {
                    selectionRevision.current += 1;
                    setSelectedSerial(value);
                    const device = devices.find((candidate) => candidate.serial === value);
                    if (device?.emulatorName) setSelectedAvd(device.emulatorName);
                  }
                }}
                className="w-full appearance-none rounded border border-border bg-background px-2 py-2 pr-7 text-[11px] text-primary"
              >
                <option value="">Select a connected device</option>
                <optgroup label="Running emulators">
                  {devices.filter((device) => device.kind === 'emulator').map((device) => (
                    <option key={device.serial} value={device.serial}>{device.model} - {device.serial}</option>
                  ))}
                  {!devices.some((device) => device.kind === 'emulator') && (
                    <option value="" disabled>No emulator running — start an AVD below</option>
                  )}
                </optgroup>
                <optgroup label="Available stopped emulators">
                  {avds.filter((name) => !activeAvdNames.includes(name)).map((name) => (
                    <option key={name} value={`avd:${name}`}>{name} — stopped</option>
                  ))}
                  {!avds.some((name) => !activeAvdNames.includes(name)) && (
                    <option value="" disabled>No stopped AVDs</option>
                  )}
                  <option disabled>──────── Create a new virtual device ────────</option>
                  {SUPPORTED_PROFILE_IDS.map((id) => {
                    const profile = deviceProfiles.find((item) => item.id === id);
                    return <option key={`create-${id}`} value={`profile:${id}`}>{profile?.name || id.replace(/_/g, ' ')}</option>;
                  })}
                  <option value={`profile:${CUSTOM_PROFILE_ID}`}>Custom Device…</option>
                  <option value="__create_avd__">Create Virtual Device…</option>
                </optgroup>
                <optgroup label="USB devices">
                  {devices.filter((device) => device.kind === 'physical').map((device) => (
                    <option key={device.serial} value={device.serial}>{device.model} - {device.serial}</option>
                  ))}
                  {!devices.some((device) => device.kind === 'physical') && (
                    <option value="" disabled>No phone detected — connect and authorize USB debugging</option>
                  )}
                </optgroup>
              </select>
              <ChevronDown size={12} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-secondary" />
            </span>
            <span className="text-[9px] leading-4 text-secondary/60">
              Choose a running device here. To start an emulator, select an AVD below and press Start.
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Virtual Android Device</span>
              <select
                value={selectedAvd}
                onChange={(event) => {
                  selectionRevision.current += 1;
                  const name = event.target.value;
                  setSelectedAvd(name);
                  const runningEmulator = devices.find((device) =>
                    device.kind === 'emulator' && device.emulatorName === name,
                  );
                  setSelectedSerial(runningEmulator?.serial || '');
                }}
                className="w-full rounded border border-border bg-background px-2 py-1.5 text-[10px] text-primary"
              >
                <option value="">Select virtual device</option>
                {avds.map((avd) => <option key={avd} value={avd}>{avd}</option>)}
              </select>
            </label>
            <button onClick={startEmulator} disabled={!selectedAvd || busyAction !== ''} title={!selectedAvd ? 'Select an installed virtual device or create one first.' : busyAction ? `Wait for ${busyAction} to finish.` : `Start ${selectedAvd}`} className="flex items-center gap-1 rounded border border-border px-2 py-1.5 text-[10px] text-primary hover:bg-btn-hover disabled:opacity-40">
              {busyAction === 'start' ? <Loader2 size={11} className="animate-spin" /> : <Play size={11} />}
              Start
            </button>
            <button onClick={stopEmulator} disabled={!selectedDevice || selectedDevice.kind !== 'emulator' || busyAction !== ''} className="rounded border border-border p-1.5 text-secondary hover:bg-btn-hover disabled:opacity-40" title="Stop emulator">
              <Square size={11} />
            </button>
            <button onClick={restartEmulator} disabled={!selectedDevice || selectedDevice.kind !== 'emulator' || busyAction !== ''} className="rounded border border-border p-1.5 text-secondary hover:bg-btn-hover disabled:opacity-40" title="Restart emulator">
              <RotateCw size={11} />
            </button>
            <button onClick={() => openCreateAvdWizard()} disabled={Boolean(busyAction)} className="flex items-center gap-1 rounded bg-emerald-600/80 px-2 py-1.5 text-[10px] text-white hover:bg-emerald-600 disabled:opacity-40" title="Create an Android Virtual Device">
              <Smartphone size={11} /> Create Emulator
            </button>
          </div>
          <div className="flex items-center gap-1">
            <span className="min-w-0 flex-1 truncate text-[9px] text-secondary/60">
              {avds.length} AVD{avds.length === 1 ? '' : 's'} · {selectedAvd || 'No virtual device selected'}
            </span>
            <button onClick={renameAvd} disabled={!selectedAvd || activeAvdNames.includes(selectedAvd) || Boolean(busyAction)} className="rounded border border-border p-1 text-secondary hover:bg-btn-hover disabled:opacity-40" title="Rename selected stopped AVD">
              <Pencil size={11} />
            </button>
            <button onClick={deleteAvd} disabled={!selectedAvd || activeAvdNames.includes(selectedAvd) || Boolean(busyAction)} className="rounded border border-border p-1 text-secondary hover:bg-btn-hover disabled:opacity-40" title="Delete selected stopped AVD">
              <Trash2 size={11} />
            </button>
          </div>

          <div className="rounded border border-border bg-background/60 p-2.5">
            {selectedDevice ? (
              <>
                <div className="flex items-center gap-2">
                  {selectedDevice.kind === 'emulator' ? <Smartphone size={14} className="text-secondary" /> : <Usb size={14} className="text-secondary" />}
                  <span className="min-w-0 flex-1 truncate text-[11px] font-medium">{selectedDevice.model}</span>
                  <span className={`rounded px-1.5 py-0.5 text-[9px] ${selectedDevice.state === 'device' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-200'}`}>
                    {selectedDevice.state}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1 text-[9px] text-secondary/70">
                  <span>Device ID</span><span className="truncate text-right text-secondary">{selectedDevice.serial}</span>
                  <span>Android</span><span className="text-right text-secondary">{selectedDevice.androidVersion || 'Unknown'}</span>
                  <span>API level</span><span className="text-right text-secondary">{selectedDevice.apiLevel || 'Unknown'}</span>
                  {selectedDevice.resolution && <><span>Resolution</span><span className="text-right text-secondary">{selectedDevice.resolution}</span></>}
                  {selectedDevice.emulatorName && <><span>AVD</span><span className="truncate text-right text-secondary">{selectedDevice.emulatorName}</span></>}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-[10px] text-secondary/70">
                <Activity size={13} />
                {devices.length === 0 ? 'No ADB devices detected. Connect a phone or start an AVD.' : 'Choose a connected Android device.'}
              </div>
            )}
          </div>

          {selectedDevice?.state === 'unauthorized' && (
            <div className="rounded border border-amber-500/30 bg-amber-500/5 p-2.5 text-[10px] leading-4 text-amber-100">
              Unlock your phone and accept the "Allow USB debugging?" prompt. If it does not appear, revoke USB debugging authorizations in Developer options, reconnect USB, then accept the prompt.
            </div>
          )}
          {selectedDevice?.state === 'offline' && (
            <div className="rounded border border-amber-500/30 bg-amber-500/5 p-2.5 text-[10px] leading-4 text-amber-100">
              ADB reports this device as offline. Reconnect USB or restart the emulator, then refresh the device list.
            </div>
          )}

          <div className="min-h-32 flex-1 overflow-hidden rounded border border-border bg-black/20">
            <div className="flex h-8 items-center justify-between border-b border-border px-2.5 text-[10px] text-secondary">
              <span>Emulator display</span>
              <span className="flex items-center gap-2">
                {selectedDevice?.kind === 'emulator' && readyDevice && <span className="text-emerald-300/70">Live device window</span>}
                <button onClick={() => setMirrorFullscreen((current) => !current)} className="rounded p-0.5 text-secondary hover:bg-btn-hover" title={mirrorFullscreen ? 'Exit full screen' : 'Full screen'}>
                  {mirrorFullscreen ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
                </button>
              </span>
            </div>
            <div ref={screenRef} className="relative h-[calc(100%-2rem)] min-h-24 overflow-hidden bg-[#101114]">
              {(!selectedDevice || selectedDevice.kind !== 'emulator' || !readyDevice || !sdkInfo?.windowEmbeddingAvailable) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center text-[10px] leading-4 text-secondary/60">
                  <Smartphone size={22} className="text-secondary/40" />
                  {!selectedDevice ? 'Start an AVD to show its actual emulator window here.' :
                    selectedDevice.kind !== 'emulator' ? 'Physical devices run Flutter over USB. Android screen mirroring requires a separate device-mirroring tool.' :
                      !readyDevice ? 'Waiting for Android to finish booting…' :
                        'Native emulator embedding is available on Windows. The emulator window opens separately on this platform.'}
                </div>
              )}
              {embeddingError && sdkInfo?.windowEmbeddingAvailable && (
                <div className="absolute inset-x-2 bottom-2 rounded bg-black/80 p-2 text-[9px] text-amber-200">{embeddingError}</div>
              )}
            </div>
          </div>
          {selectedDevice?.kind === 'emulator' && readyDevice && (
            <div className="flex shrink-0 items-center gap-1">
              <span className="mr-1 text-[9px] text-secondary/60">Emulator controls</span>
              <button onClick={() => controlPhone('back')} disabled={Boolean(busyAction)} className="rounded border border-border px-2 py-1 text-[9px] text-secondary hover:bg-btn-hover disabled:opacity-40" title="Android Back"><ArrowLeft size={10} className="mr-1 inline" />Back</button>
              <button onClick={() => controlPhone('home')} disabled={Boolean(busyAction)} className="rounded border border-border px-2 py-1 text-[9px] text-secondary hover:bg-btn-hover disabled:opacity-40" title="Android Home"><Home size={10} className="mr-1 inline" />Home</button>
              <button onClick={() => controlPhone('recent')} disabled={Boolean(busyAction)} className="rounded border border-border px-2 py-1 text-[9px] text-secondary hover:bg-btn-hover disabled:opacity-40" title="Recent apps"><LayoutGrid size={10} className="mr-1 inline" />Recent</button>
              <button onClick={() => controlPhone('rotate')} disabled={Boolean(busyAction)} className="rounded border border-border p-1 text-secondary hover:bg-btn-hover disabled:opacity-40" title="Rotate emulator"><RotateCw size={11} /></button>
              <button onClick={takeDeviceScreenshot} disabled={Boolean(busyAction)} className="rounded border border-border p-1 text-secondary hover:bg-btn-hover disabled:opacity-40" title="Save emulator screenshot"><Camera size={11} /></button>
            </div>
          )}

          <div className="rounded border border-border p-2.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] font-medium">Flutter project</span>
              <span className={`text-[9px] ${project ? 'text-emerald-300' : 'text-secondary/60'}`}>{project ? 'Detected' : 'Not detected'}</span>
            </div>
            {project ? (
              <>
                <div className="truncate text-[10px] text-secondary" title={project.root}>{project.root}</div>
                <div className="mt-1 truncate text-[9px] text-secondary/60" title={project.mainPath}>Entry: {project.mainPath}</div>
              </>
            ) : (
              <div className="text-[9px] leading-4 text-secondary/60">Open a folder containing pubspec.yaml and lib/main.dart.</div>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button onClick={() => runFlutter(false)} disabled={Boolean(runDisabledReason)} className="flex items-center gap-1 rounded bg-emerald-600/80 px-2 py-1.5 text-[10px] text-white hover:bg-emerald-600 disabled:opacity-40" title={runDisabledReason || 'Build and run the Flutter app in debug mode'}>
                {busyAction === 'run' ? <Loader2 size={11} className="animate-spin" /> : <Play size={11} />}
                Run / Debug
              </button>
              <button onClick={() => runFlutter(true)} disabled={!project || !readyDevice || !flutterSdk?.available || Boolean(busyAction)} className="flex items-center gap-1 rounded border border-border px-2 py-1.5 text-[10px] text-primary hover:bg-btn-hover disabled:opacity-40" title="Stop the current Flutter run and rebuild/reinstall the app">
                <RefreshCw size={11} />
                Rebuild
              </button>
              <button onClick={() => setTab('output')} className="flex items-center gap-1 rounded border border-border px-2 py-1.5 text-[10px] text-secondary hover:bg-btn-hover">
                <Terminal size={11} />
                Output
              </button>
            </div>
            {runDisabledReason && (
              <div className="mt-2 text-[9px] leading-4 text-amber-200/80" role="status">{runDisabledReason}</div>
            )}
          </div>

          {selectedDevice?.kind === 'physical' && (
            <div className="text-[9px] leading-4 text-secondary/60">
              USB setup: enable Developer options by tapping Build number seven times, enable USB debugging, connect the phone, then authorize this computer on the device.
            </div>
          )}
          {!avds.length && sdkInfo?.emulatorAvailable && (
            <div className="text-[9px] leading-4 text-secondary/60">
              No AVDs found. Create a virtual device with an installed system image in Android Studio Device Manager, then refresh.
            </div>
          )}
        </div>
      )}

      {tab === 'mirror' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto p-3">
          <label className="flex shrink-0 flex-col gap-1 text-[10px] text-secondary">
            USB Android phone
            <select
              value={selectedDevice?.kind === 'physical' ? selectedSerial : ''}
              onChange={(event) => setSelectedSerial(event.target.value)}
              disabled={mirrorActive}
              className="w-full rounded border border-border bg-background px-2 py-2 text-[11px] text-primary disabled:opacity-60"
            >
              <option value="">Select a connected phone</option>
              {physicalDevices.map((device) => (
                <option key={device.serial} value={device.serial}>
                  {device.model} - {device.serial} ({device.state})
                </option>
              ))}
            </select>
          </label>

          {selectedDevice?.kind === 'physical' && (
            <div className="grid shrink-0 grid-cols-2 gap-1 rounded border border-border bg-background/60 p-2 text-[9px]">
              <span className="text-secondary/70">Device</span><span className="truncate text-right">{selectedDevice.model}</span>
              <span className="text-secondary/70">Device ID</span><span className="truncate text-right">{selectedDevice.serial}</span>
              <span className="text-secondary/70">Android</span><span className="text-right">{selectedDevice.androidVersion || 'Connected by USB'}</span>
              <span className="text-secondary/70">USB / ADB</span><span className={`text-right ${selectedDevice.state === 'device' ? 'text-emerald-300' : 'text-amber-200'}`}>{selectedDevice.state}</span>
            </div>
          )}

          <div className="flex shrink-0 flex-wrap items-center gap-1">
            <button onClick={startMirroring} disabled={!selectedDevice || selectedDevice.kind !== 'physical' || selectedDevice.state !== 'device' || mirrorActive || !scrcpyInfo?.available || Boolean(busyAction)} className="flex items-center gap-1 rounded bg-emerald-600/80 px-2 py-1.5 text-[10px] text-white hover:bg-emerald-600 disabled:opacity-40" title="Start live scrcpy mirroring">
              {busyAction === 'mirror-start' ? <Loader2 size={11} className="animate-spin" /> : <Play size={11} />}
              Start Mirroring
            </button>
            <button onClick={stopMirroring} disabled={!mirrorActive || Boolean(busyAction)} className="flex items-center gap-1 rounded border border-border px-2 py-1.5 text-[10px] text-primary hover:bg-btn-hover disabled:opacity-40" title="Stop screen mirroring">
              <Square size={11} /> Stop
            </button>
            <button onClick={restartMirroring} disabled={!selectedDevice || selectedDevice.kind !== 'physical' || !mirrorActive || Boolean(busyAction)} className="rounded border border-border p-1.5 text-secondary hover:bg-btn-hover disabled:opacity-40" title="Restart scrcpy"><RotateCw size={11} /></button>
            <button onClick={() => void refresh(true)} className="rounded border border-border p-1.5 text-secondary hover:bg-btn-hover" title="Refresh Android devices"><RefreshCw size={11} /></button>
            <button onClick={() => setMirrorFullscreen((current) => !current)} className="rounded border border-border p-1.5 text-secondary hover:bg-btn-hover" title={mirrorFullscreen ? 'Exit full screen' : 'Full screen'}>
              {mirrorFullscreen ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
            </button>
            <button onClick={() => controlPhone('rotate')} disabled={!selectedDevice || selectedDevice.kind !== 'physical' || selectedDevice.state !== 'device' || Boolean(busyAction)} className="rounded border border-border p-1.5 text-secondary hover:bg-btn-hover disabled:opacity-40" title="Rotate Android screen"><RotateCw size={11} /></button>
            <button onClick={takeDeviceScreenshot} disabled={!selectedDevice || selectedDevice.kind !== 'physical' || selectedDevice.state !== 'device' || Boolean(busyAction)} className="rounded border border-border p-1.5 text-secondary hover:bg-btn-hover disabled:opacity-40" title="Save a screenshot from the Android device"><Camera size={11} /></button>
            <button onClick={disconnectMirroring} disabled={!mirrorActive || Boolean(busyAction)} className="rounded border border-border px-2 py-1.5 text-[10px] text-secondary hover:bg-btn-hover disabled:opacity-40" title="Stop mirroring and deselect this phone">Disconnect</button>
          </div>

          <div className="flex shrink-0 items-center gap-1 border-t border-border pt-2">
            <span className="mr-1 text-[9px] text-secondary/60">Phone controls</span>
            <button onClick={() => controlPhone('back')} disabled={!selectedDevice || selectedDevice.kind !== 'physical' || selectedDevice.state !== 'device' || Boolean(busyAction)} className="flex items-center gap-1 rounded border border-border px-2 py-1 text-[9px] text-secondary hover:bg-btn-hover disabled:opacity-40" title="Android Back"><ArrowLeft size={11} />Back</button>
            <button onClick={() => controlPhone('home')} disabled={!selectedDevice || selectedDevice.kind !== 'physical' || selectedDevice.state !== 'device' || Boolean(busyAction)} className="flex items-center gap-1 rounded border border-border px-2 py-1 text-[9px] text-secondary hover:bg-btn-hover disabled:opacity-40" title="Android Home"><Home size={11} />Home</button>
            <button onClick={() => controlPhone('recent')} disabled={!selectedDevice || selectedDevice.kind !== 'physical' || selectedDevice.state !== 'device' || Boolean(busyAction)} className="flex items-center gap-1 rounded border border-border px-2 py-1 text-[9px] text-secondary hover:bg-btn-hover disabled:opacity-40" title="Android recent apps"><LayoutGrid size={11} />Recent</button>
          </div>

          <div className="flex min-h-32 min-w-0 flex-1 flex-col overflow-hidden rounded border border-border bg-black/20">
            <div className="flex h-8 shrink-0 items-center justify-between border-b border-border px-2.5 text-[10px] text-secondary">
              <span>Live scrcpy screen</span>
              <span className={mirrorStatus === 'running' ? 'text-emerald-300' : 'text-secondary/60'}>{mirrorStatus}</span>
            </div>
            <div ref={screenRef} className="relative min-h-0 flex-1 overflow-hidden bg-[#101114]">
              {(!mirrorActive || mirrorStatus !== 'running') && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center text-[10px] leading-4 text-secondary/70">
                  <Cable size={22} className="text-secondary/40" />
                  {!sdkInfo?.adbAvailable ? 'ADB is missing. Configure the Android SDK in SDKs before connecting a phone.' :
                    !physicalDevices.length ? 'Connect an Android phone by USB, enable USB debugging, unlock it, then refresh devices.' :
                      selectedDevice?.state === 'unauthorized' ? 'Unlock your phone and accept the USB debugging authorization prompt, then refresh.' :
                        !scrcpyInfo?.available ? 'Install scrcpy from the official Genymobile/scrcpy GitHub repository, then set its executable path in SDKs.' :
                          mirrorStatus === 'starting' ? 'Starting scrcpy and attaching its live native window…' :
                            'Select an authorized USB phone and choose Start Mirroring.'}
                </div>
              )}
              {embeddingError && mirrorActive && (
                <div className="absolute inset-x-2 bottom-2 z-10 rounded bg-black/80 p-2 text-[9px] text-amber-200">{embeddingError}</div>
              )}
            </div>
          </div>
          {mirrorActive && <div className="shrink-0 text-[9px] leading-4 text-secondary/60">Click, touch, scroll, and type directly on the live scrcpy screen. Back/Home/Recent and rotation use Android device controls.</div>}
          {!scrcpyInfo?.available && (
            <div className="shrink-0 rounded border border-amber-500/30 bg-amber-500/5 p-2 text-[9px] leading-4 text-amber-100">
              CodeSync does not download tools. Get the official Windows release from Genymobile, extract it, then choose scrcpy.exe in SDKs.
              <button onClick={openScrcpyInstructions} className="ml-1 underline hover:text-white">Official installation</button>
            </div>
          )}
        </div>
      )}

      {tab === 'preview' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
          <div className="flex shrink-0 items-center gap-2 text-[10px]">
            <Smartphone size={13} className="text-secondary" />
            <span className="min-w-0 flex-1 truncate text-secondary">
              {selectedDevice?.kind === 'emulator'
                ? `${selectedDevice.model} · ${selectedDevice.serial}`
                : selectedAvd
                  ? `${selectedAvd} · stopped`
                  : 'Select a virtual device'}
            </span>
            <span className={readyDevice ? 'text-emerald-300' : 'text-secondary/60'}>
              {readyDevice ? 'Connected' : selectedDevice?.state || 'Not running'}
            </span>
            <button onClick={() => setMirrorFullscreen((current) => !current)} className="rounded border border-border p-1 text-secondary hover:bg-btn-hover" title={mirrorFullscreen ? 'Exit full screen' : 'Full screen'}>
              {mirrorFullscreen ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
            </button>
          </div>
          <div className="relative min-h-0 flex-1 overflow-hidden rounded border border-border bg-[#101114]">
            <div ref={screenRef} className="absolute inset-0 overflow-hidden">
              {(!selectedDevice || selectedDevice.kind !== 'emulator' || !readyDevice || !sdkInfo?.windowEmbeddingAvailable) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-5 text-center text-[10px] leading-4 text-secondary/70">
                  <Smartphone size={26} className="text-secondary/40" />
                  <span>
                    {!selectedAvd
                      ? 'Choose a virtual device in Devices to see its real Android display here.'
                      : selectedDevice?.kind === 'emulator' && !readyDevice
                        ? 'Android is still booting. The live display will appear here when the emulator is ready.'
                        : selectedDevice?.kind === 'physical'
                          ? 'Select a virtual device to preview the emulator here.'
                          : 'Start the selected AVD to show its actual Android display here.'}
                  </span>
                  {selectedAvd && !readyDevice && (
                    <button onClick={startEmulator} disabled={Boolean(busyAction)} className="flex items-center gap-1 rounded bg-emerald-600/80 px-3 py-1.5 text-white hover:bg-emerald-600 disabled:opacity-40">
                      {busyAction === 'start' ? <Loader2 size={11} className="animate-spin" /> : <Play size={11} />}
                      Start {selectedAvd}
                    </button>
                  )}
                  {selectedDevice?.kind === 'emulator' && readyDevice && !sdkInfo?.windowEmbeddingAvailable && (
                    <span>Native emulator embedding is supported on Windows; this platform displays the Android Emulator in its own window.</span>
                  )}
                </div>
              )}
              {embeddingError && readyDevice && (
                <div className="absolute inset-x-2 bottom-2 z-10 rounded bg-black/80 p-2 text-[9px] text-amber-200">{embeddingError}</div>
              )}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {readyDevice && selectedDevice?.kind === 'emulator' ? (
              <>
                <button onClick={() => controlPhone('back')} disabled={Boolean(busyAction)} className="rounded border border-border px-2 py-1 text-[9px] text-secondary hover:bg-btn-hover disabled:opacity-40">Back</button>
                <button onClick={() => controlPhone('home')} disabled={Boolean(busyAction)} className="rounded border border-border px-2 py-1 text-[9px] text-secondary hover:bg-btn-hover disabled:opacity-40">Home</button>
                <button onClick={() => controlPhone('recent')} disabled={Boolean(busyAction)} className="rounded border border-border px-2 py-1 text-[9px] text-secondary hover:bg-btn-hover disabled:opacity-40">Recent</button>
                <button onClick={() => controlPhone('rotate')} disabled={Boolean(busyAction)} className="rounded border border-border p-1 text-secondary hover:bg-btn-hover disabled:opacity-40" title="Rotate emulator"><RotateCw size={11} /></button>
                <button onClick={takeDeviceScreenshot} disabled={Boolean(busyAction)} className="rounded border border-border p-1 text-secondary hover:bg-btn-hover disabled:opacity-40" title="Save emulator screenshot"><Camera size={11} /></button>
                <button onClick={() => runFlutter(false)} disabled={Boolean(runDisabledReason)} title={runDisabledReason || 'Run Flutter on this emulator'} className="ml-auto flex items-center gap-1 rounded bg-emerald-600/80 px-2 py-1 text-[9px] text-white hover:bg-emerald-600 disabled:opacity-40">
                  <Play size={10} /> Run / Debug
                </button>
              </>
            ) : (
              <button onClick={() => setTab('devices')} className="rounded border border-border px-2 py-1 text-[9px] text-secondary hover:bg-btn-hover">Choose device</button>
            )}
            <button onClick={() => setTab('output')} className="flex items-center gap-1 rounded border border-border px-2 py-1 text-[9px] text-secondary hover:bg-btn-hover">
              <Terminal size={10} /> Output
            </button>
          </div>
        </div>
      )}

      {tab === 'output' && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center gap-2 border-b border-border px-2 py-1.5">
            <span className="min-w-0 flex-1 truncate text-[9px] text-secondary">{runStatus ? `Flutter ${runStatus}` : 'Build and run output'}</span>
            <button onClick={() => setOutput('')} className="rounded p-1 text-secondary hover:bg-btn-hover" title="Clear console"><Trash2 size={12} /></button>
            <button onClick={openProjectTerminal} disabled={!project && !workspacePath} className="rounded p-1 text-secondary hover:bg-btn-hover disabled:opacity-40" title="Open project in terminal"><ExternalLink size={12} /></button>
            <button onClick={() => controlRun('reload')} disabled={!activeRunId || runStatus !== 'running'} className="rounded p-1 text-secondary hover:bg-btn-hover disabled:opacity-40" title="Flutter hot reload"><RefreshCw size={11} /></button>
            <button onClick={() => controlRun('restart')} disabled={!activeRunId || runStatus !== 'running'} className="rounded p-1 text-secondary hover:bg-btn-hover disabled:opacity-40" title="Flutter hot restart"><RotateCw size={11} /></button>
            <button onClick={() => controlRun('stop')} disabled={!activeRunId || !['starting', 'running', 'preparing'].includes(runStatus || '')} className="rounded p-1 text-secondary hover:bg-btn-hover disabled:opacity-40" title="Stop Flutter"><Square size={11} /></button>
          </div>
          <pre ref={outputRef} className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words p-2 font-mono text-[9px] leading-4 text-secondary">
            {output || 'Flutter build output will appear here. A run is only marked successful after Flutter confirms app.started.'}
          </pre>
        </div>
      )}

      {tab === 'logcat' && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-border p-2">
            <select value={logLevel} onChange={(event) => setLogLevel(event.target.value as LogLevel)} className="rounded border border-border bg-background px-1.5 py-1 text-[9px] text-primary">
              {LOG_LEVELS.map((level) => <option key={level.value} value={level.value}>{level.label}</option>)}
            </select>
            <label className="flex min-w-20 flex-1 items-center gap-1 rounded border border-border px-1.5 py-1 text-secondary">
              <Search size={10} />
              <input value={logSearch} onChange={(event) => setLogSearch(event.target.value)} placeholder="Search logs" className="min-w-0 flex-1 bg-transparent text-[9px] text-primary outline-none" />
            </label>
            <input value={packageFilter} onChange={(event) => setPackageFilter(event.target.value)} placeholder="Package filter" title="Filter by a running Android package ID" className="w-24 rounded border border-border bg-background px-1.5 py-1 text-[9px] text-primary" />
            <button
              onClick={() => setLogcatCaptureEnabled((enabled) => !enabled)}
              disabled={!selectedDevice || selectedDevice.state !== 'device'}
              className="flex items-center gap-1 rounded border border-border px-1.5 py-1 text-[9px] text-secondary hover:bg-btn-hover disabled:opacity-40"
              title={logcatCaptureEnabled ? 'Stop the ADB Logcat process' : 'Start capturing Android logs'}
            >
              {logcatCaptureEnabled ? <Square size={10} /> : <Play size={10} />}
              {logcatCaptureEnabled ? 'Stop' : 'Start'}
            </button>
            <button onClick={() => setLogPaused((paused) => !paused)} className="rounded p-1 text-secondary hover:bg-btn-hover" title={logPaused ? 'Resume log display' : 'Pause log display'}>
              {logPaused ? <Play size={11} /> : <Pause size={11} />}
            </button>
            <button onClick={() => setLogs('')} className="rounded p-1 text-secondary hover:bg-btn-hover" title="Clear Logcat"><Trash2 size={11} /></button>
          </div>
          <div className="border-b border-border px-2 py-1 text-[9px] text-secondary/60">
            {selectedDevice?.state !== 'device'
              ? 'Select an authorized, online device to view Logcat.'
              : logcatCaptureEnabled
                ? `Capturing ADB Logcat · ${selectedDevice.serial}`
                : 'Logcat stopped. Select Start to capture device logs.'}
          </div>
          <pre ref={logRef} className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words p-2 font-mono text-[9px] leading-4 text-secondary">
            {filteredLogs || (logPaused ? 'Log display paused.' : logcatCaptureEnabled ? 'Waiting for Android logs…' : 'No active Logcat capture.')}
          </pre>
        </div>
      )}

      {tab === 'settings' && (
        <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3">
          <div className="flex items-center gap-2 text-[10px] font-medium"><Settings size={12} /> SDK configuration</div>
          <div className="rounded border border-border p-2.5 text-[9px] leading-4">
            <div className="mb-2 flex items-center justify-between"><span>Android SDK / ADB</span><span className={sdkInfo?.sdkAvailable ? 'text-emerald-300' : 'text-rose-300'}>{sdkInfo?.sdkAvailable ? 'Available' : 'Missing'}</span></div>
            <div className="mb-2 flex items-center justify-between text-secondary/70"><span>ADB</span><span className={sdkInfo?.adbAvailable ? 'text-emerald-300' : 'text-rose-300'}>{sdkInfo?.adbAvailable ? 'Available' : 'Missing'}</span></div>
            <div className="mb-2 flex items-center justify-between text-secondary/70"><span>Android Emulator</span><span className={sdkInfo?.emulatorAvailable ? 'text-emerald-300' : 'text-rose-300'}>{sdkInfo?.emulatorAvailable ? 'Available' : 'Missing'}</span></div>
            <div className="mb-2 flex items-center justify-between text-secondary/70"><span>SDK Manager</span><span className={sdkInfo?.sdkManagerAvailable ? 'text-emerald-300' : 'text-rose-300'}>{sdkInfo?.sdkManagerAvailable ? 'Available' : 'Missing'}</span></div>
            <div className="mb-2 flex items-center justify-between text-secondary/70"><span>AVD Manager</span><span className={sdkInfo?.avdManagerAvailable ? 'text-emerald-300' : 'text-rose-300'}>{sdkInfo?.avdManagerAvailable ? 'Available' : 'Missing'}</span></div>
            <input value={androidSdkPath} onChange={(event) => setAndroidSdkPath(event.target.value)} placeholder="Android SDK root" className="mb-1.5 w-full rounded border border-border bg-background px-2 py-1.5 text-[9px] text-primary" />
            <div className="mb-1.5 flex gap-1">
              <button onClick={pickAndroidSdk} className="rounded border border-border px-2 py-1 text-[9px] text-secondary hover:bg-btn-hover">Browse SDK…</button>
              <button onClick={saveAndroidPaths} disabled={Boolean(busyAction)} className="rounded border border-border px-2 py-1 text-[9px] text-primary hover:bg-btn-hover disabled:opacity-40">Save Android paths</button>
            </div>
            <label className="mb-1 block text-secondary/70">ADB executable override
              <input value={adbPath} onChange={(event) => setAdbPath(event.target.value)} placeholder={sdkInfo?.adbPath || 'Auto-detected from platform-tools'} className="mt-1 w-full rounded border border-border bg-background px-2 py-1.5 text-[9px] text-primary" />
            </label>
            <label className="mb-1 block text-secondary/70">Emulator executable override
              <input value={emulatorPath} onChange={(event) => setEmulatorPath(event.target.value)} placeholder={sdkInfo?.emulatorPath || 'Auto-detected from emulator/'} className="mt-1 w-full rounded border border-border bg-background px-2 py-1.5 text-[9px] text-primary" />
            </label>
            <label className="block text-secondary/70">Java / JDK root (optional)
              <input value={javaPath} onChange={(event) => setJavaPath(event.target.value)} placeholder={sdkInfo?.javaPath || 'JAVA_HOME or Android Studio JBR'} className="mt-1 w-full rounded border border-border bg-background px-2 py-1.5 text-[9px] text-primary" />
            </label>
            <div className="mt-2 text-secondary/60">Android licenses: {sdkInfo?.licenseFilesPresent ? 'license files found; verify all required licenses with flutter doctor --android-licenses' : 'not verified; run flutter doctor --android-licenses after installing the SDK'}</div>
            {(!sdkInfo?.sdkManagerAvailable || !sdkInfo?.avdManagerAvailable) && (
              <div className="mt-2 rounded border border-amber-500/30 bg-amber-500/5 p-2 text-amber-100">
                Android SDK Command-line Tools are required to create and manage AVDs. Install them from Android Studio SDK Manager, then refresh SDK detection.
                <button onClick={openAndroidSdkInstructions} className="mt-1 block text-sky-300 underline">Android SDK tools instructions</button>
              </div>
            )}
          </div>

          <div className="rounded border border-border p-2.5 text-[9px] leading-4">
            <div className="mb-2 flex items-center justify-between"><span>Flutter SDK</span><span className={flutterSdk?.available ? 'text-emerald-300' : 'text-rose-300'}>{flutterSdk?.available ? 'Available' : 'Missing'}</span></div>
            <input value={flutterSdkPath} onChange={(event) => setFlutterSdkPath(event.target.value)} placeholder="Flutter SDK root folder" className="mb-1.5 w-full rounded border border-border bg-background px-2 py-1.5 text-[9px] text-primary" />
            <div className="flex flex-wrap gap-1">
              <button onClick={pickFlutterSdk} className="rounded border border-border px-2 py-1 text-[9px] text-secondary hover:bg-btn-hover">Browse SDK…</button>
              <button onClick={saveFlutterPath} disabled={Boolean(busyAction)} className="rounded border border-border px-2 py-1 text-[9px] text-primary hover:bg-btn-hover disabled:opacity-40">Save Flutter path</button>
              <button onClick={runFlutterDoctor} disabled={!flutterSdk?.available || Boolean(busyAction)} className="rounded border border-border px-2 py-1 text-[9px] text-primary hover:bg-btn-hover disabled:opacity-40">Run Flutter Doctor</button>
            </div>
            {flutterSdk?.flutterPath && <div className="mt-2 truncate text-secondary/60" title={flutterSdk.flutterPath}>{flutterSdk.flutterPath}</div>}
          </div>

          <div className="rounded border border-border p-2.5 text-[9px] leading-4 text-secondary/70">
            SDK tools are detected from configured paths, environment variables, and common install locations. System images are downloaded only after you select Download & Install in the AVD wizard.
          </div>
          <div className="rounded border border-border p-2.5 text-[9px] leading-4">
            <div className="mb-2 flex items-center justify-between"><span>scrcpy screen mirroring</span><span className={scrcpyInfo?.available ? 'text-emerald-300' : 'text-rose-300'}>{scrcpyInfo?.available ? 'Available' : 'Missing'}</span></div>
            <input value={scrcpyPath} onChange={(event) => setScrcpyPath(event.target.value)} placeholder="Path to scrcpy.exe or its folder" className="mb-1.5 w-full rounded border border-border bg-background px-2 py-1.5 text-[9px] text-primary" />
            <div className="flex gap-1">
              <button onClick={pickScrcpyPath} className="rounded border border-border px-2 py-1 text-[9px] text-secondary hover:bg-btn-hover">Browse scrcpy.exe…</button>
              <button onClick={saveScrcpyPath} disabled={Boolean(busyAction)} className="rounded border border-border px-2 py-1 text-[9px] text-primary hover:bg-btn-hover disabled:opacity-40">Save scrcpy path</button>
            </div>
            {scrcpyInfo?.executable && <div className="mt-2 truncate text-secondary/60" title={scrcpyInfo.executable}>{scrcpyInfo.executable}</div>}
            <div className="mt-2 text-secondary/60">Install only from the official Genymobile/scrcpy GitHub repository. Select the extracted scrcpy.exe; CodeSync never downloads or installs scrcpy.</div>
            <button onClick={openScrcpyInstructions} className="mt-1 text-[9px] text-sky-300 underline">Open official scrcpy installation instructions</button>
          </div>
          {project && <div className="truncate text-[9px] text-secondary/60" title={project.root}>Flutter root: {project.root}</div>}
        </div>
      )}
      {createAvdOpen && (
        <div className="absolute inset-0 z-30 flex min-h-0 flex-col bg-card">
          <header className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-3">
            <Smartphone size={14} className="text-secondary" />
            <span className="min-w-0 flex-1 text-xs font-semibold">Create Virtual Device</span>
            <button onClick={() => setCreateAvdOpen(false)} className="rounded p-1 text-secondary hover:bg-btn-hover" title="Close device creation wizard">
              <X size={14} />
            </button>
          </header>
          <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3 text-[10px]">
            {error && (
              <div className="rounded border border-rose-500/30 bg-rose-500/5 p-2 text-[9px] leading-4 text-rose-200">
                {error}
              </div>
            )}
            <label className="block text-secondary">
              Device profile
              <select
                value={newAvdProfileId}
                onChange={(event) => setNewAvdProfileId(event.target.value)}
                className="mt-1 w-full rounded border border-border bg-background px-2 py-2 text-[11px] text-primary"
              >
                {SUPPORTED_PROFILE_IDS.map((id) => {
                  const profile = deviceProfiles.find((item) => item.id === id);
                  return (
                    <option key={id} value={id}>
                      {profile?.name || id.replace(/_/g, ' ')}
                    </option>
                  );
                })}
                <option value={CUSTOM_PROFILE_ID}>Custom Device</option>
              </select>
            </label>

            <label className="block text-secondary">
              AVD name
              <input value={newAvdName} onChange={(event) => setNewAvdName(event.target.value)} maxLength={40} placeholder={selectedProfile?.name || 'e.g. Pixel_8_API_36'} className="mt-1 w-full rounded border border-border bg-background px-2 py-2 text-[11px] text-primary" />
            </label>

            <div className="grid grid-cols-2 gap-1 rounded border border-border bg-background/60 p-2 text-[9px]">
              <span className="text-secondary/70">Device name</span><span className="truncate text-right text-primary">{newAvdProfileId === CUSTOM_PROFILE_ID ? 'Custom Device' : selectedProfile?.name || 'Loading SDK profiles…'}</span>
              <span className="text-secondary/70">Screen resolution</span><span className="text-right text-primary">{newAvdProfileId === CUSTOM_PROFILE_ID ? customResolution : DEVICE_PROFILE_DETAILS[newAvdProfileId]?.resolution || 'SDK profile default'}</span>
              <span className="text-secondary/70">Screen size</span><span className="text-right text-primary">{newAvdProfileId === CUSTOM_PROFILE_ID ? 'Custom' : DEVICE_PROFILE_DETAILS[newAvdProfileId]?.size || 'SDK profile default'}</span>
              <span className="text-secondary/70">Device profile</span><span className="truncate text-right text-primary">{selectedProfile?.id || (newAvdProfileId === CUSTOM_PROFILE_ID ? 'Custom hardware settings' : 'Not available')}</span>
            </div>

            {newAvdProfileId === CUSTOM_PROFILE_ID && (
              <div className="grid grid-cols-2 gap-2">
                <label className="text-secondary">Resolution (W×H)
                  <input value={customResolution} onChange={(event) => setCustomResolution(event.target.value)} placeholder="1080x2400" className="mt-1 w-full rounded border border-border bg-background px-2 py-1.5 text-[10px] text-primary" />
                </label>
                <label className="text-secondary">Density (dpi)
                  <input value={customDensity} onChange={(event) => setCustomDensity(event.target.value)} placeholder="420" className="mt-1 w-full rounded border border-border bg-background px-2 py-1.5 text-[10px] text-primary" />
                </label>
              </div>
            )}

            <label className="block text-secondary">
              Android system image
              <select value={newAvdApiLevel} onChange={(event) => setNewAvdApiLevel(Number(event.target.value))} className="mt-1 w-full rounded border border-border bg-background px-2 py-2 text-[11px] text-primary">
                <option value={34}>Android 14 · API 34</option>
                <option value={35}>Android 15 · API 35</option>
                <option value={36}>Android 16 · API 36</option>
              </select>
            </label>
            <label className="block text-secondary">
              System image type
              <select value={newAvdVariant} onChange={(event) => setNewAvdVariant(event.target.value as typeof newAvdVariant)} className="mt-1 w-full rounded border border-border bg-background px-2 py-2 text-[11px] text-primary">
                <option value="google_apis">Google APIs</option>
                <option value="google_apis_playstore">Google Play Store</option>
              </select>
            </label>

            <div className="rounded border border-border bg-background/60 p-2 text-[9px] leading-4">
              {systemImagesStatus === 'loading' && (
                <LoadingIndicator
                  message="Loading Android system images from SDK Manager..."
                  status="loading"
                  compact
                />
              )}
              {systemImagesStatus === 'error' && (
                <div className="space-y-2">
                  <div className="text-rose-200">{systemImagesError || 'Android SDK Manager could not load system images.'}</div>
                  <button onClick={retrySystemImageLoading} disabled={Boolean(busyAction)} className="flex items-center gap-1 rounded border border-border px-2 py-1 text-[9px] text-primary hover:bg-btn-hover disabled:opacity-40">
                    <RefreshCw size={10} /> Retry system image loading
                  </button>
                </div>
              )}
              {systemImagesStatus === 'loaded' && selectedSystemImage && (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-secondary">{selectedSystemImage.packageId}</span>
                  <span className={selectedSystemImage.installed ? 'shrink-0 text-emerald-300' : 'shrink-0 text-amber-200'}>
                    {selectedSystemImage.installed ? 'Installed' : 'Not installed'}
                  </span>
                </div>
              )}
              {systemImagesStatus === 'loaded' && !selectedSystemImage && (
                <div className="space-y-2">
                  <div className="text-amber-100">No Android {newAvdApiLevel} {newAvdVariant === 'google_apis' ? 'Google APIs' : 'Google Play'} x86_64 image is available from the configured SDK repositories.</div>
                  <button onClick={retrySystemImageLoading} disabled={Boolean(busyAction)} className="flex items-center gap-1 rounded border border-border px-2 py-1 text-[9px] text-primary hover:bg-btn-hover disabled:opacity-40">
                    <RefreshCw size={10} /> Retry system image loading
                  </button>
                </div>
              )}
              {systemImagesStatus === 'idle' && (
                <button onClick={retrySystemImageLoading} className="flex items-center gap-1 text-[9px] text-sky-300 hover:underline">
                  <RefreshCw size={10} /> Load system images
                </button>
              )}
              {!selectedSystemImage?.installed && selectedSystemImage && (
                <button onClick={installSystemImage} disabled={Boolean(busyAction)} className="mt-2 flex w-full items-center justify-center gap-1 rounded bg-sky-600/80 px-2 py-1.5 text-[10px] text-white hover:bg-sky-600 disabled:opacity-40">
                  {busyAction === 'install-system-image' ? <Loader2 size={11} className="animate-spin" /> : <Download size={11} />}
                  Download &amp; Install (starts only after this click)
                </button>
              )}
            </div>

            {sdkInstallPackage && (
              <div className="space-y-2 rounded border border-sky-500/30 bg-sky-500/5 p-2">
                <div className="text-[9px] text-sky-100">SDK manager output</div>
                <pre className="max-h-28 overflow-auto whitespace-pre-wrap break-words font-mono text-[8px] leading-3 text-secondary">{sdkInstallOutput || 'Waiting for SDK manager…'}</pre>
                {sdkLicenseRequired && (
                  <div className="space-y-1.5">
                    <div className="text-[9px] text-amber-100">The SDK manager is waiting for your decision on the Android SDK license.</div>
                    <div className="flex gap-2">
                      <button onClick={() => respondToSdkLicense(true)} className="flex-1 rounded bg-emerald-700 px-2 py-1 text-[9px] text-white hover:bg-emerald-600">Accept license &amp; continue</button>
                      <button onClick={() => respondToSdkLicense(false)} className="rounded border border-border px-2 py-1 text-[9px] text-secondary hover:bg-btn-hover">Decline</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2 border-t border-border pt-3">
              <button onClick={() => setCreateAvdOpen(false)} className="flex-1 rounded border border-border px-2 py-2 text-[10px] text-secondary hover:bg-btn-hover">Cancel</button>
              <button onClick={createAvd} disabled={!newAvdName.trim() || !selectedSystemImage?.installed || Boolean(busyAction)} className="flex-1 rounded bg-emerald-600/80 px-2 py-2 text-[10px] text-white hover:bg-emerald-600 disabled:opacity-40">
                {busyAction === 'create-avd' ? <Loader2 size={11} className="mr-1 inline animate-spin" /> : null}
                Create AVD
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};

export default AndroidEmulatorPanel;
