# Accounts and cloud saves: analysis and proposal

> Step 1 of 2, written on 24 December 2026. This document changes no code and no other
> document. Step 2, after the owner's answers, is the plan of work and the exact new texts for
> the specification and the terms.
>
> Evidence tags: **[repo]** read in this repository; **[run]** measured by running this
> repository's code; **[recall]** general knowledge about browsers, platforms or outside
> services, not checked from here (there was no access to their documentation) and to be
> verified before it is relied on.
>
> Nothing here is legal advice.
>
> Sections 0 to 10 are the proposal, about twenty minutes of reading. The appendices are for
> looking things up.

## 0. The proposal in short

The owner decided on 24 December 2026 that players are kept apart and that one town travels
between a player's devices, first of all a Mac, an iPhone and an iPad.

| Question | Recommendation | Main reason |
|---|---|---|
| Play without an account | **Stays**, exactly as today | The game is free and works offline; sync is an extra, never a gate |
| Identity | **Passkeys**, with a pairing code to add a device and a recovery code as the fallback | No e-mail, no password and no mail service: the account holds no personal data beyond a random id |
| What travels | The **newest state of each town**, the named saves, and the **profile** | A save is a whole snapshot of 6 to 20 KB compressed today [run]; rings and checkpoints stay local |
| Two devices changed one town | Detected by a **revision number**, not by clocks; the player chooses, the other version is **kept as a copy** | Snapshots cannot be merged; nothing is ever dropped silently |
| Server | A **small service with one database file on the owner's server**, behind the same address under `/api/` | No new vendor, no token, no cost; the content security policy stays `connect-src 'self'` |
| Scope | **Household first** (sign-up by invite code), built in the shape of the open service | Delivers the three-device goal at about half the work and without the legal and abuse load of an open service |

The simulation, the save format and the `.rcsave` file do not change. The cloud stores the same
file that "Keep a copy" writes, and a downloaded save goes through the same checks as an
imported one.

## 1. Where the project stands

- **No server by design.** PRD NG2, NG3, FR-SAVE-15, FR-OFF-02, NFR-PRIV-01 and the security
  paragraph of section 14; SAV-X5, INF-X1, SEC-M1, SEC-M2; `TERMS.md` points 1, 3 and 4; the
  README says "no server side and no account" [repo]. `decisions.md` has no entry for the
  accounts decision yet [repo].
- **How it is served.** A static build on the owner's server: Caddy on a loopback port behind a
  Cloudflare Tunnel, a timer that fetches `main` every ten minutes, builds and switches a
  symlink. The policy is self-only, with `connect-src 'self'` and `form-action 'none'`. The
  Caddy examples configure no access log [repo].
- **Saves.** `@rc/save` has a storage port (`SaveStorage`) with an IndexedDB adapter (database
  `rc`) and a memory adapter, a save service with `exportSave` and `importSave`, and a hardened
  open path: size caps, bounds, checksum, version range, migrations, then the core's own
  checks. An import always goes to a new slot. A save from a newer build is refused and left
  untouched [repo].
- **Cadence.** The town is written locally about 1.5 s after a command, every 10 s of running
  play, at a pause, at each month's turn and when the page is hidden [repo: `autosave.ts`].
- **Not built yet.** The profile store (settings, hint history, campaign progress) has no
  caller in the game shell; slot ids use the mission id as the town's folder
  (`m01_first_furrow/auto/0`), so one browser holds one town per mission [repo]. The title and
  saves screens exist as interface with a `FrontBridge` contract; manual saves are being built.
- **Save size** [run], full table in appendix E:

| Town | Raw payload | Stored (gzip) | `.rcsave` file |
|---|---|---|---|
| Mission 1 map (96x96), 250 residents, 53 buildings | 95,938 B | 6,239 B | 6,883 B |
| Synthetic 160x160 map, 416 buildings | 263,139 B | 8,817 B | 9,469 B |
| Synthetic 256x256 map, 1,134 buildings, 131 walkers | 664,149 B | 18,429 B | 19,081 B |

  On the mission map 86% of the raw bytes are tile layers, which compress very well. The synthetic towns
  are regular and only today's state exists (larders, buffers, trade, Keepers and monuments are
  still to come), so the planning figure for a late town is **20 to 150 KB compressed**, with a
  hard cap of 1 MB.
- **Touching lines of work.** On the phone and the tablet the browser may clear a site's
  storage after a time without visits, and a browser tab and a home-screen app keep separate
  storage [recall; stated by the touch analysis]. Cloud saves are the answer to both: sign in
  on each, the town comes down.

## 2. What the player gets

**Without an account** nothing changes: open the address, play, towns live in this browser,
"Keep a copy" and "Bring a copy back" move a town by file. This stays the default and stays
fully offline.

**Signing in adds three things.** The player's towns, named saves and campaign progress follow
them to every device they sign in on. They survive a cleared browser, a lost device and the
gap between a tab and a home-screen app. And the title screen shows only their towns.

**Creating an account** is one tap on "Keep my towns in the cloud" and one touch of the
fingerprint or face sensor. No name, no e-mail, no password is typed. The game then shows a
recovery code once and asks the player to keep it.

**A new device.** Open the address, tap "Sign in", confirm with the sensor. The list of towns
appears with a cloud mark; "Continue" downloads the newest state (tens of kilobytes) and
plays. If the device does not offer the passkey, the player opens "Add a device" on a device
that is signed in, reads an eight-character code and types it on the new one.

