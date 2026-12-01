# -*- coding: utf-8 -*-
"""AI API接続テスト（チケット#1784）。 使い方: python test_connection.py "質問文"
応答が返ること、応答時間・トークン量を表示する。APIキーがコードに無いことも確認する。"""
import sys, os, re
import config, ai_client

def check_no_hardcoded_key():
    pat = re.compile(r"(sk-[A-Za-z0-9_\-]{20,}|AIza[0-9A-Za-z_\-]{30,})")
    bad = []
    for fn in os.listdir(config.BASE_DIR):
        if fn.endswith((".py", ".html", ".sql", ".md")):
            with open(os.path.join(config.BASE_DIR, fn), encoding="utf-8") as f:
                if pat.search(f.read()):
                    bad.append(fn)
    return bad

if __name__ == "__main__":
    q = sys.argv[1] if len(sys.argv) > 1 else "こんにちは。1+1はいくつですか？一文で答えてください。"
    print("プロバイダ:", config.PROVIDER, "/ モデル:", config.MODEL, "/ 接続先:", config.BASE_URL)
    bad = check_no_hardcoded_key()
    print("コード内のAPIキー直書き:", "あり → " + ", ".join(bad) if bad else "なし（OK）")
    try:
        r = ai_client.chat("あなたは親切なアシスタントです。", [{"role": "user", "content": q}])
    except ai_client.AiError as e:
        print("失敗:", e.code, e.message); sys.exit(1)
    print("応答:", r["text"])
    print("応答時間: %d ms / 入力トークン: %s / 出力トークン: %s" % (r["latency_ms"], r["prompt_tokens"], r["completion_tokens"]))
    print("接続テスト成功")
