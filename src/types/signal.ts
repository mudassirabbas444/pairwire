import { proto } from '../../WAProto/index.js'
import type { LIDMappingStore } from '../signal/lid-mapping'

type DecryptGroupSignalOpts = {
	group: string
	authorJid: string
	msg: Uint8Array
}

type RunSenderTokenDistributionMsgOpts = {
	item: proto.Message.ISenderKeyDistributionMessage
	authorJid: string
}

type DecryptSignalProtoOpts = {
	jid: string
	type: 'pkmsg' | 'msg'
	ciphertext: Uint8Array
}

type EncryptMsgOpts = {
	jid: string
	data: Uint8Array
}

type EncryptGroupMsgOpts = {
	group: string
	data: Uint8Array
	meId: string
}

type GetSenderTokenDistributionMsgOpts = {
	group: string
	meId: string
}

type PreToken = {
	keyId: number
	publicKey: Uint8Array
}

type SignedPreToken = PreToken & {
	signature: Uint8Array
}

type E2ESession = {
	registrationId: number
	identityKey: Uint8Array
	signedPreKey: SignedPreToken
	preKey?: PreToken
}

type E2ESessionOpts = {
	jid: string
	session: E2ESession
}

export type SignalRepository = {
	decryptGroupMessage(opts: DecryptGroupSignalOpts): Promise<Uint8Array>
	processSenderKeyDistributionMessage(opts: RunSenderTokenDistributionMsgOpts): Promise<void>
	decryptMessage(opts: DecryptSignalProtoOpts): Promise<Uint8Array>
	encryptMessage(opts: EncryptMsgOpts): Promise<{
		type: 'pkmsg' | 'msg'
		ciphertext: Uint8Array
	}>
	encryptGroupMessage(opts: EncryptGroupMsgOpts): Promise<{
		senderKeyDistributionMessage: Uint8Array
		ciphertext: Uint8Array
	}>
	getSenderKeyDistributionMessage(opts: GetSenderTokenDistributionMsgOpts): Promise<Uint8Array>
	hasSenderKey(opts: GetSenderTokenDistributionMsgOpts): Promise<boolean>
	getSessionInfo(jid: string): Promise<{ baseKey: Uint8Array; registrationId: number } | null>
	injectE2ESession(opts: E2ESessionOpts): Promise<void>
	validateSession(jid: string): Promise<{ exists: boolean; reason?: string }>
	jidToSignalProtocolAddress(jid: string): string
	migrateSession(fromJid: string, toJid: string): Promise<{ migrated: number; skipped: number; total: number }>
	validateSession(jid: string): Promise<{ exists: boolean; reason?: string }>
	deleteSession(jids: string[]): Promise<void>
}

// Optimized repository with pre-loaded LID mapping store
export interface SignalRepositoryWithLIDStore extends SignalRepository {
	lidMapping: LIDMappingStore
	close?: () => void
}
