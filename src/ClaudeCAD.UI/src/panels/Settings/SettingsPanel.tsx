import { useState } from 'react'
import { SettingsShell, type SettingsPage } from './SettingsShell'
import { GeneralPage } from './pages/GeneralPage'
import { ModelPage } from './pages/ModelPage'
import { ContextPage } from './pages/ContextPage'
import { DraftingPage } from './pages/DraftingPage'
import { ShortcutsPage } from './pages/ShortcutsPage'
import { LispPage } from './pages/LispPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { AboutPage } from './pages/AboutPage'

interface Props { onClose: () => void; initialPage?: SettingsPage }

export function SettingsPanel({ onClose, initialPage = 'general' }: Props) {
  const [page, setPage] = useState<SettingsPage>(initialPage)

  const content = {
    general:   <GeneralPage />,
    model:     <ModelPage />,
    context:   <ContextPage />,
    drafting:  <DraftingPage />,
    shortcuts: <ShortcutsPage />,
    lisp:      <LispPage />,
    privacy:   <PrivacyPage />,
    about:     <AboutPage />,
  }[page]

  return (
    <SettingsShell active={page} onNav={setPage} onClose={onClose}>
      {content}
    </SettingsShell>
  )
}
