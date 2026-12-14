/**
 * Open positions (demo). Texts are in the language files under jobs.list.<id> (title, summary, task1–3, req1–3);
 * here only what is not text. To add a position: add an entry here and its texts to ru/en/hy.json.
 */
export type Dept = 'business' | 'dev' | 'design' | 'data' | 'support';
export type Place = 'moscow' | 'yerevan' | 'remote';

export interface Job {
  id: string;
  dept: Dept;
  places: Place[];
  /** Monthly salary range, ₽, before tax. */
  salary: [number, number];
  hot?: boolean;
}

export const JOBS: Job[] = [
  { id: 'marketplace-manager', dept: 'business', places: ['moscow', 'remote'], salary: [150_000, 220_000], hot: true },
  { id: 'seller-success', dept: 'business', places: ['moscow', 'yerevan'], salary: [120_000, 180_000] },
  { id: 'frontend', dept: 'dev', places: ['remote', 'yerevan'], salary: [250_000, 350_000], hot: true },
  { id: 'backend', dept: 'dev', places: ['remote', 'yerevan'], salary: [280_000, 380_000] },
  { id: 'designer', dept: 'design', places: ['moscow', 'remote'], salary: [200_000, 280_000] },
  { id: 'analyst', dept: 'data', places: ['remote'], salary: [180_000, 260_000] },
  { id: 'support', dept: 'support', places: ['yerevan', 'remote'], salary: [70_000, 100_000] },
];

export const DEPTS: Dept[] = ['business', 'dev', 'design', 'data', 'support'];
