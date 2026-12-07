"""Static file server with a single shared password.

Env:
  PASSWORD        required, the shared password
  SESSION_SECRET  required, random string used to sign the session cookie
  HOST, PORT      optional, default 127.0.0.1:4567
"""
import hashlib
import hmac
import mimetypes
import os
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, urlsplit

ROOT = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.realpath(os.path.join(ROOT, "public"))
LOGIN_HTML = open(os.path.join(ROOT, "login.html"), encoding="utf-8").read()

PASSWORD = os.environ.get("PASSWORD", "")
SECRET = os.environ.get("SESSION_SECRET", "").encode()
HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "4567"))
COOKIE = "kaf_session"
SESSION_SECONDS = 7 * 24 * 3600
MAX_FAILS, FAIL_WINDOW = 10, 600

fails = {}  # ip -> [timestamps of recent failed logins]


def sign(expires):
    return hmac.new(SECRET, str(expires).encode(), hashlib.sha256).hexdigest()


def make_token():
    expires = int(time.time()) + SESSION_SECONDS
    return f"{expires}.{sign(expires)}"


def valid_token(token):
    try:
        expires, mac = token.split(".", 1)
        return int(expires) > time.time() and hmac.compare_digest(mac, sign(int(expires)))
    except (ValueError, AttributeError):
        return False


def safe_next(value):
    return value if value and value.startswith("/") and not value.startswith("//") else "/"


class Handler(BaseHTTPRequestHandler):
    server_version = "mock"
    sys_version = ""

    # -- helpers ----------------------------------------------------------
    def client_ip(self):
        return self.headers.get("CF-Connecting-IP") or self.headers.get("X-Forwarded-For", "").split(",")[0].strip() or self.client_address[0]

    def authed(self):
        for part in self.headers.get("Cookie", "").split(";"):
            name, _, value = part.strip().partition("=")
            if name == COOKIE and valid_token(value):
                return True
        return False

    def secure_flag(self):
        return "; Secure" if self.headers.get("X-Forwarded-Proto") == "https" else ""

    def send_bytes(self, status, body, ctype, extra=()):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "private, no-cache")
        self.send_header("X-Robots-Tag", "noindex, nofollow")
        self.send_header("X-Content-Type-Options", "nosniff")
        for k, v in extra:
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def redirect(self, location, extra=()):
        self.send_bytes(303, b"", "text/plain", [("Location", location), *extra])

    def login_page(self, nxt, error=False, status=200):
        html = LOGIN_HTML.replace("{{NEXT}}", quote(nxt, safe="/?=&")).replace(
            "{{ERROR}}", '<p class="err" role="alert">Kata sandi salah</p>' if error else ""
        )
        self.send_bytes(status, html.encode(), "text/html; charset=utf-8")

    # -- routes -----------------------------------------------------------
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == "/login":
            if self.authed():
                return self.redirect("/")
            nxt = safe_next(parse_qs(url.query).get("next", [""])[0])
            return self.login_page(nxt)
        if url.path == "/logout":
            return self.redirect("/login", [("Set-Cookie", f"{COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax{self.secure_flag()}")])
        if not self.authed():
            return self.redirect("/login?next=" + quote(self.path, safe="/"))
        self.serve_static(url.path)

    def do_POST(self):
        url = urlsplit(self.path)
        if url.path != "/login":
            return self.send_bytes(404, b"Not found", "text/plain")
        ip, now = self.client_ip(), time.time()
        recent = [t for t in fails.get(ip, []) if now - t < FAIL_WINDOW]
        fails[ip] = recent
        length = min(int(self.headers.get("Content-Length") or 0), 4096)
        form = parse_qs(self.rfile.read(length).decode("utf-8", "replace"))
        nxt = safe_next(form.get("next", [""])[0])
        if len(recent) >= MAX_FAILS:
            return self.send_bytes(429, b"Terlalu banyak percobaan. Coba lagi nanti.", "text/plain; charset=utf-8")
        supplied = form.get("password", [""])[0].encode()
        if PASSWORD and hmac.compare_digest(hashlib.sha256(supplied).digest(), hashlib.sha256(PASSWORD.encode()).digest()):
            cookie = f"{COOKIE}={make_token()}; Path=/; Max-Age={SESSION_SECONDS}; HttpOnly; SameSite=Lax{self.secure_flag()}"
            return self.redirect(nxt, [("Set-Cookie", cookie)])
        recent.append(now)
        time.sleep(1)
        self.login_page(nxt, error=True, status=401)

    def serve_static(self, request_path):
        rel = request_path.lstrip("/")
        target = os.path.realpath(os.path.join(PUBLIC, rel))
        if os.path.isdir(target):
            target = os.path.join(target, "index.html")
        if not (target == PUBLIC or target.startswith(PUBLIC + os.sep)) or not os.path.isfile(target):
            return self.send_bytes(404, b"Tidak ditemukan", "text/plain; charset=utf-8")
        ctype = mimetypes.guess_type(target)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "image/svg+xml"):
            ctype += "; charset=utf-8"
        with open(target, "rb") as f:
            self.send_bytes(200, f.read(), ctype)


if __name__ == "__main__":
    if not PASSWORD or len(SECRET) < 16:
        sys.exit("PASSWORD and SESSION_SECRET (16+ chars) must be set")
    print(f"serving {PUBLIC} on http://{HOST}:{PORT}", flush=True)
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
