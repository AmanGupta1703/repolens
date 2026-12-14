#!/usr/bin/env node
import { CommanderError } from 'commander';
import { main } from './command.js';
import { errorMessage } from './core/util.js';
import { clean } from './output/presentation.js';

process.stdout.on('error', (error) => {
  if (error.code === 'EPIPE') process.exit(0);
  throw error;
});

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  if (error instanceof CommanderError) process.exitCode = error.exitCode;
  else {
    process.stderr.write('RepoLens  ' + clean(errorMessage(error)) + '\n');
    process.exitCode = 1;
  }
}
