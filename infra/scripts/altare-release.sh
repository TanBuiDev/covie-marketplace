#!/bin/bash
set -euo pipefail
umask 077
cd /opt/covie
exec 9>.release.lock
flock -n 9
id=${1:?release id}
[[ $id =~ ^[0-9a-f]{40,64}$ ]]
dir="releases/$id"
jar=covie-api-0.1.0-SNAPSHOT.jar
test -f "$dir/api.jar"
test ! -e "$dir/prior.jar"
test -f secrets/google
(cd "$dir" && sha256sum --check SHA256SUMS)
python3 - "$jar" "$dir/api.jar" <<'PY'
import sys, zipfile, hashlib
def migrations(path):
    with zipfile.ZipFile(path) as jar:
        return {n:hashlib.sha256(jar.read(n).replace(b'\r\n', b'\n')).digest() for n in jar.namelist()
                if n.startswith('BOOT-INF/classes/db/migration/') and n.endswith('.sql')}
old,new=map(migrations,sys.argv[1:])
if not any('/V050__' in n for n in old) or old!=new:
    sys.exit('Migration mismatch. Separate upgrade required.')
PY
services=(api)
if [[ -f "$dir/web.tgz" ]]; then
    mkdir "$dir/candidate"
    tar --no-same-owner -xzf "$dir/web.tgz" -C "$dir/candidate"
    test -s "$dir/candidate/server.js"
    test -s "$dir/candidate/public/sw.js"
    test -d "$dir/candidate/.next/static"
    services+=(webv2)
fi
./ctl status >/dev/null
cp -p "$jar" "$dir/prior.jar"
rollback() {
    trap - EXIT
    set +e
    echo 'Restoring previous demo release' >&2
    ./ctl stop "${services[@]}"
    cp -p "$dir/prior.jar" "$jar.rollback" && mv "$jar.rollback" "$jar"
    if [[ -d "$dir/prior-web" ]]; then
        if [[ -d web-v2 ]]; then mv web-v2 "$dir/failed-web"; fi
        mv "$dir/prior-web" web-v2
    fi
    ./ctl start "${services[@]}"
    exit 1
}
trap rollback EXIT
./ctl stop "${services[@]}"
mv "$dir/api.jar" "$jar"
if [[ -d "$dir/candidate" ]]; then
    mv web-v2 "$dir/prior-web"
    mv "$dir/candidate" web-v2
fi
./ctl start "${services[@]}"
for i in {1..90}; do
    if curl -fs --max-time 3 http://127.0.0.1:8081/api/v1/auth/google/status | grep -q '"configured":true'; then
        curl -fs --max-time 20 -o /dev/null http://127.0.0.1:3002/
        curl -fs --max-time 20 -o /dev/null 'https://covie.tanbui.io.vn/api/v1/health'
        ./ctl status
        trap - EXIT
        echo 'Demo release healthy'
        exit 0
    fi
    sleep 2
done
exit 1
