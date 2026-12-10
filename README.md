# ShopStack — React + FastAPI + MySQL

A complete starter e-commerce application with a customer storefront, FastAPI REST backend, MySQL persistence, Docker Compose development setup, and AWS EC2 deployment guide. The app seeds example products and creates an administrator on first startup.

## What is included

- React 19 + Vite storefront with product search/categories, details, shopping bag, checkout form, account screens, and order history.
- FastAPI API with input validation, Argon2 password hashing, signed JWT access tokens, role-protected admin endpoints, and interactive API docs.
- MySQL 8 database with products, categories, users, carts, orders, and order line tables. SQLAlchemy creates the schema at startup; this is suitable for the starter app. Use Alembic migrations before evolving a production schema.
- Inventory checks during checkout, an atomic order creation transaction, and stock decrement when an order is placed.
- Admin product/category CRUD endpoints and order status management. The admin screen is available to admin accounts from the account/order panel.
- Dockerfiles for the API and React/Nginx frontend, and Compose services for the API, web app, and database.

Checkout is a demo flow: it creates an order but does not take payment. No payment credentials or real payment provider are included.

## 1. Run locally on Windows with Docker Desktop

Install and start Docker Desktop. Open PowerShell in the extracted `shopstack` directory.

```powershell
Copy-Item .env.example .env
```

Edit `.env` and set strong, unique values for `MYSQL_ROOT_PASSWORD`, `MYSQL_PASSWORD`, `DATABASE_URL` (the password must match `MYSQL_PASSWORD`), `JWT_SECRET`, and `ADMIN_PASSWORD`. For example, create a secret with:

```powershell
([Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))).ToLower()
```

Paste that output into `JWT_SECRET`. Keep `.env` private; it is excluded from the project ZIP and Git.

Build and launch all containers:

```powershell
docker compose up --build -d
docker compose ps
```

