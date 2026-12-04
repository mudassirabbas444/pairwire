import { jest } from '@jest/globals'
import { EventEmitter } from 'events'
import { DEFAULT_CONNECTION_CONFIG } from '../../config'
import type { AuthenticationState, SignalDataTypeMap, SocketConfig } from '../../types'
import { initAuthCreds } from '../../utils/auth-utils'
import type { ILogger } from '../../utils/logger'
import type { BinaryNode } from '../../wire'

class MockWebSocketClient extends EventEmitter {
	public sent: Array<string | Uint8Array> = []

	constructor(
		public url: URL,
		public config: SocketConfig
	) {
		super()
	}

	get isOpen() {
		return true
	}

	get isClosed() {
		return false
	}

	get isClosing() {
		return false
	}

	get isConnecting() {
		return false
	}

	connect() {}

	async close() {
		this.emit('close')
	}

	send(data: string | Uint8Array, cb?: (err?: Error) => void) {
		this.sent.push(data)
		cb?.()
		return true
	}
}

const mockSockets: MockWebSocketClient[] = []
const createWebSocketClient = (url: URL, config: SocketConfig) => {
	const socket = new MockWebSocketClient(url, config)
	mockSockets.push(socket)
	return socket
}

jest.unstable_mockModule('../../core/transport/websocket', () => ({
	WebSocketClient: jest.fn<typeof createWebSocketClient>(createWebSocketClient)
}))

const { default: makeWASocket } = await import('../../core')

const makeAuthState = (): AuthenticationState => ({
	creds: initAuthCreds(),
	keys: {
		get: async <T extends keyof SignalDataTypeMap>(type: T, ids: string[]) => {
			void type
			void ids
			return {} as { [id: string]: SignalDataTypeMap[T] }
		},
		set: async data => {
			void data
		}
	}
})

type TestLogger = ILogger & { error: jest.MockedFunction<ILogger['error']> }

const makeLogger = (): TestLogger => {
	const logger = {
		level: 'trace',
		child: jest.fn<ILogger['child']>(),
		trace: jest.fn<ILogger['trace']>(),
		debug: jest.fn<ILogger['debug']>(),
		info: jest.fn<ILogger['info']>(),
		warn: jest.fn<ILogger['warn']>(),
		error: jest.fn<ILogger['error']>()
	} as unknown as TestLogger & { child: jest.MockedFunction<ILogger['child']> }

	logger.child.mockReturnValue(logger)
	return logger
}

const flushPromises = () => new Promise(resolve => setTimeout(resolve, 20))

const linkCodeNotification = (children: BinaryNode[]): BinaryNode => ({
	tag: 'notification',
	attrs: { from: '@s.whatsapp.net', id: 'link-code-1', type: 'link_code_companion_reg' },
	content: [{ tag: 'link_code_companion_reg', attrs: {}, content: children }]
})

describe('link_code_companion_reg notification guard', () => {
	beforeEach(() => {
		mockSockets.length = 0
		jest.clearAllMocks()
	})

	it('ignores a stanza with no primary_identity_pub instead of throwing', async () => {
		const logger = makeLogger()
		makeWASocket({ ...DEFAULT_CONNECTION_CONFIG, auth: makeAuthState(), logger })
		const ws = mockSockets[0]!

		const sentBefore = ws.sent.length
		ws.emit(
			'CB:notification',
			linkCodeNotification([{ tag: 'link_code_pairing_ref', attrs: {}, content: Buffer.from('ref') }])
		)
		await flushPromises()

		expect(logger.error).not.toHaveBeenCalled()
		// only the notification ack may be sent; no companion_finish query
		const sent = ws.sent.slice(sentBefore).map(entry => Buffer.from(entry).toString('latin1'))
		expect(sent.some(entry => entry.includes('companion_finish'))).toBe(false)
	})

	it('ignores a stanza that has no link_code_companion_reg child at all', async () => {
		const logger = makeLogger()
		makeWASocket({ ...DEFAULT_CONNECTION_CONFIG, auth: makeAuthState(), logger })
		const ws = mockSockets[0]!

		ws.emit('CB:notification', {
			tag: 'notification',
			attrs: { from: '@s.whatsapp.net', id: 'link-code-2', type: 'link_code_companion_reg' }
		} satisfies BinaryNode)
		await flushPromises()

		expect(logger.error).not.toHaveBeenCalled()
	})
})
