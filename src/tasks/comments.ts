import { db } from '../db.ts'
import { createId } from '../lib/id.ts'
import type { LocalComment } from '../model.ts'
import { enqueue } from '../outbox.ts'

type Author = {
  kind: 'user' | 'bot' | 'system'
  id: string
  name: string
}

const createComment = async (workspace: string, task: string, body: string, author: Author) => {
  const trimmed = body.trim()
  if (!trimmed) throw new Error('Komentarz nie może być pusty.')
  const comment: LocalComment = {
    id: createId(),
    workspace,
    task,
    body: trimmed,
    author_kind: author.kind,
    author_id: author.id,
    author_name: author.name,
    created: new Date().toISOString(),
  }
  await db.transaction('rw', db.comments, db.outbox, async () => {
    await db.comments.put(comment)
    await enqueue('comments', 'create', comment.id, comment)
  })
  return comment
}

export { createComment }
