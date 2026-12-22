import './assets/main.css'

import { createApp } from 'vue'
import naive from 'naive-ui'
import UpdateApp from './UpdateApp.vue'

const app = createApp(UpdateApp)
app.use(naive)
app.mount('#app')
