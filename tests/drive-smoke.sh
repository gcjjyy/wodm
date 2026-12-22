#!/usr/bin/env bash
# Boost the test hero only in a new disposable database to shorten the UI smoke.
set -eu
cd "$(dirname "$0")/.."
: "${CHROME_BIN:?Set CHROME_BIN to the test Chromium binary}"
export PORT=8824
export WODM_DATA="$(mktemp -d)"
trap 'if [ -n "${srv:-}" ]; then kill "$srv" 2>/dev/null || true; wait "$srv" || true; fi; rm -rf "$WODM_DATA"' EXIT
node --import tsx --input-type=module <<'JS'
import {Accounts} from './server/accounts.ts'
import {World} from './server/world.ts'
import {gainXp} from './server/simActors.ts'
import {writeFileSync} from 'node:fs'
const dir=process.env.WODM_DATA
const db=new Accounts(dir+'/world.db')
const token=db.createToken(),h=db.create(token,{name:'드라이브시험',race:0,job:0})
const w=new World();w.tick(Date.now());w.join(h.id,h.name,0,0)
const snap=w.save(),b=snap.players[0].body
gainXp(b,999999);b.exhibit=true;b.hp=b.maxHp=15000;b.plus=100
db.save(snap);db.close()
writeFileSync(dir+'/test.json',JSON.stringify({token,id:h.id}))
JS
node --import tsx server/index.ts &
srv=$!
sleep 1
kill -0 "$srv"
xvfb-run -a node tests/town-browser.cjs
xvfb-run -a node tests/drive-browser.cjs
