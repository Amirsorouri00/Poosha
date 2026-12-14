"""Media storage: local disk by default, any S3-compatible bucket when POOSHA_S3_* is set."""
import os
from . import config as C

_s3 = None
if C.env("S3_ENDPOINT"):
    import boto3
    _s3 = boto3.client("s3", endpoint_url=C.env("S3_ENDPOINT"), aws_access_key_id=C.env("S3_KEY"), aws_secret_access_key=C.env("S3_SECRET"))


def put(key: str, data: bytes, content_type: str, base: str | None = None) -> str:
    if _s3:
        _s3.put_object(Bucket=C.env("S3_BUCKET"), Key=key, Body=data, ContentType=content_type)
        return C.env("S3_PUBLIC_URL").rstrip("/") + "/" + key
    path = os.path.join(C.MEDIA_DIR, key)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data)
    # Without a configured public URL, answer with the address the client used (a phone on the Wi-Fi cannot open 127.0.0.1).
    return f"{(base if base and not C.env('PUBLIC_URL') else C.PUBLIC_URL).rstrip('/')}/media/{key}"


def remove(key: str):
    if _s3:
        _s3.delete_object(Bucket=C.env("S3_BUCKET"), Key=key)
    else:
        try:
            os.remove(os.path.join(C.MEDIA_DIR, key))
        except FileNotFoundError:
            pass
