type BotContext = {
  id: string
  name: string
  permission: 'read' | 'full'
  workspace: string
}

export type McpContext = {
  pbUrl: string
  token: string
  botToken: string
  bot: BotContext
}

export class InvalidBotTokenError extends Error {}

const pbUrl = (): string => {
  const value = process.env.POCKETBASE_URL
  if (!value) throw new Error('POCKETBASE_URL is required')
  return value.replace(/\/+$/, '')
}

export const authenticateBot = async (botToken: string): Promise<McpContext> => {
  if (!botToken) throw new InvalidBotTokenError('Brak tokenu bota.')
  const base = pbUrl()
  const sessionResponse = await fetch(`${base}/api/tasks/bot-session`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${botToken}` },
  })
  if ([400, 401, 403, 404].includes(sessionResponse.status)) {
    throw new InvalidBotTokenError('Nieprawidłowy token bota.')
  }
  if (!sessionResponse.ok) throw new Error(`PocketBase bot session failed with status ${sessionResponse.status}`)
  const session = (await sessionResponse.json()) as { token?: unknown; record?: unknown }
  if (typeof session.token !== 'string' || !session.record || typeof session.record !== 'object') {
    throw new Error('PocketBase returned an invalid bot session.')
  }
  const whoamiResponse = await fetch(`${base}/api/tasks/bot-whoami`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${botToken}` },
  })
  if (!whoamiResponse.ok) throw new Error(`PocketBase bot-whoami failed with status ${whoamiResponse.status}`)
  const raw = (await whoamiResponse.json()) as Partial<BotContext>
  if (typeof raw.id !== 'string' || typeof raw.name !== 'string' || typeof raw.workspace !== 'string') {
    throw new Error('PocketBase returned an invalid bot identity.')
  }
  if (raw.permission !== 'read' && raw.permission !== 'full') {
    throw new Error('PocketBase returned an invalid bot permission.')
  }
  return {
    pbUrl: base,
    token: session.token,
    botToken,
    bot: { id: raw.id, name: raw.name, permission: raw.permission, workspace: raw.workspace },
  }
}

export const pbRequest = async (
  context: McpContext,
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<unknown> => {
  const response = await fetch(`${context.pbUrl}${path}`, {
    method,
    headers: {
      Authorization: context.token,
      'X-Bot-Token': context.botToken,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  let parsed: unknown = text
  try {
    parsed = JSON.parse(text)
  } catch {
    // keep raw text for error reporting
  }
  if (!response.ok) {
    const message =
      typeof parsed === 'object' && parsed !== null && 'message' in parsed
        ? String((parsed as { message?: unknown }).message)
        : text
    throw new Error(`PocketBase ${method} ${path} failed (${response.status}): ${message}`)
  }
  return parsed
}
