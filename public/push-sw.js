self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = {}
  }
  const taskId = typeof data.taskId === 'string' ? data.taskId : ''
  const title = typeof data.title === 'string' && data.title ? data.title : '03_Tasks'
  const body = typeof data.body === 'string' && data.body ? data.body : 'Przypomnienie o zadaniu'
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: taskId ? 'task-reminder-' + taskId : 'task-reminder',
      renotify: true,
      data: { taskId, action: '' },
      actions: [
        { action: 'done', title: 'Zrobione' },
        { action: 'snooze', title: 'Drzemka 10 min' },
        { action: 'dismiss', title: 'Dismiss' },
      ],
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  const action = event.action || ''
  const taskId = event.notification.data && event.notification.data.taskId ? event.notification.data.taskId : ''
  event.notification.close()
  if (action === 'dismiss') return

  let url = '/'
  if (taskId && action === 'done') url = '/?reminderAction=done&taskId=' + encodeURIComponent(taskId)
  else if (taskId && action === 'snooze') url = '/?reminderAction=snooze&taskId=' + encodeURIComponent(taskId)
  else if (taskId) url = '/?taskId=' + encodeURIComponent(taskId)

  event.waitUntil(
    (async () => {
      const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows) {
        try {
          const parsed = new URL(client.url)
          if (parsed.origin === self.location.origin) {
            if ('navigate' in client) {
              try {
                await client.navigate(url)
              } catch {
                // focus below is still useful if navigation is unavailable
              }
            }
            return client.focus()
          }
        } catch {
          // ignore malformed client URLs
        }
      }
      return clients.openWindow(url)
    })(),
  )
})
