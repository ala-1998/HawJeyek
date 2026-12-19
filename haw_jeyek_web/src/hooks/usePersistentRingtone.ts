import { useCallback, useEffect, useRef, useState } from 'react';

interface RingtoneOptions {
  title: string;
  body: string;
  ringtoneUrl?: string;
}

let ringtoneAudio: HTMLAudioElement | null = null;
let ringtoneInterval: number | null = null;
let ringtoneNotification: Notification | null = null;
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
  const [soundBlocked, setSoundBlocked] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const enableSound = useCallback(async (): Promise<boolean> => {
    try {
      if (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'default'
      ) {
        await Notification.requestPermission();
      }

      const audio = getAudio('/sounds/new-order.mp3');
      audio.currentTime = 0;
      await audio.play();
      audio.pause();
      audio.currentTime = 0;

      localStorage.setItem('hawjeyek_ringtone_enabled', 'true');
      if (mountedRef.current) {
        setSoundEnabled(true);
        setSoundBlocked(false);
      }
      return true;
    } catch {
      localStorage.setItem('hawjeyek_ringtone_enabled', 'false');
      if (mountedRef.current) {
        setSoundEnabled(false);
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
    if (ringtoneNotification) {
      ringtoneNotification.close();
      ringtoneNotification = null;
    }
    ringtoneActive = false;
    if (mountedRef.current) setIsPlaying(false);
  }, []);

  const startRingtone = useCallback(
    (options: RingtoneOptions) => {
      if (ringtoneActive) return;
      ringtoneActive = true;
      if (mountedRef.current) setIsPlaying(true);

      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([250, 150, 250]);
      }

      if (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        ringtoneNotification?.close();
        ringtoneNotification = new Notification(options.title, {
          body: options.body,
          icon: '/favicon.ico',
          tag: 'hawjeyek-new-order',
          requireInteraction: true,
        });
        ringtoneNotification.onclick = () => {
          window.focus();
          ringtoneNotification?.close();
        };
      }

      const audio = getAudio(options.ringtoneUrl ?? '/sounds/new-order.mp3');
      const ring = () => {
        audio.currentTime = 0;
        void audio.play().catch(() => {
          if (mountedRef.current) setSoundBlocked(true);
        });
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate([250, 150, 250]);
        }
      };

      ring();
      ringtoneInterval = window.setInterval(ring, 3000);
    },
    [],
  );

  useEffect(() => stopRingtone, [stopRingtone]);

  return {
    startRingtone,
    stopRingtone,
    enableSound,
    isPlaying,
    soundEnabled,
    soundBlocked,
  };
}