**A second player on the same computer.** Each player has their own local store in the
browser: one for the guest and one per account. The second player opens the player chip on the
title screen and signs in or chooses "Play as guest"; they see only their own towns, settings
and progress. The first player's towns stay on the disk for offline play and are hidden, not
locked. This is a convenience, not a security boundary: whoever can use the browser profile can
read its storage. The boundary between people is the user account of the operating system.
Signing out asks whether to keep the towns on this device (default) or remove them (for a
borrowed computer).

**Guest towns at the first sign-in.** Creating an account moves the guest towns into it.
Signing in to an existing account asks: "Add the 2 towns on this device to your account?", with
"Leave them here" as the default, because on a shared computer they may belong to someone else.

```
 title screen
 +---------------------------------------------------------------+
 |  Continue: Naveth, year 6            [ player: Steward v ]    |
 |  Saves                                 synced 2 min ago       |
 |    Naveth    year 6   312 people   (cloud) in step            |
 |    Naveth    "before the flood"    (cloud) in step            |
 |    Orrin     year 2    80 people   (up)    waits for network  |
 +---------------------------------------------------------------+
```

## 3. Identity

The full comparison is in appendix A. In short:

| Method | Player does | Server stores | Weak point |
|---|---|---|---|
| **Passkey** | One touch of the sensor | Random account id, public key | A device outside the player's passkey sync needs a pairing or recovery code |
| Code or link by e-mail | Types an address, opens mail | E-mail address (personal data) | Needs a mail-sending service and its secret; a link opens in the browser, not in the home-screen app [recall] |
| Large identity provider | Taps a button, confirms there | Provider's user id, perhaps e-mail | A third party in the game; the device maker's sign-in needs a paid developer membership [recall] |
| Name and password | Invents and types both | Password hash | Reuse, guessing, no reset without e-mail; a leak hurts |

**Recommended: passkeys.**

- They fit the three named devices. A passkey made on one device of the same vendor account is
  offered on the others through the vendor's keychain sync [recall]. On a tab and a home-screen
  app, which do not share storage, signing in twice is two touches.
- The server needs no secret and stores nothing personal: a random id, a credential id and a
  public key. No attestation is asked for. A leak of this table gives an attacker nothing to
  sign in with.
- Nothing can be phished or guessed, and there is no name to enumerate: sign-in uses
  discoverable credentials, so the player types nothing.
- The service sends no mail, so it cannot be used to send mail to strangers.

**Fallbacks, both without personal data.**

1. **Pairing code.** A signed-in device shows a code (eight characters, ten minutes, one use,
   five attempts). The new device types it and registers its own passkey for the same account.
   This covers a Mac browser whose passkeys do not reach the phone, and any other mix.
2. **Recovery code.** Shown once at creation (128 random bits as grouped characters), stored
   only as a hash. It signs in when every device is lost. Losing every device and the code loses
   the account; the game says so in plain words when the code is shown.

A session is an opaque random token in a cookie (`__Host-` prefix, `HttpOnly`, `Secure`,
`SameSite=Strict`), stored on the server as a hash, with an idle limit (proposed 60 days) and an
absolute limit (one year). Deleting the account, adding a device and showing a new recovery
code need a fresh touch of the sensor.

**Costs of this choice.** A passkey is bound to the site's host name [recall]: moving the game
to another address would orphan every account, as it already orphans local saves
(D_hosting_setup). Players without any passkey support cannot make an account and stay guests.
E-mail as a second recovery path can be added later if open sign-up shows that people lose
codes; it is the first thing that would bring personal data and a mail service in.

**To verify first, on the real devices** (one short spike): passkey creation and sign-in in
the Mac's default browser, in the phone's browser tab and in the home-screen app; whether the
Mac's passkey is offered on the phone; and that the session cookie survives a week without a
visit.

## 4. Sync of saves

### 4.1 The unit that travels

| Thing | Travels | Why |
|---|---|---|
| **Town head**: the newest good state of a town | Yes, one per town | It is what "Continue" needs on the other device |
| **Named (manual) saves** | Yes, within the limits | The player made them on purpose |
| Rotating autosaves, yearly checkpoints | No | A local safety net; the server keeps its own last two heads per town |
| **Profile**: campaign progress, hint history, the settings that belong to the player | Yes, one small document | "Never lowers progress" is already the rule (FR-SAVE-14) |
| Settings of the device: picture preset, interface scale, scroll and touch options | No | A phone and a Mac need different values |
| Damaged saves, saves with the developer mark | No | Kept where they are |

A town needs an identity of its own: a random **town id** made when the town is founded, used
as the folder part of its slot ids (`<townId>/auto/0`), which `storage.ts` already treats as
"the same city" [repo]. It is not simulation state and not hashed. The cloud object is the
`.rcsave` file exactly as `exportSave` makes it, interface section included.

### 4.2 When it uploads and downloads

Local saving keeps its cadence and never waits for the network. Sync runs beside it:

```
 command / 10 s / pause / hide          (as today, local, fast)
        |
        v
  local save written  --> town marked "changed since last upload"
                                 |
     upload when:  5 minutes of running play have passed   (save.autoMinutes)
                   the town is paused and the last upload is older than a minute
                   a named save is made, a game year turns, the town is left
                   the page is hidden (a keep-alive request; today's saves fit) [recall]
                   before an update is applied
     download when: the title screen opens or the page becomes visible again:
                    fetch the LIST (small JSON); fetch a town's bytes only when the
                    player opens it, or at once for the town "Continue" points at
```

