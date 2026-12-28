"""Local static preview with single-range MP3 and MP4 requests for browser seeking."""
import argparse
import os
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

class Preview(SimpleHTTPRequestHandler):
    def send_error(self, code, message=None, explain=None):
        page = os.path.join(self.directory, "404.html")
        if code != 404 or not os.path.isfile(page):
            return super().send_error(code, message, explain)
        with open(page, "rb") as stream:
            self.send_response(404)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(os.fstat(stream.fileno()).st_size))
            self.end_headers()
            if self.command != "HEAD":
                super().copyfile(stream, self.wfile)

    def send_head(self):
        self.remaining = None
        path = self.translate_path(self.path)
        requested = self.headers.get("Range")
        if not requested or not path.lower().endswith((".mp3", ".mp4")) or not os.path.isfile(path):
            return super().send_head()
        match = re.fullmatch(r"bytes=(\d*)-(\d*)", requested)
        if not match or not any(match.groups()):
            return super().send_head()
        size = os.path.getsize(path)
        a, b = match.groups()
        start = int(a) if a else max(0, size - int(b))
        end = min(int(b), size-1) if a and b else size-1
        if start > end:
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.end_headers()
            return None
        stream = open(path, "rb")
        stream.seek(start)
        self.remaining = end-start+1
        self.send_response(206)
        self.send_header("Accept-Ranges","bytes")
        self.send_header("Content-Type",self.guess_type(path))
        self.send_header("Content-Range",f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length",str(self.remaining))
        self.end_headers()
        return stream

    def copyfile(self, source, output):
        if self.remaining is None:
            return super().copyfile(source,output)
        while self.remaining:
            chunk = source.read(min(self.remaining,65536))
            if not chunk:
                break
            output.write(chunk)
            self.remaining -= len(chunk)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("port",type=int, nargs="?",default=4322)
    parser.add_argument("--directory",default="dist")
    args = parser.parse_args()
    # Astro 每页会并行请求多个脚本、字体和图片。
    ThreadingHTTPServer.request_queue_size = 128
    ThreadingHTTPServer(("127.0.0.1",args.port),partial(Preview,directory=args.directory)).serve_forever()
