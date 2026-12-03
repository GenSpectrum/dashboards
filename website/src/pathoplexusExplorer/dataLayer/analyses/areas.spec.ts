import { describe, expect, test } from 'vitest';

import { mapFigures } from './areas.ts';

const place = (country: string | null, admin1: string | null, n: number) => ({
    geoLocCountry: country,
    geoLocAdmin1: admin1,
    n,
});

describe('the world map', () => {
    const drawn = new Set(['Democratic Republic of the Congo', 'Vietnam', 'USA']);

    test('counts each country under its name on the map, historical names included', () => {
        const figures = mapFigures(
            [place('Zaire', null, 2), place('Democratic Republic of the Congo', null, 3), place('Viet Nam', null, 4)],
            undefined,
            drawn,
        );
        expect([...figures.counts]).toEqual([
            ['Democratic Republic of the Congo', 5],
            ['Vietnam', 4],
        ]);
        expect(figures.unshown).toBe(0);
        expect(figures.total).toBe(9);
    });

    test('draws a small place that the map has no area for as a dot', () => {
        const figures = mapFigures([place('Singapore', null, 2)], undefined, drawn);
        expect(figures.dots.map((dot) => dot.name)).toEqual(['Singapore']);
        expect(figures.unshown).toBe(0);
    });

    test('cannot show sequences without a recorded place, or in a place that it does not draw', () => {
        const figures = mapFigures(
            [place(null, null, 1), place('unknown', null, 2), place('Pacific Ocean', null, 4), place('USA', null, 8)],
            undefined,
            drawn,
        );
        expect(figures.unshown).toBe(7);
        expect(figures.total).toBe(15);
    });
});

describe("the map of a country's provinces and states", () => {
    const drawn = new Set(['Guangdong', 'Yunnan']);

    test('counts each recorded province under the area it names, titles and spelling aside', () => {
        const figures = mapFigures(
            [place('China', 'Guangdong Province', 2), place('China', 'guangdong', 3), place('China', 'Yunnan', 1)],
            'China',
            drawn,
        );
        expect([...figures.counts]).toEqual([
            ['Guangdong', 5],
            ['Yunnan', 1],
        ]);
        expect(figures.dots).toEqual([]);
    });

    test('cannot show sequences without a province, or with one that it does not draw', () => {
        const figures = mapFigures(
            [place('China', null, 1), place('China', 'Atlantis', 2), place('China', 'Yunnan', 4)],
            'China',
            drawn,
        );
        expect(figures.unshown).toBe(3);
        expect(figures.total).toBe(7);
    });
});
