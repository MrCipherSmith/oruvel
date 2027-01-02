// Public entry point of @rc/save: envelope, binary container, compression port, storage
// port with its adapters, rotation, file export and import, migrations, and the browser
// storage wrappers. Everything returns typed results (result.ts).
export { SAVE_FAILURE_KINDS, SAVE_FAILURE_REASONS, fail, ok } from "./result";
export type { SaveFailure, SaveFailureKind, SaveFailureReason, SaveResult, SaveSuccess } from "./result";
export { hashBytes } from "./hash";
export { DEFAULT_CONTAINER_LIMITS, SECTION_TYPES, packContainer, unpackContainer } from "./container";
export type { Container, ContainerLimits, JsonObject, JsonValue, Section, SectionInput, SectionType } from "./container";
export { decodeDoc, encodeDoc } from "./doc-codec";
export type { DecodedDoc } from "./doc-codec";
export { PAYLOAD_ENCODINGS, detectCompression } from "./compression";
export type { Compression, CompressionScope, PayloadEncoding } from "./compression";
export { DEFAULT_SAVE_LIMITS, MAX_SAVE_NAME_LENGTH, SAVE_FORMAT, SLOT_KINDS, headerOf, openEnvelope, readEnvelopeHeader, sealEnvelope } from "./envelope";
export type {
  EnvelopeHeader, EnvelopeOptions, OpenedSave, SaveCalendar, SaveEnvelope, SaveLimits, SaveStamp, SlotKind,
} from "./envelope";
export { SAVE_FILE_EXTENSION, SAVE_FILE_MIME, envelopeToFile, fileToEnvelope, saveFileBlob } from "./file";
export type { SaveFileOptions } from "./file";
export { createDevMark, openForTools, refuseDevSave } from "./dev-mark";
export type { DevMark } from "./dev-mark";
export { SAVE_NEXT_STEPS, explainFailure } from "./explain";
export type { FailureText, SaveActivity, SaveNextStep } from "./explain";
export {
  CRASH_ACTIONS, CRASH_CODES, CRASH_FREE, REPORT_COMMANDS, REPORT_FILE_EXTENSION, REPORT_FILE_MIME, crashActions, crashCodeOf, crashNext,
  crashReport, crashReportFile, mayRun, maySave,
} from "./crash";
export type { CrashAction, CrashCode, CrashEvent, CrashFacts, CrashState } from "./crash";
export { RETIRED_GOODS, dropRetiredGoods } from "./retired-goods";
export type { DroppedStock, WithoutRetiredGoods } from "./retired-goods";
export { SAVE_MIGRATIONS, saveMigrations } from "./migrations/index";
export { createMigrationRegistry } from "./migrations/registry";
export type { MigrationRegistry, SaveMigration } from "./migrations/registry";
export {
  SLOT_STATUSES, emptyIndex, findSlot, indexAfterDelete, indexAfterMark, indexAfterWrite, isSlotId, olderSlots, readStoredIndex, rebuildIndex,
} from "./storage";
export type { SaveIndex, SaveStorage, SlotInfo, SlotStatus, StoredSave, WriteMode } from "./storage";
export { createMemoryStorage } from "./storage-memory";
export type { MemorySaveStorage, MemoryStorageOptions } from "./storage-memory";
export { SAVE_DATABASE_NAME, createIndexedDbStorage, failureOfStorageError } from "./storage-indexeddb";
export type { IndexedDbStorageOptions } from "./storage-indexeddb";
export { INDEX_FILE, SETTINGS_FILE, createFileStorage, fileNameOfSlot, slotOfFileName } from "./storage-files";
export type { FolderAnswer, FolderProblem, SaveFolder } from "./storage-files";
export { AUTOSAVE_RING_SIZE, chooseRingSlot, ringSlots } from "./rotation";
export type { RingSpec, RotationChoice } from "./rotation";
export { MissionFilesError, createSaveService } from "./service";
export type {
  AutosaveOptions, AutosaveReport, DamagedSave, ExportedSave, ImportOptions, ImportReport, LoadOrOffer, LoadedSave, Revive, RingLoad, SaveOptions, SaveService,
  SaveServiceOptions,
} from "./service";
export { estimateStorage, headroomFor, isPersisted, platformStorageManager, requestPersistence } from "./browser-storage";
export type { StorageEstimateReport, StorageManagerLike } from "./browser-storage";
