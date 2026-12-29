import { spawn } from 'node:child_process';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {createComplimentaryClient,publicItems,publicTextFingerprint,validateStoredAllowance,COMPLIMENTARY_MODEL,COMPLIMENTARY_FALLBACK_MODEL,COMPLIMENTARY_REASONING_EFFORT,COMPLIMENTARY_DAILY_TOKEN_LIMIT} from './complimentary-text-client.mjs';
import {join} from 'node:path';
import {createWorldSharingReview} from './world-sharing-review.mjs';

const textBackend=process.env.DEAFNAVI_TEXT_BACKEND||'codex';
if(!['codex','complimentary'].includes(textBackend))throw new Error('Unsupported Deaf Navi text backend');
const worldReview=createWorldSharingReview();
const complimentary=textBackend==='complimentary'?createComplimentaryClient({
  worldReview,
  key:(await readFile(process.env.DEAFNAVI_OPENAI_KEY_FILE,'utf8')).trim(),
  project:process.env.DEAFNAVI_OPENAI_PROJECT_ID,
  stateDir:process.env.DEAFNAVI_AI_STATE_DIR,
}):null;

function argValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const port = Number(argValue('--port') ?? process.env.CODEX_APP_SERVER_PORT ?? 8787);
const host = String(argValue('--host') ?? process.env.CODEX_APP_SERVER_HOST ?? '127.0.0.1').trim();
const token = String(argValue('--token') ?? process.env.CODEX_APP_SERVER_TOKEN ?? '').trim();
const requireToken = process.env.CODEX_APP_SERVER_REQUIRE_TOKEN !== '0';
const codexBin = String(process.env.CODEX_BIN ?? 'codex').trim();
const configuredModels = uniqueValues([
  ...splitList(process.env.CODEX_APP_SERVER_MODELS),
  ...splitList(process.env.CODEX_APP_SERVER_MODEL),
  ...splitList(process.env.CODEX_APP_SERVER_MODEL_FALLBACKS),
]);
// Respect the configured list; absent an override, use the CLI's configured default.
// Retired hard-coded fallback models can fail for every ChatGPT-authenticated request.
const modelCandidates = configuredModels.length ? configuredModels : [''];
const timeoutMs = Number(process.env.CODEX_APP_SERVER_EXEC_TIMEOUT_MS ?? 100_000);
const outputLimitBytes = 1024 * 1024 * 4;
const requestLimitBytes = Number(process.env.CODEX_APP_SERVER_REQUEST_LIMIT_BYTES ?? 768_000);
const maxBatchItems = Number(process.env.CODEX_APP_SERVER_MAX_BATCH_ITEMS ?? 50);
const exposeErrorDetails = process.env.CODEX_APP_SERVER_EXPOSE_ERROR_DETAILS === '1';
const allowedTypes = new Set(
  (process.env.CODEX_APP_SERVER_ALLOWED_TYPES ?? 'world_jp_post_edit')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
);

if (requireToken && !token) {
  throw new Error('CODEX_APP_SERVER_TOKEN is required when CODEX_APP_SERVER_REQUIRE_TOKEN is enabled');
}

