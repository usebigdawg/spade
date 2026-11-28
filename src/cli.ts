#!/usr/bin/env node
import { config } from 'dotenv';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { createBuilder } from './index.js';

config({ quiet: true });

await yargs(hideBin(process.argv))
    .scriptName('spade')
    .command(
        'build <file>',
        'Build from a specification file',
        command =>
            command.positional('file', {
                describe: 'Specification file',
                type: 'string',
                demandOption: true,
            }),
        async args => {
            const result = await createBuilder().buildFromFile(args.file);
            console.dir(result, { depth: null });
        },
    )
    .demandCommand(1)
    .strict()
    .help()
    .parse();
