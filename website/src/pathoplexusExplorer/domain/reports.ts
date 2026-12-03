import type { Place } from './geography.ts';
import type { Period } from './scope.ts';
import type { Subject } from './subject.ts';

export const REPORT_KIND = {
    location: 'location',
    virus: 'virus',
    lineage: 'lineage',
    mutations: 'mutations',
} as const;
export type ReportKind = (typeof REPORT_KIND)[keyof typeof REPORT_KIND];

export const REPORT_KINDS: readonly ReportKind[] = Object.values(REPORT_KIND);

export type ReportRef =
    | { kind: typeof REPORT_KIND.location; where: Place; period: Period }
    | { kind: typeof REPORT_KIND.virus; what: Subject; where: Place; period: Period }
    | { kind: typeof REPORT_KIND.lineage; what: Subject; where: Place; period: Period }
    | { kind: typeof REPORT_KIND.mutations; what: Subject; where: Place; query: string; period: Period };
