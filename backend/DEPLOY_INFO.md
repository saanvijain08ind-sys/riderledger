# RiderLedger Backend Deployment Info

- **Region:** `ap-southeast-2`
- **AWS Profile:** `default` (Account `924422830259`)
- **Lambda Function URL:** `https://isqoofwcqg563xylui5c2nw34u0ohmkc.lambda-url.ap-southeast-2.on.aws/`
- **Lambda Function Name:** `riderledger-api` (Python 3.12, 30s timeout, 512 MB)
- **IAM Role:** `arn:aws:iam::924422830259:role/RiderLedgerLambdaRole`
- **DynamoDB Table:** `RiderLedgerShifts` (`PAY_PER_REQUEST`, PK: `driver_id`, SK: `shift_id`)
- **S3 Uploads Bucket:** `riderledger-uploads-b31a4f41` (CORS `*` for `PUT/GET/HEAD`, 1-day lifecycle expiration)
- **Bedrock Model ID:** `apac.amazon.nova-lite-v1:0`

## API Endpoints

- `GET /dashboard?driver_id=demo_ravi_mumbai&lang=en` (supports `lang=en` or `lang=hinglish`)
- `POST /presign` — body: `{ "driver_id": "...", "filename": "...", "content_type": "image/png" }`
- `POST /analyze-shift` — body: `{ "driver_id": "...", "platform": "Swiggy", "zone": "Andheri West", "shift_slot": "DINNER", "vehicle_type": "petrol_bike", "km_driven": 22, "gross_payout": 820, "hours_online": 4, "trips": 15 }` (or `s3_key` instead of numeric payout/hours/trips for Textract OCR)

## Frontend Env Variable

```env
VITE_API_BASE_URL=https://isqoofwcqg563xylui5c2nw34u0ohmkc.lambda-url.ap-southeast-2.on.aws
```
