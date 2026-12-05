// Amounts and thresholds, versioned by validity period (values from the
// "Rules table" section of the app plan). Public legal values only.
// When a value changes, add a row with a later validFrom; never edit a
// past year's row.

export interface Rule {
  key: string;
  label: string;
  value: number;
  unit: string;
  validFrom: string; // YYYY-MM-DD
  validTo?: string;
}

export const RULES: Rule[] = [
  { key: "km_rate_car", label: "Amtliches Kilometergeld Pkw", value: 0.5, unit: "€/km", validFrom: "2026-01-01" },
  { key: "oegk_trip_20_50", label: "ÖGK Fahrtkosten 20–50 km (einfache Strecke)", value: 7.2, unit: "€/Fahrt", validFrom: "2026-01-01" },
  { key: "oegk_trip_20_50_escort", label: "ÖGK Fahrtkosten 20–50 km mit Begleitung", value: 10.8, unit: "€/Fahrt", validFrom: "2026-01-01" },
  { key: "oegk_km_above_50", label: "ÖGK Fahrtkosten über 50 km", value: 0.13, unit: "€/km", validFrom: "2026-01-01" },
  { key: "oegk_km_above_50_escort", label: "ÖGK Fahrtkosten über 50 km mit Begleitung", value: 0.22, unit: "€/km", validFrom: "2026-01-01" },
  { key: "tax_flat_rate_increased_fb", label: "Pauschale bei erhöhter Familienbeihilfe (minus Pflegegeld)", value: 262, unit: "€/Monat", validFrom: "2026-01-01" },
  { key: "care_allowance_level_5", label: "Pflegegeld Stufe 5", value: 1206.9, unit: "€/Monat", validFrom: "2026-01-01" },
  { key: "kfz_allowance", label: "Kfz-Freibetrag", value: 190, unit: "€/Monat", validFrom: "2026-01-01" },
  { key: "increased_family_allowance", label: "Erhöhungsbetrag Familienbeihilfe", value: 189.2, unit: "€/Monat", validFrom: "2026-01-01" },
  { key: "court_approval_threshold", label: "Gerichtliche Genehmigung für Zahlungen über", value: 10000, unit: "€", validFrom: "2026-01-01" },
];

/** The rule in force on a date, or the latest earlier one. */
export function ruleValue(key: string, date: string, rules: Rule[] = RULES): number | null {
  const candidates = rules
    .filter((r) => r.key === key && r.validFrom <= date && (!r.validTo || r.validTo >= date))
    .sort((a, b) => (a.validFrom < b.validFrom ? 1 : -1));
  return candidates[0]?.value ?? null;
}
