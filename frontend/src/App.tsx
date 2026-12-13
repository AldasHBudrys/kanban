import { Navigate, Route, Routes } from 'react-router'
import Layout from './components/Layout'
import RequireAuth from './components/RequireAuth'
import { Login, Register } from './pages/Auth'
import BoardPage from './pages/Board'
import Boards from './pages/Boards'

export default function App() {
  return (
    <Routes>
      <Route path="login" element={<Login />} />
      <Route path="register" element={<Register />} />
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route path="boards" element={<Boards />} />
        <Route path="boards/:id" element={<BoardPage />} />
      </Route>
      {/* "/" and unknown paths go to the boards list (which sends logged-out visitors to /login). */}
      <Route path="*" element={<Navigate to="/boards" replace />} />
    </Routes>
  )
}
