'use client'

import { ReactNode } from 'react'
import { Folder, FileText, MessageCircle, Code, Settings } from 'lucide-react'
import clsx from 'clsx'

type View = 'explorer' | 'editor' | 'chat'

interface LayoutProps {
  children: ReactNode
  activeView: View
  onViewChange: (view: View) => void
}

export function Layout({ children, activeView, onViewChange }: LayoutProps) {
  const navItems = [
    { id: 'explorer' as const, icon: Folder, label: 'Explorer', shortcut: 'E' },
    { id: 'editor' as const, icon: FileText, label: 'Editor', shortcut: 'R' },
    { id: 'chat' as const, icon: MessageCircle, label: 'Chat', shortcut: 'C' },
  ]

  return (
    <div className="h-screen flex bg-gray-50">
      {/* Sidebar */}
      <div className="w-64 bg-white border-r border-gray-200 flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <Code className="w-6 h-6 text-primary-600" />
            <h1 className="font-semibold text-gray-900">Shmish Code</h1>
          </div>
          <p className="text-xs text-gray-500 mt-1">AI-Powered Assistant</p>
        </div>

        {/* Navigation */}
        <nav className="p-2 flex-1">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                onClick={() => onViewChange(item.id)}
                className={clsx(
                  'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors',
                  activeView === item.id
                    ? 'bg-primary-50 text-primary-700 border border-primary-200'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                )}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="font-medium">{item.label}</span>
                <kbd className="ml-auto text-xs bg-gray-100 px-1.5 py-0.5 rounded">
                  {item.shortcut}
                </kbd>
              </button>
            )
          })}
        </nav>

        {/* Footer */}
        <div className="p-4 border-t border-gray-200">
          <button className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-colors">
            <Settings className="w-4 h-4 flex-shrink-0" />
            <span className="font-medium">Settings</span>
          </button>
          
          <div className="mt-3 text-xs text-gray-400">
            <div className="flex justify-between">
              <span>🔌 Plugin System</span>
              <span className="text-green-500">●</span>
            </div>
            <div className="flex justify-between mt-1">
              <span>👁️ Context Panel</span>
              <span className="text-blue-500">●</span>
            </div>
            <div className="flex justify-between mt-1">
              <span>🚀 Dry-Run Mode</span>
              <span className="text-yellow-500">●</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {children}
      </div>
    </div>
  )
}