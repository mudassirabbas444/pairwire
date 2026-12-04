import * as nodeCrypto from 'crypto'
import { generateKeyPair } from 'libsignal/src/curve'

type TokenPairType = ReturnType<typeof generateKeyPair>

export function produceSenderToken(): Buffer {
	return nodeCrypto.randomBytes(32)
}

export function produceSenderTokenIdent(): number {
	return nodeCrypto.randomInt(2147483647)
}

export interface SigningTokenPair {
	public: Buffer
	private: Buffer
}

export function produceSenderSigningToken(key?: TokenPairType): SigningTokenPair {
	if (!key) {
		key = generateKeyPair()
	}

	return {
		public: Buffer.from(key.pubKey),
		private: Buffer.from(key.privKey)
	}
}
