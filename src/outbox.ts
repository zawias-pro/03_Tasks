import { db } from './db.ts'
import type { OutboxCollection, OutboxItem, OutboxOperation } from './model.ts'

const nowIso = () => new Date().toISOString()

const enqueue = async (
  collection: OutboxCollection,
  operation: OutboxOperation,
  entityId: string,
  payload: OutboxItem['payload'],
) => {
  const pending = await db.outbox
    .where('entityId')
    .equals(entityId)
    .filter((item) => item.collection === collection)
    .toArray()
  const pendingCreate = pending.find((item) => item.operation === 'create')
  if (pendingCreate) {
    if (operation === 'delete') {
      await db.outbox.bulkDelete(pending.map((item) => item.seq!).filter((seq) => seq !== undefined))
      return
    }
    await db.outbox.delete(pendingCreate.seq!)
    await db.outbox.add({
      collection,
      entityId,
      operation: 'create',
      payload,
      createdAt: nowIso(),
    })
    return
  }
  const pendingUpdate = pending.find((item) => item.operation === 'update')
  if (operation === 'delete') {
    if (pendingUpdate) await db.outbox.delete(pendingUpdate.seq!)
    await db.outbox.add({
      collection,
      entityId,
      operation: 'delete',
      payload,
      createdAt: nowIso(),
    })
    return
  }
  if (operation === 'update' && pendingUpdate) {
    await db.outbox.delete(pendingUpdate.seq!)
    await db.outbox.add({
      collection,
      entityId,
      operation: 'update',
      payload,
      createdAt: nowIso(),
    })
    return
  }
  await db.outbox.add({
    collection,
    entityId,
    operation,
    payload,
    createdAt: nowIso(),
  })
}

export { enqueue }
