import { useCallback, useEffect, useRef, useState } from 'react';
import {
  closeWebNotificationsByTag,
  showWebNotification,
} from '../utils/webNotification';
import { useAuthStore } from '../store/auth.store';

interface RingtoneOptions {
  title: string;
  body: string;
  orderId: string;
  ringtoneUrl?: string;
}

interface InAppOrderBanner {
  title: string;
  body: string;
  orderId: string;
}

let ringtoneAudio: HTMLAudioElement | null = null;
let ringtoneInterval: number | null = null;
let ringtoneActive = false;

function getAudio(ringtoneUrl: string): HTMLAudioElement {
  if (!ringtoneAudio) {
    ringtoneAudio = new Audio(ringtoneUrl);
  }
  return ringtoneAudio;
}

export function usePersistentRingtone() {
  const [isPlaying, setIsPlaying] = useState(ringtoneActive);
  const [soundEnabled, setSoundEnabled] = useState(
    typeof window !== 'undefined'
      ? localStorage.getItem('hawjeyek_ringtone_enabled') === 'true'
      : false,
  );
  const [audioUnlocked, setAudioUnlocked] = useState(
    typeof window !== 'undefined'
      ? localStorage.getItem('hawjeyek_audio_unlocked') === 'true'
      : false,
  );
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [newOrderBanner, setNewOrderBanner] =
    useState<InAppOrderBanner | null>(null);
  const mountedRef = useRef(true);
  const seenOrderIds = useRef(new Set<string>());
  const token = useAuthStore((state) => state.token);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const enableSound = useCallback(async (): Promise<boolean> => {
    try {
      const audio = getAudio('/sounds/new-order.mp3');
      audio.currentTime = 0;
      const playback = audio.play();
      await playback;
      audio.pause();
      audio.currentTime = 0;

      localStorage.setItem('hawjeyek_ringtone_enabled', 'true');
      localStorage.setItem('hawjeyek_audio_unlocked', 'true');
      if (mountedRef.current) {
        setSoundEnabled(true);
        setAudioUnlocked(true);
        setSoundBlocked(false);
      }
      return true;
    } catch {
      localStorage.setItem('hawjeyek_ringtone_enabled', 'false');
      localStorage.setItem('hawjeyek_audio_unlocked', 'false');
      if (mountedRef.current) {
        setSoundEnabled(false);
        setAudioUnlocked(false);
        setSoundBlocked(true);
      }
      return false;
    }
  }, []);

  const stopRingtone = useCallback(() => {
    if (ringtoneInterval !== null) {
      window.clearInterval(ringtoneInterval);
      ringtoneInterval = null;
    }
    if (ringtoneAudio) {
      ringtoneAudio.pause();
      ringtoneAudio.currentTime = 0;
    }
    for (const orderId of seenOrderIds.current) {
      void closeWebNotificationsByTag(`hawjeyek-order-${orderId}`);
    }
    seenOrderIds.current.clear();
    ringtoneActive = false;
    if (mountedRef.current) setNewOrderBanner(null);
    if (mountedRef.current) setIsPlaying(false);
  }, []);

  const startRingtone = useCallback(
    (options: RingtoneOptions) => {
      if (seenOrderIds.current.has(options.orderId)) return;
      console.log('Ringtone start for', options.orderId);
      seenOrderIds.current.add(options.orderId);
      if (mountedRef.current) {
        setNewOrderBanner({
          title: options.title,
          body: options.body,
          orderId: options.orderId,
        });
      }

      const notificationTag = `hawjeyek-order-${options.orderId}`;
      if (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        void (async () => {
          try {
            await showWebNotification(options.title, {
              body: options.body,
              icon: '/favicon.ico',
              tag: notificationTag,
              requireInteraction: true,
            });
          } catch {
            // Notification failures must not affect the ringtone loop.
          }
        })();
      }

      const audio = getAudio(options.ringtoneUrl ?? '/sounds/new-order.mp3');
      const ring = () => {
        try {
          audio.currentTime = 0;
          void audio.play().catch(() => {
            if (mountedRef.current) setSoundBlocked(true);
          });
          if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate([250, 150, 250]);
          }
        } catch {
          if (mountedRef.current) setSoundBlocked(true);
        }
      };

      if (!ringtoneActive) {
        ringtoneActive = true;
        if (mountedRef.current) setIsPlaying(true);
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate([250, 150, 250]);
        }
      }

      ring();
      if (ringtoneInterval === null) {
        ringtoneInterval = window.setInterval(ring, 3000);
      }
    },
    [],
  );

  useEffect(() => stopRingtone, [stopRingtone]);
  useEffect(() => {
    if (!token) stopRingtone();
  }, [stopRingtone, token]);

  return {
    startRingtone,
    stopRingtone,
    enableSound,
    isPlaying,
    soundEnabled,
    soundBlocked,
    audioUnlocked,
    newOrderBanner,
  };
}
