import { db } from '../db.ts'
import { createId } from '../lib/id.ts'
import type { LocalRelation, LocalTag, LocalTask, RelationChoice } from '../model.ts'
import { enqueue } from '../outbox.ts'
import { createTask, updateTask } from './local.ts'
import { resolveRelation } from './relationKinds.ts'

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

const createRelation = async (workspace: string, fromTask: string, toTask: string, choice: RelationChoice) => {
  const canonical = resolveRelation(fromTask, toTask, choice)
  if (canonical.from_task === canonical.to_task) throw new Error('Relacja nie może wskazywać tego samego zadania.')
  const existing = await db.relations
    .where('workspace')
    .equals(workspace)
    .filter(
      (relation) =>
        relation.kind === canonical.kind &&
        ((relation.from_task === canonical.from_task && relation.to_task === canonical.to_task) ||
          (canonical.kind === 'relates_to' &&
            relation.from_task === canonical.to_task &&
            relation.to_task === canonical.from_task)),
    )
    .first()
  if (existing) return existing
  const relation: LocalRelation = {
    id: createId(),
    workspace,
    from_task: canonical.from_task,
    to_task: canonical.to_task,
    kind: canonical.kind,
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
  const latest = (await db.tasks.get(task.id)) ?? task
  const nextTask = await createTask(latest.workspace, trimmed, { tags: [...(latest.tags ?? [])] })
  await createRelation(latest.workspace, nextTask.id, latest.id, 'follows')
  if (latest.status !== 'done') {
    await updateTask(latest.id, { status: 'done', resolution: 'completed' })
  }
  return nextTask
}

export { createFollowUp, createRelation, createTag, deleteRelation }
