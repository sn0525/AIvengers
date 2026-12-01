# -*- coding: utf-8 -*-
"""AI API呼び出し（サーバサイド）。どのAIでも .env の設定だけで切り替えられる。

再試行の仕様：
- 自動で再試行するのは「タイムアウト」のみ（config.RETRY 回）。
- HTTP 429/5xx は自動再試行せず、すぐ AiError を返す。AiError.retryable=True は
  「利用者が画面の再試行ボタンで再送してよい」という意味であり、サーバが自動で再送する意味ではない。
"""
import json, socket, time, urllib.request, urllib.error
import config


class AiError(Exception):
    def __init__(self, code, message, retryable=True, status=502):
        super().__init__(message)
        self.code, self.message, self.retryable, self.status = code, message, retryable, status


def _normalize(messages):
    """同じroleが連続する場合は結合し、先頭をuserにする（Claude等の仕様対策）"""
    out = []
    for m in messages:
        if out and out[-1]["role"] == m["role"]:
            out[-1]["content"] += "\n\n" + m["content"]
        else:
            out.append({"role": m["role"], "content": m["content"]})
    while out and out[0]["role"] != "user":
        out.pop(0)
    return out


def _post(url, headers, payload):
    req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"),
                                 headers={"Content-Type": "application/json", **headers}, method="POST")
    with urllib.request.urlopen(req, timeout=config.TIMEOUT_SEC) as r:
        return json.loads(r.read().decode("utf-8"))


def chat(system, messages):
    """戻り値: {"text","latency_ms","prompt_tokens","completion_tokens"}"""
    if config.api_key_missing():
        raise AiError("API_KEY_MISSING",
                      ".env の AIVENGERS_API_KEY（.env.example の「APIキー入力」の場所）にAPIキーを設定して、サーバを再起動してください",
                      retryable=False, status=500)
    msgs = _normalize(messages)
    base = config.BASE_URL.rstrip("/")
    last = None
    for attempt in range(config.RETRY + 1):
        t0 = time.time()
        try:
            if config.PROVIDER == "anthropic":
                data = _post(base + "/v1/messages",
                             {"x-api-key": config.API_KEY, "anthropic-version": "2023-06-01"},
                             {"model": config.MODEL, "max_tokens": config.MAX_TOKENS, "system": system, "messages": msgs})
                text = "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text")
                u = data.get("usage", {})
                pt, ct = u.get("input_tokens"), u.get("output_tokens")
            else:
                data = _post(base + "/chat/completions",
                             {"Authorization": "Bearer " + config.API_KEY},
                             {"model": config.MODEL, "max_tokens": config.MAX_TOKENS,
                              "messages": [{"role": "system", "content": system}] + msgs})
                text = data["choices"][0]["message"]["content"]
                u = data.get("usage", {})
                pt, ct = u.get("prompt_tokens"), u.get("completion_tokens")
            return {"text": text, "latency_ms": int((time.time() - t0) * 1000), "prompt_tokens": pt, "completion_tokens": ct}
        except (socket.timeout, TimeoutError):
            last = AiError("AI_TIMEOUT", "AIの応答がありませんでした。もう一度お試しください")
        except urllib.error.HTTPError as e:
            detail = ""
            try:
                detail = e.read().decode("utf-8", "replace")[:300]
            except Exception:
                pass
            if e.code in (401, 403):
                raise AiError("AI_AUTH_ERROR", "APIキーが正しくありません（%d）。.env のAPIキーを確認してください" % e.code, False, 502)
            raise AiError("AI_API_ERROR", "AI APIがエラーを返しました（%d）%s" % (e.code, (": " + detail) if detail else ""), e.code >= 500 or e.code == 429)
        except urllib.error.URLError as e:
            if isinstance(getattr(e, "reason", None), (socket.timeout, TimeoutError)):
                last = AiError("AI_TIMEOUT", "AIの応答がありませんでした。もう一度お試しください")
            else:
                raise AiError("AI_API_ERROR", "AI APIに接続できません: %s" % e.reason)
        except (KeyError, IndexError, ValueError):
            raise AiError("AI_API_ERROR", "AI APIの応答の形式を解釈できませんでした（BASE_URL・MODELの設定を確認してください）", False)
    raise last
