import type { RelationChoice, RelationKind } from '../model.ts'

const relationChoices: Array<{ value: RelationChoice; label: string }> = [
  { value: 'relates_to', label: 'dotyczy' },
  { value: 'blocked_by', label: 'jest blokowane przez' },
  { value: 'blocks', label: 'blokuje' },
  { value: 'follows', label: 'następuje po' },
  { value: 'followed_by', label: 'poprzedza' },
]

const resolveRelation = (fromTask: string, toTask: string, choice: RelationChoice) => {
  if (choice === 'blocked_by') {
    return { from_task: toTask, to_task: fromTask, kind: 'blocks' as RelationKind }
  }
  if (choice === 'followed_by') {
    return { from_task: toTask, to_task: fromTask, kind: 'follows' as RelationKind }
  }
  if (choice === 'blocks' || choice === 'follows') {
    return { from_task: fromTask, to_task: toTask, kind: choice as RelationKind }
  }
  return { from_task: fromTask, to_task: toTask, kind: 'relates_to' as RelationKind }
}

export { relationChoices, resolveRelation }
