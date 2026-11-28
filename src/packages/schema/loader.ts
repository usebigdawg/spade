import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';

import { SpecificationSchema, type Specification, } from './specification.js';

export function parseSpecification(
    content: string,
): Specification {
    const document = parse(content);

    return SpecificationSchema.parse(document);
}

export async function loadSpecification(
    path: string,
): Promise<Specification> {
    const content = await readFile(path, 'utf8');

    return parseSpecification(content);
}