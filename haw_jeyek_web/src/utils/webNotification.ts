let desktopNotification: Notification | null = null;

export async function showWebNotification(
  title: string,
  options: NotificationOptions,
): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return false;
    }

    if ('serviceWorker' in navigator) {
      try {
        const registration = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<never>((_, reject) =>
            window.setTimeout(
              () => reject(new Error('Service worker notification timeout')),
              2000,
            ),
          ),
        ]);
        await registration.showNotification(title, options);
        return true;
      } catch {
        // Fall through to the desktop fallback when the service worker is unavailable.
      }
    }

    desktopNotification?.close();
    desktopNotification = new Notification(title, options);
    desktopNotification.onclick = () => {
      window.focus();
      desktopNotification?.close();
      desktopNotification = null;
    };
    return true;
  } catch {
    // Notifications are optional; autoplay, permission, or platform
    // restrictions must not interrupt the ringtone flow.
    return false;
  }
}

export async function closeWebNotificationsByTag(
  tag: string,
): Promise<void> {
  try {
    desktopNotification?.close();
    desktopNotification = null;
    if (!('serviceWorker' in navigator)) return;

    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) =>
        window.setTimeout(
          () => reject(new Error('Service worker notification timeout')),
          2000,
        ),
      ),
    ]);
    const notifications = await registration.getNotifications({ tag });
    notifications.forEach((notification) => notification.close());
  } catch {
    // Notification cleanup is optional.
  }
}
