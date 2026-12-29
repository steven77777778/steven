#!/bin/bash
# Runs steps of the project without the Unity window: bash run.sh "build center; time day; pictures gate"
# Waits at most 9 minutes; run it without words to go on waiting. The steps are listed in Assets/Shibuya/Editor/Shibuya.cs.
cd "$(dirname "$0")" || exit 1
mkdir -p ShibuyaWork; log=ShibuyaWork/log.txt; unity="/c/Program Files/Unity/Hub/Editor/$(sed -n 's/m_EditorVersion: //p' ProjectSettings/ProjectVersion.txt | tr -d '\r')/Editor/Unity.exe"
alive() { tasklist //FI "IMAGENAME eq Unity.exe" 2>/dev/null | grep -qi "^Unity.exe"; }
if [ -n "$1" ]; then
  if alive; then echo "Unity is already open. Close it first."; exit 2; fi
  wc -l < "$log" 2>/dev/null > ShibuyaWork/from.txt || echo 0 > ShibuyaWork/from.txt
  "$unity" -batchmode -accept-apiupdate -projectPath "$(cygpath -w "$PWD")" -executeMethod Shibuya.Batch -do "$1" -logFile "$(cygpath -w "$PWD/ShibuyaWork/unity.log")" > /dev/null 2>&1 &
  disown; sleep 8
fi
end=$((SECONDS + 530)); while alive && [ $SECONDS -lt $end ]; do sleep 3; done
tail -n +$(($(cat ShibuyaWork/from.txt) + 1)) "$log"
if alive; then echo "still working"; else grep -aE "error CS[0-9]+|Crash!!!|Unrecoverable GPU|Fatal Error" ShibuyaWork/unity.log | sort -u | head -12; echo "Unity closed"; fi
