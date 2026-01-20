#!/bin/bash

echo "Creating tournament with ALWAYS-OPEN registration..."
RESPONSE=$(curl -s -X POST http://localhost:5001/api/tournaments \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI2OTY2NTA5Y2Q2ZmYwMDI5NGNmZTc0YjIiLCJ1c2VybmFtZSI6ImFkbWluIiwiZW1haWwiOiJhZG1pbkBnYW1lYmF0dGxlLmNvbSIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTc2ODMxMzE2MCwiZXhwIjoxNzY4OTE3OTYwfQ.EeJSQnTNhacUEPZykpAMQqM767veNb1SVL535azqrbw" \
  -d '{
    "title": "ALWAYS OPEN Tournament",
    "description": "This tournament registration is always open!",
    "game": "Test Game",
    "type": "individual",
    "entryFee": 5,
    "prizePool": 50,
    "maxParticipants": 5,
    "registrationStart": "2020-01-01T00:00:00.000Z",
    "registrationEnd": "2030-12-31T23:59:59.000Z",
    "tournamentStart": "2031-01-01T15:00:00.000Z"
  }')

echo "Response: $RESPONSE"

TOURNAMENT_ID=$(echo $RESPONSE | grep -o '"_id":"[^"]*"' | cut -d'"' -f4)
echo "Tournament ID: $TOURNAMENT_ID"

echo ""
echo "Now registering for tournament $TOURNAMENT_ID..."
curl -X POST http://localhost:5001/api/registrations \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI2OTY2NGNkMzhmMjhmYjYyNWFhYTY1ZDQiLCJ1c2VybmFtZSI6InRlc3R1c2VyMSIsImVtYWlsIjoidGVzdDFAdXNlci5jb20iLCJyb2xlIjoidXNlciIsImlhdCI6MTc2ODMxMzYzOCwiZXhwIjoxNzY4OTE4NDM4fQ.NBQJ3tbLt17WuIipQWGVGcOf0ufibKCesytPyymBFbs" \
  -d "{
    \"tournamentId\": \"$TOURNAMENT_ID\",
    \"playerId\": \"testplayer123\"
  }"
