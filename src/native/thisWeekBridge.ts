import { NativePermissionStatus, TimetableSlot } from '../types';

type PluginListenerHandle = { remove: () => void | Promise<void> };

interface ThisWeekBlockerPlugin {
  syncScheduleAndLock(options: {
    slotsJson: string;
    manualLockUntilMs: number;
    allowlistPackages: string[];
  }): Promise<void>;
  getPermissionStatus(): Promise<NativePermissionStatus>;
  requestPermission(options: {
    type: 'usage' | 'overlay' | 'notifications' | 'battery';
  }): Promise<void>;
  sendNotificationNow?(options: {
    title: string;
    body: string;
  }): Promise<void>;
  saveVaultSnapshot?(options: { vaultJson: string }): Promise<void>;
  loadVaultSnapshot?(): Promise<{ vaultJson: string }>;
  exportBackupFile?(options: {
    fileName: string;
    vaultJson: string;
  }): Promise<{ ok: boolean; savedPath?: string; error?: string }>;
  shareBackupFile?(options: {
    fileName: string;
    vaultJson: string;
  }): Promise<{ ok: boolean }>;
  addListener?(
    eventName: 'permissionsChanged',
    listenerFunc: (status: NativePermissionStatus) => void,
  ): Promise<PluginListenerHandle> | PluginListenerHandle;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      ThisWeekBlocker?: ThisWeekBlockerPlugin;
    };
  };
}

export const SAMSUNG_A07_ALLOWLIST = [
  // Phone & Dialer
  'com.samsung.android.dialer',
  'com.samsung.android.incallui',
  'com.android.incallui',
  'com.google.android.dialer',
  'com.android.dialer',
  'com.android.server.telecom',
  // Contacts
  'com.samsung.android.app.contacts',
  'com.android.contacts',
  'com.google.android.contacts',
  // Calculator
  'com.sec.android.app.popupcalculator',
  'com.samsung.android.calculator',
  'com.google.android.calculator',
  'com.android.calculator2',
  // Settings
  'com.android.settings',
  // This Week App
  'com.risinu.thisweek',
];

export function normalizePermissionStatus(
  raw: unknown,
  fallbackNative = false,
): NativePermissionStatus {
  const obj =
    raw && typeof raw === 'object' ? (raw as Partial<NativePermissionStatus>) : {};
  return {
    isNativeAndroid:
      typeof obj.isNativeAndroid === 'boolean' ? obj.isNativeAndroid : fallbackNative,
    usageAccess: Boolean(obj.usageAccess),
    overlayAccess: Boolean(obj.overlayAccess),
    notifications: Boolean(obj.notifications),
    batteryUnrestricted: Boolean(obj.batteryUnrestricted),
  };
}

function getPlugin(): ThisWeekBlockerPlugin | null {
  if (typeof window === 'undefined') return null;
  const win = window as CapacitorWindow;
  return win.Capacitor?.Plugins?.ThisWeekBlocker ?? null;
}

