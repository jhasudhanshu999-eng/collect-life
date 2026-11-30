import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lambda_challenges_updater as legacy_updater
import lambda_updater as updater


SAMPLE_GOOGLE_RSS = b"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Google News</title>
    <item>
      <title>National Student AI Hackathon 2026 Opens in Bengaluru - Devfolio Blog</title>
      <link>https://example.org/ai-hackathon-2026</link>
      <pubDate>Sat, 28 Nov 2026 08:30:00 GMT</pubDate>
      <description>&lt;p&gt;Registrations close 18 Dec 2026 for college students with &#8377;2,00,000 prize pool.&lt;/p&gt;</description>
      <source url="https://example.org">Devfolio Blog</source>
    </item>
    <item>
      <title>Software Engineer Intern 2027 Hiring Drive Announced - TechPortal</title>
      <link>https://example.org/sde-intern-2027</link>
      <pubDate>Fri, 27 Nov 2026 10:00:00 GMT</pubDate>
      <description>Hybrid internship opportunity in Hyderabad with &#8377;60,000/month stipend.</description>
      <source url="https://example.org">TechPortal</source>
    </item>
    <item>
      <title>Unsafe Link Should Be Skipped - BadSource</title>
      <link>javascript:alert(1)</link>
      <pubDate>Fri, 27 Nov 2026 10:00:00 GMT</pubDate>
      <description>Should be filtered out</description>
    </item>
  </channel>
</rss>
"""


class ChallengesUpdaterTests(unittest.TestCase):
    def test_parse_google_rss_xml_strips_html_and_unsafe_links(self):
        items = legacy_updater.parse_google_rss_xml(SAMPLE_GOOGLE_RSS)
        self.assertEqual(len(items), 2)
        self.assertEqual(items[0]["title"], "National Student AI Hackathon 2026 Opens in Bengaluru")
        self.assertEqual(items[0]["source"], "Devfolio Blog")
        self.assertIn("₹2,00,000", items[0]["snippet"])

    def test_normalize_raw_item_matches_schema_contract(self):
        items = legacy_updater.parse_google_rss_xml(SAMPLE_GOOGLE_RSS)
        query_cfg = legacy_updater.SEARCH_QUERIES[0]
        event = legacy_updater.normalize_raw_item(items[0], query_cfg, "2026-11-29T00:00:00Z")

        expected_keys = {
            "id", "categoryId", "subcategory", "kind", "title", "organizer",
            "deadline", "mode", "location", "eligibility", "rewardOrPackage",
            "summary", "fullDetails", "tags", "applyUrl", "source", "publishedAt",
            "closingSoon",
        }
        self.assertEqual(set(event.keys()), expected_keys)
        self.assertEqual(event["categoryId"], "coding-programming")
        self.assertEqual(event["kind"], "competition")
        self.assertEqual(event["deadline"], "2026-12-18")
        self.assertIn("Bengaluru", event["location"])
        self.assertEqual(event["publishedAt"], "2026-11-28T08:30:00Z")

    def test_lambda_handler_dry_run_with_mocked_search(self):
        parsed = updater.parse_google_rss_xml(SAMPLE_GOOGLE_RSS)
        with patch.object(updater, "run_search_query", return_value=parsed):
            response = legacy_updater.lambda_handler({"dryRun": True})

        self.assertEqual(response["statusCode"], 200)
        self.assertEqual(response["uploaded"], False)
        self.assertGreaterEqual(response["eventCount"], 2)

    def test_seed_challenges_json_validates(self):
        seed_path = Path(__file__).resolve().parent.parent / "public" / "data" / "challenges.json"
        with seed_path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        self.assertIn("lastUpdated", data)
        self.assertEqual(len(data["categories"]), 4)
        self.assertGreaterEqual(len(data["events"]), 12)


if __name__ == "__main__":
    unittest.main()
