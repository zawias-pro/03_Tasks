import { db } from '../db.ts'
import { createId } from '../lib/id.ts'
import type { LocalRelation, LocalTag, LocalTask, RelationKind } from '../model.ts'
import { enqueue } from '../outbox.ts'
import { createTask } from './local.ts'

const createTag = async (workspace: string, name: string) => {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Nazwa tagu nie może być pusta.')
  const existing = await db.tags.where('workspace').equals(workspace).filter((tag) => tag.name === trimmed).first()
  if (existing) return existing
  const tag: LocalTag = { id: createId(), workspace, name: trimmed, color: '' }
  await db.transaction('rw', db.tags, db.outbox, async () => {
    await db.tags.put(tag)
    await enqueue('tags', 'create', tag.id, tag)
  })
  return tag
}

const createRelation = async (workspace: string, fromTask: string, toTask: string, kind: RelationKind) => {
  if (fromTask === toTask) throw new Error('Relacja nie może wskazywać tego samego zadania.')
  const existing = await db.relations
    .where('workspace')
    .equals(workspace)
    .filter((relation) => relation.from_task === fromTask && relation.to_task === toTask && relation.kind === kind)
    .first()
  if (existing) return existing
  const relation: LocalRelation = {
    id: createId(),
    workspace,
    from_task: fromTask,
    to_task: toTask,
    kind,
  }
  await db.transaction('rw', db.relations, db.outbox, async () => {
    await db.relations.put(relation)
    await enqueue('relations', 'create', relation.id, relation)
  })
  return relation
}

const deleteRelation = async (id: string) => {
  const relation = await db.relations.get(id)
  if (!relation) return
  await db.transaction('rw', db.relations, db.outbox, async () => {
    await db.relations.delete(id)
    await enqueue('relations', 'delete', id, relation)
  })
}

const createFollowUp = async (task: LocalTask, title: string) => {
  const trimmed = title.trim()
  if (!trimmed) throw new Error('Tytuł następnego zadania nie może być pusty.')
  const nextTask = await createTask(task.workspace, trimmed, { inbox: false, in_today: false })
  await createRelation(task.workspace, nextTask.id, task.id, 'follows')
  return nextTask
}

export { createFollowUp, createRelation, createTag, deleteRelation }
