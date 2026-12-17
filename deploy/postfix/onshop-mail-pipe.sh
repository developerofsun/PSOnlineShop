#!/bin/sh
# Postfix pipe(8) delivery agent for OnShop received mail.
#
# Install:
#   sudo cp onshop-mail-pipe.sh /usr/local/bin/onshop-mail-pipe
#   sudo chmod 755 /usr/local/bin/onshop-mail-pipe
#
# /etc/postfix/master.cf:
#   onshop-mail unix  -  n  n  -  -  pipe
#     flags=DRhu user=nobody argv=/usr/local/bin/onshop-mail-pipe inbox@yourdomain.ir
#
# /etc/postfix/virtual (run: sudo postmap /etc/postfix/virtual):
#   inbox@yourdomain.ir  onshop-mail
#
# Put the secret from Admin → Settings → Email (SMTP) here. Keep the file readable by root only:
#   sudo chmod 600 /etc/default/onshop-mail && sudo systemctl reload postfix

[ -f /etc/default/onshop-mail ] && . /etc/default/onshop-mail

URL="${ONSHOP_MAIL_URL:-http://127.0.0.1:8080/api/mail/inbound}"
SECRET="${ONSHOP_MAIL_SECRET:-}"

if [ -z "$SECRET" ]; then
  echo "onshop-mail-pipe: ONSHOP_MAIL_SECRET is not set" >&2
  exit 75
fi

curl -sS --fail --max-time 60 -X POST "$URL" \
  -H "Content-Type: message/rfc822" \
  -H "X-Mail-Secret: $SECRET" \
  --data-binary @- >/dev/null || exit 75

exit 0
