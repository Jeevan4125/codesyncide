// src/renderer/utils/dialogUtils.ts

/**
 * Safely shows a prompt dialog with fallback for environments where prompt() is not available
 */
export const safePrompt = (message: string, defaultValue?: string): string | null => {
  // Check if running in a secure context where prompt is blocked
  if (typeof window === 'undefined') {
    console.warn('⚠️ window not available, prompt() not supported');
    return null;
  }
  
  // Check if prompt is actually available and not blocked
  if (typeof window.prompt === 'function') {
    try {
      return window.prompt(message, defaultValue);
    } catch (e) {
      console.warn('⚠️ window.prompt() threw error:', e);
      return null;
    }
  }
  
  console.warn('⚠️ prompt() not available in this environment');
  
  // Fallback: Try using Electron's dialog API if available
  try {
    const api = (window as any).electronAPI;
    if (api && typeof api.showInputDialog === 'function') {
      // You'll need to implement showInputDialog in your preload script
      // For now, return null
      console.warn('⚠️ electronAPI.showInputDialog not implemented');
    }
  } catch (e) {
    console.warn('⚠️ Failed to use electronAPI:', e);
  }
  
  return null;
};

/**
 * Safely shows a confirm dialog with fallback for environments where confirm() is not available
 */
export const safeConfirm = (message: string): boolean => {
  if (typeof window === 'undefined') {
    console.warn('⚠️ window not available, confirm() not supported');
    return false;
  }
  
  if (typeof window.confirm === 'function') {
    try {
      return window.confirm(message);
    } catch (e) {
      console.warn('⚠️ window.confirm() threw error:', e);
      return false;
    }
  }
  
  console.warn('⚠️ confirm() not available in this environment');
  return false;
};

/**
 * Safely shows an alert with fallback
 */
export const safeAlert = (message: string): void => {
  if (typeof window === 'undefined') {
    console.warn('⚠️ Alert:', message);
    return;
  }
  
  if (typeof window.alert === 'function') {
    try {
      window.alert(message);
      return;
    } catch (e) {
      console.warn('⚠️ window.alert() threw error:', e);
    }
  }
  
  console.warn('⚠️ Alert (fallback):', message);
};