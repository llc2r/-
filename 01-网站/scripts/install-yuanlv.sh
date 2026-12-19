#!/usr/bin/env bash
# 仅供指定的 Ubuntu ECS 使用。在 80 站点放置一次性验证文件，绝不替换首页。
set -euo pipefail
umask 022
IP=118.178.237.207
APP=/opt/yuanlv
CERTDIR=/etc/yuanlv-acme
SITE=/etc/nginx/conf.d/yuanlv-ip.conf
PORT=4178
[[ $(id -u) == 0 ]] || { echo "Requires administrator access"; exit 1; }
cd "$(dirname "$0")/.."
source_dir=$(pwd -P)
[[ -s output/yuanlv.html && -s output/city-views/credits.json && -s scripts/yuanlv-server.mjs ]]
for tool in systemctl nginx openssl curl ss tar sha256sum python3; do command -v "$tool" >/dev/null; done
nginx -t
if [[ -e $APP && ! -f $APP/.managed-yuanlv ]];then echo "Existing unmanaged directory $APP, stopping"; exit 1;fi
if [[ -e $SITE ]] && ! grep -q '^# managed-yuanlv$' "$SITE";then echo 'Another site is using the configuration name';exit 1;fi
if [[ ! -f $SITE ]] && { ss -Hltn 'sport = :443' | grep -q . || nginx -T 2>/dev/null | grep -E '^\s*listen\s+([^ ]*:)?443[ ;]' >/dev/null; };then echo 'Port 443 already assigned. Existing website left untouched.';exit 1;fi
if [[ ! -e $APP/.managed-yuanlv ]] && { ss -Hltn "sport = :$PORT" | grep -q . || systemctl cat yuanlv.service >/dev/null 2>&1 || [[ -e $CERTDIR ]]; };then echo 'Resource conflict, stopped';exit 1;fi
install -d -m 755 "$APP" "$APP/releases"
touch "$APP/.managed-yuanlv"
install -d -m 700 "$CERTDIR" "$CERTDIR/work" "$CERTDIR/logs"
# 与系统 Node 并存，核验官方发行包的 SHA-256。
node_bin=$APP/node-v24.24.0
if [[ ! -x $node_bin ]];then
 case "$(uname -m)" in
 x86_64) arch=x64; sha=e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17;;
 aarch64) arch=arm64; sha=1d72b6c0f94bed300f455af7a57c373b1b899cf6768c51176b336a200db5de31;;
 *) echo 'Unsupported CPU';exit 1;;
 esac
 name=node-v24.24.0-linux-$arch
 if [[ ! -f "$name.tar.xz" ]];then
  curl -fsSL --retry 2 --connect-timeout 12 --max-time 200 "https://nodejs.org/dist/v24.24.0/$name.tar.xz" -o "$name.tar.xz"
 fi
 echo "$sha  $name.tar.xz" | sha256sum -c -
 tar -xJf "$name.tar.xz" "$name/bin/node"
 install -m 755 "$name/bin/node" "$node_bin"
