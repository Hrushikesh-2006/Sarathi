# SARATHI quick start (Windows)

Use Node.js 22 or newer, then open the project folder in VS Code's PowerShell terminal.

```powershell
npm ci
npm run demo
```

Open http://localhost:3000. The first run may download a MongoDB binary. The
terminal prints a random password and four synthetic account names. Use
separate browser profiles to test the ambulance, public, hospital and police
roles together; on the driver dashboard, go available with location permission.
The demo uses an isolated database and does not contact real emergency services.

For your own persistent local development, stop the demo with Ctrl+C and
run `npm run dev`. Missing MongoDB configuration starts an isolated local
MongoDB with data in ignored `.sarathi-local/db`; missing session secret
is generated locally. Real institutions need administrator provisioning.

Optional live provider configuration: create `.env.local` from `.env.example`
only if the file does not already exist. Enter rotated Google OAuth and Maps
credentials locally. See DEPLOYMENT.md for complete instructions. Never share
or commit credentials. Google and SMS require actual provider setup. For
real emergencies call 112; this app is not a certified dispatch service.
