"""Local Jira REST API v3 sandbox server for offline connector integration tests."""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlparse


SAMPLE_ISSUES = {
    "issues": [
        {
            "key": "DF-901",
            "fields": {
                "summary": "Denial Letter Translation Check",
                "status": {"name": "Done"},
                "priority": {"name": "High"},
                "labels": ["Letter Content Tests"],
                "customfield_10010": "Johnson & Johnson",
                "customfield_10011": "Denial",
                "created": "2026-06-05T09:30:00.000+0000",
                "resolutiondate": "2026-06-07T14:00:00.000+0000",
                "duedate": "2026-06-10",
                "assignee": {"displayName": "Rahul Verma"},
            },
        },
        {
            "key": "DF-902",
            "fields": {
                "summary": "Fax Form Trigger Build",
                "status": {"name": "In Progress"},
                "priority": {"name": "Medium"},
                "labels": ["Fax Form Builds"],
                "customfield_10010": "Pfizer Inc.",
                "customfield_10011": "Approval",
                "created": "2026-06-11T10:00:00.000+0000",
                "resolutiondate": None,
                "duedate": "2026-06-18",
                "assignee": {"displayName": "Priya Nair"},
            },
        },
    ]
}


class _JiraHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/rest/api/3/search":
            auth = self.headers.get("Authorization", "")
            if not auth.startswith("Basic "):
                self.send_response(401)
                self.end_headers()
                self.wfile.write(b'{"error":"Unauthorized"}')
                return
            payload = json.dumps(SAMPLE_ISSUES).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        self.send_response(404)
        self.end_headers()

    def log_message(self, format, *args):
        return  # suppress test noise


def start_jira_sandbox(host: str = "127.0.0.1", port: int = 0):
    server = ThreadingHTTPServer((host, port), _JiraHandler)
    actual_port = server.server_address[1]
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, f"http://{host}:{actual_port}"


if __name__ == "__main__":
    srv, url = start_jira_sandbox(port=8765)
    print(f"Jira sandbox running at {url}/rest/api/3/search")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        srv.shutdown()
