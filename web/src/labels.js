// German labels for the select values defined in pb_migrations.
export const PURPOSES = {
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

export const EXPENSE_CATEGORIES = {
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

export const EVENT_TYPES = {
  contact: "Kontakt mit der Tochter",
  matter: "Angelegenheit erledigt",
  appointment: "Termin",
  inpatient_stay: "Stationärer Aufenthalt",
};

export const CONTACT_KINDS = {
  visit: "Besuch",
  call: "Telefonat",
  outing: "Ausflug",
  living_together: "Zusammenleben",
};

export const TOPICS = {
  housing: "Wohnen",
  health: "Gesundheit",
  money: "Geld",
  authorities: "Behörden",
  other: "Sonstiges",
};

// For display only: categories that are not picked in the expense form.
export const CATEGORY_LABELS = {
  ...EXPENSE_CATEGORIES,
  income: "Einnahme",
  reimbursement: "Erstattung",
  transfer: "Umbuchung",
};
