# NexaVest — Professional Investment Platform Foundation

A full-stack account and administration platform using React, Vite, Express and SQLite.

## Included
- Shared sign-in screen for administrators and customers.
- Role-based access: administrator and customer dashboards.
- Admin overview, user directory, investment-plan management and audit log.
- Customer account overview and available plan catalogue.
- Password hashing, signed sessions (JWT), rate limiting and security headers.
- SQLite database created automatically.
- Responsive navy and emerald interface.

## Admin sign-in
The initial administrator is created automatically on the first backend start using the values in `server/.env`.

Default local credentials:
- Username: `Admin@1`
- Password: `Admin@2026`

Change these before deployment. The password is hashed in the database; it is not embedded in frontend code.

## Windows setup
Requirements: Node.js 18 LTS or newer is recommended for deployment. The project dependencies are pinned to versions compatible with the original development setup where practical.

1. Extract the ZIP.
2. Open PowerShell in the extracted `NexaVest_Professional` folder.
3. Run:
   ```powershell
   npm install
   cd server
   Copy-Item .env.example .env
   notepad .env
   ```
4. Set a long random `JWT_SECRET` and change `ADMIN_PASSWORD` before any shared or public use.
5. Save `.env`, then:
   ```powershell
   npm install
   npm start
   ```
6. Open a second PowerShell window in the project folder:
   ```powershell
   cd client
   npm install
   npm run dev
   ```
7. Open the Vite address shown in the terminal (normally http://localhost:3000).

## Important before production
This package provides functioning account authentication and administration. It does not connect to a custodian, broker, bank, payment processor, KYC/AML vendor, or investment execution venue. It does not accept deposits, process withdrawals, place trades, or promise returns. Do not represent those functions as live or collect customer funds until the company has the necessary jurisdiction-specific approvals, regulated partners, security review and operational controls.

Before public launch:
- Replace the default administrator password and rotate `JWT_SECRET`.
- Use HTTPS and a supported Node.js LTS runtime.
- Use a managed production database, backups, monitoring and secure secrets management.
- Add verified email, MFA, account recovery, KYC/AML and legally reviewed disclosures.
- Complete penetration testing and an independent security review.
