"""Private loopback-only dev server; no public hosting or auth claims.
Default mode is provider-free. Run python server/serve.py --port 8765.
"""
import argparse,http.server,json,os,pathlib,mimetypes,sys
from urllib.parse import urlparse
import merchant_feed
import accounts
import gateway
import local_ocr
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Handler(http.server.BaseHTTPRequestHandler):
 def json(self,status,data):
  body=json.dumps(data,ensure_ascii=False).encode();self.send_response(status);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(body)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.end_headers();self.wfile.write(body)
 def valid_host(self):
  host=self.headers.get('Host','').split(':')[0];return host in ('127.0.0.1','localhost')
 def receipt_enabled(self):
  try:
   policy=json.loads((ROOT/'release-policy.json').read_text());return type(policy.get('version')) is int and policy['version']==1 and policy.get('receiptIntake') is True
  except (OSError,ValueError,AttributeError):return False
 def do_GET(self):
  if not self.valid_host():return self.json(403,{'error':'Loopback only.'})
  if getattr(self.server,'beta',False):
   if self.path=='/':
    self.send_response(303);self.send_header('Location','/account/');self.end_headers();return
   if self.path in ('/index.html','/lab/','/server/lab.html'):return self.json(404,{})
  if self.path=='/account/release-policy.json':self.path='/release-policy.json'
  if self.path.startswith('/account/'):return accounts.handle(self,ROOT)
  path=urlparse(self.path).path
  device_files = {
   '/device/style.js': ROOT/'device/style.js',
   '/device/runtime.js': ROOT/'node_modules/@wllama/wllama/esm/index.min.js',
   '/device/wllama.wasm': ROOT/'node_modules/@wllama/wllama/esm/wasm/wllama.wasm',
  }
  if path in device_files:
   asset = device_files[path]
   if not asset.is_file():return self.json(404,{'error':'Install the pinned browser runtime with npm ci.'})
   data = asset.read_bytes()
   self.send_response(200)
   self.send_header('Content-Type','application/wasm' if path.endswith('.wasm') else 'application/javascript')
   self.send_header('Content-Length',str(len(data)))
   self.end_headers()
   self.wfile.write(data)
   return
  if path=='/api/merchant-feed' or path.startswith('/api/merchant-listing/'):
   return merchant_feed.serve(self,path)
  if path=='/api/status':return self.json(200,{'enabled':False,'vision':False,'aliases':[],'localOcr':local_ocr.enabled() and self.receipt_enabled()})
  if path=='/':path='/index.html'
  if path=='/lab/':path='/server/lab.html'
  rel=path.lstrip('/');p=(ROOT/rel).resolve()
  allowed=rel in ('index.html','release-policy.json') or rel=='server/lab.html' or (rel.startswith(('src/','assets/','vendor/')) and p.suffix in ('.js','.css','.webp','.png','.jpg'))
  if not allowed or ROOT not in p.parents or not p.is_file():return self.json(404,{'error':'Not found.'})
  data=p.read_bytes();self.send_response(200);self.send_header('Content-Type',mimetypes.guess_type(p)[0] or 'application/octet-stream');self.send_header('Content-Length',str(len(data)));self.send_header('X-Content-Type-Options','nosniff');self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(data)
 def do_POST(self):
  if not self.valid_host():return self.json(403,{'error':'Loopback only.'})
  if self.path.startswith('/account/'):return accounts.handle(self,ROOT)
  origin=self.headers.get('Origin');host=self.headers.get('Host');
  if origin not in ('http://'+host,None) or self.headers.get('Sec-Fetch-Site') not in ('same-origin','none',None):return self.json(403,{'error':'Same-origin requests only.'})
  if self.headers.get('Content-Type','').split(';')[0]!='application/json':return self.json(415,{'error':'JSON only.'})
  if self.path=='/api/catalog-lookup':
   try:
    n=int(self.headers.get('Content-Length',0))
    if not 0<n<=16000:return self.json(413,{})
    return self.json(200,merchant_feed.lookup(json.loads(self.rfile.read(n))['url']))
   except (ValueError,KeyError,TypeError):return self.json(400,{})
  if self.path=='/api/local-ocr':
   if not self.receipt_enabled() or not local_ocr.enabled():return self.json(503,{'error':'Local receipt OCR disabled.'})
   try:
    n=int(self.headers.get('Content-Length','0'))
    if not 0<n<=10_700_000:return self.json(413,{'error':'Receipt image too large.'})
    return self.json(200,local_ocr.recognize(gateway.strict_json(self.rfile.read(n))))
   except (ValueError,TypeError,local_ocr.OCRError) as e:return self.json(400,{'error':str(e) if isinstance(e,local_ocr.OCRError) else 'Invalid receipt request.'})
   except Exception:return self.json(500,{'error':'Local OCR failed.'})
  if self.path not in ('/api/style','/api/compare','/api/vision'):return self.json(404,{'error':'Not found.'})
  return self.json(401 if gateway.enabled() else 503,{'error':'Signed-in account required.'})
 def log_message(self,fmt,*args):pass # no payloads/keys
class PrivateServer(http.server.ThreadingHTTPServer):
 def handle_error(self,request,client_address):pass # never log private input or exception content
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--port',type=int,default=8765);a=parser.parse_args();print(f'Poosha private local preview: http://127.0.0.1:{a.port}/ ; Lab: /lab/');server=PrivateServer(('127.0.0.1',a.port),Handler);server.tryon_engine=accounts.tryon.configured_engine();server.serve_forever()
