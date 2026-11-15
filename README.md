# Contract Intelligence Upsell Engine

A contract intelligence platform that analyzes agreements to detect renewal signals, clause insights, and cross-sell/upsell opportunities using AI-powered document processing.

## 📋 Project Structure

```
contract-intelligence-upsell-engine/
├── frontend/                 # React + Vite application
├── backend/                  # Node.js Lambda functions & infrastructure
│   ├── src/                 # Lambda function code
│   ├── infra/               # Terraform configuration
│   ├── database/
│   │   ├── migrations/      # SQL migration files
│   │   └── scripts/         # Database utility scripts
│   └── sample-data/         # Test contracts and customer data
├── utility scripts/         # Utility scripts for setup & operations
├── setup.sh                # Main setup script
├── upload-file-s3.sh       # Upload contracts to S3
├── docker-compose.yml      # Docker services configuration
└── .env                    # Environment variables (git ignored)
```

## 🚀 Prerequisites

- Node.js 20.19+
- Docker & Docker Compose
- Terraform (auto-installed by setup script)
- AWS CLI
- PostgreSQL client (auto-installed via Docker)
- Homebrew (macOS)

## ⚙️ Setup

### 1. Create `.env` file

Create a `.env` file in the project root:

```bash
# Database
POSTGRES_USER=local_user
POSTGRES_PASSWORD=abcd@1234
POSTGRES_DB=contract_ai

# AWS (LocalStack)
AWS_ACCESS_KEY_ID=test
AWS_SECRET_ACCESS_KEY=test
AWS_DEFAULT_REGION=us-east-1
ENDPOINT=http://localhost:4566

# LocalStack Token
LOCALSTACK_AUTH_TOKEN=ls-VOnE8192-KuSA-pAHE-fabI-biJu474927e0
```

### 2. Run Setup Script

The main setup script does everything:

```bash
chmod +x setup.sh
./setup.sh
```

**What it does:**

- ✅ Installs Terraform if needed
- ✅ Starts Docker containers (PostgreSQL, LocalStack)
- ✅ Runs database migrations
- ✅ Builds Lambda functions
- ✅ Deploys infrastructure with Terraform
- ✅ Tests S3 uploads

## 📦 Available Commands

### Backend Setup

```bash
# Run full setup from project root
./setup.sh

# Run database migrations only
bash backend/database/scripts/migrate.sh

# Upload sample contracts to S3
./upload-file-s3.sh
# or from utility scripts
bash "utility scripts/upload-file-s3.sh"

# List S3 bucket contents
bash "utility scripts/get-files-s3.sh"

# Run database setup from utility scripts
bash "utility scripts/setup.sh"
```

### Frontend Development

```bash
cd frontend
npm install
npm run dev
```

### Build & Deploy

```bash
# Build Lambda functions
cd backend/src
npm run build

# Deploy infrastructure
cd backend/infra
terraform init
terraform apply
```

## 🗄️ Database

### PostgreSQL Services

- **Host:** 127.0.0.1
- **Port:** 5432
- **User:** Configured in `.env` (POSTGRES_USER)
- **Database:** Configured in `.env` (POSTGRES_DB)

### Migrations

Database schema is managed with SQL migration files in `backend/database/migrations/`:

- `001-init.sql` - Tables: documents, document_details, document_chunks

Migrations run automatically during setup. To run manually:

```bash
bash backend/database/scripts/migrate.sh
```

The processor Lambda entry point handles events and response formatting.
`ContractProcessingService` orchestrates S3 downloads, extraction, chunking,
embeddings, and database persistence through `DatabaseRepository`.

The processor sends all text-bearing PDF pages in one request to the configured
Ollama language model to extract contract fields. The document must fit within
the model's configured context window. Extraction uses temperature zero and a
fixed seed to reduce variation; model outputs are not guaranteed deterministic.
`autoRenewal` is independent of `renewalDate`: an automatic-renewal clause can
set the former to true while the latter remains null unless a renewal date is
explicitly stated. Renewal dates are not calculated from expiry dates.
`document_details` stores the extracted
contract fields and one ISO language code, linked to the document by
`document_id`. The model is instructed to leave conflicting or unsupported
values null. Extraction is model-generated and should be checked against the
source. Structured output requires original-text evidence and a page number for
each non-null field, including normalized dates, booleans, and numeric values.
If the model quotes a normalized ISO date, the extractor accepts it only when
the equivalent written date is found on the cited page in the document language.
Scanned PDFs require OCR, which is not currently supported. The schema script
creates missing tables; it does not recreate or migrate existing tables.

Contract identifiers come from the extracted `document_details.contract_id`,
which can be null when not found.

### Structured Contract Queries

