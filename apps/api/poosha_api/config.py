import os, secrets

def env(k: str, d: str = "") -> str:
    return os.getenv("POOSHA_" + k, d)

DEV = env("DEV", "1") == "1"
DB_URL = env("DB_URL", "sqlite:///poosha.db")
def _dev_secret() -> str:
    # Dev: a random key kept in a gitignored file, so tokens survive restarts but nobody can forge them from this public repo.
    from pathlib import Path
    f = Path(__file__).resolve().parent.parent / ".jwt-secret"
    if not f.exists():
        f.write_text(secrets.token_hex(32))
        f.chmod(0o600)
    return f.read_text().strip()


JWT_SECRET = env("JWT_SECRET") or (_dev_secret() if DEV else secrets.token_hex(32))
PUBLIC_URL = env("PUBLIC_URL", "http://127.0.0.1:8000").rstrip("/")
MEDIA_DIR = env("MEDIA_DIR", "media")
CORS = [o for o in env("CORS", "http://localhost:3000,http://127.0.0.1:3000,http://localhost:8081").split(",") if o]
GOOGLE_CLIENT_IDS = [x for x in env("GOOGLE_CLIENT_IDS").split(",") if x]
LLM_URL = env("LLM_URL", "http://127.0.0.1:11434/v1").rstrip("/")
LLM_MODEL = env("LLM_MODEL", "qwen2.5:7b")
VISION_MODEL = env("VISION_MODEL", "qwen2.5vl:7b")
LLM_KEY = env("LLM_KEY")
# Stylist model: may be a separate local server (e.g. the fine-tuned MLX model); defaults to the LLM above.
STYLE_URL = env("STYLE_URL", LLM_URL).rstrip("/")
STYLE_MODEL = env("STYLE_MODEL", LLM_MODEL)
