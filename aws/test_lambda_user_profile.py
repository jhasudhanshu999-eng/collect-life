import json
from pathlib import Path
import sys
import unittest
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lambda_user_profile as api


class UserProfileLambdaTests(unittest.TestCase):
    def test_extract_chat_signals_tracks_interests_needs_and_kind(self):
        signals = api.extract_chat_signals(
            "I want paid summer cloud and AWS internships closing soon",
            {"trackedInterests": ["React"], "currentNeeds": []},
        )
        self.assertIn("Cloud & AWS", signals["trackedInterests"])
        self.assertIn("React", signals["trackedInterests"])
        self.assertIn("Paid Stipend / CTC", signals["currentNeeds"])
        self.assertIn("Internships", signals["currentNeeds"])
        self.assertEqual(signals["preferredKind"], "vacancy")
        self.assertTrue(signals["urgencyFocus"])

    def test_score_opportunity_boosts_profile_field_and_chat_interest(self):
        user_record = {
            "profile": {
                "field": "coding-programming",
                "skills": ["React", "AWS"],
            },
            "chatState": {
                "trackedInterests": ["Cloud"],
                "preferredKind": "vacancy",
            },
            "interaction": {"dismissedIds": []},
        }
        item = {
            "id": "sde-cloud-intern",
            "categoryId": "coding-programming",
            "subcategory": "Tech Vacancies & Internships",
            "kind": "vacancy",
            "title": "Software Engineering Intern — Cloud & AWS",
            "organizer": "Amazon",
            "tags": ["Cloud", "React", "AWS"],
        }
        scored = api.score_opportunity(item, user_record)
        self.assertGreaterEqual(scored["matchScore"], 85)
        self.assertIn("Cloud", scored["matchReason"])

    def test_lambda_handler_put_and_post_chat_local_auth(self):
        fake_table = MagicMock()
        fake_table.get_item.return_value = {
            "Item": {
                "userId": "demo-1",
                "profile": {"field": "art-craft"},
                "chatState": {},
            }
        }

        with patch.object(api, "COGNITO_CLIENT_ID", ""), patch.object(api, "_get_dynamo_table", return_value=fake_table):
            put_res = api.lambda_handler(
                {
                    "requestContext": {"http": {"method": "PUT", "path": "/profile"}},
                    "headers": {"Authorization": "Bearer local-token-demo-1"},
                    "body": json.dumps({"onboardingComplete": True, "profile": {"fullName": "Aarav"}}),
                }
            )
            self.assertEqual(put_res["statusCode"], 200)
            fake_table.put_item.assert_called()

            chat_res = api.lambda_handler(
                {
                    "requestContext": {"http": {"method": "POST", "path": "/chat"}},
                    "headers": {"Authorization": "Bearer local-token-demo-1"},
                    "body": json.dumps({"message": "Looking for UI/UX design contests"}),
                }
            )
            self.assertEqual(chat_res["statusCode"], 200)
            payload = json.loads(chat_res["body"])
            self.assertIn("UI/UX Design", payload["chatState"]["trackedInterests"])

    def test_lambda_handler_company_listings_and_dev_config(self):
        fake_table = MagicMock()
        fake_table.get_item.return_value = {
            "Item": {
                "userId": "GLOBAL_COMPANY_LISTINGS",
                "listings": [{"id": "cmp-existing", "title": "Existing Intern"}],
            }
        }

        with patch.object(api, "COGNITO_CLIENT_ID", ""), patch.object(api, "_get_dynamo_table", return_value=fake_table):
            post_res = api.lambda_handler(
                {
                    "requestContext": {"http": {"method": "POST", "path": "/listings"}},
                    "headers": {"Authorization": "Bearer local-token-company-1"},
                    "body": json.dumps({"id": "cmp-101", "title": "AWS Cloud Intern", "kind": "vacancy"}),
                }
            )
            self.assertEqual(post_res["statusCode"], 200)
            post_payload = json.loads(post_res["body"])
            self.assertEqual(post_payload["listing"]["id"], "cmp-101")
            self.assertEqual(len(post_payload["listings"]), 2)

            del_res = api.lambda_handler(
                {
                    "requestContext": {"http": {"method": "DELETE", "path": "/listings/cmp-existing"}},
                    "headers": {"Authorization": "Bearer local-token-company-1"},
                }
            )
            self.assertEqual(del_res["statusCode"], 200)
            self.assertEqual(json.loads(del_res["body"])["listings"], [])

            get_res = api.lambda_handler(
                {"requestContext": {"http": {"method": "GET", "path": "/listings"}}}
            )
            self.assertEqual(get_res["statusCode"], 200)

            put_cfg = api.lambda_handler(
                {
                    "requestContext": {"http": {"method": "PUT", "path": "/dev/llm-config"}},
                    "headers": {"Authorization": "Bearer local-token-dev-1"},
                    "body": json.dumps({"enableLocalFallback": True, "providers": []}),
                }
            )
            self.assertEqual(put_cfg["statusCode"], 200)


if __name__ == "__main__":
    unittest.main()