Open the storefront at [http://localhost:8080](http://localhost:8080). The API health check is at [http://localhost:8080/health](http://localhost:8080/health), and interactive API documentation is at [http://localhost:8080/docs](http://localhost:8080/docs).

On first startup the seed admin is the `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`. Sign in, then open **Store admin** from the account/orders panel. Seed products and two categories are created automatically when the catalog is empty.

To watch startup/errors:

```powershell
docker compose logs -f backend
docker compose logs -f frontend
```

Stop the app while retaining database data:

```powershell
docker compose down
```

To erase the local database and seed it again from scratch (this permanently deletes local orders and accounts):

```powershell
docker compose down -v
```

## 2. Backend implementation, step by step

1. **Settings** — `backend/app/config.py` reads database connection, JWT secret/lifetime, CORS origins, and first-run admin credentials from environment variables.
2. **Database** — `backend/app/database.py` creates the SQLAlchemy engine/session. `backend/app/models.py` defines users, categories, products, cart rows, orders, and immutable order-line snapshots. `backend/app/main.py` waits for MySQL, creates missing tables, and inserts initial admin/catalog data.
3. **Credentials and access** — `backend/app/security.py` hashes passwords with Argon2 and signs short-lived JWTs. `backend/app/dependencies.py` validates bearer tokens and guards administrator-only routes. Registration never accepts an admin flag.
4. **Request validation** — `backend/app/schemas.py` validates email, field lengths, positive prices, stock/quantity ranges, URL-friendly slugs, shipping details, and allowed order statuses before route logic runs.
5. **API routes** — `backend/app/routers/auth.py` handles registration/login/current user; `catalog.py` serves public browsing and admin category/product CRUD; `cart.py` keeps a user-specific server-side cart; `orders.py` checks inventory and atomically records checkout, order history, and admin status changes.
6. **Run and inspect** — `backend/app/main.py` assembles the API and CORS policy. FastAPI publishes OpenAPI docs automatically at `/docs` and `/openapi.json`.

### API outline

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Create a customer account |
| POST | `/api/auth/login` | Public | Return JWT and user profile |
| GET | `/api/auth/me` | Signed in | Current profile |
| GET | `/api/products`, `/api/products/{slug}` | Public | Browse/search/filter and read product details |
| GET | `/api/categories` | Public | Browse categories |
| GET/POST/PATCH/DELETE | `/api/cart` and `/api/cart/{line_id}` | Signed in | View and change cart lines |
| POST | `/api/orders` | Signed in | Checkout and create order |
| GET | `/api/orders` | Signed in | Own order history |
| POST/PUT/DELETE | `/api/admin/products...`, `/api/categories...` | Admin | Manage catalog and categories |
| GET | `/api/orders/admin` | Admin | List all orders |
| PATCH | `/api/orders/{id}/status` | Admin | Update order status |

All API paths are shown in the generated `/docs` page. Requests that need a login use `Authorization: Bearer <access_token>`.

## 3. Run services without Docker (optional)

This option requires Python 3.12, Node.js 22 with npm, and a reachable MySQL 8 database. In `.env`, use a host connection such as `mysql+pymysql://shopstack:YOUR_PASSWORD@127.0.0.1:3306/shopstack?charset=utf8mb4`.

Backend, in one PowerShell window:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
$env:DATABASE_URL = "mysql+pymysql://shopstack:YOUR_PASSWORD@127.0.0.1:3306/shopstack?charset=utf8mb4"
$env:JWT_SECRET = "paste-a-long-random-secret-here"
$env:ADMIN_EMAIL = "admin@example.com"
$env:ADMIN_PASSWORD = "ChangeThisAdmin123!"
python -m uvicorn app.main:app --reload --port 8000
```

Frontend, in another PowerShell window:

```powershell
cd frontend
npm install
$env:VITE_API_URL = "http://localhost:8000"
npm run dev
```

Open `http://localhost:5173`. Set the matching `CORS_ORIGINS` in the backend process to include `http://localhost:5173`.

## 4. Deploy on AWS EC2 with Docker

1. Create an Ubuntu 24.04 EC2 instance. In its security group, allow SSH (port 22) only from your IP. For a quick smoke check, allow HTTP (port 8080) from your IP; for a public site, use ports 80/443 with a domain and HTTPS reverse proxy.
2. Connect over SSH. On Ubuntu 24.04, install Docker Engine and Compose from Docker's apt repository:

   ```bash
   sudo apt update
   sudo apt install -y ca-certificates curl
   sudo install -m 0755 -d /etc/apt/keyrings
   sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
   sudo chmod a+r /etc/apt/keyrings/docker.asc
   sudo tee /etc/apt/sources.list.d/docker.sources >/dev/null <<EOF
   Types: deb
   URIs: https://download.docker.com/linux/ubuntu
   Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
   Components: stable
   Architectures: $(dpkg --print-architecture)
   Signed-By: /etc/apt/keyrings/docker.asc
   EOF
   sudo apt update
   sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
   sudo systemctl enable --now docker
   sudo usermod -aG docker "$USER"
   ```

   Log out and back in so group membership takes effect, then verify with `docker run hello-world` and `docker compose version`. These commands follow Docker's [official Ubuntu installation guide](https://docs.docker.com/engine/install/ubuntu/). In the EC2 security group, allow SSH from your IP and the web ports you need; AWS documents the SSH connection requirements in its [EC2 Linux connection guide](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/connect-to-linux-instance.html).
3. Copy the extracted project to the instance (for example, use `scp -r shopstack ubuntu@YOUR_EC2_IP:~/shopstack`) or download your ZIP there. This does not use GitHub.
4. Enter `~/shopstack`; create and edit `.env` just as in the Windows setup. Use long random secrets and change the admin password. For public serving, set `WEB_PORT=80`; set `CORS_ORIGINS` to your site origin.
5. Start the stack with `docker compose up --build -d`, then check `docker compose ps` and `docker compose logs -f backend`. Visit `http://YOUR_EC2_IP` if using port 80, or the selected `WEB_PORT` otherwise.
6. For a public production deployment, attach a domain, terminate TLS with HTTPS (for example, with Caddy or an AWS load balancer), restrict database access to the private container network, and make regular encrypted backups of the MySQL volume. Do not open MySQL port 3306 to the internet.

For a multi-instance or higher-availability deployment, move MySQL to Amazon RDS, store secrets in AWS Secrets Manager, and put the web tier behind a load balancer. The included Compose setup is a single-instance starter deployment.

## 5. Useful commands

```powershell
docker compose up --build -d       # build and start
docker compose ps                  # service status
docker compose logs -f             # follow all logs
docker compose down                # stop, keep database volume
docker compose down -v             # stop and delete database volume
```

## 6. Build and push Docker images to Amazon ECR from GitHub Actions

The workflow at `.github/workflows/build-test.yml` checks the backend and builds the React frontend on pushes and pull requests to `main`. After those checks pass for a push to `main`, it builds and publishes two images tagged both `latest` and with the commit SHA:

- `<account>.dkr.ecr.<region>.amazonaws.com/shopstack-backend:<tag>`
- `<account>.dkr.ecr.<region>.amazonaws.com/shopstack-frontend:<tag>`

Set up AWS access with GitHub OIDC so no permanent AWS access keys are stored in GitHub:

1. In AWS ECR, create private repositories named `shopstack-backend` and `shopstack-frontend` in your chosen region.
2. In AWS IAM, create (or reuse) an OpenID Connect provider with URL `https://token.actions.githubusercontent.com` and audience `sts.amazonaws.com`.
3. Create an IAM role whose trust policy allows `sts:AssumeRoleWithWebIdentity` from that provider, restricted to this repository's `main` branch. Replace `<AWS_ACCOUNT_ID>` below with your 12-digit AWS account ID:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [{
       "Effect": "Allow",
       "Principal": { "Federated": "arn:aws:iam::<AWS_ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com" },
       "Action": "sts:AssumeRoleWithWebIdentity",
       "Condition": {
         "StringEquals": {
           "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
           "token.actions.githubusercontent.com:sub": "repo:hariprasathdk/e-comm:ref:refs/heads/main"
         }
       }
     }]
   }
   ```

4. Attach this permissions policy to the role. Replace `<AWS_ACCOUNT_ID>` and `<AWS_REGION>`:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Effect": "Allow", "Action": "ecr:GetAuthorizationToken", "Resource": "*" },
       {
         "Effect": "Allow",
         "Action": ["ecr:BatchCheckLayerAvailability", "ecr:BatchGetImage", "ecr:CompleteLayerUpload", "ecr:InitiateLayerUpload", "ecr:PutImage", "ecr:UploadLayerPart"],
         "Resource": [
           "arn:aws:ecr:<AWS_REGION>:<AWS_ACCOUNT_ID>:repository/shopstack-backend",
           "arn:aws:ecr:<AWS_REGION>:<AWS_ACCOUNT_ID>:repository/shopstack-frontend"
         ]
       }
     ]
   }
   ```

