import {defineConfig,devices} from '@playwright/test'

export default defineConfig({
  testDir:'./tests',
  testMatch:'*.spec.ts',
  outputDir:'.playwright',
  workers:2,
  timeout:60000,
  use:{baseURL:'http://localhost:8877',channel:process.env.PLAYWRIGHT_CHANNEL,trace:'retain-on-failure',actionTimeout:10000},
  webServer:{
    command:'node server/index.js',
    url:'http://localhost:8877/api/health',
    env:{PORT:'8877',SUPABASE_URL:'',SUPABASE_SECRET_KEY:'',RAZORPAY_KEY_ID:''},
    timeout:30000
  },
  projects:[
    {name:'desktop',use:{...devices['Desktop Chrome'],viewport:{width:1440,height:1000}}},
    {name:'mobile',use:{...devices['Pixel 7']}}
  ]
})
