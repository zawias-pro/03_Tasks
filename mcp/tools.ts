import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { pbRequest, type McpContext } from './auth.ts'

const ok = (data: unknown) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
})

const fail = (error: unknown) => ({
  isError: true as const,
  content: [{ type: 'text' as const, text: error instanceof Error ? error.message : String(error) }],
})

const requireFull = (context: McpContext) => {
  if (context.bot.permission !== 'full') throw new Error('Bot ma tylko uprawnienie read.')
}

const taskPath = (id: string) => `/api/collections/tasks/records/${encodeURIComponent(id)}`

const ensureTaskInWorkspace = async (context: McpContext, id: string) => {
  const task = (await pbRequest(context, taskPath(id))) as Record<string, unknown>
  if (task.workspace !== context.bot.workspace) throw new Error('Zadanie należy do innego workspace.')
  return task
}

const tool = <Args>(
  server: McpServer,
  name: string,
  config: { title: string; description: string; inputSchema?: z.ZodRawShape },
  handler: (args: Args) => Promise<unknown>,
) => {
  server.registerTool(name, config, async (args) => {
    try {
      return ok(await handler(args as Args))
    } catch (error) {
      return fail(error)
    }
  })
}

export const registerTools = (server: McpServer, context: McpContext): void => {
  tool(server, 'list_tasks', {
    title: 'List tasks',
    description: 'List tasks or events in the bot workspace. Defaults to tasks only unless kind=event is requested.',
    inputSchema: {
      status: z.enum(['open', 'in_progress', 'done']).optional(),
      kind: z.enum(['task', 'event']).optional(),
      include_done: z.boolean().optional(),
      limit: z.number().int().min(1).max(200).optional(),
    },
  }, async (args: { status?: string; kind?: string; include_done?: boolean; limit?: number }) => {
    const params = new URLSearchParams()
    params.set('perPage', String(args.limit ?? 100))
    params.set('sort', '-updated')
    params.set('filter', `workspace = "${context.bot.workspace}"`)
    const response = (await pbRequest(context, `/api/collections/tasks/records?${params.toString()}`)) as {
      items?: Array<Record<string, unknown>>
    }
    let items = response.items ?? []
    const wantedKind = args.kind ?? 'task'
    items = items.filter((item) => (item.kind === 'event' ? 'event' : 'task') === wantedKind)
    if (args.status) items = items.filter((item) => item.status === args.status)
    else if (!args.include_done) items = items.filter((item) => item.status !== 'done')
    return items
  })

  tool(server, 'get_task', {
    title: 'Get task',
    description: 'Get one task with comments, relations and history.',
    inputSchema: { id: z.string().min(1) },
  }, async (args: { id: string }) => {
    const task = await ensureTaskInWorkspace(context, args.id)
    const comments = (await pbRequest(
      context,
      `/api/collections/comments/records?filter=${encodeURIComponent(`task = "${args.id}"`)}&sort=created`,
    )) as { items?: unknown[] }
    const relations = (await pbRequest(
      context,
      `/api/collections/task_relations/records?filter=${encodeURIComponent(`from_task = "${args.id}" || to_task = "${args.id}"`)}`,
    )) as { items?: unknown[] }
    const history = (await pbRequest(
      context,
      `/api/collections/events/records?filter=${encodeURIComponent(`entity = "tasks" && entity_id = "${args.id}"`)}&sort=-created&perPage=100`,
    )) as { items?: unknown[] }
    return {
      task,
      comments: comments.items ?? [],
      relations: relations.items ?? [],
      history: history.items ?? [],
    }
  })

  tool(server, 'create_task', {
    title: 'Create task',
    description: 'Create a task. Defaults to Inbox, open, normal priority, no dates unless explicitly passed.',
    inputSchema: {
      title: z.string().min(1).max(500),
      description: z.string().max(10000).optional(),
      inbox: z.boolean().optional(),
      priority: z.enum(['normal', 'high']).optional(),
      kind: z.enum(['task', 'event']).optional(),
      due_at: z.string().optional(),
      available_from: z.string().optional(),
      planned_week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      today_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      starts_at: z.string().optional(),
      ends_at: z.string().optional(),
      reminder_at: z.string().optional(),
      reminder_repeat_minutes: z.number().int().min(0).max(1440).optional(),
      recurrence_kind: z.enum(['none', 'after_completion', 'weekdays', 'day_of_month', 'yearly']).optional(),
      recurrence_interval: z.number().int().min(0).max(3650).optional(),
      recurrence_weekdays: z.array(z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])).optional(),
      recurrence_day: z.number().int().min(0).max(31).optional(),
      recurrence_anchor: z.string().max(5).optional(),
      tags: z.array(z.string()).optional(),
    },
  }, async (args: Record<string, unknown>) => {
    requireFull(context)
    const data: Record<string, unknown> = {
      workspace: context.bot.workspace,
      title: args.title,
      description: args.description ?? '',
      status: 'open',
      resolution: '',
      inbox: args.inbox ?? true,
      in_today: false,
      planned_week: '',
      today_time: '',
      priority: args.priority ?? 'normal',
      kind: args.kind ?? 'task',
      recurrence_kind: args.recurrence_kind ?? 'none',
    }
    for (const key of [
      'due_at',
      'available_from',
      'planned_week',
      'today_time',
      'starts_at',
      'ends_at',
      'reminder_at',
      'reminder_repeat_minutes',
      'recurrence_interval',
      'recurrence_weekdays',
      'recurrence_day',
      'recurrence_anchor',
      'tags',
    ]) {
      if (args[key] !== undefined) data[key] = args[key]
    }
    return pbRequest(context, '/api/collections/tasks/records', 'POST', data)
  })

  tool(server, 'update_task', {
    title: 'Update task',
    description: 'Update fields of a task in the bot workspace.',
    inputSchema: {
      id: z.string().min(1),
      title: z.string().min(1).max(500).optional(),
      description: z.string().max(10000).optional(),
      status: z.enum(['open', 'in_progress', 'done']).optional(),
      resolution: z.enum(['', 'completed', "won't_do", 'duplicate']).optional(),
      inbox: z.boolean().optional(),
      in_today: z.boolean().optional(),
      priority: z.enum(['normal', 'high']).optional(),
      kind: z.enum(['task', 'event']).optional(),
      deleted_at: z.string().optional(),
      due_at: z.string().optional(),
      available_from: z.string().optional(),
      planned_week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      today_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      starts_at: z.string().optional(),
      ends_at: z.string().optional(),
      reminder_at: z.string().optional(),
      reminder_repeat_minutes: z.number().int().min(0).max(1440).optional(),
      recurrence_kind: z.enum(['none', 'after_completion', 'weekdays', 'day_of_month', 'yearly']).optional(),
      recurrence_interval: z.number().int().min(0).max(3650).optional(),
      recurrence_weekdays: z.array(z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])).optional(),
      recurrence_day: z.number().int().min(0).max(31).optional(),
      recurrence_anchor: z.string().max(5).optional(),
      tags: z.array(z.string()).optional(),
    },
  }, async (args: Record<string, unknown>) => {
    requireFull(context)
    const { id, ...changes } = args
    await ensureTaskInWorkspace(context, String(id))
    return pbRequest(context, taskPath(String(id)), 'PATCH', changes)
  })

  tool(server, 'add_comment', {
    title: 'Add comment',
    description: 'Add a comment to a task in the bot workspace. Author is the bot identity.',
    inputSchema: {
      task: z.string().min(1),
      body: z.string().min(1).max(10000),
    },
  }, async (args: { task: string; body: string }) => {
    requireFull(context)
    await ensureTaskInWorkspace(context, args.task)
    return pbRequest(context, '/api/collections/comments/records', 'POST', {
      workspace: context.bot.workspace,
      task: args.task,
      body: args.body,
    })
  })

  tool(server, 'create_relation', {
    title: 'Create relation',
    description: 'Create a typed relation between two tasks in the bot workspace.',
    inputSchema: {
      from_task: z.string().min(1),
      to_task: z.string().min(1),
      kind: z.enum(['relates_to', 'blocked_by', 'blocks', 'follows', 'followed_by', 'blocked']),
    },
  }, async (args: { from_task: string; to_task: string; kind: string }) => {
    requireFull(context)
    await ensureTaskInWorkspace(context, args.from_task)
    await ensureTaskInWorkspace(context, args.to_task)
    return pbRequest(context, '/api/collections/task_relations/records', 'POST', {
      workspace: context.bot.workspace,
      from_task: args.from_task,
      to_task: args.to_task,
      kind: args.kind,
    })
  })

  tool(server, 'list_tags', {
    title: 'List tags',
    description: 'List active tags in the bot workspace. Set include_deleted=true to include soft-deleted tags.',
    inputSchema: { include_deleted: z.boolean().optional() },
  }, async (args: { include_deleted?: boolean }) => {
    const response = (await pbRequest(
      context,
      `/api/collections/tags/records?filter=${encodeURIComponent(`workspace = "${context.bot.workspace}"`)}&sort=name&perPage=200`,
    )) as { items?: Array<Record<string, unknown>> }
    const items = response.items ?? []
    return args.include_deleted ? items : items.filter((item) => !item.deleted_at)
  })

  tool(server, 'create_tag', {
    title: 'Create tag',
    description: 'Create a tag in the bot workspace.',
    inputSchema: { name: z.string().min(1).max(100) },
  }, async (args: { name: string }) => {
    requireFull(context)
    return pbRequest(context, '/api/collections/tags/records', 'POST', {
      workspace: context.bot.workspace,
      name: args.name,
      color: '',
      deleted_at: '',
    })
  })

  tool(server, 'delete_tag', {
    title: 'Delete tag',
    description: 'Soft-delete a tag in the bot workspace without removing it from tasks or audit history.',
    inputSchema: { id: z.string().min(1) },
  }, async (args: { id: string }) => {
    requireFull(context)
    const path = `/api/collections/tags/records/${encodeURIComponent(args.id)}`
    const tag = (await pbRequest(context, path)) as Record<string, unknown>
    if (tag.workspace !== context.bot.workspace) throw new Error('Tag należy do innego workspace.')
    return pbRequest(context, path, 'PATCH', { deleted_at: new Date().toISOString() })
  })
}
