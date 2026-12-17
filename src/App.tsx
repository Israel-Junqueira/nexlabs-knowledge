import { ReactFlowProvider } from '@xyflow/react'
import { CommandPalette, DiagramModal, EdgePopover, Hint, Legend, Sidebar, TopBar, ZoomControls } from './components/Chrome'
import { DetailPanel } from './components/DetailPanel'
import { Notices } from './components/Notices'
import { KnowledgeGraph } from './graph/KnowledgeGraph'
import { NavProvider } from './state/store'

export default function App() {
  return (
    <NavProvider>
      <ReactFlowProvider>
        <div className="app">
          <Sidebar />
          <main className="main">
            <TopBar />
            <div className="stage">
              <KnowledgeGraph />
              <Legend />
              <ZoomControls />
              <Hint />
              <Notices />
              <DetailPanel />
            </div>
          </main>
          <EdgePopover />
          <CommandPalette />
          <DiagramModal />
        </div>
      </ReactFlowProvider>
    </NavProvider>
  )
}
