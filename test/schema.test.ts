import { describe, expect, it } from 'vitest';
import { parseSpecification } from '../src/packages/schema/index.js';

describe('parseSpecification', () => {
    it('applies defaults to a minimal specification', () => {
        const spec = parseSpecification('version: 1\nname: dev\nprovider: boat\n');

        expect(spec).toEqual({
            version: 1,
            name: 'dev',
            provider: 'boat',
            languages: {},
            services: {},
            tools: {},
            packages: [],
            env: {},
            build: [],
            test: [],
        });
    });

    it('converts numeric versions to strings', () => {
        const spec = parseSpecification(
            'version: 1\nname: dev\nprovider: boat\nos: { distribution: ubuntu, version: 24.04 }\nlanguages: { node: { version: 22 } }\n',
        );

        expect(spec.os?.version).toBe('24.04');
        expect(spec.languages.node?.version).toBe('22');
    });

    it('reads a component with no value as empty config', () => {
        const spec = parseSpecification(
            'version: 1\nname: dev\nprovider: boat\nservices:\n  redis:\ntools:\n  gh:\n',
        );

        expect(spec.services).toEqual({ redis: {} });
        expect(spec.tools).toEqual({ gh: {} });
    });

    it('rejects unknown top-level keys', () => {
        expect(() =>
            parseSpecification('version: 1\nname: dev\nprovider: boat\nfoo: bar\n'),
        ).toThrow();
    });

    it('rejects an unsupported specification version', () => {
        expect(() => parseSpecification('version: 2\nname: dev\nprovider: boat\n')).toThrow();
    });

    it('rejects a build step that has both run and copy', () => {
        expect(() =>
            parseSpecification(
                'version: 1\nname: dev\nprovider: boat\nbuild:\n  - run: ls\n    copy: { source: a, destination: b }\n',
            ),
        ).toThrow();
    });
});
