import {readFileSync} from 'node:fs';
import {planReview} from './review.mjs';
process.stdout.write(JSON.stringify(planReview(JSON.parse(readFileSync(0,'utf8')))));
