import { CronJob, CronJobContext } from '#server/types'
import dayjs from 'dayjs'
import { Op } from 'sequelize'

const JobName = 'visit-delete-data'
export const jobFactory = (): CronJob => {
  return {
    name: JobName,
    cron: `0 0 * * *`,
    fn: async (ctx: CronJobContext) => {
      try {
        const today = dayjs().format('YYYY-MM-DD')
        // Include deleted users for 7 days, so later runs retry a failed run.
        const users = await ctx.models.User.findAll({
          where: {
            scheduledToDelete: {
              [Op.gte]: dayjs().subtract(7, 'day').format('YYYY-MM-DD'),
              [Op.lte]: today,
            },
          },
        })
        if (!users.length) {
          ctx.log.info(`${JobName}: No one is scheduled to be deleted today.`)
          return
        }
        ctx.log.info(
          `${JobName}: Found ${users.length} users scheduled to be deleted today.`
        )
        for (const user of users) {
          await ctx.models.Visit.destroy({
            where: {
              [Op.and]: [
                { userId: user.id },
                {
                  date: {
                    [Op.gte]: today,
                  },
                },
              ],
            },
          })
          ctx.log.info(`${JobName}: Removed future Visit for user ${user.id}.`)
        }
      } catch (e) {
        ctx.log.error(JSON.stringify(e))
      }
    },
  }
}