5. In the GitHub repository, open **Settings → Secrets and variables → Actions → Variables** and add:

   | Variable | Example value |
   |---|---|
   | `AWS_REGION` | `ap-south-1` (use the region where you created ECR) |
   | `AWS_ROLE_ARN` | `arn:aws:iam::<AWS_ACCOUNT_ID>:role/<YOUR_GITHUB_ECR_ROLE>` |
   | `ECR_BACKEND_REPOSITORY` | `shopstack-backend` |
   | `ECR_FRONTEND_REPOSITORY` | `shopstack-frontend` |

6. Commit and push the workflow to `main`. Check the run under the repository's **Actions** tab. The images appear in ECR only after both checks pass. The workflow builds for the default GitHub runner architecture (Linux AMD64); configure a multi-platform build if your EC2 instance is ARM-based.

The workflow publishes images; it does not deploy or restart the EC2 application. See Docker's [ECR push permissions guide](https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-push-iam.html) and AWS's [GitHub OIDC action guidance](https://github.com/aws-actions/configure-aws-credentials#oidc-configuration) when creating the provider and role.

## Security and production notes

- Replace every example secret before launching. Never commit `.env`.
- Use HTTPS in production; JWT bearer tokens are sent by the browser.
- The first-run admin is bootstrapped from environment settings. Changing those settings later does not reset an existing admin password.
- CORS is limited to configured origins; set it to the actual frontend origin for deployment.
- Checkout creates an order and reserves stock, but does not collect money or implement tax/shipping calculations.
- The schema is initialized with SQLAlchemy `create_all`; before changing deployed models, add Alembic migrations and back up the database.
- Add rate limiting, email verification/password recovery, payment provider integration, audit logging, and automated backups before a public commercial launch.

