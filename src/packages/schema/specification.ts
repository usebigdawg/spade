import { z } from 'zod';

export const VersionSchema = z.union([z.string(), z.number()]).transform(String);

export const ComponentSchema = z
    .object({
        version: VersionSchema.optional(),
    })
    .catchall(z.unknown());

/** A component with no value (`redis:`) means a component with no config. */
export const ComponentEntrySchema = z.preprocess(value => value ?? {}, ComponentSchema);

export const RunStepSchema = z
    .object({
        run: z.string().min(1),
    })
    .strict();

export const CopyStepSchema = z
    .object({
        copy: z
            .object({
                source: z.string().min(1),
                destination: z.string().min(1),
            })
            .strict(),
    })
    .strict();

export const BuildStepSchema = z.union([RunStepSchema, CopyStepSchema]);

export const SpecificationSchema = z
    .object({
        version: z.literal(1),
        name: z.string().min(1),
        provider: z.string().min(1),
        os: z
            .object({
                distribution: z.string(),
                version: VersionSchema,
            })
            .strict()
            .optional(),
        languages: z.record(z.string(), ComponentEntrySchema).default({}),
        services: z.record(z.string(), ComponentEntrySchema).default({}),
        tools: z.record(z.string(), ComponentEntrySchema).default({}),
        packages: z.array(z.string()).default([]),
        env: z.record(z.string(), z.string()).default({}),
        workdir: z.string().optional(),
        build: z.array(BuildStepSchema).default([]),
        test: z.array(RunStepSchema).default([]),
    })
    .strict();

export type Specification = z.infer<typeof SpecificationSchema>;
export type SpecificationInput = z.input<typeof SpecificationSchema>;
export type ComponentConfig = z.infer<typeof ComponentSchema>;
export type BuildStep = z.infer<typeof BuildStepSchema>;
