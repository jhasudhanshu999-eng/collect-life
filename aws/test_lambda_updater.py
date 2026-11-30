from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lambda_updater as updater


SAMPLE_HTML_WITH_JSON_LD = """
<html>
  <head>
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "Event",
        "name": "National Innovation Hackathon",
        "endDate": "2026-12-21T23:59:00Z"
      }
    </script>
  </head>
  <body>Applications open</body>
</html>
"""


def make_dynamic_rss() -> bytes:
    soon_date = (datetime.now(timezone.utc) + timedelta(days=2)).strftime("%d %b %Y")
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Google News</title>
    <item>
      <title>National Student AI Hackathon Opens in Bengaluru - Devfolio Blog</title>
      <link>https://example.org/ai-hackathon-2026</link>
      <pubDate>Sat, 28 Nov 2026 08:30:00 GMT</pubDate>
      <description>&lt;p&gt;Apply by {soon_date} for college students with &#8377;2,00,000 prize pool.&lt;/p&gt;</description>
      <source url="https://example.org">Devfolio Blog</source>
    </item>
    <item>
      <title>Software Engineer Intern Hiring Drive Announced - TechPortal</title>
      <link>https://example.org/sde-intern-2027</link>
      <pubDate>Fri, 27 Nov 2026 10:00:00 GMT</pubDate>
      <description>Hybrid internship opportunity in Hyderabad with &#8377;60,000/month stipend.</description>
      <source url="https://example.org">TechPortal</source>
    </item>
  </channel>
</rss>
""".encode("utf-8")


class LambdaUpdaterTests(unittest.TestCase):
    def test_step1_json_ld_deadline_extraction(self):
        with patch.object(updater, "fetch_page_html", return_value=SAMPLE_HTML_WITH_JSON_LD):
            deadline, ttl = updater.extract_exact_deadline(
                url="https://example.org/event",
                text="Some event without text date",
                published_iso="2026-11-28T00:00:00Z",
                fetch_target_page=True,
            )
        self.assertEqual(deadline, "2026-12-21")
        self.assertEqual(ttl, "")

    def test_step2_keyword_anchored_regex_extraction(self):
        deadline, ttl = updater.extract_exact_deadline(
            url="https://example.org/schol",
            text="Merit Scholarship — last date to apply is 18 Jan 2027 for UG students.",
            published_iso="2026-11-28T00:00:00Z",
            fetch_target_page=False,
        )
        self.assertEqual(deadline, "2027-01-18")
        self.assertEqual(ttl, "")

    def test_step3_safety_net_check_official_link_and_14_day_ttl(self):
        deadline, ttl = updater.extract_exact_deadline(
            url="https://example.org/rolling",
            text="Software Engineering Trainee rolling applications open",
            published_iso="2026-11-10T00:00:00Z",
            fetch_target_page=False,
        )
        self.assertEqual(deadline, "Check official link")
        self.assertEqual(ttl, "2026-11-24T00:00:00Z")

    def test_auto_expiry_and_urgency_tagging(self):
        ref = datetime(2026, 11, 29, 12, 0, tzinfo=timezone.utc)
        expired_iso = {"id": "1", "categoryId": "coding-programming", "title": "Old Hackathon", "applyUrl": "https://a.org", "deadline": "2026-11-20", "publishedAt": "2026-11-01T00:00:00Z"}
        expired_ttl = {"id": "2", "categoryId": "coding-programming", "title": "Stale Undated Role", "applyUrl": "https://b.org", "deadline": "Check official link", "publishedAt": "2026-11-01T00:00:00Z", "ttlExpiresAt": "2026-11-15T00:00:00Z"}
        closing_soon = {"id": "3", "categoryId": "coding-programming", "title": "Closing Soon Contest", "applyUrl": "https://c.org", "deadline": "2026-12-02", "publishedAt": "2026-11-28T00:00:00Z"}

        pruned = updater.dedupe_and_limit_events([expired_iso, expired_ttl, closing_soon], reference_dt=ref)
        self.assertEqual(len(pruned), 1)
        self.assertEqual(pruned[0]["id"], "3")
        self.assertEqual(pruned[0]["urgencyTag"], "Closing Soon")
        self.assertTrue(pruned[0]["closingSoon"])

    def test_lambda_handler_uploads_all_3_feeds_and_sends_sns_digest(self):
        parsed = updater.parse_google_rss_xml(make_dynamic_rss())
        fake_s3 = MagicMock()
        fake_sns = MagicMock()
        fake_boto3 = SimpleNamespace(
            client=lambda service, **kwargs: fake_s3 if service == "s3" else fake_sns
        )

        with (
            patch.object(updater, "run_search_query", return_value=parsed),
            patch.dict("os.environ", {"SNS_TOPIC_ARN": "arn:aws:sns:ap-south-1:123456789012:collect-life-alerts"}),
            patch.dict(sys.modules, {"boto3": fake_boto3}),
        ):
            res = updater.lambda_handler({"dryRun": False})

        self.assertEqual(res["statusCode"], 200)
        self.assertTrue(res["uploaded"])
        self.assertEqual(set(res["uploadedKeys"]), {"data/challenges.json", "data/scholarships.json", "data/courses.json"})
        self.assertEqual(fake_s3.put_object.call_count, 3)
        for call in fake_s3.put_object.call_args_list:
            self.assertEqual(call.kwargs["CacheControl"], "max-age=300")
            self.assertEqual(call.kwargs["Bucket"], "collect-life")
        self.assertTrue(res["snsDigestSent"])
        fake_sns.publish.assert_called_once()


if __name__ == "__main__":
    unittest.main()
