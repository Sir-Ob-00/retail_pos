import { BrowserRouter, Route, Routes } from 'react-router'
import HomePage from '../features/home/pages/HomePage'

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
      </Routes>
    </BrowserRouter>
  )
}
