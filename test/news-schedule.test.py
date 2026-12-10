"""The missing-trigger case is exercised through the real scheduler entry point."""
import importlib.util
import pathlib
import tempfile
import unittest
from datetime import datetime, timezone

SCRIPT = pathlib.Path(__file__).resolve().parents[1] / 'operations/news-schedule.py'
spec = importlib.util.spec_from_file_location('news_schedule', SCRIPT)
schedule = importlib.util.module_from_spec(spec)
spec.loader.exec_module(schedule)


def at(value):
    return datetime.fromisoformat(value.replace('Z', '+00:00'))


class Api:
    def __init__(self, runs=None, published=None, post_error=None):
        self.runs = runs or []
        self.published = published
        self.post_error = post_error
        self.posts = []
    def workflow(self):
        return {'state': 'active'}
    def list_runs(self, since):
        return self.runs
    def public_snapshot(self):
        return {'generatedAt': self.published, 'articles': [{'id': 'existing'}]}
    def dispatch(self, slot):
        self.posts.append(slot)
        if self.post_error:
            raise self.post_error


class ScheduleTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = pathlib.Path(self.temp.name)
        self.now = at('2026-12-11T03:10:00Z')
    def tick(self, api, now=None):
        return schedule.tick(self.path, api, now or self.now)
    def run_record(self, status='completed', conclusion='success', title=None):
        return {'id': 123, 'status': status, 'conclusion': conclusion,
                'created_at': '2026-12-11T03:10:01Z', 'head_branch': 'main',
                'display_title': title or 'Curate & Build'}
    def test_three_missing_github_triggers_are_dispatched_once_each(self):
        api = Api()
        for instant in ['2026-12-10T21:10:00Z', '2026-12-11T03:10:00Z', '2026-12-11T09:10:00Z']:
            result = self.tick(api, at(instant))
            self.assertEqual(result['status'], 'dispatched')
            self.tick(api, at(instant))
            api.runs.append({'id': len(api.posts), 'status': 'completed', 'conclusion': 'success',
                             'created_at': instant, 'head_branch': 'main',
                             'display_title': 'Domestic news ' + api.posts[-1]})
            api.published = instant
            self.tick(api, at(instant))
        self.assertEqual(len(api.posts), 3)
    def test_latest_due_slot_before_and_after_each_jst_boundary(self):
        for instant, expected in [
            ('2026-12-10T21:09:59Z', '2026-12-10T18:10+09:00'),
            ('2026-12-10T21:10:00Z', '2026-12-11T06:10+09:00'),
            ('2026-12-11T03:09:59Z', '2026-12-11T06:10+09:00'),
            ('2026-12-11T03:10:00Z', '2026-12-11T12:10+09:00'),
            ('2026-12-11T09:10:00Z', '2026-12-11T18:10+09:00')]:
            self.assertEqual(schedule.latest_slot(at(instant)).isoformat(timespec='minutes'), expected)
    def test_existing_success_and_public_snapshot_need_no_dispatch(self):
        api = Api([self.run_record()], '2026-12-11T03:12:00Z')
        self.assertEqual(self.tick(api, at('2026-12-11T03:15:00Z'))['status'], 'published')
        self.assertEqual(api.posts, [])
    def test_success_without_publication_is_not_success(self):
        api = Api([self.run_record()], '2026-12-10T09:12:00Z')
        self.assertEqual(self.tick(api)['status'], 'awaiting-publication')
        self.assertEqual(api.posts, [])
    def test_queued_or_running_update_blocks_parallel_dispatch(self):
        for status in ['queued', 'in_progress', 'waiting', 'pending', 'requested']:
            with self.subTest(status=status):
                api = Api([self.run_record(status, None)])
                self.assertEqual(self.tick(api)['status'], 'existing-run')
                self.assertEqual(api.posts, [])
    def test_old_running_job_is_not_duplicated(self):
        run = self.run_record('in_progress', None)
        run['created_at'] = '2026-12-11T02:55:00Z'
        self.assertEqual(self.tick(Api([run]))['status'], 'existing-run')
    def test_uncertain_post_is_reconciled_and_never_blindly_retried(self):
        api = Api(post_error=TimeoutError())
        self.assertEqual(self.tick(api)['status'], 'dispatch-unknown')
        self.assertEqual(self.tick(api)['status'], 'dispatch-unknown')
        self.assertEqual(len(api.posts), 1)
        api.runs = [self.run_record('in_progress', None, 'Domestic news 2026-12-11T12:10+09:00')]
        self.assertEqual(self.tick(api)['status'], 'existing-run')
        self.assertEqual(len(api.posts), 1)
    def test_rejection_is_not_retried(self):
        api = Api(post_error=schedule.HttpFailure(403))
        self.assertEqual(self.tick(api)['status'], 'dispatch-rejected')
        self.assertEqual(self.tick(api)['status'], 'dispatch-rejected')
        self.assertEqual(len(api.posts), 1)
        self.tick(api, at('2026-12-11T09:10:00Z'))
        self.assertEqual(len(api.posts), 1)
    def test_failed_workflow_is_reported_without_repeating_collection(self):
        api = Api([self.run_record(conclusion='failure')])
        self.assertEqual(self.tick(api)['status'], 'workflow-failed')
        self.assertEqual(api.posts, [])
    def test_read_only_check_never_posts_or_writes(self):
        self.assertEqual(schedule.tick(self.path, Api(), self.now, check=True)['status'], 'dispatch-required')
        self.assertEqual(list(self.path.iterdir()), [])
    def test_inactive_workflow_is_not_reenabled(self):
        api = Api()
        api.workflow = lambda: {'state': 'disabled_manually'}
        self.assertEqual(self.tick(api)['status'], 'workflow-inactive')
        self.assertEqual(api.posts, [])
    def test_intent_is_written_before_external_post(self):
        api = Api()
        def dispatch(slot):
            state = schedule.read_state(self.path)
            self.assertEqual(state['status'], 'dispatch-intent')
            raise TimeoutError()
        api.dispatch = dispatch
        self.tick(api)
    def test_reboot_catches_only_latest_due_slot(self):
        api = Api()
        self.tick(api, at('2026-12-14T01:00:00Z'))
        self.assertEqual(api.posts, ['2026-12-14T06:10+09:00'])
    def test_unresolved_post_blocks_next_slot_and_survives_inactive_workflow(self):
        api = Api(post_error=TimeoutError())
        self.tick(api)
        api.workflow = lambda: {'state': 'disabled_manually'}
        self.tick(api)
        api.workflow = lambda: {'state': 'active'}
        result = self.tick(api, at('2026-12-11T09:10:00Z'))
        self.assertTrue(result.get('blockedNextSlot'))
        self.assertEqual(len(api.posts), 1)


if __name__ == '__main__':
    unittest.main()
