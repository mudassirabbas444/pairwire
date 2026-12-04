import makeWASocket from './core/index'

export * from '../WAProto/index.js'
export * from './utils/index'
export * from './types/index'
export * from './config/index'
export * from './wire/index'
export * from './metrics/index'
export * from './usync/index'

export type WASocket = ReturnType<typeof makeWASocket>
export { makeWASocket }
export default makeWASocket
