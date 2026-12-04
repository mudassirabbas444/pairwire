import { decrypt, encrypt } from 'libsignal/src/crypto'
import { SenderKeyMessage } from './sender-key-message'
import { SenderKeyName } from './sender-key-name'
import { SenderKeyRecord } from './sender-key-record'
import { SenderKeyState } from './sender-key-state'

export interface SenderTokenStore {
	loadSenderKey(senderKeyName: SenderKeyName): Promise<SenderKeyRecord>

	storeSenderKey(senderKeyName: SenderKeyName, record: SenderKeyRecord): Promise<void>
}

export class GroupCipher {
	private readonly senderKeyStore: SenderTokenStore
	private readonly senderKeyName: SenderKeyName

	constructor(senderKeyStore: SenderTokenStore, senderKeyName: SenderKeyName) {
		this.senderKeyStore = senderKeyStore
		this.senderKeyName = senderKeyName
	}

	public async encrypt(paddedPlaintext: Uint8Array): Promise<Uint8Array> {
		const record = await this.senderKeyStore.loadSenderKey(this.senderKeyName)
		if (!record) {
			throw new Error('No SenderKeyRecord found for encryption')
		}

		const senderTokenState = record.getSenderKeyState()
		if (!senderTokenState) {
			throw new Error('No session to encrypt message')
		}

		const iteration = senderTokenState.getSenderChainKey().getIteration()
		const senderToken = this.getSenderKey(senderTokenState, iteration === 0 ? 0 : iteration + 1)

		const ciphertext = await this.getCipherText(senderToken.getIv(), senderToken.getCipherKey(), paddedPlaintext)

		const senderKeyMessage = new SenderKeyMessage(
			senderTokenState.getKeyId(),
			senderToken.getIteration(),
			ciphertext,
			senderTokenState.getSigningKeyPrivate()
		)

		await this.senderKeyStore.storeSenderKey(this.senderKeyName, record)
		return senderKeyMessage.serialize()
	}

	public async decrypt(senderKeyMessageBytes: Uint8Array): Promise<Uint8Array> {
		const record = await this.senderKeyStore.loadSenderKey(this.senderKeyName)
		if (!record) {
			throw new Error('No SenderKeyRecord found for decryption')
		}

		const senderKeyMessage = new SenderKeyMessage(null, null, null, null, senderKeyMessageBytes)
		const senderKeyState = record.getSenderKeyState(senderKeyMessage.getKeyId())
		if (!senderKeyState) {
			throw new Error('No session found to decrypt message')
		}

		senderKeyMessage.verifySignature(senderKeyState.getSigningKeyPublic())
		const senderKey = this.getSenderKey(senderKeyState, senderKeyMessage.getIteration())

		const plaintext = await this.getPlainText(
			senderKey.getIv(),
			senderKey.getCipherKey(),
			senderKeyMessage.getCipherText()
		)

		await this.senderKeyStore.storeSenderKey(this.senderKeyName, record)
		return plaintext
	}

	private getSenderKey(senderKeyState: SenderKeyState, iteration: number) {
		let senderChainToken = senderKeyState.getSenderChainKey()
		if (senderChainToken.getIteration() > iteration) {
			if (senderKeyState.hasSenderMessageKey(iteration)) {
				const msgToken = senderKeyState.removeSenderMessageKey(iteration)
				if (!msgToken) {
					throw new Error('No sender message key found for iteration')
				}

				return msgToken
			}

			throw new Error(`Received message with old counter: ${senderChainToken.getIteration()}, ${iteration}`)
		}

		if (iteration - senderChainToken.getIteration() > 2000) {
			throw new Error('Over 2000 messages into the future!')
		}

		while (senderChainToken.getIteration() < iteration) {
			senderKeyState.addSenderMessageKey(senderChainToken.getSenderMessageKey())
			senderChainToken = senderChainToken.getNext()
		}

		senderKeyState.setSenderChainKey(senderChainToken.getNext())
		return senderChainToken.getSenderMessageKey()
	}

	private async getPlainText(iv: Uint8Array, key: Uint8Array, ciphertext: Uint8Array): Promise<Uint8Array> {
		try {
			return decrypt(key, ciphertext, iv)
		} catch (e) {
			throw new Error('InvalidMessageException')
		}
	}

	private async getCipherText(iv: Uint8Array, key: Uint8Array, plaintext: Uint8Array): Promise<Buffer> {
		try {
			return encrypt(key, plaintext, iv)
		} catch (e) {
			throw new Error('InvalidMessageException')
		}
	}
}
