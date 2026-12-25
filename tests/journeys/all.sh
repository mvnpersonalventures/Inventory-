cd "$(git rev-parse --show-toplevel)"; mkdir -p "$S/shots"; bash tests/journeys/up.sh > $S/up.log 2>&1
(timeout 100 node tests/journeys/everyday.cjs > $S/j1.txt 2>&1) & (timeout 100 node tests/journeys/photos.cjs > $S/j2.txt 2>&1) & wait
timeout 110 node tests/journeys/whatif.cjs > $S/j3.txt 2>&1
grep -hE "FAIL|CRASH|^[0-9]+/|page errors|waiting" $S/j1.txt $S/j2.txt $S/j3.txt; grep -E "Error|⨯" $S/next.log | head -5
