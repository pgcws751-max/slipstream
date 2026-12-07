/// <reference lib="webworker" />
// 웹 푸시 수신 전용 서비스 워커 (캐싱은 하지 않음)
declare const self: ServiceWorkerGlobalScope;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
	let d: { title?: string; body?: string; tag?: string } = {};
	try {
		d = e.data?.json() ?? {};
	} catch {
		d = { body: e.data?.text() };
	}
	e.waitUntil(
		self.registration.showNotification(d.title ?? 'Slipstream', {
			body: d.body ?? '',
			tag: d.tag,
			icon: new URL('icon-192.png', self.registration.scope).href,
			badge: new URL('icon-192.png', self.registration.scope).href
		})
	);
});

self.addEventListener('notificationclick', (e) => {
	e.notification.close();
	e.waitUntil(
		(async () => {
			const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
			const c = all.find((w) => w.url.startsWith(self.registration.scope));
			if (c) return c.focus();
			return self.clients.openWindow(self.registration.scope);
		})()
	);
});
