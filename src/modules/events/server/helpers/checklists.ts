import { Op } from 'sequelize'
import { ConnectedModels } from '#server/types'
import { Event, EventApplicationStatus } from '../../types'

export type UserCheckboxCompletion = Record<string, 1 | 0>
export type UserChecklistCompletion = {
  userId: string
} & UserCheckboxCompletion

// Returns confirmed applicants with an unchecked item,
// for example `{ userId, ch_AAA: 1, ch_BBB: 0 }`
export const getUserEventChecklists = async (
  models: ConnectedModels,
  event: Event
): Promise<UserChecklistCompletion[]> => {
  const checkboxIds = event.checklist.map((x) => x.id)
  const applications = await models.EventApplication.findAll({
    where: { eventId: event.id, status: EventApplicationStatus.Confirmed },
    attributes: ['userId'],
  })
  const userIds = applications.map((x) => x.userId)
  const checkmarks = await models.EventCheckmark.findAll({
    where: {
      eventId: event.id,
      userId: { [Op.in]: userIds },
      checkboxId: { [Op.in]: checkboxIds },
    },
    attributes: ['userId', 'checkboxId'],
  })
  const checkedIdsByUser: Record<string, Set<string>> = {}
  for (const x of checkmarks) {
    if (!checkedIdsByUser[x.userId]) checkedIdsByUser[x.userId] = new Set()
    checkedIdsByUser[x.userId].add(x.checkboxId)
  }
  return Array.from(new Set(userIds))
    .map((userId) => {
      const completion: UserCheckboxCompletion = {}
      for (const id of checkboxIds) {
        completion[id] = checkedIdsByUser[userId]?.has(id) ? 1 : 0
      }
      return { ...completion, userId } as UserChecklistCompletion
    })
    .filter((x) => checkboxIds.some((id) => x[id] === 0))
}

export const isEventApplicationUncompleted = async (
  models: ConnectedModels,
  event: Event,
  userId: string
): Promise<boolean> => {
  const checkboxIds = event.checklist.map((x) => x.id)
  const checkmarks = await models.EventCheckmark.findAll({
    where: {
      eventId: event.id,
      userId,
      checkboxId: { [Op.in]: checkboxIds },
    },
    attributes: ['checkboxId'],
  })
  const checkedIds = new Set(checkmarks.map((x) => x.checkboxId))
  return checkedIds.size < checkboxIds.length
}
