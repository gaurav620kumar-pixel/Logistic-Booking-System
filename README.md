# Logistic Booking System (LBS)

A full-stack college venue booking and logistics management
application designed to simplify campus resource allocation,
booking workflows and equipment coordination.

## Features

- Role-based access for administrators, faculty and staff
- Venue availability and time-slot management
- Venue booking and cancellation
- Booking conflict prevention
- Equipment request management
- Booking transfer requests
- Notifications
- Administrative reports
- Session-based authentication and server-side logout

## Technology Stack

### Frontend

- React
- Vite
- Tailwind CSS
- React Router
- TanStack Query
- Vitest

### Backend

- Node.js
- Express.js
- MongoDB Atlas
- Mongoose
- JSON Web Tokens
- bcryptjs

## Project Structure

    Logistic-Booking-System/
    |-- lbs-backend/
    |   |-- src/
    |   |-- server.js
    |   |-- package.json
    |   |-- package-lock.json
    |   `-- .env.example
    |-- lbs-frontend/
    |   |-- src/
    |   |-- package.json
    |   |-- package-lock.json
    |   `-- .env.example
    `-- README.md

## Local Development

Install a supported Node.js version and npm.

Use an isolated development database rather than the
production database for development and testing.

### Backend

    cd lbs-backend
    npm ci

Copy `.env.example` to `.env` and configure the required
environment variables locally.

    npm start

Default local API:

    http://127.0.0.1:5000/api

Health endpoint:

    http://127.0.0.1:5000/api/health

### Frontend

Open another terminal.

    cd lbs-frontend
    npm ci

Copy `.env.example` to `.env` and configure the API URL.

    npm run dev -- --host 127.0.0.1 --port 8080

### Frontend Tests

    npm test

### Production Build

    npm run build

## Authentication and Security

- Passwords are stored as bcrypt hashes.
- JWTs have an eight-hour session lifetime.
- Sessions are persisted in MongoDB.
- Logout revokes the corresponding server-side session.
- Revoked and expired sessions are rejected.
- Password changes invalidate previously issued sessions.
- Authorization is enforced using current account roles.
- Session records are bound to immutable account identities.
- API rate limiting and CORS restrictions are configured.
- Expired session records are eligible for MongoDB TTL cleanup.

## Environment Configuration

Never commit actual environment files, database credentials,
JWT secrets, private backups or account passwords.

The included `.env.example` files contain configuration
templates only.

Frontend environment variables are public build-time
configuration and must not contain secrets.

Production configuration must be supplied through the
hosting provider's environment settings.

## Database Provisioning

The application requires a correctly provisioned MongoDB
database and application accounts.

Legacy seed scripts are intentionally disabled to prevent
accidental destructive database operations.

Do not run destructive database initialization scripts
against production.

## Deployment

The frontend and backend can be deployed independently
from this monorepo.

Configure HTTPS, the production API URL, allowed frontend
origins, database network access and proxy settings before
making the application publicly accessible.

## Project Status

Local production-mode verification and isolated staging
regression testing have been completed.

Cloud deployment and live environment verification are
separate release milestones.
