import type { USyncQueryProtocol } from '../../types/usync'
import { type BinaryNode, getBinaryNodeChild, getBinaryNodeChildren, getBinaryNodeChildString } from '../../wire'
import { USyncUser } from '../usync-user'

export type BotProfileCommand = {
	name: string
	description: string
}

export type BotProfileDetails = {
	jid: string
	name: string
	attributes: string
	description: string
	category: string
	isDefault: boolean
	prompts: string[]
	personaId: string
	commands: BotProfileCommand[]
	commandsDescription: string
}

export class USyncBotProfileProtocol implements USyncQueryProtocol {
	name = 'bot'

	getQueryElement(): BinaryNode {
		return {
			tag: 'bot',
			attrs: {},
			content: [{ tag: 'profile', attrs: { v: '1' } }]
		}
	}

	getUserElement(user: USyncUser): BinaryNode {
		return {
			tag: 'bot',
			attrs: {},
			content: [{ tag: 'profile', attrs: { persona_id: user.personaId! } }]
		}
	}

	parser(node: BinaryNode): BotProfileDetails {
		const botNode = getBinaryNodeChild(node, 'bot')
		const profile = getBinaryNodeChild(botNode, 'profile')

		const commandsFrame = getBinaryNodeChild(profile, 'commands')
		const promptsFrame = getBinaryNodeChild(profile, 'prompts')

		const commands: BotProfileCommand[] = []
		const prompts: string[] = []

		for (const command of getBinaryNodeChildren(commandsFrame, 'command')) {
			commands.push({
				name: getBinaryNodeChildString(command, 'name')!,
				description: getBinaryNodeChildString(command, 'description')!
			})
		}

		for (const prompt of getBinaryNodeChildren(promptsFrame, 'prompt')) {
			prompts.push(`${getBinaryNodeChildString(prompt, 'emoji')!} ${getBinaryNodeChildString(prompt, 'text')!}`)
		}

		return {
			isDefault: !!getBinaryNodeChild(profile, 'default'),
			jid: node.attrs.jid!,
			name: getBinaryNodeChildString(profile, 'name')!,
			attributes: getBinaryNodeChildString(profile, 'attributes')!,
			description: getBinaryNodeChildString(profile, 'description')!,
			category: getBinaryNodeChildString(profile, 'category')!,
			personaId: profile!.attrs['persona_id']!,
			commandsDescription: getBinaryNodeChildString(commandsFrame, 'description')!,
			commands,
			prompts
		}
	}
}