fi
"$node_bin" --check scripts/yuanlv-server.mjs
"$node_bin" scripts/check_yuanlv.mjs
# HTTP-01 只使用当前 IP 站点实际可读的根目录。
probe="yuanlv-$(openssl rand -hex 12)"
webroot=''
while IFS= read -r folder; do
 [[ "$folder" == /* && "$folder" != / && -d "$folder" ]] || continue
 place="$folder/.well-known/acme-challenge"
 mkdir -p "$place"
 printf '%s' "$probe" >"$place/$probe"
 resp=$(curl -fsS --noproxy '*' -H "Host: $IP" "http://127.0.0.1/.well-known/acme-challenge/$probe" --max-time 6 2>/dev/null || true)
 unlink "$place/$probe"
 if [[ $resp == "$probe" ]];then webroot="$folder";break;fi
done < <(nginx -T 2>/dev/null | sed -nE 's/^[[:space:]]*root[[:space:]]+([^ ;]+);.*/\1/p' | sort -u)
[[ -n $webroot ]] || { echo 'No supported HTTP-01 webroot. Existing server configuration unchanged.';exit 1; }
if [[ ! -x "$APP/acme/bin/certbot" ]];then
 if ! python3 -m venv "$APP/acme";then
  apt-get update -qq; DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends python3-venv
  python3 -m venv "$APP/acme"
 fi
 "$APP/acme/bin/python" -m pip install --disable-pip-version-check 'certbot>=5.4,<7'
fi
acme=("$APP/acme/bin/certbot" --config-dir "$CERTDIR" --work-dir "$CERTDIR/work" --logs-dir "$CERTDIR/logs")
"${acme[@]}" certonly --non-interactive --agree-tos --register-unsafely-without-email \
 --preferred-profile shortlived --webroot -w "$webroot" --ip-address "$IP" --cert-name yuanlv-ip --keep-until-expiring
openssl x509 -in "$CERTDIR/live/yuanlv-ip/fullchain.pem" -checkip "$IP" -noout
# 可回滚的只读版本目录；数据与版本分离。
release=$(mktemp -d "$APP/releases/$(date +%Y%m%d%H%M%S).XXXXXX")
chmod 755 "$release"
mkdir "$release/output" "$release/scripts"
cp output/yuanlv.html "$release/output/"
cp -r output/city-views "$release/output/"
cp scripts/yuanlv-server.mjs "$release/scripts/"
chmod -R u=rwX,go=rX "$release"
previous=$(readlink "$APP/current" || true)
cat > /etc/systemd/system/yuanlv.service <<'UNIT'
[Unit]
Description=YUANLV travel journal
After=network.target
[Service]
DynamicUser=yes
StateDirectory=yuanlv
StateDirectoryMode=0700
WorkingDirectory=/opt/yuanlv/current
Environment=YUANLV_PORT=4178
Environment=YUANLV_ORIGIN=https://118.178.237.207
Environment=YUANLV_DATA_DIR=/var/lib/yuanlv
ExecStart=/opt/yuanlv/node-v24.24.0 /opt/yuanlv/current/scripts/yuanlv-server.mjs
Restart=on-failure
RestartSec=4
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=yes
NoNewPrivileges=yes
UMask=0077
[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/yuanlv-renew.service <<'UNIT'
[Unit]
Description=Renew YUANLV IP certificate
After=network-online.target
[Service]
Type=oneshot
ExecStart=/opt/yuanlv/acme/bin/certbot renew --non-interactive --config-dir /etc/yuanlv-acme --work-dir /etc/yuanlv-acme/work --logs-dir /etc/yuanlv-acme/logs --deploy-hook "systemctl reload nginx"
UNIT
cat > /etc/systemd/system/yuanlv-renew.timer <<'UNIT'
[Unit]
Description=Check YUANLV short-lived certificate twice daily
[Timer]
OnCalendar=*-*-* 02,14:15:00
RandomizedDelaySec=1800
Persistent=true
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
oldsite=0
if [[ -f $SITE ]];then cp "$SITE" "$source_dir/prior.conf";oldsite=1;fi
rollback(){
 trap - ERR
 set +e
 if [[ -n $previous ]];then ln -sfn "$previous" "$APP/current";systemctl restart yuanlv;else systemctl stop yuanlv;fi
 if [[ $oldsite == 1 ]];then cp "$source_dir/prior.conf" "$SITE";elif [[ -f $SITE ]];then unlink "$SITE";fi
 nginx -t && systemctl reload nginx
 echo 'Activation failed. Previous site restored.' >&2
 exit 1
}
trap rollback ERR
ln -sfn "$release" "$APP/current"
systemctl restart yuanlv
curl -fsS --retry-connrefused --retry 6 --retry-delay 1 -H "Host: $IP" -H "X-Forwarded-Proto: https" http://127.0.0.1:4178/api/health | grep '"ready":true'
cat > "$SITE" <<'NGINX'
# managed-yuanlv
server {
 listen 443 ssl;
 server_name 118.178.237.207;
 ssl_certificate /etc/yuanlv-acme/live/yuanlv-ip/fullchain.pem;
 ssl_certificate_key /etc/yuanlv-acme/live/yuanlv-ip/privkey.pem;
 ssl_protocols TLSv1.2 TLSv1.3;
 access_log off;
 client_max_body_size 24m;
 location / {
  proxy_pass http://127.0.0.1:4178;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-Proto https;
  proxy_set_header X-Real-IP "";
  proxy_set_header X-Forwarded-For "";
 }
}
NGINX
nginx -t
systemctl reload nginx
curl -fsS --retry 4 --retry-delay 1 --noproxy '*' --resolve "$IP:443:127.0.0.1" "https://$IP/api/health" | grep '"ready":true'
systemctl enable yuanlv
systemctl enable --now yuanlv-renew.timer
trap - ERR
echo "HTTPS local check OK. Public address https://$IP/"

