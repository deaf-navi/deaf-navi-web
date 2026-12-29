import {readFileSync} from 'node:fs';
import {decide} from '../../src/lib/world-auto.mjs';
process.stdout.write(JSON.stringify(decide(JSON.parse(readFileSync(0,'utf8')))));
