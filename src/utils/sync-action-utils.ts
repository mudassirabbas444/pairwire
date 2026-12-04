import { proto } from '../../WAProto/index.js'
import type { Contact, PairwireEventEmitter, PairwireEventMap } from '../types'
import { isLidUser, isPnUser } from '../wire'
import type { ILogger } from './logger'

export type ContactsUpsertOutcome = {
	event: 'contacts.upsert'
	data: Contact[]
}

export type LidMappingRefreshOutcome = {
	event: 'lid-mapping.update'
	data: PairwireEventMap['lid-mapping.update']
}

export type SyncActionOutcome = ContactsUpsertOutcome | LidMappingRefreshOutcome

/**
 * Process contactAction and return events to emit.
 * Pure function - no side effects.
 */
export const runContactAction = (
	action: proto.SyncActionValue.IContactAction,
	id: string | undefined,
	logger?: ILogger
): SyncActionOutcome[] => {
	const results: SyncActionOutcome[] = []

	if (!id) {
		logger?.warn(
			{ hasFullName: !!action.fullName, hasLidJid: !!action.lidJid, hasPnJid: !!action.pnJid },
			'contactAction sync: missing id in index'
		)
		return results
	}

	const lidJid = action.lidJid
	const identIsPn = isPnUser(id)
	// PN is in index[1], not in contactAction.pnJid which is usually null
	const phoneNumber = identIsPn ? id : action.pnJid || undefined

	// Always emit contacts.upsert
	results.push({
		event: 'contacts.upsert',
		data: [
			{
				id,
				name: action.fullName || action.firstName || action.username || undefined,
				username: action.username || undefined,
				lid: lidJid || undefined,
				phoneNumber
			}
		]
	})

	// Emit lid-mapping.update if we have valid LID-PN pair
	if (lidJid && isLidUser(lidJid) && identIsPn) {
		results.push({
			event: 'lid-mapping.update',
			data: { lid: lidJid, pn: id }
		})
	}

	return results
}

export const emitSyncActionResults = (ev: PairwireEventEmitter, results: SyncActionOutcome[]): void => {
	for (const result of results) {
		if (result.event === 'contacts.upsert') {
			ev.emit('contacts.upsert', result.data)
		} else {
			ev.emit('lid-mapping.update', result.data)
		}
	}
}
