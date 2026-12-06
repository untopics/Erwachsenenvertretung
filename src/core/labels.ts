// Built-in German labels; the parents can rename them (see options.ts).
export const PURPOSES: Record<string, string> = {
  doctor: "Arzt / Psychiater",
  therapy: "Therapie",
  hospital: "Krankenhaus",
  pharmacy: "Apotheke",
  authority: "Behörde / Gericht",
  day_structure: "Werkstätte / Tagesstruktur",
  leisure: "Freizeit / soziale Kontakte",
  shopping: "Einkauf für sie",
  housing: "Wohnen",
  other: "Sonstiges",
};

export const EXPENSE_CATEGORIES: Record<string, string> = {
  medical_treatment: "Ärztliche Behandlung",
  medication: "Medikamente / Rezeptgebühr",
  aids: "Hilfsmittel",
  therapy: "Therapie",
  care_facility: "Betreuung / Einrichtung",
  daily_needs: "Kleidung / täglicher Bedarf",
  housing: "Wohnen / Betriebskosten",
  insurance: "Versicherung",
  fees: "Gebühren (Gericht, Notar, Bank)",
  leisure: "Freizeit",
  travel: "Parken / Maut / Fahrschein",
  other: "Sonstiges",
};

export const EVENT_TYPES: Record<string, string> = {
  contact: "Kontakt mit der Tochter",
  matter: "Angelegenheit erledigt",
  appointment: "Termin",
  inpatient_stay: "Stationärer Aufenthalt",
  residence: "Wohnsituation (neu oder geändert)",
};

export const CONTACT_KINDS: Record<string, string> = {
  visit: "Besuch",
  call: "Telefonat",
  outing: "Ausflug",
  living_together: "Zusammenleben",
};

export const TOPICS: Record<string, string> = {
  housing: "Wohnen",
  health: "Gesundheit",
  money: "Geld",
  authorities: "Behörden",
  other: "Sonstiges",
};

// For display only: categories that are not picked in the expense form.
// Money coming in. Familienbeihilfe and Pflegegeld go to the represented
// person's account; reimbursements to whoever paid.
export const INCOME_CATEGORIES: Record<string, string> = {
  reimbursement: "Erstattung (z. B. ÖGK)",
  family_allowance: "Familienbeihilfe (erhöht)",
  care_allowance: "Pflegegeld",
  other_income: "Sonstige Einnahme",
};

export const CATEGORY_LABELS: Record<string, string> = {
  ...EXPENSE_CATEGORIES,
  ...INCOME_CATEGORIES,
  income: "Einnahme",
  transfer: "Umbuchung",
};

export const ROLES: Record<string, string> = {
  represented: "Vertretene Person",
  representative: "Erwachsenenvertreter/in",
  family: "Familie",
};

export const ACCOUNT_KINDS: Record<string, string> = {
  bank: "Bankkonto",
  cash: "Bargeld",
  card: "Karte",
  other: "Sonstiges",
};

export const DOCUMENT_TYPES: Record<string, string> = {
  court_decision: "Gerichtsbeschluss (Bestellung)",
  notice: "Bescheid",
  letter: "Brief / Schreiben",
  prescription_fee_exemption: "Rezeptgebührenbefreiung",
  disability_pass: "Behindertenpass",
  assessment: "Gutachten",
  care_allowance: "Pflegegeld-Bescheid",
  family_allowance: "Familienbeihilfe-Bescheid",
  insurance: "Versicherung",
  other: "Sonstiges",
};

export const CLAIM_STATUS: Record<string, string> = {
  draft: "Entwurf",
  submitted: "Eingereicht",
  paid: "Bezahlt",
  rejected: "Abgelehnt",
};
