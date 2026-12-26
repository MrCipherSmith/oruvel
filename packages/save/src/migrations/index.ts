// The released save migrations, oldest first. A change of SaveDoc shape adds one file
// `vN_to_vN+1.ts` here and one entry to this list. Released steps are never edited.
import { SAVE_VERSION } from "@rc/sim-core";
import { createMigrationRegistry } from "./registry";
import type { MigrationRegistry, SaveMigration } from "./registry";
import { v1ToV2 } from "./v1_to_v2";
import { v2ToV3 } from "./v2_to_v3";
import { v3ToV4 } from "./v3_to_v4";
import { v4ToV5 } from "./v4_to_v5";
import { v5ToV6 } from "./v5_to_v6";
import { v6ToV7 } from "./v6_to_v7";
import { v7ToV8 } from "./v7_to_v8";
import { v8ToV9 } from "./v8_to_v9";
import { v9ToV10 } from "./v9_to_v10";
import { v10ToV11 } from "./v10_to_v11";
import { v11ToV12 } from "./v11_to_v12";
import { v12ToV13 } from "./v12_to_v13";
import { v13ToV14 } from "./v13_to_v14";
import { v14ToV15 } from "./v14_to_v15";
import { v15ToV16 } from "./v15_to_v16";
import { v16ToV17 } from "./v16_to_v17";
import { v17ToV18 } from "./v17_to_v18";
import { v18ToV19 } from "./v18_to_v19";
import { v19ToV20 } from "./v19_to_v20";
import { v20ToV21 } from "./v20_to_v21";

export const SAVE_MIGRATIONS: readonly SaveMigration[] = [v1ToV2, v2ToV3, v3ToV4, v4ToV5, v5ToV6, v6ToV7, v7ToV8, v8ToV9, v9ToV10, v10ToV11, v11ToV12, v12ToV13, v13ToV14, v14ToV15, v15ToV16, v16ToV17, v17ToV18, v18ToV19, v19ToV20, v20ToV21];

/** The registry of this build: reads every version the chain reaches, writes SAVE_VERSION. */
export const saveMigrations: MigrationRegistry = createMigrationRegistry(SAVE_VERSION, SAVE_MIGRATIONS);
