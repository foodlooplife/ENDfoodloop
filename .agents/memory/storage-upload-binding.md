---
name: Storage upload binding limitations
description: Why declared upload contentType/size can't be bound into the signed URL itself in this environment, and what to do instead.
---

Replit's sidecar signed-URL API only accepts bucket/object/method/expiry — it
has no support for GCS signed-URL extension-header conditions, so you cannot
force a client's PUT to match a declared `Content-Type`/size via the URL.

`generateSignedPostPolicyV4` (which could otherwise encode such conditions)
fails in this environment ("Cannot sign data without client_email") because
the storage credentials are `external_account`, not a service-account key.

**How to apply:** if you need to guarantee an uploaded object matches
declared metadata (content-type allowlist, size ceiling), don't try to bind
it into the signed URL. Instead verify the *real* object metadata server-side
at the next natural checkpoint — a finalize/reference step (e.g. when the
upload URL gets persisted into a record) and/or defense-in-depth at read
time — and delete+reject on mismatch. Don't add a new dedicated "finalize"
endpoint if an existing route already turns the reference into persisted
state; reuse that route as the checkpoint.
