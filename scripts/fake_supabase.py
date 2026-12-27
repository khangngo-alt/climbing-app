"""Just enough of Supabase, in memory, for the browser tests. Nothing reaches the real project.

It answers the calls the app makes; it doesn't check the security rules. tests/schema.test.ts
does that, with the real supabase/schema.sql.
"""
import base64
import datetime
import json
import re
import time
import uuid
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlsplit

PUBLIC = Path(__file__).resolve().parent.parent / "public"
TABLES = ("profiles", "climbs", "follows", "groups", "group_members", "likes", "comments", "saved_songs", "sessions", "blocks", "reports", "messages", "chat_accepts", "chat_reads")
CORS = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*"}


def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


class Refuse(Exception):
    def __init__(self, status, code, message="no"):
        self.status, self.body = status, {"code": code, "message": message, "error_code": code}


class FakeSupabase:
    def __init__(self):
        self.users = {}  # email -> {id, password}
        self.tables = {t: [] for t in TABLES}
        self.files = set()
        self.avatars = set()
        self.bucket_ready = True
        self.set_up = True  # has schema.sql been run?
        self.confirm_email = False
        self.down = False
        self.refuse_table = None
        self.waiting = None  # hold(): requests for data that haven't been answered yet
        self.sockets = []

    def hold(self):
        """A slow connection: leave requests for data unanswered until release()."""
        self.waiting = []

    def release(self):
        waiting, self.waiting = self.waiting, None
        for route in waiting:
            self._handle(route)

    def attach(self, context):
        for part in ("auth", "rest", "storage"):
            context.route(f"**/{part}/v1/**", self._handle)
        context.route_web_socket("**/realtime/v1/**", self._socket)

    # -------------------------------------------------------------- realtime

    def _socket(self, ws):
        joined = {}

        def answer(message):
            data = json.loads(message)
            as_list = isinstance(data, list)
            join_ref, ref, topic, event, payload = data if as_list else (data.get("join_ref"), data.get("ref"), data["topic"], data["event"], data["payload"])

            def reply(event, payload, ref=None):
                ws.send(json.dumps([join_ref, ref, topic, event, payload] if as_list
                                   else {"join_ref": join_ref, "ref": ref, "topic": topic, "event": event, "payload": payload}))

            response = {}
            if event == "phx_join":
                wanted = [{**c, "id": n + 1} for n, c in enumerate(payload["config"]["postgres_changes"])]
                response = {"postgres_changes": wanted}
                me = self._who(payload.get("access_token", ""))

                def tell(table, row):
                    if row and not self._visible(table, row, me):
                        return
                    reply("postgres_changes", {
                        "ids": [c["id"] for c in wanted if c["table"] == table],
                        "data": {"type": "INSERT", "schema": "public", "table": table, "commit_timestamp": now(), "record": row or {},
                                 "columns": [{"name": k, "type": "text"} for k in row or {}], "errors": None}})

                joined[topic] = tell
            reply("phx_reply", {"status": "ok", "response": response}, ref)

        ws.on_message(answer)
        self.sockets.append(joined)

    def announce(self, table, row=None):
        """Tell every open app that something changed, if it may see it."""
        for joined in self.sockets:
            for tell in joined.values():
                tell(table, row)

    # -------------------------------------------------------------- requests

    def _handle(self, route):
        request = route.request
        if self.down:
            return route.abort()
        if request.method == "OPTIONS":
            return route.fulfill(status=204, headers=CORS)
        if self.waiting is not None and "/rest/v1/" in request.url:
            return self.waiting.append(route)
        url = urlsplit(request.url)
        path = unquote(url.path)
        query = parse_qsl(url.query, keep_blank_values=True)
        try:
            if "/storage/v1/" in path:
                return self._storage(route, path.split("/storage/v1/")[1])
            body = json.loads(request.post_data) if request.post_data else {}
            if "/auth/v1/" in path:
                result = self._auth(path.split("/auth/v1/")[1], body, request)
            else:
                result = self._rest(path.split("/rest/v1/")[1], request.method, query, body, request)
        except Refuse as refusal:
            return route.fulfill(status=refusal.status, json=refusal.body, headers=CORS)
        route.fulfill(status=200, json=result, headers=CORS)

    def _me(self, request):
        return self._who(request.headers.get("authorization", "").removeprefix("Bearer "))

    def _who(self, token):
        try:
            middle = token.split(".")[1]
            return json.loads(base64.urlsafe_b64decode(middle + "=" * (-len(middle) % 4))).get("sub")
        except (IndexError, ValueError):
            return None

    # -------------------------------------------------------------- accounts

    def add_user(self, email, password, username=None, full_name=None, home_gym=None):
        user = {"id": str(uuid.uuid4()), "password": password, "confirmed": not self.confirm_email}
        if username:
            self._insert_profile({"id": user["id"], "username": username, "full_name": full_name, "home_gym": home_gym or None, "email": email})
        self.users[email] = user
        return user["id"]

    def _insert_profile(self, row):
        if any(p["username"] == row["username"] for p in self.tables["profiles"]):
            raise Refuse(409, "23505", "duplicate key")
        self.tables["profiles"].append({"bio": "", "avatar_url": None, "phone": None, "email": None, "home_gym": None, "created_at": now(), **row})

    def _login(self, email):
        user = {"id": self.users[email]["id"], "email": email, "aud": "authenticated", "role": "authenticated", "app_metadata": {}, "user_metadata": {}, "created_at": now(), "identities": [{}]}
        expires = int(time.time()) + 3600
        part = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
        token = ".".join([part({"alg": "HS256", "typ": "JWT"}), part({"sub": user["id"], "exp": expires, "role": "authenticated"}), "c2ln"])
        return {"access_token": token, "refresh_token": uuid.uuid4().hex, "expires_in": 3600, "expires_at": expires, "token_type": "bearer", "user": user}

    def _auth(self, path, body, request):
        if path == "signup":
            if body["email"] in self.users:
                raise Refuse(422, "user_already_exists")
            self.add_user(body["email"], body["password"], **body["data"])
            login = self._login(body["email"])
            return login["user"] if self.confirm_email else login
        if path == "token":
            user = self.users.get(body.get("email"))
            if not user or user["password"] != body["password"]:
                raise Refuse(400, "invalid_credentials")
            if not user["confirmed"]:
                raise Refuse(400, "email_not_confirmed")
            return self._login(body["email"])
        if path == "logout":
            return {}
        raise Refuse(404, "unexpected", path)

    # -------------------------------------------------------------- tables

    def _rest(self, path, method, query, body, request):
        me = self._me(request)
        if not self.set_up:
            raise Refuse(404, "PGRST202" if path.startswith("rpc/") else "PGRST205", "not in the schema cache")
        if path.startswith("rpc/"):
            result = self._rpc(path[4:], body, me)
            return self._select("climbs", result, dict(query), me) if path == "rpc/gym_feed" else result
        assert me, f"{method} {path} without logging in"
        rows = self.tables[path]
        if method == "POST":
            if path == self.refuse_table:
                raise Refuse(403, "42501", "row-level security")
            return self._insert(path, body, dict(query).get("on_conflict"), "ignore-duplicates" in request.headers.get("prefer", ""))
        found = [r for r in rows if self._visible(path, r, me) and all(self._match(r, k, v) for k, v in query)]
        if method == "GET":
            return self._select(path, found, dict(query), me)
        if method == "PATCH":
            if path == "profiles" and any(p["username"] == body.get("username") and p not in found for p in rows):
                raise Refuse(409, "23505", "duplicate key")
            for row in found:
                row.update(body)
        if method == "DELETE":
            gone = {id(r) for r in found}
            self.tables[path] = [r for r in rows if id(r) not in gone]
        return None

    def _insert(self, table, row, conflict, ignore):
        if table == "profiles":
            return self._insert_profile(row)
        same = [r for r in self.tables[table] if conflict and all(r[k] == row[k] for k in conflict.split(","))]
        if not same:
            row = {"id": str(uuid.uuid4()), "created_at": now(), **row}
            self.tables[table].insert(0, row)
            if table in ("messages", "chat_accepts"):
                self.announce(table, row)
        elif not ignore:
            same[0].update(row)

    def _visible(self, table, row, me):
        if table == "climbs":
            hidden = any({b["blocker_id"], b["blocked_id"]} == {me, row["user_id"]} for b in self.tables["blocks"])
            return row["user_id"] == me or (not row["is_draft"] and not row["deleted_at"] and row["audience"] == "everyone" and not hidden)
        if table == "messages":
            pair = {row["sender_id"], row["recipient_id"]}
            return me in pair and not any({b["blocker_id"], b["blocked_id"]} == pair for b in self.tables["blocks"])
        if table == "chat_accepts":
            return me in (row["user_id"], row["other_id"])
        if table == "chat_reads":
            return row["user_id"] == me
        if table == "groups":
            return row["is_public"] or any(m["group_id"] == row["id"] and m["user_id"] == me for m in self.tables["group_members"])
        return True

    def _match(self, row, key, value):
        if key in ("select", "order", "limit", "offset", "on_conflict", "columns"):
            return True
        if key == "or" and value.startswith("(sender_id."):
            return True  # _visible has already seen to that
        if key == "or":
            wanted = re.search(r'"%(.*?)%"', value).group(1).lower()
            return wanted in row["username"].lower() or wanted in row["full_name"].lower()
        kind, _, value = value.partition(".")
        have = row[key]
        text = str(have).lower() if isinstance(have, bool) else str(have)
        if kind == "eq":
            return text == value
        if kind == "neq":
            return text != value
        if kind == "in":
            return text in value.strip("()").replace('"', "").split(",")
        if kind == "gte":
            when = lambda t: datetime.datetime.fromisoformat(t.replace("Z", "+00:00"))
            return when(have) >= when(value)
        raise Refuse(400, "unexpected", f"{key}={kind}")

    def _select(self, table, rows, query, me):
        chosen = query.get("select", "")
        if table == "profiles":
            assert "email" not in chosen and "phone" not in chosen and "*" not in chosen, "the database refuses these columns"
            rows = [{k.strip(): r[k.strip()] for k in chosen.split(",")} for r in rows]
        for inner, key in (("likes", "climb_id"), ("comments", "climb_id"), ("group_members", "group_id")):
            if f"{inner}(" in chosen:
                rows = [{**r, inner: [x for x in self.tables[inner] if x[key] == r["id"]]} for r in rows]
        if "order" in query:
            field = query["order"].split(",")[0].split(".")[0]
            rows = sorted(rows, key=lambda r: r[field], reverse="desc" in query["order"])
        start = int(query.get("offset", 0))
        return rows[start:start + int(query.get("limit", 1000))]

    def _rpc(self, name, body, me):
        if name == "username_available":
            return not any(p["username"] == body["name"] for p in self.tables["profiles"])
        if name == "my_profile":
            return [p for p in self.tables["profiles"] if p["id"] == me]
        if name == "join_group":
            group = next((g for g in self.tables["groups"] if g["invite_code"] == body["code"]), None)
            if group:
                self._insert("group_members", {"group_id": group["id"], "user_id": me}, "group_id,user_id", True)
            return group and group["id"]
        if name == "gym_feed":
            homes = {p["id"]: (p["home_gym"] or "").lower() for p in self.tables["profiles"]}
            home = homes[me]
            found = [c for c in self.tables["climbs"] if self._visible("climbs", c, me) and not c["is_draft"] and not c["deleted_at"]
                     and c["audience"] == "everyone" and home and home in ((c["gym_name"] or "").lower(), homes[c["user_id"]])]
            return sorted(found, key=lambda c: c["created_at"], reverse=True)[:50]
        if name == "delete_my_account":
            self.users = {e: u for e, u in self.users.items() if u["id"] != me}
            for table in TABLES:
                owner = {"profiles": "id", "follows": "follower_id", "groups": "created_by", "blocks": "blocker_id", "reports": "reporter_id", "messages": "sender_id"}.get(table, "user_id")
                self.tables[table] = [r for r in self.tables[table] if r[owner] != me]
            return None
        raise Refuse(404, "unexpected", name)

    # -------------------------------------------------------------- files

    def _storage(self, route, path):
        request = route.request
        send = lambda data, status=200: route.fulfill(status=status, json=data, headers=CORS)
        if request.method == "GET":
            name = path.split("?")[0]
            return route.fulfill(path=str(PUBLIC / "demo" / ("cave.jpg" if name.endswith(".jpg") else "slab.mp4")), headers=CORS)
        if not self.bucket_ready:
            return send({"statusCode": "404", "error": "Bucket not found", "message": "Bucket not found"}, 400)
        if path.startswith("object/sign/"):
            wanted = json.loads(request.post_data)["paths"]
            return send([{"path": p, "signedURL": f"/object/sign/climb-videos/{p}?token=t" if p in self.files else None,
                          "error": None if p in self.files else "not found"} for p in wanted])
        if path.startswith("object/list/"):
            folder = json.loads(request.post_data)["prefix"]
            bucket = path.split("/")[2]
            return send([{"name": f.split("/")[-1], "id": f} for f in sorted(self.files)
                         if f.startswith(f"{folder}/") and (f in self.avatars) == (bucket == "avatars")])
        if request.method == "DELETE":
            gone = json.loads(request.post_data)["prefixes"]
            self.files -= set(gone)
            return send([{"name": g} for g in gone])
        bucket, name = path.removeprefix("object/").split("/", 1)
        self.files.add(name)
        if bucket == "avatars":
            self.avatars.add(name)
        return send({"Key": f"{bucket}/{name}", "Id": name, "path": name})


