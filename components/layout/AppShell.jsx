import Header from "./Header";
import Footer from "./Footer";

export default function AppShell({ children }) {
  return (
    <div className="app-shell">
      <Header />
      <main id="main-content" className="main-container" tabIndex={-1}>
        {children}
      </main>
      <Footer />
    </div>
  );
}