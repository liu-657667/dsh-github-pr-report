#!/usr/bin/env node
import { report } from './report.js';
try {
  console.log(await report(process.argv[2] ?? ''));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