export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as CapacitorWindow;
  try {
    return Boolean(win.Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export async function syncNativeBlockerAndAlarms(
  slots: TimetableSlot[],
  manualLockUntilMs: number,
): Promise<void> {
  const plugin = getPlugin();
  if (!plugin || typeof plugin.syncScheduleAndLock !== 'function') return;
  try {
    await plugin.syncScheduleAndLock({
      slotsJson: JSON.stringify(slots),
      manualLockUntilMs,
      allowlistPackages: SAMSUNG_A07_ALLOWLIST,
    });
  } catch {
    // Non-fatal in web preview
  }
}

export async function fetchNativePermissions(): Promise<NativePermissionStatus> {
  const plugin = getPlugin();
  if (!plugin || typeof plugin.getPermissionStatus !== 'function') {
    let notifGranted = false;
    try {
      notifGranted =
        typeof Notification !== 'undefined' && Notification.permission === 'granted';
    } catch {
      notifGranted = false;
    }
    return normalizePermissionStatus(
      {
        isNativeAndroid: false,
        notifications: notifGranted,
      },
      false,
    );
  }
  try {
    const status = await plugin.getPermissionStatus();
    return normalizePermissionStatus(status, true);
  } catch {
    return normalizePermissionStatus({}, true);
  }
}

export async function requestNativePermission(
  type: 'usage' | 'overlay' | 'notifications' | 'battery',
): Promise<void> {
  const plugin = getPlugin();
  if (!plugin || typeof plugin.requestPermission !== 'function') {
    if (
      type === 'notifications' &&
      typeof Notification !== 'undefined' &&
      typeof Notification.requestPermission === 'function'
    ) {
      try {
        await Notification.requestPermission();
      } catch {
        // Ignore blocked or unsupported browser permission prompt
      }
    }
    return;
  }
  try {
    await plugin.requestPermission({ type });
  } catch {
    // Ignore
  }
}

export function subscribeNativePermissionsChanged(
  cb: (status: NativePermissionStatus) => void,
): () => void {
  const plugin = getPlugin();
  if (!plugin || typeof plugin.addListener !== 'function') return () => {};
  let handle: PluginListenerHandle | null = null;
  let disposed = false;

  const cleanupHandle = (target: PluginListenerHandle | null | undefined) => {
    if (!target || typeof target.remove !== 'function') return;
    try {
      const res = target.remove();
      if (res && typeof (res as Promise<void>).catch === 'function') {
        void (res as Promise<void>).catch(() => {});
      }
    } catch {
      // Ignore cleanup errors
    }
  };

  try {
    const ret: unknown = plugin.addListener('permissionsChanged', (status) => {
      if (!disposed) {
        cb(normalizePermissionStatus(status, true));
      }
    });

    if (ret && typeof (ret as Promise<PluginListenerHandle>).then === 'function') {
      (ret as Promise<PluginListenerHandle>)
        .then((h) => {
          if (disposed) {
            cleanupHandle(h);
          } else {
            handle = h ?? null;
          }
        })
        .catch(() => {});
    } else if (ret && typeof (ret as PluginListenerHandle).remove === 'function') {
      if (disposed) {
        cleanupHandle(ret as PluginListenerHandle);
      } else {
        handle = ret as PluginListenerHandle;
      }
    }
  } catch {
    return () => {};
  }

  return () => {
    disposed = true;
    cleanupHandle(handle);
    handle = null;
  };
}

export async function sendNativeNotification(
  title: string,
  body: string,
): Promise<void> {
  const plugin = getPlugin();
  if (plugin?.sendNotificationNow) {
    try {
      await plugin.sendNotificationNow({ title, body });
      return;
    } catch {
      // Fallback below
    }
  }
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  } catch {
    // Ignore
  }
}

export async function syncNativeVaultSnapshot(vaultJson: string): Promise<void> {
  const plugin = getPlugin();
  if (!plugin?.saveVaultSnapshot || !vaultJson) return;
  try {
    await plugin.saveVaultSnapshot({ vaultJson });
  } catch {
    // Non-fatal in web preview or older native binary
  }
}

export async function fetchNativeVaultSnapshot(): Promise<string | null> {
  const plugin = getPlugin();
  if (!plugin?.loadVaultSnapshot) return null;
  try {
    const res = await plugin.loadVaultSnapshot();
    const raw = res?.vaultJson;
    return typeof raw === 'string' && raw.trim().length > 0 ? raw : null;
  } catch {
    return null;
  }
}

export async function exportNativeBackupFile(
  fileName: string,
  vaultJson: string,
): Promise<{ ok: boolean; savedPath?: string; error?: string } | null> {
  const plugin = getPlugin();
  if (!plugin?.exportBackupFile) return null;
  try {
    return await plugin.exportBackupFile({ fileName, vaultJson });
  } catch {
    return null;
  }
}

export async function shareNativeBackup(
  fileName: string,
  vaultJson: string,
): Promise<boolean> {
  const plugin = getPlugin();
  if (plugin?.shareBackupFile) {
    try {
      const res = await plugin.shareBackupFile({ fileName, vaultJson });
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: fileName, text: vaultJson });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
