#!/usr/bin/env python3
"""Clock/receipt monitor only. Collection, safety checks and publishing stay in Actions."""
import argparse
import json
import os
from pathlib import Path
from datetime import datetime, timedelta, timezone
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError

JST = timezone(timedelta(hours=9))
API = 'https://api.github.com/repos/deaf-navi/deaf-navi-web'
WORKFLOW = API + '/actions/workflows/curate.yml'
PUBLIC = 'https://deafnavi.com/articles.json'
ACTIVE = {'queued', 'in_progress', 'waiting', 'pending', 'requested'}
UNRESOLVED = {'dispatch-intent', 'dispatch-unknown', 'dispatched', 'awaiting-run'}


def parse_time(value):
    return datetime.fromisoformat(value.replace('Z', '+00:00'))


def latest_slot(now):
    local = now.astimezone(JST)
    slots = [local.replace(hour=h, minute=10, second=0, microsecond=0) for h in (6, 12, 18)]
    return max([s for s in slots if s <= local] or [slots[-1] - timedelta(days=1)])


def read_state(directory):
    path = directory / 'state.json'
    if not path.exists():
        return {}
    state = json.loads(path.read_text())
    if state.get('version') != 1:
        raise ValueError('Unknown state version; do not reset the receipt')
    return state


def save_state(directory, state):
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    old = read_state(directory)
    data = json.dumps({'version': 1, **state}, ensure_ascii=False) + '\n'
    temp = directory / 'state.json.tmp'
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'w') as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temp, directory / 'state.json')
    if {k: v for k, v in old.items() if k != 'checkedAt'} == {k: v for k, v in state.items() if k != 'checkedAt'}:
        return
    fd = os.open(directory / 'history.jsonl', os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
    with os.fdopen(fd, 'w') as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())


class HttpFailure(Exception):
    def __init__(self, status):
        self.status = status
        super().__init__('HTTP ' + str(status))


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class Api:
    def __init__(self, token=''):
        self.token = token
        self.opener = build_opener(NoRedirect())
    def request(self, url, body=None):
        headers = {'User-Agent': 'Codex-DeafNavi-Verification', 'Accept': 'application/json'}
        if url.startswith(API + '/'):
            headers['X-GitHub-Api-Version'] = '2022-11-28'
            if self.token:
                headers['Authorization'] = 'Bearer ' + self.token
        if body is not None:
            if not self.token:
                raise ValueError('GitHub credential is required for dispatch')
            headers['Content-Type'] = 'application/json'
        request = Request(url, data=None if body is None else json.dumps(body).encode(), headers=headers)
        try:
            with self.opener.open(request, timeout=25) as response:
                raw = response.read(5_000_001)
                if len(raw) > 5_000_000:
                    raise ValueError('Response too large')
                if body is not None and response.status != 204:
                    raise ValueError('Unexpected dispatch response')
                return json.loads(raw) if raw else None
        except HTTPError as error:
            raise HttpFailure(error.code) from None
    def workflow(self):
        return self.request(WORKFLOW)
    def list_runs(self, since):
        from urllib.parse import urlencode
        runs = []
        # Fail closed if the bounded read cannot include every run in this interval.
        for page in range(1, 4):
            query = urlencode({'branch': 'main', 'created': '>=' + since.isoformat(), 'per_page': 100, 'page': page})
            batch = self.request(WORKFLOW + '/runs?' + query)['workflow_runs']
            runs.extend(batch)
            if len(batch) < 100:
                return runs
        raise ValueError('Run history exceeds bounded scan')
    def public_snapshot(self):
        return self.request(PUBLIC)
    def dispatch(self, slot):
        self.request(WORKFLOW + '/dispatches', {'ref': 'main', 'inputs': {'scheduled_slot': slot}})


