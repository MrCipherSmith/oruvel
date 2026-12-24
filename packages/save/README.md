# @rc/save

Saves of «Ил и Солнце» (Silt and Sun): envelope, binary container, compression, storage,
rotation, file export and import, migrations, load safety. Roadmap tasks M0-24, M1-25, M1-26; rules SAV-* and SEC-M3 in
`docs/planning/tech-bestpractices.md`; design in `docs/planning/architecture.md`, "Saves".

The format is this project's own. Nothing in it is taken from another game or tool.

## Layers

| File | What it does |
|---|---|
| `result.ts` | Typed results: `ok`, or a failure of kind `quota`, `blocked`, `corrupt` or `unsupported` with a reason code. Nothing in the package throws for bad data, failing storage or a missing browser API. |
| `container.ts` | The binary container: JSON header plus typed-array bytes, with a closing checksum. |
| `doc-codec.ts` | A `SaveDoc` (any tree of plain data and integer typed arrays) to container bytes and back. |
| `compression.ts` | The compression port. gzip through `CompressionStream` when the platform has it, otherwise none. |
| `envelope.ts` | The envelope (SAV-M1): metadata (with the city's start parameters and the developer mark), `payloadEncoding`, `payloadHash`, payload as an `ArrayBuffer`. |
| `migrations/` | Forward-only chain `vN -> vN+1`, one file per step. Released steps are never edited. |
| `file.ts` | `.rcsave` files: export and the first stage of import. |
| `storage.ts` | The storage port and the slot index (pure functions). |
| `storage-indexeddb.ts` | Browser adapter: database `rc`, stores `saves` and `meta`, one transaction per save. |
| `storage-memory.ts` | Adapter for Node tests and tools. |
| `rotation.ts` | Where the next autosave of a ring goes (pure). |
| `service.ts` | What the shell calls: `save`, `autosave`, `load`, `loadNewest`, `loadOrOffer`, `verify`, `exportSave`, `exportCity`, `importSave`. |
| `explain.ts` | `explainFailure(failure, "save" / "load" / "import")`: the text key of what happened and of one next step. |
| `dev-mark.ts` | The developer mark of a city (set, never cleared) and `openForTools`, which refuses marked saves. |
| `crash.ts` | What happens after an internal error: a pure state machine, its two actions, and the report file. |
| `fixtures/`, `cli/` | Not exported: the scripted city, the fixture check and `pnpm --filter @rc/save fixture`. |
| `browser-storage.ts` | `persist()`, `persisted()` and `estimate()` behind typed results. |

## Container layout

```
offset 0   4 bytes   magic "RCB1"
offset 4   u32 LE    headerLength (bytes of the JSON header, padding spaces included)
offset 8   header    UTF-8 JSON: { dataLength, sections: [{ name, type, offset, length }], meta }
then       data      dataLength bytes; each section starts on a multiple of 8; little-endian
then       u32 LE    checksum: 32-bit FNV-1a of every byte before it
```

Section types: `u8`, `u16`, `i16`, `i32`, `u32`. Offsets and lengths are in bytes, relative
to the start of the data. Sections lie in order and do not overlap.

- **Save payload**: a container whose `meta` is `{ kind: "savedoc", doc }`. `doc` is the
  document as JSON with `null` in the place of each typed array; each typed array is one
  section named by its path as a JSON Pointer (`/grid/layers/terrain`).
- **Save file (`.rcsave`)**: a container whose `meta` is the envelope metadata (plus the
  optional `ui` and `profile` sections) and whose single section `payload` holds the
  payload exactly as stored (gzip or raw).

`payloadHash` in the envelope is the checksum of the uncompressed payload container.

## Safety rules held here

- A write is all-or-nothing: the slot record and the index change in one transaction.
- Autosaves rotate over a ring of 3; a damaged save keeps its place and does not count, so
  an overwrite only happens when 3 good saves exist. The only good save is never replaced.
- Every write is read back and compared with what was sealed, unless the caller passes
  `verify: false`.
- A save that fails a check is marked `damaged` and kept. Only the player removes saves.
- When the asked-for save is damaged, `loadOrOffer` names the next older save of the same
  city that passed every check just now. It is offered, not loaded.
- A damaged save still exports, even when its own metadata cannot be read (the file then
  holds what is left of the record and does not import).
- After an internal error (`mayWrite` answers false) `save` and `autosave` write nothing.
- When storage fails, `exportCity` makes a file of the city in memory without it.
- A save from a newer build is refused as `unsupported` and left as it is.
- An import is checked in full before anything is stored and always goes to a new slot.
- Imported bytes are untrusted: size caps first, every length checked against the bytes
  present, inflating stops at the declared length, keys such as `__proto__` are refused.

## Wiring for the shell

```ts
let crash: CrashState = CRASH_FREE;
const service = createSaveService({ storage, compression, mayWrite: () => maySave(crash) });
// on an exception from step(): stop the loop, then
crash = crashNext(crash, { kind: "failed", facts: { code: crashCodeOf(error), ... } });
// new city: createDevMark(); loaded city: createDevMark(loaded.header)
// every stamp: devCommandsUsed: mark.used
```

The core's own checks run only when `loadSim` is passed as `revive` (`load`, `loadNewest`,
`loadOrOffer`) or `validate` (`importSave`).

The developer mark lives in the metadata, which `payloadHash` does not cover. It guards
against mistakes, not against someone who edits their own save on purpose.

## Not covered by the Node tests

Real-browser behaviour: quota, eviction, `persist()` answers, a tab closed in the middle of
a save, Safari. That is spike S3 (M0-26), run on the player's Mac.
