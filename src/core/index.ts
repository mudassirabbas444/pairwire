import { DEFAULT_CONNECTION_CONFIG } from '../config'
import type { UserFacingSocketConfig } from '../types'
import { craftCommunitiesSocket } from './community-api'

// export the last socket layer
const makeWASocket = (config: UserFacingSocketConfig) => {
	const newConf = {
		...DEFAULT_CONNECTION_CONFIG,
		...config
	}

	return craftCommunitiesSocket(newConf)
}

export default makeWASocket
