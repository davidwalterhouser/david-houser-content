import { useState } from 'react'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import LoginGate from './components/auth/LoginGate.jsx'
import Sidebar from './components/layout/Sidebar.jsx'
import WeeklyDashboard from './components/dashboard/WeeklyDashboard.jsx'
import ContentPipeline from './components/pipeline/ContentPipeline.jsx'
import CalendarView from './components/calendar/CalendarView.jsx'
import AnalyticsView from './components/pipeline/AnalyticsView.jsx'
import GrowthDashboard from './components/growth/GrowthDashboard.jsx'
import IdeaLog from './components/ideas/IdeaLog.jsx'
import ViralWatch from './components/viral/ViralWatch.jsx'
import TeamRoadmap from './components/roadmap/TeamRoadmap.jsx'
import ContentAgent from './components/agent/ContentAgent.jsx'
import ReviewScreen from './components/review/ReviewScreen.jsx'

export default function App() {
  const [activeView,    setActiveView]    = useState('dashboard')
  const [reviewPostId,  setReviewPostId]  = useState(null)

  function openReview(postId) {
    setReviewPostId(postId)
    setActiveView('review')
  }

  function closeReview() {
    setReviewPostId(null)
    setActiveView('pipeline')
  }

  return (
    <LoginGate>
    <div className="flex h-screen overflow-hidden bg-tac-900">
      {activeView !== 'review' && <Sidebar activeView={activeView} onSelect={setActiveView} />}
      <main className="flex-1 overflow-hidden">
        <ErrorBoundary key={activeView}>
          {activeView === 'dashboard'  && <div className="h-full overflow-y-auto scrollbar-thin"><WeeklyDashboard /></div>}
          {activeView === 'pipeline'   && <div className="h-full overflow-y-auto scrollbar-thin"><ContentPipeline onReview={openReview} /></div>}
          {activeView === 'schedule'   && <div className="h-full overflow-y-auto scrollbar-thin"><CalendarView /></div>}
          {activeView === 'analytics'  && <div className="h-full overflow-y-auto scrollbar-thin"><AnalyticsView /></div>}
          {activeView === 'growth'     && <div className="h-full overflow-y-auto scrollbar-thin"><GrowthDashboard /></div>}
          {activeView === 'ideas'      && <div className="h-full overflow-y-auto scrollbar-thin"><IdeaLog /></div>}
          {activeView === 'viral'      && <div className="h-full overflow-y-auto scrollbar-thin"><ViralWatch /></div>}
          {activeView === 'roadmap'    && <div className="h-full overflow-y-auto scrollbar-thin"><TeamRoadmap /></div>}
          {activeView === 'agent'      && <div className="h-full overflow-y-auto scrollbar-thin"><ContentAgent /></div>}
          {activeView === 'review'     && <ReviewScreen postId={reviewPostId} onBack={closeReview} />}
        </ErrorBoundary>
      </main>
    </div>
    </LoginGate>
  )
}
