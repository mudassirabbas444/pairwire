import { jest } from '@jest/globals'
import { EventEmitter } from 'events'
import P from 'pino'
import type { BinaryNode } from '../../wire'

class FakeWebSocket extends EventEmitter {
	static readonly CONNECTING = 0
	static readonly OPEN = 1
	static readonly CLOSING = 2
	static readonly CLOSED = 3

	readyState: number = FakeWebSocket.OPEN

	send(_data: Uint8Array | string, cb?: (err?: Error) => void) {
		cb?.()
	}

	close() {
		this.readyState = FakeWebSocket.CLOSED
		this.emit('close')
	}
}

jest.unstable_mockModule('ws', () => ({ __esModule: true, default: FakeWebSocket }))

jest.unstable_mockModule('../../utils/handshake', () => ({
	generateLoginNode: () => ({}),
	generateRegistrationNode: () => ({}),
	encodeSignedDeviceIdentity: () => Buffer.alloc(0),
	configureSuccessfulPairing: (_stanza: BinaryNode, creds: object) => ({
		reply: { tag: 'iq', attrs: { to: 's.whatsapp.net', type: 'result', id: 'pair-success-1' } },
		creds: { ...creds, me: { id: '1234567890:1@s.whatsapp.net', name: 'Test' } }
	})
}))

const { DEF_CALLBACK_PREFIX, DEFAULT_CONNECTION_CONFIG, PAIR_SUCCESS_TIMEOUT_MS } = await import('../../config')
const { default: makeWASocket } = await import('../../core')
const { makeSession } = await import('../support/session')

const deliver = (ws: EventEmitter, node: BinaryNode) => {
	const childTag = Array.isArray(node.content) ? node.content[0]?.tag : ''

	for (const [attr, value] of Object.entries(node.attrs)) {
		ws.emit(`${DEF_CALLBACK_PREFIX}${node.tag},${attr}:${value},${childTag}`, node)
		ws.emit(`${DEF_CALLBACK_PREFIX}${node.tag},${attr}:${value}`, node)
		ws.emit(`${DEF_CALLBACK_PREFIX}${node.tag},${attr}`, node)
	}

	ws.emit(`${DEF_CALLBACK_PREFIX}${node.tag},,${childTag}`, node)
	ws.emit(`${DEF_CALLBACK_PREFIX}${node.tag}`, node)
}

const pairSuccessIq = (withEncryptionMetadata: boolean): BinaryNode => ({
	tag: 'iq',
	attrs: { from: 's.whatsapp.net', type: 'result', id: 'pair-success-1' },
	content: [
		{
			tag: 'pair-success',
			attrs: {},
			content: withEncryptionMetadata ? [{ tag: 'encryption-metadata', attrs: { algorithm: 'aes-256-gcm' } }] : []
		}
	]
})

const boot = async () => {
	const { state, clear } = await makeSession()
	const lines: Array<Record<string, unknown>> = []
	const logger = P({ level: 'debug' }, { write: (line: string) => lines.push(JSON.parse(line)) })
	const sock = makeWASocket({ ...DEFAULT_CONNECTION_CONFIG, auth: state, logger })
	const closes: Array<{ message?: string; statusCode?: number; blockers?: string[] }> = []
	sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
		if (connection === 'close') {
			const error = lastDisconnect?.error as {
				message?: string
				output?: { statusCode?: number }
				data?: { blockers?: string[] }
			}
			closes.push({ message: error?.message, statusCode: error?.output?.statusCode, blockers: error?.data?.blockers })
		}
	})
	return { sock, lines, closes, clear }
}

describe('pairing that stalls after pair-success', () => {
	afterEach(() => {
		jest.useRealTimers()
	})

	it('ends the connection with a timeout instead of idling when no restart or login follows', async () => {
		const { sock, closes, clear } = await boot()
		jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] })

		deliver(sock.ws, pairSuccessIq(false))
		await jest.advanceTimersByTimeAsync(0)
		expect(closes).toHaveLength(0)

		await jest.advanceTimersByTimeAsync(PAIR_SUCCESS_TIMEOUT_MS + 1)

		expect(closes).toHaveLength(1)
		expect(closes[0]!.message).toContain('Pairing stalled after pair-success')
		expect(closes[0]!.statusCode).toBe(408)

		jest.useRealTimers()
		await clear()
	})

	it('does not end the connection when the login completes in time', async () => {
		const { sock, closes, clear } = await boot()
		jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] })

		deliver(sock.ws, pairSuccessIq(false))
		await jest.advanceTimersByTimeAsync(0)
		deliver(sock.ws, { tag: 'success', attrs: { t: '1' } })
		await jest.advanceTimersByTimeAsync(PAIR_SUCCESS_TIMEOUT_MS + 1)

		expect(closes.filter(close => close.message?.includes('Pairing stalled'))).toHaveLength(0)

		jest.useRealTimers()
		await sock.end(new Error('test finished'))
		await clear()
	})

	it('names the Business-account encryption block as the likely cause', async () => {
		const { sock, lines, closes, clear } = await boot()
		jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] })

		deliver(sock.ws, pairSuccessIq(true))
		await jest.advanceTimersByTimeAsync(PAIR_SUCCESS_TIMEOUT_MS + 1)

		expect(lines.some(line => String(line.msg).includes('<encryption-metadata>'))).toBe(true)
		expect(closes[0]!.blockers).toEqual(['encryption-metadata'])
		expect(closes[0]!.message).toContain('encryption-metadata')

		jest.useRealTimers()
		await clear()
	})

	it('names a passkey request as the likely cause', async () => {
		const { sock, lines, closes, clear } = await boot()
		jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] })

		deliver(sock.ws, {
			tag: 'iq',
			attrs: { from: 's.whatsapp.net', type: 'set', id: 'passkey-1' },
			content: [{ tag: 'passkey_prologue_request', attrs: {} }]
		})
		deliver(sock.ws, pairSuccessIq(false))
		await jest.advanceTimersByTimeAsync(PAIR_SUCCESS_TIMEOUT_MS + 1)

		expect(lines.some(line => String(line.msg).includes('passkey'))).toBe(true)
		expect(closes[0]!.blockers).toEqual(['passkey'])

		jest.useRealTimers()
		await clear()
	})
})
