export type ZoneId = 'KHU_1' | 'KHU_2';

export interface DrugColumn {
  key: string;
  shortName: string;
  fullName: string;
  route: string;
}

export interface LedgerPatientRow {
  id: string;
  stt: number;
  fullName: string;
  normalizedName: string;
  ageDisplay: string;
  roomCode: string;
  roomOrder: number;
  bedDisplay: string;
  bedNum: number;
  zone: ZoneId;
  doses: Record<string, string>;
  hours: Record<string, string>;
  rawNotes: Record<string, string[]>;
}

export interface ZoneLedger {
  zone: ZoneId;
  title: string;
  subtitle: string;
  columns: DrugColumn[];
  rows: LedgerPatientRow[];
}

export interface OrderBookDrugItem {
  columnName: string;
  shortName: string;
  unit: string;
  quantity: number;
}

export interface OrderBookPatient {
  recordCode: string;
  fullName: string;
  normalizedName: string;
  age: string;
  drugs: OrderBookDrugItem[];
  totalQty: number;
}

export interface MissingPatientRow {
  stt: number;
  recordCode: string;
  fullName: string;
  age: string;
  drugDetails: string;
  drugs: OrderBookDrugItem[];
}

export interface ParsedClinicalData {
  file1Name: string;
  file2Name: string;
  hospitalName: string;
  departmentName: string;
  reportDate: string;
  khu1: ZoneLedger;
  khu2: ZoneLedger;
  orderBookPatients: OrderBookPatient[];
  missingPatients: MissingPatientRow[];
  matchedCount: number;
  file1TotalPatients: number;
  warnings: string[];
}
