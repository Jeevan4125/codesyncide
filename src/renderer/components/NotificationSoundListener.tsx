import { type FC, useEffect } from 'react';
import notificationSound from '../assets/notification.mp3';
import alternateNotificationSound from '../assets/notification-sound.mp3';
import { SettingsStore } from '../modules/settings';
import { useNotificationStore } from '../store/notificationStore';

const LEGACY_SOUND_SETTING_KEY = 'codesync.notifications.sound';
const SOUND_ENABLED_SETTING = 'notifications.soundEnabled';
const SOUND_TONE_SETTING = 'notifications.soundTone';
const SOUND_VOLUME_SETTING = 'notifications.soundVolume';

const BUILT_IN_TONES: Record<
  string,
  Array<{ frequency: number; offset: number; duration: number }>
> = {
  'soft-chime': [
    { frequency: 659.25, offset: 0, duration: 0.18 },
    { frequency: 783.99, offset: 0.14, duration: 0.24 },
  ],
  'double-beep': [
    { frequency: 880, offset: 0, duration: 0.12 },
    { frequency: 660, offset: 0.16, duration: 0.12 },
  ],
};

const NotificationSoundListener: FC = () => {
  useEffect(() => {
    if (localStorage.getItem(LEGACY_SOUND_SETTING_KEY) === 'off') {
      SettingsStore.set(SOUND_ENABLED_SETTING, false);
      localStorage.removeItem(LEGACY_SOUND_SETTING_KEY);
    }

    const knownIds = new Set(
      useNotificationStore.getState().notifications.map((notification) => notification.id),
    );
    let hasHydrated = useNotificationStore.persist.hasHydrated();
    const audio = new Audio(notificationSound);
    const alternateAudio = new Audio(alternateNotificationSound);
    audio.preload = 'auto';
    alternateAudio.preload = 'auto';
    audio.load();
    alternateAudio.load();
    let audioContext: AudioContext | null = null;

    const playSound = () => {
      if (SettingsStore.get(SOUND_ENABLED_SETTING) !== true) return;

      const tone = String(SettingsStore.get(SOUND_TONE_SETTING));
      const volume = Math.min(
        1,
        Math.max(0, Number(SettingsStore.get(SOUND_VOLUME_SETTING)) / 100),
      );
      if (volume === 0) return;

      const notes = BUILT_IN_TONES[tone];
      if (notes) {
        try {
          audioContext ??= new AudioContext();
          const context = audioContext;
          void context.resume().then(() => {
            const startAt = context.currentTime;
            notes.forEach(({ frequency, offset, duration }) => {
              const oscillator = context.createOscillator();
              const gain = context.createGain();
              const noteStart = startAt + offset;
              oscillator.type = 'sine';
              oscillator.frequency.value = frequency;
              gain.gain.setValueAtTime(0.0001, noteStart);
              gain.gain.linearRampToValueAtTime(volume * 0.35, noteStart + 0.01);
              gain.gain.exponentialRampToValueAtTime(0.0001, noteStart + duration);
              oscillator.connect(gain);
              gain.connect(context.destination);
              oscillator.start(noteStart);
              oscillator.stop(noteStart + duration);
            });
          }).catch((error: unknown) => {
            console.warn('Could not play notification tone:', error);
          });
        } catch (error) {
          console.warn('Could not initialize notification tone:', error);
        }
        return;
      }

      const selectedAudio = tone === 'notification-sound' ? alternateAudio : audio;
      selectedAudio.volume = volume;
      selectedAudio.currentTime = 0;
      void selectedAudio.play().catch((error: unknown) => {
        console.warn('Could not play notification sound:', error);
      });
    };

    const unsubscribe = useNotificationStore.subscribe((state) => {
      const hasNewUnreadNotification = state.notifications.some(
        (notification) =>
          !notification.read &&
          notification.playSound !== false &&
          !knownIds.has(notification.id),
      );
      knownIds.clear();
      state.notifications.forEach((notification) => knownIds.add(notification.id));

      if (hasHydrated && hasNewUnreadNotification) playSound();
    });

    const handleNotificationToast = (event: Event) => {
      const { playNotificationSound } =
        (event as CustomEvent<{ playNotificationSound?: boolean }>).detail ?? {};
      if (playNotificationSound) playSound();
    };
    const handlePreviewNotificationSound = () => playSound();
    const handlePlayNotificationSound = () => playSound();
    window.addEventListener('showToast', handleNotificationToast);
    window.addEventListener('previewNotificationSound', handlePreviewNotificationSound);
    window.addEventListener('playNotificationSound', handlePlayNotificationSound);
    const unsubscribeHydration = useNotificationStore.persist.onFinishHydration(
      (state) => {
        hasHydrated = true;
        state.notifications.forEach((notification) => knownIds.add(notification.id));
      },
    );

    return () => {
      unsubscribe();
      unsubscribeHydration();
      window.removeEventListener('showToast', handleNotificationToast);
      window.removeEventListener('previewNotificationSound', handlePreviewNotificationSound);
      window.removeEventListener('playNotificationSound', handlePlayNotificationSound);
      audio.pause();
      alternateAudio.pause();
      void audioContext?.close();
    };
  }, []);

  return null;
};

export default NotificationSoundListener;