One hour of play is about a dozen uploads of 6 to 20 KB. Offline, the mark simply stays set and
the upload happens at the next start with a connection; no background feature of the browser
is needed.

### 4.3 Two devices changed the same town

A save is a whole snapshot of a deterministic simulation. Two snapshots with different
histories cannot be merged, and the server cannot tell which is "right". So the design is:
**detect exactly, choose once, keep both.**

- The server gives every town head a **revision** number and raises it on each accepted upload.
  A device remembers the revision it last saw (`base`). An upload says "replace revision
  `base`". If the head has moved, the server refuses (409) and changes nothing.
- Device clocks are not used to decide. They are shown to the player and nothing more.

```
 this device               server head            what happens
 ------------------------  ---------------------  -----------------------------------
 unchanged, base = 7       rev 7                  nothing
 changed,   base = 7       rev 7                  upload -> rev 8            (silent)
 unchanged, base = 7       rev 9                  download rev 9             (silent)
 changed,   base = 7       rev 9                  CONFLICT: ask the player once
 any                       written by a newer     "update the game to continue this
                           save version           town here"; local copy untouched
```

Is "newest wins, the other is kept as a copy" enough? **Almost.** Three of the four cases are
exactly that and need no question. In the fourth, a silent choice by clock would sometimes
throw away an evening of play behind a copy the player never looks for, so the game asks once,
with the facts that matter and a default:

```
 This town was played in two places.
   [ On this iPad ]   year 6, day 112   312 residents   played 3 h 10   today 21:04
   [ In the cloud ]   year 5, day 230   280 residents   played 2 h 40   yesterday 23:15
 Continue with:  (o) this iPad (more play time)   ( ) the cloud
 The other one is kept in Saves as "Naveth, copy of 23 Dec".
```

The version not chosen becomes a named save; nothing is deleted. While the player has not
chosen, the town plays on locally and its sync is paused, so play is never blocked. A conflict
found during play (two devices open at once) shows a quiet card and waits for the saves screen.

The profile merges without a question: progress and hints by "the higher and the union", the
travelling settings by "the key changed here since the last sync wins, otherwise the cloud's".

### 4.4 Versions on two devices

- **Save format.** The server reads only the file's frame and never the payload, so a new save
  version needs no server change. A device on an older build that meets a head written by a
  newer one shows "update the game" with the existing update card (FR-SAVE-08, FR-UPD-01); it
  never downloads it as a replacement and cannot upload over it, because its base is behind.
- **Game build.** The static site and the service are deployed apart, and a device may run a
  cached build for weeks. The API is versioned in its path (`/api/v1/`), changes by addition
  only, and can answer "this build is too old to sync", which shows the update card. Play goes
  on either way.

### 4.5 Limits and deleting (all tunable)

| Limit | Proposed | Arithmetic |
|---|---|---|
| One cloud save | 1 MB compressed, 8 MB declared raw size | 50 times today's largest measured file |
| Towns per account | 16 | 8 missions, free play, spares |
| Named cloud saves per account | 30 | The local soft cap stays 50 (`save.manualSoftCap`) |
| Bytes per account | 20 MB | Typical use is expected under 2 MB |
| Uploads per account | 60 an hour | Five times the normal rate |

Over a limit the save stays local with a mark and one sentence that says why. Deleting a town
or a save in the cloud leaves a marker; another device that still has it keeps its local copy,
shows "removed from the cloud on <date>" and does not upload it again by itself. **No device
ever deletes a local save because the server said so**, which also limits what a stolen session
can destroy. Deleted cloud objects sit in a bin for 14 days. Deleting the account removes rows
and blobs at once and the backups as they expire.

## 5. The server

The client's needs are small: about ten endpoints (appendix G), blobs under 1 MB, a few tables.
The service is written as plain handlers (request in, response out) over two ports, a record
store and a blob store, so the host can change later without touching the handlers.

```
 browser (tab or home-screen app)
   |  https://<the game's address>/...          one origin, policy unchanged
   v
 Cloudflare edge (tunnel, rate rule for /api/*)
   v
 Caddy 127.0.0.1 ---- /api/*  ---> sync service 127.0.0.1 (own user, sandboxed)
        \---- everything else ---> static release (as today)      |
                                                    one database file + nightly
                                                    encrypted copy off the machine
```

| | A. Own server: small service and one database file | B. Functions and storage at the DNS and tunnel provider | C. Hosted backend product |
|---|---|---|---|
| Cost at 10 / 100 / 10,000 players | 0 / 0 / a rented machine, 5 to 10 US dollars a month [recall] | 0 / 0 / 0 to 10 US dollars a month [recall] | 0 / 0 / 25 US dollars a month and up [recall] |
| The owner operates | OS updates, disk, backups and a tried restore | Almost nothing | Almost nothing; follows the vendor |
| Secrets and deploy | The existing timer builds it; no application secret with passkeys | A deploy token in CI secrets | A public client key; safety rests on the vendor's rules |
| Page policy | Unchanged | Unchanged if routed under the same host [recall] | A new host in `connect-src`, or a proxy |
| Main risk | A public dynamic service on a self-run machine; one disk | One vendor's limits and prices | Lock-in; a third party in a game that promises none |

The full comparison (moving parts, backups, service worker, tests, where the data sits) is in
appendix B.

**Recommended: A, written so that B is a later, bounded move.**

