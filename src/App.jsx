import { Routes, Route } from 'react-router-dom'
import ScenarioSelectPage from './pages/ScenarioSelectPage.jsx'
import ScenarioDetailPage from './pages/ScenarioDetailPage.jsx'
import WaitingRoomPage from './pages/WaitingRoomPage.jsx'
import GamePage from './pages/GamePage.jsx'
import ResolutionPage from './pages/ResolutionPage.jsx'
import ResultsPage from './pages/ResultsPage.jsx'
import AdminPage from './pages/AdminPage.jsx'
import AdminPreviewPage from './pages/AdminPreviewPage.jsx'
import StudentResultsPage from './pages/StudentResultsPage.jsx'
import SoloGamePage from './pages/SoloGamePage.jsx'
import SoloResultsPage from './pages/SoloResultsPage.jsx'
import TanmunPlayPage from './pages/TanmunPlayPage.jsx'
import MysteryIntroPage from './mysteryroom/pages/MysteryIntroPage.jsx'
import MysteryRoomPage from './mysteryroom/pages/MysteryRoomPage.jsx'
import MysteryRoomEditor from './mysteryroom/admin/MysteryRoomEditor.jsx'
import MissedScenePlayPage from './pages/MissedScenePlayPage.jsx'
import TrpgIntroPage from './trpg/TrpgIntroPage.jsx'
import TrpgRoomPage from './trpg/TrpgRoomPage.jsx'
import PrivacyPolicyPage from './pages/PrivacyPolicyPage.jsx'
import SiteFooter from './components/SiteFooter.jsx'

export default function App() {
  return (
    <>
    <Routes>
      <Route path="/" element={<ScenarioSelectPage />} />
      <Route path="/scenario/:scenarioId" element={<ScenarioDetailPage />} />
      <Route path="/scenario/:scenarioId/room/:roomCode/wait" element={<WaitingRoomPage />} />
      <Route path="/scenario/:scenarioId/room/:roomCode/play" element={<GamePage />} />
      <Route path="/scenario/:scenarioId/room/:roomCode/resolve" element={<ResolutionPage />} />
      <Route path="/scenario/:scenarioId/room/:roomCode/results" element={<ResultsPage />} />
      <Route path="/admin" element={<AdminPage />} />
      <Route path="/admin/preview/:scenarioId" element={<AdminPreviewPage />} />
      <Route path="/admin/mystery/:scenarioId" element={<MysteryRoomEditor />} />
      <Route path="/my-results" element={<StudentResultsPage />} />
      <Route path="/scenario/:scenarioId/solo/play" element={<SoloGamePage />} />
      <Route path="/scenario/:scenarioId/solo/results" element={<SoloResultsPage />} />
      <Route path="/tanmun/:scenarioId" element={<TanmunPlayPage />} />
      <Route path="/mystery/:scenarioId" element={<MysteryIntroPage />} />
      <Route path="/mystery/:scenarioId/:code" element={<MysteryRoomPage />} />
      <Route path="/missedscene/:scenarioId" element={<MissedScenePlayPage />} />
      <Route path="/trpg/:scenarioId" element={<TrpgIntroPage />} />
      <Route path="/trpg/:scenarioId/:code" element={<TrpgRoomPage />} />
      <Route path="/privacy" element={<PrivacyPolicyPage />} />
    </Routes>
    <SiteFooter />
    </>
  )
}
