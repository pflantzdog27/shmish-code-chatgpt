'use client'

import { useState } from 'react'
import { Explorer } from '@/components/Explorer'
import { Editor } from '@/components/Editor'
import { Chat } from '@/components/Chat'
import { Layout } from '@/components/Layout'

type View = 'explorer' | 'editor' | 'chat'

export default function HomePage() {
  const [activeView, setActiveView] = useState<View>('explorer')
  const [selectedFile, setSelectedFile] = useState<string | null>(null)

  const handleFileSelect = (filePath: string) => {
    setSelectedFile(filePath)
    setActiveView('editor')
  }

  const handleViewChange = (view: View) => {
    setActiveView(view)
  }

  return (
    <Layout 
      activeView={activeView} 
      onViewChange={handleViewChange}
    >
      {activeView === 'explorer' && (
        <Explorer onFileSelect={handleFileSelect} />
      )}
      
      {activeView === 'editor' && (
        <Editor 
          filePath={selectedFile}
          onBack={() => setActiveView('explorer')}
        />
      )}
      
      {activeView === 'chat' && (
        <Chat />
      )}
    </Layout>
  )
}