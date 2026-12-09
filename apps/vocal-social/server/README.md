# Vocal Social server

Cloudflare Worker `cb-vocal-social` on the free plan, at https://cb-vocal-social.coffeebreaks.workers.dev

- `worker.js`: the API (profiles, posts, feeds, likes, comments, follows, reports, audio).
- `schema.sql`: the D1 tables.
- Bindings: `DB` (D1 database `cb-vocal-social`) and `AUDIO` (KV namespace `cb-vocal-social-audio`, song MP3s).

No secrets are stored here. Each visitor gets a random token kept in their browser, and only its SHA-256 hash is stored on the server.

Text walls (a post on someone's wall, also listed in the channel newsfeed) are in `worker.js` under `/api/walls`. They need `schema-walls.sql`. Song posts still require MP3 audio on `/api/posts`.

`DELETE /api/walls/:id` removes that wall post and its comments. The signed-in author, the person whose wall it is, or a handle listed in `ADMIN_HANDLES` or `OWNER_HANDLES` can delete it.

`PATCH /api/walls/:id` with `{ "text": "..." }` changes that post. The same people can edit it, and the request must send the owner token.

From the repo root, after `npx wrangler login` and with the existing `DB` and `AUDIO` bindings:

```
npx wrangler d1 execute cb-vocal-social --remote --file=apps/vocal-social/server/schema-walls.sql
npx wrangler deploy apps/vocal-social/server/worker.js --name cb-vocal-social
```

Until that deploy is done, the live API does not accept text posts. The pages keep those notes in the browser and label them "On this device for now".

The `tok` channel is the Coffeebreak live list. A host posts a title and peer id, viewers comment on that post, and a wall report uses `POST /api/report` with `{ "type": "wall" }`. Three reports hide the listing. `worker.js` accepts this channel. The worker already hosted at https://cb-vocal-social.coffeebreaks.workers.dev does not, until someone who can run `npx wrangler login` deploys `worker.js`. This repo has no Cloudflare API token, so the hosted worker is not updated from here.
