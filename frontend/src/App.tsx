import { Navigate, Route, Routes } from 'react-router'
import RequireAuth from './components/RequireAuth'
import { Login, Register } from './pages/Auth'
import Boards from './pages/Boards'

export default function App() {
  return (
    <Routes>
      <Route path="login" element={<Login />} />
      <Route path="register" element={<Register />} />
      <Route path="boards" element={<RequireAuth><Boards /></RequireAuth>} />
      {/* "/" and unknown paths go to the boards list (which sends logged-out visitors to /login). */}
      <Route path="*" element={<Navigate to="/boards" replace />} />
    </Routes>
  )
}
