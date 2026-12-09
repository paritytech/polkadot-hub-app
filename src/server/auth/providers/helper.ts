import crypto from 'crypto'
import { FastifyInstance } from 'fastify'
import { u8aToHex } from '@polkadot/util'
import { decodeAddress, signatureVerify } from '@polkadot/util-crypto'
import { Op } from 'sequelize'
import dayjs from 'dayjs'
import { jwt } from '#server/utils'
import config from '#server/config'
import { Session, User } from '#modules/users/server/models'
import { sequelize } from '#server/db'

export const getSession = async (
  userId: string,
  fastify: FastifyInstance
): Promise<Session> => {
  const now = dayjs()
  const expiresAt = now.add(config.jwtExpiresInDays, 'day').endOf('day')
  const expiresIn = expiresAt.diff(now, 'second')
  const signRequest = await jwt.sign({ id: userId }, expiresIn)
  if (!signRequest.success) {
    throw new Error(signRequest.error.message)
  }
  return await fastify.db.Session.create({
    token: signRequest.data,
    userId: userId,
  })
}

export const getUserByProvider = async (provider: string, address: string) =>
  sequelize.query(
    `
    SELECT * FROM "users" AS "User"
    WHERE "User"."authIds" != '{}' AND
    EXISTS (
      SELECT 1
      FROM jsonb_each("User"."authIds" -> :provider) AS extensions
      WHERE EXISTS (
        SELECT 1
        FROM jsonb_array_elements(extensions.value) AS elem
        WHERE elem ->> 'address' = :address
      )
    )
  `,
    {
      model: User,
      mapToModel: true, // Maps the results to the model, so instances of User are returned
      replacements: { provider, address },
    }
  )

const SIGN_IN_MESSAGE_TTL = 5 * 60 * 1000

const getSignInCode = (text: string) => {
  if (!config.jwtSecret || !config.authMessageToSign) {
    throw new Error('Set JWT_SECRET and AUTH_MESSAGE_TO_SIGN in the .env file')
  }
  return crypto
    .createHmac('sha256', config.jwtSecret)
    .update(text)
    .digest('hex')
}

export const createSignInMessage = (): string => {
  const issuedAt = new Date().toISOString()
  const text = `${config.authMessageToSign}\nIssued at: ${issuedAt}`
  return `${text}\nCode: ${getSignInCode(text)}`
}

export const isValidSignature = (
  address: string,
  signature: string,
  message: string
) => {
  try {
    if (typeof message !== 'string') {
      return false
    }
    const codeIndex = message.lastIndexOf('\nCode: ')
    const text = message.slice(0, codeIndex)
    const prefix = `${config.authMessageToSign}\nIssued at: `
    if (codeIndex === -1 || !text.startsWith(prefix)) {
      return false
    }
    const code = Buffer.from(message.slice(codeIndex + '\nCode: '.length))
    const expectedCode = Buffer.from(getSignInCode(text))
    if (
      code.length !== expectedCode.length ||
      !crypto.timingSafeEqual(code, expectedCode)
    ) {
      return false
    }
    const issuedAt = new Date(text.slice(prefix.length)).getTime()
    if (
      Number.isNaN(issuedAt) ||
      Math.abs(Date.now() - issuedAt) > SIGN_IN_MESSAGE_TTL
    ) {
      return false
    }
    const publicKey = decodeAddress(address)
    return signatureVerify(message, signature, u8aToHex(publicKey)).isValid
  } catch (e: any) {
    console.log(e.message)
    return false
  }
}
