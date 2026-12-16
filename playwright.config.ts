import {defineConfig} from '@playwright/test'
export default defineConfig({testDir:'tests',testMatch:'**/*.spec.ts',use:{baseURL:process.env.APP_ORIGIN||'http://localhost:3000',channel:'chrome'},workers:1})
