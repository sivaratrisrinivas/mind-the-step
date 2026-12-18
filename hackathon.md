# Hackathon log

- **Project:** Mind the Step
- **Event:** Build Break
- **What it does:** Shows home cooks which step of a recipe goes wrong most, before they start cooking.
- **Live app:** https://quick-wildebeest-272.convex.site
- **Repo:** https://github.com/sivaratrisrinivas/mind-the-step
- **Frontend:** Convex static hosting
- **Convex deployment:** https://quick-wildebeest-272.convex.cloud
- **Components:** @convex-dev/static-hosting
- **Partner stack:** convex
- **Convex features:** schema, registered component
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-18T15:33:37Z
- **Last updated:** 2026-12-18T17:51:33Z

## Partner evidence

- **Convex:** empty schema, plus the static hosting component that serves the site (`convex/schema.ts`, `convex/convex.config.ts`)

## Log

### 2026-12-18 - a4fdcf5
Created the React and Vite Convex app and connected it to a Convex cloud project. The page shows only the name "Mind the Step" and the tagline. Registered `@convex-dev/static-hosting` to serve the site from Convex (`src/App.tsx`, `convex/convex.config.ts`). Removed the template's sample functions and table.

### 2026-12-18 - working tree
Deployed the backend and the static site to Convex production. The page is live at the link above.
