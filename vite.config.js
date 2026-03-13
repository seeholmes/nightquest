import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/nightquest/',
})
```
Save and close.

**Step 2 — Install the deploy tool:**
```
npm install --save-dev gh-pages