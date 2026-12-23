import { db } from '../db.ts'
import { pb } from '../lib/pocketbase.ts'
import type { LocalRelation, LocalTag, LocalTask, RelationKind } from '../model.ts'
import { normalizeRemote } from '../sync.ts'

const requireOnline = () => {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Ta operacja wymaga połączenia z siecią.')
  }
}

const createTag = async (workspace: string, name: string) => {
  requireOnline()
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Nazwa tagu nie może być pusta.')
  const created = await pb.collection('tags').create({ workspace, name: trimmed })
  const tag: LocalTag = {
    id: created.id,
    workspace: created.workspace,
    name: created.name,
    color: typeof created.color === 'string' ? created.color : '',
  }
  await db.tags.put(tag)
  return tag
}

const createRelation = async (workspace: string, fromTask: string, toTask: string, kind: RelationKind) => {
  requireOnline()
  const created = await pb.collection('task_relations').create({
    workspace,
    from_task: fromTask,
    to_task: toTask,
    kind,
  })
  const relation: LocalRelation = {
    id: created.id,
    workspace: created.workspace,
    from_task: created.from_task,
    to_task: created.to_task,
    kind: created.kind as RelationKind,
  }
  await db.relations.put(relation)
  return relation
}

const deleteRelation = async (id: string) => {
  requireOnline()
  await pb.collection('task_relations').delete(id)
  await db.relations.delete(id)
}

const createFollowUp = async (task: LocalTask, title: string) => {
  requireOnline()
  const trimmed = title.trim()
  if (!trimmed) throw new Error('Tytuł następnego zadania nie może być pusty.')
  const created = await pb.collection('tasks').create({
    workspace: task.workspace,
    title: trimmed,
    description: '',
    status: 'open',
    resolution: '',
    inbox: false,
    in_today: false,
    priority: 'normal',
    recurrence_kind: 'none',
  })
  const relation = await pb.collection('task_relations').create({
    workspace: task.workspace,
    from_task: created.id,
    to_task: task.id,
    kind: 'follows',
  })
  const nextTask = normalizeRemote(created)
  await db.tasks.put(nextTask)
  await db.relations.put({
    id: relation.id,
    workspace: relation.workspace,
    from_task: relation.from_task,
    to_task: relation.to_task,
    kind: 'follows',
  })
  return nextTask
}

export { createFollowUp, createRelation, createTag, deleteRelation }
