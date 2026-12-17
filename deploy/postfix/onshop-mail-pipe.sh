#!/bin/sh
# Postfix pipe(8) delivery agent for OnShop received mail.
#
# Install:
#   sudo cp onshop-mail-pipe.sh /usr/local/bin/onshop-mail-pipe
#   sudo chmod 755 /usr/local/bin/onshop-mail-pipe
#
# 1) Secret file. The pipe runs as user nobody, so nobody must be able to read it:
#   /etc/default/onshop-mail:
#     ONSHOP_MAIL_URL=http://127.0.0.1:8080/api/mail/inbound
#     ONSHOP_MAIL_SECRET=<secret from Admin -> Settings -> Email>
#   sudo chown nobody:nogroup /etc/default/onshop-mail
#   sudo chmod 600 /etc/default/onshop-mail
#
# 2) /etc/postfix/master.cf (keep the leading spaces on the second line):
#   onshop-mail unix  -  n  n  -  -  pipe
#     flags=DRhu user=nobody argv=/usr/local/bin/onshop-mail-pipe
#
# 3) /etc/postfix/transport (then run: sudo postmap /etc/postfix/transport):
#   inbox@yourdomain.ir  onshop-mail:
#
# 4) /etc/postfix/main.cf:
#   transport_maps = hash:/etc/postfix/transport
#   The domain must be one Postfix accepts for local delivery
#   (mydestination or virtual_mailbox_domains). When virtual mailboxes are
#   used, add the address to virtual_alias_maps as a self-alias so it is
#   accepted:  inbox@yourdomain.ir  inbox@yourdomain.ir
#
# 5) sudo systemctl reload postfix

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
