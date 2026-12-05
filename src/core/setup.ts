// Household configuration shared by every device through the setup QR.

import { generateDataKey, openWithPin, sealWithPin } from "./crypto";
import { randomId } from "./encoding";
import type { S3Config } from "./objectStore";

export interface HouseholdConfig extends S3Config {
  v: 1;
  household: string;
  dataKey: string;
}

export function newHousehold(s3: S3Config): HouseholdConfig {
  return { v: 1, household: randomId(9), dataKey: generateDataKey(), ...s3 };
}

export function validatePin(pin: string): string | null {
  if (!/^\d{6,}$/.test(pin)) return "Die PIN muss mindestens 6 Ziffern haben.";
  return null;
}

export async function setupCode(cfg: HouseholdConfig, pin: string, iterations?: number): Promise<string> {
  return sealWithPin(JSON.stringify(cfg), pin, iterations);
}

export async function readSetupCode(code: string, pin: string): Promise<HouseholdConfig> {
  const cfg = JSON.parse(await openWithPin(code, pin)) as HouseholdConfig;
  if (cfg.v !== 1 || !cfg.bucket || !cfg.dataKey || !cfg.household) {
    throw new Error("Setup-Code unvollständig.");
  }
  return cfg;
}
