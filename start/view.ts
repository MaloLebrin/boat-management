import edge from 'edge.js'
import { emailTheme } from '#services/email/email_theme'

/** Charte des e-mails, lue par les gabarits de `resources/views/emails`. */
edge.global('theme', emailTheme)