function splitList(value) {
  return String(value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function uniqueValues(values) {
  return [...new Set(values.filter(Boolean))];
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function httpError(statusCode, message, extra = {}) {
  const error = new Error(message);
  error.statusCode = statusCode;
  Object.assign(error, extra);
  return error;
}

function authorized(req) {
  if (!token) return true;
  const auth = req.headers.authorization ?? '';
  const bearer = Array.isArray(auth) ? auth[0] : auth;
  const headerToken = req.headers['x-codex-app-token'];
  return bearer === `Bearer ${token}` || headerToken === token;
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > requestLimitBytes) throw httpError(413, 'request body too large');
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function validateRequestBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw httpError(400, 'request body must be an object');
  if (!allowedTypes.has(String(body.type ?? ''))) throw httpError(400, 'request type is not allowed');
  if (body.platform !== 'deaf-navi-world-jp') throw httpError(400, 'platform is not allowed');
  const count = Number(body.count ?? 1);
  if (!Number.isFinite(count) || count < 1 || count > maxBatchItems) throw httpError(400, 'count is out of range');
  if (typeof body.source_text !== 'string' || body.source_text.length < 2) throw httpError(400, 'source_text is required');
  if (body.source_text.length > requestLimitBytes) throw httpError(413, 'source_text is too large');
}

function buildPrompt(body) {
  const userPrompt = body.user_prompt ?? ['# Source text', body.source_text ?? ''].join('\n');
  return [
    'You are the Codex App Server text backend for Deaf Navi Web.',
    'Do not browse the web, inspect files, or call external tools.',
    'Generate text only from the request payload.',
    'Return only JSON. Do not wrap it in Markdown.',
    '',
    '# Required response shape',
    JSON.stringify({
      success: true,
      provider: 'codex_app_server',
      items: [
        {
          id: 'same id as request item',
          title: 'edited title',
          summary: 'edited summary',
        },
      ],
    }, null, 2),
    '',
    '# Request',
    JSON.stringify({
      type: body.type,
      tone: body.tone,
      platform: body.platform,
      count: body.count ?? 1,
      metadata: body.metadata ?? {},
    }, null, 2),
    '',
    '# System prompt',
    body.system_prompt ?? '',
    '',
    '# User prompt',
    userPrompt,
  ].join('\n');
}

function extractJson(text) {
  const trimmed = text.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

function compactError(text) {
  if (/not supported when using Codex|model.*not found/i.test(text)) return 'configured model is unavailable for this account';
  if (/usage limit|quota|rate_limit_exceeded/i.test(text)) return 'Codex usage limit reached; retry after the account limit resets';
  if (/token.*expired|unauthorized|401/i.test(text)) return 'Codex authentication requires attention';
  if (/unknown variant|failed to decode models response/i.test(text)) return 'Codex CLI is incompatible with the model catalog';
  if (/unexpected argument|unrecognized option/i.test(text)) return 'Codex CLI does not support a configured argument';
  // CLI stderr can contain prompts or model metadata. Never send it to HTTP clients or service logs.
  return 'Codex execution failed; check CLI compatibility and authenticated readiness';
}

function runCodexOnce(prompt, model) {
  const args = [
    'exec',
    '--sandbox',
    'read-only',
    '--skip-git-repo-check',
    '--color',
    'never',
    '--ignore-rules',
  ];
  if (model) args.push('--model', model);
  args.push('-');

  return new Promise((resolve, reject) => {
    const child = spawn(codexBin, args, {
      cwd: process.cwd(),
      env: safeCodexEnv(),
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGTERM');
      reject(new Error(`codex exec timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      if (Buffer.byteLength(stdout, 'utf8') > outputLimitBytes) child.kill('SIGTERM');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
      if (Buffer.byteLength(stderr, 'utf8') > outputLimitBytes) child.kill('SIGTERM');
    });
    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) {
        resolve({ stdout, model });
        return;
      }
      reject(new Error(`codex exec failed (${signal ? `signal ${signal}` : `exit ${code}`}): ${compactError(stderr || stdout)}`));
    });

    child.stdin.end(prompt);
  });
}

async function runCodex(prompt) {
  const failures = [];
  for (const candidate of modelCandidates) {
    try {
      return await runCodexOnce(prompt, candidate);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      failures.push({ model: candidate, message });
      console.error(`[codex-app-server] codex exec failed model=${candidate}: ${message}`);
    }
  }

  throw httpError(502, 'codex exec failed for all configured models', {
    code: 'codex_exec_failed',
    failures,
  });
}

function safeCodexEnv() {
  const pass = [
    'PATH',
    'Path',
    'HOME',
    'USERPROFILE',
    'USER',
    'USERNAME',
    'SHELL',
    'ComSpec',
    'SystemRoot',
    'TEMP',
    'TMP',
    'LANG',
    'LC_ALL',
    'TERM',
    'APPDATA',
    'LOCALAPPDATA',
    'XDG_CONFIG_HOME',
    'XDG_DATA_HOME',
    'XDG_CACHE_HOME',
    'CODEX_HOME',
    'OPENAI_API_KEY',
    'OPENAI_ORG_ID',
    'OPENAI_ORGANIZATION',
    'OPENAI_PROJECT',
    'OPENAI_BASE_URL',
    'OPENAI_TIMEOUT_MS',
    'OPENAI_MAX_RETRIES',
    ...splitList(process.env.CODEX_APP_SERVER_ENV_PASSTHROUGH),
  ];
  const env = {};
  for (const key of pass) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return env;
}

async function generate(body) {
  validateRequestBody(body);
  if(complimentary){
    let input;
    try{input=JSON.parse(body.source_text).items;}catch{throw httpError(400,'Invalid public text batch');}
    if(!Array.isArray(input)||input.length!==Number(body.count))throw httpError(400,'Invalid public text batch');
    if(body.metadata?.facts_only===true && input.some(item=>!item?.worldTicket))
      throw httpError(400,'World facts review required');
    const permitted=input.filter(item=>{try{publicItems([item]);return true;}catch{return false;}});
    if(input.some(item=>item && Object.hasOwn(item,'worldTicket'))
        && (body.type!=='world_jp_post_edit'||permitted.length!==input.length))
      throw httpError(400,'Invalid World review batch');
    if(!permitted.length)return {success:true,provider:'codex_app_server',engine:'openai_complimentary',items:[],skipped:input.length};
    // No fallback to Codex or another billed API when allowance or eligibility fails.
    let result;
    try { result=await complimentary(permitted,{skipUnreviewed:true}); }
    catch (error) {
      // Only the local reservation guard knows a retry cannot double submit.
      if (body.metadata?.facts_only===true && error.submissionState==='not-sent' &&
          ['daily-token-budget','verified-free-headroom'].includes(error.deferReason))
        return {success:false,engine:'openai_complimentary',submissionState:'not-sent',deferReason:error.deferReason};
      throw error;
    }
    return {...result,skipped:input.length-result.items.length};
  }
  const prompt = buildPrompt(body);
  const { stdout, model } = await runCodex(prompt);
  const parsed = JSON.parse(extractJson(stdout));
  const items = Array.isArray(parsed.items)
    ? parsed.items
    : [
        {
          id: parsed.id ?? '0',
          title: parsed.title ?? null,
          summary: parsed.summary ?? parsed.body_excerpt ?? parsed.body ?? parsed.text ?? null,
        },
      ];
  return {
    success: parsed.success !== false,
    provider: 'codex_app_server',
    model,
    items,
  };
}

function selfTestBody() {
  const item = {
    id: '0',
    source: 'Codex App Server self test',
    region: 'self-test',
    topic: 'accessibility',
    original_title: 'Deaf access service test',
    original_summary: 'A short service readiness check for Deaf Navi.',
    current_title_ja: 'ろう者向けサービス確認',
    current_summary_ja: 'Deaf Naviの短い疎通確認です。',
  };
  return {
    type: 'world_jp_post_edit',
    tone: 'news-curation',
    platform: 'deaf-navi-world-jp',
    count: 1,
    source_text: JSON.stringify({ items: [item] }),
    metadata: { site: 'deaf-navi-world-jp', self_test: true },
    system_prompt: '返答はJSONのみ。入力の意味を変えずに自然な日本語へ整えてください。',
    user_prompt: [
      '# Task',
      'itemsを自然な日本語ニュース見出しに整えてください。',
      '# Output JSON shape',
      '{"success":true,"provider":"codex_app_server","items":[{"id":"0","title":"自然な日本語タイトル","summary":"自然な日本語の短い要約"}]}',
      '# Items',
      JSON.stringify({ items: [item] }, null, 2),
    ].join('\n'),
  };
}

function publicError(err, errorId) {
  const statusCode = Number.isInteger(err?.statusCode) ? err.statusCode : 500;
  const body = {
    success: false,
    error: err instanceof Error ? err.message : String(err),
    error_id: errorId,
  };
  if (err?.code) body.code = err.code;
  if (err?.failures) {
    body.models_tried = err.failures.map((failure) => failure.model);
    if (exposeErrorDetails) body.failures = err.failures;
  }
  if (statusCode >= 500 && !exposeErrorDetails) {
    body.error = err?.code === 'codex_exec_failed'
      ? 'codex exec failed for all configured models'
      : `internal server error (${errorId})`;
  }
  return { statusCode, body };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://${host}:${port}`);
    if (req.method === 'GET' && url.pathname === '/health') {
      if (!authorized(req)) {
        sendJson(res, 401, { success: false, error: 'unauthorized' });
        return;
      }
      sendJson(res, 200, {
        ok: true,
        provider: 'codex_app_server',
        engine: textBackend==='complimentary'?'openai_complimentary':'codex',
        ...(complimentary?{models:[COMPLIMENTARY_MODEL],fallback_model:COMPLIMENTARY_FALLBACK_MODEL,fallback_policy:'verified-free-group-headroom',reasoning_effort:COMPLIMENTARY_REASONING_EFFORT,daily_token_limit:COMPLIMENTARY_DAILY_TOKEN_LIMIT,daily_request_limit:null,capabilities:['filter-approved-v1','world-missing-v1']}:{codex_bin:codexBin,models:modelCandidates}),
      });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/ready') {
      if (!authorized(req)) {
        sendJson(res, 401, { success: false, error: 'unauthorized' });
        return;
      }
      const result = await generate(selfTestBody());
      if(!result.items?.length)throw httpError(503,'Readiness text has not been approved');
      sendJson(res, 200, { ok: true, provider: 'codex_app_server', engine: result.engine ?? 'codex', model: result.model });
      return;
    }

    // Non-generating preflight. Prevent unapproved records consuming World's
    // target limit or being counted as failed translation batches.
    if(req.method==='POST'&&url.pathname==='/filter-approved'&&complimentary){
      if(!authorized(req)){sendJson(res,401,{success:false,error:'unauthorized'});return;}
      const body=await readJson(req);
      if(!Array.isArray(body.items)||body.items.length>600||new Set(body.items.map(x=>x?.id)).size!==body.items.length)
        throw httpError(400,'Bounded unique candidates required');
      let approved=new Set(),accountReady=false,current=null;
      try{
        const lease=JSON.parse(await readFile(join(process.env.DEAFNAVI_AI_STATE_DIR,'allowance.json'),'utf8'));
        const key=(await readFile(process.env.DEAFNAVI_OPENAI_KEY_FILE,'utf8')).trim();
        await validateStoredAllowance(lease,{key,project:process.env.DEAFNAVI_OPENAI_PROJECT_ID,stateDir:process.env.DEAFNAVI_AI_STATE_DIR});
        approved=new Set(lease.approvedTextHashes??[]);accountReady=true;current=lease;
      }catch{/* Missing account evidence never becomes permission. */}
      if(body.review==='world-missing-v1'){
        if(current)await worldReview.prepare(body.items);
        const result=worldReview.screen(body.items,current,{issue:body.preview!==true,factsOnly:true});
        sendJson(res,200,{success:true,accountReady,...result,generationRequests:0});return;
      }
      const approvedIds=body.items.filter(item=>{try{return approved.has(publicTextFingerprint(item));}catch{return false;}}).map(x=>x.id);
      sendJson(res,200,{success:true,accountReady,approvedIds,generationRequests:0});return;
    }

    if (req.method !== 'POST' || url.pathname !== '/generate') {
      sendJson(res, 404, { success: false, error: 'not found' });
      return;
    }

    if (!authorized(req)) {
      sendJson(res, 401, { success: false, error: 'unauthorized' });
      return;
    }

    const body = await readJson(req);
    const result = await generate(body);
    sendJson(res, 200, result);
  } catch (err) {
    const errorId = `codex-app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    // JSON parser errors can include source text; log identifiers only.
    console.error(`[codex-app-server] request failed id=${errorId} code=${err?.code ?? 'request_error'}`);
    const { statusCode, body } = publicError(err, errorId);
    sendJson(res, statusCode, body);
  }
});

server.listen(port, host, () => {
  console.log(`codex_app_server listening on http://${host}:${server.address().port}`);
});
