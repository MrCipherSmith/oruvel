// Public entry point of @rc/map-tools: the map format and its codec (M1-08), the seeded
// generator (M1-09), the static validator (M1-10), the score sheet, the preview picture and
// the join of a frozen map with the simulation (M1-11).
// Everything exported here is pure TypeScript with no Node or DOM dependency, so the game
// can load maps with the same codec. The command-line tool lives in `src/cli/`.
export { MAP_FAILURE_REASONS, mapFail, mapOk } from "./result";
export type { MapFailure, MapFailureReason, MapResult, MapSuccess } from "./result";
export {
  DECOR, DECOR_IDS, MAP_FORMAT, MAP_JSON_FILE, MAP_LAYER_NAMES, MAP_LAYERS_FILE, MAP_SIDES, MAP_VERSION, MAX_MAP_SIDE, MIN_MAP_SIDE,
  REQUIRED_MAP_LAYERS, TERRAIN, TERRAIN_IDS, plainTopSteps, terrainIndex, toMapDoc, wildTopSteps,
} from "./model";
export type { MapData, MapLayerName, MapLayers, MapPoint, MapRect, MapSide, MapWater, TerrainId } from "./model";
export { decodeMap, encodeMap, mapHash } from "./codec";
export type { DecodeOptions, DecodedMap, EncodedMap } from "./codec";
export { contentForMap, joinMapForSim, toSimMapDoc } from "./sim-join";
export type { SimMapDoc, SimStart } from "./sim-join";
export { canonicalJson } from "./json";
export { makeRng, stageRng } from "./rng";
export type { Rng } from "./rng";
export { MapParamError, parseGeneratorParams, parseMissionMapSpec, parseScoreWeights, parseValidationRules } from "./params";
export type {
  BankParams, DecorParams, EdgePointParams, FertilityParams, FloodplainParams, GeneratorParams, MissionMapSpec, MonumentParams,
  ReliefParams, ResourceSpotParams, RiverBendParams, RiverParams, ScoreWeights, TerrainParams, ValidationRules,
} from "./params";
export { GENERATOR_STAGE_NAMES, GENERATOR_VERSION, generateMap } from "./generator/generate";
export type { GenerateOptions, GeneratedMap } from "./generator/generate";
export { analyseMap, findMonumentSite } from "./analysis";
export type { MapAnalysis, ResourceCount } from "./analysis";
export { measureGround } from "./ground";
export type { FootprintAsk, FootprintGround, GroundReport, GroundRules } from "./ground";
export { VALIDATION_CODES, validateMap } from "./validator";
export type { ValidationCode, ValidationProblem, ValidationReport } from "./validator";
export { partScores, rankSheets, scoreMap, totalScore } from "./score";
export type { PartScores, ScoreSheet } from "./score";
export { previewLegend, renderPreview } from "./preview";
export type { PreviewImage, PreviewLegendEntry } from "./preview";