def tick(directory, api, now, check=False):
    slot_time = latest_slot(now)
    slot = slot_time.isoformat(timespec='minutes')
    previous = read_state(directory)
    if previous.get('slot') == slot and previous.get('status') == 'published' and not check:
        return previous
    state = {'version': 1, 'slot': slot, 'checkedAt': now.isoformat()}
    if previous.get('pendingDispatch'):
        state['pendingDispatch'] = previous['pendingDispatch']
    def finish(status, **extra):
        result = {**state, 'status': status, **extra}
        if status not in {'published', 'dispatch-required'} and now - slot_time >= timedelta(minutes=30):
            result['attention'] = 'slot-not-published-after-30-minutes'
        if not check:
            save_state(directory, result)
        return result
    if previous.get('status') == 'dispatch-rejected' and previous.get('httpStatus') in (401, 403):
        return {**previous, 'attention': 'github-credential-recheck-required'}
    if api.workflow().get('state') != 'active':
        return finish('workflow-inactive')
    since = slot_time - timedelta(days=1)
    pending = state.get('pendingDispatch')
    if pending:
        since = min(since, parse_time(pending['attemptedAt']) - timedelta(minutes=1))
    runs = [r for r in api.list_runs(since) if r.get('head_branch') == 'main']
    prior_receipts = [r for r in runs if pending and r.get('display_title') == 'Domestic news ' + pending['slot']]
    # An uncertain POST is never forgotten at midnight or when the next slot arrives.
    if pending and not prior_receipts:
        return finish(pending['status'], **({'blockedNextSlot': slot} if pending['slot'] != slot else {}))
    state.pop('pendingDispatch', None)
    active = [r for r in runs if r.get('status') in ACTIVE]
    current = [r for r in runs if parse_time(r['created_at']) >= slot_time]
    if active:
        return finish('existing-run', runIds=[r['id'] for r in active])
    successes = [r for r in current if r.get('conclusion') == 'success']
    if successes:
        public = api.public_snapshot()
        stamp = public.get('generatedAt')
        valid = stamp and slot_time <= parse_time(stamp) <= now + timedelta(minutes=5) and bool(public.get('articles'))
        return finish('published' if valid else 'awaiting-publication', runIds=[r['id'] for r in successes], publicGeneratedAt=stamp)
    if current:
        return finish('workflow-failed', runIds=[r['id'] for r in current])
    if previous.get('slot') == slot and previous.get('status') in UNRESOLVED | {'dispatch-rejected'}:
        return previous
    if check:
        return finish('dispatch-required')
    state['attemptedAt'] = now.isoformat()
    state['pendingDispatch'] = {'slot': slot, 'attemptedAt': now.isoformat(), 'status': 'dispatch-intent'}
    finish('dispatch-intent')  # Durable receipt precedes the only mutation.
    try:
        api.dispatch(slot)
    except HttpFailure as error:
        # Server errors can have occurred after acceptance. Never automatically resend.
        status = 'dispatch-rejected' if 400 <= error.status < 500 else 'dispatch-unknown'
        if status == 'dispatch-rejected':
            state.pop('pendingDispatch', None)
        else:
            state['pendingDispatch']['status'] = status
        return finish(status, httpStatus=error.status)
    except Exception:
        state['pendingDispatch']['status'] = 'dispatch-unknown'
        return finish('dispatch-unknown')
    state['pendingDispatch']['status'] = 'dispatched'
    return finish('dispatched')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--state-dir', default='/var/lib/deafnavi-news-schedule')
    parser.add_argument('--check', action='store_true', help='Read-only; no dispatch or state changes')
    args = parser.parse_args()
    token_path = Path(os.environ.get('CREDENTIALS_DIRECTORY', '/etc/deafnavi')) / 'news-schedule.github-token'
    token = ''
    if token_path.exists():
        if os.name != 'nt' and token_path.stat().st_mode & 0o077:
            raise ValueError('Credential permissions must be 0600 or stricter')
        token = token_path.read_text().strip()
    if not args.check and not token:
        raise ValueError('GitHub credential missing; no dispatch performed')
    directory = Path(args.state_dir)
    if args.check:
        result = tick(directory, Api(token), datetime.now(timezone.utc), check=True)
    else:
        import fcntl
        directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        with open(directory / 'lock', 'a') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            result = tick(directory, Api(token), datetime.now(timezone.utc))
    print(json.dumps(result, ensure_ascii=False))
    return 1 if result.get('status') in {'workflow-inactive', 'dispatch-unknown', 'dispatch-rejected', 'workflow-failed'} or result.get('blockedNextSlot') or result.get('attention') else 0


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except Exception as error:
        # Do not emit request objects, headers, credential values or remote response bodies.
        print(json.dumps({'status': 'scheduler-error', 'errorType': type(error).__name__}))
        raise SystemExit(1)
