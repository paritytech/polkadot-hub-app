import { ApiPromise, WsProvider } from '@polkadot/api'
import type {
  InjectedAccountWithMeta,
  InjectedExtension,
} from '@polkadot/extension-inject/types'
import { web3Accounts, web3Enable } from '@polkadot/extension-dapp'
import config from '#client/config'
import { api } from '#client/utils/api'

/**
 * Polkadot js browser extension docs
 * https://polkadot.js.org/docs/extension/cookbook/
 */

/**
 * {
  "address": "5F3zHzGe5Kih4sZ2KwxvcpRjc5Easew5ZPV",
  "meta": {
    "name": "dots",
    "source": "talisman"
  },
  "type": "sr25519"
}
 */

export const connectToPolkadot = async (): Promise<WsProvider> => {
  const provider = new WsProvider('wss://rpc.polkadot.io')
  await ApiPromise.create({ provider })
  return provider
}

export const enablePolkadotExtension = async (): Promise<InjectedExtension[]> =>
  // this call fires up the authorization popup
  web3Enable(`${config.appName} | ${config.companyName}`)

// get a list of extensions from users's browser and suggest user which one to pick
export const getAccountsList = (): Promise<InjectedAccountWithMeta[]> =>
  web3Accounts()

export const sign = async (
  address: string,
  signer
): Promise<{ signature: string; message: string } | null> => {
  try {
    const { data } = await api.get('/auth/polkadot/challenge')
    const signRaw = await signer.signRaw
    const { signature } = await signRaw({
      address: address,
      data: data.message,
      type: 'bytes',
    })
    return { signature, message: data.message }
  } catch (e) {
    console.error(e)
  }
  return null
}
