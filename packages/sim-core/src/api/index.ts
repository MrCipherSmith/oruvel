// The only public surface of the simulation core (SIM-M2, API-M1). Everything an adapter
// may use is exported here and re-exported by the package entry point; nothing else in
// this package may be imported from outside.
export { createSim, loadSim } from "./sim";
export type { ApplyResult, Sim, StepResult } from "./sim";
export { DEV_COMMAND_KINDS, REJECT_REASONS, isDevCommand } from "./commands";
export type {
  AnswerQuestionCommand, AnswerWareOrderCommand, Command, CommandKind, CommandReceipt, ContinueMissionCommand, DemolishAreaCommand, DevCommand, DevFastForwardCommand,
  DevFillStorageCommand, DevGrantFundsCommand, DevSetNextFloodCommand, LoggedCommand,
  SendWareOrderCommand, SetGoodPolicyCommand, SetOfferingCommand, HoldFeastCommand, SetSectorOrderCommand, SetTaxStepCommand, SetWageStepCommand, SwitchBuildingCommand, SwitchSectorCommand,
  PlaceBuildingCommand, PlaceLotsCommand, PlacePlotCommand, PlaceRectCommand, PlaceRoadCommand, RebuildCommand, RejectReason, Rejection,
  AdmitVisitorsCommand, PauseSiteCommand, SetReserveCommand, SetLeavesCommand, OpenReservesCommand, SetSiltFirstCommand, SetPlotSiltCommand, SetLodgeCommand, SetPlotCropCommand, SetRecipeCommand, AnswerGuestsCommand, AnswerRequestCommand, SendRequestCommand, OpenRouteCommand, SetTradePolicyCommand, LetVisitorsBuyCommand, RaiseFamiliesCommand, NameFirstChildCommand, TradeWithVisitorsCommand, TurnBuildingCommand, UndoLastPlacementCommand,
} from "./commands";
export type {
  BuildingAddedEvent, BuildingBurntEvent, BuildingRebuiltEvent, BuildingRemovedEvent, BuildingTurnedEvent, CouncilGiftEvent, CouncilQuestionAnsweredEvent, CouncilQuestionAskedEvent, CouncilQuestionMetEvent, CouncilQuestionMissedEvent, DevCommandUsedEvent, FireOutEvent,
  FireRiskMarkedEvent, WearMarkedEvent, BuildingCollapsedEvent, HouseSickEvent, HouseWellEvent, TownHealthEvent, TownDiscontentEvent, FireStartedEvent, FloodChangedEvent, FamilyWaveAnnouncedEvent, FamilyWaveCameEvent, FloodForecastEvent, GoalChangedEvent, GoodsStoredEvent,
  HouseAbandonedEvent, HouseTierChangedEvent, KnotChangedEvent, MissionContinuedEvent, MissionWonEvent, MonthSettledEvent, PlotChangedEvent, PlotHarvestedEvent, ReckoningHeldEvent, ReckoningNoticeEvent, KeeperArrivedEvent, FeastSetEvent, FeastSetOutEvent, FeastHeldEvent,
  ResidentsChangedEvent, RoadsChangedEvent, SimEvent, SimEventKind, StoresFullEvent, TownFewEvent, TownLostEvent, TownWantEvent, VisitorsAdmittedEvent, VisitorsArrivedEvent, VisitorsBuyEvent, VisitorsJoinedEvent, VisitorsLeftEvent, VisitorsTradedEvent, FamiliesBeganEvent, ChildBornEvent, FirstChildEvent, YoungSettledEvent, YoungGoneEvent, FamiliesYearEvent, WareOrderAnsweredEvent, WareOrderAskedEvent, WareOrderClosedEvent, WareOrderSentEvent, FieldsWaitEvent, HandsFreeEvent, LowYearEvent, ThinPairEvent, MonumentStageDoneEvent, WalkerDespawnedEvent, WalkerSpawnedEvent,
  RequestAnsweredEvent, RequestAskedEvent, RequestBrokenEvent, RequestForetoldEvent, RequestKeptEvent, RequestSentEvent, ValleyShareEvent,
  RouteArrivedEvent, RouteMissedEvent, RouteOpenedEvent, RouteTradedEvent, RoutesClosingEvent, PriceForetoldEvent, PriceChangedEvent, TradeLine, TradePolicySetEvent,
} from "./events";
export type {
  BuildingsView, CartBlockAnswer, InputBlockAnswer, OutputBlockAnswer, SupplyBlockAnswer, CitySummary, CouncilQuestionAnswer, CouncilStepAnswer, DemolishAnswer, FloodView, GoalAnswer, GridView, HouseAnswer, LedgerAnswer, LedgerLineAnswer,
  MissionView, PlacementAnswer, ReadonlyIntArray, RebuildAnswer, RoadStepAnswer, RouteAnswer, SimView, StartParameters, TroubleView, WalkersView,
} from "./view";
export type {
  FamilyWaveAnswer, GoodFlowAnswer, GoodPolicyAnswer, GroveAnswer, KnotAnswer, LabourAnswer, MonthMoneyAnswer, ProducerAnswer, ProducerIdle, ProducerStock, RiseHold,
  SectorAnswer, StampAnswer, StrandAnswer, TierTaxAnswer, TreasuryAnswer, WareOrderAnswer, WareOrderGood,
} from "./town";
export type { RequestAnswer, ShareAnswer, WordAnswer } from "./valley";
export type { TradeAnswer, TradeGoodAnswer, TradePolicyAnswer, TradeRouteAnswer } from "./trade";
export { TRADE_POLICIES } from "../systems/trade/trade-state";
export type { TradePolicy } from "../systems/trade/trade-state";
export { CARE_KINDS } from "./care";
export type { CareAnswer, CareKind, CareYear, CoverAnswer, HealthAnswer } from "./care";
export type { RubbleCause } from "../systems/risk/rubble";
export type { GiftAnswer, GuestChoiceAnswer, GuestsAnswer, PeopleAnswer, SaplingAnswer } from "./guests";
export type { AgesAnswer, FamiliesAnswer, FamilyYear, HouseFamilyAnswer } from "./families";
export type { BirthHold } from "../systems/families/months";
export { FEAST_STAGES, OFFERING_WAITS } from "./keepers";
export type { BoonAnswer, DayAnswer, FeastAnswer, FeastStage, KeeperAnswer, OfferingAnswer, OfferingWait, TendedAnswer, YesAnswer } from "./keepers";
export { SITE_HOLDS } from "./works";
export type { CrewAnswer, CropAnswer, GatheringAnswer, LeavesAnswer, LodgeAnswer, ReserveAnswer, ReservesAnswer, SpreadAnswer, SiteAnswer, SiteHold, SiteMaterial, SiteStage, WorksView } from "./works";
export type { CallerAnswer, TreatAnswer, VisitorsAnswer } from "./visitors";
// What a deal with a visiting caravan comes to: the page asks the same function as the command.
export { quoteDeal } from "../systems/mission/deal";
export type { DealLimit, DealProblem, DealQuote, DealRow, DealSellRow, OfferBuy, OfferSell, VisitorOffer } from "../systems/mission/deal";
export { WARE_KINDS } from "../systems/mission/visitor-state";
export type { WareKind } from "../systems/mission/visitor-state";
export type { KnotHold } from "../systems/mission/knots";
export type { HallState } from "../systems/economy/month";
// Rule vocabulary the interface shows: what a building reports, what a house can lack, what
// a walker is doing (the walker column `state`) and what a plot is doing (the building column `state`).
export { BUILDING_REPORTS, PLACEMENT_WARNINGS, PLOT_CUT, PLOT_IDLE, PLOT_SOWN } from "../systems/city/rules";
export type { BuildingReport, PlacementWarning, ReachRect } from "../systems/city/rules";
export { CART_BLOCKS, INPUT_BLOCKS, OUTPUT_BLOCKS, SUPPLY_BLOCKS } from "../systems/goods/supply";
export type { CartBlockReason, InputBlockReason, OutputBlockReason, RoadGapAnswer, SupplyBlockReason } from "../systems/goods/supply";
export { RUIN_NONE, RUIN_REBUILT, RUIN_RUBBLE } from "../entities/buildings";
// The ledger's lines (text keys), the goal vocabulary and the states of a mission.
// Why the Council sends rings and how the purse stands (text keys).
export { COUNCIL_GIFT_REASONS, FUNDS_STATES, GOAL_KINDS, LEDGER_LINES, MISSION_STATUSES } from "../systems/mission/mission";
export { STEP_KINDS } from "../systems/mission/steps";
export type { StepKind } from "../systems/mission/steps";
export { QUESTION_KINDS } from "../systems/mission/question";
export type { QuestionKind } from "../systems/mission/question";
export { ANNAL_FIELDS } from "../systems/mission/annals";
export type { AnnalField, AnnalMonth, LeaveCause } from "../systems/mission/annals";
export { TOWN_STAGES } from "../systems/mission/trouble";
export type { TownStage, TownWant } from "../systems/mission/trouble";
export type { CouncilGiftReason, FundsState, GoalKind, LedgerLine, MissionStatus } from "../systems/mission/mission";
export { ARRIVAL_HOLDS } from "../systems/housing/arrivals";
export type { ArrivalHold, ArrivalsAnswer } from "../systems/housing/arrivals";
export { HOUSE_NEEDS } from "../systems/housing/housing";
export type { HouseNeed, NeedLine } from "../systems/housing/housing";
export type { PlotForecast, PlotGroundAnswer } from "../systems/farm/farm";
export type { PatrolAnswer, PatrolBlock, RoundHouse } from "../systems/walkers/round";
export {
  WALKER_BUY, WALKER_BUY_BACK, WALKER_CART, WALKER_CART_BACK, WALKER_CREW, WALKER_CREW_BACK, WALKER_FEAST, WALKER_FEAST_BACK, WALKER_FETCH, WALKER_HAUL, WALKER_LEAVE, WALKER_MIGRATE, WALKER_PATROL,
  WALKER_PART, WALKER_RETURN, WALKER_SAIL, WALKER_SAIL_OUT, WALKER_STAND, WALKER_TASKS, WALKER_VISIT, WALKER_WORK,
} from "../systems/walkers/tasks";
// The path of a road drag: the L from tile A to tile B, with the bend at either corner (FR-ROAD-01).
export { roadDragPath } from "../systems/build/drag";
export { ROUTE_FAIL_REASONS } from "../routing/route";
export type { RouteFailReason } from "../routing/route";
// Shapes the core expects from content until the content package carries them (see the
// join notes in systems/flood/params.ts and systems/desirability/desirability.ts).
export type { FloodCurvePoint, FloodParams, FloodStrengthDef, MissionFloodParams } from "../systems/flood/params";
export type { DesirabilityStamp } from "../systems/desirability/desirability";
export { REPLAY_PROBLEMS, recordReplay, runReplay } from "./replay";
export type {
  ReplayCheckpoint, ReplayCheckpointResult, ReplayDoc, ReplayProblem, ReplayResult,
} from "./replay";
export { SAVE_VERSION } from "../serialize/savedoc";
export type { ArrayTable, SaveDoc } from "../serialize/savedoc";
export type { CalendarDate } from "../kernel/calendar";
export type { IntArray } from "../kernel/hash";
export { LOAD_ERROR_CODES, SimInvariantError, SimLoadError } from "../kernel/errors";
export type { LoadErrorCode } from "../kernel/errors";
