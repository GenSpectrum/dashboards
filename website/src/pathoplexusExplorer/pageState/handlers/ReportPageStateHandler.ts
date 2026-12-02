import type { PageStateHandler } from '../../../views/pageStateHandlers/PageStateHandler.ts';
import type { ReportKind } from '../../domain/reports.ts';
import { forKind, parseParams, type ReportParams } from '../reportAddress.ts';
import { addressOf, KIND_PATHS, searchOf } from '../reportKinds.ts';

export class ReportPageStateHandler implements PageStateHandler<ReportParams> {
    private readonly kind: ReportKind;

    constructor(kind: ReportKind) {
        this.kind = kind;
    }

    parsePageStateFromUrl(url: URL): ReportParams {
        return parseParams(url.searchParams);
    }

    toUrl(pageState: ReportParams): string {
        return addressOf(this.kind, searchOf(pageState));
    }

    getDefaultPageUrl(): string {
        return KIND_PATHS[this.kind];
    }

    urlForKind(kind: ReportKind, pageState: ReportParams): string {
        return addressOf(kind, searchOf(forKind(kind, pageState)));
    }
}
