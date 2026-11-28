/// <reference lib="webworker" />
import { cleanupOutdatedCaches } from 'workbox-precaching';

declare let self: ServiceWorkerGlobalScope;

// Reference manifest for VitePWA injectManifest build compatibility without trapping live HTML/JS updates
(self as any)._wbAssets = self.__WB_MANIFEST;
cleanupOutdatedCaches();

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('push', (event) => {
  let data: any = {};
  try {
    data = event.data?.json() ?? {};
  } catch (e) {
    data = { title: 'SoundLink Alert', body: event.data ? event.data.text() : 'New activity' };
  }

  const title = data.title || 'SoundLink Messenger';
  const isCall = data.type === 'call' || (title && title.toLowerCase().includes('incoming'));
  const isMissedCall = data.type === 'missed_call' || (title && title.toLowerCase().includes('missed'));

  const actions = isCall
    ? [
        { action: 'answer', title: '📞 Answer' },
        { action: 'decline', title: '❌ Decline' }
      ]
    : isMissedCall
    ? [
        { action: 'call_back', title: '📞 Call Back' }
      ]
    : [
        { action: 'open', title: '💬 Open Chat' }
      ];

  const options: any = {
    body: data.body || (isCall ? 'Incoming HD Call...' : 'You have a new message on SoundLink'),
    icon: data.icon || '/icon.svg',
    badge: '/icon.svg',
    tag: data.tag || (isCall ? `call-${data.callId || 'active'}` : isMissedCall ? `missed-${Date.now()}` : `chat-${data.chatId || 'msg'}`),
    renotify: true,
    requireInteraction: isCall,
    vibrate: isCall
      ? [500, 250, 500, 250, 800, 300, 500, 250]
      : [200, 100, 200, 100, 200],
    data: {
      url: data.url || '/',
      callId: data.callId,
      type: data.type
    },
    actions
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const action = event.action;
  const urlToOpen = data.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (let i = 0; i < windowClients.length; i++) {
        const client = windowClients[i];
        if ('focus' in client) {
          if (action === 'decline' && data.callId) {
            client.postMessage({ type: 'DECLINE_CALL', callId: data.callId });
          } else if (action === 'answer' && data.callId) {
            client.postMessage({ type: 'ANSWER_CALL', callId: data.callId });
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(urlToOpen);
    })
  );
});
