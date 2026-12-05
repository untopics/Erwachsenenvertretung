/// <reference path="../pb_data/types.d.ts" />

// 2026 values from the "Rules table" section of the app plan.
// Public legal amounts only; no personal data belongs here.
// When a value changes, add a new row with a later valid_from and set
// valid_to on the old one, never overwrite a past year. Rows without
// valid_to stay in force until a newer row replaces them.

const ROWS_2026 = [
  ["km_rate_car", "Amtliches Kilometergeld Pkw", 0.5, "EUR/km"],
  ["oegk_trip_20_50", "ÖGK Fahrtkosten 20–50 km (einfach)", 7.2, "EUR/Fahrt"],
  ["oegk_trip_20_50_escort", "ÖGK Fahrtkosten 20–50 km mit Begleitung", 10.8, "EUR/Fahrt"],
  ["oegk_km_above_50", "ÖGK Fahrtkosten über 50 km", 0.13, "EUR/km"],
  ["oegk_km_above_50_escort", "ÖGK Fahrtkosten über 50 km mit Begleitung", 0.22, "EUR/km"],
  ["oegk_private_car_factor", "ÖGK Krankentransport im Privat-Pkw (Anteil am Kilometergeld)", 0.5, "Faktor"],
  ["tax_flat_rate_increased_fb", "aG-Pauschale bei erhöhter Familienbeihilfe (minus Pflegegeld)", 262, "EUR/Monat"],
  ["care_allowance_level_5", "Pflegegeld Stufe 5", 1206.9, "EUR/Monat"],
  ["pocket_money_share_level_3", "Taschengeld in Landeseinrichtung (Anteil Pflegegeld Stufe 3)", 0.1, "Faktor"],
  ["kfz_allowance", "Kfz-Freibetrag", 190, "EUR/Monat"],
  ["increased_family_allowance", "Erhöhungsbetrag Familienbeihilfe", 189.2, "EUR/Monat"],
  ["court_approval_threshold", "Gerichtliche Genehmigung für Zahlungen über", 10000, "EUR"],
];

migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId("rules");
    for (const [key, label, value, unit] of ROWS_2026) {
      const record = new Record(collection);
      record.set("key", key);
      record.set("label", label);
      record.set("value", value);
      record.set("unit", unit);
      record.set("valid_from", "2026-01-01 00:00:00.000Z");
      record.set("notes", "Quelle: Abschnitt Sources im App-Plan");
      app.save(record);
    }
  },
  (app) => {
    for (const [key] of ROWS_2026) {
      const record = app.findFirstRecordByFilter(
        "rules",
        "key = {:key} && valid_from = '2026-01-01 00:00:00.000Z'",
        { key },
      );
      app.delete(record);
    }
  },
);
