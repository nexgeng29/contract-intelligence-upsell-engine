#!/bin/bash

LOCALSTACK_URL="${LOCALSTACK_URL:-http://localhost:4566}"
AWS_REGION="${AWS_REGION:-us-east-1}"
FUNCTION_NAME="ai-engine"

if [ $# -ne 1 ]; then
  echo "Usage: ./call-lambda.sh <QUESTION>"
  echo ""
  echo "Examples:"
  echo "  ./call-lambda.sh \"Which contracts expire in the next 10 days?\""
  echo "  ./call-lambda.sh \"What is the annual fee for CNT-2026-0101?\""
  echo ""
  exit 1
fi

QUESTION="$1"
PAYLOAD=$(node -e 'process.stdout.write(JSON.stringify({question: process.argv[1]}))' "$QUESTION") || exit 1
echo "Invoking $FUNCTION_NAME (structured data only)..."

echo "Question: $QUESTION"
echo ""

ENCODED_PAYLOAD=$(echo -n "$PAYLOAD" | base64)

aws lambda invoke \
  --endpoint-url "$LOCALSTACK_URL" \
  --region "$AWS_REGION" \
  --function-name "$FUNCTION_NAME" \
  --invocation-type RequestResponse \
  --payload "$ENCODED_PAYLOAD" \
  response.json 2>&1

echo ""
cat response.json | jq '.' 2>/dev/null || cat response.json
