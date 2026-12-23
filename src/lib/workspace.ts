import { pb } from './pocketbase.ts'

const workspaceKey = (userId: string) => `03-tasks-workspace:${userId}`

const prepareWorkspace = async (userId: string) => {
  const cached = localStorage.getItem(workspaceKey(userId))
  try {
    const list = await pb.collection('workspaces').getFullList({
      filter: `owner = "${userId}"`,
      sort: 'created',
    })
    let workspaceId = list[0]?.id
    if (!workspaceId) {
      const created = await pb.collection('workspaces').create({ name: 'Osobisty', owner: userId })
      workspaceId = created.id
    }
    localStorage.setItem(workspaceKey(userId), workspaceId)
    return workspaceId
  } catch (error) {
    if (cached) return cached
    throw error
  }
}

export { prepareWorkspace }
