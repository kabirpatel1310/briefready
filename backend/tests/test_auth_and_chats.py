"""Tests for auth, password complexity, profile management, and saved chat history."""

from pathlib import Path

from fastapi.testclient import TestClient

from app import main


def _setup_temp_db(monkeypatch, tmp_path: Path) -> None:
    db_file = tmp_path / "test_auth.db"
    monkeypatch.setenv("ENABLE_ACCOUNTS", "true")
    monkeypatch.setenv("AUTH_DB_PATH", str(db_file))
    monkeypatch.setenv("AUTH_SECRET_KEY", "test-secret-key-for-unit-tests")
    main.limiter.enabled = False


def test_password_validation_rules(monkeypatch, tmp_path: Path) -> None:
    _setup_temp_db(monkeypatch, tmp_path)
    client = TestClient(main.app)

    bad_passwords = [
        "Ab1!",         # too short (<6)
        "abcdef1!",     # no uppercase
        "ABCDEF1!",     # no lowercase
        "Abcdef!",      # no digit
        "Abcdef12",     # no special char
    ]
    for pw in bad_passwords:
        res = client.post(
            "/auth/signup",
            json={"name": "Tiya", "email": "tiya@example.com", "password": pw},
        )
        assert res.status_code == 422

    ok = client.post(
        "/auth/signup",
        json={"name": "Tiya", "email": "tiya@example.com", "password": "Abc1!x"},
    )
    assert ok.status_code == 200
    data = ok.json()
    assert data["token"]
    assert data["user"]["email"] == "tiya@example.com"


def test_auth_profile_chats_and_delete(monkeypatch, tmp_path: Path) -> None:
    _setup_temp_db(monkeypatch, tmp_path)
    client = TestClient(main.app)

    # 1. Signup
    signup = client.post(
        "/auth/signup",
        json={
            "name": "Tiya Rai",
            "email": "tiya.rai@example.com",
            "password": "Pass1!word",
            "role_title": "AI Lead",
        },
    )
    assert signup.status_code == 200
    token = signup.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Update profile name & password
    patch = client.patch(
        "/auth/me",
        headers=headers,
        json={
            "name": "Tiya R.",
            "role_title": "Backend Lead",
            "current_password": "Pass1!word",
            "new_password": "New9@Pass",
        },
    )
    assert patch.status_code == 200
    assert patch.json()["name"] == "Tiya R."
    assert patch.json()["role_title"] == "Backend Lead"

    # 3. Logout revokes old token
    out = client.post("/auth/logout", headers=headers)
    assert out.status_code == 200
    assert client.get("/auth/me", headers=headers).status_code == 401

    # 4. Login with updated password
    login = client.post(
        "/auth/login",
        json={"email": "tiya.rai@example.com", "password": "New9@Pass"},
    )
    assert login.status_code == 200
    token2 = login.json()["token"]
    headers2 = {"Authorization": f"Bearer {token2}"}

    # 5. Create, list, update, delete saved chat
    created = client.post(
        "/chats",
        headers=headers2,
        json={
            "title": "Bakery Website",
            "request_text": "Build a 3-page website for my bakery.",
            "reply_text": "",
            "analysis": {"mode": "rules_only", "request_type": "website"},
            "approved": False,
        },
    )
    assert created.status_code == 200
    chat_id = created.json()["id"]

    listed = client.get("/chats", headers=headers2)
    assert listed.status_code == 200
    assert len(listed.json()) == 1

    updated = client.patch(
        f"/chats/{chat_id}",
        headers=headers2,
        json={"title": "Bakery Website v2", "approved": True},
    )
    assert updated.status_code == 200
    assert updated.json()["approved"] is True
    assert updated.json()["title"] == "Bakery Website v2"

    deleted_chat = client.delete(f"/chats/{chat_id}", headers=headers2)
    assert deleted_chat.status_code == 200
    assert client.get("/chats", headers=headers2).json() == []

    # 6. Delete account
    deleted_acc = client.delete("/auth/me", headers=headers2)
    assert deleted_acc.status_code == 200
    assert client.get("/auth/me", headers=headers2).status_code == 401
