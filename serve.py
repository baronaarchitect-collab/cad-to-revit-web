#!/usr/bin/env python3
"""Servidor estático mínimo para la web app CAD -> Modelo MEP.
   Uso:  python serve.py   ->  http://localhost:8010
"""
import http.server, socketserver, os

PORT = int(os.environ.get("PORT", "8010"))
os.chdir(os.path.dirname(os.path.abspath(__file__)))

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

with socketserver.TCPServer(("", PORT), Handler) as httpd:
    print(f"CAD -> Modelo MEP en  http://localhost:{PORT}")
    httpd.serve_forever()
