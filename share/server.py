# Shares the game with the same Wi-Fi. "Start server.command" runs this.
import sys, os
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

class Server(ThreadingHTTPServer):
    request_queue_size = 256 # Python normally lets only 5 wait in line, so a browser asking for every file at once could lose one
    daemon_threads = True

class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1" # reuse connections, instead of opening a new one for each file
    timeout = 30
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache") # always check for a newer copy
        super().end_headers()

game = os.path.join(os.path.dirname(os.path.abspath(__file__)), "steel-and-sky")
Server((sys.argv[1], int(sys.argv[2])), partial(Handler, directory=game)).serve_forever()
