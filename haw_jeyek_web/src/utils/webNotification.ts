let desktopNotification: Notification | null = null;

export async function showWebNotification(
  title: string,
  options: NotificationOptions,
): Promise<void> {
  try {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return;
    }

    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(title, options);
      return;
    }

    desktopNotification?.close();
    desktopNotification = new Notification(title, options);
    desktopNotification.onclick = () => {
      window.focus();
      desktopNotification?.close();
      desktopNotification = null;
    };
  } catch {
    // Notifications are optional; autoplay, permission, or platform
    // restrictions must not interrupt the ringtone flow.
  }
}

export async function closeWebNotificationsByTag(
  tag: string,
): Promise<void> {
  try {
    desktopNotification?.close();
    desktopNotification = null;
    if (!('serviceWorker' in navigator)) return;

    const registration = await navigator.serviceWorker.ready;
    const notifications = await registration.getNotifications({ tag });
    notifications.forEach((notification) => notification.close());
  } catch {
    // Notification cleanup is optional.
  }
}
