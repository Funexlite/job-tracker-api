# Job Tracker API
 
A REST API for tracking job applications through a pipeline (applied, interview, offer, rejected). Each user has their own account and can only see their own applications. Built with Node.js, Express 5 and PostgreSQL.
 
I built it to learn how a real back end fits together, and I use it to track my own job search.

Live demo: https://job-tracker-api-nmxd.onrender.com

Interactive docs: http://localhost:3000/api/docs (when the server is running)
 
## Features
 
- Register and log in, with hashed passwords and JWT authentication
- Create, read, update and delete applications
- Filter by status, search by company or role, sort, and paginate
- A status history for each application, so I can see when it moved between stages
- Input validation, with errors that name each invalid field
- Tests for the validation logic and the API (Jest and Supertest)
 
## Setup
 
You need Node.js 20.6 or newer and PostgreSQL.
 
```bash
git clone https://github.com/Funexlite/job-tracker-api.git
cd job-tracker-api
npm install
```
 
1. Create two databases, `job_tracker` and `job_tracker_test`.
2. In each one, run the files in `sql/` in order (`001`, `002`, `003`).
3. Copy `.env.example` to `.env` and `.env.test.example` to `.env.test`, and fill in the values. `JWT_SECRET` must be at least 32 characters.
4. Start the server:
 
```bash
npm run dev
```
 
## Scripts
 
| Command | What it does |
|---|---|
| `npm run dev` | Starts the server and restarts it when files change |
| `npm start` | Starts the server |
| `npm test` | Runs the tests against the test database |
| `npm run migrate` | Applies any new files in `sql/` to the database in `.env` |
| `npm run seed:demo` | Creates the demo account with sample data |
 
## Endpoints
 
Everything under `/api/applications` needs the header `Authorization: Bearer <token>`.
 
| Method and path | What it does | Success |
|---|---|---|
| `POST /api/auth/register` | Create an account | 201 |
| `POST /api/auth/login` | Log in and get a token | 200 |
| `GET /api/auth/me` | The logged-in user | 200 |
| `GET /api/applications` | List, with filters (see below) | 200 |
| `POST /api/applications` | Create an application | 201 |
| `GET /api/applications/stats` | Counts per status | 200 |
| `GET /api/applications/:id` | Get one | 200 |
| `PUT /api/applications/:id` | Replace one | 200 |
| `PATCH /api/applications/:id` | Change some fields | 200 |
| `DELETE /api/applications/:id` | Delete one | 204 |
| `GET /api/applications/:id/history` | Status history | 200 |
 
Errors use one shape: `{ "error": "message", "details": { "field": "problem" } }`. The codes are 400 for invalid input, 401 for a missing or bad token or wrong login, 404 when something doesn't exist (or belongs to someone else), and 409 for an email that's already registered.
 
### Listing
 
`GET /api/applications?status=applied,interview&q=acme&sort=-appliedOn&page=1&limit=20`
 
| Parameter | Meaning |
|---|---|
| `status` | One or more of applied, interview, offer, rejected, comma separated |
| `q` | Search text, matched against company and role |
| `sort` | `appliedOn`, `company`, `status` or `createdAt`, with a leading `-` for descending |
| `page`, `limit` | Pagination. The limit is at most 100 |
 
The response is `{ "data": [...], "meta": { "page", "limit", "total", "totalPages" } }`.
 
### Example
 
```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"me@example.com","password":"my-password"}'
 
curl http://localhost:3000/api/applications?status=interview \
  -H "Authorization: Bearer <token>"
```
 
A Postman collection is in `postman/`. Import it and run the requests in order.
 
## How it's built
 
```
src/
├── server.js          starts the server
├── app.js             builds the app: middleware, routes, docs
├── config.js          reads and checks environment variables
├── db.js              connection pool and transactions
├── tokens.js          create and verify JWTs
├── validation.js      checks request bodies and query strings
├── routes/            auth and applications
└── middleware/        requireAuth and error handling
sql/                   numbered migration files
tests/                 unit and integration tests
```
 
Some choices I made on purpose:
 
- **Every query is scoped to the logged-in user,** and the user id comes from the verified token, never from the request. Someone else's application returns 404, so ids can't be used to find out what exists.
- **Values go into SQL through placeholders (`$1`).** Sorting uses a whitelist, because column names can't be passed as placeholders.
- **Passwords are hashed with bcrypt.** Login gives the same error for a wrong password and an unknown email, and compares against a dummy hash for unknown emails so the response time doesn't give it away.
- **Changing an application and logging its status history happen in one transaction,** so they succeed or fail together.
- **`app.js` and `server.js` are separate,** so the tests can send requests to the app without opening a port.
- **The tests run against their own database,** and refuse to run if its name doesn't contain "test".
 

## Docker
 
The `Dockerfile` builds a small image of the API. `docker-compose.yml` starts the API and its own PostgreSQL together:
 
```bash
# put JWT_SECRET (32+ characters) in .env first
docker compose up --build
```
 
Then open http://localhost:3000/api/health. On start, the container applies any new files in `sql/` (see `scripts/migrate.js`), then runs the server. Stop it with `docker compose down`, or `docker compose down -v` to delete the database too.

## Deployment
 
- **Database:** hosted PostgreSQL (Neon)
- **API:** a Docker web service (Render), with `DATABASE_URL`, `JWT_SECRET` and `JWT_EXPIRES_IN` set as environment variables
- **Front end:** Vercel, in the [web repo](https://github.com/Funexlite/job-tracker-web)
 
The free API tier sleeps when idle, so the first request after a quiet period can take 30 seconds or more.
 
`npm run seed:demo` creates a demo account with fictional applications, so visitors can look around without registering.
 
GitHub Actions runs the tests against a real PostgreSQL on every push.

## What I learned
 
- Designing REST routes and choosing status codes
- Hashing passwords and using JWTs, and what a token does and doesn't protect
- Writing SQL with placeholders, joins, indexes and transactions
- Testing an API against a real database, and keeping tests isolated
- Documenting an API with OpenAPI
 
## Next
 
- A Next.js front end
- Rate limiting on login
- Refresh tokens
 