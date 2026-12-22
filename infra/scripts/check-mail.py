"""Local delivery exercise by default. Remote mode only negotiates TLS and authenticates."""
import argparse
import os
import smtplib
import socketserver
import ssl
import threading
from email.message import EmailMessage


class Capture(socketserver.StreamRequestHandler):
    def handle(self):
        self.wfile.write(b"220 local capture\r\n")
        while line := self.rfile.readline(8192):
            command = line.split()[0].upper()
            if command == b"QUIT":
                self.wfile.write(b"221 bye\r\n")
                return
            if command == b"DATA":
                self.wfile.write(b"354 send\r\n")
                while data := self.rfile.readline(8192):
                    if data == b".\r\n":
                        break
                    self.server.payload.extend(data)
            self.wfile.write(b"250 OK\r\n")


def local_delivery():
    with socketserver.TCPServer(("127.0.0.1", 0), Capture) as server:
        server.payload = bytearray()
        worker = threading.Thread(target=server.handle_request, daemon=True)
        worker.start()
        mail = EmailMessage()
        mail["From"] = "ops@covie.invalid"
        mail["To"] = "capture@covie.invalid"
        mail["Subject"] = "CoVie SMTP smoke"
        mail.set_content("CoVie delivery check")
        with smtplib.SMTP(*server.server_address, timeout=5) as client:
            client.send_message(mail)
        worker.join(5)
        if b"CoVie delivery check" not in server.payload:
            raise RuntimeError("Missing body")
    print("Local SMTP capture OK. No external delivery.")


def remote_check():
    context = ssl.create_default_context()
    port = int(os.getenv("SMTP_PORT", "587"))
    host = os.environ["SMTP_HOST"]
    with (smtplib.SMTP_SSL(host, port, context=context, timeout=10) if port == 465
          else smtplib.SMTP(host, port, timeout=10)) as client:
        if port != 465:
            client.starttls(context=context)
        client.login(os.environ["SMTP_USERNAME"], os.environ["SMTP_PASSWORD"])
        if client.noop()[0] != 250:
            raise RuntimeError("NOOP failed")
    print("SMTP TLS and authentication OK. No message sent.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--remote", action="store_true")
    try:
        remote_check() if parser.parse_args().remote else local_delivery()
    except Exception as error:
        raise SystemExit("SMTP check failed: " + type(error).__name__) from None
