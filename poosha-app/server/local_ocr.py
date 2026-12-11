"""Opt-in same-machine receipt OCR. No provider, disk image, network or shell.
Tesseract and language packs are separately installed Apache-2.0 dependencies.
"""
import base64, binascii, io, os, shutil, subprocess, threading
from functools import lru_cache
try:
    from PIL import Image, ImageOps
except ImportError:
    Image = ImageOps = None

MAX_BYTES = 8_000_000
MAX_PIXELS = 16_000_000
MAX_TEXT = 24_000
LOCK = threading.BoundedSemaphore(1)
LANGS = {'fa': 'fas+eng', 'en': 'eng'}
class OCRError(Exception): pass

@lru_cache(maxsize=1)
def engine():
    if Image is None: return None
    binary = shutil.which('tesseract')
    if not binary: return None
    try:
        p = subprocess.run([binary, '--list-langs'], capture_output=True, timeout=4, check=True)
        if not {'fas','eng'} <= set(p.stdout.decode('utf-8', 'replace').splitlines()): return None
        return binary
    except (OSError, subprocess.SubprocessError): return None

def enabled():
    return os.getenv('POOSHA_ENABLE_LOCAL_OCR') == '1' and bool(engine())

def recognize(payload):
    if not enabled(): raise OCRError('OCR unavailable.')
    if not isinstance(payload,dict) or set(payload) != {'image','language','consent'} or payload['consent'] is not True: raise OCRError('Explicit local processing approval required.')
    lang=payload['language']; src=payload['image']
    if not isinstance(lang,str) or lang not in LANGS: raise OCRError('Unsupported language.')
    if not isinstance(src,str) or len(src) > (MAX_BYTES*4//3+100): raise OCRError('Image too large or invalid.')
    header,sep,data=src.partition(','); formats={'data:image/png;base64':'PNG','data:image/jpeg;base64':'JPEG','data:image/webp;base64':'WEBP'}
    if not sep or header not in formats: raise OCRError('Invalid image type.')
    if not LOCK.acquire(blocking=False): raise OCRError('OCR busy; try again.')
    try:
        try:
            raw=base64.b64decode(data,validate=True)
            if not raw or len(raw)>MAX_BYTES: raise ValueError()
            with Image.open(io.BytesIO(raw)) as img:
                if img.format!=formats[header] or img.width*img.height>MAX_PIXELS or getattr(img,'n_frames',1)!=1: raise ValueError()
                img=ImageOps.exif_transpose(img).convert('RGB')
                img.thumbnail((3000,3000)); gray=ImageOps.autocontrast(img.convert('L'))
                # Rebuild pixels without EXIF, ICC, comments, filenames or original container metadata.
                out=io.BytesIO(); Image.frombytes('L',gray.size,gray.tobytes()).save(out,'PNG')
        except (ValueError, OSError, binascii.Error, Image.DecompressionBombError): raise OCRError('Invalid or oversized receipt image.') from None
        try:
            # Restrict inherited environment: provider secrets never reach the OCR child.
            env={k:os.environ[k] for k in ('PATH','LANG','LC_ALL','TESSDATA_PREFIX','LD_LIBRARY_PATH') if k in os.environ};env['OMP_THREAD_LIMIT']='2'
            p=subprocess.run([engine(),'stdin','stdout','-l',LANGS[lang],'--psm','6'],input=out.getvalue(),capture_output=True,timeout=20,env=env,check=True)
            text=p.stdout.decode('utf-8','replace').replace('\x00','').strip()
            if len(text)>MAX_TEXT: raise OCRError('Receipt text exceeds review limit.')
            return {'version':1,'source':'local-tesseract','text':text,'requiresReview':True}
        except subprocess.TimeoutExpired: raise OCRError('OCR timed out; use text entry or retry manually.') from None
        except (OSError,subprocess.CalledProcessError): raise OCRError('OCR failed; use text entry.') from None
    finally: LOCK.release()
