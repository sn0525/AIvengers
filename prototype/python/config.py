# -*- coding: utf-8 -*-
"""Aivengers 設定。APIキーなどの値は .env（または環境変数）から読み込む。
コード内にAPIキーは書かない（チケット#1784）。APIキーは .env の AIVENGERS_API_KEY に「APIキー入力」と書いてある場所へ入れる。
"""
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

def _load_dotenv(path):
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))

_load_dotenv(os.path.join(BASE_DIR, ".env"))

PROVIDER = os.environ.get("AIVENGERS_PROVIDER", "openai_compatible")
API_KEY = os.environ.get("AIVENGERS_API_KEY", "")
BASE_URL = os.environ.get("AIVENGERS_BASE_URL", "https://api.deepseek.com/v1")
MODEL = os.environ.get("AIVENGERS_MODEL", "deepseek-chat")

HOST = os.environ.get("AIVENGERS_HOST", "127.0.0.1")
PORT = int(os.environ.get("AIVENGERS_PORT", "8000"))
DB_PATH = os.environ.get("AIVENGERS_DB", os.path.join(BASE_DIR, "aivengers.db"))

TIMEOUT_SEC = 60          # AIの応答を待つ上限（秒）
RETRY = 1                 # 自動再試行の回数。対象はタイムアウトのみ（429/5xxは再試行しない）
HISTORY_LIMIT = 10        # AIに渡す会話履歴の件数
MAX_MESSAGE_CHARS = 4000  # 1回の質問の文字数上限
MAX_TOKENS = 1500         # 1回の回答の最大トークン数
WHY_HINT = True           # 回答に「なぜ必要か」を添えさせる（#1834）

PLACEHOLDER = "APIキー入力"

def api_key_missing():
    return (not API_KEY) or API_KEY.strip() == PLACEHOLDER