The AI Lambda initially queries structured data only. It accepts
`{"question":"Which contracts expire in the next 10 days?"}` with no separate
customer or contract ID parameters. Questions requiring clause text or vector
search return an explicit unsupported-query error.

The implementation under `backend/src/ai-engine-lambda/` is organized as:

```text
index.mjs
QueryOrchestrator.mjs
services/
  QueryUnderstandingService.mjs
  SchemaService.mjs
  SqlGenerationService.mjs
  SqlValidationService.mjs
  AnswerGenerationService.mjs
  OllamaService.mjs
repositories/
  StructuredDataRepository.mjs
database/postgres.mjs
```

The Lambda entry point handles the question-only event and response formatting.
The orchestrator obtains a
schema-informed query plan, generates validated parameterized SELECT SQL,
executes it through the repository, and generates an evidence-grounded answer.
The model does not generate executable SQL. Field/operator/type validation
happens before SQL generation; filters, sorting, null checks, relative UTC date
ranges, and count/sum/avg/min/max aggregates are generic, not per-question
handlers. Only indexed documents are queried. Grouped aggregates and nested
filter groups are not supported.

List results are capped by `QUERY_TOP_K` (default 10); excess matches set
`retrieval.structuredTruncated`. Aggregates cover all matching documents,
independent of that limit, and expose matched-document and known-value counts.
Responses include `answer`, the database `data`, and structured `evidence` with
no invented page numbers. Null values remain unknown, not false or zero.
The schema allowlist in `SchemaService` must be updated when stored fields change.

## ☁️ AWS Services (LocalStack)

The project uses LocalStack for local AWS development:

- **S3** - Document storage
- **Lambda** - Contract processing
- **CloudWatch** - Logging
- **SQS/SNS** - Messaging

Endpoint: `http://localhost:4566`

## 📝 Sample Data

Sample contracts are provided in `backend/sample-data/contracts/`:

```
CUST001/
  ├── contract_001_cash_management.pdf
  └── contract_002_device_support.pdf
CUST002/
  ├── contract_001_cash_services.pdf
  └── contract_002_security_schedule.pdf
CUST003/
  ├── contract_001_logistics_cash.pdf
  └── contract_002_analytics.pdf
```

Upload with:

```bash
./upload-file-s3.sh
```

Files will be organized as: `s3://contract-documents/CUST001/filename.pdf`

## 🔧 Configuration

### Environment Variables

| Variable                | Description           | Default                 |
| ----------------------- | --------------------- | ----------------------- |
| `POSTGRES_USER`         | Database username     | `postgres`              |
| `POSTGRES_PASSWORD`     | Database password     | _(required)_            |
| `POSTGRES_DB`           | Database name         | `contract_db`           |
| `AWS_ACCESS_KEY_ID`     | AWS access key        | `test`                  |
| `AWS_SECRET_ACCESS_KEY` | AWS secret key        | `test`                  |
| `AWS_DEFAULT_REGION`    | AWS region            | `us-east-1`             |
| `ENDPOINT`              | LocalStack endpoint   | `http://localhost:4566` |
| `LOCALSTACK_AUTH_TOKEN` | LocalStack auth token | _(optional)_            |

### Terraform Variables

Configured in `backend/infra/variables.tf`:

- `postgres_user` - PostgreSQL username
- `postgres_password` - PostgreSQL password (sensitive)
- `postgres_db` - PostgreSQL database name

Passed from `.env` via setup script.

## 📊 Architecture

```
User Uploads Contract
        ↓
   S3 Bucket
        ↓
Lambda Processor
        ↓
Document Chunks + Embeddings
        ↓
Vector Database (pgvector)
        ↓
AI Recommendations
```

## 🐛 Troubleshooting

### PostgreSQL Connection Failed

```bash
# Check if PostgreSQL container is running
docker ps | grep postgres

# Check PostgreSQL logs
docker logs contract-ai-postgres

# Try connecting manually
PGPASSWORD=your_password psql -h 127.0.0.1 -U your_user -d contract_ai
```

### Terraform Apply Failed

```bash
# Check Terraform state
cd backend/infra
terraform state list

# Destroy and reapply
terraform destroy
terraform apply
```

### S3 Upload Errors

```bash
# Verify LocalStack is running
curl http://localhost:4566/_localstack/health

# Check S3 bucket exists
aws --endpoint-url=http://localhost:4566 s3 ls
```

## 📚 Additional Resources

- [Terraform Documentation](https://www.terraform.io/docs)
- [LocalStack Documentation](https://docs.localstack.cloud/)
- [pgvector Documentation](https://github.com/pgvector/pgvector)
- [Node.js Lambda Runtime](https://docs.aws.amazon.com/lambda/latest/dg/lambda-nodejs.html)

## 📄 License

TBD
