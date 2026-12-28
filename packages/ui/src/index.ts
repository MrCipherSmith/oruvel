// Package entry point: the public API of the interface and nothing else.
export type {
  BuildCategoryId, BuildCategorySample, BuildEntrySample, BuildListSample, BuildingInspector, ClearingKindSample, ClearingSample, ConfirmSample, DoneFigure, DraftSample,
  FoodCellSample, ForecastSample, FireRiskSample, GoalSample, HintSample, HouseFamilySample, HouseInspector, InspectorActionId, InspectorData, InspectorSlot, MissionDoneSample, MoodSample, NeedLine, PeopleSample, PurseSample,
  PlotInspector, ReasonLine, RebuildSample, RefusalSample, RiverSample, SampleGap, SelectionRef, ShowMeTarget, SpeedStep,
  TileInspector, ToolChoice, ToolSample, UiBridge, UiSample, UndoSample, UnmetRequirement, VictorySample, WalkerInspector,
} from "./bridge";
export { BUILD_CATEGORIES } from "./bridge";
export { mountUi } from "./mount";
export type { UiHandle, UiOptions } from "./mount";
export { UI_SCALES } from "./store";
export type { UiScale } from "./store";
export { lensRequest } from "./store";
export { connectTapHint } from "./actions";
// --- the town that pays its own way (D_m2_panels): begin ---
export { COUNCIL_PAGES } from "./town";
export type {
  CouncilPage, CrownSample, GoodRoomSample, HandsSample, KnotSample, KnotState, MakingSample, OrderSample, OrderShare, OrderWareSample, SectorSample, StoreLimitRow, StoreLimitsSample, StoreSample, StrandSample, SwitchSample,
  CareSample, CareYearRow, CoverSample, HealthPartSample, TaxStepSample, TownSample, TreasurySample, WageStepSample, WaveSample,
  AdviceSample, FamiliesSample, FoodOutlookSample, GoalHoldSample, GoodRowSample, MoodReasonSample, StoresSample, TownOverviewSample, TownYearRow,
} from "./town";
export type { CrewSample, CropSample, GatheringSample, LodgeSample, PlaceSample, RecipeSample, ReserveSample, ReservesSample, SeasonSample, SpreadSample, SiteMaterialSample, SiteSample, SiteStageSample } from "./works";
export type { GreatFeastSample, KeeperBoonSample, KeeperFeastedSample, KeeperOfferedSample, KeeperOutcome, KeeperSample, KeepersSample, KeeperTendedSample, ShrineSample } from "./keepers";
export type { OpenRequestSample, PartnerGoodSample, PartnerSample, RequestsSample, TradeGoodSample, TradeRule, TradeSample } from "./trade";
// --- the town that pays its own way: end ---
export { createFormatter, PLURAL_CATEGORIES } from "./text/format";
export type { Formatter, NumberStyle, TextParam, TextParams } from "./text/format";
export { pseudoLongCatalogue, pseudoLongText } from "./text/pseudoLong";
export { LANGUAGES, addTexts, language, num, setCatalogueOverride, setLanguage, t, takeMissingKeys, tp } from "./text/runtime";
export type { Language } from "./text/runtime";
export type {
  ContinueSave, FrontBridge, FrontScreenName, FrontState, OfferedMission, SaveCity, SaveCondition, SaveEntry, SaveKind,
} from "./front";
export { SAVE_KINDS } from "./front";
export { mountFront } from "./mountFront";
export { mountTitlePicture } from "./components/title/titlePicture";
export type { PictureScene, TitlePicture, TitlePictureOptions } from "./components/title/titlePicture";
export type { PictureAsked } from "./components/title/pictureSetting";
export type { FrontHandle, FrontOptions } from "./mountFront";
// --- a lost town: its last evening and its last screen (D_town_lost): begin ---
export { mountLostTown } from "./mountLostTown";
export type { LostTownOptions } from "./mountLostTown";
export { playLastEvening } from "./components/lost/lastEvening";
export type { EveningLamp, LastEvening, LastEveningOptions } from "./components/lost/lastEvening";
export type { LostMoment, LostTown } from "./lostTown";
// --- a lost town: end ---
export { SavesScreen } from "./components/SavesScreen";
export type { SavesScreenProps } from "./components/SavesScreen";
export { TitleScreen } from "./components/TitleScreen";
export type { TitleScreenProps } from "./components/TitleScreen";
// --- guidance (the Herald, the guide, the mission letter, house needs): begin ---
export { connectGuidance } from "./guidance";
export type {
  GuidanceBridge, GuidanceSample, GuideSample, GuideStep, HeraldLine, HeraldSample, HeraldSeverity, HouseNeedLine, HouseNeedsSample,
  LetterGoal, LetterSample, PlaceLabelSample, QuestionSample, SignLabelSample, SignLine, SignNote, TownLackLine, TownLetterSample,
} from "./guidance";
export type { GuestChoiceSample, GuestsSample } from "./guests";
export type { VisitorsSample } from "./shop";
// --- guidance: end ---
// --- voice (the strip of the herald's words, "listen" of a letter, the voice setting): begin ---
export { connectVoice } from "./voice";
export type { VoiceBridge, VoiceLetterSnapshot, VoiceLineSnapshot, VoicePanel, VoiceSnapshot } from "./voice";
// --- voice: end ---
export { connectMusic } from "./music";
export type { MusicBridge, MusicSnapshot } from "./music";
// --- the Almanac (the reference book and its "how it works" links): begin ---
export { connectValleyMap } from "./valleyMap";
export type { MapPlaceSample, MapPoint, ValleyMapBridge, ValleyMapSample } from "./valleyMap";
export { BOOK_TOPICS, connectRefBook, KEEPER_BOOK_TOPICS } from "./refbook";
export type { BookEntry, BookFigure, BookLine, BookSample, BookSection, BookTopic, RefBookBridge } from "./refbook";
// --- the Almanac: end ---
// --- map scroll (the menu's row for what scrolling over the map does): begin ---
export { connectMapScroll } from "./mapScroll";
export type { MapScrollBridge, MapScrollChoice } from "./mapScroll";
// --- map scroll: end ---
// --- controls on a computer (the menu's page of controls, the overview of the valley and the map's layers): begin ---
export { connectControls } from "./controls";
export type { ControlsBridge, ControlsSnapshot, KeyRow, MapPaceChoice } from "./controls";
export { connectOverview } from "./overview";
export type { ChainSample, LayerSample, LayerStep, OverviewBridge, OverviewFrame, OverviewSample } from "./overview";
// --- controls on a computer: end ---
// --- the settings (one sheet for the menu and the title): begin ---
export { calmPicture } from "./calm";
export { connectSettings, PICTURE_PRESETS } from "./settings";
export type { HintsSetting, HomeScreenWay, KeptData, PicturePreset, ResettablePage, SettingsBridge, SettingsPageName, SettingsSnapshot } from "./settings";
// --- the settings: end ---
export { connectGameMenu } from "./gameMenu";
export { connectNewVersion, type NewVersionBridge, type NewVersionState } from "./newVersion";
export type { GameMenuBridge, GameMenuPage, GameMenuState, SaveNoticeSample } from "./gameMenu";
