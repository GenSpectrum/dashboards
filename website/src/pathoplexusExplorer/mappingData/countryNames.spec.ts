import { readFileSync } from 'node:fs';

import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import { expect, test } from 'vitest';

import { DOT_LOCATIONS } from './dotLocations.ts';
import { SUBREGIONS } from './subregions.ts';
import { mapNameOf } from '../domain/countries.ts';
import { getMapGeometry, WORLD_MAP_NAME } from '../domain/mapGeometry.ts';

test('every country of a subregion is drawn on the world map as a shape or a dot', () => {
    const topology = JSON.parse(readFileSync(`public/mapData/${WORLD_MAP_NAME}.topo.json`, 'utf8')) as Topology;
    const drawn = new Set(
        feature(topology, getMapGeometry(topology, WORLD_MAP_NAME)).features.map((shape) => shape.properties.name),
    );
    const countries = Object.values(SUBREGIONS).flatMap((subregion) => subregion.countries);
    expect(
        countries.filter((country) => !drawn.has(mapNameOf(country)) && !Object.hasOwn(DOT_LOCATIONS, country)),
    ).toEqual([]);
});
