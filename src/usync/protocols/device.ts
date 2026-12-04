import type { USyncQueryProtocol } from '../../types/usync'
import { assertNodeErrorFree, type BinaryNode, getBinaryNodeChild } from '../../wire'

//import { USyncUser } from '../usync-user'

export type KeyIndexData = {
	timestamp: number
	signedKeyIndex?: Uint8Array
	expectedTimestamp?: number
}

export type DeviceListData = {
	id: number
	keyIndex?: number
	isHosted?: boolean
}

export type ParsedDeviceInfo = {
	deviceList?: DeviceListData[]
	keyIndex?: KeyIndexData
}

export class USyncDeviceProtocol implements USyncQueryProtocol {
	name = 'devices'

	getQueryElement(): BinaryNode {
		return {
			tag: 'devices',
			attrs: {
				version: '2'
			}
		}
	}

	getUserElement(/* user: USyncUser */): BinaryNode | null {
		//TODO: Implement device phashing, ts and expectedTs
		//TODO: if all are not present, return null <- current behavior
		//TODO: otherwise return a node w tag 'devices' w those as attrs
		return null
	}

	parser(node: BinaryNode): ParsedDeviceInfo {
		const deviceList: DeviceListData[] = []
		let keyIndex: KeyIndexData | undefined = undefined

		if (node.tag === 'devices') {
			assertNodeErrorFree(node)
			const deviceRosterFrame = getBinaryNodeChild(node, 'device-list')
			const tokenIndexFrame = getBinaryNodeChild(node, 'key-index-list')

			if (Array.isArray(deviceRosterFrame?.content)) {
				for (const { tag, attrs } of deviceRosterFrame.content) {
					const id = +attrs.id!
					const keyIndex = +attrs['key-index']!
					if (tag === 'device') {
						deviceList.push({
							id,
							keyIndex,
							isHosted: !!(attrs['is_hosted'] && attrs['is_hosted'] === 'true')
						})
					}
				}
			}

			if (tokenIndexFrame?.tag === 'key-index-list') {
				keyIndex = {
					timestamp: +tokenIndexFrame.attrs['ts']!,
					signedKeyIndex: tokenIndexFrame?.content as Uint8Array,
					expectedTimestamp: tokenIndexFrame.attrs['expected_ts'] ? +tokenIndexFrame.attrs['expected_ts'] : undefined
				}
			}
		}

		return {
			deviceList,
			keyIndex
		}
	}
}
