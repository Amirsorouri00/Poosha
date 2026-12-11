import os, secrets

def env(k: str, d: str = "") -> str:
    return os.getenv("POOSHA_" + k, d)

DEV = env("DEV", "1") == "1"
DB_URL = env("DB_URL", "sqlite:///poosha.db")
JWT_SECRET = env("JWT_SECRET") or (secrets.token_hex(32) if not DEV else "dev-only-secret-change-me-0123456789abcdef")
PUBLIC_URL = env("PUBLIC_URL", "http://127.0.0.1:8000").rstrip("/")
MEDIA_DIR = env("MEDIA_DIR", "media")
CORS = [o for o in env("CORS", "http://localhost:3000,http://127.0.0.1:3000,http://localhost:8081").split(",") if o]
GOOGLE_CLIENT_IDS = [x for x in env("GOOGLE_CLIENT_IDS").split(",") if x]
LLM_URL = env("LLM_URL", "http://127.0.0.1:11434/v1").rstrip("/")
LLM_MODEL = env("LLM_MODEL", "qwen2.5:3b")
VISION_MODEL = env("VISION_MODEL", "qwen2.5vl:3b")
LLM_KEY = env("LLM_KEY")
