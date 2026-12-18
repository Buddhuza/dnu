"""Send the already rendered published DNU through the named Gmail account."""

import json
import os
import smtplib
import sys
from email.message import EmailMessage
from email.utils import formataddr
from pathlib import Path

SENDER = "sitroom.github@gmail.com"
SENDER_NAME = "OSCE SitRoom"
TO_ADDRESS = "sitroom.github@gmail.com"


def validated_recipients(data):
    recipients = data.get("recipients", [])
    if not isinstance(recipients, list) or not 1 <= len(recipients) <= 400:
        raise SystemExit("The published update has no valid recipient list; no email was sent.")
    if any(not isinstance(address, str) or len(address) > 254 or "\n" in address or "\r" in address or "@" not in address for address in recipients):
        raise SystemExit("The published update has an invalid recipient; no email was sent.")
    return tuple(dict.fromkeys(recipients))


def delivery_targets(data, test_recipient=""):
    if test_recipient:
        if test_recipient != "buddhuza@gmail.com":
            raise SystemExit("The one-recipient test address is not allowed; no email was sent.")
        return test_recipient, ()
    recipients = validated_recipients(data)
    return TO_ADDRESS, tuple(address for address in recipients if address.casefold() != TO_ADDRESS.casefold())


def build_message(data, logo, recipients, to_address=TO_ADDRESS):
    message = EmailMessage()
    message["From"] = formataddr((SENDER_NAME, SENDER))
    message["To"] = to_address
    bcc = [address for address in recipients if address.casefold() != to_address.casefold()]
    if bcc:
        message["Bcc"] = ", ".join(bcc)
    message["Subject"] = data["subject"]
    message.set_content(data["text"])
    message.add_alternative(data["html"], subtype="html")
    message.get_payload()[1].add_related(
        logo.read_bytes(), maintype="image", subtype="png", cid="<dnu-osce-logo>"
    )
    return message


def main():
    if len(sys.argv) != 2:
        raise SystemExit("Usage: send-dnu-gmail.py MESSAGE_JSON")
    password = os.environ.get("GMAIL_APP_PASSWORD", "").replace(" ", "")
    if not password:
        raise SystemExit("Set GMAIL_APP_PASSWORD in GitHub Actions secrets.")
    data = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    if not data.get("articleCount"):
        raise SystemExit("The message has no articles; no email was sent.")
    test_recipient = os.environ.get("DNU_AUTOSEND_TEST_RECIPIENT", "")
    to_address, bcc = delivery_targets(data, test_recipient)
    recipients = (to_address, *bcc)
    logo = Path(__file__).resolve().parents[1] / "public" / "osce-logo.png"
    message = build_message(data, logo, recipients, to_address)
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=30) as smtp:
        smtp.login(SENDER, password)
        smtp.send_message(message, from_addr=SENDER, to_addrs=(to_address, *bcc))
    print(f"Gmail accepted the published DNU for {to_address} and {len(bcc)} BCC recipients.")


if __name__ == "__main__":
    main()
