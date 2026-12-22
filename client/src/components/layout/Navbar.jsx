import { Search } from 'lucide-react'

export default function Navbar({ onOpenDashboard }) {
  return (
    <nav className="landing-nav" aria-label="Primary navigation">
      <button className="logo" type="button" aria-label="Krikbuzz Live home">
        <span className="logo-mark"><span /></span><span>Krikbuzz <b>Live</b></span>
      </button>
      <div className="nav-links"><a href="#matches">Matches</a><a href="#experience">Experience</a><a href="#community">Community</a></div>
      <div className="nav-actions">
        <button className="icon-button" type="button" aria-label="Search"><Search size={18} /></button>
        <button className="ghost-button" type="button" onClick={onOpenDashboard}>Log in</button>
        <button className="primary-button" type="button" onClick={onOpenDashboard}>Join Krikbuzz</button>
      </div>
    </nav>
  )
}
