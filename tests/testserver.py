"""Testserver: liefert das Programm aus und spielt unter /fs/ den gemeinsamen Ordner X:\\QM-Handbuch nach (binärsicher)."""
import http.server, time, json, os, urllib.parse
store = {}
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'), **k)
    def log_message(s, *a): pass
    def do_GET(s):
        if s.path.startswith('/fs/?list='):
            pre = urllib.parse.unquote(s.path[len('/fs/?list='):])
            names = [k[len(pre):] for k in store if k.startswith(pre)]
            s.send_response(200); s.end_headers(); s.wfile.write(json.dumps(names).encode()); return
        if s.path.startswith('/fs/'):
            k = urllib.parse.unquote(s.path[4:]); v = store.get(k, (b'', 0))
            s.send_response(200); s.send_header('X-Mod', str(v[1])); s.send_header('Content-Type', 'application/octet-stream'); s.end_headers(); s.wfile.write(v[0]); return
        super().do_GET()
    def do_DELETE(s):
        k = urllib.parse.unquote(s.path[4:])
        if k in store: del store[k]; s.send_response(200)
        else: s.send_response(404)
        s.end_headers()
    def do_PUT(s):
        k = urllib.parse.unquote(s.path[4:]); n = int(s.headers['Content-Length']); store[k] = (s.rfile.read(n), int(time.time() * 1000))
        s.send_response(200); s.end_headers()
http.server.ThreadingHTTPServer(('0.0.0.0', int(__import__('os').environ.get('QMPORT', '8765'))), H).serve_forever()
