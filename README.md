# Pairwire

Pairwire is a TypeScript library that talks to WhatsApp Web directly over a **WebSocket**. It needs no browser, Selenium or Puppeteer. You link it to an account as a companion device, using a QR code or a pairing code. After that you can send and receive messages, manage groups, communities, newsletters and business profiles, and react to events.

It is a community fork of [Baileys](https://github.com/WhiskeySockets/Baileys) (MIT), with a focus on reliable device pairing and stable socket handling.

> **Disclaimer.** This project is not affiliated with or endorsed by WhatsApp or Meta. Don't use it for spam, stalkerware or bulk messaging, or in any way that breaks WhatsApp's Terms of Service. You are responsible for how you use it.

## Quick start

Requires Node.js 20 or later and Yarn 4 (via Corepack).

```bash
yarn add @mudassirabbas444/pairwire
```

```ts
import makeWASocket, { useMultiFileAuthState } from '@mudassirabbas444/pairwire'

const { state, saveCreds } = await useMultiFileAuthState('pairwire_auth_info')
const sock = makeWASocket({ auth: state })

sock.ev.on('creds.update', saveCreds)
sock.ev.on('connection.update', ({ connection, qr }) => {
	if (qr) console.log('scan this QR in WhatsApp > Linked devices:', qr)
	if (connection === 'open') console.log('connected')
})
sock.ev.on('messages.upsert', ({ messages }) => console.log(messages))
```

The full guide (pairing code login, sending every message type, groups, media, events, caching) is in [docs/USAGE.md](docs/USAGE.md). A runnable example is in [Example/example.ts](Example/example.ts); run it with `yarn example`.

## How it works

1. **Connect.** `makeWASocket` opens a WebSocket to WhatsApp's servers and performs a **Noise** handshake (`Noise_XX_25519_AESGCM_SHA256`), which encrypts the transport.
2. **Pair.** On the first run WhatsApp sends a QR code, or accepts a pairing code. Scanning it registers this process as a linked device and produces credentials. You store those with `saveCreds`; they are equivalent to a long-lived login.
3. **Speak the protocol.** Everything on the wire is a compact binary XML-like tree (a "binary node"). The `wire` module encodes and decodes these nodes. Payloads inside them are protobuf messages (`WAProto`).
4. **End-to-end encryption.** Messages are encrypted with the Signal protocol (via libsignal). The `signal` module manages sessions, pre-keys and group sender keys.
5. **Emit events.** Incoming stanzas are decoded, processed, batched and emitted as typed events (`messages.upsert`, `connection.update`, `groups.update`, ...) on `sock.ev`.

## Repository layout

```
src/
  index.ts            Public entry point: re-exports everything below
  core/               The socket itself, built as stacked layers (see below)
    transport/        WebSocket client
  signal/             Signal protocol: sessions, LID mapping, group sender keys
  wire/               Binary node encoder/decoder and JID helpers
  usync/              USync queries (contact, device, status, LID lookups)
  metrics/            WAM analytics event encoding
  types/              Public TypeScript types
  config/             Defaults: WhatsApp Web version, timeouts, constants
  utils/              Crypto, noise session, media, message building and
                      processing, auth state, retries, event batching
  __tests__/          Jest tests (unit, integration; e2e in __tests__/e2e)
WAProto/              Generated protobuf bindings (do not edit by hand)
proto-extract/        Tooling that refreshes the protobuf definitions
Example/              Runnable example
scripts/              Repo automation (version bumps)
docs/                 Usage guide and API reference setup
.github/workflows/    CI: build, lint, test, e2e, release, proto/version updates
```

### The socket layers

`makeWASocket` returns one object built by stacking layers. Each layer takes the one below and adds methods to it:

```
connection        Noise handshake, pairing, keepalive, node send/receive
  -> chat-api       chats, profile, privacy, app-state sync
  -> group-api      group management
  -> newsletter-api channels
  -> outbound       sending messages, media, receipts
  -> inbound        receiving, decrypting, retry and ack handling
  -> business-api   business profile and catalog
  -> community-api  communities
```

To find where a feature lives, start from the layer that owns it.

## Development

```bash
corepack enable
yarn install

yarn build      # compile to lib/
yarn test       # unit tests
yarn test:e2e   # end-to-end tests (needs the test harness)
yarn lint       # typecheck + eslint
yarn format     # prettier
yarn build:docs # generate API docs into docs/api/
```

Contributor and AI-agent guidance is in [AGENTS.md](AGENTS.md). Please also read the [Code of Conduct](CODE_OF_CONDUCT.md) and [SECURITY.md](SECURITY.md) before reporting vulnerabilities.

## Security notes

- The auth folder (for example `pairwire_auth_info/`) contains long-lived Signal keys. Treat it like an SSH private key: never commit it or share it.
- Pin a tagged release in production instead of installing from `master`.

## License

MIT. Copyright (c) 2026 mudassirabbas444. Copyright (c) 2026 Rajeh Taher/WhiskeySockets (original Baileys). See [LICENSE](LICENSE).
