# Changelog

## [1.0.0-beta.2](https://github.com/vela-tools/aquila/compare/v1.0.0-beta.1...v1.0.0-beta.2) 🌿 - 2026-12-08

> [!WARNING]
> This is a pre-release for testing. Anything it adds or changes can still be revised before the stable release.

### Highlights

**Aquila now runs on its own server, which relays the notifications of the subscriptions it creates.**
- The image ships the application and a small server together. The broker sends every notification to the server, and the server delivers it to the address you chose. See [Deployment](https://vela-tools.github.io/aquila/docs/deployment) to run it.
- Notifications can go to a webhook, an email address or a phone number by SMS. Email goes through Scaleway Transactional Email and SMS through GatewayAPI, each off until its variables are set, and the editor offers only the channels the server has set up. See [Email and SMS](https://vela-tools.github.io/aquila/docs/deployment#email-and-sms).
- The subscription list shows the notification history of each subscription, kept for `AQUILA_NOTIFICATION_RETENTION_DAYS`. See [Notification history](https://vela-tools.github.io/aquila/docs/guides/subscriptions#notification-history).
- The brokers users add are kept on the server, so a broker added in one browser shows up in the others. See [Where the list is kept](https://vela-tools.github.io/aquila/docs/guides/brokers#where-the-list-is-kept).
- `AQUILA_ALLOWED_BROKER_URLS` and `AQUILA_ALLOWED_ENDPOINT_URLS` limit the brokers and webhooks the server calls. See [Network and access](https://vela-tools.github.io/aquila/docs/deployment#network-and-access).

### Breaking changes

- **Aquila keeps its data in `/data`, which needs a volume.** In 1.0.0-beta.1 the image kept nothing, and the brokers lived in each browser. Now the server keeps the brokers, the address of every relayed subscription and the notification history in `/data/aquila.db`; without a volume, removing the container loses them, and relayed subscriptions stop delivering. Mount a volume at `/data`, as [Data](https://vela-tools.github.io/aquila/docs/deployment#data) shows.
- **The broker has to reach the Aquila server.** In 1.0.0-beta.1 the broker sent notifications straight to the webhook. Now a subscription created in Aquila notifies `<AQUILA_PUBLIC_URL>/api/notify/<id>`, which defaults to the address the browser opened Aquila at. Where the broker reaches Aquila at another address, set `AQUILA_PUBLIC_URL`, as [The network](https://vela-tools.github.io/aquila/docs/deployment#the-network) describes. Subscriptions created with 1.0.0-beta.1 keep notifying their address directly until you change it in the editor.

### Changes

#### 🚀 Features

- **server:** tell which channels it can deliver by
- choose email or SMS in the subscription editor
- **server:** ready for testing SMS
- **server:** send notifications by SMS
- **server:** send notifications by email
- **server:** keep the name and condition of relayed subscriptions
- show the notification history from the server
- **server:** serve the notification history and remove old notifications
- **server:** record the notifications it forwards
- create subscriptions through the server
- **server:** reach brokers at another address than the browsers do
- **server:** limit the endpoints notifications are forwarded to
- **server:** forward the notifications of relayed subscriptions
- **server:** relay the subscriptions passed through the server
- **server:** keep the subscriptions Aquila relays
- **server:** work out the address brokers reach Aquila at
- keep the broker config in step with the server
- **server:** keep the brokers of the broker config
- **server:** compress the responses
- **server:** cache the frontend like nginx did
- **server:** send the security headers
- **server:** serve /config.json from the environment
- **server:** serve the built frontend
- **server:** open an embedded PGlite database

#### 🐛 Bug Fixes

- **server:** take a JSON content type on requests without a body

<details>
<summary>Internal changes (20)</summary>

#### 🔧 Refactor

- **server:** keep the data in SQLite

#### 📚 Documentation

- the Aquila server as it is now
- Aquila relays the notifications of its subscriptions
- Aquila runs on its own server
- the Aquila server

#### 📦 Dependencies

- update minimatch in the server for GHSA-3924-r96c-gp9w
- update dependencies

#### 🏗️ Build

- leave the server out of knip, which checks the app's dependencies
- **server:** manage the database schema with Drizzle
- serve Aquila from its server in a single image
- **server:** record the integrity of every dependency
- run the server in the Compose stack
- **server:** add a container image
- **server:** add a Fastify server with a health route
- release in two steps with release.sh

#### 👷 CI

- typecheck, test and scan the server
- check commits and titles of pull requests to any branch

#### 🧪 Tests

- check the whole path on the Compose stack
- cover keeping the broker config in step with the server
- **server:** allow for the start of PGlite

</details>

## [1.0.0-beta.1](https://github.com/vela-tools/aquila/releases/tag/v1.0.0-beta.1) 🌿 - 2026-11-24

> [!WARNING]
> This is a pre-release for testing. Anything it adds or changes can still be revised before the stable release.

Initial release.

<!-- generated by git-cliff -->