- It adds no vendor, no token and no cost, and keeps D_hosting ("no token or key is given to
  the development session") as it is.
- With passkeys and no e-mail the database holds nothing worth stealing, which removes the
  usual argument against keeping user data on a self-run machine.
- An outage of the server's line stops sync, not play: every device has its towns.
- The same handlers run under B with two more adapters (estimated at three sessions).

What A demands is real: a hardened unit (own user, read-only system, no new privileges, memory
cap, loopback only), data kept outside the release folders so a rollback of code never rolls
back data, forward-only schema changes, and a backup whose restore has been tried once.

**What would change this:** open sign-up as the first step, outages of the server's line that players
notice, or no wish to run backups. Each points to B. C is not recommended in any case.

## 6. Security and abuse

The site and the code are public. An attacker can read every check and call the API directly;
nothing may rest on the client or on obscurity. The threat table is appendix C. The measures,
most valuable first:

1. **Hold no personal data.** Passkeys, no e-mail, no chosen user names, no addresses at rest.
   What is not stored cannot leak, be asked for or be abused.
2. **One origin.** The API lives under the game's address. The cookie is `HttpOnly`,
   `Secure`, `SameSite=Strict`; every changing request also checks the `Origin` header. The
   page's policy keeps `connect-src 'self'` and `form-action 'none'`.
3. **A cloud save is an untrusted file, in both directions.** The server checks the frame only
   (magic, lengths, checksum, header cap, exactly one payload section, size caps), never
   inflates or interprets the payload, and serves a blob only to its own account, as
   `application/octet-stream` with `nosniff`, `attachment`, `no-store` and a `default-src
   'none'` policy, so uploaded bytes can never be shown as a page of the game's origin. The
   client passes every download through the import path that exists and is tested with cut,
   flipped and falsified files (`fileToEnvelope`, `openEnvelope`, the core's `loadSim`) [repo]. A hostile save uploaded from one
   device and opened on another is therefore the same case as a hostile imported file
   (NFR-SEC-01), with the same answer: refused, marked, never run as code.
4. **Limits everywhere.** Body size at the web server and again in the service; the table of
   4.5; rate limits per account and per address in memory; one rate rule at the edge. Sign-up
   is gated by invite code (household) or by address caps and a challenge (open). Accounts that
   never uploaded are removed after 30 days.
5. **Sessions that can be taken back.** The account page lists devices by a coarse label
   ("phone browser, last used in December"), with "sign out this one" and "sign out all".
   Sensitive actions need a fresh passkey touch. Deletions go to a bin first.
6. **Keep the worst case small.** The service runs as its own user in a sandbox, has no shell
   calls and few dependencies (pinned, installed without install scripts). The database is
   encrypted in backups; the key is not on the server.
7. **Never block play.** Any failure of the service leaves the game as it is today.

**Never stored:** passwords in any form; e-mail addresses (unless a later decision adds them);
IP addresses at rest; raw session tokens, recovery codes or pairing codes (hashes only);
authenticator attestation or device model; anything about play beyond the saves themselves; no
analytics.

**Secrets.** None in the repository, the client or a test fixture (SEC-X2, INF-M11 stay). With
passkeys and opaque sessions the service has no signing key. What exists lives on the server
only: the backup encryption key's public half and, for host B, a deploy token in CI secrets.
Invite codes are made by a command on the server and stored hashed.

**Logging.** The web server in use (Caddy) is configured without an access log, and `TERMS.md`
says that none is kept [repo]; the nginx example does not switch its log off, which matters only
if the owner changes web server. The
service logs counts and errors with the random account id at most: sign-in failures, refused
uploads with the reason, quota hits, start and stop. No addresses, no cookies, no bodies; 14
days. Investigating a flood then relies on the edge provider's view, which the terms already
name.

## 7. Privacy and the terms

**Data that would exist** under the recommended design:

| Data | Where | Kept until |
|---|---|---|
| Random account id, passkey public keys and credential ids | Server | Account deleted |
| Sessions: token hash, created, last used, coarse device label | Server | Sign-out or expiry |
| Hashes of the recovery code and of open pairing or invite codes | Server | Used, replaced or expired |
| Towns, named saves (with the names the player typed), profile | Server and devices | Deleted by the player; bin 14 days; backups until they expire |
| Connection data such as the IP address | The edge provider, not the game's server | By that provider's rules (already in point 4 of the terms) |

A random id tied to a person's saves is still data about that person in most privacy laws
[recall]. The player must be **told** what is kept, why, where and for how long, before the
account is made; and must be able to **see** it (the account page), **take it out** ("Keep a
copy" of every town; it works in the game today) and **delete** it (one button, with a fresh
passkey touch).

**What in `TERMS.md` becomes untrue or thin** (new text in step 2, in both languages):

- Point 1: "no registration" becomes "none needed; an account is optional".
- Point 3: "Saves stay in your browser. They are not sent to a server and cannot be restored
  by us" is untrue for a signed-in player.
- Point 4: "no accounts" is untrue; "keeps no access log" must match what the service logs.
- Point 2 and 7: add what happens to cloud towns if the service closes (notice, export) and
  that cloud copies carry no guarantee either.
- Point 6: add misuse of the storage and automated sign-up.
- Point 8: questions go to public Issues today. A request about someone's data needs a private
  channel.
- New: a privacy part (the table above, the rights, removal of unused and long-idle accounts,
  who processes connection data), and a sentence on age.

The README's "no server side and no account" and the introduction and section 10 ("no
backups: the server holds no player data") of the deploy guide become untrue as well.

**Questions for a person qualified in law, not for an engineer:**

- Whether the owner becomes a data controller or operator, under which laws, given players who
  read Russian and may live anywhere, and whether any law requires the data to be stored in a
  particular country.
- Whether the household stage falls outside those laws as a purely personal activity.
- Whether a random id with saves counts as personal data in each relevant law, and what the
  privacy text must then contain.
- Children: whether an age statement or limit is needed for a free game with optional accounts.
- Whether the terms must be actively accepted when an account is made, and whether the
  liability clauses hold for stored data.
- Duties after a leak, and how long deleted data may stay in backups.

## 8. What changes in the code and what does not

**Does not change:** `packages/sim-core` (no network, no clock, no account in the state or the
hash); the `SaveDoc`, `saveVersion`, the container and the `.rcsave` file; the local save
cadence; offline play; export and import.

**The seams:**

| Seam | Today [repo] | Change |
|---|---|---|
| `SaveStorage` port, `createIndexedDbStorage({ databaseName })` | One database, `rc` | One database per player: `rc` stays the guest's; an account gets its own |
| Slot ids | `<missionId>/auto/N` | `<townId>/...`; a one-time move of existing slots |
| `SaveService.exportSave` / `importSave` | File export and import | Also the upload and download path: same bytes, same checks, "import never overwrites" gives "kept as a copy" for free |
| Profile store | Specified (FR-SAVE-14), not built | Built once, with per-key records and a pure merge, so that it can travel |
| `createAutosaver` in `apps/game` | Decides when to write locally | Unchanged; a sibling "syncer" of the same style (timer and transport handed in, no clock read) hears "a save was written" |
| `FrontBridge` in `packages/ui` | Title and saves screens | Additive: account state, a cloud mark per save, sign in and out, resolve a conflict |
| `pwa.ts` | Saves before an update | Also tries an upload before an update |
| Workbox options | Precache; the plugin's default answers any navigation with the page [repo] | Deny `/api/` in that fallback |

**New code:**

- `packages/sync` (`@rc/sync`): protocol types, the per-town sync state machine, the conflict
  and profile-merge decisions. Pure, no DOM, no fetch; depends on `@rc/save` only.
- `apps/sync-server`: the handlers, the ports and the SQLite adapter. It reuses the container
  reader of `@rc/save` for the frame check, so both sides share one implementation.
- In `apps/game`: the fetch transport, the passkey calls of the browser, the account page.

**Tests without a network** (TST-X1 stays as written):

- The server's handlers are functions. Tests call them directly with memory stores, a handed-in
  clock and seeded randomness: the client and the real server logic run in one process with no
  socket.
- Property tests of two or three simulated devices with random play, saves, offline spells and
  uploads. Invariants: no snapshot that was ever a head is lost (it is the head, in history or
  a kept copy); a diverged town is never overwritten without a choice; devices that stop
  playing converge.
- The existing hostile-file corpus (cut files, bit flips, false headers) runs through the
  download path and against the server's frame check.
- Passkey verification against fixtures made by a software authenticator with fixed keys.
- Browser tier: two browser contexts and a virtual authenticator [recall] against the service
  on the loopback address, as the existing smoke test already uses a loopback preview server
  [repo].

## 9. Scope options

Sizes use the roadmap's unit (one session is two to three hours; optimistic / realistic x1.3 /
pessimistic x1.8). The breakdown is appendix F. Each option contains the one before it.

| | 1. Local players, no server | 2. Household accounts and cloud | 3. Open to anyone |
|---|---|---|---|
| The player gets | Separate towns, settings and progress per player in one browser; a player chip on the title screen | All of section 2 and 4 on every device, for the people the owner invites | The same for any visitor |
| Does it meet the decision | No: nothing travels, and the phone's storage clearing stays unsolved | Yes, for the three named devices | Yes, in full |
| Sessions (added) | 7 / 9 / 13 | 26 / 34 / 47 | 12 to 18 / 16 to 23 / 22 to 32 |
| Sessions (total) | 7 / 9 / 13 | 33 / 43 / 59 | 45 to 51 / 59 to 66 / 81 to 92 |
| Running cost | None | None; the owner runs backups | 0 to 10 US dollars a month [recall]; the owner answers data requests and abuse |
| Risks | Low. It is also the part the other two need first | Passkey behaviour on the real devices; a public endpoint on a self-run machine; the profile store and town ids touch code that is being built now | Legal duties; abuse of storage and sign-up; lost recovery codes with no e-mail; support load for one person |

**Recommended: option 2, built in the shape of option 3.** Limits, the bin, account deletion
and the frame check are in from the start, so that opening is a switch, the abuse gates, the
texts and the legal review, not a rewrite. Option 1 is its first slice and is worth landing on
its own, because the title and saves screens and the profile store are being shaped now.

**What would change this.**

- If strangers must be able to keep towns now, because the site is already public: option 3
  directly, on host B, with the legal questions answered first.
- If the device spike shows passkeys do not work in the phone's home-screen app: keep option
  2, with the pairing code as the normal way in on that device, and reconsider e-mail codes.
- If the touch version slips far: option 1 alone holds for a single Mac.

## 10. Open questions for the owner

1. **Scope:** option 2 first (invite codes), or open sign-up at once?
2. **Identity:** are passkeys with a pairing code and a recovery code acceptable, with no
   e-mail in the first version? Should "lost every device and the code" mean "the account is
   lost", as proposed?
3. **Host:** the owner's server (A), or the provider's functions (B)? If A: where does the
   nightly encrypted copy go, and who holds its key?
4. **Address:** is the game's present host name final? Passkeys are bound to it.
5. **Guest play:** confirm that it stays, and that guest towns are never uploaded.
6. **Limits:** 16 towns, 30 named cloud saves and 20 MB per account; idle accounts removed
   after 24 months, empty ones after 30 days. Agreed?
7. **Shared computer:** is "hidden, not locked" enough between members of a household?
8. **Contact:** which private channel may the terms name for questions about a player's data?
9. **Law:** will a qualified person review the terms and the privacy text before sign-up is
   opened to anyone (option 3)? Is the household stage acceptable without that review?
10. **Order of work:** may the first slice (town ids, per-player stores, profile store) go in
    now, together with the title and saves screens, before the touch version?
11. **Players' names:** should a player have a display name at all? The proposal has none on
    the server; the title screen shows a local label.

---

## Appendix A. Identity methods

| | Passkey | Code or link by e-mail | Large identity provider | Name and password |
|---|---|---|---|---|
| The player does | Taps "create", touches the sensor; later one touch to sign in | Types an address, waits, copies a code or opens a link, each time a session ends | Taps the provider's button and confirms on its page | Invents a name and a password, types them on each device |
| Server stores | Account id, credential id, public key, counter | E-mail address, hashes of open codes | The provider's user id; perhaps an e-mail or a relay address | Name, password hash (a slow, salted function) |
| Outside service needed | None | A mail sender with a good reputation; mail from a small self-run server is often rejected [recall] | The provider; registration of the app there; for the device maker's sign-in a paid developer membership [recall] | None |
| Cost to run | None | Free tiers exist for small volumes [recall]; one more secret | None to about 99 US dollars a year, by provider [recall] | None |
| Secrets on the server | None | Mail API key | Client secret | None, but the hashes are a liability |
| Lost device | Other devices in the keychain sync; pairing code; recovery code | Nothing lost: the mailbox is the key | Nothing lost | Nothing lost if the password is remembered |
| Lost mail address | Does not matter | Account lost | Depends on the provider | No reset at all without e-mail |
| Abuse | Mass sign-up only; no name to enumerate | The form sends mail to any address typed: needs strict limits; address enumeration | Little: the provider filters | Guessing, reuse of leaked passwords, enumeration of names |
| Personal data created | None beyond the random id | E-mail address | Provider id, perhaps e-mail; the provider learns who plays | A chosen name, often a real one |
| Tab and home-screen app | One touch in each | A link opens in the browser, not in the app; a typed code works [recall] | The redirect may leave the app [recall] | Typing or the keychain in each |
| Change to the policy | None | None with a code; the link target is a page of the game | The redirect is a navigation; `form-action` may need care | None |

A fifth design, a bare "sync key" with no account (a long secret shown as words and typed on
the next device), is what the recovery code already is. Used alone it would have no device
list and no way to take a session back, so it is kept as the fallback, not the method.

## Appendix B. Host options

| | A. Own server, small service + database file | B. Functions and storage at the DNS and tunnel provider | C. Hosted backend product |
|---|---|---|---|
| Moving parts | One process, one SQLite file, one backup timer | A function, a managed SQL database, perhaps an object bucket [recall] | A vendor project, its client library, its rules language |
| Cost at 10 / 100 players | 0 / 0 | 0 / 0 on the free plan [recall] | 0 / 0 while a free plan exists; idle free projects may be paused [recall] |
| Cost at 10,000 players | 20 to 200 GB of disk and the server's uplink; in practice a rented machine, about 5 to 10 US dollars a month [recall] | About 0 to 10 US dollars a month [recall] | About 25 US dollars a month and up [recall] |
| Backups and restore | The owner's duty: nightly copy, off-site, encrypted, restore rehearsed | Point-in-time restore of the database by the provider for some days [recall]; blobs need a rule | The vendor's, by plan |
| The owner operates | OS updates, disk, backups, the service | Almost nothing | Almost nothing; follows the vendor's changes |
| Deploy from a public repository | The existing timer builds it; secrets in a root-owned file on the server; with passkeys there is no application secret | A deploy token as a repository secret in CI, or by hand | Public client key in the bundle by design; safety rests on the vendor's access rules |
| Content security policy | Unchanged (same origin) | Unchanged if routed under the same host [recall] | `connect-src` gains the vendor's host, or everything is proxied through the own server |
| Service worker | Unchanged: `/api/` is not precached; add a deny rule so the worker never answers `/api/` with the page | Same | Same, plus the vendor's host |
| Data sits | On the owner's machine | In the provider's network | In the vendor's cloud |
| Tests without network | Handlers called as functions with memory stores | Same handlers; provider adapters need its local emulator [recall] | Hard: logic lives in the vendor's service |
| Main risk | A public dynamic service on a self-run machine; one disk; outages of the server's line | Limits and prices of one vendor; a token in CI | Lock-in; a third party in a game that promises none; weakest passkey support [recall] |

**Load and cost arithmetic.** Assumptions: a fifth of the accounts play on a given day, 1.5
hours each, twelve uploads an hour, 30 KB a save, 2 MB kept per account (quota 20 MB).

| | 10 accounts | 100 accounts | 10,000 accounts |
|---|---|---|---|
| Stored, typical / at quota | 20 MB / 200 MB | 200 MB / 2 GB | 20 GB / 200 GB |
| Requests a day | about 50 | about 500 | about 45,000, of which 36,000 writes |
| Upload traffic a day | about 1 MB | about 10 MB | about 1 GB |
| A. Own server | Nothing noticeable | Nothing noticeable | Disk and uplink of one small server become the limit; a small rented machine is the realistic place |
| B. Provider functions | Inside the free plan [recall] | Inside the free plan [recall] | Near the free plan's daily request and write limits [recall]; the paid plan is a few dollars a month [recall] |
| C. Hosted backend | Free plan [recall] | Free plan [recall] | A paid plan [recall] |

All provider figures are from memory and must be read from the providers' current pages before
a decision that depends on them.

## Appendix C. Threats

| Threat | How it would happen | Measures |
|---|---|---|
| Account takeover | Guessing a recovery or pairing code; a stolen unlocked device | 128-bit recovery code, hashed; pairing code with five attempts and ten minutes; fresh passkey touch for sensitive actions; "a device was added" shown at the next sign-in; passkeys cannot be phished |
| Enumeration | Probing which accounts exist | No names or e-mail; sign-in with discoverable credentials; identical answers and timing for unknown ids |
| Stolen session | Cookie copied from a device or a backup of a browser profile | `HttpOnly`, `Secure`, `SameSite=Strict`, hash at rest, idle and absolute limits, device list and revoke; no local save is deleted on the server's word; cloud bin of 14 days |
| Cross-site request | Another site makes the browser call the API | `SameSite=Strict`, `Origin` check, no cross-origin headers at all, JSON bodies only |
| Hostile save through the cloud | A crafted file uploaded by direct API call, opened on the player's other device | Frame check on the server; full import checks on the client (caps, bounds, checksum, bounded inflate, forbidden keys, core invariants); refused saves are marked and kept, as today |
| Uploaded bytes shown as a page | A blob that looks like HTML requested in a tab | `octet-stream`, `nosniff`, `attachment`, `default-src 'none'`, session needed, own blobs only |
| Storage filling | Scripted sign-ups and uploads | Invite codes or sign-up caps and a challenge; quotas per account; frame check (the store is not a general file host); removal of empty accounts; disk alarm |
| Request floods | Scripts against `/api/` | Edge rate rule; limits per address and account in the service; small bodies; the static game and local play are not affected |
| Leak of the database | Server break-in or a lost backup | Contents are public keys, hashes and game saves; backups encrypted with a key kept elsewhere; nothing reusable on another site |
| Malicious change to the code | A harmful pull request or dependency reaches `main`, which the server builds | Review and protected `main` (the build already runs repository code on the server today [repo]); pinned dependencies without install scripts; sandboxed unit with its own user |
| The service as a way into the server's own network | A flaw in the service | Loopback only, sandbox, no outbound network needed, no shell calls; host B removes this threat entirely |
| Wrong version overwrites a good town | An old build uploads over a new head | Revision check: an upload from a stale base is always refused |

## Appendix D. Where the specification changes (list only)

Lifted or reworded:

- **`prd.md`**: NG2 (accounts), NG3 (cloud saves, logins, server; multiplayer and leaderboards
  stay excluded), the summary in sections 1 and 4 ("static site", constraint list), FR-SAVE-05
  (cloud state in the list), FR-SAVE-11 (the storage notice may suggest signing in),
  FR-SAVE-14 (the profile travels; device settings and player settings split), FR-SAVE-15
  (replaced: saving never needs a network; sync is beside it), FR-SET-01 (an Account page; sync
  state on the Saves page), FR-UPD-01 (upload before an update), FR-OFF-01 and FR-OFF-03 (still
  true; say that sync waits), FR-OFF-02 (the wording "fetching its own files"; the acceptance
  line "requests only to the game's own origin" stays true), NFR-PRIV-01, NFR-SEC-01 (extended
  to downloaded saves), NFR-SAVE-02 (add the compressed figure), the security paragraph of
  section 14, section 12 (account, town id, sync record, profile), section 17 ("cloud saves, any
  online feature"), risk R8 and new risks, section 20. NG5 is touched by the touch line, not
  here.
- **`tech-bestpractices.md`**: SAV-X5, SAV-M9 and SAV-M12 (a download is an import), INF-X1 (one
  first-party service; still no analytics and no third-party requests), INF-M10 and SEC-M4
  (headers for `/api/`; the page's policy unchanged), INF-M11, SEC-M1, SEC-M2, the wording of
  TST-X1 (loopback in the browser tier), POR-M5's list.
- **`architecture.md`**: "Authentication: not applicable", "Build and Deploy", the saves
  section (town id, per-player stores), the package list.
- **`roadmap.md`**: assumption 8, new tasks and their milestone, risk R-10, open decisions.
- **`decisions.md`** (append only): the accounts decision and the answers to section 10.
- **`TERMS.md`** points 1, 2, 3, 4, 6, 7, 8 and a new privacy part; **`README.md`** line 8;
  **`docs/deploy/server-setup-ru.md`** (introduction, the Caddy route, the service unit,
  backups, rollback, section 10); the Caddy and nginx examples; `summary-ru.md`;
  `CONTRIBUTING.md` (no real data or secrets in fixtures).
- `stack-decision.md` and `problem-statement.md` are history; the new decision supersedes
  their lines on "no server" without editing them.

New ids, proposed prefixes:

| Prefix | For |
|---|---|
| `FR-ACC-nn` | Accounts and identity as the player sees them |
| `FR-SYNC-nn` | What travels, when, conflicts, limits, deleting |
| `NFR-SYNC-nn`, `NFR-PRIV-02..` | Sync never blocks play; data kept and its lifetime |
| `SYN-M/X/S` | Constraints on the sync client (same origin, revision check, download is import) |
| `SRV-M/X/S` | Constraints on the service (ports, frame check only, logging, backups) |
| `SEC-M6..`, `SEC-X3..` | Sessions, passkeys, what is never stored |
| `US-020`, `US-021` | "My towns on all my devices"; "Each player has their own towns" |

## Appendix E. Measurements

Made on 24 December 2026 with a scratch script outside the repository that calls
`sealEnvelope` and `envelopeToFile` of `@rc/save` on real simulation states; gzip is the
platform's `CompressionStream`, as in the game [run].

| Town | Tick | Residents | Buildings | Walkers | Raw payload | Stored gzip | `.rcsave` |
|---|---|---|---|---|---|---|---|
| Mission 1 (96x96), just founded | 2,880 | 0 | 0 | 0 | 91,412 | 5,931 | 6,575 |
| Mission 1, settler, 50 residents | 9,081 | 50 | 20 | 4 | 93,058 | 6,754 | 7,398 |
| Mission 1, settler, 250 residents | 26,261 | 250 | 53 | 21 | 95,938 | 6,239 | 6,883 |
| Mission 1, settler, year 12 | 115,200 | 302 | 60 | 5 | 96,311 | 6,085 | 6,729 |
| Spike city, 160x160 | 28,800 | 225 | 416 | 36 | 263,139 | 8,817 | 9,469 |
| Spike city, 256x256 | 28,800 | 225 | 1,134 | 131 | 664,149 | 18,429 | 19,081 |

- Tile layers are 9 bytes a tile: 82,944 of the 96 KB on the mission 1 map.
- The settler's plan for mission 1 peaks at 320 residents, so there is no real large town yet.
  The spike city is a regular grid of streets, lots, wells and watch posts on a flat map and
  compresses better than a played town would.
- The interface section was empty in these runs; the Herald log adds a few kilobytes.
- For comparison, the decision D_save_cadence records 0.7 ms of frame time per save at 250
  residents [repo].

## Appendix F. Work breakdown (sessions, optimistic)

| Option | Task | S |
|---|---|---|
| 1 | Town ids; per-player local stores; one-time move of today's slots | 2 |
| 1 | Profile store with per-key records and the pure merge (owed by the saves task in any case) | 2 |
| 1 | Title screen: player chip, switch player, remove from this device; texts in both languages | 2 |
| 1 | Tests | 1 |
| 2 | Device spike: passkeys and the cookie on the Mac, the phone and the tablet (with the owner) | 1 |
| 2 | `@rc/sync`: states, decisions, fake server, property tests | 4 |
| 2 | Service: handlers, ports, SQLite adapter, frame check, quotas, schema steps | 4 |
| 2 | Passkeys and sessions: create, sign in, invite code, pairing code, recovery code, device list | 4 |
| 2 | Client transport and upload triggers beside the autosaver | 2 |
| 2 | Interface: account page, sign-in sheet, cloud marks, conflict card, "update needed"; texts | 4 |
| 2 | Deploy on the owner's server: route, sandboxed unit, data folder, backup and a tried restore, guide | 3 |
| 2 | Hostile-input and contract tests; two-context browser smoke | 2 |
| 2 | Acceptance on the three devices (owner) | 2 |
| 3 | Open sign-up: caps, challenge decision, edge rule, removal of empty and idle accounts | 3 |
| 3 | "Download everything", account deletion through backups, the bin in the interface | 2 |
| 3 | Terms and privacy text in both languages, the step at account creation, legal review round | 3 |
| 3 | Monitoring without personal data (disk, errors, backup age), incident notes | 2 |
| 3 | Load run with scripted clients in one process; tuning of limits | 2 |
| 3 | Optional: e-mail as a second recovery path | 3 |
| 3 | Conditional: move to host B (two adapters, deploy from CI) | 3 |

## Appendix G. Protocol sketch

All under `/api/v1/`, same origin, JSON except where bytes are named.

| Call | Purpose | Answers |
|---|---|---|
| `POST account/begin`, `POST account/finish` | Create an account with a passkey (with an invite code while sign-up is closed) | Session cookie; the recovery code, once |
| `POST session/begin`, `POST session/finish`, `DELETE session` | Sign in with a passkey or the recovery code; sign out | Session cookie |
| `GET me` | Account id, usage against limits, devices | |
| `POST devices/code`, `POST devices/join` | Pairing code on a signed-in device; register a passkey on a new one | |
| `DELETE devices/{id}` | Sign a device out | |
| `GET towns` | The list: town id, revision, save version, summary from the file header, bytes, removal marker | Small JSON |
| `GET towns/{id}/head` | The newest state | Bytes, the revision as `ETag` |
| `PUT towns/{id}/head` with `If-Match: <revision>` or `If-None-Match: *` | Upload | 200 new revision; 409 moved; 413 too large; 422 not a save file; 507 over quota |
| `GET`, `PUT`, `DELETE saves/{id}` | Named saves | As above, without revisions |
| `DELETE towns/{id}` | Remove from the cloud (to the bin) | |
| `GET`, `PUT profile` with `If-Match` | The profile document | 409 leads to merge and retry |
| `DELETE account` | Delete everything (fresh passkey touch) | |
